import subprocess, time, sys, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog-gh"; MOCK=open("/home/claude/riglog/test/mock_supabase.js").read()
srv=subprocess.Popen([sys.executable,"-m","http.server","8793","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
errs=[]; STORE={"users":{},"companies":[],"members":[],"records":[]}
def route(r):
    u=r.request.url
    if "supabase-js" in u: return r.fulfill(body=MOCK, content_type="application/javascript")
    if "cdnjs" in u or "fonts.g" in u: return r.fulfill(body="", content_type="application/javascript")
    return r.continue_()
U="http://localhost:8793/index.html"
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
recs=lambda k: [r["data"] for r in STORE["records"] if r["kind"]==k]
with sync_playwright() as p:
    b=p.chromium.launch()
    L=page(b); signup(L,"lead@o.ng","Caleb Obi"); L.fill("#ntName","Drilling"); L.click("[data-act=newTeam]"); L.wait_for_timeout(500)
    L.check('input[name=seq][value="Mud Pump"]'); L.click("[data-act=setupDepts]"); L.wait_for_timeout(600)
    # 1. general task, no equipment, custom work type, tags, no permit
    L.evaluate("location.hash='#work'"); L.wait_for_timeout(300); L.click("[data-act=newWO]"); L.wait_for_timeout(300)
    print("1 required marks:", L.locator("#panel .req").count(), "| equipment default:", L.eval_on_selector("#w_eq","s=>s.options[s.selectedIndex].text"))
    L.select_option("#w_type","__other"); print("  type-your-own box shown:", L.is_visible("#w_typeOther")); L.fill("#w_typeOther","Welding")
    L.fill("#w_desc","Weld guard rail on stairs"); L.fill("#w_tags","rig 2, #Urgent, rig 2"); L.uncheck("#w_permit"); L.click("[data-act=saveWO]"); L.wait_for_timeout(400)
    print("  toast:", L.inner_text("#toast")); pull(L); w=recs("workorders")[0]; print("  saved:", w["type"], w["tags"], w["status"], "| permits:", len(recs("ptws")), "| team:", w.get("team")!="")
    # 2. equipment work always gets a permit; checkbox locks
    L.click("[data-act=newWO]"); L.wait_for_timeout(300); L.select_option("#w_eq", index=1); print("2 permit box locked when equipment chosen:", L.is_disabled("#w_permit"), L.is_checked("#w_permit"))
    L.fill("#w_desc","Replace liner"); L.fill("#w_tags","rig 2"); L.click("[data-act=saveWO]"); L.wait_for_timeout(400); pull(L)
    pt=recs("ptws")[0]; print("  permit raised with suggested time:", pt["validText"])
    # 3. permit: Other PPE, valid time required, comments
    L.evaluate("location.hash='#permits'"); L.wait_for_timeout(300); L.locator(f"[data-ptw='{pt['id']}']").first.click(); L.wait_for_timeout(300)
    print("3 permit required marks:", L.locator("#panel .req").count(), "| Other boxes:", L.locator("#panel input[data-other]").count(), "| comment box:", L.locator("#panel textarea#cmText, #panel [data-act=postComment]").count()>0)
    L.locator("input[name=types]").first.check(); L.fill("input[data-other=ppe]","Anti-vibration gloves, Knee pads"); L.fill("#t_valid",""); L.click("[data-act=savePTW]"); L.wait_for_timeout(300); print("  empty valid time:", L.inner_text("#toast"))
    L.fill("#t_valid","14 Dec, 08:00 to 12:00"); L.fill("input[data-other=ppe]","Anti-vibration gloves, Knee pads"); L.click("[data-act=savePTW]"); L.wait_for_timeout(300); pull(L)
    pt=[x for x in recs("ptws") if x["id"]==pt["id"]][0]; print("  saved PPE:", pt["ppe"], "| valid:", pt["validText"])
    print("  custom PPE stays ticked on reopen:", L.locator("input[name=ppe][value='Knee pads']").is_checked())
    L.evaluate("document.querySelector('#sheet.on [data-act=close]')?.click()")
    # 4. tags filter and past jobs
    L.evaluate("location.hash='#work'"); L.wait_for_timeout(300); print("4 tag list:", L.locator("#view .pill.tag").all_inner_texts()[:3])
    L.evaluate("document.querySelector('#view .pill.tag[data-tag=Urgent]').click()"); L.wait_for_timeout(300); print("  filtered by #Urgent:", L.locator("#view .wo").count())
    L.evaluate("document.querySelector('[data-tag=\"\"]').click()"); L.wait_for_timeout(300)
    w1=recs("workorders"); task=[x for x in w1 if x["type"]=="Welding"][0]
    L.locator(f"[data-wo='{task['id']}']").first.click(); L.wait_for_timeout(300); L.select_option("#w_st","Completed"); L.click("[data-act=saveWO]"); L.wait_for_timeout(300)
    L.locator(f"[data-wo='{task['id']}']").first.click(); L.wait_for_timeout(300); L.select_option("#w_st","Verified"); L.click("[data-act=saveWO]"); L.wait_for_timeout(300)
    print("  on board after sign-off:", L.locator(f"#view .board [data-wo='{task['id']}']").count())
    L.click("[data-wm=past]"); L.wait_for_timeout(300); print("  past jobs:", L.locator("#view tbody tr").count(), "|", L.locator("#view tbody tr").first.inner_text().replace("\t"," | ")[:120])
    # 5. legend on a checklist
    L.evaluate("location.hash='#schedule'"); L.wait_for_timeout(300); L.locator("[data-plan]").first.click(); L.wait_for_timeout(300); print("5 legend:", L.locator("#panel .legend").inner_text()[:60])
    L.screenshot(path="/tmp/r2_checklist.png")
    b.close()
srv.terminate(); print("ERRORS:", errs)
