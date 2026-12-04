/* Demo mode: turn it on, then just scroll. Each part of the page shows itself.
 *
 * A small switch sits in the bottom right corner. When it is on, the part of the page you are
 * looking at plays a short script: a pretend cursor presses buttons, moves sliders and drags
 * things, and a line of text says what that part does. Touch a part yourself and its script
 * stops until you scroll away and come back.
 *
 * Turn it on with the switch, or by adding ?demo to the address. It stays on until switched off.
 *
 * A page describes its parts like this (see demo-steps.js):
 *
 *   Demo.add("engine", "Engine: press Ignite, then move the throttle", async (d) => {
 *     await d.click(document.getElementById("ignite"));
 *     await d.slide(document.getElementById("throttle"), 50, 1500);
 *   });
 *
 * Inside a script:
 *   d.say(text)                         change the line of text
 *   await d.wait(ms)
 *   await d.move(target, ms)            target: an element, { el, fx, fy } (a spot inside it, 0 to 1), or [x, y]
 *   await d.click(target)               move there and press it
 *   await d.slide(rangeInput, value, ms)
 *   await d.type(input, text)
 *   await d.drag(el, [fx, fy], [fx, fy], ms)     press, move and let go, on that element
 *   await d.hover(el, [fx, fy], [fx, fy], ms)    move without pressing
 *   d.fire(el, type, x, y)              one raw pointer event
 */
