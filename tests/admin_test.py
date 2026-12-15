import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8774","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8774/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def push(pg): pg.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE)
def signup(pg, email):
    pg.goto(U); pg.wait_for_timeout(500); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auMode]"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
h=lambda pg: pg.inner_text("main")[:30].replace("\n"," ")
with sync_playwright() as p:
    b=p.chromium.launch()
    G=page(b); signup(G,"me@gmail.com"); G.fill("#coName","Xco"); G.fill("#coMe2","Me Okon"); G.click("[data-act=coCreate]"); G.wait_for_timeout(900); G.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); G.wait_for_timeout(900); G.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); G.wait_for_timeout(300); print("gmail create (pilot, allowed):", "Which team" in G.inner_text("#view"))
    O=page(b); signup(O,"ceo@obidrill.com"); O.fill("#coName","Obi"); O.fill("#coMe2","CEO Okon"); O.click("[data-act=coCreate]"); O.wait_for_timeout(900); O.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); O.wait_for_timeout(900); O.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); O.wait_for_timeout(800); O.click("[data-act=ownerNoTeam]"); O.wait_for_timeout(300); pull(O)
    code=STORE["companies"][0]["join_code"]
    H=page(b); signup(H,"hr@obidrill.com"); H.fill("#coCode",code); H.fill("#coMe","Hauwa HR"); H.click("[data-act=coJoin]"); H.wait_for_timeout(600); H.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); H.wait_for_timeout(700); H.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); H.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); H.wait_for_timeout(600); H.wait_for_timeout(900); print("HR before admin:", h(H)); pull(H)
    push(O); O.goto(U+"#dashboard"); O.wait_for_timeout(300); O.goto(U+"#more"); O.wait_for_timeout(800); print("owner role options:", O.eval_on_selector("select[data-role]","s=>[...s.options].map(o=>o.text).slice(0,3)"))
    O.select_option("select[data-role]","Admin"); O.wait_for_timeout(400); print("owner:", O.inner_text("#toast")); pull(O)
    push(H); H.evaluate("dispatchEvent(new Event('online'))"); H.wait_for_timeout(1200); H.goto(U+"#dashboard"); H.wait_for_timeout(300); H.goto(U+"#more"); H.wait_for_timeout(900)
    print("HR after admin:", h(H), "| delete company btn:", H.locator("[data-act=delCompany]").count(), "| hand over:", H.locator("[data-act=xferOwner]").count())
    print("HR can manage owner row:", H.locator("tr:has-text('CEO') select[data-role]").count(), "| HR role options:", H.eval_on_selector_all("select[data-role]","ss=>ss.map(s=>[...s.options].map(o=>o.text).includes('Admin'))"))
    b.close()
srv.terminate(); print("ERRORS:", errs)
