import subprocess, time, sys
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8769","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8769/index.html"

def pick(pg, name="Drilling"):
    pg.wait_for_timeout(400)
    if pg.locator("#ntName").count():
        pg.fill("#ntName", name); pg.click("[data-act=newTeam]"); pg.wait_for_timeout(400)
        if pg.locator("#panel [data-act=close]").is_visible(): pg.click("#panel [data-act=close]"); pg.wait_for_timeout(200)
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_context(viewport={"width":420,"height":900}).new_page()
    A.on("pageerror",lambda e: errs.append(str(e))); A.route("**/*",route)
    A.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}')
    A.goto(U); A.wait_for_timeout(600)
    A.fill("#auEmail","g@x.ng"); A.fill("#auPw","longpassword1"); A.click("[data-act=auMode]"); A.click("[data-act=auSignup]"); A.wait_for_timeout(300)
    A.fill("#coName","Obi"); A.fill("#coMe2","Gospel Okon"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(500); pick(A)
    A.goto(U+"#equipment"); A.wait_for_timeout(300); A.click("[data-act=newEq]"); A.wait_for_timeout(300)
    A.fill("#e_tag","MP-01"); A.fill("#e_name","Mud Pump 1"); A.select_option("#e_type","Mud Pump"); A.fill("#e_hours","1500"); A.fill("#e_ohh","200")
    A.click("[data-act=saveEq]"); A.wait_for_timeout(400)
    A.goto(U+"#equipment"); A.wait_for_timeout(300); A.locator("tr[data-eq]").first.click(); A.wait_for_timeout(300)
    card=lambda: A.locator("#panel .card").first.inner_text().replace("\n"," | ")
    print("0 failures:", card())
    A.click("summary:has-text('Log a past failure')")
    for d,h,w in [("2026-06-01","650","valve washout"),("2026-09-01","1100","piston"),]:
        A.fill("#h_date",d); A.fill("#h_hours",h); A.fill("#h_what",w); A.click("[data-act=addHist]"); A.wait_for_timeout(300)
        if A.locator("summary:has-text('Log a past failure')").count(): 
            if not A.locator("#h_date").is_visible(): A.click("summary:has-text('Log a past failure')")
    print("2 failures:", card())
    A.fill("#h_date","2026-11-01"); A.fill("#h_hours","1420"); A.fill("#h_what","liner"); A.click("[data-act=addHist]"); A.wait_for_timeout(300)
    print("3 failures:", card())
    A.click("[data-act=close]"); A.goto(U+"#dashboard"); A.wait_for_timeout(400)
    print("dash:", [l for l in A.inner_text("main").split("\n") if "repair soon" in l or "MP-01" in l])
    # calendar model: BOP with in-service date and one failure
    A.goto(U+"#equipment"); A.wait_for_timeout(300); A.click("[data-act=newEq]"); A.wait_for_timeout(200)
    A.fill("#e_tag","BOP-01"); A.fill("#e_name","BOP"); A.select_option("#e_type","BOP and Well Control"); A.fill("#e_insvc","2026-01-01"); A.click("[data-act=saveEq]"); A.wait_for_timeout(300)
    A.locator("tr[data-eq]", has_text="BOP-01").click(); A.wait_for_timeout(300); A.click("summary:has-text('Log a past failure')")
    A.fill("#h_date","2026-07-01"); A.fill("#h_what","annular element"); A.click("[data-act=addHist]"); A.wait_for_timeout(300)
    print("BOP:", card())
    b.close()
srv.terminate(); print("ERRORS:", errs)
