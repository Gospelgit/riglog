import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; L="/tmp/libs"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8767","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
LIBS={"jspdf.umd.min.js":f"{L}/jspdf-2.5.1/package/dist/jspdf.umd.min.js","jspdf.plugin.autotable.min.js":f"{L}/jspdf-autotable-3.8.2/package/dist/jspdf.plugin.autotable.min.js","xlsx.full.min.js":f"{L}/xlsx-0.18.5/package/dist/xlsx.full.min.js"}
errs=[]
def route(r):
    u=r.request.url
    for k,v in LIBS.items():
        if u.endswith(k): return r.fulfill(path=v, content_type="application/javascript")
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "fonts.g" in u: return r.fulfill(body="", content_type="text/css")
    return r.continue_()
U="http://localhost:8767/index.html"

def pick(pg, name="Drilling"):
    pg.wait_for_timeout(400)
    if pg.locator("#ntName").count():
        pg.fill("#ntName", name); pg.click("[data-act=newTeam]"); pg.wait_for_timeout(400)
        if pg.locator("#panel [data-act=close]").is_visible(): pg.click("#panel [data-act=close]"); pg.wait_for_timeout(200)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":420,"height":900}); A=ctx.new_page()
    A.on("pageerror",lambda e: errs.append(str(e))); A.on("console",lambda m: m.type=="error" and errs.append(m.text)); A.route("**/*",route)
    A.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}')
    A.goto(U); A.wait_for_timeout(700)
    A.fill("#auEmail","g@x.ng"); A.fill("#auPw","longpassword1"); A.click("[data-act=auMode]"); A.click("[data-act=auSignup]"); A.wait_for_timeout(400)
    A.fill("#coName","Obi Drilling"); A.fill("#coMe2","Gospel Okon"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(700); pick(A)
    print("welcome:", "Set up departments" in A.inner_text("main"))
    A.click("text=Set up departments and equipment"); A.wait_for_timeout(400)
    # tick Drilling and Cementing; untick MWD; 2 mud pumps
    A.check('input[name=sdept][value="Drilling"]'); A.check('input[name=sdept][value="Cementing"]')
    A.uncheck('input[name=seq][data-dept="Drilling"][value="MWD Tool"]')
    A.fill('[data-qty="Drilling|Mud Pump"]',"2")
    A.fill("#newDept","Well Testing"); A.click("[data-act=addDept]"); A.wait_for_timeout(300)
    print("custom dept listed:", "Well Testing" in A.inner_text("#panel"))
    A.check('input[name=sdept][value="Drilling"]'); A.check('input[name=sdept][value="Cementing"]')
    A.fill('[data-qty="Drilling|Mud Pump"]',"2"); A.uncheck('input[name=seq][data-dept="Drilling"][value="MWD Tool"]')
    A.evaluate("""document.querySelectorAll('#panel .card').forEach(c=>{const d=c.querySelector('input[name=sdept]'); if(d&&d.checked) c.querySelectorAll('input[name=seq]').forEach(i=>{if(!i.parentElement.textContent.includes('already')) i.checked=true})})"""); A.uncheck('input[name=seq][data-dept="Drilling"][value="MWD Tool"]'); A.click("[data-act=setupDepts]"); A.wait_for_timeout(800); print("toast:", A.inner_text("#toast"))
    rows=A.locator("tr[data-eq]"); print("equipment rows:", rows.count())
    print("tags:", ", ".join(sorted(A.eval_on_selector_all("tr[data-eq] td:first-child","els=>els.map(e=>e.innerText)"))))
    A.select_option("#deptSel", label="Cementing"); A.wait_for_timeout(300); print("cementing filter rows:", A.locator("tr[data-eq]").count())
    A.goto(U+"#schedule"); A.wait_for_timeout(400); print("schedule tasks (cementing):", A.locator("[data-plan]").count())
    A.goto(U+"#dashboard"); A.wait_for_timeout(300); print("dash has picker:", A.locator("#deptSel").count())
    A.goto(U+"#equipment"); A.wait_for_timeout(300); A.click("[data-act=newEq]"); A.wait_for_timeout(300)
    print("new eq default dept:", A.eval_on_selector("#e_dept","s=>s.options[s.selectedIndex].text"))
    A.click("[data-act=close]"); A.wait_for_timeout(200)
    A.goto(U+"#more"); A.wait_for_timeout(500); print("more:", [l for l in A.inner_text("main").split("\n") if "·" in l and "(" in l][:1])
    print("server kinds:", sorted(set(r["kind"] for r in A.evaluate("window.__SB.records"))))
    A.screenshot(path="/home/claude/riglog/test/out/dept_equip.png", full_page=True)
    A.goto(U+"#equipment"); A.click("[data-act=setup]"); A.wait_for_timeout(300); A.screenshot(path="/home/claude/riglog/test/out/setup.png", full_page=True)
    b.close()
srv.terminate(); print("ERRORS:", errs)
