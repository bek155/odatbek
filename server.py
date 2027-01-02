"""Odatbek single-host server. Put behind HTTPS for remote access."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import sqlite3, hashlib, hmac, json, os, re, time, secrets, mimetypes, urllib.request, math, threading, collections, sys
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
        CREATE TABLE IF NOT EXISTS recovery(name TEXT PRIMARY KEY,digest TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS reports(post_id INTEGER,reporter TEXT,reason TEXT,created INT,PRIMARY KEY(post_id,reporter));
        CREATE TABLE IF NOT EXISTS blocks(owner TEXT,other TEXT,PRIMARY KEY(owner,other));
        """)


def check(cond, msg="Ruxsat yo‘q"):
    if not cond:
        raise ValueError(msg)


def digest(password, salt):
    return hashlib.pbkdf2_hmac(
        "sha256", password.encode(), bytes.fromhex(salt), 600000
    ).hex()


SCOPES={"private","selected","friends","all"}
PRICES={1:500,2:300,3:1000,4:2000,5:10000}

def valid_date(v):
    if not isinstance(v,str):return False
    try:return date.fromisoformat(v).isoformat()==v
    except ValueError:return False

def number(v,lo=0,hi=1000000):
    return type(v) in (int,float) and math.isfinite(v) and lo<=v<=hi

def text(v,n):return isinstance(v,str) and len(v)<=n

def date_rule(h,k):
    rules=[r for r in h.get("rules",[]) if r["from"]<=k]
    return max(rules,key=lambda r:r["from"]) if rules else h

def eligible(h,k):
    if not (h["start"]<=k and (not h.get("end") or h["end"]>k) and not any(p["from"]<=k and (not p.get("to") or k<p["to"]) for p in h.get("pauses",[]))):return False
    r=date_rule(h,k)
    if r.get("mode")=="quota":return True
    if r.get("mode")=="interval":return (date.fromisoformat(k)-date.fromisoformat(r.get("from",h["start"]))).days % r["interval"]==0
    return date.fromisoformat(k).isoweekday()%7 in r["days"]

def done(h,k):
    if h.get("skips",{}).get(k,False):return False
    r=date_rule(h,k)
    if r.get("direction")=="max":return k in h["log"] and h["log"][k]<=r["goal"]
    return h["log"].get(k,0)>=r["goal"]

def quota_count(h,k):
    r=date_rule(h,k);d=date.fromisoformat(k);anchor=date.fromisoformat(r.get("from",h["start"]));first=d-timedelta(days=(d-anchor).days%r["interval"])
    return sum(eligible(h,x) and date_rule(h,x)==r and done(h,x) for x in ((first+timedelta(days=i)).isoformat() for i in range((d-first).days+1)))

def due(h,k):
    if not eligible(h,k) or h.get("skips",{}).get(k,False):return False
    r=date_rule(h,k)
    if r.get("mode")!="quota" or done(h,k):return True
    d=date.fromisoformat(k);next_day=(d+timedelta(days=1)).isoformat();anchor=date.fromisoformat(r.get("from",h["start"]))
    period_end=(d-anchor).days%r["interval"]==r["interval"]-1 or date_rule(h,next_day)!=r or h.get("end")==next_day
    return period_end and quota_count(h,k)<r["times"]

