import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open(APP+"/tests/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8782","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8782/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def push(pg): pg.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE)
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auMode]"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
    if code: pg.fill("#coCode",code); pg.fill("#coMe",name); pg.click("[data-act=coJoin]"); pg.wait_for_timeout(600); pg.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); pg.wait_for_timeout(700); pg.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); pg.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); pg.wait_for_timeout(600)
    else: pg.fill("#coName","Blue Drilling Ltd"); pg.fill("#coMe2",name); pg.click("[data-act=coCreate]")
    pg.wait_for_timeout(900)
acc = "getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()+' ink '+getComputedStyle(document.documentElement).getPropertyValue('--accInk').trim()"
with sync_playwright() as p:
    b=p.chromium.launch()
    O=page(b); signup(O,"boss@bluedrill.ng","Ada Owner")
    print("owner prompt:", O.locator("#panel").inner_text()[:140].replace("\n"," | ") if O.locator("#sheet.on").count() else "NOT SHOWN")
    with O.expect_file_chooser() as fc: O.click("[data-act=brLogo]")
    fc.value.set_files("/tmp/logo_blue.png"); O.wait_for_timeout(800)
    print("colour step:", O.locator("#panel p").first.inner_text())
    print("chips:", O.eval_on_selector_all("[data-act=brPick]","a=>a.map(x=>x.dataset.c)"))
    O.screenshot(path="/tmp/brand_owner_colour.png")
    O.click("[data-act=brSave]"); O.wait_for_timeout(500)
    print("after save:", O.evaluate(acc), "| header logo:", O.locator(".top .logo img").count(), "| sheet open:", O.locator("#sheet.on").count())
    pull(O); c=STORE["companies"][0]; print("server:", c.get("brand_color"), len(c.get("logo") or ""), c.get("brand_asked"))
    print("saved as asked:", O.evaluate("JSON.parse(localStorage.getItem('riglog:acct')||'{}').brandAsked"))
    print("owner view:", O.inner_text("#view")[:200].replace("\n"," / ")); O.click("[data-act=ownerNoTeam]"); O.wait_for_timeout(300); O.evaluate("location.hash='#more'"); O.wait_for_timeout(600); O.screenshot(path="/tmp/brand_owner_more.png"); print("owner More has button:", O.locator("[data-act=brand]").count())
    pull(O)
    # a member joins: sees the company look, no prompt, no button
    M=page(b); signup(M,"tech@gmail.com","Tunde",c["join_code"]); M.wait_for_timeout(500)
    print("member:", M.evaluate(acc), "| logo:", M.locator(".top .logo img").count(), "| prompt:", M.locator("#sheet.on").count())
    M.screenshot(path="/tmp/brand_member.png"); M.evaluate("location.hash='#more'"); M.wait_for_timeout(600); print("member More has button:", M.locator("[data-act=brand]").count())
    print("member rpc:", M.evaluate("(async()=>{const r=await window.supabase.createClient().rpc('set_company_brand',{p_company:'%s',p_color:'#ff0000',p_logo:''});return r.error?r.error.message:'CHANGED'})()" % c["id"]))
    # owner changes to a black-and-white logo: no colour found, safety yellow suggested
    O.click("[data-act=brand]"); O.wait_for_timeout(300)
    with O.expect_file_chooser() as fc: O.click("[data-act=brLogo]")
    fc.value.set_files("/tmp/logo_bw.png"); O.wait_for_timeout(800)
    print("bw logo:", O.locator("#panel p").first.inner_text())
    O.fill("#brOther","#c00000"); O.dispatch_event("#brOther","change"); O.wait_for_timeout(300)
    print("red warning shown:", "close to the red" in O.locator("#panel").inner_text())
    O.click("[data-act=brDefault]"); O.click("[data-act=brSave]"); O.wait_for_timeout(500); print("back to default:", O.evaluate(acc))
    O.set_viewport_size({"width":420,"height":900}); O.evaluate("location.hash='#dashboard'"); O.wait_for_timeout(400)
    b.close()
srv.terminate(); print("ERRORS:", errs)
