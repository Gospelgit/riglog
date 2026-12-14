import subprocess, time, sys, os, json
from playwright.sync_api import sync_playwright
APP="/home/claude/riglog/app"; L="/tmp/libs"
srv=subprocess.Popen([sys.executable,"-m","http.server","8765","-d",APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
LIBS={"jspdf.umd.min.js":f"{L}/jspdf-2.5.1/package/dist/jspdf.umd.min.js","jspdf.plugin.autotable.min.js":f"{L}/jspdf-autotable-3.8.2/package/dist/jspdf.plugin.autotable.min.js","xlsx.full.min.js":f"{L}/xlsx-0.18.5/package/dist/xlsx.full.min.js"}
errs=[]; out="/home/claude/riglog/test/out"; os.makedirs(out,exist_ok=True)
def route(r):
    u=r.request.url
    for k,v in LIBS.items():
        if u.endswith(k): return r.fulfill(path=v, content_type="application/javascript")
    if "fonts.g" in u: return r.fulfill(body="", content_type="text/css")
    return r.continue_()
def sign(page):
    c=page.locator("canvas.sig").first; c.scroll_into_view_if_needed(); b=c.bounding_box()
    page.mouse.move(b["x"]+20,b["y"]+40); page.mouse.down(); page.mouse.move(b["x"]+120,b["y"]+70,steps=8); page.mouse.move(b["x"]+200,b["y"]+30,steps=8); page.mouse.up()
    page.locator("[data-sign]").first.click()
def toast(page): return page.locator("#toast").inner_text()
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1200,"height":900},accept_downloads=True); page=ctx.new_page()
    page.on("pageerror",lambda e: errs.append(str(e))); page.on("console",lambda m: m.type=="error" and errs.append(m.text))
    page.route("**/*",route)
    page.goto("http://localhost:8765/index.html"); page.wait_for_timeout(800)
    assert "Welcome" in page.inner_text("main"), "welcome"
    page.click("text=Load sample data to try it"); page.wait_for_timeout(500)
    print("DASH:", page.inner_text(".grid.g4").replace("\n"," | "))
    page.screenshot(path=f"{out}/dash.png",full_page=True)
    # name
    page.goto("http://localhost:8765/index.html#more"); page.fill("#meName","Gospel Tester"); page.select_option("#meRole","Technician"); page.fill("#siteIn","Rig 1 (sample)"); page.click("[data-act=saveMe]")
    # daily check on DE-01, all S
    page.goto("http://localhost:8765/index.html#schedule"); page.wait_for_timeout(300)
    page.fill("#q","DE-01"); page.wait_for_timeout(200)
    page.locator("[data-plan]", has_text="Daily checks").first.click(); page.wait_for_timeout(300)
    page.click("[data-act=allS]"); sign(page); page.click("[data-act=submitRec]"); page.wait_for_timeout(300); print("T1:", toast(page))
    print("DE daily now:", page.locator("[data-plan]", has_text="Daily checks").first.inner_text().replace("\n"," | "))
    # OOS on mud pump daily
    page.fill("#q","MP-01"); page.wait_for_timeout(200)
    page.locator("[data-plan]", has_text="Daily checks").first.click(); page.wait_for_timeout(300)
    page.locator(".ck").first.locator('[data-c="OOS"]').click(); page.locator(".ck").first.locator(".note").fill("Liner washout")
    page.click("[data-act=allS]"); sign(page); page.click("[data-act=submitRec]"); page.wait_for_timeout(300); print("T2:", toast(page))
    page.goto("http://localhost:8765/index.html#equipment"); page.fill("#q",""); page.wait_for_timeout(200)
    print("EQ MP row:", page.locator("tr", has_text="MP-01").inner_text().replace("\n"," | ").replace("\t"," | "))
    page.goto("http://localhost:8765/index.html#work"); page.wait_for_timeout(300); print("WO board:", page.inner_text(".board").replace("\n"," | ")[:300])
    page.screenshot(path=f"{out}/work.png",full_page=True)
    # PTW sign 3 -> Approved -> Active
    page.goto("http://localhost:8765/index.html#permits"); page.wait_for_timeout(300); (page.locator("[data-ptw]", has_text="CR-01").first if page.locator("[data-ptw]", has_text="CR-01").count() else page.locator("[data-ptw]").first).click(); page.wait_for_timeout(300)
    print("PANEL:", page.inner_text("#panel")[:200].replace("\n"," | "), "| sheet on:", page.locator("#sheet.on").count(), "| sign btns:", page.locator("[data-sign]").count())
    if not page.locator("input[name=types]:checked").count(): page.locator("input[name=types]").first.check(); page.click("[data-act=savePTW]"); page.wait_for_timeout(300)
    for k in ["appr"]:
        c=page.locator(f'canvas[data-pad="{k}"]'); c.scroll_into_view_if_needed(); bb=c.bounding_box()
        page.mouse.move(bb["x"]+20,bb["y"]+40); page.mouse.down(); page.mouse.move(bb["x"]+150,bb["y"]+60,steps=6); page.mouse.up(); page.click(f'[data-sign="{k}"]'); page.wait_for_timeout(200)
    print("PTW status:", page.locator("#panel header .pill").inner_text())
    page.click("[data-act=ptwSt][data-st=Active]"); page.wait_for_timeout(200); print("PTW status2:", page.locator("#panel header .pill").inner_text())
    with page.expect_download() as d: page.click("[data-act=pdfPTW]")
    d.value.save_as(f"{out}/ptw.pdf"); print("PTW pdf ok")
    page.click("[data-act=close]")
    # crane annual needs PTW
    page.goto("http://localhost:8765/index.html#schedule"); page.fill("#q","CR-01"); page.wait_for_timeout(200)
    page.locator("[data-plan]", has_text="Load test").first.click(); page.wait_for_timeout(300)
    print("has ptw select:", page.locator("#r_ptw").count())
    page.click("[data-act=allS]"); sign(page); page.click("[data-act=submitRec]"); page.wait_for_timeout(300); print("T3:", toast(page))
    # supervisor + manager sign a record
    page.goto("http://localhost:8765/index.html#dashboard"); page.wait_for_timeout(300)
    page.locator("[data-rec]").first.click(); page.wait_for_timeout(300); sign(page); page.wait_for_timeout(200)
    print("Record status:", page.locator("#panel header .pill").inner_text())
    with page.expect_download() as d: page.click("[data-act=pdfRec]")
    d.value.save_as(f"{out}/record.pdf"); print("record pdf ok")
    page.click("[data-act=close]")
    # xlsx
    page.goto("http://localhost:8765/index.html#more"); page.wait_for_timeout(200)
    with page.expect_download() as d: page.click("[data-act=xlsx]")
    d.value.save_as(f"{out}/export.xlsx"); print("xlsx ok")
    # import library
    with page.expect_file_chooser() as fc: page.click("[data-act=importLib]")
    fc.value.set_files("/home/claude/riglog/templates/pms_checklist_library.csv"); page.wait_for_timeout(800); print("IMPORT:", toast(page))
    # add equipment with imported type
    page.goto("http://localhost:8765/index.html#equipment"); page.click("[data-act=newEq]"); page.fill("#e_tag","TD-01"); page.fill("#e_name","Top Drive"); page.select_option("#e_type","Top Drive"); page.fill("#e_hours","500"); page.click("[data-act=saveEq]"); page.wait_for_timeout(400)
    print("TD plans:", page.evaluate("1"), toast(page))
    page.locator("tr[data-eq]",has_text="TD-01").first.click(); page.wait_for_timeout(300); print("TD tasks:", page.locator("#panel .list").first.inner_text().replace("\n"," | ")[:400]); page.click("[data-act=close]")
    # reload persistence
    page.reload(); page.wait_for_timeout(800); page.goto("http://localhost:8765/index.html#equipment"); page.wait_for_timeout(300)
    print("after reload rows:", page.locator("tbody tr").count())
    # mobile screenshots
    page.set_viewport_size({"width":390,"height":844}); page.goto("http://localhost:8765/index.html#dashboard"); page.wait_for_timeout(300); page.screenshot(path=f"{out}/m_dash.png",full_page=True)
    page.goto("http://localhost:8765/index.html#schedule"); page.fill("#q",""); page.locator("[data-plan]").first.click(); page.wait_for_timeout(300); page.screenshot(path=f"{out}/m_check.png")
    b.close()
srv.terminate()
print("ERRORS:", errs)