def validate_state(s):
    check(isinstance(s,dict),"Ma’lumot shakli xato")
    check(len(json.dumps(s,ensure_ascii=False).encode())<=2000000,"Hisob xotirasi limiti 2 MB")
    habits=s.get("habits");tasks=s.get("tasks")
    check(isinstance(habits,list) and len(habits)<=250 and isinstance(tasks,list) and len(tasks)<=4000,"Odat yoki vazifa limiti")
    ids=set();now=today().isoformat()
    for h in habits:
        check(isinstance(h,dict) and text(h.get("id"),100) and h["id"] and h["id"] not in ids and text(h.get("name"),50) and h["name"].strip() and valid_date(h.get("start")) and h["start"]<=now and (not h.get("end") or valid_date(h["end"])),"Odat ma’lumoti xato")
        ids.add(h["id"])
        def rule(r):
            check(isinstance(r,dict) and r.get("direction","min") in ("min","max"),"Maqsad turi xato")
            check(number(r.get("goal"),0 if r.get("direction")=="max" else .1,100000) and isinstance(r.get("days"),list) and 0<len(r["days"])<=7 and all(type(d)==int and 0<=d<=6 for d in r["days"]) and text(r.get("unit"),20),"Maqsad xato")
            mode=r.get("mode","weekdays")
            check(mode in ("weekdays","interval","quota"),"Takrorlanish xato")
            if mode!="weekdays":check(type(r.get("interval"))==int and 1<=r["interval"]<=365,"Interval xato")
            if mode=="quota":check(type(r.get("times"))==int and 1<=r["times"]<=r["interval"],"Davriy maqsad xato")
        rule(h)
        check(text(h.get("description",""),160) and h.get("color","green") in ("green","blue","purple","orange","rose","teal") and type(h.get("pinned",False))==bool,"Odat ko‘rinishi xato")
        rules=h.get("rules",[]);check(isinstance(rules,list) and len(rules)<=2000,"Tarix xato")
        for r in rules:
            rule(r);check(valid_date(r.get("from")) and r["from"]>=h["start"],"Maqsad sanasi xato")
        pauses=h.get("pauses",[]);check(isinstance(pauses,list) and len(pauses)<=1000,"Arxiv tarixi xato")
        for pause in pauses:check(isinstance(pause,dict) and valid_date(pause.get("from")) and valid_date(pause.get("to")) and pause["from"]<=pause["to"],"Arxiv sanasi xato")
        log=h.get("log");check(isinstance(log,dict) and len(log)<=10000 and all(valid_date(k) and h["start"]<=k<=now and number(v) for k,v in log.items()),"Odat natijasi xato")
        skips=h.get("skips",{});check(isinstance(skips,dict) and len(skips)<=10000 and all(valid_date(k) and h["start"]<=k<=now and v is True and not log.get(k) for k,v in skips.items()),"O‘tkazilgan kun xato")
        notes=h.get("notes",{});check(isinstance(notes,dict) and all(valid_date(k) and text(v,1000) for k,v in notes.items()),"Izoh xato")
        check(h.get("scope","") in SCOPES|{"",None},"Maxfiylik xato")
    for t in tasks:check(isinstance(t,dict) and text(t.get("name"),80) and valid_date(t.get("date")) and type(t.get("ok"))==bool and t.get("scope","") in SCOPES|{"",None},"Vazifa xato")
    privacy=s.get("privacy",{});check(isinstance(privacy,dict) and all(privacy.get(k) in SCOPES for k in ("habits","tasks","stats","garden")),"Maxfiylik xato")
    selected=s.get("selected",[]);check(isinstance(selected,list) and len(selected)<=1000 and all(text(v,24) for v in selected),"Kuzatuvchilar xato")
    items=s.get("items",[]);check(isinstance(items,list) and all(type(i)==int and i in PRICES for i in items) and len(items)==len(set(items)),"Do‘kon ma’lumoti xato")
    check(type(s.get("ice"))==int and 0<=s["ice"]<=100000,"Muz ma’lumoti xato")
    frozen=s.get("frozen",[]);check(isinstance(frozen,list) and len(frozen)==len(set(frozen)) and all(valid_date(k) and k<now for k in frozen),"Muz sanasi xato")

def economy(old,new):
    # Client-provided coins/earned are never accepted; existing pre-migration balance is grandfathered.
    earned=set(old.get("earned",[]));coins=max(0,int(old.get("coins",0)))
    old_items=set(old.get("items",[]));items=set(new.get("items",[]));old_frozen=set(old.get("frozen",[]));frozen=set(new.get("frozen",[]))
    check(old_items<=items and old_frozen<=frozen,"Oldingi xarid yoki muz tarixi o‘zgarmasin")
    def award(k,v):
        nonlocal coins
        if k not in earned:earned.add(k);coins+=v
    complete_dates=set();habits=new["habits"]
    for h in habits:
        days=sorted(k for k in h["log"] if due(h,k) and done(h,k))
        for k in days:award(h["id"]+k,10);complete_dates.add(k)
        streak=0;last=None
        for k in days:
            if last:
                x=date.fromisoformat(last)+timedelta(days=1);target=date.fromisoformat(k)
                # No need to scan long histories once a scheduled missing day is found.
                if (target-x).days>366:streak=0
                else:
                    while x<target:
                        key=x.isoformat()
                        if due(h,key) and key not in frozen:streak=0;break
                        x+=timedelta(days=1)
            streak+=1;last=k
            for n,v in ((7,100),(30,500),(100,2000)):
                if streak>=n:award(h["id"]+"milestone"+str(n),v)
    for k in complete_dates:
        planned=[h for h in habits if due(h,k)]
        if planned and all(done(h,k) for h in planned):award("full"+k,50)
    consumed=len(frozen-old_frozen)
    # Ice used on missed, scheduled past days only; never charge for days already complete.
    for k in frozen-old_frozen:
        planned=[h for h in habits if due(h,k)];check(planned and not all(done(h,k) for h in planned),"Bu sanaga muz kerak emas")
    purchases=new["ice"]-int(old.get("ice",0))+consumed
    check(purchases>=0,"Muz balansi xato")
    cost=100*purchases+sum(PRICES[i] for i in items-old_items)
    check(coins>=cost,"Tangalar yetarli emas; server balansi bilan tekshiring")
    result={"coins":coins-cost,"earned":sorted(earned),"items":sorted(items),"ice":new["ice"],"frozen":sorted(frozen)}
    new.update(result)
    key=today().isoformat();planned=[h for h in habits if due(h,key)]
    level=0
    earliest=min((h["start"] for h in habits),default=key)
    for i in range(min(3650,(today()-date.fromisoformat(earliest)).days+1)):
        k=(today()-timedelta(days=i)).isoformat();p=[h for h in habits if due(h,k)]
        if not p:continue
        if all(done(h,k) for h in p):level+=1
        elif i and k not in frozen:break
    new["summary"]={"stats":{"today":round(100*sum(done(h,key) for h in planned)/len(planned)) if planned else 0,"streak":level},"garden":{"level":level,"trees":[sum(due(h,k) and done(h,k) for k in h["log"]) for h in habits if not h.get("end") or h["end"]>key],"items":result["items"]}}
    return result

