import subprocess, time, sys
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8770","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8770/index.html"
# made-up test shifts: steady, then torque and drag rise, pressure drop, losses
S=[("2026-12-01",0,6000,6180,5.0,8.0,30,2400,520,0,50,90,10.2,10.2),("2026-12-01",6,6180,6350,5.2,8.2,31,2420,520,0,55,100,10.2,10.2),
   ("2026-12-01",12,6350,6530,5.1,8.1,32,2410,520,0,50,95,10.2,10.2),("2026-12-01",18,6530,6600,5.5,10.5,44,2150,520,6,60,400,10.2,10.0)]

def pick(pg, name="Drilling"):
    pg.wait_for_timeout(400)
    if pg.locator("#ntName").count():
        pg.fill("#ntName", name); pg.click("[data-act=newTeam]"); pg.wait_for_timeout(400)
        if pg.locator("#panel [data-act=close]").is_visible(): pg.click("#panel [data-act=close]"); pg.wait_for_timeout(200)
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_context(viewport={"width":420,"height":900}).new_page()
    A.on("pageerror",lambda e: errs.append(str(e))); A.route("**/*",route)
    A.add_init_script('window.__SB=window.__SB||{"users":{},"companies":[],"members":[],"records":[]}')
    A.goto(U); A.wait_for_timeout(600)
    A.fill("#auEmail","g@x.ng"); A.fill("#auPw","longpassword1"); A.click("[data-act=auMode]"); A.click("[data-act=auSignup]"); A.wait_for_timeout(300)
    A.fill("#coName","Obi"); A.fill("#coMe2","Gospel Okon"); A.click("[data-act=coCreate]"); A.wait_for_timeout(900); A.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); A.wait_for_timeout(500); pick(A)
    A.goto(U+"#drilling"); A.wait_for_timeout(300); print("empty:", "No shift reports yet" in A.inner_text("main"))
    for i,(d,h,fr,to,dh,tq,op,spp,fl,loss,bg,mg,mi,mo) in enumerate(S):
        A.click("[data-act=newRpt]"); A.wait_for_timeout(250)
        if i==0: A.fill("#d_well","TEST-1"); A.fill("#d_from",str(fr))
        print("prefill from:", A.input_value("#d_from"), "start:", A.input_value("#d_start")) if i==1 else None
        A.fill("#d_date",d); A.fill("#d_start",str(h)); A.fill("#d_to",str(to)); A.fill("#d_dh",str(dh)); A.fill("#d_wob","25"); A.fill("#d_flow",str(fl)); A.fill("#d_spp",str(spp))
        A.fill("#d_tqon",str(tq)); A.fill("#d_pu",str(200+op)); A.fill("#d_rot","200"); A.fill("#d_loss",str(loss)); A.fill("#d_bg",str(bg)); A.fill("#d_mg",str(mg)); A.fill("#d_mwi",str(mi)); A.fill("#d_mwo",str(mo))
        if i==3: print("rop live:", A.inner_text("#d_rop"))
        A.click("[data-act=saveRpt]"); A.wait_for_timeout(300); print("saved", i, A.inner_text("#toast"))
    m=A.inner_text("main"); print("\n".join(l for l in m.split("\n") if l.strip())[:900])
    # hazard log + lookahead
    def haz(well, field, depth, typ, sev, notes):
        A.click("[data-act=newHaz]"); A.wait_for_timeout(250); A.fill("#z_well",well); A.fill("#z_field",field); A.fill("#z_depth",str(depth)); A.select_option("#z_type",typ); A.select_option("#z_sev",sev); A.fill("#z_notes",notes); A.click("[data-act=saveHaz]"); A.wait_for_timeout(300)
    haz("OFF-1","Field A",6850,"Losses","High","40 bbl/h, cured with LCM pill")
    haz("OFF-1","Field A",7300,"Tight hole","Medium","overpull 60 klb on trip")
    haz("OFF-9","Field B",6800,"Stuck pipe","High","other field")
    A.click("[data-act=newRpt]"); A.wait_for_timeout(250); A.fill("#d_field","Field A"); A.fill("#d_date","2026-12-02"); A.fill("#d_start","0"); A.fill("#d_to","6700"); A.fill("#d_dh","5"); A.click("[data-act=saveRpt]"); A.wait_for_timeout(300); print("toast:", A.inner_text("#toast"))
    m=A.inner_text("main"); i=m.find("Ahead"); print(m[i:i+260].replace("\n"," | "))
    print("own hazards section:", "Hazards logged on TEST-1" in m)
    A.screenshot(path="/home/claude/riglog/test/out/drilling.png", full_page=True)
    print("synced reports:", sum(1 for r in A.evaluate("window.__SB.records") if r["kind"]=="reports"))
    b.close()
srv.terminate(); print("ERRORS:", errs)
