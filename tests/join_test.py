import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8786","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u or "unpkg" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8786/index.html"
def page(b):
    pg=b.new_context(viewport={"width":400,"height":860}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def fresh(pg): pg.add_init_script("window.__SB="+json.dumps(STORE)); pg.reload(); pg.wait_for_timeout(900); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.click("[data-act=auMode]"); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(400)
    if code: pg.fill("#coCode",code); pg.fill("#coMe", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coJoin]")
    else: pg.fill("#coName","Blue Drilling"); pg.fill("#coMe2", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900); pg.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))")
    pg.wait_for_timeout(900)
msg1=lambda pg: pg.inner_text("#auMsg1") if pg.locator("#auMsg1.on").count() else "(none)"
with sync_playwright() as p:
    b=p.chromium.launch()
    O=page(b); signup(O,"boss@blue.ng","Ada Owner"); O.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); O.click("[data-act=ownerNoTeam]"); O.wait_for_timeout(300); pull(O); code=STORE["companies"][0]["join_code"]
    S=page(b); signup(S,"sam@blue.ng","Sam Staff",code); print("work email straight in:", "Which team" in S.inner_text("#view")); pull(S)
    K=page(b); signup(K,"kunle@gmail.com","Kunle",code); print("personal email prompt:", msg1(K).split("\n")[0]); K.screenshot(path="/tmp/ja_prompt.png")
    K.click("[data-act=coJoinRequest]"); K.wait_for_timeout(900); print("after request:", K.inner_text("#view h3") if K.locator("#view h3").count() else K.inner_text("#view")[:80])
    print("tabs hidden:", not K.is_visible("#tabs")); K.screenshot(path="/tmp/ja_wait.png")
    print("pending sees records:", K.evaluate("JSON.parse(localStorage.getItem('riglog:acct')).companyId"))
    pull(K)
    fresh(O); O.evaluate("location.hash='#dashboard'"); O.wait_for_timeout(900)
    print("owner sees:", O.inner_text("#waitBox").replace("\n"," / ")[:160]); O.screenshot(path="/tmp/ja_owner.png")
    fresh(S); S.wait_for_timeout(300); print("staff sees waiting card:", S.locator("#waitBox .card").count())
    kid=[m for m in STORE["members"] if m["name"]=="Kunle Okon"][0]["user_id"]
    O.goto(U+"?approve=member."+kid); O.wait_for_timeout(1500); print("email link (waiting):", O.locator(".aumsg.on").first.inner_text(), "| url cleaned:", "approve" not in O.url, "| flashed box:", O.locator("#waitBox .card").count())
    O.screenshot(path="/tmp/link_waiting.png")
    O.click("#waitBox [data-act=wApprove]"); O.wait_for_timeout(600); print("after approve:", O.inner_text("#toast"), "| box empty:", O.inner_text("#waitBox")=="")
    pull(O); O.add_init_script("window.__SB="+json.dumps(STORE)); O.goto(U+"?approve=member."+kid); O.wait_for_timeout(1500); print("email link (handled):", O.locator(".aumsg.on").first.inner_text())
    fresh(K); K.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); K.wait_for_timeout(800); print("kunle after check:", "Which team" in K.inner_text("#view"))
    # decline flow
    pull(K); Y=page(b); signup(Y,"yemi@yahoo.com","Yemi",code); Y.click("[data-act=coJoinRequest]"); Y.wait_for_timeout(800); pull(Y)
    fresh(O); O.on("dialog", lambda d: d.accept()); O.click("#waitBox [data-act=wDecline]"); O.wait_for_timeout(600); print("decline:", O.inner_text("#toast")); pull(O)
    fresh(Y); Y.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); Y.wait_for_timeout(800); print("yemi after decline:", Y.inner_text("#view h2"), "| join form back:", Y.locator("#coCode").count())
    # company only
    O.evaluate("location.hash='#more'"); O.wait_for_timeout(600); O.evaluate("document.getElementById('joinRules').open=true"); print("rules:", O.locator("#joinRules summary").inner_text())
    O.evaluate("document.querySelector('input[name=jpol][value=company_only]').checked=true"); O.dispatch_event("[data-act=saveJoinRules]","click"); O.wait_for_timeout(600); print("rules now:", O.locator("#joinRules summary").inner_text()); pull(O)
    Z=page(b); signup(Z,"zee@gmail.com","Zee",code); print("company only:", msg1(Z))
    b.close()
srv.terminate(); print("ERRORS:", errs)
