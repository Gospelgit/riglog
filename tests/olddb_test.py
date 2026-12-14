import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8788","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u or "unpkg" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8788/index.html"
cases={"up to date":[], "missing 014":["approved","join_policy","email_domain","extra_domains"], "missing 013 and 014":["approved","join_policy","email_domain","extra_domains","brand_color","logo","brand_asked"], "missing 004+":["approved","brand_color","team","team_lead"]}
with sync_playwright() as p:
    b=p.chromium.launch()
    for name, cols in cases.items():
        pg=b.new_context(viewport={"width":400,"height":860}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
        pg.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}; window.__oldCols='+json.dumps(cols))
        pg.goto(U); pg.wait_for_timeout(500)
        pg.click("[data-act=auMode]"); pg.fill("#auEmail","boss@blue.ng"); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(700)
        after_signup = pg.inner_text("#view h2")
        pg.fill("#coName","Blue Drilling"); pg.fill("#coMe2","Ada Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900)
        pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
        created = pg.inner_text("#view")[:40].replace("\n"," ")
        # sign out and back in
        pg.evaluate("location.hash='#more'"); pg.wait_for_timeout(400)
        if pg.locator("[data-act=ownerNoTeam]").count(): pg.click("[data-act=ownerNoTeam]"); pg.wait_for_timeout(300); pg.evaluate("location.hash='#more'"); pg.wait_for_timeout(400)
        note = pg.locator("text=database needs an update").count()
        pg.evaluate("document.querySelector('[data-act=signOut]').click()"); pg.wait_for_timeout(500)
        pg.fill("#auEmail","boss@blue.ng"); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignin]"); pg.wait_for_timeout(900)
        print(f"{name:20} | after sign-up: {after_signup:22} | after create: {created:30} | update note: {note} | sign back in: {pg.inner_text('#view')[:40].replace(chr(10),' ')}")
    b.close()
srv.terminate(); print("ERRORS:", errs)
