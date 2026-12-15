import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8795","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8795/index.html"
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
def sync(pg): push(pg); pg.evaluate("dispatchEvent(new Event('online'))"); pg.wait_for_timeout(1300)
def create(pg, email, name, part, team=""):
    pg.goto(U); pg.wait_for_timeout(500); pg.click("[data-act=auMode]"); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(400)
    pg.fill("#coName","Blue Drilling"); pg.fill("#coMe2",name); pg.check(f"input[name=coPart][value={part}]")
    if team: pg.fill("#coTeam", team)
    pg.click("[data-act=coCreate]"); pg.wait_for_timeout(1200); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); pg.wait_for_timeout(200)
with sync_playwright() as p:
    b=p.chromium.launch()
    # 1. CEO oversees everything: no team page
    C=page(b); C.goto(U); C.wait_for_timeout(400); C.click("[data-act=auMode]"); C.fill("#auEmail","ceo@blue.ng"); C.fill("#auPw","longpassword1"); C.click("[data-act=auSignup]"); C.wait_for_timeout(400)
    print("1 question shown:", C.locator("input[name=coPart]").count(), "| team box hidden:", C.is_hidden("#coTeam")); C.screenshot(path="/tmp/r4_create.png")
    C.check("input[name=coPart][value=lead]"); print("  team box after 'lead':", C.is_visible("#coTeam")); C.check("input[name=coPart][value=lead]"); C.fill("#coName","Blue Drilling"); C.fill("#coMe2","Ada Okon"); C.click("[data-act=coCreate]"); C.wait_for_timeout(400); print("  lead with no team name:", C.inner_text("#auMsg2"))
    C.check("input[name=coPart][value=all]"); C.click("[data-act=coCreate]"); C.wait_for_timeout(1200); C.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    print("  CEO lands on:", C.inner_text("#view h2") if C.locator("#view h2").count() else C.inner_text("#view")[:40], "| team page:", "Which team" in C.inner_text("#view")); pull(C); code=STORE["companies"][0]["join_code"]
    # 2. A lead creating another company gets their team straight away
    L=page(b); create(L,"lead@red.ng","Lola Lead","lead","Maintenance"); print("2 lead lands on:", L.inner_text("#view h2") if L.locator("#view h2").count() else "", "| toast:", L.inner_text("#toast")[:60])
    # 3. overview for the CEO with two teams and some work
    D=page(b); D.goto(U); D.wait_for_timeout(300); STORE.update(D.evaluate("window.__SB")); D.close()
    T=page(b); signup(T,"tl@blue.ng","Tunde Lead",code); T.fill("#ntName","Drilling"); T.click("[data-act=newTeam]"); T.wait_for_timeout(500); T.check('input[name=seq][value="Mud Pump"]'); T.check('input[name=seq][value="Top Drive"]'); T.click("[data-act=setupDepts]"); T.wait_for_timeout(600)
    T.evaluate("location.hash='#work'"); T.wait_for_timeout(300); T.click("[data-act=newWO]"); T.wait_for_timeout(300); T.select_option("#w_eq", index=1); T.fill("#w_desc","Check liner"); T.click("[data-act=saveWO]"); T.wait_for_timeout(400); pull(T)
    H=page(b); signup(H,"h@blue.ng","Ngozi Eze",code); H.fill("#ntName","HSE"); H.click("[data-act=newTeam]"); H.wait_for_timeout(500); H.check('input[name=seq][value="Gas Detector"]'); H.click("[data-act=setupDepts]"); H.wait_for_timeout(600); pull(H)
    sync(C); C.evaluate("location.hash='#dashboard'"); C.wait_for_timeout(800)
    print("3 overview:", [r.replace("\n"," | ") for r in C.locator("#view .card:has-text('All teams at a glance') .item").all_inner_texts()])
    C.screenshot(path="/tmp/r4_overview.png", full_page=True)
    # tap the numbers: waiting for permit (All teams), then open the work order from the list
    C.evaluate("document.querySelector('[data-ov=\"*|wait\"]').click()"); C.wait_for_timeout(300)
    print("  tap 'waiting for permit':", C.inner_text("#sheet.on h2") if C.locator("#sheet.on h2").count() else "no sheet", "|", C.locator("#sheet.on [data-wo]").all_inner_texts())
    C.screenshot(path="/tmp/r4_ovsheet.png")
    C.evaluate("document.querySelector('#sheet.on [data-wo]').click()"); C.wait_for_timeout(300); print("  opened:", C.inner_text("#sheet.on h2"))
    C.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); C.wait_for_timeout(200)
    pill=C.locator("[data-ov$='|ds']").first
    if pill.count(): pill.evaluate("e=>e.click()"); C.wait_for_timeout(300); print("  tap 'due soon':", C.inner_text("#sheet.on h2"), "| items:", C.locator("#sheet.on [data-plan]").count()); C.evaluate("document.querySelector('#sheet.on [data-plan]').click()"); C.wait_for_timeout(300); print("  opened task:", C.inner_text("#sheet.on h2")[:60]); C.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    print("  filter unchanged by number taps:", C.evaluate("localStorage.getItem('riglog:deptFilter')"))
    C.evaluate("location.hash='#dashboard'"); C.wait_for_timeout(300)
    C.evaluate("document.querySelector('.item[data-team] .t').click()"); C.wait_for_timeout(400); print("  after tapping first team, filter:", C.evaluate("localStorage.getItem('riglog:deptFilter')"))
    sync(T); T.evaluate("location.hash='#dashboard'"); T.wait_for_timeout(500); print("4 team lead sees overview:", C.locator("text=All teams at a glance").count(), "/", T.locator("text=All teams at a glance").count())
    b.close()
srv.terminate(); print("ERRORS:", errs)
