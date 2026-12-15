import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog/app"; L="/tmp/libs"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8766","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
LIBS={"jspdf.umd.min.js":f"{L}/jspdf-2.5.1/package/dist/jspdf.umd.min.js","jspdf.plugin.autotable.min.js":f"{L}/jspdf-autotable-3.8.2/package/dist/jspdf.plugin.autotable.min.js","xlsx.full.min.js":f"{L}/xlsx-0.18.5/package/dist/xlsx.full.min.js"}
STORE={"users":{},"companies":[],"members":[],"records":[]}
errs=[]
def route(r):
    u=r.request.url
    for k,v in LIBS.items():
        if u.endswith(k): return r.fulfill(path=v, content_type="application/javascript")
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "fonts.g" in u: return r.fulfill(body="", content_type="text/css")
    return r.continue_()
U="http://localhost:8766/index.html"
def newpage(b):
    ctx=b.new_context(viewport={"width":420,"height":860}); pg=ctx.new_page()
    pg.on("pageerror",lambda e: errs.append(str(e))); pg.on("console",lambda m: m.type=="error" and errs.append(m.text))
    pg.route("**/*",route); return ctx,pg
def load(pg, h=""):
    pg.add_init_script("window.__SB="+json.dumps(STORE)+";") if not getattr(pg,"_init",0) else None; pg._init=1
    pg.evaluate("s=>{window.__SBNEXT=s}", STORE) if pg.url.startswith("http") else None
    pg.goto(U+h); pg.wait_for_timeout(700)
def pullstore(pg):  # copy page store back to python (the shared "server")
    global STORE; STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def pushstore(pg):
    pg.evaluate("s=>{const t=window.__SB; Object.keys(t).forEach(k=>delete t[k]); Object.assign(t,s)}", STORE)
def main(pg): return pg.inner_text("main")

def pick(pg, name="Drilling"):
    pg.wait_for_timeout(400)
    if pg.locator("#ntName").count():
        pg.fill("#ntName", name); pg.click("[data-act=newTeam]"); pg.wait_for_timeout(400)
        if pg.locator("#panel [data-act=close]").is_visible(): pg.click("#panel [data-act=close]"); pg.wait_for_timeout(200)
