import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8776","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8776/index.html"
pages=[]
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); pages.append(pg); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def push(pg): pg.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE)
def go(pg, h): push(pg); pg.evaluate("dispatchEvent(new Event('online'))"); pg.wait_for_timeout(900); pg.goto(U+"#dashboard"); pg.wait_for_timeout(300); pg.goto(U+h); pg.wait_for_timeout(900)
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auMode]"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
    if code: pg.fill("#coCode",code); pg.fill("#coMe", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coJoin]"); pg.wait_for_timeout(600); pg.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); pg.wait_for_timeout(700); pg.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); pg.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); pg.wait_for_timeout(600)
    else: pg.fill("#coName","Delta Svc"); pg.fill("#coMe2", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900); pg.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); pg.wait_for_timeout(900); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    pg.wait_for_timeout(900)
with sync_playwright() as p:
    b=p.chromium.launch()
    O=page(b); signup(O,"ceo@d.ng","CEO"); O.click("[data-act=ownerNoTeam]"); O.wait_for_timeout(300); pull(O); code=STORE["companies"][0]["join_code"]
    A=page(b); signup(A,"hr@d.ng","Hauwa",code); pull(A)
    go(O,"#more"); O.select_option("tr:has-text('Hauwa') select[data-role]","Admin"); O.wait_for_timeout(400); pull(O)
    L=page(b); signup(L,"lead@d.ng","Lead",code); L.fill("#ntName","Mechanical Maintenance"); L.click("[data-act=newTeam]"); L.wait_for_timeout(500); L.click("#panel [data-act=close]")
    L.goto(U+"#more"); L.wait_for_timeout(400); L.click("[data-act=newSite]"); L.fill("#s_name","Onne base"); L.select_option("#s_type","Base / yard"); L.click("[data-act=saveSite]"); L.wait_for_timeout(300)
    L.goto(U+"#more"); L.wait_for_timeout(400); L.click("[data-act=newSite]"); L.fill("#s_name","Eleme yard"); L.select_option("#s_type","Base / yard"); L.click("[data-act=saveSite]"); L.wait_for_timeout(300)
    L.goto(U+"#equipment"); L.wait_for_timeout(300); L.click("[data-act=setup]"); L.wait_for_timeout(300); L.select_option("#setupSite", label="Onne base (Base / yard)")
    L.check('input[name=seq][value="Diesel Engine"]'); L.check('input[name=seq][value="Air Compressor"]'); L.click("[data-act=setupDepts]"); L.wait_for_timeout(600)
    # lead removes equipment (archive)
    L.locator("tr[data-eq]", has_text="AC-01").click(); L.wait_for_timeout(200); L.click("[data-act=delEq]"); L.click("[data-act=delEq]"); L.wait_for_timeout(300); print("lead remove eq:", L.inner_text("#toast"))
    L.goto(U+"#equipment"); L.wait_for_timeout(300); print("lead sees after remove:", L.locator("tr[data-eq]").count())
    # lead asks to remove site
    L.goto(U+"#more"); L.wait_for_timeout(400); L.locator("[data-site]", has_text="Onne").click(); L.click("[data-act=delSite]"); L.wait_for_timeout(200)
    print("choices:", L.inner_text("#delChoice")[:160].replace("\n"," | "))
    L.check('input[name=dsMode][value=move]'); L.select_option("#dsDest", label="Eleme yard (Base / yard)"); L.click("[data-act=delSiteGo]"); L.wait_for_timeout(500); print("lead ask:", L.inner_text("#toast"))
    L.goto(U+"#dashboard"); L.wait_for_timeout(700); print("lead waiting box:", L.inner_text("#apprBox")[:60].replace("\n"," ")); pull(L)
    # admin: sees approval + removed equipment
    go(A,"#dashboard"); print("admin box:", A.inner_text("#apprBox")[:80].replace("\n"," "))
    A.click("[data-act=apYes]"); A.wait_for_timeout(800); print("admin:", A.inner_text("#toast"), "| sites left:", A.evaluate("Object.values(S.sites).length") if False else "")
    A.goto(U+"#more"); A.wait_for_timeout(700); print("admin removed-equipment card:", "Removed equipment" in A.inner_text("main"))
    A.locator("[data-arch]").first.click(); A.wait_for_timeout(300); print("history view:", A.inner_text("#panel")[:70].replace("\n"," "))
    A.click("#panel [data-act=close]"); A.goto(U+"#equipment"); A.wait_for_timeout(300); print("admin equipment (moved to Eleme):", A.eval_on_selector_all("tr[data-eq]","rs=>rs.map(r=>r.children[0].innerText+'|'+r.children[3].innerText)"))
    pull(A)
    # member joins lead's team; admin asks to remove member; owner approves
    M=page(b); signup(M,"m@gmail.com","Mem",code); tcode=M.evaluate("window.__SB.team_codes[0].code"); M.click("[data-act=pickTeam]"); M.fill("#tmCode",tcode); M.click("[data-act=joinTeamCode]"); M.wait_for_timeout(700)
    M.goto(U+"#equipment"); M.wait_for_timeout(300); M.locator("tr[data-eq]").first.click(); M.wait_for_timeout(200); print("member has remove-equipment btn:", M.locator("[data-act=delEq]").count()); pull(M)
    go(A,"#more"); A.locator("tr:has-text('Mem') [data-act=rmMember]").click(); A.locator("tr:has-text('Mem') [data-act=rmMember]").click(); A.wait_for_timeout(500); print("admin ask remove:", A.inner_text("#toast")); pull(A)
    go(O,"#dashboard"); print("owner box:", O.inner_text("#apprBox")[:70].replace("\n"," ")); O.click("[data-act=apYes]"); O.wait_for_timeout(600); print("owner:", O.inner_text("#toast")); pull(O)
    print("members now:", sorted(m["name"] for m in STORE["members"]))
    b.close()
srv.terminate(); print("ERRORS:", errs)
