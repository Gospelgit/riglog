import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8790","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u or "unpkg" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={"width":400,"height":860}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}')
    pg.goto("http://localhost:8790/index.html"); pg.wait_for_timeout(500)
    pg.click("[data-act=auMode]"); print("sign-up note:", pg.inner_text(".auth p.small.mut")[:80])
    pg.fill("#auEmail","gospel@gmail.com"); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(500)
    print("new company card:", pg.inner_text("#view").split("New company")[1][:80].replace("\n"," "))
    pg.fill("#coName","Gospel Test Co"); pg.fill("#coMe2","Gospel Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900); pg.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); pg.wait_for_timeout(900)
    pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    print("after create:", pg.inner_text("#view")[:30].replace("\n"," "), "| msg:", pg.inner_text("#auMsg2") if pg.locator("#auMsg2").count() else "")
    pg.click("[data-act=ownerNoTeam]"); pg.wait_for_timeout(300); pg.evaluate("location.hash='#more'"); pg.wait_for_timeout(500)
    pg.evaluate("document.getElementById('joinRules').open=true"); print("who can join note:", pg.locator("#joinRules p").first.inner_text())
    b.close()
srv.terminate(); print("ERRORS:", errs)
