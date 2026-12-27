"""Check the APK download from the profile with a mobile browser."""
import os
import tempfile
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
import server

with tempfile.TemporaryDirectory() as folder, sync_playwright() as p:
    server.DB = folder + "/test.sqlite"
    server.init()
    http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=http.serve_forever, daemon=True).start()
    browser = p.chromium.launch(executable_path=os.getenv("CHROME"))
    page = browser.new_page(viewport={"width": 390, "height": 820}, is_mobile=True)
    page.set_default_timeout(7000)
    page.goto(f"http://127.0.0.1:{http.server_port}")
    page.wait_for_function("!!navigator.serviceWorker.controller")
    page.get_by_text("Profil", exact=True).click()
    with page.expect_download() as download:
        page.get_by_role("link", name="Ilovani o‘rnatish").click()
    apk = download.value
    assert apk.suggested_filename == "Odatbek-1.1.1.apk"
    assert apk.path().read_bytes() == (server.ROOT / "downloads" / apk.suggested_filename).read_bytes()
    assert page.evaluate("document.body.scrollWidth<=innerWidth")
    print("APK download PASS")
    browser.close()
    http.shutdown()
