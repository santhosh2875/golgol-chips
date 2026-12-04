/* Golgol: everything that is drawn or played without a picture file.
 * Colours, the flavour pieces, the label that is wrapped round each tube, and the sounds. */
(() => {
  "use strict";

  const C = window.GOLGOL, F = C.flavours;
  const TAU = Math.PI * 2;

  const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a) => (a == null ? `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})` : `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`);
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0], CREAM = [255, 243, 219], COCOA = [42, 22, 8];
  const INK = { light: CREAM, dark: COCOA };

  F.forEach((f) => {
    f.rgb = hex(f.color);
    f.inkRgb = INK[f.ink] || CREAM;
    const lum = (0.3 * f.rgb[0] + 0.59 * f.rgb[1] + 0.11 * f.rgb[2]) / 255;
    // The tube is a shade away from the page, so it stands out on its own colour.
    f.tubeRgb = lum < 0.18 ? mix(f.rgb, WHITE, 0.1) : mix(f.rgb, BLACK, 0.12);
    f.dustRgb = hex(f.dust).map((v) => v / 255);
    const words = f.name.split(" ");
    f.lines = words.length > 2 ? [words.slice(0, 2).join(" "), words.slice(2).join(" ")] : words.length > 1 ? [words[0], words.slice(1).join(" ")] : [f.name];
  });

  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

  /* ---------- Flavour pieces drawn by hand, used until real pictures are in assets/bits ---------- */
  function shape(kind, a, b) {
    const c = canvas(200, 200), x = c.getContext("2d");
    const A = hex(a), B = b ? hex(b) : mix(A, WHITE, 0.5);
    x.translate(100, 100);
    if (kind === "wheel") {
      x.fillStyle = css(A); x.beginPath(); x.arc(0, 0, 94, 0, TAU); x.fill();
      x.fillStyle = css(mix(B, WHITE, 0.55)); x.beginPath(); x.arc(0, 0, 84, 0, TAU); x.fill();
      x.fillStyle = css(B);
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * TAU + 0.08, a1 = ((i + 1) / 8) * TAU - 0.08;
        x.beginPath(); x.moveTo(Math.cos((a0 + a1) / 2) * 12, Math.sin((a0 + a1) / 2) * 12);
        x.arc(0, 0, 76, a0, a1); x.closePath(); x.fill();
      }
      x.strokeStyle = "rgba(255,255,255,0.5)"; x.lineWidth = 5; x.lineCap = "round";
      x.beginPath(); x.arc(0, 0, 66, 3.5, 4.6); x.stroke();
    } else if (kind === "ball") {
      const g = x.createRadialGradient(-28, -34, 6, 0, 0, 92);
      g.addColorStop(0, css(mix(A, WHITE, 0.6))); g.addColorStop(0.45, css(A)); g.addColorStop(1, css(mix(A, BLACK, 0.35)));
      x.fillStyle = g; x.beginPath(); x.arc(0, 2, 88, 0, TAU); x.fill();
      x.fillStyle = "rgba(255,255,255,0.55)"; x.beginPath(); x.ellipse(-30, -36, 18, 10, -0.6, 0, TAU); x.fill();
    } else if (kind === "potato") {
      x.rotate(-0.3);
      const g = x.createRadialGradient(-26, -24, 8, 0, 0, 100);
      g.addColorStop(0, css(mix(A, WHITE, 0.4))); g.addColorStop(0.6, css(A)); g.addColorStop(1, css(mix(A, BLACK, 0.35)));
      x.fillStyle = g; x.beginPath();
      x.moveTo(-88, 6); x.bezierCurveTo(-92, -52, -30, -72, 20, -62); x.bezierCurveTo(74, -52, 98, -14, 86, 26);
      x.bezierCurveTo(72, 66, 6, 76, -40, 62); x.bezierCurveTo(-72, 52, -86, 36, -88, 6); x.fill();
      x.fillStyle = css(mix(A, BLACK, 0.4), 0.55);
      [[-40, -10, 5], [14, 22, 6], [42, -26, 4], [-8, -40, 3.5], [56, 12, 4.5], [-52, 30, 4]].forEach((d) => { x.beginPath(); x.ellipse(d[0], d[1], d[2] * 1.4, d[2], 0.4, 0, TAU); x.fill(); });
    } else if (kind === "leaf") {
      const g = x.createLinearGradient(-80, 30, 80, -30);
      g.addColorStop(0, css(mix(A, BLACK, 0.25))); g.addColorStop(1, css(mix(A, WHITE, 0.25)));
      x.fillStyle = g; x.beginPath(); x.moveTo(-92, 34);
      x.bezierCurveTo(-46, -62, 40, -74, 92, -34); x.bezierCurveTo(52, 44, -30, 72, -92, 34); x.fill();
      x.strokeStyle = "rgba(255,255,255,0.45)"; x.lineWidth = 4; x.lineCap = "round";
      x.beginPath(); x.moveTo(-84, 30); x.quadraticCurveTo(0, -6, 84, -32); x.stroke();
    } else if (kind === "chilli") {
      const g = x.createLinearGradient(0, -60, 0, 60);
      g.addColorStop(0, css(mix(A, WHITE, 0.28))); g.addColorStop(1, css(mix(A, BLACK, 0.25)));
      x.fillStyle = g; x.beginPath(); x.moveTo(-74, -40);
      x.bezierCurveTo(-30, -62, 50, -30, 92, 46); x.bezierCurveTo(30, 20, -30, 8, -80, -6);
      x.bezierCurveTo(-92, -14, -88, -34, -74, -40); x.fill();
      x.strokeStyle = "#2f8f3a"; x.lineWidth = 11; x.lineCap = "round";
      x.beginPath(); x.moveTo(-78, -24); x.quadraticCurveTo(-92, -40, -84, -62); x.stroke();
      x.strokeStyle = "rgba(255,255,255,0.4)"; x.lineWidth = 5;
      x.beginPath(); x.moveTo(-50, -36); x.quadraticCurveTo(10, -30, 52, 8); x.stroke();
    } else {
      // cube: a block of cheese, salt or jaggery
      x.rotate(0.22);
      const g = x.createLinearGradient(-70, -70, 70, 70);
      g.addColorStop(0, css(mix(A, WHITE, 0.45))); g.addColorStop(0.55, css(A)); g.addColorStop(1, css(mix(A, BLACK, 0.2)));
      x.fillStyle = g;
      const r = 22, s = 68;
      x.beginPath(); x.moveTo(-s + r, -s); x.lineTo(s - r, -s); x.quadraticCurveTo(s, -s, s, -s + r);
      x.lineTo(s, s - r); x.quadraticCurveTo(s, s, s - r, s); x.lineTo(-s + r, s);
      x.quadraticCurveTo(-s, s, -s, s - r); x.lineTo(-s, -s + r); x.quadraticCurveTo(-s, -s, -s + r, -s); x.fill();
      x.fillStyle = css(mix(A, BLACK, 0.3), 0.45);
      [[-24, -20, 10], [26, 18, 13], [-30, 34, 7], [30, -34, 6]].forEach((d) => { x.beginPath(); x.arc(d[0], d[1], d[2], 0, TAU); x.fill(); });
      x.strokeStyle = "rgba(255,255,255,0.7)"; x.lineWidth = 6; x.lineCap = "round";
      x.beginPath(); x.moveTo(-46, -30); x.lineTo(-46, -48); x.lineTo(-24, -48); x.stroke();
    }
    return c;
  }

  // sprites[flavour index] is a list of things that can be drawn: real cut-outs or hand-drawn shapes.
  const sprites = F.map((f) => f.shapes.map((s) => shape(s[0], s[1], s[2])));

  // Real cut-outs: assets/bits/manifest.json says how many each flavour has,
  // for example { "peri": 5 } means peri-1.webp ... peri-5.webp.
  async function loadBits() {
    let list = null;
    try {
      const r = await fetch("assets/bits/manifest.json", { cache: "no-store" });
      if (r.ok) list = await r.json();
    } catch (_) { list = null; }
    if (!list) return;
    await Promise.all(F.map((f, i) => {
      const n = list[f.file] || 0;
      if (!n) return null;
      return Promise.all(Array.from({ length: n }, (_, k) => new Promise((done) => {
        const img = new Image();
        img.onload = () => done(img);
        img.onerror = () => done(null);
        img.src = `assets/bits/${f.file}-${k + 1}.webp`;
      }))).then((imgs) => {
        const good = imgs.filter(Boolean);
        if (good.length) sprites[i] = good;
      });
    }));
  }

  function drawSprite(ctx, spr, x, y, size, rot, alpha) {
    if (!spr || size < 1) return;
    const k = size / Math.max(spr.width, spr.height);
    ctx.save();
    if (alpha != null) ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(spr, (-spr.width * k) / 2, (-spr.height * k) / 2, spr.width * k, spr.height * k);
    ctx.restore();
  }

  // A crumb of chip, for the air around the tubes.
  function crumb(ctx, x, y, r, alpha, rot) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.fillStyle = "#f1bd4c";
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.62, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(255,246,214,0.75)";
    ctx.beginPath(); ctx.ellipse(-r * 0.25, -r * 0.18, r * 0.36, r * 0.2, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ---------- The label wrapped round a tube. It is as wide as it is tall: the front is the middle third. ---------- */
  function fitText(x, text, maxW) {
    const w = x.measureText(text).width;
    return w > maxW ? maxW / w : 1;
  }
  function roundRect(x, x0, y0, w, h, r) {
    x.beginPath(); x.moveTo(x0 + r, y0); x.lineTo(x0 + w - r, y0); x.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    x.lineTo(x0 + w, y0 + h - r); x.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); x.lineTo(x0 + r, y0 + h);
    x.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); x.lineTo(x0, y0 + r); x.quadraticCurveTo(x0, y0, x0 + r, y0);
  }

  function label(i, W) {
    const f = F[i], c = canvas(W, W), x = c.getContext("2d");
    const u = W / 1024, cx = 512 * u;
    const ink = css(f.inkRgb), cream = css(CREAM), cocoa = css(COCOA), spr = sprites[i];
    const DISPLAY = '"Bagel Fat One", "Arial Black", sans-serif', HEAD = '"Bricolage Grotesque", "Arial Black", sans-serif', MONO = '"Space Mono", monospace';

    x.fillStyle = css(f.tubeRgb); x.fillRect(0, 0, W, W);
    // Polka dots all the way round: golgol means round-round.
    x.fillStyle = f.ink === "dark" ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.08)";
    for (let r = 0; r < 14; r++) for (let q = 0; q < 14; q++) { x.beginPath(); x.arc((q + (r % 2) * 0.5) * 78 * u, (r * 78 + 20) * u, 17 * u, 0, TAU); x.fill(); }
    const shade = x.createLinearGradient(0, 0, 0, W);
    shade.addColorStop(0, "rgba(255,255,255,0.1)"); shade.addColorStop(0.5, "rgba(255,255,255,0)"); shade.addColorStop(1, "rgba(0,0,0,0.22)");
    x.fillStyle = shade; x.fillRect(0, 0, W, W);
    // Cream bands at the top and the bottom.
    x.fillStyle = cream; x.fillRect(0, 0, W, 54 * u); x.fillRect(0, W - 74 * u, W, 74 * u);
    x.fillStyle = cocoa; x.fillRect(0, 54 * u, W, 7 * u); x.fillRect(0, W - 81 * u, W, 7 * u);
    x.font = `700 ${21 * u}px ${MONO}`; x.textAlign = "center"; x.textBaseline = "middle";
    for (let q = 0; q < 8; q++) {
      x.fillStyle = cocoa;
      x.fillText(q % 2 ? "KEEP IT ROUND" : `${C.brand.toUpperCase()} · ${C.sub.toUpperCase()}`, (q + 0.5) * 128 * u, 28 * u);
      x.fillText(q % 2 ? `${C.weight.toUpperCase()} · ${C.chipsPerTube} CHIPS` : f.name.toUpperCase(), (q + 0.5) * 128 * u, W - 36 * u);
    }

    // ----- the front (the middle third) -----
    x.textBaseline = "alphabetic";
    x.fillStyle = ink;
    x.font = `400 ${118 * u}px ${DISPLAY}`;
    const word = C.brand.toLowerCase();
    let k = fitText(x, word, 300 * u);
    x.save(); x.translate(cx, 212 * u); x.scale(k, k);
    x.lineWidth = 10 * u; x.strokeStyle = f.ink === "dark" ? "rgba(255,243,219,0.9)" : "rgba(42,22,8,0.55)"; x.lineJoin = "round";
    x.strokeText(word, 0, 0); x.fillText(word, 0, 0); x.restore();
    x.font = `700 ${19 * u}px ${MONO}`;
    if ("letterSpacing" in x) x.letterSpacing = `${4 * u}px`;
    x.fillText(C.sub.toUpperCase(), cx, 250 * u);
    if ("letterSpacing" in x) x.letterSpacing = "0px";

    // A cream plate with the flavour on it.
    x.fillStyle = cocoa; x.beginPath(); x.arc(cx + 5 * u, 478 * u, 150 * u, 0, TAU); x.fill();
    x.fillStyle = cream; x.beginPath(); x.arc(cx, 472 * u, 150 * u, 0, TAU); x.fill();
    x.strokeStyle = css(f.rgb); x.lineWidth = 6 * u; x.setLineDash([2 * u, 13 * u]); x.lineCap = "round";
    x.beginPath(); x.arc(cx, 472 * u, 132 * u, 0, TAU); x.stroke(); x.setLineDash([]);
    // three chips on the plate
    [[-52, 40, -0.3], [48, 52, 0.25], [0, 70, 0]].forEach((p) => {
      x.save(); x.translate(cx + p[0] * u, 472 * u + p[1] * u); x.rotate(p[2]);
      const g = x.createLinearGradient(0, -24 * u, 0, 24 * u); g.addColorStop(0, "#ffd97a"); g.addColorStop(1, "#d99a2b");
      x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 70 * u, 24 * u, 0, 0, TAU); x.fill();
      x.strokeStyle = "rgba(120,70,10,0.4)"; x.lineWidth = 2.5 * u; x.stroke();
      x.restore();
    });
    x.save();
    x.shadowColor = "rgba(0,0,0,0.28)"; x.shadowBlur = 18 * u; x.shadowOffsetY = 9 * u;
    drawSprite(x, spr[1 % spr.length], cx - 78 * u, 432 * u, 112 * u, 0.5);
    drawSprite(x, spr[2 % spr.length], cx + 82 * u, 418 * u, 104 * u, -0.6);
    drawSprite(x, spr[0], cx, 452 * u, 176 * u, -0.14);
    x.restore();

    // Flavour name, on a sticker.
    const lines = f.lines.map((s) => s.toUpperCase());
    const sh = (lines.length > 1 ? 150 : 96) * u, sy = 660 * u;
    x.fillStyle = cocoa; roundRect(x, cx - 150 * u + 5 * u, sy + 6 * u, 300 * u, sh, 26 * u); x.fill();
    x.fillStyle = cream; roundRect(x, cx - 150 * u, sy, 300 * u, sh, 26 * u); x.fill();
    x.fillStyle = cocoa; x.font = `800 ${62 * u}px ${HEAD}`;
    lines.forEach((line, n) => {
      k = fitText(x, line, 262 * u);
      x.save(); x.translate(cx, sy + 70 * u + n * 60 * u); x.scale(k, 1); x.fillText(line, 0, 0); x.restore();
    });
    // heat: little chillies as dots
    const hy = sy + sh + 44 * u;
    for (let q = 0; q < 3; q++) {
      x.beginPath(); x.arc(cx + (q - 1) * 34 * u, hy, 11 * u, 0, TAU);
      if (q < f.heat) { x.fillStyle = ink; x.fill(); } else { x.strokeStyle = ink; x.lineWidth = 3 * u; x.stroke(); }
    }
    x.fillStyle = ink; x.font = `700 ${18 * u}px ${MONO}`;
    x.fillText(C.hero.heat[f.heat].toUpperCase(), cx, hy + 40 * u);

    // ----- the two sides: the name again, standing on end -----
    [256 * u, 768 * u].forEach((sx, n) => {
      x.save(); x.translate(sx, W / 2); x.rotate(n ? Math.PI / 2 : -Math.PI / 2);
      x.font = `400 ${112 * u}px ${DISPLAY}`;
      x.lineWidth = 4 * u; x.strokeStyle = css(f.inkRgb, 0.75);
      const name = f.name.toLowerCase();
      k = fitText(x, name, 760 * u);
      x.save(); x.scale(k, k); x.strokeText(name, 0, 24 * u); x.restore();
      x.font = `700 ${20 * u}px ${MONO}`; x.fillStyle = css(f.inkRgb, 0.85);
      x.fillText(`REAL POTATO  ·  ${C.chipsPerTube} CHIPS  ·  ${C.weight.toUpperCase()}`, 0, 92 * u);
      x.restore();
    });

    // ----- the back: what is in it. Drawn at both ends, because the back is where the label joins. -----
    [0, W].forEach((bx) => {
      const w = 290 * u, h = 640 * u, x0 = bx - w / 2, y0 = 150 * u;
      x.fillStyle = cocoa; roundRect(x, x0 + 5 * u, y0 + 6 * u, w, h, 24 * u); x.fill();
      x.fillStyle = "#fffaf0"; roundRect(x, x0, y0, w, h, 24 * u); x.fill();
      x.fillStyle = cocoa; x.textAlign = "left";
      x.font = `800 ${34 * u}px ${HEAD}`;
      x.fillText("WHAT'S IN IT", x0 + 22 * u, y0 + 58 * u);
      x.fillRect(x0 + 22 * u, y0 + 74 * u, w - 44 * u, 6 * u);
      x.font = `400 ${19 * u}px ${MONO}`;
      [["Per 30 g", ""], ["Energy", "158 kcal"], ["Fat", "9.4 g"], ["Salt", "0.4 g"], ["Potato", "42 %"], ["Colours", "none"]].forEach((row, n) => {
        const y = y0 + 122 * u + n * 44 * u;
        x.textAlign = "left"; x.fillText(row[0], x0 + 22 * u, y);
        x.textAlign = "right"; x.fillText(row[1], x0 + w - 22 * u, y);
        x.fillRect(x0 + 22 * u, y + 13 * u, w - 44 * u, 1.5 * u);
      });
      // A barcode that reads nothing.
      let px = x0 + 22 * u, seed = 7 + i;
      while (px < x0 + w - 30 * u) {
        seed = (seed * 16807) % 2147483647;
        const bw = (2 + (seed % 4) * 1.5) * u;
        x.fillRect(px, y0 + h - 210 * u, bw, 110 * u);
        px += bw + (3 + (seed % 3) * 1.5) * u;
      }
      x.textAlign = "left"; x.font = `400 ${15 * u}px ${MONO}`;
      x.fillText(`${C.brand} ${C.sub},`, x0 + 22 * u, y0 + h - 66 * u);
      x.fillText(`${C.city}. Demo tube.`, x0 + 22 * u, y0 + h - 42 * u);
      x.textAlign = "center";
    });
    return c;
  }

  /* ---------- Sounds, made on the spot. Off until the visitor turns them on. ---------- */
  const Sound = {
    on: false,
    ctx: null,
    set(on) {
      this.on = on;
      if (on && !this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (on && this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    },
    pop(base) {
      if (!this.on || !this.ctx) return;
      const a = this.ctx, t = a.currentTime, o = a.createOscillator(), g = a.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(base || 380, t);
      o.frequency.exponentialRampToValueAtTime((base || 380) * 2.2, t + 0.08);
      g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.18);
    },
    crunch(len) {
      if (!this.on || !this.ctx) return;
      const a = this.ctx, t = a.currentTime, n = Math.floor(a.sampleRate * (len || 0.22));
      const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) { const k = 1 - i / n; d[i] = (Math.random() * 2 - 1) * k * k * (Math.random() > 0.55 ? 1 : 0.15); }
      const s = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain();
      s.buffer = buf; bp.type = "bandpass"; bp.frequency.value = 2600; bp.Q.value = 0.7;
      g.gain.value = 0.22;
      s.connect(bp).connect(g).connect(a.destination); s.start(t);
    },
  };

  window.Art = { hex, mix, css, sprites, loadBits, drawSprite, crumb, label, Sound, WHITE, BLACK, CREAM, COCOA };
})();
