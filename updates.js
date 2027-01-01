const updates = (() => {
  const releases = self.ODAT_RELEASES,
    version = releases[0][0],
    sw = navigator.serviceWorker;
  let reg,
    pending = "",
    status = "",
    checking = false,
    reloading = false,
    busy = 0,
    started = false,
    wait;
  function setStatus(t) {
    status = t;
    const label = document.getElementById("updateStatus");
    if (label) label.textContent = t;
  }
  function card() {
    return `<section id="releases"><div class="row"><h3>Yangilanishlar</h3><b>v${version}</b></div>
  <p class="muted" id="updateStatus" role="status">${status || "Avtomatik tekshiruv yoqilgan"}</p>
  <button class="full primary" onclick="updates.check(true)">Yangilash</button>
  <div class="android-install">
    <div class="row"><strong>Android ilovasi</strong><small>APK · <span id="apkVersion">1.2.2</span></small></div>
    <p class="muted">Android 8 yoki yangiroq. Kundalik telefonda alohida saqlanadi.</p>
    <a id="apkDownload" class="install-apk" href="./downloads/Odatbek-1.2.2.apk" download="Odatbek-1.2.2.apk">↓ Ilovani o‘rnatish</a>
    <p class="muted" id="apkStatus">Brauzer versiyasi APKdan yangi bo‘lishi mumkin.</p><p class="muted">Yuklangan APK faylini ochib, «O‘rnatish»ni bosing.</p>
    <a id="apkAlt" class="apk-alt" href="https://raw.githubusercontent.com/bek155/odatbek/main/downloads/Odatbek-1.2.2.apk">GitHub orqali yuklash</a>
  </div>
  <details style="margin-top:14px"><summary>Versiyalar tarixi</summary>
  ${releases.map(([v, n]) => "<p><b>v" + v + "</b> · " + n + "</p>").join("")}</details></section>`;
  }
  async function refreshApk(){
    try{let r=await fetch("apk-release.json",{cache:"no-store"});if(!r.ok)return;const m=await r.json();if(!/^\d+\.\d+\.\d+$/.test(m.version))return;
      const filename=`Odatbek-${m.version}.apk`,v=$("#apkVersion"),a=$("#apkDownload"),alt=$("#apkAlt"),status=$("#apkStatus");if(!v||!a||!alt||!status)return;
      v.textContent=m.version;a.href="./downloads/"+filename;a.download=filename;alt.href="https://raw.githubusercontent.com/bek155/odatbek/main/downloads/"+filename;
      status.textContent=m.version===version?"APK va brauzer versiyasi mos.":"APK "+m.version+" · brauzer "+version+". Android yangilanishi hali alohida chiqariladi.";
    }catch{}
  }
  function dirty() {
    return (
      box.open ||
      busy ||
      document.hidden ||
      document.getElementById("sync")?.textContent ||
      [
        ...document.querySelectorAll("main input,main textarea,main select"),
      ].some((el) =>
        el.tagName === "SELECT"
          ? el.closest("form") && el.selectedIndex > 0
          : el.type !== "checkbox" && el.value !== el.defaultValue,
      )
    );
  }
  async function activate() {
    clearTimeout(wait);
    if (!pending || reloading) return;
    await saveQueue;
    if (!navigator.onLine || dirty()) {
      setStatus(
        "Yangi versiya tayyor. Internetga ulangach va joriy ish tugagach o‘rnatiladi.",
      );
      wait = setTimeout(activate, 1500);
      return;
    }
    reloading = true;
    sessionStorage.setItem(
      "odat.updateReturn",
      JSON.stringify({ page, tab, from: version }),
    );
    location.reload();
  }
  function inspect() {
    let worker = sw?.controller;
    if (!worker) return;
    const channel = new MessageChannel();
    const timeout = setTimeout(() => channel.port1.close(), 5000);
    channel.port1.onmessage = (e) => {
      clearTimeout(timeout);
      channel.port1.close();
      if (
        worker !== sw.controller ||
        typeof e.data !== "string" ||
        e.data === version
      )
        return;
      if (pending !== e.data) toast("Yangi versiya mavjud · " + e.data);
      pending = e.data;
      setStatus("Yangilanish tayyor");
      clearTimeout(wait);
      wait = setTimeout(activate, 1600);
    };
    worker.postMessage("VERSION", [channel.port2]);
  }
  const watched = new WeakSet();
  function watch() {
    const w = reg.installing;
    if (!w || watched.has(w)) return;
    watched.add(w);
    setStatus("Fayllar yuklanmoqda…");
    w.addEventListener("statechange", () => {
      if (w.state === "activated") {
        setStatus("Versiya tekshirildi");
        inspect();
      }
      if (w.state === "redundant")
        setStatus("Yuklash tugamadi. Joriy versiya saqlandi.");
    });
  }
  async function check(manual = false) {
    if (!sw || location.protocol === "file:") {
      setStatus("Yangilanish uchun HTTPS havolasini oching.");
      return;
    }
    if (!navigator.onLine) {
      setStatus("Oflayn. Internet qaytganda tekshiriladi.");
      return;
    }
    if (pending) {
      activate();
      return;
    }
    if (checking) return;
    checking = true;
    setStatus("Tekshirilmoqda…");
    try {
      if (!reg) {
        reg = await sw.register("./sw.js", { updateViaCache: "none" });
        reg.addEventListener("updatefound", watch);
      }
      if (!reg.installing) await reg.update();
      watch();
      inspect();
      if (!reg.installing && !pending)
        setStatus(
          "Tekshirildi · " +
            new Date().toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
            }),
        );
    } catch {
      setStatus("Tekshiruv amalga oshmadi. Yana urinib ko‘ramiz.");
    } finally {
      checking = false;
      if (manual) {toast(status);refreshApk();}
    }
  }
  function start() {
    if (started) return;
    started = true;
    const previous = sessionStorage.getItem("odat.updateReturn");
    if (previous) {
      sessionStorage.removeItem("odat.updateReturn");
      try {
        const prev = JSON.parse(previous);
        if (prev.from !== version) {
          tab = prev.tab;
          go(prev.page);
          toast("Odatbek " + version + " versiyasiga yangilandi");
        }
      } catch {}
    }
    sw?.addEventListener("controllerchange", inspect);
    window.addEventListener("online", () => {
      if (me && pendingSave) flushSync();
      refreshApk();
      check();
    });
    window.addEventListener("offline", () =>
      setStatus("Oflayn. Internet qaytganda tekshiriladi."),
    );
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) check();
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) check();
    });
    setInterval(() => {
      if (!document.hidden) check();
    }, 300000);
    check();
  }
  return {
    card,
    refreshApk,
    check,
    start,
    async track(fn) {
      busy++;
      try {
        return await fn();
      } finally {
        busy--;
      }
    },
  };
})();
