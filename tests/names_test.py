import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8792","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8792/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def push(pg): pg.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE)
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auMode]"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
    if code: pg.fill("#coCode",code); pg.fill("#coMe", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coJoin]"); pg.wait_for_timeout(600); pg.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); pg.wait_for_timeout(700); pg.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); pg.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); pg.wait_for_timeout(600)
    else: pg.fill("#coName","Obi Svc"); pg.fill("#coMe2", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    pg.wait_for_timeout(900)
with sync_playwright() as p:
    b=p.chromium.launch()
    O=page(b); O.goto(U); O.wait_for_timeout(500); O.fill("#auEmail","boss@blue.ng"); O.fill("#auPw","longpassword1"); O.click("[data-act=auMode]"); O.click("[data-act=auSignup]"); O.wait_for_timeout(400)
    O.fill("#coName","Blue Drilling"); O.fill("#coMe2","Caleb"); O.click("[data-act=coCreate]"); O.wait_for_timeout(400); print("one word:", O.inner_text("#auMsg2"))
    O.fill("#coMe2","  caleb   memeh "); O.click("[data-act=coCreate]"); O.wait_for_timeout(900); O.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); pull(O)
    print("saved as:", STORE["members"][0]["name"]); code=STORE["companies"][0]["join_code"]
    M=page(b); M.goto(U); M.wait_for_timeout(500); M.fill("#auEmail","c2@blue.ng"); M.fill("#auPw","longpassword1"); M.click("[data-act=auMode]"); M.click("[data-act=auSignup]"); M.wait_for_timeout(400)
    M.fill("#coCode",code); M.fill("#coMe","Caleb Memeh"); M.click("[data-act=coJoin]"); M.wait_for_timeout(700); print("same name:", M.inner_text("#auMsg1"))
    M.fill("#coMe","Caleb O. Memeh"); M.click("[data-act=coJoin]"); M.wait_for_timeout(900); print("with initial joins:", "Which team" in M.inner_text("#view")); pull(M)
    print("header initials:", M.inner_text("#meAv"))
    # rename to a taken name in More
    M.click("[data-act=ownerNoTeam]") if M.locator("[data-act=ownerNoTeam]").count() else None
    M.evaluate("location.hash='#more'"); M.wait_for_timeout(600)
    if M.locator("#meName").count():
        M.fill("#meName","CALEB memeh"); M.evaluate("document.querySelector('[data-act=saveMe]').click()"); M.wait_for_timeout(500); print("rename to taken:", M.inner_text("#toast"))
    # an older one-word name gets a nudge on Today
    STORE["members"][0]["name"]="Ada"; O.add_init_script("window.__SB="+json.dumps(STORE)); O.evaluate("localStorage.setItem('riglog:me', JSON.stringify({name:'Ada'}))"); O.reload(); O.wait_for_timeout(1000)
    O.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); O.click("[data-act=ownerNoTeam]") if O.locator("[data-act=ownerNoTeam]").count() else None
    O.evaluate("location.hash='#dashboard'"); O.wait_for_timeout(500); print("nudge:", O.locator("#view .card:has-text('Add your full name')").count())
    O.evaluate("location.hash='#more'"); O.wait_for_timeout(600); O.fill("#meName","Ada Okon"); O.evaluate("document.querySelector('[data-act=saveMe]').click()"); O.wait_for_timeout(600)
    O.fill("#meName","caleb o. memeh"); O.evaluate("document.querySelector('[data-act=saveMe]').click()"); O.wait_for_timeout(500); print("rename to taken:", O.inner_text("#toast"))
    print("after fix:", O.inner_text("#toast"), "| initials:", O.inner_text("#meAv"), "| team list:", O.locator("#team .av").count()); O.screenshot(path="/tmp/names_more.png")
    b.close()
srv.terminate(); print("ERRORS:", errs)