(() => {
  "use strict";
  const CANCEL = { cancel: true };
  const S = { on: false, token: 0, current: null, paused: null, pos: [innerWidth * 0.5, innerHeight * 0.6] };
  const regs = [];
  let box, pill, cap, cur;

  const CSS = `
    .demo-ui { position: fixed; right: 14px; bottom: 14px; z-index: 95; display: flex; align-items: center; gap: 8px; max-width: calc(100vw - 28px); font: 500 12px/1.3 ui-monospace, "DM Mono", "IBM Plex Mono", monospace; pointer-events: none; }
    .demo-cap { margin: 0; padding: 9px 12px; background: rgba(12, 14, 20, 0.88); color: #fff; border-radius: 10px; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); opacity: 0; transform: translateY(6px); transition: opacity 0.25s, transform 0.25s; max-width: min(520px, 62vw); }
    .demo-cap.on { opacity: 1; transform: none; }
    .demo-pill { pointer-events: auto; flex: none; display: flex; align-items: center; gap: 7px; padding: 9px 12px; border: 0; border-radius: 999px; background: rgba(12, 14, 20, 0.88); color: #fff; font: inherit; letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); box-shadow: 0 4px 18px rgba(0, 0, 0, 0.25); }
    .demo-pill i { width: 8px; height: 8px; border-radius: 50%; background: #777; }
    .demo-pill.on i { background: #4dff9a; box-shadow: 0 0 0 0 #4dff9a; animation: demo-ping 1.4s infinite; }
    .demo-pill span { opacity: 0.6; }
    @keyframes demo-ping { 70% { box-shadow: 0 0 0 7px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }
    .demo-cur { position: fixed; left: 0; top: 0; z-index: 96; width: 0; height: 0; pointer-events: none; opacity: 0; transition: opacity 0.25s; will-change: transform; }
    .demo-cur.on { opacity: 1; }
    .demo-cur::before { content: ""; position: absolute; left: -13px; top: -13px; width: 26px; height: 26px; border-radius: 50%; border: 2px solid #fff; background: rgba(255, 255, 255, 0.18); box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.55), 0 4px 14px rgba(0, 0, 0, 0.35); transition: transform 0.12s; }
    .demo-cur.down::before { transform: scale(0.72); background: rgba(255, 255, 255, 0.5); }
    .demo-cur b { position: absolute; left: -13px; top: -13px; width: 26px; height: 26px; border-radius: 50%; border: 2px solid #fff; opacity: 0; }
    .demo-cur b.go { animation: demo-ring 0.5s ease-out; }
    @keyframes demo-ring { from { opacity: 0.9; transform: scale(1); } to { opacity: 0; transform: scale(2.6); } }
    @media (max-width: 600px) { .demo-ui { right: 8px; bottom: 8px; } .demo-cap { max-width: 64vw; font-size: 11px; padding: 7px 10px; } .demo-pill { padding: 8px 10px; } }
  `;

  function ui() {
    const st = document.createElement("style"); st.textContent = CSS; document.head.append(st);
    box = document.createElement("div"); box.className = "demo-ui";
    cap = document.createElement("p"); cap.className = "demo-cap"; cap.setAttribute("aria-live", "polite");
    pill = document.createElement("button"); pill.type = "button"; pill.className = "demo-pill";
    pill.innerHTML = "<i></i><b>Demo</b><span>off</span>";
    pill.addEventListener("click", () => set(!S.on));
    box.append(cap, pill); document.body.append(box);
    cur = document.createElement("div"); cur.className = "demo-cur"; cur.innerHTML = "<b></b>"; document.body.append(cur);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function pointOf(t) {
    if (Array.isArray(t)) return t;
    const el = t.el || t, r = el.getBoundingClientRect();
    return [r.left + r.width * (t.fx == null ? 0.5 : t.fx), r.top + r.height * (t.fy == null ? 0.5 : t.fy)];
  }
  function place(x, y) { S.pos = [x, y]; cur.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
  function ripple() { const b = cur.firstElementChild; b.classList.remove("go"); void b.offsetWidth; b.classList.add("go"); }
  function say(text) { cap.textContent = text || ""; cap.classList.toggle("on", !!text); }
  function fire(el, type, x, y, extra) {
    el.dispatchEvent(new PointerEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", isPrimary: true, buttons: type === "pointerup" ? 0 : 1 }, extra || {})));
  }
  const smooth = (k) => k * k * (3 - 2 * k);

  function ctx(token, g) {
    const ok = () => { if (token !== S.token) throw CANCEL; };
    // Run something every frame for a while; fn gets 0..1.
    const over = (ms, fn) => new Promise((res, rej) => {
      const t0 = performance.now();
      const step = (now) => {
        if (token !== S.token) return rej(CANCEL);
        const k = ms <= 0 ? 1 : Math.min(1, (now - t0) / ms);
        try { fn(k); } catch (e) { return rej(e); }
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    const d = {
      say(text) { ok(); say(text); },
      async wait(ms) { const end = performance.now() + ms; while (performance.now() < end) { await sleep(Math.min(100, Math.max(0, end - performance.now()))); ok(); } },
      async move(t, ms) {
        ok(); cur.classList.add("on");
        const from = S.pos.slice();
        await over(ms == null ? 520 : ms, (k) => { const p = pointOf(t), e = smooth(k); place(from[0] + (p[0] - from[0]) * e, from[1] + (p[1] - from[1]) * e); });
      },
      async click(t, after) {
        await d.move(t);
        cur.classList.add("down"); ripple();
        const el = Array.isArray(t) ? null : t.el || t;
        if (el && el.click) el.click();
        await d.wait(140); cur.classList.remove("down");
        await d.wait(after == null ? 420 : after);
      },
      async slide(input, to, ms) {
        const min = +input.min || 0, max = +input.max || 100, from = +input.value, step = +input.step || 1;
        const spot = (v) => ({ el: input, fx: (v - min) / (max - min || 1), fy: 0.5 });
        await d.move(spot(from)); cur.classList.add("down");
        await over(ms == null ? 1200 : ms, (k) => {
          const v = Math.round((from + (to - from) * smooth(k)) / step) * step;
          if (+input.value !== v) { input.value = v; input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true })); }
          const p = pointOf(spot(+input.value)); place(p[0], p[1]);
        });
        cur.classList.remove("down");
      },
      async type(input, text, gap) {
        await d.click(input, 120);
        input.value = "";
        for (const ch of String(text)) { input.value += ch; input.dispatchEvent(new Event("input", { bubbles: true })); await d.wait(gap == null ? 45 : gap); }
        input.dispatchEvent(new Event("change", { bubbles: true }));
      },
      async drag(el, a, b, ms) {
        await d.move({ el, fx: a[0], fy: a[1] });
        let p = pointOf({ el, fx: a[0], fy: a[1] });
        cur.classList.add("down"); ripple();
        fire(el, "pointerdown", p[0], p[1]);
        try {
          await over(ms == null ? 900 : ms, (k) => {
            const e = smooth(k), q = pointOf({ el, fx: a[0] + (b[0] - a[0]) * e, fy: a[1] + (b[1] - a[1]) * e });
            fire(el, "pointermove", q[0], q[1], { movementX: q[0] - p[0], movementY: q[1] - p[1] });
            p = q; place(q[0], q[1]);
          });
        } finally { fire(el, "pointerup", p[0], p[1]); cur.classList.remove("down"); }
      },
      async hover(el, a, b, ms) {
        await d.move({ el, fx: a[0], fy: a[1] });
        let p = pointOf({ el, fx: a[0], fy: a[1] });
        await over(ms == null ? 900 : ms, (k) => {
          const e = smooth(k), q = pointOf({ el, fx: a[0] + (b[0] - a[0]) * e, fy: a[1] + (b[1] - a[1]) * e });
          fire(el, "pointermove", q[0], q[1], { buttons: 0, movementX: q[0] - p[0], movementY: q[1] - p[1] });
          p = q; place(q[0], q[1]);
        });
      },
      fire, over, ok, label: g.label,
      press(on) { cur.classList.toggle("down", !!on); if (on) ripple(); },
      hide() { cur.classList.remove("on"); },
    };
    return d;
  }

  function visible(el) {
    const r = el.getBoundingClientRect(), vh = innerHeight;
    if (!r.height) return 0;
    return Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top)) / Math.min(vh, r.height);
  }
  function stop() {
    S.token++;
    const g = S.current; S.current = null;
    cur.classList.remove("on", "down");
    if (g && g.stop) { try { g.stop(); } catch (_) { /* nothing */ } }
  }
  function start(g) {
    const token = ++S.token; S.current = g;
    say(g.label);
    (async () => {
      const d = ctx(token, g);
      try {
        await d.wait(450);
        for (;;) {
          if (g.run) await g.run(d);
          d.say(g.label);
          if (!g.run || g.once) { d.hide(); await d.wait(1e9); }
          await d.wait(g.pause == null ? 1800 : g.pause);
        }
      } catch (e) { if (e !== CANCEL && window.console) console.warn("demo:", e); }
    })();
  }
  function tick() {
    if (!S.on) return;
    let best = null, share = 0.5;
    for (const g of regs) { const v = visible(g.el); if (v > share + 0.001) { share = v; best = g; } }
    if (S.paused && best !== S.paused) S.paused = null;
    if (best === S.paused) return;
    if (best !== S.current) { stop(); if (best) start(best); else say(""); }
  }
  function set(on) {
    S.on = !!on;
    pill.classList.toggle("on", S.on); pill.lastElementChild.textContent = S.on ? "on" : "off";
    try { localStorage.setItem("demo-mode", S.on ? "1" : "0"); } catch (_) { /* no storage */ }
    document.documentElement.classList.toggle("demo-on", S.on);
    if (!S.on) { stop(); S.paused = null; say(""); } else tick();
  }

  // id: the id of a part of the page (or the element itself). label: what the part does, in one line.
  // run: the script (leave out for parts that only need the line of text). opts: { stop, once, pause }.
  function add(id, label, run, opts) {
    const el = typeof id === "string" ? document.getElementById(id) : id;
    if (!el) return;
    regs.push(Object.assign({ el, label, run }, opts || {}));
  }

  function boot() {
    ui();
    // Your own touch on a part stops its script until you scroll away and back.
    document.addEventListener("pointerdown", (e) => {
      if (!e.isTrusted || !S.on || !S.current || box.contains(e.target)) return;
      if (S.current.el.contains(e.target)) { S.paused = S.current; stop(); say("You took over. Scroll on and the demo carries on."); }
    }, true);
    const q = new URLSearchParams(location.search);
    let on = false;
    try { on = localStorage.getItem("demo-mode") === "1"; } catch (_) { /* no storage */ }
    if (q.has("demo")) on = q.get("demo") !== "0";
    set(on);
    setInterval(tick, 280);
  }
  window.Demo = { add, set, get on() { return S.on; }, get current() { return S.current && S.current.label; }, state: S };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
