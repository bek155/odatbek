"""Odatbek single-host server. Put behind HTTPS for remote access."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import sqlite3, hashlib, hmac, json, os, re, time, secrets, mimetypes, urllib.request
from http.cookies import SimpleCookie
from pathlib import Path
from datetime import date, timedelta
from zoneinfo import ZoneInfo
from datetime import datetime


def today():
    return datetime.now(ZoneInfo("Asia/Tashkent")).date()


from contextlib import closing

ROOT = Path(__file__).resolve().parent
DB = os.getenv("ODAT_DB", str(ROOT / "odat.sqlite"))


def init():
    with closing(sqlite3.connect(DB)) as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,pw TEXT,state TEXT);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT,expires INT);
        CREATE TABLE IF NOT EXISTS follows(a TEXT,b TEXT,ok INT,PRIMARY KEY(a,b));
        CREATE TABLE IF NOT EXISTS pairs(id INTEGER PRIMARY KEY,a TEXT,b TEXT,title TEXT,goal INT,days INT,start TEXT,marks TEXT);
        CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY,owner TEXT,body TEXT,scope TEXT,media TEXT,likes TEXT,comments TEXT);
        """)


def check(cond, msg="Ruxsat yo‘q"):
    if not cond:
        raise ValueError(msg)


def digest(password, salt):
    return hashlib.pbkdf2_hmac(
        "sha256", password.encode(), bytes.fromhex(salt), 600000
    ).hex()


def route(handler, db, op, d):
    def one(sql, *args):
        return db.execute(sql, args).fetchone()

    def state(u):
        row = one("select state from users where name=?", u)
        check(row, "Foydalanuvchi topilmadi")
        return json.loads(row[0])

    def allowed(owner, scope):
        if owner == me or scope == "all":
            return True
        friend = one("select ok from follows where a=? and b=? and ok=1", me, owner)
        return bool(
            friend
            and (
                scope == "friends"
                or (
                    scope == "selected"
                    and me in (state(owner) or {}).get("selected", [])
                )
            )
        )

    cookies = SimpleCookie(handler.headers.get("Cookie", ""))
    token = cookies["odat"].value if "odat" in cookies else ""
    auth = one(
        "select name from sessions where token=? and expires>?", token, time.time()
    )
    me = auth[0] if auth else ""
    if op in ("register", "login"):
        u = d["user"].strip().lower()
        check(
            re.fullmatch("[a-z0-9_]{3,24}", u),
            "Login 3–24 belgi, lotin harflari, raqam yoki _",
        )
        check(8 <= len(d["password"]) <= 200, "Parol 8–200 belgi bo‘lsin")
        row = one("select salt,pw from users where name=?", u)
        if op == "register":
            check(not row, "Bu login band")
            salt = secrets.token_hex(16)
            db.execute(
                "insert into users values(?,?,?,?)",
                (u, salt, digest(d["password"], salt), "null"),
            )
        else:
            check(
                row and hmac.compare_digest(digest(d["password"], row[0]), row[1]),
                "Login yoki parol xato",
            )
        key = secrets.token_urlsafe(32)
        db.execute(
            "insert into sessions values(?,?,?)", (key, u, time.time() + 2592000)
        )
        handler.cookie = (
            "odat="
            + key
            + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000"
            + ("; Secure" if os.getenv("HTTPS") else "")
        )
        return dict(me=u, state=state(u))
    if op == "session":
        return dict(me=me, state=state(me) if me else None)
    check(me, "Avval hisobga kiring")
    other = d.get("user", "")
    if op == "logout":
        db.execute("delete from sessions where token=?", (token,))
    elif op == "save":
        check(d.get("owner") == me and isinstance(d["state"], dict))
        old = state(me) or {}
        check(
            old.get("revision", 0) == d["state"].get("revision", 0),
            "Boshqa qurilmada o‘zgarish bor. Sahifani yangilang.",
        )
        d["state"]["revision"] = old.get("revision", 0) + 1
        db.execute(
            "update users set state=? where name=?", (json.dumps(d["state"]), me)
        )
        return d["state"]["revision"]
    elif op == "follow":
        check(other != me and one("select 1 from users where name=?", other))
        action = d["action"]
        if action == "ask":
            db.execute("insert or ignore into follows values(?,?,0)", (me, other))
        elif action == "accept":
            db.execute("update follows set ok=1 where a=? and b=?", (other, me))
        elif action == "remove":
            db.execute("delete from follows where a=? and b=?", (other, me))
        elif action == "cancel":
            db.execute("delete from follows where a=? and b=?", (me, other))
    elif op == "view":
        s = state(other) or {}
        result = {}
        for k in ("habits", "tasks", "stats", "garden"):
            if allowed(other, s.get("privacy", {}).get(k)):
                if k in ("habits", "tasks"):
                    result[k] = []
                    key = today().isoformat()
                    for h in s.get(k, []):
                        if not allowed(other, h.get("scope") or s["privacy"][k]):
                            continue
                        if k == "tasks" and h["date"] == key:
                            result[k].append(dict(name=h["name"], date=key, ok=h["ok"]))
                        if (
                            k == "habits"
                            and not h.get("end")
                            and today().isoweekday() % 7 in h["days"]
                        ):
                            result[k].append(
                                dict(
                                    name=h["name"],
                                    goal=h["goal"],
                                    unit=h["unit"],
                                    log={key: h["log"].get(key, 0)},
                                )
                            )
                else:
                    result[k] = s.get("summary", {}).get(k)
        return result
    elif op == "invite":
        check(
            one("select 1 from follows where a=? and b=? and ok=1", me, other),
            "Avval do‘stingiz so‘rovingizni qabul qilsin",
        )
        check(
            1 <= int(d["goal"]) <= 100000
            and 1 <= int(d["days"]) <= 365
            and 0 < len(d["title"]) <= 80
        )
        db.execute(
            "insert into pairs values(NULL,?,?,?,?,?,NULL,?)",
            (me, other, d["title"], int(d["goal"]), int(d["days"]), "{}"),
        )
    elif op == "pair":
        row = one("select * from pairs where id=? and (a=? or b=?)", d["id"], me, me)
        check(row)
        i, a, b, title, goal, days, start, marks = row
        if d["action"] == "cancel":
            db.execute("delete from pairs where id=?", (i,))
        elif d["action"] == "accept":
            check(not start and b == me)
            db.execute("update pairs set start=? where id=?", (today().isoformat(), i))
        else:
            check(
                start and today() < date.fromisoformat(start) + timedelta(days=days),
                "Marafon tugadi",
            )
            log = json.loads(marks)
            log.setdefault(today().isoformat(), {})[me] = True
            db.execute("update pairs set marks=? where id=?", (json.dumps(log), i))
    elif op == "post":
        media = d.get("media", "")
        check(
            not media
            or re.fullmatch(
                "data:(image/(png|jpeg|webp)|video/(mp4|webm));base64,[A-Za-z0-9+/=]+",
                media,
            )
        )
        check(len(d["body"]) <= 1500 and (media or d["body"].strip()))
        db.execute(
            "insert into posts values(NULL,?,?,?,?,?,?)",
            (me, d["body"], d["scope"], media, "[]", "[]"),
        )
    elif op in ("like", "comment", "delete", "media"):
        owner, scope, likes, comments = one(
            "select owner,scope,likes,comments from posts where id=?", d["id"]
        )
        check(allowed(owner, scope))
        likes = json.loads(likes)
        comments = json.loads(comments)
        if op == "media":
            return one("select media from posts where id=?", d["id"])[0]
        if op == "delete":
            check(owner == me)
            db.execute("delete from posts where id=?", (d["id"],))
        else:
            if op == "like":
                if me in likes:
                    likes.remove(me)
                else:
                    likes.append(me)
            else:
                check(0 < len(d["body"].strip()) <= 400)
                comments.append([me, d["body"]])
            db.execute(
                "update posts set likes=?,comments=? where id=?",
                (json.dumps(likes), json.dumps(comments), d["id"]),
            )
    elif op == "network":
        users = [
            r[0]
            for r in db.execute(
                "select name from users where name!=? order by name", (me,)
            )
        ]
        follows = list(db.execute("select * from follows where a=? or b=?", (me, me)))
        pairs = list(db.execute("select * from pairs where a=? or b=?", (me, me)))
        posts = [
            r
            for r in db.execute(
                "select id,owner,body,scope,length(media),likes,comments from posts order by id desc"
            )
            if allowed(r[1], r[3])
        ][:50]
        return dict(
            users=users,
            follows=follows,
            pairs=pairs,
            posts=posts,
            today=today().isoformat(),
        )
    elif op == "coach":
        check(os.getenv("AI_URL"), "AI ulanmagan")
        payload = {
            "model": os.getenv("AI_MODEL", "local"),
            "messages": [
                {
                    "role": "system",
                    "content": "O‘zbek tilida qisqa, amaliy odatlar murabbiyi Nurina sifatida javob ber.",
                },
                *d["messages"][-8:],
            ],
            "stream": False,
        }
        req = urllib.request.Request(
            os.environ["AI_URL"],
            json.dumps(payload).encode(),
            {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + os.getenv("AI_KEY", ""),
            },
        )
        with urllib.request.urlopen(req, timeout=40) as r:
            return json.load(r)["choices"][0]["message"]["content"]
    else:
        raise ValueError("Noma’lum amal")
    return True


