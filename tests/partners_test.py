import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8797","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u or "unpkg" in u or "jsdelivr" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8797/index.html"
def page(b):
    pg=b.new_context(viewport={"width":420,"height":900}).new_page(); pg.on("pageerror",lambda e: errs.append(str(e))); pg.route("**/*",route)
    pg.add_init_script("window.__SB=window.__SB||"+json.dumps(STORE)); return pg
def pull(pg): STORE.clear(); STORE.update(pg.evaluate("window.__SB"))
def push(pg): pg.evaluate("s=>{const t=window.__SB;Object.keys(t).forEach(k=>delete t[k]);Object.assign(t,s)}", STORE)
def sync(pg, ms=1500): push(pg); pg.evaluate("dispatchEvent(new Event('online'))"); pg.wait_for_timeout(ms); pull(pg)
def js(pg, s): pg.evaluate(s); pg.wait_for_timeout(400)
def click(pg, sel): pg.evaluate("s=>document.querySelector(s).click()", sel); pg.wait_for_timeout(500)
def createco(pg, email, name, co, part, team=""):
    pg.goto(U); pg.wait_for_timeout(500); pg.click("[data-act=auMode]"); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(400)
    pg.fill("#coName",co); pg.fill("#coMe2",name); pg.check(f"input[name=coPart][value={part}]")
    if team: pg.fill("#coTeam", team)
    pg.click("[data-act=coCreate]"); pg.wait_for_timeout(1200); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); pg.wait_for_timeout(300)
def joinco(pg, email, name, code, team):
    pg.goto(U); pg.wait_for_timeout(500); pg.click("[data-act=auMode]"); pg.fill("#auEmail",email); pg.fill("#auPw","longpassword1"); pg.click("[data-act=auSignup]"); pg.wait_for_timeout(300)
    pg.fill("#coCode",code); pg.fill("#coMe",name); pg.click("[data-act=coJoin]"); pg.wait_for_timeout(600); pg.evaluate("document.querySelector('[data-act=coJoinRequest]')?.click()"); pg.wait_for_timeout(700)
    pg.evaluate("window.__SB.members.forEach(m=>m.approved=true)"); pg.evaluate("document.querySelector('[data-act=waitCheck]')?.click()"); pg.wait_for_timeout(800)
    pg.fill("#ntName",team); pg.click("[data-act=newTeam]"); pg.wait_for_timeout(700); pg.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()"); pg.wait_for_timeout(500)
def setrole(pg, name, role):
    pull(pg); [m for m in STORE["members"] if m["name"]==name][0]["role"]=role; pg.add_init_script("window.__SB="+json.dumps(STORE)); pg.reload(); pg.wait_for_timeout(1500); pull(pg)
