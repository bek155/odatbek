"""Exercise offline release switching on a temporary origin with real Chromium."""

import os, server, threading, tempfile, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as td, sync_playwright() as p:
    root = Path(td)
    for f in Path(__file__).parent.iterdir():
        if f.suffix in [".js", ".html", ".svg", ".css", ".webmanifest"]:
            shutil.copy(f, root / f.name)
    server.ROOT = root
    server.DB = str(root / "test.sqlite")
    server.init()
    http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=http.serve_forever, daemon=True).start()

    def release(v):
        (root / "release.js").write_text('self.ODAT_RELEASES=[["' + v + '","test"]];')

    release("1.0.9")
    browser = p.chromium.launch(executable_path=os.getenv("CHROME"))
    a = browser.new_page(viewport={"width": 390, "height": 820})
    errors = []
    a.on("pageerror", lambda e: errors.append(e))
    a.set_default_timeout(15000)
    a.goto("http://127.0.0.1:" + str(http.server_port))
    a.wait_for_function("!!navigator.serviceWorker.controller")
    a.get_by_text("📖 Kitob o‘qish · 20 daqiqa", exact=True).click()
    a.get_by_text("Saqlash", exact=True).click()
    a.get_by_text("Kitob o‘qish", exact=True).click()
    a.locator("dialog button").filter(has_text="Taymer").click()
    a.context.set_offline(True)
    a.wait_for_function("!navigator.onLine")
    release("1.1.0")
    a.context.set_offline(False)
    a.wait_for_function(
        "document.querySelector('#toast').textContent.includes('Yangi versiya')"
    )
    a.wait_for_timeout(2400)
    assert a.locator("#clock").is_visible()
    assert a.evaluate("ODAT_RELEASES[0][0]") == "1.0.9"
    a.get_by_text("To‘xtatish", exact=True).click()
    a.wait_for_function('window.ODAT_RELEASES?.[0][0]==="1.1.0"')
    a.wait_for_selector("main article")
    a.context.set_offline(True)
    a.reload()
    a.wait_for_selector("main article")
    a.locator("main form input").first.fill("Yozilayotgan ish")
    release("1.1.1")
    a.context.set_offline(False)
    a.wait_for_function(
        "document.querySelector('#toast').textContent.includes('Yangi versiya')"
    )
    a.wait_for_timeout(2200)
    assert a.locator("main form input").first.input_value() == "Yozilayotgan ish"
    a.get_by_text("Qo‘shish", exact=True).click()
    a.wait_for_function('window.ODAT_RELEASES?.[0][0]==="1.1.1"')
    a.get_by_text("Yozilayotgan ish", exact=False).wait_for()
    a.get_by_text("Profil", exact=True).click()
    a.get_by_text("Yangilash", exact=True).click()
    a.get_by_text("Versiyalar tarixi", exact=True).click()
    assert a.locator("details").get_attribute("open") is not None
    # A published release missing a required asset must not take over.
    (root / "garden.js").unlink()
    release("1.1.2")
    a.get_by_text("Yangilash", exact=True).click()
    a.wait_for_function(
        "document.querySelector('#updateStatus')?.textContent.includes('Yuklash tugamadi')"
    )
    a.context.set_offline(True)
    a.reload()
    a.wait_for_selector("main article")
    assert a.evaluate("ODAT_RELEASES[0][0]") == "1.1.1"
    assert not errors, errors
    print("Update tests PASS")
    browser.close()
    http.shutdown()
