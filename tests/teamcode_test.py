import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8772","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8772/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def push(pg): pg.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE)
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auMode]"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
    if code: pg.fill("#coCode",code); pg.fill("#coMe", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coJoin]"); pg.wait_for_timeout(600); pg.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); pg.wait_for_timeout(700); pg.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); pg.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); pg.wait_for_timeout(600)
    else: pg.fill("#coName","Obi"); pg.fill("#coMe2", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900); pg.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); pg.wait_for_timeout(900); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    pg.wait_for_timeout(900)
h=lambda pg: pg.inner_text("main")[:40].replace("\n"," ")
with sync_playwright() as p:
    b=p.chromium.launch()
    O=page(b); signup(O,"ceo@x.ng","CEO"); print("owner:", h(O)); O.click("[data-act=ownerNoTeam]"); O.wait_for_timeout(300); print("owner after skip:", h(O)); pull(O)
    code=STORE["companies"][0]["join_code"]
    L=page(b); signup(L,"lead@x.ng","Lead",code); print("lead:", h(L))
    L.fill("#ntName","Cementing"); L.click("[data-act=newTeam]"); L.wait_for_timeout(700); print("lead toast:", L.inner_text("#toast"))
    L.evaluate("""document.querySelectorAll('#panel .card').forEach(c=>{const d=c.querySelector('input[name=sdept]'); if(d&&d.checked) c.querySelectorAll('input[name=seq]').forEach(i=>{if(!i.parentElement.textContent.includes('already')) i.checked=true})})"""); L.click("[data-act=setupDepts]"); L.wait_for_timeout(600); L.goto(U+"#more"); L.wait_for_timeout(700); tcode=L.inner_text("#myCode"); print("team code shown:", tcode); pull(L)
    M=page(b); signup(M,"mem@x.ng","Mem",code); print("member:", h(M), "| teams listed:", M.locator("[data-act=pickTeam]").count())
    M.click("[data-act=pickTeam]"); M.wait_for_timeout(200); M.fill("#tmCode","WRONG1"); M.click("[data-act=joinTeamCode]"); M.wait_for_timeout(300); print("wrong code:", M.inner_text("#toast"))
    M.click("summary:has-text(\"I don't have the code\")"); M.fill("#tmMsg","new cementer on Rig 4"); M.click("[data-act=reqTeam]"); M.wait_for_timeout(500); print("member after request:", h(M)); pull(M)
    push(L); L.goto(U+"#dashboard"); L.wait_for_timeout(800); print("lead sees request:", L.locator("[data-act=reqYes]").count(), L.inner_text("#reqBox")[:80].replace("\n"," "))
    L.click("[data-act=reqYes]"); L.wait_for_timeout(400); print("lead:", L.inner_text("#toast")); pull(L)
    push(M); M.click("[data-act=checkTeam]"); M.wait_for_timeout(1200); print("member:", M.inner_text("#toast"), "|", h(M))
    M.goto(U+"#equipment"); M.wait_for_timeout(500); print("member sees lead's equipment:", M.locator("tr[data-eq]").count()); pull(M)
    N=page(b); signup(N,"n@x.ng","Nkem",code); N.click("[data-act=pickTeam]"); N.fill("#tmCode",tcode.lower()); N.click("[data-act=joinTeamCode]"); N.wait_for_timeout(800); print("code join:", N.inner_text("#toast"))
    N.goto(U+"#equipment"); N.wait_for_timeout(500); print("N sees:", N.locator("tr[data-eq]").count())
    N.goto(U+"#more"); N.wait_for_timeout(400); print("N code visible (not lead):", N.locator("#myCode").count(), "| team line:", [l for l in N.inner_text("main").split("\n") if "Cementing" in l][:1])
    # lead hands over to Mem via More
    pull(N); push(L); L.goto(U+"#dashboard"); L.wait_for_timeout(300); L.goto(U+"#more"); L.wait_for_timeout(900)
    L.click("[data-act=leaveCo]"); L.click("[data-act=leaveCo]"); L.wait_for_timeout(500); print("lead leave:", L.inner_text("#toast"))
    L.goto(U+"#more"); L.wait_for_timeout(600); L.click("[data-act=changeTeam]"); L.wait_for_timeout(400); print("lead change team:", L.inner_text("main")[:120].replace("\n"," "))
    L.click("[data-act=goHandover]"); L.wait_for_timeout(900)
    print("lead checkbox gone:", L.locator("[data-mlead]").count() == 0)
    L.select_option("#leadTo", label="Mem Okon"); L.click("[data-act=giveLead]"); L.click("[data-act=giveLead]"); L.wait_for_timeout(800)
    print("handover:", L.inner_text("#toast"), "| lead still?", L.evaluate("JSON.parse(localStorage.getItem('riglog:acct')).teamLead"))
    b.close()
srv.terminate(); print("ERRORS:", errs)