inbox=lambda pg: [t.replace("\n"," | ") for t in pg.locator("#view [data-inbox] .t").all_inner_texts()]
co=lambda n: [c for c in STORE["companies"] if c["name"]==n][0]
with sync_playwright() as p:
    b=p.chromium.launch()
    A=page(b); createco(A,"ada@shell.ng","Ada Okon","Shell Lite","all"); pull(A)
    B=page(b); B.on("console", lambda m: print("  B console:", m.text[:200]) if m.type in ("error","warning") else None); createco(B,"bola@obi.ng","Bola Obi","Obi Drilling","lead","Drilling"); pull(B)
    H=page(b); joinco(H,"hope@shell.ng","Hope Eze",co("Shell Lite")["join_code"],"HSE"); setrole(H,"Hope Eze","HSE Officer"); sync(H)
    K=page(b); joinco(K,"hassan@obi.ng","Hassan Musa",co("Obi Drilling")["join_code"],"HSE"); setrole(K,"Hassan Musa","HSE Officer"); sync(K)
    # 1. A links to B
    sync(A); js(A,"location.hash='#more'"); print("1 A sees card:", A.locator("text=Linked companies").count())
    js(A,"document.querySelector('#view details summary b')"); A.evaluate("[...document.querySelectorAll('#view details')].find(d=>d.innerText.includes('Link a company')).open=true")
    A.fill("#lkCode", co("Obi Drilling")["join_code"]); A.select_option("#lkRel","contractor"); click(A,"[data-pa=linkAsk]"); print("  toast:", A.inner_text("#toast")); pull(A)
    print("  A list:", A.locator("#view .item", has_text="Obi Drilling").first.inner_text().replace("\n"," | "))
    sync(B); js(B,"location.hash='#dashboard'"); print("  B inbox:", inbox(B))
    js(B,"location.hash='#more'"); click(B,"[data-pa=linkYes]"); print("  B accepts:", B.inner_text("#toast")); pull(B)
    print("  B list:", B.locator("#view .item", has_text="Shell Lite").first.inner_text().replace("\n"," | "))
    # 2. A sends a job request (default: A's HSE approves the permit)
    sync(A); js(A,"location.hash='#work'"); click(A,"[data-wm=req]"); click(A,"[data-pa=newReq]")
    A.fill("#rq_title","Service mud pump MP-01"); A.fill("#rq_det","Liner leak on pump 1"); A.fill("#rq_site","Rig 2"); A.fill("#rq_due","10 Jan")
    print("2 default approver:", A.eval_on_selector("#rq_appr","e=>e.selectedOptions[0].text")); click(A,"[data-pa=sendReq]"); print("  toast:", A.inner_text("#toast")); pull(A)
    print("  A requests:", A.locator("#view [data-pa=openReq]").all_inner_texts())
    B.evaluate("window.__toasts=[]; new MutationObserver(()=>__toasts.push(document.querySelector('#toast').innerText)).observe(document.querySelector('#toast'),{childList:true,characterData:true,subtree:true})")
    # 3. B accepts
    sync(B); js(B,"location.hash='#dashboard'"); print("3 B inbox:", inbox(B))
    click(B,"#view [data-inbox^=jobreq]"); print("  sheet:", B.inner_text("#sheet.on h2")); click(B,"[data-pa=acceptReq]"); print("  toast:", B.inner_text("#toast")); B.wait_for_timeout(800); pull(B); sync(B)
    wo=[r["data"] for r in STORE["records"] if r["kind"]=="workorders" and r["data"].get("requestId")]; ptw=[r["data"] for r in STORE["records"] if r["kind"]=="ptws" and r["data"].get("requestId")]
    print("  B work order:", wo[0]["no"], wo[0]["status"], "| permit:", ptw[0]["no"], ptw[0]["status"], "| request status:", STORE["jreqs"][0]["status"], STORE["jreqs"][0]["wo_no"])
    # 4. B's HSE: no approve item (A approves), fills the permit
    sync(K); js(K,"location.hash='#dashboard'"); print("4 B HSE inbox:", inbox(K))
    print("  B HSE has permit:", K.evaluate("id=>!!__riglog.S.ptws[id]", ptw[0]["id"]), "| permits:", K.evaluate("Object.keys(__riglog.S.ptws).length")); K.evaluate("id=>__riglog.ptwForm(id)", ptw[0]["id"]); K.wait_for_timeout(300)
    print("  permit sheet note:", K.locator("#sheet.on .aumsg.info").first.inner_text()[:110] if K.locator("#sheet.on .aumsg.info").count() else "none", "| sign box:", K.locator("#sheet.on canvas[data-pad=appr]").count())
    K.evaluate("document.querySelector('#sheet.on input[type=checkbox][value=\"Hot work\"]').checked=true"); click(K,"#sheet.on [data-act=savePTW]"); print("  saved:", K.inner_text("#toast")); K.wait_for_timeout(1200); pull(K); sync(K)
    print("  request permit summary:", STORE["jreqs"][0]["permit"] and (STORE["jreqs"][0]["permit"]["no"], STORE["jreqs"][0]["permit"]["types"]))
    # 5. A's HSE approves from Today
    sync(H); js(H,"location.hash='#dashboard'"); print("5 A HSE inbox:", inbox(H)); click(H,"#view [data-inbox^=jobreq]"); click(H,"[data-pa=signReq]"); print("  toast:", H.inner_text("#toast")); pull(H)
    print("  sig:", STORE["jreqs"][0]["sig_requester"]["name"], STORE["jreqs"][0]["sig_requester"]["company"])
    # 6. B syncs: permit approved, work order open
    pull(H); sync(B, 2500); b_ptw=B.evaluate("id=>__riglog.S.ptws[id]", ptw[0]["id"]); b_wo=B.evaluate("id=>__riglog.S.workorders[id]", wo[0]["id"]); print("6 B permit:", b_ptw["status"], "by", b_ptw["sig"]["appr"]["name"], "| WO:", b_wo["status"])
    B.evaluate("id=>__riglog.woForm(id)", wo[0]["id"]); B.wait_for_timeout(300); print("  WO banners:", [t[:70] for t in B.locator("#sheet.on .aumsg").all_inner_texts()])
    # 7. B starts work, comments; A sees it
    B.select_option("#w_st","In progress"); click(B,"#sheet.on [data-act=saveWO]"); B.wait_for_timeout(1000); pull(B); sync(B)
    B.evaluate("id=>__riglog.reqSheet(id)", STORE["jreqs"][0]["id"]); B.wait_for_timeout(300); B.fill("#rq_msg","Crew on site, started 08:00"); click(B,"[data-pa=msgReq]"); pull(B)
    sync(A); js(A,"location.hash='#work'"); click(A,"[data-wm=req]"); print("7 A requests:", A.locator("#view [data-pa=openReq]").all_inner_texts()); click(A,"#view [data-pa=openReq]")
    A.screenshot(path="/tmp/pt_req.png", full_page=True)
    print("  A sheet comments:", A.locator("#sheet.on .list .item").all_inner_texts()); A.fill("#rq_msg","Thanks, keep us posted"); click(A,"[data-pa=msgReq]"); pull(A)
    print("  messages now:", [m["body"] for m in STORE["rmsgs"]])
    # 8. second request, approver = the company doing the job: B's HSE signs locally, A not needed
    js(A,"document.querySelector('#sheet.on [data-act=close]')?.click()"); click(A,"[data-pa=newReq]"); A.fill("#rq_title","Inspect choke manifold"); A.select_option("#rq_appr","receiver"); click(A,"[data-pa=sendReq]"); pull(A)
    sync(B); B.evaluate("id=>__riglog.reqSheet(id)", [r for r in STORE["jreqs"] if r["title"].startswith("Inspect")][0]["id"]); B.wait_for_timeout(300); click(B,"[data-pa=acceptReq]"); B.wait_for_timeout(800); pull(B); sync(B)
    p2=[r["data"] for r in STORE["records"] if r["kind"]=="ptws" and r["data"].get("requestId")==[x for x in STORE["jreqs"] if x["title"].startswith("Inspect")][0]["id"]][0]
    sync(K); js(K,"location.hash='#dashboard'"); print("8 B HSE inbox:", inbox(K))
    K.evaluate("id=>__riglog.ptwForm(id)", p2["id"]); K.wait_for_timeout(300); print("  sign box now:", K.locator("#sheet.on canvas[data-pad=appr]").count())
    K.evaluate("document.querySelector('#sheet.on input[type=checkbox][value=\"Cold work\"]').checked=true"); click(K,"#sheet.on [data-act=savePTW]"); K.wait_for_timeout(1000)
    c=K.locator("#sheet.on canvas.sig").first; c.scroll_into_view_if_needed(); bb=c.bounding_box(); K.mouse.move(bb["x"]+20,bb["y"]+40); K.mouse.down(); K.mouse.move(bb["x"]+120,bb["y"]+70,steps=8); K.mouse.move(bb["x"]+200,bb["y"]+30,steps=8); K.mouse.up()
    K.locator("#sheet.on [data-sign=appr]").first.click(); K.wait_for_timeout(500); print("  signed:", K.inner_text("#toast")); K.wait_for_timeout(1500); pull(K); sync(K, 2500)
    r2=[r for r in STORE["jreqs"] if r["title"].startswith("Inspect")][0]; print("  local permit:", K.evaluate("id=>__riglog.S.ptws[id].status", p2["id"]), "| server receiver sig:", (r2["sig_receiver"] or {}).get("name"), "| requester sig:", r2["sig_requester"])
    # 9. database without migration 019
    N=page(b); N.add_init_script("window.__no019=true"); N.goto(U); N.wait_for_timeout(300); N.evaluate("localStorage.clear()"); createco(N,"neo@x.ng","Neo Adams","Neo Co","all"); js(N,"location.hash='#more'"); N.wait_for_timeout(800); js(N,"location.hash='#dashboard'"); js(N,"location.hash='#more'")
    print("9 no 019:", N.locator("#view .card", has_text="Linked companies").inner_text().replace("\n"," | ")[:120])
    A.screenshot(path="/tmp/pt_A.png"); b.close()
srv.terminate(); print("ERRORS:", errs)
