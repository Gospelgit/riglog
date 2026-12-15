import subprocess, time, sys
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8775","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8775/index.html"
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_context(viewport={"width":420,"height":900}).new_page(); A.on("pageerror",lambda e: errs.append(str(e))); A.route("**/*",route)
    A.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}')
    A.goto(U); A.wait_for_timeout(500); A.fill("#auEmail","lead@svc.ng"); A.fill("#auPw","longpassword1"); A.click("[data-act=auMode]"); A.click("[data-act=auSignup]"); A.wait_for_timeout(300)
    A.fill("#coName","Delta Services"); A.fill("#coMe2","Lead Okon"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(800)
    A.fill("#ntName","Mechanical Maintenance"); A.click("[data-act=newTeam]"); A.wait_for_timeout(600)
    print("setup without sites has no site box:", A.locator("#setupSite").count()==0); A.click("#panel [data-act=close]")
    # no-site company: add equipment, no site picker anywhere
    A.goto(U+"#equipment"); A.wait_for_timeout(300); print("no site picker:", A.locator("#siteSel").count()==0)
    # add two sites
    for nm,tp in [("Onne base","Base / yard"),("Eleme workshop","Workshop")]:
        A.goto(U+"#more"); A.wait_for_timeout(400); A.click("[data-act=newSite]"); A.wait_for_timeout(200); A.fill("#s_name",nm); A.select_option("#s_type",tp); A.click("[data-act=saveSite]"); A.wait_for_timeout(300)
    A.goto(U+"#more"); A.wait_for_timeout(300); A.click("[data-act=newSite]"); A.fill("#s_name","onne BASE"); A.click("[data-act=saveSite]"); A.wait_for_timeout(200); print("duplicate:", A.inner_text("#toast")); A.click("#panel [data-act=close]")
    A.goto(U+"#equipment"); A.wait_for_timeout(300); A.click("[data-act=setup]"); A.wait_for_timeout(300)
    A.select_option("#setupSite", label="Onne base (Base / yard)"); A.check('input[name=seq][value="Diesel Engine"]'); A.check('input[name=seq][value="Air Compressor"]'); A.click("[data-act=setupDepts]"); A.wait_for_timeout(600)
    A.click("[data-act=newEq]"); A.wait_for_timeout(200); A.fill("#e_tag","LT-01"); A.fill("#e_name","Lathe"); A.select_option("#e_site", label="Eleme workshop (Workshop)"); A.click("[data-act=saveEq]"); A.wait_for_timeout(400)
    A.goto(U+"#equipment"); A.wait_for_timeout(300); print("all:", A.locator("tr[data-eq]").count(), "| sites col:", A.eval_on_selector_all("tr[data-eq] td:nth-child(4)","t=>t.map(x=>x.innerText)"))
    A.select_option("#siteSel", label="Onne base"); A.wait_for_timeout(300); print("Onne only:", A.locator("tr[data-eq]").count())
    A.goto(U+"#schedule"); A.wait_for_timeout(300); print("schedule filtered by site keeps picker:", A.locator("#siteSel").input_value()!="all")
    # rename site
    A.goto(U+"#more"); A.wait_for_timeout(300); A.locator("[data-site]", has_text="Eleme workshop").click(); A.fill("#s_name","Eleme main workshop"); A.click("[data-act=saveSite]"); A.wait_for_timeout(300)
    A.goto(U+"#equipment"); A.select_option("#siteSel","all"); A.wait_for_timeout(300); print("renamed shows:", "Eleme main workshop" in A.inner_text("main"))
    # remove site keeps equipment
    A.goto(U+"#more"); A.wait_for_timeout(300); A.locator("[data-site]", has_text="Eleme main").click(); A.click("[data-act=delSite]"); A.wait_for_timeout(200); A.check('input[name=dsMode][value=archive]'); A.click("[data-act=delSiteGo]"); A.wait_for_timeout(400); print("toast:", A.inner_text("#toast"))
    A.goto(U+"#equipment"); A.wait_for_timeout(300); print("after remove with archive, equipment left:", A.locator("tr[data-eq]").count(), "| removed list:", A.evaluate("()=>document.title") and "")
    A.goto(U+"#more"); A.wait_for_timeout(400); print("removed equipment card:", A.locator("[data-arch]").count())
    b.close()
srv.terminate(); print("ERRORS:", errs)
