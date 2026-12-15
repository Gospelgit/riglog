import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8794","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8794/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def push(pg): pg.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE)
def signup(pg, email, name, code=None):
    pg.goto(U); pg.wait_for_timeout(500); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auMode]"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
    if code: pg.fill("#coCode",code); pg.fill("#coMe", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coJoin]"); pg.wait_for_timeout(600); pg.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); pg.wait_for_timeout(700); pg.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); pg.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); pg.wait_for_timeout(600)
    else: pg.fill("#coName","Obi Svc"); pg.fill("#coMe2", name if " " in name.strip() else name+" Okon"); pg.click("[data-act=coCreate]"); pg.wait_for_timeout(900); pg.evaluate("localStorage.removeItem('riglog:ownerNoTeam'); dispatchEvent(new HashChangeEvent('hashchange'))"); pg.wait_for_timeout(900); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    pg.wait_for_timeout(900)
def sync(pg): push(pg); pg.evaluate("dispatchEvent(new Event('online'))"); pg.wait_for_timeout(1300)
recs=lambda k: [r["data"] for r in STORE["records"] if r["kind"]==k and not r.get("deleted")]
with sync_playwright() as p:
    b=p.chromium.launch()
    L=page(b); signup(L,"lead@o.ng","Caleb Obi"); L.fill("#ntName","Drilling"); L.click("[data-act=newTeam]"); L.wait_for_timeout(500)
    print("1 setup: checklist-to-use box:", L.locator("#panel .xtype").count(), "| hoisting heading:", L.locator("#panel b", has_text="Hoisting equipment").count(), "| drill line size box:", L.locator("#panel [data-size]").count())
    L.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); pull(L); code=STORE["companies"][0]["join_code"]
    M=page(b); signup(M,"emeka@o.ng","Emeka",code); tcode=M.evaluate("window.__SB.team_codes[0].code"); M.click("[data-act=pickTeam]"); M.fill("#tmCode",tcode); M.click("[data-act=joinTeamCode]"); M.wait_for_timeout(800)
    # 2. crew member adds equipment from setup: drill line size, crown block, an "other" item
    M.evaluate("location.hash='#more'"); M.wait_for_timeout(300); M.evaluate("document.querySelector('[data-act=setup]')?.click()"); M.wait_for_timeout(400)
    M.check('input[name=seq][value="Drill Line"]'); M.fill('[data-size="Drilling|Drill Line"]','1-3/8 in'); M.check('input[name=seq][value="Crown Block"]')
    M.evaluate("document.querySelector('#panel details').open=true"); M.fill("#panel .xname","Mud pump No. 3"); M.evaluate("document.querySelector('[data-act=xAdd]').click()"); M.wait_for_timeout(200)
    print("2 added item ticked:", M.locator("#panel .xitem .xon").first.is_checked(), "|", M.locator("#panel .xitem").first.inner_text())
    M.click("[data-act=setupDepts]"); M.wait_for_timeout(500); print("  toast:", M.inner_text("#toast")); pull(M)
    eqs=recs("equipment"); print("  equipment:", [(e["tag"],e["name"],e.get("size"),e.get("pending")) for e in eqs], "| plans:", len(recs("plans")))
    M.evaluate("location.hash='#equipment'"); M.wait_for_timeout(300); print("  list shows:", M.locator("#view .pill", has_text="Waiting for approval").count())
    # 3. supervisor approves on Today
    sync(L); L.evaluate("location.hash='#dashboard'"); L.wait_for_timeout(500); print("3 lead Today card:", L.locator("#view .card h3", has_text="Equipment to approve").count(), "| items:", L.locator("[data-act=eqYes]").count())
    for _ in range(3): L.evaluate("document.querySelector('[data-act=eqYes]').click()"); L.wait_for_timeout(300)
    pull(L); eqs=recs("equipment"); print("  after approval: pending", [e.get("pending") for e in eqs], "| plans:", len(recs("plans")), "| mud pump got checks:", any(p.get("equipmentId")==[e for e in eqs if "Mud pump" in e["name"]][0]["id"] for p in recs("plans")))
    # 4. supervisor role sees the code and removes a member
    S=page(b); signup(S,"sam@o.ng","Sam Super",code); S.click("[data-act=pickTeam]"); S.fill("#tmCode",tcode); S.click("[data-act=joinTeamCode]"); S.wait_for_timeout(800); pull(S)
    [m for m in STORE["members"] if m["name"]=="Sam Super"][0]["role"]="Supervisor"; push(S); S.reload(); S.add_init_script("window.__SB="+json.dumps(STORE)); S.reload(); S.wait_for_timeout(1000)
    S.evaluate("location.hash='#more'"); S.wait_for_timeout(800); print("4 supervisor sees team code:", S.inner_text("#myCode"))
    print("  remove buttons:", S.locator("[data-act=rmTeam]").count()); S.on("dialog", lambda d: d.accept()); S.evaluate("document.querySelector('[data-act=rmTeam]').click()"); S.wait_for_timeout(600); print("  toast:", S.inner_text("#toast")); pull(S)
    print("  Emeka team now:", [m["team"] for m in STORE["members"] if m["name"].startswith("Emeka")])
    M.evaluate("location.hash='#more'"); M.wait_for_timeout(300); print("  member has remove buttons:", M.locator("[data-act=rmTeam]").count(), "| sees code:", M.locator("#myCode").count())
    # 5. who needs approval when adding equipment: supervisor no; any other role in the team yes; Owner no
    def needs(pg):
        pg.evaluate("location.hash='#equipment'"); pg.wait_for_timeout(400); pg.evaluate("document.querySelector('[data-act=newEq]').click()"); pg.wait_for_timeout(300)
        r=pg.locator("#sheet.on", has_text="supervisor will approve").count()>0; pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); return r
    def as_role(role):
        pull(S); [m for m in STORE["members"] if m["name"]=="Sam Super"][0]["role"]=role; push(S); S.evaluate("localStorage.clear()") if False else None
        S.add_init_script("window.__SB="+json.dumps(STORE)); S.reload(); S.wait_for_timeout(1200); return needs(S)
    for role in ["Supervisor","Rig Manager","Company Man","HSE Officer","Technician"]: print("5", role, "needs approval:", as_role(role))
    print("  owner/lead needs approval:", needs(L))
    # 6. owner who oversees (no team) adds to Drilling, which has supervisors: needs approval; approver sees same-type equipment
    pull(S); o=[m for m in STORE["members"] if m["name"]=="Caleb Obi"][0]; drill=o["team"]; o["team"]=None; o["team_lead"]=False
    [m for m in STORE["members"] if m["name"]=="Sam Super"][0]["role"]="Supervisor"; L.add_init_script("window.__SB="+json.dumps(STORE)); L.evaluate("localStorage.setItem('riglog:ownerNoTeam','true')"); L.reload(); L.wait_for_timeout(1500)
    L.evaluate("location.hash='#equipment'"); L.wait_for_timeout(400); L.evaluate("document.querySelector('[data-act=newEq]').click()"); L.wait_for_timeout(300)
    L.select_option("#e_dept", drill); L.fill("#e_tag","MP-09"); L.fill("#e_name","Mud pump No. 1"); L.evaluate("[...document.querySelectorAll('#e_type option')].some(o=>o.value=='Mud Pump') && (document.querySelector('#e_type').value='Mud Pump')")
    L.evaluate("document.querySelector('#sheet.on [data-act=saveEq]')?.click()"); L.wait_for_timeout(500); print("6 owner add toast:", L.inner_text("#toast")); pull(L)
    new=[e for e in recs("equipment") if e["tag"]=="MP-09"]; print("  owner's item pending:", new and new[0].get("pending"), "| owner sees approve card:", L.locator("[data-act=eqYes]").count())
    S.add_init_script("window.__SB="+json.dumps(STORE)); S.reload(); S.wait_for_timeout(1200); S.evaluate("location.hash='#dashboard'"); S.wait_for_timeout(500)
    print("  supervisor card:", S.locator("#view .item", has_text="MP-09").inner_text().replace("\n"," | "))
    b.close()
srv.terminate(); print("ERRORS:", errs)