with sync_playwright() as p:
    b=p.chromium.launch()
    # --- Device A: owner signs up, creates company, adds data
    ca,A=newpage(b); A.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); A.goto(U); A.wait_for_timeout(800)
    assert "Sign in" in main(A) and "Create an account" in main(A), main(A)[:200]
    assert not A.is_visible("#tabs")
    A.fill("#auEmail","caleb@co.ng"); A.fill("#auPw","short"); A.click("[data-act=auMode]"); A.click("[data-act=auSignup]"); A.wait_for_timeout(300); print("short pw:", A.inner_text("#auMsg"))
    A.fill("#auPw","longpassword1"); A.click("[data-act=auSignup]"); A.wait_for_timeout(500)
    assert "Set up your company" in main(A)
    A.fill("#coName","Obi Drilling Services"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(300); pick(A); print("no name:", A.inner_text("#auMsg2"))
    A.fill("#coMe2","Caleb Obi"); A.check("input[name=coPart][value=lead]"); A.fill("#coTeam","Drilling"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(700); pick(A)
    print("A after create:", main(A)[:60].replace("\n"," | "), "| sync:", A.inner_text("#sync"))
    A.click("text=Load sample data to try it"); A.wait_for_timeout(1500)
    print("A sync:", A.inner_text("#sync"), "| server records:", A.evaluate("window.__SB.records.length"))
    A.goto(U+"#more"); A.wait_for_timeout(800)
    code=A.evaluate("window.__SB.companies[0].join_code"); print("join code shown:", code in main(A), "| team:", A.inner_text("#team").replace("\n"," | "))
    pullstore(A)
    # --- Device B: technician joins with code, sees data
    cb,B=newpage(b); B.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); B.goto(U); B.wait_for_timeout(600)
    B.fill("#auEmail","tech@co.ng"); B.fill("#auPw","longpassword2"); B.click("[data-act=auMode]"); B.click("[data-act=auSignup]"); B.wait_for_timeout(400)
    B.fill("#coCode","WRONG123"); B.fill("#coMe","Emeka Okon"); B.click("[data-act=coJoin]"); B.wait_for_timeout(600); B.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); B.wait_for_timeout(700); B.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); B.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); B.wait_for_timeout(600); B.wait_for_timeout(300); print("bad code:", B.inner_text("#auMsg"))
    B.fill("#coCode",code.lower()); B.click("[data-act=coJoin]"); B.wait_for_timeout(600); B.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); B.wait_for_timeout(700); B.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); B.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); B.wait_for_timeout(600); B.wait_for_timeout(1200)
    tcode=B.evaluate("window.__SB.team_codes[0].code"); B.click("[data-act=pickTeam]"); B.fill("#tmCode",tcode); B.click("[data-act=joinTeamCode]"); B.wait_for_timeout(800)
    nEqA=A.evaluate("Object.keys(window.__SB.records).length"); 
    print("B equipment rows:", B.locator("tbody tr").count() if False else "", "| B sync:", B.inner_text("#sync"))
    B.goto(U+"#equipment"); B.wait_for_timeout(600); print("B sees equipment:", B.locator("tr[data-eq]").count())
    # --- B goes offline, edits, comes back
    cb.set_offline(True); B.wait_for_timeout(200)
    B.locator("tr[data-eq]").first.click(); B.wait_for_timeout(300)
    B.fill("#e_name","Drawworks OFFLINE EDIT")
    B.locator("#panel [data-act^=saveEq]").first.click(); B.wait_for_timeout(400)
    print("B offline sync label:", B.inner_text("#sync"))
    print("B outbox kept:", B.evaluate("JSON.parse(localStorage.getItem('riglog:outbox')).length"), "| still signed in:", "Sign in" not in main(B))
    cb.set_offline(False); B.evaluate("dispatchEvent(new Event('online'))"); B.wait_for_timeout(1500)
    print("B back online:", B.inner_text("#sync"), "| server has edit:", B.evaluate("window.__SB.records.some(r=>JSON.stringify(r.data).includes('OFFLINE EDIT'))"))
    pullstore(B); pushstore(A)
    A.evaluate("dispatchEvent(new Event('online'))"); A.wait_for_timeout(1200); A.goto(U+"#equipment"); A.wait_for_timeout(500)
    print("A sees B's edit:", "OFFLINE EDIT" in main(A))
    # owner changes role
    A.goto(U+"#more"); A.wait_for_timeout(800); A.select_option("select[data-role]","Supervisor"); A.wait_for_timeout(300); print("role:", A.inner_text("#toast"))
    # delete propagates
    A.goto(U+"#more"); A.click("[data-act=clearDemo]"); A.wait_for_timeout(1500); pullstore(A); pushstore(B)
    B.evaluate("dispatchEvent(new Event('online'))"); B.wait_for_timeout(1500); B.goto(U+"#equipment"); B.wait_for_timeout(400)
    print("B equipment after A cleared sample:", B.locator("tr[data-eq]").count())
    # isolation: another company cannot see
    cc,C=newpage(b); C.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); C.goto(U); C.wait_for_timeout(600)
    C.fill("#auEmail","other@x.ng"); C.fill("#auPw","longpassword3"); C.click("[data-act=auMode]"); C.click("[data-act=auSignup]"); C.wait_for_timeout(300)
    C.fill("#coName","Other Co"); C.fill("#coMe2","Ola Okon"); C.click("[data-act=coCreate]"); C.wait_for_timeout(900); C.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); C.wait_for_timeout(900); C.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); C.wait_for_timeout(800); pick(C)
    print("C (other company) sees:", C.inner_text("main")[:40].replace("\n"," "))
    # sign out
    B.goto(U+"#more"); B.wait_for_timeout(400); B.on("dialog", lambda d: d.accept()); B.click("[data-act=signOut]"); B.wait_for_timeout(400); print("B signed out:", "Create an account" in main(B))
    A.screenshot(path="/home/claude/riglog/test/out/more_company.png", full_page=True)
    b.close()
srv.terminate(); print("ERRORS:", errs)
