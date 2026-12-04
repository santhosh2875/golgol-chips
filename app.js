/* Golgol: how the page behaves. The words are in config.js, the 3D tubes and chips in gl.js,
 * the labels, flavour pieces and sounds in art.js. */
(() => {
  "use strict";

  const C = window.GOLGOL, F = C.flavours, N = F.length, A = window.Art, GL = window.TubeGL;
  const TAU = Math.PI * 2;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const back = (t) => { t = clamp(t, 0, 1) - 1; return 1 + 2.70158 * t * t * t + 1.70158 * t * t; };
  const wrap = (i) => ((i % N) + N) % N;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (n) => C.currency + n;
  const two = (n) => String(n).padStart(2, "0");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hoverable = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const params = new URLSearchParams(window.location.search);
  const PAPER = [1.0, 0.95, 0.86];
  const root = document.documentElement;

  const start = wrap(C.startFlavour || 0);
  // pos is where the turntable is (it may run past the ends), target is where it is heading.
  const S = { cur: start, pos: start, target: start, vel: 0, box: [], leaving: [], packs: 0, auto: !reduced,
    t: 0, dt: 0.016, tint: [1, 1, 1], live: false, ready: false, uid: 1 };
  const vis = {};

  // Where the mouse is, from -1 to 1. The big tubes lean towards it a little.
  const mouse = { tx: 0, ty: 0, x: 0, y: 0 };
  if (hoverable && !reduced) {
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || !e.isTrusted) return;
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  /* ---------- Small helpers shared by the parts ---------- */
  function field(n, seed) {
    let s = seed * 7919 + 13;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: n }, (_, k) => ({
      x: rnd(), y: rnd(), z: rnd(), ph: rnd() * TAU, sp: 0.4 + rnd() * 0.6, k, rot: rnd() * TAU, vr: rnd() - 0.5, crumb: k % 3 === 2,
    }));
  }

  // Flavour pieces and crumbs drifting down through a view. Near ones are drawn in front of the tubes.
  function drawBits(v, list, fi, front, size, alpha) {
    const spr = A.sprites[fi], t = S.t;
    for (let n = 0; n < list.length; n++) {
      const p = list[n];
      if ((p.z > 0.72) !== front) continue;
      const yy = (((p.y + t * 0.014 * p.sp * (p.crumb ? 2.2 : 1)) % 1) + 1) % 1;
      const x = (p.x + Math.sin(t * 0.3 * p.sp + p.ph) * 0.025) * v.w;
      const y = (yy * 1.3 - 0.15) * v.h;
      const s = size * (0.45 + p.z * 0.9), a = (0.4 + p.z * 0.6) * alpha;
      if (p.crumb) A.crumb(v.ctx, x, y, s * 0.16, a, p.rot + t * p.vr);
      else A.drawSprite(v.ctx, spr[p.k % spr.length], x, y, s, p.rot + t * p.vr * 0.6, a);
    }
  }

  function shadow(ctx, x, y, r, alpha, flat) {
    if (alpha <= 0.01 || r < 2) return;
    ctx.save();
    ctx.translate(x, y); ctx.scale(1, flat || 0.17);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.restore();
  }

  let toastTimer = 0;
  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("is-on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove("is-on"), 2800);
  }

  function bump() {
    const b = $("basket");
    b.classList.remove("is-bump"); void b.offsetWidth; b.classList.add("is-bump");
  }

  /* ---------- Colour: the page follows the tube at the front ---------- */
  let lastPaint = "";
  function paint() {
    const a = Math.floor(S.pos), t = S.pos - a, fa = F[wrap(a)], fb = F[wrap(a + 1)];
    const rgb = A.mix(fa.rgb, fb.rgb, t), ink = A.mix(fa.inkRgb, fb.inkRgb, t), deep = A.mix(rgb, A.BLACK, 0.5);
    S.tint = [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255];
    const list = (c) => `${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}`;
    const key = list(rgb) + list(ink);
    if (key === lastPaint) return;
    lastPaint = key;
    root.style.setProperty("--fl-rgb", list(rgb));
    root.style.setProperty("--ink-rgb", list(ink));
    root.style.setProperty("--deep-rgb", list(deep));
  }

  /* ---------- Top bar: its colours and the lit link follow what is under it ---------- */
  const zones = Array.from(document.querySelectorAll("main [data-tone], footer[data-tone]"));
  const navLinks = Array.from(document.querySelectorAll("#nav a"));
  const navTargets = navLinks.map((a) => $(a.getAttribute("href").slice(1)));
  let lastTone = "", lastNav = -1;
  function chrome() {
    let tone = "flavour";
    for (let i = 0; i < zones.length; i++) {
      const r = zones[i].getBoundingClientRect();
      if (r.top <= 34 && r.bottom > 34) tone = zones[i].dataset.tone;
    }
    if (tone !== lastTone) { lastTone = tone; $("top").dataset.tone = tone; }
    let cur = 0;
    for (let i = 0; i < navTargets.length; i++) if (navTargets[i].getBoundingClientRect().top <= window.innerHeight * 0.45) cur = i;
    if (cur !== lastNav) {
      lastNav = cur;
      navLinks.forEach((a, i) => { if (i === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    }
  }

  /* ---------- 1. The turntable ---------- */
  const hero = { v: GL.view($("heroView")), el: $("flavours"), bits: field(14, 3), boxes: [], drag: null, gap: 200, timer: 0, poke: 0, pop: 0 };
  const STEP = TAU / N;

  const slotOf = (i) => {
    let s = (i - S.pos) % N;
    if (s < -N / 2) s += N;
    if (s >= N / 2) s -= N;
    return s;
  };

  function showFlavour() {
    const f = F[S.cur], name = $("flavName");
    name.innerHTML = f.lines.map((l) => `<span>${esc(l)}</span>`).join("");
    name.classList.toggle("is-long", f.lines.some((l) => l.length > 8));
    name.classList.remove("is-in"); void name.offsetWidth; name.classList.add("is-in");
    $("flavTag").textContent = f.tag;
    $("flavNo").textContent = two(S.cur + 1);
    $("flavHeat").innerHTML = [0, 1, 2].map((k) => `<i class="${k < f.heat ? "on" : ""}"></i>`).join("") + `<b>${esc(C.hero.heat[f.heat])}</b>`;
    document.querySelectorAll("#flavDots button").forEach((b, i) => { b.setAttribute("aria-selected", String(i === S.cur)); });
    const last = document.querySelector('.chapter[data-ch="3"]');
    if (last) {
      last.querySelector("h2").textContent = f.name;
      last.querySelector("p:last-child").textContent = f.note;
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", f.color);
  }

  function select(i) {
    S.target = i;
    const c = wrap(Math.round(i));
    if (c !== S.cur) { S.cur = c; showFlavour(); }
  }
  function selectFlavour(fi) {
    const at = Math.round(S.target);
    let d = (fi - wrap(at)) % N;
    if (d > N / 2) d -= N;
    if (d < -N / 2) d += N;
    select(at + d);
  }
  function step(dir) { select(Math.round(S.target) + dir); hero.timer = -2; }

  function stepCarousel() {
    const dt = S.dt;
    if (!(hero.drag && hero.drag.moved)) {
      if (reduced) { S.pos = S.target; S.vel = 0; }
      else {
        S.vel += ((S.target - S.pos) * 26 - S.vel * 9.5) * dt;
        S.pos += S.vel * dt;
        if (Math.abs(S.target - S.pos) < 0.0004 && Math.abs(S.vel) < 0.002) { S.pos = S.target; S.vel = 0; }
      }
    }
    hero.poke *= Math.exp(-dt * 3);
    if (hero.poke < 0.002) hero.poke = 0;
    hero.pop *= Math.exp(-dt * 2.2);
    if (hero.pop < 0.002) hero.pop = 0;
    if (S.auto && S.ready && vis.flavours && !hero.drag && !document.hidden) {
      hero.timer += dt;
      if (hero.timer > 3) { hero.timer = 0; select(Math.round(S.target) + 1); }
    }
  }

  function pokeFront() { hero.poke += TAU; hero.pop = 1; A.Sound.pop(520); }

  hero.el.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    hero.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pos: S.pos, moved: false, last: e.clientX, lastT: performance.now(), v: 0 };
  });
  hero.el.addEventListener("pointermove", (e) => {
    const d = hero.drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - d.y)) {
      d.moved = true;
      hero.el.classList.add("is-drag");
      try { hero.el.setPointerCapture(d.id); } catch (_) { /* fine without it */ }
    }
    if (!d.moved) return;
    const now = performance.now();
    d.v = ((e.clientX - d.last) / Math.max(1, now - d.lastT)) * 1000;
    d.last = e.clientX; d.lastT = now;
    S.pos = d.pos - dx / hero.gap; S.target = S.pos; S.vel = 0;
    const c = wrap(Math.round(S.pos));
    if (c !== S.cur) { S.cur = c; showFlavour(); }
  });
  const heroUp = (e) => {
    const d = hero.drag;
    if (!d || e.pointerId !== d.id) return;
    hero.drag = null;
    hero.el.classList.remove("is-drag");
    hero.timer = -3;
    if (d.moved) {
      S.vel = -d.v / hero.gap;
      select(Math.round(S.pos - clamp((d.v / hero.gap) * 0.16, -1.4, 1.4)));
    } else if (e.type === "pointerup") {
      const r = hero.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let hit = null;
      hero.boxes.forEach((b) => {
        if (Math.abs(x - b.x) < b.w / 2 && Math.abs(y - b.y) < b.h / 2 && (!hit || b.z > hit.z)) hit = b;
      });
      if (hit) {
        if (hit.i === S.cur) pokeFront();
        else selectFlavour(hit.i);
      }
    }
  };
  hero.el.addEventListener("pointerup", heroUp);
  hero.el.addEventListener("pointercancel", heroUp);
  $("flavPrev").addEventListener("click", () => step(-1));
  $("flavNext").addEventListener("click", () => step(1));
  $("autoplay").addEventListener("click", () => {
    S.auto = !S.auto; hero.timer = 0;
    $("autoplay").setAttribute("aria-pressed", String(S.auto));
    $("flavName").setAttribute("aria-live", S.auto ? "off" : "polite");
  });

  // A flat circle lying on the floor of a view, as the camera sees it.
  function floorRing(v, cx, y, zc, R, n) {
    const ctx = v.ctx;
    ctx.beginPath();
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * TAU, p = v.project(cx + R * Math.sin(a), y, zc + R * Math.cos(a));
      if (k) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
    }
    ctx.closePath();
  }

  function drawHero() {
    const v = hero.v;
    if (!v.begin()) return;
    const w = v.w, h = v.h, t = S.t, phone = w < 820, ctx = v.ctx;
    const H = phone ? clamp(Math.min(h * 0.3, w * 0.6), 150, 260) : clamp(h * 0.5, 250, 460);
    const cx = phone ? w * 0.5 : w * 0.7, floorY = phone ? h * 0.45 : h * 0.79;
    const Rr = H * (phone ? 0.7 : 0.96), zc = -Rr;
    hero.gap = Rr * STEP * 0.9;
    hero.boxes.length = 0;

    drawBits(v, hero.bits, S.cur, false, H * 0.16, 0.9);

    // The table: a thick dark disc with a cream ring and one coloured spot for every tube.
    const Rd = Rr + H * (phone ? 0.16 : 0.25), deep = A.mix(F[S.cur].rgb, A.BLACK, 0.62);
    floorRing(v, cx, floorY + H * 0.07, zc, Rd, 64); ctx.fillStyle = A.css(A.mix(deep, A.BLACK, 0.45)); ctx.fill();
    shadow(ctx, v.project(cx, floorY + H * 0.1, zc).x, v.project(cx, floorY + H * 0.12, zc).y, Rd * 1.1, 0.35, 0.26);
    floorRing(v, cx, floorY, zc, Rd, 64); ctx.fillStyle = A.css(deep); ctx.fill();
    floorRing(v, cx, floorY, zc, Rd * 0.97, 64); ctx.strokeStyle = "rgba(255,243,219,0.9)"; ctx.lineWidth = 2; ctx.stroke();
    floorRing(v, cx, floorY, zc, Rr * 0.52, 48); ctx.strokeStyle = "rgba(255,243,219,0.25)"; ctx.lineWidth = 1.5; ctx.setLineDash([3, 9]); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < N; i++) {
      const ang = slotOf(i) * STEP;
      floorRing(v, cx + Rr * Math.sin(ang), floorY, zc + Rr * Math.cos(ang), H * 0.21, 28);
      ctx.fillStyle = F[i].color; ctx.fill();
    }

    for (let i = 0; i < N; i++) {
      const s = slotOf(i), a = Math.abs(s), ang = s * STEP;
      const x = cx + Rr * Math.sin(ang), z = zc + Rr * Math.cos(ang);
      const near = 1 - Math.min(a, 1), depth = (1 + Math.cos(ang)) / 2;
      const y = floorY - H * 0.5 - near * H * 0.012 * (1 + Math.sin(t * 1.4));
      const p = v.project(x, y, z);
      const tube = {
        x, y, z, h: H, label: i, alpha: 0.62 + 0.38 * smooth(depth * 1.6), tint: S.tint,
        ry: ang + Math.sin(t * 0.9 + i) * 0.1 * near + hero.poke * near + mouse.x * 0.35 * near,
        rx: 0.1 - mouse.y * 0.1 * near, rz: 0,
        lidUp: hero.pop * near * 0.2, lidTilt: hero.pop * near * 0.5, lidSide: hero.pop * near * 0.06,
      };
      v.tube(tube);
      if (hero.pop * near > 0.03) {
        const m = GL.rot(tube.rx, tube.ry, tube.rz);
        for (let k = 0; k < 4; k++) {
          const q = GL.at(tube, 0, 0.4 + hero.pop * 0.1 + k * GL.CHIP_GAP, 0);
          v.chip({ x: q.x, y: q.y, z: q.z, h: H, m, dust: F[i].dustRgb, seed: k * 3 + i });
        }
      }
      hero.boxes.push({ i, x: p.x, y: p.y, w: H * p.k * GL.WIDTH * 1.25, h: H * p.k, z });
    }
    v.flush();
    drawBits(v, hero.bits, S.cur, true, H * 0.16, 0.95);
  }

  /* ---------- 2. Pop the lid: one tube, four chapters, then the count ---------- */
  const pop = { v: GL.view($("popView")), el: $("pop"), pin: document.querySelector(".pop-pin"), bits: field(12, 9), storm: [], ch: -2, geo: "", spawn: 0 };
  const KEY_P = [0, 0.1, 0.3, 0.5, 0.7, 0.8];
  const KEY_RY = [-1.1, -0.2, 0.9, 0.25, -0.5, 0];
  const KEY_RZ = [-0.16, -0.08, 0.1, -0.06, -0.24, 0];
  const KEY_RX = [0.1, 0.12, 0.3, 0.34, 0.26, 0.1];
  const keyed = (keys, p) => {
    for (let i = 0; i < KEY_P.length - 1; i++) {
      if (p <= KEY_P[i + 1]) return lerp(keys[i], keys[i + 1], smooth((p - KEY_P[i]) / (KEY_P[i + 1] - KEY_P[i])));
    }
    return keys[keys.length - 1];
  };
  const NCH = 26;

  function buildPop() {
    const chapters = $("chapters"), callouts = $("callouts"), steps = $("popSteps");
    C.pop.chapters.forEach((c, k) => {
      const el = document.createElement("article");
      el.className = "chapter"; el.dataset.ch = String(k);
      el.innerHTML = `<p class="eyebrow">${two(k + 1)} · ${esc(c.label)}</p><h2>${esc(c.title || "")}</h2><p>${esc(c.text || "")}</p>`;
      chapters.append(el);
      (c.notes || []).slice(0, 2).forEach((note, n) => {
        const s = document.createElement("span");
        s.className = "callout"; s.dataset.ch = String(k); s.dataset.n = String(n);
        s.innerHTML = `<i></i>${esc(note)}`;
        callouts.append(s);
      });
      const li = document.createElement("li");
      li.innerHTML = `<button type="button" aria-label="Chapter ${k + 1}: ${esc(c.label)}"><span>${esc(c.label)}</span></button>`;
      li.firstChild.addEventListener("click", () => {
        const r = pop.el.getBoundingClientRect(), total = r.height - window.innerHeight;
        window.scrollTo({ top: window.scrollY + r.top + total * (k * 0.2 + 0.12), behavior: reduced ? "auto" : "smooth" });
      });
      steps.append(li);
    });
    $("countLabel").textContent = C.pop.count.label;
    $("countUnit").textContent = C.pop.count.unit;
  }

  function drawPop() {
    const r = pop.el.getBoundingClientRect(), total = r.height - window.innerHeight;
    const p = clamp(-r.top / total, 0, 1), e = smooth((p - 0.8) / 0.2);
    const ch = p >= 0.8 ? -1 : Math.min(3, Math.floor(p / 0.2));
    if (ch !== pop.ch) {
      pop.ch = ch;
      pop.pin.querySelectorAll(".chapter, .callout").forEach((el) => el.classList.toggle("is-on", Number(el.dataset.ch) === ch));
      pop.pin.querySelectorAll(".steps button").forEach((b, k) => { if (k === ch) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
      if (ch >= 0) $("popNo").textContent = two(ch + 1);
      if (ch === 1) A.Sound.pop(600);
    }
    pop.pin.style.setProperty("--no", (1 - e).toFixed(3));
    pop.pin.style.setProperty("--count", clamp(e * 3, 0, 1).toFixed(3));
    $("countNo").textContent = String(Math.round(e * C.chipsPerTube));

    const v = pop.v;
    if (!v.begin()) return;
    const w = v.w, h = v.h, t = S.t, phone = w < 820;
    const bx = phone ? w * 0.46 : w * 0.64, by = phone ? h * 0.42 : h * 0.67;
    const H0 = phone ? Math.min(h * 0.3, w * 0.8) : Math.min(h * 0.47, w * 0.42);
    const geo = `${Math.round(bx)}|${Math.round(by)}|${Math.round(H0)}`;
    if (geo !== pop.geo) {
      pop.geo = geo;
      pop.pin.querySelectorAll(".callout").forEach((el) => {
        el.style.setProperty("--x", `${Math.round(bx + H0 * 0.2)}px`);
        el.style.setProperty("--y", `${Math.round(by + H0 * (el.dataset.n === "0" ? -0.2 : 0.26))}px`);
      });
    }
    const H = H0 * lerp(1, 0.62, e);
    const x = lerp(bx, w * 0.5, e), y = lerp(by, h * 0.56, e) + Math.sin(t * 1.1) * H * 0.008;
    const pp = Math.min(p, 0.8);
    const f = F[S.cur];

    drawBits(v, pop.bits, S.cur, false, H0 * 0.1, 0.9 * (1 - e * 0.6));

    const open = smooth((p - 0.2) / 0.07);                   // the lid comes off
    const rise = smooth((p - 0.27) / 0.25);                  // the stack rises out
    const fan = smooth((p - 0.58) / 0.2) * (1 - e);          // and spreads like a hand of cards
    const tube = {
      x, y, z: 0, h: H, label: S.cur, tint: S.tint,
      ry: keyed(KEY_RY, pp) + e * TAU + Math.sin(t * 0.7) * 0.05 + mouse.x * 0.3,
      rx: keyed(KEY_RX, pp) - mouse.y * 0.12,
      rz: keyed(KEY_RZ, pp) + Math.sin(t * 34) * 0.02 * open * (1 - open) * 4,
      lidUp: open * (0.16 + 0.03 * Math.sin(t * 1.6)) + e * 0.4, lidSide: open * 0.6, lidTilt: open * 1.15 + Math.sin(t * 1.3) * 0.08 * open, lidAlpha: 1 - e,
    };
    shadow(v.ctx, x, y + H * 0.56, H * 0.3, 0.3 * (1 - e * 0.5));

    // The count at the end: chips fly up past the tube.
    pop.spawn += e * 46 * S.dt;
    while (pop.spawn >= 1 && pop.storm.length < 70) {
      pop.spawn -= 1;
      pop.storm.push({ x: Math.random() * w, y: h + 60, vy: 220 + Math.random() * 520, z: -260 + Math.random() * 420, rx: Math.random() * TAU, ry: Math.random() * TAU, sp: (Math.random() - 0.5) * 6, seed: Math.random() * 40 });
    }
    if (pop.spawn > 2) pop.spawn = 0;
    pop.storm = pop.storm.filter((b) => { b.y -= b.vy * S.dt; return b.y > -80; });
    pop.storm.forEach((b) => v.chip({ x: b.x, y: b.y, z: b.z, h: H0 * 0.8, rx: b.rx + t * b.sp, ry: b.ry, rz: t * b.sp * 0.6, dust: f.dustRgb, seed: b.seed }));

    v.tube(tube);
    if (open > 0.01 && e < 0.98) {
      const M = GL.rot(tube.rx, tube.ry, tube.rz);
      const base = lerp(0.44 - NCH * GL.CHIP_GAP, 0.54, rise);
      for (let k = 0; k < NCH; k++) {
        const u = k / (NCH - 1) - 0.5, a = u * 2.5 * fan;
        // in the stack: one above the other. in the fan: on an arc, face towards you.
        const sy = base + k * GL.CHIP_GAP;
        const lx = lerp(0, Math.sin(a) * 0.5, fan) + e * u * 2.4, ly = lerp(sy, 0.5 + Math.cos(a) * 0.5 - 0.14, fan) + e * (0.6 + Math.abs(u)), lz = fan * 0.02 * k;
        const q = GL.at(tube, lx, ly, lz);
        v.chip({ x: q.x, y: q.y, z: q.z, h: H, m: GL.mul3(M, GL.rot(fan * 1.2, ((k % 3) - 1) * 0.07 * (1 - fan), -a)), dust: f.dustRgb, seed: k * 1.7, alpha: 1 - e });
      }
    }
    v.flush();
    drawBits(v, pop.bits, S.cur, true, H0 * 0.1, 0.95 * (1 - e * 0.6));
  }

  /* ---------- 3. Stack them: a small game ---------- */
  const G = { v: GL.view($("stackView")), mode: "idle", chips: [], phase: 0, drop: null, lean: 0, dir: 1, best: 0, fallT: 0, cam: 0, geo: null, miss: null, demoHint: 0 };
  const SUPPORT = 0.62;                       // how far the weight above a chip may sit from its middle (in chip widths / 2)
  try { G.best = parseInt(window.localStorage.getItem("golgol-best"), 10) || 0; } catch (_) { G.best = 0; }

  function gameHud() {
    $("stackHeight").textContent = String(G.chips.length);
    $("stackBest").textContent = String(G.best);
    $("stackLean").style.transform = `scaleX(${clamp(G.lean, 0, 1).toFixed(3)})`;
    $("stackLean").classList.toggle("is-bad", G.lean > 0.7);
    $("stackTap").textContent = G.mode === "play" ? C.game.drop : C.game.tap;
  }
  // How close the tower is to falling: 0 is dead straight, 1 is over. Also which way it leans.
  function leanOf(chips) {
    let worst = 0, dir = 1;
    for (let j = 0; j < chips.length - 1; j++) {
      let sum = 0;
      for (let k = j + 1; k < chips.length; k++) sum += chips[k].x;
      const off = sum / (chips.length - 1 - j) - chips[j].x;
      if (Math.abs(off) / SUPPORT > worst) { worst = Math.abs(off) / SUPPORT; dir = off < 0 ? -1 : 1; }
    }
    return { lean: worst, dir };
  }
  function gameReset() {
    G.mode = "idle"; G.chips = [{ x: 0, a: 1, seed: 1 }, { x: 0.04, a: 1, seed: 2 }, { x: -0.03, a: 1, seed: 3 }]; G.drop = null; G.lean = 0; G.fallT = 0; G.miss = null; G.phase = 0;
    $("stackResult").hidden = true; $("stackStart").textContent = C.game.start; $("stackStage").classList.remove("is-play");
    gameHud();
  }
  function gameStart() {
    G.mode = "play"; G.chips = [{ x: 0, a: 1, seed: 1 }]; G.drop = null; G.cam = 0; G.lean = 0; G.fallT = 0; G.miss = null; G.phase = -Math.PI / 2;
    $("stackResult").hidden = true; $("stackStage").classList.add("is-play");
    $("stackStart").textContent = C.game.again;
    gameHud();
  }
  function gameOver(missed) {
    const n = G.chips.length;
    G.mode = "fall"; G.fallT = 0;
    if (n > G.best) { G.best = n; try { window.localStorage.setItem("golgol-best", String(n)); } catch (_) { /* no storage */ } }
    const grade = C.game.grades.find((g) => n <= g[0]) || C.game.grades[C.game.grades.length - 1];
    const res = $("stackResult");
    res.innerHTML = `<p>${esc(missed ? C.game.miss : C.game.over)}</p><b>${n}<small>${esc(C.game.unit)}</small></b><span>${esc(grade[1])}</span>`;
    A.Sound.crunch(0.5);
    window.setTimeout(() => { if (G.mode === "fall") { G.mode = "over"; res.hidden = false; $("stackStage").classList.remove("is-play"); gameHud(); } }, 1100);
    gameHud();
  }
  // Where the sliding chip is, in chip half-widths from the middle of the table.
  const sliderX = () => Math.sin(G.phase) * 1.9;
  function gameDrop() {
    if (G.mode !== "play" || G.drop) return false;
    G.drop = { x: sliderX(), a: 0, seed: G.chips.length * 2.3 + 5 };
    return true;
  }
  function gameLand() {
    const d = G.drop, top = G.chips[G.chips.length - 1];
    G.drop = null;
    if (Math.abs(d.x - top.x) > 1.3) { G.miss = { x: d.x, t: 0, seed: d.seed }; gameOver(true); return; }
    G.chips.push({ x: d.x, a: 1, seed: d.seed });
    const l = leanOf(G.chips);
    G.lean = l.lean; G.dir = l.dir;
    A.Sound.crunch(0.08); A.Sound.pop(300 + G.chips.length * 22);
    if (G.lean >= 1) gameOver(false); else gameHud();
  }

  function buildGame() {
    const g = C.game;
    $("stackLabel").textContent = g.label; $("stackTitle").textContent = g.title; $("stackText").textContent = g.text;
    $("stackHeightLabel").textContent = g.height; $("stackBestLabel").textContent = g.best; $("stackLeanLabel").textContent = g.lean;
    $("stackTap").textContent = g.drop;
    $("stackStart").addEventListener("click", gameStart);
    const stage = $("stackStage");
    stage.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (G.mode === "play") { gameDrop(); e.preventDefault(); } else if (G.mode !== "fall") gameStart();
    });
    window.addEventListener("keydown", (e) => {
      if (e.code !== "Space" && e.key !== "Enter") return;
      if (G.mode !== "play" || !vis.stack || /INPUT|TEXTAREA|SELECT|BUTTON|A/.test((e.target && e.target.tagName) || "")) return;
      e.preventDefault(); gameDrop();
    });
    gameReset();
  }

  function drawGame() {
    const v = G.v;
    if (!v.begin()) return;
    const w = v.w, h = v.h, dt = S.dt, t = S.t, ctx = v.ctx;
    const Rpx = clamp(Math.min(w * 0.17, h * 0.13), 44, 96), Hs = Rpx / GL.CHIP_R, pitch = GL.CHIP_GAP * Hs * 1.25;
    const cx = w / 2, n = G.chips.length;
    G.cam += (Math.max(0, n * pitch - h * 0.36) - G.cam) * Math.min(1, dt * 4);
    const baseY = h * 0.8 + G.cam, f = F[S.cur], RX = 0.56;
    G.geo = { cx, Rpx, pitch, baseY };

    // the plate
    ctx.save(); ctx.translate(cx, baseY + Rpx * 0.34); ctx.scale(1, 0.3);
    ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.beginPath(); ctx.arc(0, 26, Rpx * 2.5, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff3db"; ctx.beginPath(); ctx.arc(0, 0, Rpx * 2.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgb(${f.rgb.join(",")})`; ctx.lineWidth = 8; ctx.setLineDash([4, 22]); ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(0, 0, Rpx * 2.05, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();

    if (G.mode === "play") {
      G.phase += (2.1 + 0.075 * n) * dt;
      if (G.drop) { G.drop.a += dt / 0.2; if (G.drop.a >= 1) gameLand(); }
    }
    let sway = 0, fall = 0;
    if (G.mode === "fall") { G.fallT += dt; fall = G.fallT; }
    else if (G.mode === "play") sway = Math.sin(t * 3.1) * 0.03 * G.lean * G.dir;
    const hoverY = baseY - n * pitch - Rpx * 1.15;

    G.chips.forEach((c, k) => {
      let x = cx + c.x * Rpx, y = baseY - k * pitch, rz = 0, z = k * 0.6;
      if (fall && !G.miss) {
        const th = G.dir * Math.min(1.55, fall * fall * 5.5), L = k * pitch, late = Math.max(0, fall - 0.42);
        x = cx + c.x * Rpx * Math.cos(th) + Math.sin(th) * L + late * late * (300 + (k * 53) % 240) * G.dir * (k / Math.max(1, n));
        y = baseY - Math.cos(th) * L + late * late * 900 * (k ? 1 : 0) - (k ? late * 180 : 0);
        rz = -th * (k ? 1 : 0.2) - late * (k % 5 - 2) * 2;
      } else if (sway) { x += Math.sin(sway) * k * pitch; rz = -sway; }
      v.chip({ x, y, z, h: Hs, rx: RX, ry: k * 0.7, rz, dust: f.dustRgb, seed: c.seed });
    });
    if (G.mode === "play") {
      const d = G.drop;
      const sx = cx + (d ? d.x : sliderX()) * Rpx, sy = d ? lerp(hoverY, baseY - n * pitch, d.a * d.a) : hoverY + Math.sin(t * 5) * 3;
      if (!d) { ctx.strokeStyle = "rgba(255,243,219,0.28)"; ctx.setLineDash([3, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy + Rpx * 0.3); ctx.lineTo(sx, baseY - n * pitch); ctx.stroke(); ctx.setLineDash([]); }
      v.chip({ x: sx, y: sy, z: n * 0.6 + 2, h: Hs, rx: RX, ry: t * 1.5, rz: 0, dust: f.dustRgb, seed: 91 });
    }
    if (G.miss) {
      G.miss.t += dt;
      const m = G.miss, side = m.x < 0 ? -1 : 1;
      v.chip({ x: cx + m.x * Rpx + side * m.t * 140, y: baseY - (n - 1) * pitch + m.t * m.t * 1300, z: 40, h: Hs, rx: RX + m.t * 6, ry: 1, rz: side * m.t * 5, dust: f.dustRgb, seed: m.seed });
    }
    v.flush();
  }

  /* ---------- The pack: up to three tubes, shared by the cards and the builder ---------- */
  const fly = { v: GL.view($("flyView")), list: [], dirty: false };

  function boxChanged() {
    const n = S.box.length, left = C.packSize - n;
    document.querySelectorAll("#basket .dots i").forEach((d, k) => d.classList.toggle("is-on", k < n));
    $("basketText").textContent = `Your pack: ${n} of ${C.packSize} tubes` + (S.packs ? `, ${S.packs} pack in the basket` : "");
    const packs = $("packs");
    packs.hidden = S.packs === 0; packs.textContent = String(S.packs);
    const picks = $("picks");
    picks.classList.toggle("is-full", left === 0);
    picks.querySelectorAll("button").forEach((b, i) => {
      const count = S.box.filter((it) => it.i === i).length;
      b.classList.toggle("has", count > 0);
      b.querySelector(".ct").textContent = String(count);
      b.setAttribute("aria-label", `Add ${F[i].name}` + (count ? `, ${count} in the pack` : ""));
    });
    $("tray").classList.toggle("has-tubes", n > 0 || S.leaving.length > 0);
    const btn = $("checkout");
    const label = n === 0 ? `Pick ${C.packSize} tubes` : left > 0 ? `Pick ${left} more` : C.build.button;
    btn.innerHTML = `<span>${esc(label)}</span> <s>${esc(money(C.price * C.packSize))}</s> <b>${esc(money(C.packPrice))}</b>`;
    btn.classList.toggle("is-ready", left === 0);
    build.glowTo = n ? F[S.box[n - 1].i].rgb : [255, 190, 11];
  }

  function addToBox(i, from) {
    if (S.box.length >= C.packSize) {
      toast("Pack full. Go to Build a pack to check out.");
      bump();
      return false;
    }
    S.box.push({ i, id: S.uid++, a: 0 });
    A.Sound.pop(340 + S.box.length * 90);
    const left = C.packSize - S.box.length;
    toast(left ? `${F[i].name} is in your pack · ${left} to go` : `${F[i].name} is in. Pack full, check out below.`);
    if (from) fly.list.push({ i, x: from.x, y: from.y, h: from.h, t: 0 });
    else bump();
    boxChanged();
    return true;
  }

  function drawFly() {
    const v = fly.v;
    if (!fly.list.length) {
      if (fly.dirty) { v.begin(); fly.dirty = false; }
      return;
    }
    if (!v.begin()) return;
    fly.dirty = true;
    const b = $("basket").getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    fly.list = fly.list.filter((f) => {
      f.t += S.dt / 0.75;
      const e = smooth(f.t), u = 1 - e;
      const mx = lerp(f.x, bx, 0.5), my = Math.min(f.y, by) - 140;
      v.tube({
        x: u * u * f.x + 2 * u * e * mx + e * e * bx, y: u * u * f.y + 2 * u * e * my + e * e * by, z: 0,
        h: lerp(f.h, 40, e), ry: e * TAU * 2, rz: -e * 1.2, rx: 0.1, label: f.i, tint: PAPER,
        alpha: f.t > 0.85 ? clamp((1 - f.t) / 0.15, 0, 1) : 1,
      });
      if (f.t >= 1) { bump(); return false; }
      return true;
    });
    v.flush();
  }

  /* ---------- 4. The shop: nine cards ---------- */
  const shop = { v: GL.view($("shopView")), cards: [] };

  function buildShop() {
    const wrapEl = $("cards");
    F.forEach((f, i) => {
      const slot = document.createElement("article");
      slot.className = "card-slot";
      slot.innerHTML =
        `<div class="card" style="--c:${f.color};--ci:${A.css(f.inkRgb)}"><div class="card-text"><p class="card-no">${two(i + 1)}</p><h3>${f.lines.map(esc).join("<br>")}</h3>` +
        `<p class="card-tag">${esc(f.tag)}</p><p class="card-heat">${[0, 1, 2].map((k) => `<i class="${k < f.heat ? "on" : ""}"></i>`).join("")}</p>` +
        `<div class="card-buy"><b>${esc(money(C.price))}</b><button class="add" type="button" aria-label="Add ${esc(f.name)} to your pack"><span>${esc(C.shop.add)}</span><i></i></button></div></div>` +
        `<div class="tube-spot"></div></div>`;
      wrapEl.append(slot);
      const card = slot.firstChild, add = card.querySelector(".add");
      const c = { card, spot: card.querySelector(".tube-spot"), add, k: 0, hot: false, px: 0.5, py: 0.5, ry: 0, rx: 0.08, extra: 0, at: null };
      shop.cards.push(c);
      const heat = (on) => { c.hot = on; card.classList.toggle("is-hot", on); if (!on) { card.style.removeProperty("--rx"); card.style.removeProperty("--ry"); } };
      c.heat = heat;
      if (hoverable) {
        card.addEventListener("pointerenter", () => heat(true));
        card.addEventListener("pointerleave", () => heat(false));
        card.addEventListener("pointermove", (e) => {
          const r = card.getBoundingClientRect();
          if (!c.hot) heat(true);
          c.px = clamp((e.clientX - r.left) / r.width, 0, 1); c.py = clamp((e.clientY - r.top) / r.height, 0, 1);
          if (!reduced) {
            card.style.setProperty("--ry", `${((c.px - 0.5) * 9).toFixed(2)}deg`);
            card.style.setProperty("--rx", `${((0.5 - c.py) * 8).toFixed(2)}deg`);
          }
        });
      }
      add.addEventListener("focus", () => heat(true));
      add.addEventListener("blur", () => { if (!card.matches(":hover")) heat(false); });
      card.addEventListener("click", (e) => {
        if (e.target.closest(".add")) {
          if (addToBox(i, c.at)) {
            add.classList.add("is-done");
            window.setTimeout(() => add.classList.remove("is-done"), 1100);
          }
        } else {
          c.extra += TAU;            // poke the tube: it spins once
          if (!hoverable) { heat(true); window.setTimeout(() => heat(false), 1400); }
          A.Sound.pop(300 + i * 30);
        }
      });
    });
  }

  function drawShop() {
    const v = shop.v;
    if (!v.begin()) return;
    const vr = v.el.getBoundingClientRect(), t = S.t, dt = S.dt, front = [];
    shop.cards.forEach((c, i) => {
      const r = c.spot.getBoundingClientRect();
      if (r.bottom < -160 || r.top > window.innerHeight + 160) return;
      const cx = r.left - vr.left + r.width / 2, cy = r.top - vr.top + r.height / 2;
      const Hc = Math.min(r.height * 0.9, r.width / 0.42);
      c.k += ((c.hot ? 1 : 0) - c.k) * Math.min(1, dt * 8);
      c.ry += ((c.hot ? (c.px - 0.5) * 1.3 : Math.sin(t * 0.6 + i * 1.3) * 0.3) - c.ry) * Math.min(1, dt * 7);
      c.rx += ((c.hot ? (0.5 - c.py) * 0.4 + 0.16 : 0.08) - c.rx) * Math.min(1, dt * 7);
      c.extra *= Math.exp(-dt * 3.2);
      if (c.extra < 0.002) c.extra = 0;
      const size = Hc * (1 + 0.04 * c.k), y = cy + c.k * Hc * 0.05 + Math.sin(t * 1.2 + i) * 2, f = F[i];
      c.at = { x: r.left + r.width / 2, y: r.top + r.height / 2, h: size };
      shadow(v.ctx, cx, cy + Hc * 0.55, Hc * 0.26 * (1 + 0.2 * c.k), 0.3 - 0.08 * c.k);
      if (c.k > 0.02) {
        const spr = A.sprites[i], grow = back(c.k);
        for (let j = 0; j < 3; j++) {
          const ang = -2.6 + j * 1.5 + Math.sin(t * 0.8 + j) * 0.12, d = Hc * (0.3 + 0.05 * (j % 2)) * grow;
          const bit = { s: spr[j % spr.length], x: cx + Math.cos(ang) * d, y: y - Hc * 0.2 + Math.sin(ang) * d * 0.7, size: Hc * 0.2 * c.k, rot: ang + t * 0.6 };
          if (j % 2) front.push(bit); else A.drawSprite(v.ctx, bit.s, bit.x, bit.y, bit.size, bit.rot, 1);
        }
      }
      const up = back(c.k);
      const tube = { x: cx, y, z: 30 * c.k, h: size, ry: c.ry + c.extra, rx: c.rx, rz: -0.04 * c.k + Math.sin(t * 0.9 + i) * 0.02, label: i, tint: PAPER,
        lidUp: 0.17 * up, lidTilt: 0.42 * c.k, lidSide: 0.05 * c.k };
      v.tube(tube);
      if (c.k > 0.04) {
        const m = GL.rot(tube.rx, tube.ry, tube.rz);
        for (let j = 0; j < 5; j++) { const q = GL.at(tube, 0, 0.38 + 0.1 * up + j * GL.CHIP_GAP, 0); v.chip({ x: q.x, y: q.y, z: q.z, h: size, m, dust: f.dustRgb, seed: i * 5 + j }); }
      }
    });
    v.flush();
    front.forEach((b) => A.drawSprite(v.ctx, b.s, b.x, b.y, b.size, b.rot, 1));
  }

  /* ---------- The builder: three tubes slide into a carry sleeve ---------- */
  const build = { v: GL.view($("buildView")), tray: $("tray"), glow: [255, 190, 11], glowTo: [255, 190, 11], removes: [], H: 200, spots: [] };

  function removeAt(k) {
    const it = S.box[k];
    if (!it) return;
    S.box.splice(k, 1);
    S.leaving.push({ i: it.i, x: it.x, y: it.y, t: 0 });
    A.Sound.pop(240);
    toast(`${F[it.i].name} is out of the pack`);
    boxChanged();
  }

  function buildBuilder() {
    $("buildLabel").textContent = C.build.label;
    $("buildTitle").innerHTML = C.build.title.map((l) => `<span>${esc(l)}</span>`).join("");
    $("buildHint").textContent = C.build.hint;
    $("buildFine").textContent = C.build.fine;
    $("dropText").textContent = C.build.drop;
    const picks = $("picks");
    F.forEach((f, i) => {
      const li = document.createElement("li");
      li.innerHTML = `<button type="button"><span class="sw" style="--c:${f.color}"></span><span class="ct" aria-hidden="true">0</span><span class="nm">${esc(f.name)}</span></button>`;
      li.firstChild.addEventListener("click", () => addToBox(i, null));
      picks.append(li);
    });
    for (let k = 0; k < C.packSize; k++) {
      const b = document.createElement("button");
      b.type = "button"; b.hidden = true; b.textContent = "×";
      b.addEventListener("click", () => removeAt(k));
      $("removes").append(b);
      build.removes.push({ el: b, key: "" });
    }
    $("checkout").addEventListener("click", () => {
      const left = C.packSize - S.box.length;
      if (left > 0) { toast(S.box.length ? `Pick ${left} more to fill the pack` : `Pick ${C.packSize} tubes first`); return; }
      const r = build.tray.getBoundingClientRect();
      S.box.forEach((it) => fly.list.push({ i: it.i, x: r.left + it.x, y: r.top + it.y, h: build.H, t: 0 }));
      S.box = [];
      S.packs += 1;
      A.Sound.crunch(0.3);
      toast(`Pack added · ${S.packs * C.packSize} tubes in your basket. ${C.build.fine}`);
      boxChanged();
    });
  }

  function sleevePath(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function drawBuild() {
    const v = build.v;
    if (!v.begin()) return;
    const w = v.w, h = v.h, dt = S.dt, ctx = v.ctx, cx = w / 2;
    const Hc = Math.min(h * 0.62, w * 0.66), cy = h * 0.44, gap = Hc * 0.37;
    build.H = Hc;
    build.glow = A.mix(build.glow, build.glowTo, Math.min(1, dt * 5));
    const tint = [build.glow[0] / 300, build.glow[1] / 300, build.glow[2] / 300];
    const sw = gap * 3.25, sh = Hc * 0.56, sx = cx - sw / 2, sy = cy + Hc * 0.5 - sh + Hc * 0.05;

    // the back of the sleeve, with its handle
    ctx.fillStyle = "#d9b98a"; sleevePath(ctx, sx + 6, sy - Hc * 0.2, sw - 12, sh + Hc * 0.2, 18); ctx.fill();
    ctx.fillStyle = "#1f120a"; sleevePath(ctx, cx - gap * 0.5, sy - Hc * 0.15, gap, Hc * 0.07, Hc * 0.035); ctx.fill();
    shadow(ctx, cx, sy + sh + 6, sw * 0.62, 0.45, 0.1);

    for (let k = 0; k < build.removes.length; k++) {
      const it = S.box[k], rm = build.removes[k];
      if (!it) { if (!rm.el.hidden) rm.el.hidden = true; continue; }
      const tx = cx + (k - 1) * gap;
      if (it.x == null) it.x = tx;
      it.x += (tx - it.x) * Math.min(1, dt * 8);
      it.a = Math.min(1, it.a + dt / 0.65);
      it.y = cy - (1 - back(it.a)) * h * 0.7;
      v.tube({ x: it.x, y: it.y, z: 0, h: Hc, ry: Math.sin(S.t * 0.7 + it.id * 2) * 0.22 + (1 - smooth(it.a)) * TAU, rx: 0.06, rz: 0, label: it.i, alpha: Math.min(1, it.a * 3), tint });
      const top = v.project(it.x, it.y - Hc * 0.5, 0);
      const key = `${Math.round(top.x)},${Math.round(top.y - 6)}`;
      if (key !== rm.key) { rm.key = key; rm.el.style.transform = `translate(${Math.round(top.x)}px, ${Math.round(top.y - 6)}px)`; }
      const hide = it.a < 0.8;
      if (rm.el.hidden !== hide) rm.el.hidden = hide;
      const lab = `Take ${F[it.i].name} out of the pack`;
      if (rm.el.getAttribute("aria-label") !== lab) rm.el.setAttribute("aria-label", lab);
    }
    if (S.leaving.length) {
      S.leaving = S.leaving.filter((it) => {
        it.t += dt / 0.5;
        const e = it.t * it.t;
        v.tube({ x: it.x, y: it.y - e * h * 0.9, z: 0, h: Hc, ry: e * 5, rx: 0.06, rz: 0, label: it.i, alpha: clamp(1 - it.t, 0, 1), tint });
        return it.t < 1;
      });
      if (!S.leaving.length) $("tray").classList.toggle("has-tubes", S.box.length > 0);
    }
    v.flush();

    // the front of the sleeve
    const g = ctx.createLinearGradient(0, sy, 0, sy + sh);
    g.addColorStop(0, "#fff6e2"); g.addColorStop(1, "#f1dfbe");
    ctx.fillStyle = g; sleevePath(ctx, sx, sy, sw, sh, 20); ctx.fill();
    ctx.strokeStyle = "#1f120a"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = `rgb(${build.glow.map(Math.round).join(",")})`;
    ctx.fillRect(sx + 1.5, sy + sh * 0.7, sw - 3, sh * 0.12);
    ctx.fillStyle = "#1f120a"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `400 ${Math.round(sh * 0.34)}px "Bagel Fat One", sans-serif`;
    ctx.fillText(C.brand.toLowerCase(), cx, sy + sh * 0.36);
    ctx.font = `700 ${Math.max(9, Math.round(sh * 0.062))}px "Space Mono", monospace`;
    ctx.fillText(C.build.sleeve.toUpperCase(), cx, sy + sh * 0.9);
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(cx + (k - 1) * gap, sy + sh * 0.08, 4, 0, TAU); ctx.fill(); }
  }

  /* ---------- 5. The shelf: nine tubes lie on it and roll ---------- */
  const shelf = { v: GL.view($("shelfView")), el: $("shelf"), pos: 1, vel: 0, lastV: 0, prevPos: 1, drag: null, gap: 200, gapKey: 0, on: -1, started: false, boxes: [],
    tubes: F.map(() => ({ up: 0, want: 0, spin: 0, cur: 0 })) };

  function standUp(i) {
    shelf.tubes.forEach((c, k) => { c.want = k === i && !c.want ? 1 : 0; });
    shelf.tubes[i].spin += TAU;
    A.Sound.pop(560);
  }

  function buildShelf() {
    const track = $("rulerTrack");
    F.forEach((f) => {
      const s = document.createElement("span");
      s.textContent = f.name;
      track.append(s);
    });
    const el = shelf.el;
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      shelf.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pos: shelf.pos, moved: false };
    });
    el.addEventListener("pointermove", (e) => {
      const d = shelf.drag;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - d.y)) {
        d.moved = true; el.classList.add("is-drag");
        try { el.setPointerCapture(d.id); } catch (_) { /* fine without it */ }
      }
      if (d.moved) {
        let p = d.pos - dx / shelf.gap;
        if (p < 0) p *= 0.35;
        if (p > N - 1) p = N - 1 + (p - (N - 1)) * 0.35;
        shelf.pos = p; shelf.vel = 0;
      }
    });
    const up = (e) => {
      const d = shelf.drag;
      if (!d || e.pointerId !== d.id) return;
      shelf.drag = null; el.classList.remove("is-drag");
      if (d.moved) { shelf.vel = clamp(shelf.lastV, -12, 12); return; }
      if (e.type !== "pointerup") return;
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const hit = shelf.boxes.find((b) => Math.abs(x - b.x) < b.w / 2 && Math.abs(y - b.y) < b.h / 2);
      if (hit) standUp(hit.i);
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      shelf.pos = clamp(shelf.pos + e.deltaX / shelf.gap, -0.3, N - 0.7);
    }, { passive: false });
    el.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { shelf.vel += 2.8; e.preventDefault(); }
      if (e.key === "ArrowLeft") { shelf.vel -= 2.8; e.preventDefault(); }
    });
  }

  function drawShelf() {
    const v = shelf.v;
    if (!v.begin()) return;
    const w = v.w, h = v.h, dt = S.dt, t = S.t, ctx = v.ctx;
    const H = clamp(h * 0.6, 190, 360), gap = H * 0.5, floorY = h * 0.78, LIE = 0.8;
    shelf.gap = gap;
    if (!shelf.started) { shelf.started = true; if (!reduced) shelf.vel = 1.6; }
    if (!shelf.drag || !shelf.drag.moved) {
      shelf.pos += shelf.vel * dt;
      shelf.vel *= Math.exp(-dt * 2.2);
      const over = shelf.pos < 0 ? -shelf.pos : shelf.pos > N - 1 ? N - 1 - shelf.pos : 0;
      if (over) { shelf.vel += over * 60 * dt; shelf.vel *= Math.exp(-dt * 8); }
    }
    shelf.lastV = (shelf.pos - shelf.prevPos) / dt; shelf.prevPos = shelf.pos;

    // the shelf: a sloping board with a lip at the front
    const top = floorY - H * 0.5, g = ctx.createLinearGradient(0, top, 0, floorY + H * 0.1);
    g.addColorStop(0, "rgba(0,0,0,0.22)"); g.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = g; ctx.fillRect(0, top, w, floorY + H * 0.1 - top);
    ctx.fillStyle = "#1f120a"; ctx.fillRect(0, floorY + H * 0.1, w, H * 0.07);
    ctx.fillStyle = "rgba(255,243,219,0.9)"; ctx.fillRect(0, floorY + H * 0.1, w, 3);

    shelf.boxes.length = 0;
    for (let i = 0; i < N; i++) {
      const c = shelf.tubes[i];
      c.up += (c.want - c.up) * Math.min(1, dt * 6);
      c.cur += (c.spin - c.cur) * Math.min(1, dt * 4.5);
      const px = w / 2 + (i - shelf.pos) * gap;
      if (px < -gap * 2 || px > w + gap * 2) continue;
      const up = smooth(c.up), roll = -((i - shelf.pos) * gap) / (H * 0.15);
      // lying: tipped back with its top towards you, turning as it rolls. standing: upright, facing you.
      const rx = lerp(LIE, 0.08, up), y = lerp(floorY - H * 0.2, floorY + H * 0.1 - H * 0.5, up);
      shadow(ctx, px, lerp(floorY + H * 0.05, floorY + H * 0.1, up), H * lerp(0.22, 0.3, up), 0.34, lerp(0.55, 0.17, up));
      v.tube({ x: px, y, z: up * 60 + i * 0.01, h: H, rx, ry: lerp(roll, 0, up) + c.cur * up + Math.sin(t * 0.6 + i) * 0.1 * up, rz: 0, label: i, tint: S.tint });
      shelf.boxes.push({ i, x: px, y: lerp(floorY - H * 0.2, y, up), w: H * 0.4, h: lerp(H * 0.8, H, up) });
    }
    v.flush();

    // The ruler under the shelf moves with it.
    const cam = shelf.pos * gap;
    $("rulerTrack").style.transform = `translateX(${(-cam).toFixed(1)}px)`;
    if (Math.round(gap) !== shelf.gapKey) {
      shelf.gapKey = Math.round(gap);
      Array.from($("rulerTrack").children).forEach((s, i) => { s.style.left = `${Math.round(i * gap)}px`; });
    }
    const on = clamp(Math.round(shelf.pos), 0, N - 1);
    if (on !== shelf.on) {
      shelf.on = on;
      Array.from($("rulerTrack").children).forEach((s, i) => s.classList.toggle("is-on", i === on));
    }
  }

  /* ---------- 6. Questions ---------- */
  function buildFaq() {
    $("faqTitle").textContent = C.faq.title;
    $("faqText").textContent = C.faq.text;
    const qa = $("qa");
    C.faq.items.forEach((item, k) => {
      const el = document.createElement("div");
      el.className = "q";
      el.innerHTML =
        `<h3><button type="button" aria-expanded="false" aria-controls="a${k}" id="q${k}"><b>${two(k + 1)}</b><span>${esc(item.q)}</span><i aria-hidden="true"></i></button></h3>` +
        `<div class="a" id="a${k}" role="region" aria-labelledby="q${k}"><div><p>${esc(item.a)}</p></div></div>`;
      const btn = el.querySelector("button");
      btn.addEventListener("click", () => {
        const open = !el.classList.contains("is-open");
        qa.querySelectorAll(".q").forEach((q) => { q.classList.remove("is-open"); q.querySelector("button").setAttribute("aria-expanded", "false"); });
        el.classList.toggle("is-open", open);
        btn.setAttribute("aria-expanded", String(open));
        if (open) A.Sound.pop(300);
      });
      qa.append(el);
    });
  }

  /* ---------- 7. Sign up: a tube tips over and spills as you arrive ---------- */
  const join = { v: GL.view($("joinView")), el: $("join"), bits: field(12, 21) };

  function drawJoin() {
    const v = join.v;
    if (!v.begin()) return;
    const w = v.w, h = v.h, t = S.t, phone = w < 820;
    const r = join.el.getBoundingClientRect();
    const q = clamp((window.innerHeight - r.top) / (window.innerHeight + r.height * 0.4), 0, 1), qq = reduced ? 1 : smooth(q * 1.25);
    const H = phone ? Math.min(h * 0.38, w * 0.9) : Math.min(h * 0.66, w * 0.42), f = F[S.cur];
    const x = phone ? w * 0.6 : w * 0.72;
    const y = lerp(-H * 0.7, phone ? h * 0.74 : h * 0.56, reduced ? 1 : back(q * 1.2)) + Math.sin(t) * 6;
    drawBits(v, join.bits, S.cur, false, H * 0.12, 0.9);
    const tube = { x, y, z: 0, h: H, ry: t * 0.4 + q * 4 + mouse.x * 0.3, rx: 0.2 - mouse.y * 0.12, rz: lerp(0.9, -0.5, qq), label: S.cur, tint: S.tint,
      lidUp: qq * 0.3, lidSide: -qq * 0.34, lidTilt: -qq * 1.3 + Math.sin(t * 1.2) * 0.06 };
    v.tube(tube);
    const M = GL.rot(tube.rx, tube.ry, tube.rz);
    for (let k = 0; k < 9; k++) {
      const out = qq * (0.14 + k * 0.055 + 0.02 * Math.sin(t * 1.4 + k)), spread = qq * k * 0.03;
      const p = GL.at(tube, spread * Math.sin(k * 2.1), 0.42 + out, spread * Math.cos(k * 2.1));
      v.chip({ x: p.x, y: p.y + qq * k * k * H * 0.006, z: p.z, h: H, m: GL.mul3(M, GL.rot(qq * k * 0.16, k * 0.6, qq * k * 0.1)), dust: f.dustRgb, seed: k * 2.2, alpha: clamp(qq * 4, 0, 1) });
    }
    v.flush();
    drawBits(v, join.bits, S.cur, true, H * 0.12, 0.95);
  }

  function buildJoin() {
    $("joinTitle").textContent = C.join.title;
    $("joinText").textContent = C.join.text;
    $("joinLabel").textContent = C.join.field;
    $("joinEmail").placeholder = C.join.placeholder;
    $("joinButton").textContent = C.join.button;
    $("joinForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("joinEmail"), good = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim());
      input.setAttribute("aria-invalid", String(!good));
      $("joinMsg").textContent = good ? C.join.done : C.join.error;
      if (good) { input.value = ""; A.Sound.crunch(0.3); toast(C.join.toast); }
      else if (e.isTrusted) input.focus();
    });
  }

  /* ---------- Words that are the same on every visit ---------- */
  function fillWords() {
    $("logo").setAttribute("aria-label", `${C.brand}, back to the top`);
    $("brandName").textContent = C.brand.toLowerCase(); $("brandSub").textContent = C.sub;
    $("cta").textContent = C.join.cta;
    $("introWord").innerHTML = C.brand.toLowerCase().split("").map((ch) => (ch === "o" ? '<i class="o"></i>' : `<span>${esc(ch)}</span>`)).join("");
    $("introSkip").textContent = `${C.intro.skip} →`;
    $("introNote").textContent = C.intro.note;
    $("heroEyebrow").textContent = C.hero.eyebrow;
    $("autoplayText").textContent = C.hero.autoplay;
    $("flavHint").textContent = C.hero.hint;
    $("flavOf").textContent = `/ ${two(N)}`;
    $("flavPrice").textContent = money(C.price); $("flavPriceNote").textContent = C.hero.price;
    $("flavName").setAttribute("aria-live", S.auto ? "off" : "polite");
    $("autoplay").setAttribute("aria-pressed", String(S.auto));
    const dots = $("flavDots");
    F.forEach((f, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-label", f.name); b.style.setProperty("--c", f.color);
      b.addEventListener("click", () => { selectFlavour(i); hero.timer = -3; });
      dots.append(b);
    });
    $("shopTitle").textContent = C.shop.title; $("shopHint").textContent = C.shop.hint;
    $("rangeTitle").textContent = C.range.title; $("rangeHint").textContent = C.range.hint;
    $("rangeDrag").textContent = `${C.range.drag} ↔`;
    $("shout").innerHTML = Array.from({ length: 8 }, () => `<span>${esc(C.footer.shout)}<i></i></span>`).join("");
    $("footBrand").textContent = `${C.brand} ${C.sub} · ${C.city}`;
    $("footNote").textContent = C.footer.note;
    const mail = $("footMail");
    mail.textContent = C.email; mail.href = `mailto:${C.email}`;
    $("footFollow").innerHTML = C.footer.follow.map((s) => `<span>${esc(s)}</span>`).join("");
    $("sound").addEventListener("click", () => {
      const on = !A.Sound.on;
      A.Sound.set(on);
      $("sound").setAttribute("aria-pressed", String(on));
      $("soundText").textContent = on ? "on" : "off";
      if (on) A.Sound.pop(440);
    });
  }

  /* ---------- The opening: a counter, then a tube rises, its lid pops and the page opens ---------- */
  function runIntro(progress, prepare, skip) {
    return new Promise((done) => {
      const el = $("intro");
      const finish = () => { el.remove(); done(); };
      if (skip) { prepare.then(finish, finish); return; }

      const v = GL.view($("introView")), count = $("introCount");
      let prepared = false, wantSkip = false, phase = 0, pt = 0, shown = 0, last = performance.now();
      const t0 = last;
      prepare.then(() => { prepared = true; }, () => { prepared = true; });
      $("introSkip").addEventListener("click", () => { wantSkip = true; });
      const burst = Array.from({ length: 18 }, (_, k) => ({ a: -1.2 + (k / 17) * 2.4 + Math.sin(k * 7) * 0.2, sp: 0.7 + ((k * 37) % 10) / 14, rot: k * 1.3, seed: k * 2 }));
      const f = F[start];

      const loop = (now) => {
        const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000);
        last = now; pt += dt;
        const pct = Math.min(progress() * 100, (t / 1.9) * 100, 100);
        shown += (pct - shown) * 0.2;
        count.textContent = String(Math.round(shown)).padStart(2, "0");

        if (phase === 0 && prepared && (t > 2.1 || wantSkip)) { phase = wantSkip ? 3 : 1; pt = 0; el.classList.add("is-tube"); }
        else if (phase === 1 && pt > 0.6) { phase = 2; pt = 0; A.Sound.pop(620); }
        else if (phase === 2 && pt > 0.85) { phase = 3; pt = 0; }
        if (wantSkip && phase < 3) { phase = 3; pt = 0; }

        if (v.begin()) {
          const w = v.w, h = v.h, H = Math.min(h * 0.52, w * 1.1), cx = w / 2, restY = h * 0.56;
          if (phase === 0) {
            // crumbs going round and round while we wait
            for (let k = 0; k < 14; k++) { const a = t * 1.6 + (k / 14) * TAU, R = Math.min(w, h) * 0.33; A.crumb(v.ctx, cx + Math.cos(a) * R, h / 2 + Math.sin(a) * R * 0.42, 7 + (k % 3) * 3, 0.9, a); }
          } else if (S.live) {
            const up = phase === 1 ? back(pt / 0.6) : 1, popK = phase === 1 ? 0 : phase === 2 ? smooth(pt / 0.35) : 1;
            const tube = { x: cx, y: lerp(h + H * 0.6, restY, up), z: 0, h: H, ry: -0.5 + t * 0.5, rx: 0.14, rz: 0.04, label: start, tint: [f.rgb[0] / 255, f.rgb[1] / 255, f.rgb[2] / 255],
              lidUp: popK * 0.9, lidSide: popK * 0.5, lidTilt: popK * 2.2 };
            v.tube(tube);
            if (phase >= 2) {
              const tt = phase === 2 ? pt : 0.85 + pt;
              burst.forEach((b) => {
                const dist = tt * b.sp * H * 1.6, top = GL.at(tube, 0, 0.5, 0);
                v.chip({ x: top.x + Math.sin(b.a) * dist, y: top.y - Math.cos(b.a) * dist + tt * tt * H * 0.9, z: 30, h: H, rx: 0.6 + tt * 4 + b.rot, ry: b.rot, rz: b.a + tt * 3, dust: f.dustRgb, seed: b.seed });
              });
            }
            v.flush();
          }
        }
        if (phase === 3) {
          // the dark screen closes into a circle and is gone
          const e = smooth(pt / 0.75);
          el.style.clipPath = `circle(${((1 - e) * 80).toFixed(2)}% at 50% 56%)`;
          if (pt > 0.78) { finish(); return; }
        }
        window.requestAnimationFrame(loop);
      };
      window.requestAnimationFrame(loop);
    });
  }

  /* ---------- Every frame ---------- */
  function frame(now) {
    const t = now / 1000;
    S.dt = clamp(t - S.t, 0.001, 0.05);
    S.t = t;
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, S.dt * 5);
    mouse.y += (mouse.ty - mouse.y) * Math.min(1, S.dt * 5);
    stepCarousel();
    paint();
    chrome();
    if (S.live) {
      if (vis.flavours) drawHero();
      if (vis.pop) drawPop();
      if (vis.stack) drawGame();
      if (vis.cardsWrap) drawShop();
      if (vis.build) drawBuild();
      if (vis.shelf) drawShelf();
      if (vis.join) drawJoin();
      drawFly();
    }
    window.requestAnimationFrame(frame);
  }

  async function boot() {
    fillWords();
    buildPop();
    buildGame();
    buildShop();
    buildBuilder();
    buildShelf();
    buildFaq();
    buildJoin();
    showFlavour();
    boxChanged();
    paint();

    const io = new IntersectionObserver((list) => list.forEach((e) => { vis[e.target.id] = e.isIntersecting; }), { rootMargin: "140px 0px" });
    ["flavours", "pop", "stack", "cardsWrap", "build", "shelf", "join"].forEach((id) => io.observe($(id)));

    let loaded = 0;
    const wait = (ms) => new Promise((r) => window.setTimeout(r, ms));
    const prepare = (async () => {
      const fonts = document.fonts
        ? Promise.all(['400 48px "Bagel Fat One"', '800 48px "Bricolage Grotesque"', '700 20px "Space Mono"'].map((f) => document.fonts.load(f))).catch(() => null)
        : Promise.resolve();
      await Promise.race([fonts, wait(2500)]);
      loaded++;
      await A.loadBits();
      loaded++;
      const small = window.innerWidth < 760 || (navigator.deviceMemory && navigator.deviceMemory <= 4);
      for (let i = 0; i < N; i++) {
        GL.setLabel(i, A.label(i, small ? 1024 : 2048));
        loaded++;
        await wait(0);
      }
      S.live = true;
    })();

    window.requestAnimationFrame(frame);
    await runIntro(() => loaded / (N + 2), prepare, reduced || params.has("nointro"));
    S.ready = true;
    document.body.classList.remove("is-loading");
  }

  window.__golgol = { S, F, C, step, select, selectFlavour, pokeFront, addToBox, removeAt, boxChanged, hero, pop, game: G, gameStart, gameDrop, gameReset, sliderX, shop, build, shelf, standUp, fly };
  boot();
})();
