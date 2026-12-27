# Run only against an isolated temporary database.
import os, server, threading, tempfile

errors = []
tmp = tempfile.TemporaryDirectory()
server.DB = tmp.name + "/test.sqlite"
server.init()
http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
threading.Thread(target=http.serve_forever, daemon=True).start()
from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("CHROME"), args=["--no-sandbox"])

    def page(w):
        a = b.new_page(viewport={"width": w, "height": 820})
        a.set_default_timeout(7000)
        a.on("pageerror", lambda e: errors.append(e))
        a.goto(f"http://127.0.0.1:{http.server_port}")
        a.wait_for_selector("nav button")
        return a

    a = page(390)

    def click(t):
        a.get_by_text(t, exact=True).first.click()

    click("📖 Kitob o‘qish · 20 daqiqa")
    click("Saqlash")
    click("✎ Izoh qo‘shish")
    a.fill("#noteText", "private-note-123")
    click("Izohni saqlash")
    assert a.evaluate("s.coins===0 && stats(day()).count===0")
    a.locator("article .row button").last.click()
    click("Saqlash")
    a.reload()
    a.wait_for_selector("article")
    assert a.evaluate("document.body.scrollWidth<=innerWidth")
    assert "60" in a.locator("#wallet").inner_text()
    for _ in range(2):
        a.locator("article .row button").last.click()
        click("Belgini olib tashlash" if _ == 0 else "Saqlash")
    assert "60" in a.locator("#wallet").inner_text()
    a.wait_for_function("!!navigator.serviceWorker.controller")
    a.context.set_offline(True)
    a.reload()
    a.wait_for_selector("article")
    a.context.set_offline(False)
    click("Marra")
    assert a.locator("canvas").count() == 1
    click("Statistika")
    click("Profil")

    def register(u):
        click("Kirish yoki hisob ochish")
        a.fill("[name=user]", u)
        a.fill("[name=password]", "temporary1234")
        click("Hisob ochish")
        a.wait_for_selector("dialog", state="hidden")

    x = str(int(time.time()))
    register("a" + x)
    first = a
    a = page(1024)
    click("Profil")
    register("b" + x)
    second = a
    click("Tarmoq")
    click("Do‘stlar")
    a.locator("[data-user=a" + x + "]").get_by_text("Kuzatish").click()
    a.get_by_text("So‘rovni qaytarish").first.wait_for()
    a = first
    click("Tarmoq")
    click("Do‘stlar")
    click("Qabul qilish")
    a.get_by_text("Tanlangan kuzatuvchi").first.wait_for()
    a = second
    click("↻ Yangilash")
    click("@a" + x)
    a.get_by_text("Profil yopiq").wait_for()
    a.keyboard.press("Escape")
    a = first
    click("Profil")
    a.locator("main select").first.select_option("friends")
    a.wait_for_function("s.revision>=2")
    a = second
    click("@a" + x)
    a.locator("dialog").get_by_text("Kitob o‘qish", exact=False).wait_for()
    view = a.evaluate("user=>api('view',{user})","a"+x)
    assert "private-note-123" not in str(view) and "notes" not in view["habits"][0]
    a.keyboard.press("Escape")
    click("Marafon")
    click("＋ Birga daraxt ekish")
    click("Taklif yuborish")
    a.get_by_text("Taklif yuborildi").first.wait_for()
    a = first
    click("Tarmoq")
    click("Marafon")
    click("Qabul qilish")
    click("Bugun bajardim")
    a.get_by_text("✓ Siz bajardingiz").first.wait_for()
    a = second
    click("↻ Yangilash")
    click("Bugun bajardim")
    a.get_by_text("1 / 30 kun", exact=False).first.wait_for()
    click("Lenta")
    click("＋ Yutuq ulashish")
    a.fill("textarea", "Salom" + x)
    a.select_option("dialog select", "all")
    click("Ulashish")
    a.get_by_text("Salom" + x).wait_for()
    a = first
    click("Lenta")
    a.get_by_text("Salom" + x).wait_for()
    click("✦ Nurina")
    click("Haftalik tahlil")
    a.wait_for_selector(".bubble")
    a.keyboard.press("Escape")
    click("♡ 0")
    a.get_by_text("❤️ 1").wait_for()
    click("Izoh · 0")
    a.fill("dialog input", "Tabriklayman")
    click("Yuborish")
    a.get_by_text("Tabriklayman", exact=False).wait_for()
    assert not errors, errors
    print("PASS")