class Handler(BaseHTTPRequestHandler):
    cookie = None

    def send(self, data, mime="application/json", status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        if self.cookie:
            self.send_header("Set-Cookie", self.cookie)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?")[0].strip("/") or "index.html"
        if path == "downloads/Odatbek-1.2.2.apk" and (ROOT / path).is_file():
            data = (ROOT / path).read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/vnd.android.package-archive")
            self.send_header("Content-Disposition", 'attachment; filename="Odatbek-1.2.2.apk"')
            self.send_header("Content-Length", str(len(data)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(data)
            return
        if path not in {
            "index.html",
            "app.js",
            "style.css",
            "leaf.svg",
            "app.webmanifest",
            "garden.js",
            "sw.js",
            "release.js",
            "updates.js",
        } or not (ROOT / path).is_file():
            return self.send_error(404)
        self.send(
            (ROOT / path).read_bytes(),
            mimetypes.guess_type(path)[0] or "application/octet-stream",
        )

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
            check(
                self.path.startswith("/api/")
                and self.headers.get("Content-Type") == "application/json"
                and 0 < size <= 8000000
            )
            d = json.loads(self.rfile.read(size))
            with closing(sqlite3.connect(DB, timeout=10)) as db, db:
                op = self.path[5:]
                if op != "coach":
                    db.execute("BEGIN IMMEDIATE")
                result = route(self, db, op, d)
            self.send(json.dumps(result).encode())
        except Exception as ex:
            msg = str(ex) if type(ex) == ValueError else "Amal bajarilmadi"
            self.send(json.dumps({"error": msg}).encode(), status=400)


if __name__ == "__main__":
    init()
    ThreadingHTTPServer(
        (os.getenv("HOST", "127.0.0.1"), int(os.getenv("PORT", "8080"))), Handler
    ).serve_forever()
