import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8782","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u or "unpkg" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8782/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def fresh(pg): pg.add_init_script("window.__SB="+json.dumps(STORE)); pg.reload(); pg.wait_for_timeout(1000)
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.click("[data-act=auMode]"); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
    if code: pg.fill("#coCode",code); pg.fill("#coMe", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coJoin]")
    else: pg.fill("#coName","Blue Drilling Ltd"); pg.fill("#coMe2", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900); pg.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))")
    pg.wait_for_timeout(900)
acc = "getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()"
sheet = lambda pg: pg.locator("#panel").inner_text()[:90].replace("\n"," | ") if pg.locator("#sheet.on").count() else "NOT SHOWN"
with sync_playwright() as p:
    b=p.chromium.launch()
    O=page(b); signup(O,"boss@bluedrill.ng","Ada Owner")
    print("owner prompt:", sheet(O)); print("no colour step:", "colour" not in O.locator("#panel").inner_text().lower())
    O.click("#panel [data-act=close]"); O.wait_for_timeout(300); O.click("[data-act=ownerNoTeam]"); O.wait_for_timeout(300)
    O.evaluate("location.hash='#dashboard'"); O.wait_for_timeout(400); print("Today reminder card:", O.locator("#view .card:has-text('Add your company logo')").count())
    pull(O); fresh(O); print("asked again next time the app opens:", sheet(O))
    with O.expect_file_chooser() as fc: O.click("#panel [data-act=brLogo]")
    fc.value.set_files("/tmp/logo_blue.png"); O.wait_for_timeout(800); print("after picking:", sheet(O))
    O.click("[data-act=brSave]"); O.wait_for_timeout(500)
    print("saved: header logo", O.locator(".top .logo img").count(), "| accent stays standard:", O.evaluate(acc), "| reminder gone:", O.locator("#view .card:has-text('Add your company logo')").count()==0)
    pull(O); c=STORE["companies"][0]; print("server: colour", c.get("brand_color"), "| logo bytes", len(c.get("logo") or ""))
    # a company that set a colour before (old flow) still shows standard blue
    STORE["companies"][0]["brand_color"]="#c00000"; fresh(O); print("old saved colour ignored:", O.evaluate(acc), "| no prompt:", sheet(O)=="NOT SHOWN")
    pull(O); M=page(b); signup(M,"tech@bluedrill.ng","Tunde",c["join_code"]); M.wait_for_timeout(400)
    print("member sees logo:", M.locator(".top .logo img").count(), "| no prompt:", sheet(M)=="NOT SHOWN", "| accent:", M.evaluate(acc))
    M.evaluate("location.hash='#more'"); M.wait_for_timeout(500); print("member has logo button:", M.locator("[data-act=brand]").count())
    O.evaluate("location.hash='#more'"); O.wait_for_timeout(500); O.on("dialog", lambda d: d.accept()); O.click("[data-act=brand]"); O.wait_for_timeout(300); print("owner More sheet:", sheet(O))
    O.click("[data-act=brNoLogo]"); O.wait_for_timeout(500); print("removed:", O.locator(".top .logo img").count()==0)
    b.close()
srv.terminate(); print("ERRORS:", errs)
