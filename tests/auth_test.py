import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8784","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u or "unpkg" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8784/index.html"
msg=lambda pg: pg.locator("#auMsg").inner_text() if pg.locator("#auMsg.on").count() else "(none)"
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={"width":390,"height":844}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}')
    pg.goto(U); pg.wait_for_timeout(600); pg.screenshot(path="/tmp/auth_signin.png")
    pg.click("[data-act=auSignin]"); print("empty sign in:", msg(pg))
    pg.fill("#auEmail","Boss@BlueDrill.ng "); pg.click("[data-act=auMode]"); print("switched, email kept:", pg.input_value("#auEmail"), "| title:", pg.inner_text(".auth h2"))
    pg.fill("#auPw","short"); pg.click("[data-act=auSignup]"); print("short pw:", msg(pg))
    pg.screenshot(path="/tmp/auth_signup.png")
    pg.check("#auShow"); print("show password type:", pg.get_attribute("#auPw","type"))
    pg.fill("#auPw","longpassword1"); pg.press("#auPw","Enter"); pg.wait_for_timeout(800); print("after create:", pg.inner_text("#view h2"))
    pg.click("[data-act=signOut]"); pg.wait_for_timeout(500); print("signed out view:", pg.inner_text(".auth h2"))
    pg.fill("#auEmail","boss@bluedrill.ng"); pg.fill("#auPw","wrongpass1"); pg.click("[data-act=auSignin]"); pg.wait_for_timeout(400); print("wrong pw:", msg(pg))
    pg.click("[data-act=auMode]"); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(400); print("signup existing:", msg(pg))
    pg.click("[data-act=auMode]")
    pg.evaluate("window.__hang=true"); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignin]"); pg.wait_for_timeout(300)
    print("slow network:", msg(pg), "| button disabled:", pg.is_disabled("[data-act=auSignin]")); pg.screenshot(path="/tmp/auth_wait.png")
    pg.evaluate("window.__hang=false"); pg.wait_for_timeout(25500); print("after 25 s:", msg(pg), "| button enabled again:", pg.is_enabled("[data-act=auSignin]"))
    pg.fill("#auEmail","boss@bluedrill.ng"); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignin]"); pg.wait_for_timeout(800); print("sign in ok:", pg.inner_text("#view h2"))
    pg.fill("#coMe2","Ada"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(300); print("create no name:", pg.inner_text("#auMsg2"))
    b.close()
srv.terminate(); print("ERRORS:", errs)
