import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8771","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8771/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
tabs=lambda pg: [a.inner_text() for a in pg.locator("#tabs a").all() if a.is_visible()]
with sync_playwright() as p:
    b=p.chromium.launch(); A=page(b); A.goto(U); A.wait_for_timeout(600)
    A.fill("#auEmail","owner@x.ng"); A.fill("#auPw","longpassword1"); A.click("[data-act=auMode]"); A.click("[data-act=auSignup]"); A.wait_for_timeout(300)
    A.fill("#coName","Obi"); A.fill("#coMe2","Caleb Okon"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(800)
    print("owner gate:", A.inner_text("main")[:28].replace("\n"," "), "| tabs hidden:", not A.is_visible("#tabs"))
    A.fill("#ntName","Drilling"); A.click("[data-act=newTeam]"); A.wait_for_timeout(500)
    print("setup sheet opened:", A.is_visible("#panel") and "Departments and equipment" in A.inner_text("#panel"))
    A.evaluate("""document.querySelectorAll('#panel .card').forEach(c=>{const d=c.querySelector('input[name=sdept]'); if(d&&d.checked) c.querySelectorAll('input[name=seq]').forEach(i=>{if(!i.parentElement.textContent.includes('already')) i.checked=true})})"""); A.click("[data-act=setupDepts]"); A.wait_for_timeout(700); print("toast:", A.inner_text("#toast"))
    print("owner tabs:", tabs(A))
    STORE.clear(); STORE.update(A.evaluate("window.__SB")); code=STORE["companies"][0]["join_code"]
    B=page(b); B.goto(U); B.wait_for_timeout(600)
    B.fill("#auEmail","cem@x.ng"); B.fill("#auPw","longpassword2"); B.click("[data-act=auMode]"); B.click("[data-act=auSignup]"); B.wait_for_timeout(300)
    B.fill("#coCode",code); B.fill("#coMe","Ada Okon"); B.click("[data-act=coJoin]"); B.wait_for_timeout(600); B.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); B.wait_for_timeout(700); B.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); B.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); B.wait_for_timeout(600); B.wait_for_timeout(1000)
    print("member gate:", B.inner_text("main")[:28].replace("\n"," "), "| existing team offered:", B.locator("[data-act=pickTeam]").count())
    B.fill("#ntName","Cementing"); B.click("[data-act=newTeam]"); B.wait_for_timeout(500); B.evaluate("""document.querySelectorAll('#panel .card').forEach(c=>{const d=c.querySelector('input[name=sdept]'); if(d&&d.checked) c.querySelectorAll('input[name=seq]').forEach(i=>{if(!i.parentElement.textContent.includes('already')) i.checked=true})})"""); B.click("[data-act=setupDepts]"); B.wait_for_timeout(700)
    print("cementing tabs:", tabs(B))
    B.goto(U+"#equipment"); B.wait_for_timeout(400); print("cementing sees:", sorted(B.eval_on_selector_all("tr[data-eq] td:first-child","e=>e.map(x=>x.innerText)")), "| picker:", B.locator("#deptSel").count(), "| pill:", B.locator("main .pill.b").first.inner_text())
    B.goto(U+"#drilling"); B.wait_for_timeout(300); print("cementing #drilling redirects:", B.inner_text("main")[:20].replace("\n"," "))
    STORE.clear(); STORE.update(B.evaluate("window.__SB"))
    A.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE); A.evaluate("dispatchEvent(new Event('online'))"); A.wait_for_timeout(1200)
    A.goto(U+"#equipment"); A.wait_for_timeout(400); A.select_option("#deptSel","all"); A.wait_for_timeout(300)
    print("owner all:", A.locator("tr[data-eq]").count(), "| owner tabs:", tabs(A))
    A.select_option("#deptSel", label="Cementing"); A.wait_for_timeout(300); print("owner viewing cementing tabs:", tabs(A))
    b.close()
srv.terminate(); print("ERRORS:", errs)
