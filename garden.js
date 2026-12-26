// Project a rotating, depth-sorted miniature garden into a 2D canvas.
function garden(canvas, days, trees, items = [], pair = false) {
  if (!canvas) return;
  const c = canvas.getContext("2d"),
    tau = 2 * Math.PI;
  const season = Math.floor(((new Date().getMonth() + 1) % 12) / 3);
  const dark = new Date().getHours() >= 19 || new Date().getHours() < 6;
  if (dark && canvas.closest(".scene")) {
    canvas.parentElement.style.background = "linear-gradient(#153454,#498c88)";
    canvas.parentElement.querySelector("small").style.color = "#fff";
  }
  let angle = 0.38,
    start,
    frame = 0,
    last = 0;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  canvas.onpointerdown = (e) => {
    start = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (start != null) {
      angle += (e.clientX - start) * 0.015;
      start = e.clientX;
      draw();
    }
  };
  canvas.onlostpointercapture = canvas.onpointercancel = () => (start = null);
  function draw() {
    let w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    let d = Math.min(devicePixelRatio, 2),
      scale = Math.min(w / 345, h / 285);
    if (
      canvas.width !== Math.round(w * d) ||
      canvas.height !== Math.round(h * d)
    ) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    c.setTransform(
      scale * d,
      0,
      0,
      scale * d,
      (w * d) / 2,
      (h * d) / 2 + 56 * scale,
    );
    c.clearRect(-w / scale, -h / scale, (2 * w) / scale, (2 * h) / scale);
    if (canvas.closest(".scene")) {
      if (dark) ball(115, -144, 15, ["#fffde4", "#ffefac"]);
      else ball(115, -144, 19, ["#fffde4", "#ffda64"]);
      if (season === 0)
        for (let j = 0; j < 32; j++)
          ball(
            Math.sin(j * 24) * 162,
            ((frame * 19 + j * 23) % 255) - 188,
            1.7,
            ["white", "#ffffff80"],
          );
    }
    let queue = [],
      seed = 29;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    function pos(x, y, z) {
      let a = Math.cos(angle),
        b = Math.sin(angle),
        depth = z * a + x * b;
      return [x * a - z * b, depth * 0.345 - y, depth];
    }
    function ball(x, y, r, p, k = 1) {
      c.save();
      c.translate(x, y);
      c.scale(1, k);
      let g = c.createRadialGradient(-r * 0.38, -r * 0.55, 0.01, 0, 0, r);
      p.forEach((v, i) => g.addColorStop(i / (p.length - 1), v));
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.fill();
      c.restore();
    }
    function bead(x, y, z, r, p, k = 1) {
      let [u, v, t] = pos(x, y, z);
      queue.push([t, () => ball(u, v, r, p, k)]);
    }
    const green = ["#daff63", "#65b62c", "#14622b"],
      pink = ["#fff6e8", "#ff9bb9", "#b13d62"],
      gold = ["#fffec4", "#ffca23", "#d77912"],
      wood = ["#dd9651", "#995433", "#59281a"];
    ball(0, 58, 142, ["#08302d70", "#08302d00"], 0.26);
    for (let i = 29; i > 0; i -= 3)
      ball(0, i, 144 - i * 0.48, ["#f5bc72", "#a26238", "#583325"], 0.34);
    ball(0, 0, 145, ["#edff8b", "#8dce3b", "#397a26"], 0.35);
    for (let i = 0; i < 94; i++) {
      let a = rnd() * tau,
        r = 112 + 28 * rnd(),
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      bead(x, 2, z, 3 + rnd() * 6, green, 0.85);
      if (i % 3 === 0) bead(x, 9, z, 3, i % 2 ? pink : gold);
    }
    function tree(x, z, size, kind, level) {
      let [u, v, t] = pos(x, 0, z);
      let s = size * (0.76 + 0.24 * Math.min(1, Math.sqrt(level / 80)));
      queue.push([
        t,
        () => {
          ball(u, v, 38 * s, ["#193515a0", "#183b0a00"], 0.32);
          c.save();
          c.translate(u, v);
          c.scale(s, s);
          const trunk = c.createLinearGradient(-15, 0, 16, 0);
          wood.forEach((v, i) => trunk.addColorStop(i / 2, v));
          c.fillStyle = trunk;
          c.beginPath();
          c.moveTo(-25, 1);
          c.bezierCurveTo(-2, -15, -19, -44, -8, -89);
          c.lineTo(10, -92);
          c.quadraticCurveTo(1, -15, 25, 1);
          c.quadraticCurveTo(0, -4, -25, 1);
          c.fill();
          for (let j of [-1, 1]) {
            c.beginPath();
            c.moveTo(0, -32);
            c.quadraticCurveTo(j * 14, -38, j * 40, -87);
            c.lineWidth = 10;
            c.strokeStyle = trunk;
            c.stroke();
          }
          c.rotate(0.018 * Math.sin(frame + x));
          const palette =
            kind === 0 && season === 3
              ? ["#ffeb83", "#ed9220", "#a73616"]
              : kind === 1
                ? pink
                : kind === 2
                  ? ["#abffe1", "#27ae78", "#0b5346"]
                  : green;
          for (let i = 0; i < 39; i++) {
            let a = i * 2.4,
              r = 52 * Math.sqrt(i / 39),
              X = Math.sin(a) * r,
              Y = -104 + Math.cos(a) * r * 0.68;
            ball(X, Y, 18 + 10 * (1 - i / 39), palette);
            for (let j = 0; j < 4; j++)
              ball(
                X + Math.sin(j * 2) * 13,
                Y + Math.cos(j * 2) * 12,
                9,
                palette,
                0.88,
              );
            if (i % 6 === 0 && (level >= 7 || pair))
              ball(X, Y + 12, 5, gold, 1.15);
          }
          c.restore();
        },
      ]);
    }
    tree(0, 0, 1, items.includes(1) ? 1 : 0, days);
    trees.forEach((n, i) => {
      let a = (tau * i) / trees.length + 0.25;
      tree(Math.sin(a) * 103, Math.cos(a) * 98, 0.52, i % 3, n);
    });
    queue.sort((a, b) => a[0] - b[0]).forEach((q) => q[1]());
    c.font = "32px system-ui";
    c.textAlign = "center";
    items.forEach((i) => {
      if (i > 1)
        c.fillText(
          ["", "", "🦋", "⛲", "🏡", "🐉"][i],
          (i - 3.5) * 58,
          i === 2 ? -90 + Math.sin(frame * 2) * 12 : 39,
        );
    });
    if (pair) c.fillText("🤝", 0, 35);
    for (let i = 0; i < 10; i++) {
      c.fillStyle = "#ffffb5";
      c.beginPath();
      c.arc(
        Math.sin(i * 8) * 118,
        -65 + Math.cos(i * 7 + frame * 0.4) * 66,
        1.7 + Math.sin(i + frame),
        0,
        tau,
      );
      c.fill();
    }
  }
  draw();
  let obs = new ResizeObserver(() => {
    if (canvas.isConnected) draw();
    else obs.disconnect();
  });
  obs.observe(canvas);
  function tick(time) {
    if (!canvas.isConnected) {
      obs.disconnect();
      return;
    }
    if (
      time - last > 80 &&
      !document.hidden &&
      canvas.getBoundingClientRect().bottom > 0
    ) {
      frame = time / 1100;
      last = time;
      draw();
    }
    requestAnimationFrame(tick);
  }
  if (!still) requestAnimationFrame(tick);
}
