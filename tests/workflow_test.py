import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8791","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8791/index.html"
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
def sync(pg): push(pg); pg.evaluate("dispatchEvent(new Event('online'))"); pg.wait_for_timeout(1300)
def wo_status(pg): return pg.evaluate("[...document.querySelectorAll('#w_st option')].map(o=>o.value)")
with sync_playwright() as p:
    b=p.chromium.launch()
    L=page(b); signup(L,"lead@o.ng","Caleb Obi"); L.fill("#ntName","Drilling"); L.click("[data-act=newTeam]"); L.wait_for_timeout(500)
    L.check('input[name=seq][value="Mud Pump"]'); L.click("[data-act=setupDepts]"); L.wait_for_timeout(600); pull(L); code=STORE["companies"][0]["join_code"]
    M=page(b); signup(M,"emeka@o.ng","Emeka",code); tcode=M.evaluate("window.__SB.team_codes[0].code"); M.click("[data-act=pickTeam]"); M.fill("#tmCode",tcode); M.click("[data-act=joinTeamCode]"); M.wait_for_timeout(800); pull(M)
    H=page(b); signup(H,"ngozi@o.ng","Ngozi HSE",code); H.fill("#ntName","HSE"); H.click("[data-act=newTeam]"); H.wait_for_timeout(500)
    H.evaluate("document.querySelector('[data-act=setupSkip],[data-act=skipSetup]')?.click()"); H.wait_for_timeout(300); pull(H)
    # 1. crew member can't create work orders
    sync(M); M.evaluate("location.hash='#work'"); M.wait_for_timeout(400); print("1 member sees New work order button:", M.locator("[data-act=newWO]").count())
    # 2. supervisor creates and assigns a work order
    sync(L); L.evaluate("location.hash='#work'"); L.wait_for_timeout(400); L.click("[data-act=newWO]"); L.wait_for_timeout(300)
    print("2 new WO status options:", wo_status(L), "| permit note:", L.locator("#panel").inner_text().count("Raised automatically"))
    L.select_option("#w_eq", index=1); L.fill("#w_desc","Change mud pump liner"); L.select_option("#w_asg", label="Emeka Okon · Drilling") if L.locator("#w_asg option", has_text="Emeka").count() else None
    L.click("[data-act=saveWO]"); L.wait_for_timeout(500); print("  toast:", L.inner_text("#toast"))
    pull(L); wo=[r for r in STORE["records"] if r["kind"]=="workorders"][0]["data"]; pt=[r for r in STORE["records"] if r["kind"]=="ptws"][0]["data"]
    print("  WO:", wo["no"], wo["status"], "| PTW:", pt["no"], pt["status"], "linked:", pt["woId"]==wo["id"])
    # 3. assignee sees it, not approved to begin
    sync(M); M.evaluate("location.hash='#dashboard'"); M.wait_for_timeout(500); print("3 member For you:", [t for t in M.inner_text("#view").split("\n") if "Assigned to you" in t][:1])
    M.evaluate("location.hash='#work'"); M.wait_for_timeout(300); M.locator(f"[data-wo='{wo['id']}']").first.click(); M.wait_for_timeout(300)
    print("  banner:", M.locator("#panel .aumsg.on").first.inner_text()[:70], "| status options:", wo_status(M))
    M.select_option("#w_st","Waiting for permit"); M.click("[data-act=saveWO]"); M.wait_for_timeout(300)
    # member opens the permit: can't approve, no risk ref
    M.evaluate(f"location.hash='#permits'"); M.wait_for_timeout(300); M.locator(f"[data-ptw='{pt['id']}']").first.click(); M.wait_for_timeout(300)
    print("  member on permit: sign box", M.locator("canvas[data-pad=appr]").count(), "| risk ref field", M.locator("#t_jsa").count(), "| says:", M.locator("#panel .aumsg.on").first.inner_text()[:60])
    M.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); pull(M)
    # 4. safety approves
    sync(H); H.evaluate("location.hash='#dashboard'"); H.wait_for_timeout(500); print("4 safety For you:", [t for t in H.inner_text("#view").split("\n") if "Permit to approve" in t][:1])
    H.evaluate("document.querySelector('[data-inbox^=ptws]').click()"); H.wait_for_timeout(300); print("  risk ref field:", H.locator("#t_jsa").count(), "| sign box:", H.locator("canvas[data-pad=appr]").count())
    def draw(pg, pad):
        c=pg.locator(f"canvas[data-pad={pad}]"); c.scroll_into_view_if_needed(); box=c.bounding_box(); pg.mouse.move(box["x"]+20,box["y"]+40); pg.mouse.down(); pg.mouse.move(box["x"]+150,box["y"]+60,steps=6); pg.mouse.up()
    draw(H,"appr"); H.evaluate("document.querySelector('[data-sign=appr]').click()"); H.wait_for_timeout(300); print("  sign without permit type:", H.inner_text("#toast"))
    H.locator("input[name=types]").first.check(); H.fill("#t_jsa","JSA-014"); H.click("[data-act=savePTW]"); H.wait_for_timeout(300)
    draw(H,"appr"); H.evaluate("document.querySelector('[data-sign=appr]').click()"); H.wait_for_timeout(400); pull(H)
    pt=[r for r in STORE["records"] if r["kind"]=="ptws"][0]["data"]; wo=[r for r in STORE["records"] if r["kind"]=="workorders"][0]["data"]
    print("  after approval: PTW", pt["status"], "by", pt["sig"]["appr"]["name"], "| WO", wo["status"])
    # 5. member starts and completes; can't sign off
    sync(M); M.evaluate("location.hash='#work'"); M.wait_for_timeout(300); M.locator(f"[data-wo='{wo['id']}']").first.click(); M.wait_for_timeout(300)
    print("5 banner:", M.locator("#panel .aumsg.on").first.inner_text()[:60], "| options:", wo_status(M))
    M.select_option("#w_st","In progress"); M.click("[data-act=saveWO]"); M.wait_for_timeout(300); pull(M)
    print("  PTW after start:", [r for r in STORE["records"] if r["kind"]=="ptws"][0]["data"]["status"])
    M.locator(f"[data-wo='{wo['id']}']").first.click(); M.wait_for_timeout(300); M.select_option("#w_st","Completed"); M.click("[data-act=saveWO]"); M.wait_for_timeout(300); pull(M)
    # 6. supervisor signs off
    sync(L); L.evaluate("location.hash='#work'"); L.wait_for_timeout(300); L.locator(f"[data-wo='{wo['id']}']").first.click(); L.wait_for_timeout(300)
    print("6 supervisor options:", wo_status(L)); L.select_option("#w_st","Verified"); L.click("[data-act=saveWO]"); L.wait_for_timeout(300); pull(L)
    wo=[r for r in STORE["records"] if r["kind"]=="workorders"][0]["data"]; print("  WO", wo["status"], "signed off by", wo.get("signoff",{}).get("name"))
    b.close()
srv.terminate(); print("ERRORS:", errs)
