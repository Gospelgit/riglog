import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8773","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8773/index.html"
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_context(viewport={"width":420,"height":900}).new_page(); A.on("pageerror",lambda e: errs.append(str(e))); A.route("**/*",route)
    A.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}')
    A.goto(U); A.wait_for_timeout(500); A.fill("#auEmail","l@x.ng"); A.fill("#auPw","longpassword1"); A.click("[data-act=auMode]"); A.click("[data-act=auSignup]"); A.wait_for_timeout(300)
    A.fill("#coName","Obi"); A.fill("#coMe2","Lead Okon"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(800)
    A.fill("#ntName","Cementing"); A.click("[data-act=newTeam]"); A.wait_for_timeout(700)
    cards=A.locator("#panel .card label.chk[style*='font-weight']").all_inner_texts(); print("order:", [c.strip()[:30] for c in cards[:3]])
    print("ticked by default:", A.locator('#panel input[name=seq]:checked').count())
    A.check('input[name=seq][value="Cementing Unit"]'); A.fill('[data-qty="Cementing|Cementing Unit"]',"2")
    c=A.locator("#panel .card").first; c.locator("summary").click(); c.locator(".xname").fill("Choke manifold"); c.locator(".xtype").select_option("High-Pressure Treating Iron"); c.locator(".xqty").fill("2"); c.locator("[data-act=xAdd]").click()
    c.locator(".xname").fill("Steam cleaner"); c.locator(".xtype").select_option(""); c.locator("[data-act=xAdd]").click(); A.wait_for_timeout(200)
    print("extras:", c.locator(".xitem").all_inner_texts())
    c.locator(".xitem [data-act=xDel]").last.click(); print("after remove:", c.locator(".xitem").count())
    c.locator(".xname").fill("Steam cleaner"); c.locator(".xtype").select_option(""); c.locator("[data-act=xAdd]").click()
    A.click("[data-act=setupDepts]"); A.wait_for_timeout(700); print("toast:", A.inner_text("#toast"))
    print("equipment:", A.eval_on_selector_all("tr[data-eq]","rs=>rs.map(r=>r.children[0].innerText+' '+r.children[1].innerText)"))
    b.close()
srv.terminate(); print("ERRORS:", errs)