RATE_LOCK=threading.Lock();RATE={}
def limit(ip,op):
    # Per-process limits; use a reverse proxy with durable limits in production.
    now=time.monotonic();bucket="auth" if op in ("login","register","reset") else "ai" if op=="coach" else "write"
    cap=12 if bucket=="auth" else 20 if bucket=="ai" else 180
    with RATE_LOCK:
        if len(RATE)>5000:
            for k in list(RATE):
                if not RATE[k] or RATE[k][-1]<now-60:del RATE[k]
        check(len(RATE)<10000 or (ip,bucket) in RATE,"Server band")
        q=RATE.setdefault((ip,bucket),collections.deque())
        while q and q[0]<now-60:q.popleft()
        check(len(q)<cap,"Juda ko‘p so‘rov. Bir daqiqa kuting.");q.append(now)

def route(handler, db, op, d):
    def one(sql, *args):
        return db.execute(sql, args).fetchone()

    def state(u):
        row = one("select state from users where name=?", u)
        check(row, "Foydalanuvchi topilmadi")
        return json.loads(row[0])

    def allowed(owner, scope):
        if owner != me and one("select 1 from blocks where (owner=? and other=?) or (owner=? and other=?)",me,owner,owner,me):return False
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
    if op=="reset":
        u=d["user"].strip().lower();row=one("select digest from recovery where name=?",u)
        code=d.get("code","");pw=d.get("password","")
        check(text(code,200) and row and hmac.compare_digest(row[0],hashlib.sha256(code.encode()).hexdigest()),"Login yoki tiklash kodi xato")
        check(isinstance(pw,str) and 8<=len(pw)<=200,"Parol 8–200 belgi bo‘lsin")
        salt=secrets.token_hex(16);db.execute("update users set salt=?,pw=? where name=?",(salt,digest(pw,salt),u));db.execute("delete from sessions where name=?",(u,));db.execute("delete from recovery where name=?",(u,));return True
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
        handler.cookie="odat=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
    elif op=="recovery":
        code=secrets.token_urlsafe(32);db.execute("insert or replace into recovery values(?,?)",(me,hashlib.sha256(code.encode()).hexdigest()));return {"code":code}
    elif op=="deleteAccount":
        row=one("select salt,pw from users where name=?",me);pw=d.get("password","")
        check(isinstance(pw,str) and 8<=len(pw)<=200 and hmac.compare_digest(digest(pw,row[0]),row[1]),"Parol xato")
        for table,col in (("sessions","name"),("recovery","name"),("posts","owner"),("users","name"),("reports","reporter")):
            db.execute(f"delete from {table} where {col}=?",(me,))
        for table in ("follows","pairs"):db.execute(f"delete from {table} where a=? or b=?",(me,me))
        db.execute("delete from blocks where owner=? or other=?",(me,me));db.execute("delete from reports where post_id not in (select id from posts)")
        for pid,likes,comments in db.execute("select id,likes,comments from posts").fetchall():
            db.execute("update posts set likes=?,comments=? where id=?",(json.dumps([u for u in json.loads(likes) if u!=me]),json.dumps([c for c in json.loads(comments) if c[0]!=me]),pid))
        handler.cookie="odat=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0"
    elif op=="block":
        check(other!=me and one("select 1 from users where name=?",other))
        if d.get("action")=="remove":db.execute("delete from blocks where owner=? and other=?",(me,other))
        else:
            db.execute("insert or ignore into blocks values(?,?)",(me,other));db.execute("delete from follows where (a=? and b=?) or (a=? and b=?)",(me,other,other,me));db.execute("delete from pairs where (a=? and b=?) or (a=? and b=?)",(me,other,other,me))
    elif op=="report":
        row=one("select owner,scope from posts where id=?",d.get("id"));check(row and allowed(*row) and row[0]!=me);reason=d.get("reason","");check(text(reason,300) and reason.strip());db.execute("insert or replace into reports values(?,?,?,?)",(d["id"],me,reason,int(time.time())))
    elif op == "save":
        check(d.get("owner") == me and isinstance(d["state"], dict))
        old = state(me) or {}
        write_id=d.get("writeId","")
        if write_id and text(write_id,100) and old.get("lastWriteId")==write_id:
            return {"revision":old["revision"],"economy":{k:old[k] for k in ("coins","earned","items","ice","frozen")}}
        check(
            old.get("revision", 0) == d["state"].get("revision", 0),
            "Boshqa qurilmada o‘zgarish bor. Sahifani yangilang.",
        )
        validate_state(d["state"])
        # The same habit must keep its original creation date and historical rules.
        old_habits={h["id"]:h for h in old.get("habits",[])}
        now=today().isoformat()
        cutoff=old.get("savedOn",now)
        for h in d["state"]["habits"]:
            prior=old_habits.get(h["id"])
            if prior:
                check(h["start"]==prior["start"],"Odatning boshlanish sanasi o‘zgarmasin")
                legacy=[{"from":prior["start"],"goal":prior["goal"],"days":prior["days"],"unit":prior["unit"]}]
                original=[r for r in (prior.get("rules") or legacy) if r["from"]<=cutoff]
                proposed=[r for r in (h.get("rules") or legacy) if r["from"]<=cutoff]
                check(original==proposed,"Oldingi maqsadlar tarixi o‘zgarmasin")
        result=economy(old,d["state"])
        d["state"]["lastWriteId"]=write_id if text(write_id,100) else ""
        d["state"]["savedOn"]=now
        d["state"]["revision"] = old.get("revision", 0) + 1
        db.execute(
            "update users set state=? where name=?", (json.dumps(d["state"]), me)
        )
        return {"revision":d["state"]["revision"],"economy":result} if "writeId" in d else d["state"]["revision"]
    elif op == "follow":
        check(other != me and one("select 1 from users where name=?", other))
        action = d["action"]
        check(not one("select 1 from blocks where (owner=? and other=?) or (owner=? and other=?)",me,other,other,me))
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
                            and due(h,key)
                        ):
                            result[k].append(
                                dict(
                                    name=h["name"],
                                    goal=date_rule(h,key)["goal"],
                                    unit=date_rule(h,key)["unit"],
                                    direction=date_rule(h,key).get("direction","min"),
                                    log={key: h["log"][key]} if key in h["log"] else {},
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
        check(d.get("scope") in SCOPES and text(d.get("body"),1500) and (media or d["body"].strip()))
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
            blocked=[r[0] for r in db.execute("select other from blocks where owner=?",(me,))],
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
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        if self.cookie:
            self.send_header("Set-Cookie", self.cookie)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?")[0].strip("/") or "index.html"
        if re.fullmatch(r"downloads/Odatbek-\d+\.\d+\.\d+\.apk",path) and (ROOT / path).is_file():
            data = (ROOT / path).read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/vnd.android.package-archive")
            self.send_header("Content-Disposition", f'attachment; filename="{Path(path).name}"')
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
            "apk-release.json",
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
            origin=self.headers.get("Origin");host=self.headers.get("Host","")
            check(not origin or origin in {"http://"+host,"https://"+host},"So‘rov manbasi xato")
            op=self.path[5:];limit(self.client_address[0],op)
            d = json.loads(self.rfile.read(size));check(isinstance(d,dict),"So‘rov xato")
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
    if len(sys.argv)==3 and sys.argv[1]=="backup":
        dest=Path(sys.argv[2]).resolve();check(dest!=Path(DB).resolve() and not dest.exists(),"Yangi zaxira faylini tanlang")
        with closing(sqlite3.connect(DB)) as source, closing(sqlite3.connect(dest)) as target:source.backup(target)
        os.chmod(dest,0o600);print("Backup saved",dest);sys.exit(0)
    if len(sys.argv)>1 and sys.argv[1]=="moderate":
        with closing(sqlite3.connect(DB)) as db, db:
            if len(sys.argv)==3 and sys.argv[2].isdigit():
                db.execute("delete from posts where id=?",(int(sys.argv[2]),));db.execute("delete from reports where post_id=?",(int(sys.argv[2]),));print("Post deleted")
            else:
                for r in db.execute("select post_id,reporter,reason,created from reports order by created desc"):print(json.dumps(r,ensure_ascii=False))
        sys.exit(0)
    ThreadingHTTPServer(
        (os.getenv("HOST", "127.0.0.1"), int(os.getenv("PORT", "8080"))), Handler
    ).serve_forever()
