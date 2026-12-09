import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8785","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u or "unpkg" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8785/index.html"
def page(b):
    pg=b.new_context(viewport={"width":400,"height":860}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def fresh(pg): pg.add_init_script("window.__SB="+json.dumps(STORE)); pg.reload(); pg.wait_for_timeout(900)
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.click("[data-act=auMode]"); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(400)
    if code: pg.fill("#coCode",code); pg.fill("#coMe",name); pg.click("[data-act=coJoin]")
    else: pg.fill("#coName","Blue Drilling"); pg.fill("#coMe2",name); pg.click("[data-act=coCreate]")
    pg.wait_for_timeout(900)
msg1=lambda pg: pg.inner_text("#auMsg1") if pg.locator("#auMsg1.on").count() else "(none)"
with sync_playwright() as p:
    b=p.chromium.launch()
    O=page(b); signup(O,"boss@blue.ng","Ada Owner"); O.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); O.click("[data-act=ownerNoTeam]"); O.wait_for_timeout(300); pull(O); code=STORE["companies"][0]["join_code"]
    S=page(b); S.goto(U); S.wait_for_timeout(300); print("join card note:", S.locator(".auth").count()==1)
    signup(S,"sam@blue.ng","Sam Staff",code); print("staff joined straight in:", "Which team" in S.inner_text("#view"), "| contractor flag:", S.evaluate("JSON.parse(localStorage.getItem('riglog:acct')).contractor")); pull(S)
    K=page(b); signup(K,"kunle@gmail.com","Kunle",code); print("contractor prompt:", msg1(K).split("\n")[0])
    K.screenshot(path="/tmp/ctr_prompt.png")
    K.click("[data-act=coJoinContractor]"); K.wait_for_timeout(900); print("contractor joined:", "Which team" in K.inner_text("#view"), "| flag:", K.evaluate("JSON.parse(localStorage.getItem('riglog:acct')).contractor")); pull(K)
    fresh(O); O.evaluate("location.hash='#more'"); O.wait_for_timeout(800)
    print("team table:", O.inner_text("#team").replace("\n"," / ")[:200])
    print("contractor role options:", O.eval_on_selector_all("#team tr", "rows=>rows.filter(r=>r.innerText.includes('Kunle')).map(r=>[...r.querySelectorAll('select[data-role] option')].map(o=>o.text))")[0])
    print("make owner list:", O.eval_on_selector("#xferTo","s=>[...s.options].map(o=>o.text).slice(1)"))
    O.screenshot(path="/tmp/ctr_owner.png", full_page=True)
    O.fill("input[data-until]","2020-01-01"); O.dispatch_event("input[data-until]","change"); O.wait_for_timeout(600); print("after past date:", O.inner_text("#team").replace("\n"," / ")[:200])
    pull(O); fresh(K); print("contractor after end date:", K.locator(".aumsg.on").first.inner_text() if K.locator(".aumsg.on").count() else K.inner_text("#view")[:120])
    # owner: company email only + extra domain
    O.evaluate("document.getElementById('joinRules').open=true"); O.evaluate("document.querySelector('input[name=jpol][value=company_only]').checked=true"); O.fill("#xDomains","gmail.com"); O.dispatch_event("[data-act=saveJoinRules]","click"); O.wait_for_timeout(400); print("gmail as staff domain:", O.inner_text("#jrMsg"))
    O.fill("#xDomains","@BlueGroup.com"); O.dispatch_event("[data-act=saveJoinRules]","click"); O.wait_for_timeout(600); print("rules now:", O.locator("#joinRules summary").inner_text(), "|", O.locator("#joinRules p").first.inner_text()); pull(O)
    Y=page(b); signup(Y,"yemi@yahoo.com","Yemi",code); print("personal email, company only:", msg1(Y))
    Y.screenshot(path="/tmp/ctr_blocked.png")
    G=page(b); signup(G,"gina@bluegroup.com","Gina",code); print("extra domain joins as staff:", "Which team" in G.inner_text("#view"), G.evaluate("JSON.parse(localStorage.getItem('riglog:acct')).contractor"))
    b.close()
srv.terminate(); print("ERRORS:", errs)
