/* Golgol: a small 3D engine that draws chip tubes, their lids and the chips. Plain WebGL, no library.
 *
 * One hidden WebGL canvas does all the 3D drawing. Each part of the page has its own
 * ordinary 2D canvas (a "view"). Every frame a view queues the tubes and chips it wants, the
 * engine draws them in 3D and copies the result into the view. So the page can also draw flat
 * things (shadows, shelves, crumbs) behind and in front of them.
 *
 * Positions are in CSS pixels inside the view: x to the right, y down, z towards you.
 * A tube at z = 0 with h = 300 is 300 pixels tall on screen. Chips use the same h as their tube,
 * so a chip always fits its tube.
 */
(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const FOV = (28 * Math.PI) / 180;
  const CAM = 0.5 / Math.tan(FOV / 2);       // camera distance, as a multiple of the view height
  const Y0 = -0.47, Y1 = 0.455;              // the printed card part of the tube (the tube is 1 unit tall)
  const WIDTH = 0.31;                        // tube width as a share of its height
  const SEG = 64;
  const MAX_PIXELS = 2.4e6;
  const CHIP_R = 0.118, CHIP_GAP = 0.0105;   // chip radius, and how far apart chips sit in a stack
  const LID_Y = 0.476;                       // where the lid sits

  // Half outlines, bottom to top: [radius, height, material]. 0 card, 1 metal, 2 foil inside, 3 lid.
  const BODY = [
    [0.0, -0.5, 1], [0.14, -0.5, 1], [0.152, -0.494, 1], [0.153, -0.474, 1], [0.149, -0.47, 1],
    [0.148, Y0, 0], [0.148, Y1, 0],
    [0.149, Y1, 1], [0.154, 0.46, 1], [0.154, 0.468, 1], [0.149, 0.472, 1], [0.143, 0.468, 1],
    [0.142, 0.46, 2], [0.142, -0.46, 2], [0.0, -0.46, 2],
  ];
  const LID = [[0.0, 0.497, 3], [0.11, 0.5, 3], [0.148, 0.497, 3], [0.159, 0.488, 3], [0.159, 0.458, 3], [0.155, 0.45, 3]];

  const VERT = `
    attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUv; attribute float aKind;
    uniform mat4 uP; uniform mat4 uMV; uniform mat3 uR;
    varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vY; varying float vKind;
    void main() {
      vec4 p = uMV * vec4(aPos, 1.0);
      vV = p.xyz;
      vN = uR * aNor;
      vUv = aUv; vY = aPos.y; vKind = aKind;
      gl_Position = uP * p;
    }`;

  const FRAG = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D uLabel;
    uniform float uAlpha; uniform vec3 uTint; uniform vec3 uDust; uniform float uSeed;
    varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vY; varying float vKind;
    const float Y0 = ${Y0.toFixed(3)}; const float Y1 = ${Y1.toFixed(3)};

    // A photo studio made of maths: a wide soft light on the left, a thin strip on the
    // right, two lights behind, a pale ceiling and a floor in the flavour's colour.
    vec3 env(vec3 d) {
      float az = atan(d.x, d.z + 0.00001);
      float band = 1.0 - smoothstep(0.35, 0.95, abs(d.y));
      float key = 1.0 - smoothstep(0.0, 0.62, abs(az + 0.95));
      float rim = 1.0 - smoothstep(0.0, 0.17, abs(az - 1.3));
      float back = 1.0 - smoothstep(0.0, 0.5, abs(abs(az) - 2.75));
      float sky = smoothstep(0.15, 1.0, d.y);
      float flo = 1.0 - smoothstep(-0.9, -0.05, d.y);
      vec3 c = vec3(0.05);
      c += vec3(1.0, 0.97, 0.93) * key * key * band * 1.1;
      c += vec3(0.93, 0.97, 1.0) * rim * band * 1.5;
      c += vec3(1.0) * back * band * 0.55;
      c += vec3(1.0) * sky * 0.5;
      c += uTint * flo * 0.5;
      return c;
    }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    void main() {
      vec3 n = normalize(vN);
      vec3 v = normalize(vV);
      if (dot(n, v) > 0.0) n = -n;                       // the far side of a thin wall
      vec3 e = env(reflect(v, n));
      float ndv = clamp(dot(n, -v), 0.0, 1.0);
      float fres = pow(1.0 - ndv, 3.0);
      vec3 L = normalize(vec3(-0.45, 0.6, 0.66));
      float diff = clamp(dot(n, L), 0.0, 1.0);
      vec3 col;
      if (vKind < 0.5) {                                 // printed card: colour first, only a soft sheen
        vec2 uv = vec2(vUv.x, clamp((vY - Y0) / (Y1 - Y0), 0.0, 1.0));
        vec3 alb = texture2D(uLabel, uv).rgb;
        col = alb * (0.56 + 0.56 * diff) + alb * e * 0.2 + e * (0.012 + 0.2 * fres);
        col *= mix(0.7, 1.0, smoothstep(0.0, 0.45, ndv));
      } else if (vKind < 1.5) {                          // metal base and rim
        col = vec3(0.82, 0.83, 0.86) * (e * 1.05 + 0.08);
        col *= mix(0.7, 1.0, smoothstep(0.0, 0.45, ndv));
      } else if (vKind < 2.5) {                          // foil lining, darker the deeper you look
        col = vec3(0.8, 0.81, 0.84) * (e * 0.6 + 0.22) * (0.3 + 0.7 * smoothstep(-0.3, 0.46, vY));
      } else if (vKind < 3.5) {                          // the plastic lid
        vec3 base = mix(vec3(0.97, 0.96, 0.93), uTint, 0.1);
        col = base * (0.58 + 0.46 * diff) + e * (0.07 + 0.5 * fres);
        col *= mix(0.78, 1.0, smoothstep(0.0, 0.4, ndv));
      } else {                                           // a chip: matt gold, browner at the rim, dusted
        float n1 = noise(vUv * 7.0 + uSeed), n2 = noise(vUv * 46.0 + uSeed * 3.1);
        vec3 gold = mix(vec3(0.9, 0.66, 0.22), vec3(1.0, 0.86, 0.46), n1);
        float edge = smoothstep(0.62, 1.0, length(vUv * 2.0 - 1.0));
        gold = mix(gold, vec3(0.74, 0.44, 0.12), edge * 0.7);
        gold = mix(gold, uDust, step(0.7, n2) * 0.8);
        float blister = smoothstep(0.6, 0.82, noise(vUv * 13.0 + 7.0 + uSeed));
        col = gold * (0.56 + 0.62 * diff) + gold * blister * 0.14 + e * 0.05 * fres;
      }
      gl_FragColor = vec4(col, 1.0) * uAlpha;
    }`;

  let gl = null, glCanvas = null, loc = null, blank = null, aniso = null, ok = false, bound = null;
  const meshes = {};
  const labels = [];                          // one per flavour: { canvas, tex }

  // Turn an outline on a lathe. Each point carries its own material.
  function latheMesh(profile) {
    const data = [], idx = [], P = profile.length, segN = [];
    for (let i = 0; i < P - 1; i++) {
      const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dr, dy) || 1;
      segN.push([dy / l, -dr / l]);
    }
    for (let i = 0; i < P; i++) {
      const a = segN[Math.max(0, i - 1)], b = segN[Math.min(P - 2, i)];
      let nr = a[0] + b[0], ny = a[1] + b[1];
      const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
      const r = profile[i][0], y = profile[i][1], kind = profile[i][2];
      for (let j = 0; j <= SEG; j++) {
        const ang = (j / SEG - 0.5) * TAU, s = Math.sin(ang), c = Math.cos(ang);
        data.push(r * s, y, r * c, nr * s, ny, nr * c, j / SEG, 0, kind);
      }
    }
    for (let i = 0; i < P - 1; i++) {
      for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + 1, c = a + SEG + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    }
    return { data: new Float32Array(data), idx: new Uint16Array(idx) };
  }

  // A chip: a thin saddle, like a stacked crisp. Its hollow runs front to back, its wings rise left and right.
  function chipMesh() {
    const data = [], idx = [], RINGS = 9, S = 44, D = 0.03, T = 0.0048, OVAL = 0.9;
    const yAt = (x, z) => D * ((x * x) / (CHIP_R * CHIP_R) - (z * z) / (CHIP_R * CHIP_R * OVAL * OVAL));
    [1, -1].forEach((side) => {
      const base = data.length / 9;
      for (let i = 0; i <= RINGS; i++) {
        const rr = (i / RINGS) * CHIP_R;
        for (let j = 0; j <= S; j++) {
          const a = (j / S) * TAU, x = Math.cos(a) * rr, z = Math.sin(a) * rr * OVAL;
          let nx = (-2 * D * x) / (CHIP_R * CHIP_R), nz = (2 * D * z) / (CHIP_R * CHIP_R * OVAL * OVAL), ny = 1;
          const l = Math.hypot(nx, ny, nz);
          data.push(x, yAt(x, z) + (side * T) / 2, z, (side * nx) / l, (side * ny) / l, (side * nz) / l, 0.5 + (x / CHIP_R) * 0.5, 0.5 + (z / (CHIP_R * OVAL)) * 0.5, 4);
        }
      }
      for (let i = 0; i < RINGS; i++) for (let j = 0; j < S; j++) { const a = base + i * (S + 1) + j, b = a + 1, c = a + S + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    });
    const base = data.length / 9;                           // the thin edge
    for (let j = 0; j <= S; j++) {
      const a = (j / S) * TAU, x = Math.cos(a) * CHIP_R, z = Math.sin(a) * CHIP_R * OVAL, y = yAt(x, z);
      [T / 2, -T / 2].forEach((o) => data.push(x, y + o, z, Math.cos(a), 0, Math.sin(a), 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5, 4));
    }
    for (let j = 0; j < S; j++) { const a = base + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    return { data: new Float32Array(data), idx: new Uint16Array(idx) };
  }

  function texture(source, opts) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, opts.flip ? 1 : 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  }

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  function upload(m) {
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    return { vb, ib, count: m.idx.length };
  }

  function init() {
    try {
      glCanvas = document.createElement("canvas");
      glCanvas.width = glCanvas.height = 16;
      gl = glCanvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true });
      if (!gl) return;
      const prog = gl.createProgram();
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
      ["aPos", "aNor", "aUv", "aKind"].forEach((n, i) => gl.bindAttribLocation(prog, i, n));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      loc = {};
      ["uP", "uMV", "uR", "uLabel", "uAlpha", "uTint", "uDust", "uSeed"].forEach((n) => { loc[n] = gl.getUniformLocation(prog, n); });
      meshes.body = upload(latheMesh(BODY)); meshes.lid = upload(latheMesh(LID)); meshes.chip = upload(chipMesh());
      for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
      aniso = gl.getExtension("EXT_texture_filter_anisotropic");
      const c = document.createElement("canvas"); c.width = c.height = 4;
      const x = c.getContext("2d"); x.fillStyle = "#d9c9a8"; x.fillRect(0, 0, 4, 4);
      blank = texture(c, { flip: true });
      gl.uniform1i(loc.uLabel, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      glCanvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ok = false; });
      ok = true;
    } catch (err) {
      ok = false;
      if (window.console) console.warn("3D is off, using flat tubes:", err && err.message);
    }
  }

  function setLabel(i, canvas) {
    const old = labels[i];
    if (old && old.tex && ok) gl.deleteTexture(old.tex);
    labels[i] = { canvas, tex: ok ? texture(canvas, { flip: true }) : null };
  }

  // Rotation as nine numbers, row by row: first round the tube's own axis (ry), then tipped towards you (rx), then leaned (rz).
  function rot(rx, ry, rz) {
    const cx = Math.cos(rx || 0), sx = Math.sin(rx || 0), cy = Math.cos(ry || 0), sy = Math.sin(ry || 0), cz = Math.cos(rz || 0), sz = Math.sin(rz || 0);
    return [
      cz * cy - sz * sx * sy, -sz * cx, cz * sy + sz * sx * cy,
      sz * cy + cz * sx * sy, cz * cx, sz * sy - cz * sx * cy,
      -cx * sy, sx, cx * cy,
    ];
  }
  // a then b: turn by b first (in the object's own frame), then by a.
  function mul3(a, b) {
    const o = new Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    return o;
  }
  const matOf = (o) => o.m || rot(o.rx, o.ry, o.rz);
  // Where a spot inside a tube is in the view. The spot is in tube units: (0, 0.5, 0) is the top middle.
  function at(o, lx, ly, lz) {
    const m = matOf(o), h = o.h;
    return { x: o.x + h * (m[0] * lx + m[1] * ly + m[2] * lz), y: o.y - h * (m[3] * lx + m[4] * ly + m[5] * lz), z: (o.z || 0) + h * (m[6] * lx + m[7] * ly + m[8] * lz) };
  }

  const mv = new Float32Array(16), r3 = new Float32Array(9), proj = new Float32Array(16);
  const ONE = [1, 1, 1];

  function drawItem(v, it) {
    const m = it.m, s = it.h, d = CAM * v.h;
    mv[0] = s * m[0]; mv[1] = s * m[3]; mv[2] = s * m[6]; mv[3] = 0;
    mv[4] = s * m[1]; mv[5] = s * m[4]; mv[6] = s * m[7]; mv[7] = 0;
    mv[8] = s * m[2]; mv[9] = s * m[5]; mv[10] = s * m[8]; mv[11] = 0;
    mv[12] = it.x - v.w / 2; mv[13] = v.h / 2 - it.y; mv[14] = it.z - d; mv[15] = 1;
    r3[0] = m[0]; r3[1] = m[3]; r3[2] = m[6]; r3[3] = m[1]; r3[4] = m[4]; r3[5] = m[7]; r3[6] = m[2]; r3[7] = m[5]; r3[8] = m[8];
    gl.uniformMatrix4fv(loc.uMV, false, mv);
    gl.uniformMatrix3fv(loc.uR, false, r3);
    gl.uniform1f(loc.uAlpha, it.alpha);
    const t = it.tint || ONE, du = it.dust || ONE;
    gl.uniform3f(loc.uTint, t[0], t[1], t[2]);
    gl.uniform3f(loc.uDust, du[0], du[1], du[2]);
    gl.uniform1f(loc.uSeed, it.seed || 0);
    const mesh = meshes[it.mesh];
    if (bound !== mesh) {
      bound = mesh;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ib);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 36, 24); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32);
    }
    const label = it.mesh === "body" ? labels[it.label] : null;
    gl.bindTexture(gl.TEXTURE_2D, label && label.tex ? label.tex : blank);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  // The flat stand-in for browsers without WebGL.
  function flatItem(v, it) {
    const ctx = v.ctx, p = v.project(it.x, it.y, it.z), hh = it.h * p.k;
    ctx.save();
    ctx.globalAlpha = it.alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(-Math.atan2(it.m[3], it.m[4]));
    if (it.mesh === "chip") {
      ctx.fillStyle = "#e9b23c"; ctx.beginPath(); ctx.ellipse(0, 0, hh * CHIP_R, hh * CHIP_R * 0.42, 0, 0, TAU); ctx.fill();
    } else if (it.mesh === "lid") {
      ctx.fillStyle = "#f4f0e6"; ctx.fillRect(-hh * 0.16, -hh * 0.5, hh * 0.32, hh * 0.05);
    } else {
      const ww = hh * WIDTH, label = labels[it.label];
      ctx.fillStyle = "#cfc6b4"; ctx.fillRect(-ww / 2, -hh / 2, ww, hh);
      if (label && label.canvas) {
        const src = label.canvas, N = 24, ry = Math.atan2(-it.m[6], it.m[8]);
        for (let i = 0; i < N; i++) {
          const x0 = -1 + (2 * i) / N, x1 = -1 + (2 * (i + 1)) / N, a0 = Math.asin(x0), a1 = Math.asin(x1);
          let u = 0.5 + ((a0 + a1) / 2 - ry) / TAU; u -= Math.floor(u);
          const sw = ((a1 - a0) / TAU) * src.width, sx = Math.min(src.width - sw, Math.max(0, u * src.width - sw / 2));
          ctx.drawImage(src, sx, 0, sw, src.height, (x0 * ww) / 2, hh * -Y1, ((x1 - x0) * ww) / 2 + 0.6, hh * (Y1 - Y0));
        }
      }
      const g = ctx.createLinearGradient(-ww / 2, 0, ww / 2, 0);
      g.addColorStop(0, "rgba(0,0,0,0.38)"); g.addColorStop(0.3, "rgba(255,255,255,0.18)"); g.addColorStop(0.6, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,0.4)");
      ctx.fillStyle = g; ctx.fillRect(-ww / 2, -hh / 2, ww, hh);
    }
    ctx.restore();
  }

  function view(el) {
    const v = { el, ctx: el.getContext("2d"), w: 0, h: 0, dpr: 1, pw: 0, ph: 0, items: [] };

    // Size the canvas and wipe it. False when the view has no size (hidden).
    v.begin = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return false;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);
      dpr = Math.max(0.5, Math.min(dpr, Math.sqrt(MAX_PIXELS / (w * h))));
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; }
      v.w = w; v.h = h; v.dpr = dpr; v.pw = pw; v.ph = ph;
      v.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      v.ctx.clearRect(0, 0, w, h);
      v.items.length = 0;
      return true;
    };

    // Queue a tube: { x, y, z, h, rx, ry, rz (or m), label, alpha, tint,
    //   lidUp, lidSide (how far the lid has moved, in tube heights), lidTilt, noLid }.
    v.tube = (o) => {
      const alpha = o.alpha == null ? 1 : o.alpha;
      if (!(o.h > 1) || alpha <= 0.01) return;
      const m = matOf(o), z = o.z || 0;
      v.items.push({ mesh: "body", x: o.x, y: o.y, z, h: o.h, m, label: o.label, alpha, tint: o.tint });
      if (o.noLid) return;
      const up = o.lidUp || 0, side = o.lidSide || 0, tilt = o.lidTilt || 0;
      if (!up && !side && !tilt) { v.items.push({ mesh: "lid", x: o.x, y: o.y, z: z + 0.01, h: o.h, m, alpha, tint: o.tint }); return; }
      // The lid turns about its own middle, then moves.
      const R = rot(0, o.lidSpin || 0, tilt), c = [0, LID_Y, 0];
      const lx = c[0] - (R[0] * c[0] + R[1] * c[1] + R[2] * c[2]) + side, ly = c[1] - (R[3] * c[0] + R[4] * c[1] + R[5] * c[2]) + up, lz = c[2] - (R[6] * c[0] + R[7] * c[1] + R[8] * c[2]);
      const p = at({ x: o.x, y: o.y, z, h: o.h, m }, lx, ly, lz);
      v.items.push({ mesh: "lid", x: p.x, y: p.y, z: p.z, h: o.h, m: mul3(m, R), alpha: alpha * (o.lidAlpha == null ? 1 : o.lidAlpha), tint: o.tint });
    };

    // Queue a chip: { x, y, z, h (its tube's height), rx, ry, rz (or m), dust [r, g, b], seed, alpha }.
    v.chip = (o) => {
      const alpha = o.alpha == null ? 1 : o.alpha;
      if (!(o.h > 1) || alpha <= 0.01) return;
      v.items.push({ mesh: "chip", x: o.x, y: o.y, z: o.z || 0, h: o.h, m: matOf(o), alpha, dust: o.dust, seed: o.seed || 0 });
    };

    // Where a point in the view lands on screen, and how much it is scaled.
    v.project = (x, y, z) => {
      const d = CAM * v.h, k = d / (d - (z || 0));
      return { x: v.w / 2 + (x - v.w / 2) * k, y: v.h / 2 + (y - v.h / 2) * k, k };
    };

    // Draw everything queued in 3D and copy it into the view.
    v.flush = () => {
      if (!v.items.length) return;
      v.items.sort((a, b) => a.z - b.z);
      if (!ok) { v.items.forEach((it) => flatItem(v, it)); v.items.length = 0; return; }
      if (glCanvas.width < v.pw || glCanvas.height < v.ph) {
        glCanvas.width = Math.max(glCanvas.width, v.pw);
        glCanvas.height = Math.max(glCanvas.height, v.ph);
      }
      gl.viewport(0, 0, v.pw, v.ph);
      gl.scissor(0, 0, v.pw, v.ph);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const d = CAM * v.h, f = 1 / Math.tan(FOV / 2), near = d * 0.08, far = d * 5;
      proj.fill(0);
      proj[0] = f / (v.w / v.h); proj[5] = f;
      proj[10] = (far + near) / (near - far); proj[11] = -1;
      proj[14] = (2 * far * near) / (near - far);
      gl.uniformMatrix4fv(loc.uP, false, proj);
      for (let i = 0; i < v.items.length; i++) drawItem(v, v.items[i]);
      v.ctx.save();
      v.ctx.setTransform(1, 0, 0, 1, 0, 0);
      v.ctx.drawImage(glCanvas, 0, glCanvas.height - v.ph, v.pw, v.ph, 0, 0, v.pw, v.ph);
      v.ctx.restore();
      v.items.length = 0;                     // so a view can flush twice in one frame
    };
    return v;
  }

  init();
  window.TubeGL = { view, setLabel, rot, mul3, at, WIDTH, CHIP_R, CHIP_GAP, LID_Y, get ok() { return ok; } };
})();
