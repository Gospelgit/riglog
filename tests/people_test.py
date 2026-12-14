import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8768","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8768/index.html"

def pick(pg, name="Drilling"):
    pg.wait_for_timeout(400)
    if pg.locator("#ntName").count():
        pg.fill("#ntName", name); pg.click("[data-act=newTeam]"); pg.wait_for_timeout(400)
        if pg.locator("#panel [data-act=close]").is_visible(): pg.click("#panel [data-act=close]"); pg.wait_for_timeout(200)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":420,"height":900}); A=ctx.new_page()
    A.on("pageerror",lambda e: errs.append(str(e))); A.route("**/*",route)
    A.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}')
    A.goto(U); A.wait_for_timeout(600)
    A.fill("#auEmail","g@x.ng"); A.fill("#auPw","longpassword1"); A.click("[data-act=auMode]"); A.click("[data-act=auSignup]"); A.wait_for_timeout(300)
    A.fill("#coName","Obi Drilling"); A.fill("#coMe2","Gospel Okon"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(500); pick(A)
    A.click("[data-act=demo]"); A.wait_for_timeout(800)
    # add two fake members directly to the shared store
    A.evaluate("""()=>{const c=window.__SB.companies[0]; window.__SB.members.push({company_id:c.id,user_id:'u2',name:'Emeka',role:'Technician'},{company_id:c.id,user_id:'u3',name:'Ada',role:'Supervisor'})}""")
    A.goto(U+"#more"); A.wait_for_timeout(700); print("team:", A.inner_text("#team").replace("\n"," | ").replace("\t"," "))
    rm=A.locator("[data-act=rmMember][data-name=Emeka]"); rm.click(); rm.click(); A.wait_for_timeout(500); print("after remove:", A.inner_text("#toast"), "|", A.inner_text("#team").replace("\n"," | ").replace("\t"," "))
    A.click("[data-act=leaveCo]"); A.click("[data-act=leaveCo]"); A.wait_for_timeout(400); print("owner leave:", A.inner_text("#toast"))
    A.goto(U+"#more"); A.wait_for_timeout(700); A.click("summary:has-text('Hand over ownership')"); A.select_option("#xferTo", label="Ada · Supervisor")
    A.click("[data-act=xferOwner]"); A.click("[data-act=xferOwner]"); A.wait_for_timeout(600); print("xfer:", A.inner_text("#toast"), "| my role:", A.evaluate("JSON.parse(localStorage.getItem('riglog:acct')).role"))
    print("delete company visible for non-owner:", A.locator("[data-act=delCompany]").count())
    A.click("[data-act=leaveCo]"); A.click("[data-act=leaveCo]"); A.wait_for_timeout(600); print("leave:", A.inner_text("#toast"), "| screen:", A.inner_text("main")[:30].replace("\n"," "), "| local equipment:", A.evaluate("Object.keys(localStorage).length"))
    # new company, delete it
    A.fill("#coName","Test Co"); A.fill("#coMe2","Gospel Okon"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(600); pick(A)
    A.goto(U+"#more"); A.wait_for_timeout(500); A.click("summary:has-text('Delete company')"); A.fill("#delCoName","wrong"); A.click("[data-act=delCompany]"); A.click("[data-act=delCompany]"); A.wait_for_timeout(400); print("wrong name:", A.inner_text("#toast"))
    A.fill("#delCoName","test co"); A.click("[data-act=delCompany]"); A.wait_for_timeout(600)
    print("deleted:", A.inner_text("#toast"), "| screen:", A.inner_text("main")[:30].replace("\n"," "), "| companies left:", [c["name"] for c in A.evaluate("window.__SB.companies")])
    b.close()
srv.terminate(); print("ERRORS:", errs)
