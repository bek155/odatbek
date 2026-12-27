import os, tempfile, threading, server
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
    server.DB = td + '/test.sqlite'
    server.init()
    http = server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler)
    threading.Thread(target=http.serve_forever,daemon=True).start()
    browser = pw.chromium.launch_persistent_context(td+"/chrome", executable_path=os.getenv("CHROME"),permissions=["notifications"])
    ctx = browser
    page = ctx.new_page()
    page.set_default_timeout(7000)
    page.goto(f'http://localhost:{http.server_port}')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    ctx.grant_permissions(["notifications"],origin=f"http://localhost:{http.server_port}")
    page.locator('nav button').last.click()
    page.get_by_text("Sinov bildirishnomasi",exact=True).click()
    page.wait_for_function("""async ()=> (await (await navigator.serviceWorker.ready).getNotifications()).some(n=>n.tag==='test')""")
    page.locator("#toggleAlerts").click()
    assert page.evaluate('muted()')
    print('Browser notifications PASS')
    browser.close()
    http.shutdown()
