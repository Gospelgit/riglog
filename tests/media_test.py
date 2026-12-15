import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8781","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8781/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def push(pg): pg.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE)
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auMode]"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
    if code: pg.fill("#coCode",code); pg.fill("#coMe", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coJoin]"); pg.wait_for_timeout(600); pg.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); pg.wait_for_timeout(700); pg.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); pg.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); pg.wait_for_timeout(600)
    else: pg.fill("#coName","Obi Svc"); pg.fill("#coMe2", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900); pg.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); pg.wait_for_timeout(900); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    pg.wait_for_timeout(900)
with sync_playwright() as p:
    b=p.chromium.launch()
    L=page(b); signup(L,"lead@o.ng","Caleb Obi"); L.fill("#ntName","Drilling"); L.click("[data-act=newTeam]"); L.wait_for_timeout(500)
    L.check('input[name=seq][value="Mud Pump"]'); L.click("[data-act=setupDepts]"); L.wait_for_timeout(600); pull(L); code=STORE["companies"][0]["join_code"]
    M=page(b); signup(M,"emeka@gmail.com","Emeka",code); tcode=M.evaluate("window.__SB.team_codes[0].code"); M.click("[data-act=pickTeam]"); M.fill("#tmCode",tcode); M.click("[data-act=joinTeamCode]"); M.wait_for_timeout(800); pull(M)
    push(L); L.evaluate("dispatchEvent(new Event('online'))"); L.wait_for_timeout(1200)
    # photo on equipment
    L.goto(U+"#equipment"); L.wait_for_timeout(300); L.locator("tr[data-eq]").first.click(); L.wait_for_timeout(300)
    with L.expect_file_chooser() as fc: L.click("#panel [data-act=addMedia][data-kind=equipment]")
    fc.value.set_files("/tmp/test_photo.jpg"); L.wait_for_timeout(1500)
    print("eq thumbs:", L.locator("#panel [data-mview]").count(), "| img loaded:", L.locator("#panel [data-mview] img").count())
    print("server has file:", L.evaluate("Object.keys(window.__SB.files||{}).length"), "| media records synced:", L.evaluate("window.__SB.records.filter(r=>r.kind===\"media\").map(r=>[Math.round(r.data.size/1024),r.data.uploaded])"))
    L.locator("#panel [data-mview]").first.click(); L.wait_for_timeout(400); print("viewer:", L.inner_text("#panel")[:60].replace("\n"," ")); L.click("[data-act=mBack]"); L.wait_for_timeout(300)
    # work order with video + comment tagging Emeka, assigned to Emeka
    L.click("#panel [data-act=close]"); L.goto(U+"#work"); L.wait_for_timeout(300); L.click("[data-act=newWO]"); L.wait_for_timeout(300)
    print("assignee options:", L.eval_on_selector("#w_asg","s=>[...s.options].map(o=>o.text)"))
    L.select_option("#w_eq", index=1); L.fill("#w_desc","Change fluid end valves on MP-01"); L.select_option("#w_asg", label="Emeka Okon · Drilling"); L.click("[data-act=saveWO]"); L.wait_for_timeout(300)
    L.locator("[data-wo]").first.click(); L.wait_for_timeout(300)
    with L.expect_file_chooser() as fc: L.click("#panel [data-act=addMedia][data-kind=workorders]")
    fc.value.set_files("/tmp/test_clip.mp4"); L.wait_for_timeout(1500); print("wo video thumbs:", L.locator("#panel [data-mview] video").count())
    L.fill("#cmText","Please do this first thing @Em"); L.dispatch_event("#cmText","input"); L.wait_for_timeout(200)
    print("@ suggestions:", L.locator(".atpick").all_inner_texts()); L.click(".atpick"); L.type("#cmText","tomorrow")
    print("text:", L.input_value("#cmText")); L.click("[data-act=postComment]"); L.wait_for_timeout(400); print("toast:", L.inner_text("#toast"))
    print("comment shown:", L.locator("#panel .mention").count()); pull(L)
    # Emeka sees inbox, opens it, sees video
    push(M); M.evaluate("dispatchEvent(new Event('online'))"); M.wait_for_timeout(1300); M.goto(U+"#dashboard"); M.wait_for_timeout(500)
    print("Emeka inbox:", M.locator("[data-inbox]").all_inner_texts())
    M.locator("[data-inbox]").first.click(); M.wait_for_timeout(1200); print("Emeka sees video:", M.locator("#panel [data-mview] video").count(), "| comment:", M.locator("#panel .mention").count())
    print("seen:", M.evaluate("localStorage.getItem(\"riglog:seenMentions\")"), M.evaluate("[...document.querySelectorAll(\"[data-inbox]\")].map(x=>x.dataset.inbox)"))
    M.click("#panel [data-act=close]"); M.wait_for_timeout(400); print("inbox after open:", M.locator("[data-inbox]").all_inner_texts())
    # a cementing person in the same company must not see drilling photos; the owner (Caleb created the company) can
    C=page(b); signup(C,"cem@gmail.com","Chi",code); C.fill("#ntName","Cementing"); C.click("[data-act=newTeam]"); C.wait_for_timeout(700)
    vis = C.evaluate("window.__SB.records.filter(r=>r.kind==='media').map(r=>r.data.path.split('/').slice(1,2)[0])"); print("media paths team folder:", vis)
    C.close() if False else None
    print("cement user signed URL:", C.evaluate("(async()=>{const p=window.__SB.records.find(r=>r.kind==='media').data.path; const r=await window.supabase.createClient().storage.from('media').createSignedUrl(p,60); return r.error?r.error.message:'GOT FILE'})()"))
    print("cement user sees drilling media in app:", C.evaluate("(()=>{try{return document.querySelectorAll('[data-mview]').length}catch(e){return -1}})()"))
    b.close()
srv.terminate(); print("ERRORS:", errs)
