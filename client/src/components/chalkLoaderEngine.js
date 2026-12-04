// [GenAI Use] Prompt: "Develop a signature loading animation where chalk dust wipes the ChalkedIn name. Show a chalk stick writing the word, make the erase a big puff of chalk, and load everything from the chalk cloud. Keep the chalky stuff still visible and improve text visibility. Make sure it's the polished final version with chalk dust."
// [GenAI Use] LLM Response Start
/* eslint-disable */
// ChalkedIn loader, ported from the approved chalk-lab/final.html: a chalk stick writes the name,
// a felt eraser wipes it in a big chalk-dust puff, and the page forms out of the thinning cloud,
// leaving a faint ghost of the name. It only draws and masks; the app underneath loads as normal.
//
// startChalkLoader(els, onDone) starts it on the elements ChalkLoader renders and returns a cleanup
// function. els: dest (the page wrapper it reveals), stage + cv (the overlay canvas), ledge + things
// (the chalk tray and its sticks), settleCv (dust settling on the ledge), trayCv (the eraser in the
// tray), resCv (the ghost left on the board) and srEl (a screen-reader status line).
export function startChalkLoader(els, onDone) {
  /* ChalkedIn loader — the name is chalked, then the felt eraser wipes the class page into view. */
  // ?chalkAt=2.6 freezes the animation at that second (for screenshots); ?chalkRm=1 forces the reduced-motion version.
  const Q = new URLSearchParams(location.search);
  const AT = Q.has('chalkAt') ? Math.max(0, parseFloat(Q.get('chalkAt')) || 0) : null;
  const RM = Q.get('chalkRm') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Reduced motion: the written name holds briefly, then a short fade to the page.
  const WAIT = RM ? 0.8 : 2.0;
  const NS = 'http://www.w3.org/2000/svg';
  const { dest, stage, cv, ledge, things, settleCv, trayCv, resCv, srEl } = els;
  const ctx = cv.getContext('2d'), sctx = settleCv.getContext('2d'), tctx = trayCv.getContext('2d'), rctx = resCv.getContext('2d');
  const trayS = [...ledge.querySelectorAll('.tstick')];
  const setTrayStick = v => trayS.forEach(e => { e.style.opacity = v; });
  let W = 0, H = 0, DPR = 1;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const ease = p => { p = clamp(p, 0, 1); return 0.5 - 0.5 * Math.cos(Math.PI * p); };
  const sstep = (a, b, x) => { const p = clamp((x - a) / (b - a), 0, 1); return p * p * (3 - 2 * p); };
  // critically damped step response, normalised to reach 1 at p = 1 (no overshoot)
  const cd = (p, k = 6) => { p = clamp(p, 0, 1); const f = x => 1 - (1 + k * x) * Math.exp(-k * x); return f(p) / f(1); };
  let seed = 7;   // seeded random so frozen frames repeat
  const rand = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rnd = (a, b) => a + rand() * (b - a);

  /* ---------- timeline (s) ---------- */
  const W0 = 0.27, W1 = 1.57;               // the stick is picked up, then 1.3 s of writing
  const GAP_STROKE = 0.02, GAP_LETTER = 0.045;
  const S_DOWN = 0.36;                      // the stick goes back to the tray
  const E_PICK = 0.34, PASS = 0.62;         // exit: eraser off the tray, one felt pass
  const E_DOWN0 = E_PICK + PASS + 0.04, E_DOWN = 0.5;
  const PASS_END = E_PICK + PASS;
  const PAGE0 = PASS_END + 0.02, PAGE1 = PASS_END + 0.3;   // the page comes up under the cloud
  const SETTLE = 1.24;                      // all dust down by te0 + SETTLE
  const exitAt = () => Math.max(W1 + 0.04 + S_DOWN, WAIT);

  /* ---------- glyphs: upright print, units: baseline 100, x-height 55, cap 30, ascender 26 ---------- */
  const BOWL = 'M34 66 C31 59 25 55 17 55 C7 55 0 64 0 77.5 C0 91 7 100 17 100 C25 100 31 96 34 89';
  const ARCH = 'M0 70 C0 61 6 55 16 55 C27 55 34 61 34 71 V100';
  const GL = {
    C: { w: 43, p: ['M42.5 40 A25 35 0 1 0 42.5 90'] },
    h: { w: 34, p: ['M0 26 V100', ARCH] },
    a: { w: 34, p: [BOWL, 'M34 55 V100'] },
    l: { w: 0, p: ['M0 26 V100'] },
    k: { w: 31, p: ['M0 26 V100', 'M30 55 L0 81', 'M11 71.5 L31 100'] },
    e: { w: 34, p: ['M1 77.5 H34 C34 64 27 55 17 55 C7 55 0 64 0 77.5 C0 91 7 100 18 100 C25 100 30 97 33 92'] },
    d: { w: 34, p: [BOWL, 'M34 26 V100'] },
    I: { w: 16, p: ['M8 30 V100', 'M0 30 H16', 'M0 100 H16'] },
    n: { w: 34, p: ['M0 55 V100', ARCH] },
  };
  const WORD = 'ChalkedIn';
  const GAPS = [12, 12, 13, 12, 10, 10, 17, 17];
  const BOX = { x0: -6, y0: 19, x1: 0, y1: 107 };
  (() => { let x = 0; [...WORD].forEach((c, i) => { x += GL[c].w + (GAPS[i] || 0); }); BOX.x1 = x - (GAPS[WORD.length - 1] || 0) + 6; })();
  const BOXW = BOX.x1 - BOX.x0, BOXH = BOX.y1 - BOX.y0;
  const STEP = 0.7;   // polyline step, units

  const STROKES = (() => {
    const tmp = document.createElementNS(NS, 'svg'); tmp.style.position = 'absolute'; tmp.style.width = tmp.style.height = '0';
    document.body.appendChild(tmp);
    const out = []; let x = 0;
    [...WORD].forEach((c, i) => {
      GL[c].p.forEach(d => {
        const el = document.createElementNS(NS, 'path'); el.setAttribute('d', d); tmp.appendChild(el);
        const L = el.getTotalLength(), pts = [];
        const n = Math.max(2, Math.ceil(L / STEP));
        for (let k = 0; k <= n; k++) { const q = el.getPointAtLength(L * k / n); pts.push([q.x + x, q.y]); }
        out.push({ L, pts, li: i });
      });
      x += GL[c].w + (GAPS[i] || 0);
    });
    tmp.remove();
    const total = out.reduce((a, s) => a + s.L, 0);
    let gaps = 0; out.forEach((s, i) => { if (i) gaps += s.li !== out[i - 1].li ? GAP_LETTER : GAP_STROKE; });
    const span = (W1 - W0) - gaps;
    let t = W0;
    out.forEach((s, i) => { if (i) t += s.li !== out[i - 1].li ? GAP_LETTER : GAP_STROKE; s.a = t; s.b = t + span * s.L / total; t = s.b; });
    return out;
  })();
  // a stroke starts deliberately, runs, and eases off
  const strokeQ = (s, t) => { const p = seg(t, s.a, s.b); return 0.3 * ease(p) + 0.7 * p; };
  const pointAt = (s, q) => { const f = q * (s.pts.length - 1), i = Math.floor(f), j = Math.min(s.pts.length - 1, i + 1), u = f - i; return [lerp(s.pts[i][0], s.pts[j][0], u), lerp(s.pts[i][1], s.pts[j][1], u)]; };

  /* ---------- sizes: the name, the stick and the eraser scale with the viewport ---------- */
  const NB = { x: 0, y: 0, w: 0, h: 0, s: 1, cy: 0, sw: 5 };
  const toScreen = (ux, uy) => [NB.x + (ux - BOX.x0) * NB.s, NB.y + (uy - BOX.y0) * NB.s];
  const ER = { L: 122, D: 46, Tf: 15, Tb: 12 };   // eraser, CSS px at tray scale
  const STK = { L: 62, w: 7.5 };                  // chalk stick, CSS px at tray scale
  let KE = 1, KS = 1;                              // in-hand scale of eraser and stick
  function sizeScene() {
    let width = Math.min(W * 0.56, (W - 32) * 0.94, 800);
    width = Math.min(width, (H - 48) * 0.36 * BOXW / BOXH, ER.L * 0.9 * BOXW / BOXH);
    NB.s = width / BOXW; NB.w = width; NB.h = BOXH * NB.s;
    NB.cy = Math.round((H - 48) * 0.45);
    NB.x = Math.round(W / 2 - width / 2); NB.y = Math.round(NB.cy - NB.h / 2);
    KS = 1; KE = 1;
    NB.sw = Math.min(STK.w * KS * 0.92, 5.8 * NB.s);   // chalk line width, CSS px
  }

  /* ---------- name layer: chalk laid down segment by segment, textured by the board's tooth ---------- */
  const PAD = 30;
  const mk = () => { const c = document.createElement('canvas'); return [c, c.getContext('2d')]; };
  const [nameCv, nctx] = mk(), [coreA, coreG] = mk(), [fringeA, fringeG] = mk(), [haloA, haloG] = mk(), [scr, scrG] = mk();
  let toothCore = null, toothFringe = null, toothHalo = null;

  function makeTooth(w, h, kind) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    const lat = (sx, sy) => { const cw = Math.ceil(w / sx) + 2, ch = Math.ceil(h / sy) + 2, v = new Float32Array(cw * ch); for (let i = 0; i < v.length; i++) v[i] = rand(); return { sx, sy, cw, v }; };
    const at = (L, x, y) => { const fx = x / L.sx, fy = y / L.sy, ix = fx | 0, iy = fy | 0, u = fx - ix, t = fy - iy, c = L.cw, v = L.v;
      return lerp(lerp(v[iy * c + ix], v[iy * c + ix + 1], u), lerp(v[(iy + 1) * c + ix], v[(iy + 1) * c + ix + 1], u), t); };
    const A = lat(2.5 * DPR, 0.8 * DPR), B = lat(7 * DPR, 4.5 * DPR);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = 0.5 * at(A, x, y) + 0.22 * at(B, x, y) + 0.28 * rand();
      let a;
      if (kind === 'core') a = n < 0.22 ? 0.25 : n < 0.32 ? 0.25 + (n - 0.22) / 0.1 * 0.7 : 0.95 + 0.05 * rand();
      else if (kind === 'fringe') a = n > 0.6 ? 0.85 : n > 0.52 ? (n - 0.52) / 0.08 * 0.85 : 0;
      else a = n > 0.66 ? 0.8 : 0;
      const k = (y * w + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = a * 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  function sizeNameLayer() {
    const cw = Math.ceil((NB.w + PAD * 2) * DPR), ch = Math.ceil((NB.h + PAD * 2) * DPR);
    for (const c of [nameCv, coreA, fringeA, haloA, scr]) { c.width = cw; c.height = ch; }
    toothCore = makeTooth(cw, ch, 'core'); toothFringe = makeTooth(cw, ch, 'fringe'); toothHalo = makeTooth(cw, ch, 'halo');
  }
  // chalk pressure: a touch heavier where the chalk lands, steady through the stroke, a little lighter as it lifts
  function widthAt(s, u) {
    const sw = NB.sw / NB.s;
    return sw * s.ws * (1 + 0.24 * Math.exp(-u / (1.1 * sw))) * (1 - 0.1 * sstep(s.L - 3 * sw, s.L, u)) * (1 + 0.05 * Math.sin(u * 0.13 + s.ph));
  }
  function layTo(s, q) {
    const target = q * (s.pts.length - 1);
    if (target <= s.k) return;
    for (const [g, f] of [[coreG, 0.8], [fringeG, 1.28], [haloG, 2.3]]) {
      g.setTransform(DPR * NB.s, 0, 0, DPR * NB.s, DPR * (PAD - BOX.x0 * NB.s), DPR * (PAD - BOX.y0 * NB.s));
      g.lineCap = 'round'; g.strokeStyle = '#fff';
      let k = s.k;
      while (k < target - 1e-6) {
        const nk = Math.min(Math.floor(k) + 1, target);
        const [x0, y0] = pointAt(s, k / (s.pts.length - 1)), [x1, y1] = pointAt(s, nk / (s.pts.length - 1));
        g.lineWidth = widthAt(s, k * s.L / (s.pts.length - 1)) * f;
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 + 1e-3, y1); g.stroke();
        k = nk;
      }
    }
    s.k = target;
  }
  function compositeName() {
    nctx.setTransform(1, 0, 0, 1, 0, 0); nctx.globalCompositeOperation = 'source-over'; nctx.globalAlpha = 1;
    nctx.clearRect(0, 0, nameCv.width, nameCv.height);
    for (const [src, tooth, a] of [[haloA, toothHalo, 0.05], [fringeA, toothFringe, 0.38], [coreA, toothCore, 1]]) {
      scrG.globalCompositeOperation = 'source-over'; scrG.clearRect(0, 0, scr.width, scr.height); scrG.drawImage(src, 0, 0);
      scrG.globalCompositeOperation = 'destination-in'; scrG.drawImage(tooth, 0, 0);
      nctx.globalAlpha = a; nctx.drawImage(scr, 0, 0);
    }
    nctx.globalAlpha = 1;
  }
  let nameDone = false;
  function resetName() {
    for (const g of [coreG, fringeG, haloG]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, coreA.width, coreA.height); }
    STROKES.forEach(s => { s.k = 0; s.ph = rnd(0, 6.28); s.ws = rnd(0.94, 1.06); });
    nameDone = false; compositeName();
  }
  function writeName(t) {
    for (const s of STROKES) { const q = t === Infinity ? 1 : strokeQ(s, t); if (q > 0) layTo(s, q); }
    compositeName();
  }

  /* ---------- dust ---------- */
  const P = []; const MAXP = 2400;
  const COLS = ['rgb(238,235,227)', 'rgb(230,226,216)', 'rgb(244,242,236)', 'rgb(222,218,208)'];
  const GRAINS = [...Array(8)].map(() => {
    const c = document.createElement('canvas'); c.width = c.height = 12; const g = c.getContext('2d');
    for (let k = 0; k < 6; k++) {
      const x = 6 + rnd(-1.8, 1.8), y = 6 + rnd(-1.4, 1.4), r = rnd(1.1, 2.4);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(238,235,227,.6)'); gr.addColorStop(1, 'rgba(238,235,227,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 12, 12);
    }
    return c;
  });
  // soft round puff for haze: a smooth falloff with gentle lumps, fully transparent at its edge
  const PUFF = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
    const add = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(236,233,224,${a})`); gr.addColorStop(0.5, `rgba(236,233,224,${a * 0.45})`); gr.addColorStop(1, 'rgba(236,233,224,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    add(48, 48, 46, 0.42);
    for (let k = 0; k < 5; k++) add(48 + rnd(-12, 12), 48 + rnd(-10, 10), rnd(16, 26), 0.12);
    return c;
  })();
  // the cloud left behind the felt: right edge (at the felt) dense, fading over its width; soft at top and bottom; streaked along the wipe
  const CLOUD = (() => {
    const w = 200, h = 200, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    for (let i = 0; i < 520; i++) {
      const u = Math.pow(rand(), 0.55), x = w * u, y = h * (0.5 + (rand() - 0.5) * 0.86 * Math.sqrt(rand()));
      const rx = rnd(10, 26), ry = rnd(3, 8), a = 0.05 * Math.pow(u, 1.6) * (1 - Math.pow(Math.abs(y / h - 0.5) * 2, 3));
      g.save(); g.translate(x, y); g.scale(rx / ry, 1);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, ry); gr.addColorStop(0, `rgba(236,233,224,${a})`); gr.addColorStop(1, 'rgba(236,233,224,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, ry, 0, 7); g.fill(); g.restore();
    }
    // a fine chalky grain through the cloud
    for (let i = 0; i < 900; i++) { const u = Math.pow(rand(), 0.6); g.fillStyle = `rgba(240,237,229,${0.25 * u})`; g.fillRect(w * u, h * (0.08 + 0.84 * rand()), rnd(0.6, 1.6), rnd(0.6, 1.2)); }
    return c;
  })();
  // kinds: 0 speck, 1 grain, 2 haze
  function spawn(o) {
    if (P.length >= MAXP && o.k !== 2) return;
    P.push(Object.assign({ k: 0, age: 0, vx: 0, vy: 0, g: 60, drag: 2.5, s: 0.7, a: 0.5, life: 1, turb: 1, ph: rand() * 6.28, c: (rand() * COLS.length) | 0, gi: (rand() * GRAINS.length) | 0, fy: Infinity, grow: 1 }, o));
  }
  let floorTop = 1e9;
  function stepDust(dt, T) {
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.age += dt;
      if (p.age >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
      const k = Math.exp(-p.drag * dt);
      const tx = Math.sin(p.y * 0.03 + T * 1.7 + p.ph) * 14 + Math.sin(p.x * 0.013 - T * 0.9) * 7;
      const ty = Math.cos(p.x * 0.02 + T * 1.3 + p.ph) * 8;
      p.vx = p.vx * k + tx * p.turb * dt; p.vy = p.vy * k + (p.g + ty * p.turb) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y >= p.fy) { deposit(p); P[i] = P[P.length - 1]; P.pop(); }
    }
  }
  function fadeOf(p) { const f = p.age / p.life; return f < 0.1 ? f / 0.1 : (p.fy < Infinity ? 1 - Math.pow(f, 6) : Math.pow(1 - (f - 0.1) / 0.9, 1.4)); }
  function drawDust() {
    for (const p of P) if (p.k === 2) {
      const r = p.s * (1 + (p.grow - 1) * Math.sqrt(p.age / p.life));
      ctx.globalAlpha = p.a * fadeOf(p); ctx.drawImage(PUFF, p.x - r, p.y - r * 0.85, r * 2, r * 1.7);
    }
    let col = -1;
    for (const p of P) {
      if (p.k === 2) continue;
      const a = p.a * fadeOf(p); if (a < 0.004) continue;
      ctx.globalAlpha = a;
      if (p.k === 1) { const r = p.s * 2; ctx.drawImage(GRAINS[p.gi], p.x - r, p.y - r, r * 2, r * 2); }
      else if (p.k === 3) {   // a fast speck, drawn as a short streak along its flight
        if (p.c !== col) { col = p.c; ctx.strokeStyle = ctx.fillStyle = COLS[col]; } else ctx.strokeStyle = COLS[col];
        ctx.lineWidth = p.s; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.009, p.y - p.vy * 0.009); ctx.stroke();
      }
      else { if (p.c !== col) { col = p.c; ctx.fillStyle = COLS[col]; } ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
    }
    ctx.globalAlpha = 1;
  }
  function deposit(p) {
    const y = p.fy - floorTop;
    sctx.globalAlpha = 0.2; sctx.drawImage(PUFF, p.x - 9, y - 2.8, 18, 5.6);
    sctx.globalAlpha = Math.min(0.75, p.a * 1.4);
    const r = 0.8 + p.s * 0.8; sctx.drawImage(GRAINS[p.gi], p.x - r, y - r * 0.7, r * 2, r * 1.4);
    sctx.globalAlpha = 1;
  }
  const floorY = () => floorTop + rnd(9, 15);

  /* ---------- small 3D helpers (orthographic; x right, y down, z toward the viewer) ---------- */
  const qAxis = (x, y, z, deg) => { const h = deg * Math.PI / 360, s = Math.sin(h); return [Math.cos(h), x * s, y * s, z * s]; };
  const qMul = (a, b) => { const [aw, ax, ay, az] = a, [bw, bx, by, bz] = b; return [aw * bw - ax * bx - ay * by - az * bz, aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw]; };
  function qSlerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map(v => -v); d = -d; }
    if (d > 0.9995) { const r = a.map((v, i) => v + (b[i] - v) * t), n = Math.hypot(...r); return r.map(v => v / n); }
    const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return a.map((v, i) => v * wa + b[i] * wb);
  }
  const qMat = ([w, x, y, z]) => [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  const mv = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
  function hull(pts) {
    pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.slice().reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  }
  // soft cast shadow of a screen polygon, drawn through the canvas shadow so its edge is blurred
  function castShadow(g, poly, dx, dy, blur, alpha) {
    g.save(); g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.shadowColor = `rgba(0,0,0,${alpha})`; g.shadowBlur = blur * DPR; g.shadowOffsetX = (dx + 10000) * DPR; g.shadowOffsetY = dy * DPR;
    g.fillStyle = '#000'; g.beginPath(); poly.forEach(([x, y], i) => i ? g.lineTo(x - 10000, y) : g.moveTo(x - 10000, y)); g.closePath(); g.fill();
    g.restore();
  }
  const LIGHT = (() => { const v = [-0.35, -0.6, 0.72], n = Math.hypot(...v); return v.map(x => x / n); })();

  /* ---------- the felt eraser: a dark rounded block on a thick felt pad ---------- */
  const FELT = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d');
    g.fillStyle = '#B9B5AC'; g.fillRect(0, 0, 48, 48);
    for (let i = 0; i < 420; i++) { const v = rnd(-30, 22) | 0; g.fillStyle = `rgba(${178 + v},${174 + v},${165 + v},${rnd(0.25, 0.6)})`; g.fillRect(rnd(0, 48), rnd(0, 48), rnd(0.5, 2.5), rnd(0.4, 1)); }
    return c;
  })();
  let feltPat = null, feltPatT = null;
  const box = (x0, x1, y0, y1, z0, z1) => ({
    v: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
    f: [[[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[0, 4, 7, 3], [-1, 0, 0]]],
  });
  const EPARTS = (() => {
    const { L, D, Tf, Tb } = ER;
    return [
      { kind: 'felt', b: box(-L / 2 + 1.5, L / 2 - 1.5, -D / 2 + 1.5, D / 2 - 1.5, 0, Tf) },
      { kind: 'block', b: box(-L / 2, L / 2, -D / 2, D / 2, Tf, Tf + Tb) },
    ];
  })();
  // orientations: lying felt-down in the tray (seen from the front, a little from above); held felt-to-board for the pass
  const Q_TRAY = qAxis(1, 0, 0, 84);
  const Q_WIPE = qMul(qAxis(0, 0, 1, -2.5), qMul(qAxis(0, 1, 0, 50), qAxis(0, 0, 1, 90)));
  function eraserGeom(pos, q, k) {
    const m = qMat(q), parts = [];
    for (const P_ of EPARTS) {
      const vs = P_.b.v.map(v => { const r = mv(m, v); return [pos[0] + r[0] * k, pos[1] + r[1] * k, r[2] * k]; });
      parts.push({ kind: P_.kind, vs, faces: P_.b.f.map(([idx, n]) => ({ idx, n: mv(m, n) })) });
    }
    return parts;
  }
  function drawEraser(g, pose, feltDust) {
    const parts = eraserGeom([pose.x, pose.y], pose.q, pose.k);
    const all = parts.flatMap(p => p.vs.map(v => [v[0], v[1]]));
    castShadow(g, hull(all), 1.5 + 9 * pose.lift, 2.5 + 12 * pose.lift, 4 + 10 * pose.lift, 0.55 - 0.2 * pose.lift);
    const faces = [];
    for (const p of parts) for (const f of p.faces) if (f.n[2] > 0.02) {
      const pts = f.idx.map(i => p.vs[i]); faces.push({ p, f, pts, z: pts.reduce((a, v) => a + v[2], 0) / 4 });
    }
    faces.sort((a, b) => a.z - b.z);
    g.save(); g.lineJoin = 'round';
    if (!feltPat || feltPatT !== g) { feltPat = g.createPattern(FELT, 'repeat'); feltPatT = g; }
    for (const { p, f, pts } of faces) {
      const lam = Math.max(0, f.n[0] * LIGHT[0] + f.n[1] * LIGHT[1] + f.n[2] * LIGHT[2]);
      g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
      if (p.kind === 'block') {
        const v = Math.round(26 + 34 * lam), c = `rgb(${v + 3},${v + 2},${v})`;
        g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 1.2; g.fill(); g.stroke();       // softened edges
        const xs = pts.map(v => v[0]), ys = pts.map(v => v[1]);
        const sg = g.createLinearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
        sg.addColorStop(0, 'rgba(255,255,255,.07)'); sg.addColorStop(0.5, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(0,0,0,.18)');
        g.fillStyle = sg; g.fill();
      } else {
        g.fillStyle = feltPat; g.fill();
        g.fillStyle = `rgba(20,20,20,${0.22 - 0.2 * lam})`; g.fill();
        if (feltDust > 0) { g.fillStyle = `rgba(236,233,224,${feltDust})`; g.fill(); }
      }
    }
    // a shallow grip groove along the back of the block, when the back faces us
    const blk = parts[1], back = blk.faces[1];
    if (back.n[2] > 0.3) {
      const m = qMat(pose.q), k = pose.k, z = ER.Tf + ER.Tb;
      const a = mv(m, [-ER.L / 2 + 26, 0, z]), b = mv(m, [ER.L / 2 - 26, 0, z]);
      for (const [off, c] of [[-0.6, 'rgba(0,0,0,.16)'], [0.6, 'rgba(255,255,255,.035)']]) {
        g.strokeStyle = c; g.lineWidth = 1.2; g.beginPath();
        g.moveTo(pose.x + a[0] * k + off, pose.y + a[1] * k); g.lineTo(pose.x + b[0] * k + off, pose.y + b[1] * k); g.stroke();
      }
    }
    g.restore();
  }
  function eraserExtent(q, k, kind) {
    const parts = eraserGeom([0, 0], q, k).filter(p => !kind || p.kind === kind);
    const xs = parts.flatMap(p => p.vs.map(v => v[0])), ys = parts.flatMap(p => p.vs.map(v => v[1]));
    return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  }
  let EH = null;   // eraser home pose in the tray
  function eraserHome() {
    const tr = things.getBoundingClientRect();
    const ext = eraserExtent(Q_TRAY, 1);
    return { x: tr.left + 334 - ER.L / 2, y: tr.top + 27 - ext.b, q: Q_TRAY, k: 1, lift: 0 };
  }
  function drawTrayEraser(show) {
    const r = trayCv.getBoundingClientRect();
    tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.clearRect(0, 0, trayCv.width, trayCv.height);
    if (!show) return;
    // draw in the canvas's own coordinates
    const pose = Object.assign({}, EH, { x: EH.x - r.left, y: EH.y - r.top });
    tctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawEraser(tctx, pose, 0.2);
  }
  // accelerate, steady pass, decelerate: velocity ramps up smoothly, holds, ramps down
  function passPos(u, a = 0.32) {
    u = clamp(u, 0, 1); const S = x => x * x * x - x * x * x * x / 2;
    let d;
    if (u < a) d = a * S(u / a);
    else if (u > 1 - a) d = a * 0.5 + (1 - 2 * a) + a * (0.5 - S((1 - u) / a));
    else d = a * 0.5 + (u - a);
    return d / (1 - a);
  }

  /* ---------- the chalk stick ---------- */
  const STKC = document.createElement('canvas');
  const WRITE_A = -58 * Math.PI / 180;    // tip down-left, body up-right
  function makeStick() {
    const L = STK.L * KS, w = STK.w * KS, m = 2, c = STKC;
    c.width = Math.ceil((L + m * 2) * DPR); c.height = Math.ceil((w + m * 2) * DPR);
    const g = c.getContext('2d'); g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, L + m * 2, w + m * 2);
    const r = w * 0.32;
    g.beginPath(); g.moveTo(m + r, m); g.lineTo(m + L - 0.8, m); g.quadraticCurveTo(m + L, m, m + L, m + 0.8); g.lineTo(m + L, m + w - 0.8); g.quadraticCurveTo(m + L, m + w, m + L - 0.8, m + w);
    g.lineTo(m + r, m + w); g.quadraticCurveTo(m - 0.3, m + w, m, m + w / 2); g.quadraticCurveTo(m - 0.3, m, m + r, m); g.closePath();
    // a matte cylinder lit from above: soft highlight high on the body, falling into shade underneath
    const lg = g.createLinearGradient(0, m, 0, m + w);
    lg.addColorStop(0, '#CFCCC4'); lg.addColorStop(0.22, '#F3F1EB'); lg.addColorStop(0.45, '#EEECE5'); lg.addColorStop(0.8, '#D6D3CB'); lg.addColorStop(1, '#ACA9A1');
    g.fillStyle = lg; g.fill();
    // the worn tip is paler, the cut end a little darker
    const tg = g.createLinearGradient(m, 0, m + w * 1.4, 0); tg.addColorStop(0, 'rgba(250,249,245,.75)'); tg.addColorStop(1, 'rgba(250,249,245,0)');
    g.fillStyle = tg; g.fill();
    g.fillStyle = 'rgba(120,116,108,.35)'; g.fillRect(m + L - 1.6 * KS, m + 0.6, 1.6 * KS, w - 1.2);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 80 * KS; i++) { const x = m + rnd(1, L), e = rand() < 0.5; g.globalAlpha = rnd(0.3, 0.9); g.fillRect(x, e ? m + rnd(-0.2, 0.45) : m + w - rnd(-0.2, 0.45), rnd(0.4, 1.4), rnd(0.3, 0.55)); }
    g.globalAlpha = 0.22; for (let i = 0; i < 60 * KS; i++) g.fillRect(m + rnd(1, L), m + rnd(1, w - 1), rnd(0.3, 0.8), rnd(0.3, 0.6));
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  let SH = null;   // stick home in the tray
  function stickHome() { const r = trayS[0].getBoundingClientRect(); return { x: r.left + 0.3, y: r.top + r.height / 2 - 0.2 }; }
  // pose: x, y (tip), a (angle), k (scale vs tray), lift (0 on the board .. 1 well off it), held (0 lying .. 1 held at the writing angle)
  function stickPose(t) {
    const S = STROKES, first = S[0], lastS = S[S.length - 1];
    const tip = (s, q) => { const [ux, uy] = pointAt(s, q); return toScreen(ux, uy); };
    const wob = 0.035 * Math.sin(t * 5.3) + 0.02 * Math.sin(t * 11.1);
    if (t <= first.a) {
      const u = cd(seg(t, 0.0, first.a - 0.01), 5), [x, y] = tip(first, 0);
      return { x: lerp(SH.x, x, u), y: lerp(SH.y, y, u) - Math.sin(Math.PI * u) * 36, a: lerp(0, WRITE_A, u), k: lerp(1 / KS, 1, u), lift: Math.sin(Math.PI * u), held: u };
    }
    if (t >= lastS.b) {
      const u = cd(seg(t, lastS.b + 0.04, lastS.b + 0.04 + S_DOWN), 5), [x, y] = tip(lastS, 1);
      if (u >= 1) return null;
      return { x: lerp(x, SH.x, u), y: lerp(y, SH.y, u) - Math.sin(Math.PI * u) * 28, a: lerp(WRITE_A + wob, 0, u), k: lerp(1, 1 / KS, u), lift: Math.sin(Math.PI * Math.min(1, u * 1.08)), held: 1 - u };
    }
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (t >= s.a && t <= s.b) { const [x, y] = tip(s, strokeQ(s, t)); return { x, y, a: WRITE_A + wob, k: 1, lift: 0, held: 1 }; }
      const n = S[i + 1];
      if (n && t > s.b && t < n.a) {
        const u = ease(seg(t, s.b, n.a)), [x0, y0] = tip(s, 1), [x1, y1] = tip(n, 0);
        return { x: lerp(x0, x1, u), y: lerp(y0, y1, u), a: WRITE_A + wob, k: 1, lift: Math.sin(Math.PI * u) * 0.6, held: 1 };
      }
    }
    return null;
  }
  function drawStick(p) {
    const m = 2, k = p.k, L = STK.L * KS * k, w = STK.w * KS * k;
    const ca = Math.cos(p.a), sa = Math.sin(p.a), nx = -sa * w / 2, ny = ca * w / 2;
    const bx = p.x + ca * L, by = p.y + sa * L;
    // cast shadow: touching the board at the tip, falling further from the body toward the held end
    const o0 = [1 + 5 * p.lift, 1.5 + 7 * p.lift], o1 = [o0[0] + 7 * p.held * KS, o0[1] + 10 * p.held * KS];
    castShadow(ctx, [[p.x + nx + o0[0], p.y + ny + o0[1]], [bx + nx + o1[0], by + ny + o1[1]], [bx - nx + o1[0], by - ny + o1[1]], [p.x - nx + o0[0], p.y - ny + o0[1]]],
      0, 0, 2.5 + 3 * p.held + 6 * p.lift, 0.42 - 0.1 * p.lift);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.scale(k, k);
    ctx.drawImage(STKC, -m, -STK.w * KS / 2 - m, STK.L * KS + m * 2, STK.w * KS + m * 2);
    ctx.restore();
  }

  /* ---------- the reveal: the band the felt clears shows the page, then the clearing opens outward ---------- */
  function revealRect(l, r, t, b, f) {
    const h = `linear-gradient(90deg, transparent ${l - f}px, #000 ${l}px, #000 ${Math.max(l, r)}px, transparent ${Math.max(l, r) + f}px)`;
    const v = `linear-gradient(180deg, transparent ${t - f}px, #000 ${t}px, #000 ${Math.max(t, b)}px, transparent ${Math.max(t, b) + f}px)`;
    dest.style.opacity = 1;
    dest.style.webkitMaskImage = dest.style.maskImage = h + ',' + v;
    dest.style.webkitMaskComposite = 'source-in'; dest.style.maskComposite = 'intersect';
  }
  function hideApp() { dest.style.opacity = 0; dest.style.webkitMaskImage = dest.style.maskImage = 'none'; }
  function showApp() { dest.style.opacity = 1; dest.style.webkitMaskImage = dest.style.maskImage = 'none'; }

  /* ---------- the big puff: dust thrown off the felt as the pass stops; the page forms as it thins ---------- */
  const CLOUD_RGB = [168, 165, 158];     // dusty grey-white, never brighter than the page text
  // grainy clumps: made of dust, not a smooth blur
  const CSPR = [...Array(6)].map(() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const [r, gg, b] = CLOUD_RGB;
    const base = g.createRadialGradient(64, 64, 0, 64, 64, 60); base.addColorStop(0, `rgba(${r},${gg},${b},.16)`); base.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = base; g.fillRect(0, 0, 128, 128);
    const lobes = [...Array(4)].map(() => [64 + rnd(-22, 22), 64 + rnd(-18, 18), rnd(14, 30)]);
    for (let i = 0; i < 2600; i++) {
      const [lx, ly, lr] = lobes[(rand() * lobes.length) | 0];
      const a = rnd(0, 6.28), d = lr * Math.sqrt(-2 * Math.log(1 - rand() * 0.999)) * 0.6;
      const x = lx + Math.cos(a) * d, y = ly + Math.sin(a) * d * 0.85;
      if (Math.hypot(x - 64, y - 64) > 62) continue;
      g.fillStyle = `rgba(${r + 12},${gg + 12},${b + 12},${rnd(0.05, 0.22)})`; const sz = rnd(0.6, 1.8); g.fillRect(x, y, sz, sz);
    }
    return c;
  });
  // a smooth version of the same clumps, for the density the page reads
  const CSMOOTH = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(0.6, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; })();
  const CL = { blobs: [], end: 0 };
  const [dCv, dG] = mk(), [rCv, rG] = mk(), [mCv, mG] = mk();
  const MS = 8;   // density and mask buffers: one pixel per 8 CSS px
  function makeCloud() {
    for (const c of [dCv, rCv, mCv]) { c.width = Math.ceil(W / MS) + 1; c.height = Math.ceil(H / MS) + 1; }
    rG.clearRect(0, 0, rCv.width, rCv.height);
    CL.blobs = []; CL.end = 0;
    const S = Math.max(0.6, Math.min(W, H * 1.4) / 900);           // the throw scales with the board
    // Like a chalk toss: as the felt stops, the powder is released upward in a fast column/fan,
    // slows at the top and blooms open sideways, then hangs as a thin drifting veil that sinks and dissolves.
    // A little also rolls off the felt's edges during the pass.
    const band = st.wipeExt.b - st.wipeExt.t;
    const relX = st.x1 + st.feltExt.r * 0.3;          // the release point: where the felt stops
    for (let i = 0; i < 170; i++) {
      // 58% is thrown up off the felt while it wipes, the rest in the bigger release where it stops
      const burst = rand() < 0.42;
      let born, ox, oy, ang, sp, k;
      if (!burst) {
        // pick a point on the word, find when the felt's leading edge reaches it, and throw from there then
        const tx = NB.x + rand() * NB.w;
        let lo = 0, hi = 1;
        for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; if (lerp(st.x0, st.x1, passPos(m)) + st.feltExt.r * 0.6 < tx) lo = m; else hi = m; }
        born = E_PICK + lo * PASS + rnd(0, 0.03);
        ox = tx + rnd(-6, 10); oy = NB.cy + gauss() * band * 0.25;
        ang = fanAngle(); k = rnd(3.8, 5.4);
        sp = Math.min(rnd(550, 1300) * S, NB.cy * rnd(0.45, 0.8) * k);
      } else {
        born = PASS_END + rnd(-0.05, 0.04);
        ox = relX + st.feltExt.r * rnd(-0.6, 0.6); oy = NB.cy + gauss() * band * 0.25;
        ang = fanAngle(); k = rnd(3.8, 5.4);
        // throw height: high, but the bloom stays on the board (the top of the plume below the top of the window)
        sp = Math.min(rnd(700, 1600) * S, NB.cy * rnd(0.55, 0.85) * k);
      }
      const rr = rand(), r1 = (rr < 0.55 ? rnd(14, 36) : rr < 0.86 ? rnd(36, 75) : rnd(75, 120)) * S * 1.2;
      const a = rr < 0.55 ? rnd(0.34, 0.56) : rr < 0.86 ? rnd(0.22, 0.36) : rnd(0.12, 0.22);
      const top = sp / k;                              // how high this clump is thrown
      CL.blobs.push({ born, ox, oy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, k, r0: r1 * rnd(0.1, 0.25), r1, gk: rnd(2.2, 3.4), a,
        sp: (rand() * CSPR.length) | 0, rot: rnd(-0.4, 0.4),
        // the bloom: after the climb, clumps roll outward from the column, the highest ones furthest
        bx: (clamp(Math.cos(ang) * 2.4, -1, 1) * rnd(0.35, 0.85) + rnd(-0.2, 0.2)) * top, bk: rnd(1.6, 2.6),
        sinkV: rnd(10, 34) * S, grow: rnd(40, 95) * S, ph: rnd(0, 6.28), wob: rnd(8, 20) * S, flat: 1 });
    }
    // the veil: wide, faint, flat sheets that open at the top of the plume and drift out to both sides
    for (let i = 0; i < 22; i++) {
      const top = rnd(180, 380) * S, side = rand() < 0.5 ? -1 : 1, r1 = rnd(120, 220) * S;
      CL.blobs.push({ born: PASS_END + rnd(0.1, 0.24), ox: relX + side * rnd(0, 80) * S, oy: NB.cy - top, vx: side * rnd(250, 600) * S, vy: rnd(-60, 40) * S,
        k: rnd(2.4, 3.4), r0: r1 * 0.3, r1, gk: rnd(1.5, 2.2), a: rnd(0.08, 0.14), sp: (rand() * CSPR.length) | 0, rot: 0,
        bx: 0, bk: 1, sinkV: rnd(14, 34) * S, grow: rnd(90, 150) * S, ph: rnd(0, 6.28), wob: rnd(10, 24) * S, flat: rnd(0.4, 0.6) });
    }
    // where each clump comes to rest decides when it thins: the outskirts first, the dense core last, the top a little before the bottom
    const fin = CL.blobs.map(b => blobAt(b, b.born + 3));
    const cx = fin.reduce((a, p) => a + p.x, 0) / fin.length, cy = fin.reduce((a, p) => a + p.y, 0) / fin.length;
    const dmax = Math.max(...fin.map(p => Math.hypot((p.x - cx) / W, (p.y - cy) / H)));
    CL.blobs.forEach((b, i) => {
      const d = Math.hypot((fin[i].x - cx) / W, (fin[i].y - cy) / H) / dmax;
      b.fs = PASS_END + 0.22 + (1 - d) * 0.45 + 0.25 * clamp(fin[i].y / H, 0, 1) + rnd(-0.05, 0.05);
      b.fd = rnd(0.55, 0.8);
      CL.end = Math.max(CL.end, b.fs + b.fd);
    });
  }
  // Thrown up fast and slowed hard by the air; at the top it rolls outward from the column (the bloom),
  // keeps spreading and wandering, and slowly sinks. While still fast a clump is drawn stretched along its flight.
  function blobAt(b, te) {
    const t = Math.max(0, te - b.born), e = 1 - Math.exp(-b.k * t);
    const v = Math.hypot(b.vx, b.vy) * Math.exp(-b.k * t);
    const open = Math.max(0, t - 0.12), bloom = 1 - Math.exp(-b.bk * open);
    return { x: b.ox + b.vx / b.k * e + b.bx * bloom + Math.sin(t * 1.4 + b.ph) * b.wob * t,
      y: b.oy + b.vy / b.k * e - 0.18 * Math.abs(b.bx) * bloom * bloom + b.sinkV * Math.max(0, t - 0.45) + Math.cos(t * 1.1 + b.ph) * b.wob * 0.5 * t,
      r: b.r0 + (b.r1 - b.r0) * (1 - Math.exp(-b.gk * t)) + b.grow * t, ang: Math.atan2(b.vy, b.vx) + b.rot * t, str: 1 + Math.min(1.6, v / 650), flat: b.flat };
  }
  // density falls as the dust spreads, then the last of it thins away
  const blobAlpha = (b, te) => b.a * sstep(b.born, b.born + 0.1, te) / (1 + 0.8 * Math.max(0, te - b.born)) * (1 - sstep(b.fs, b.fs + b.fd, te));
  function drawCloud(te) {
    if (te < E_PICK || te > CL.end + 0.02) return false;
    dG.setTransform(1, 0, 0, 1, 0, 0); dG.clearRect(0, 0, dCv.width, dCv.height);
    for (const b of CL.blobs) {
      const al = blobAlpha(b, te); if (al <= 0.003 || te < b.born) continue;
      const p = blobAt(b, te);
      const rw = p.r * p.str, rh = p.r * 0.85 * p.flat / Math.sqrt(p.str);
      ctx.globalAlpha = al;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang); ctx.drawImage(CSPR[b.sp], -rw, -rh, 2 * rw, 2 * rh); ctx.restore();
      dG.globalAlpha = al;
      dG.setTransform(1 / MS, 0, 0, 1 / MS, 0, 0); dG.translate(p.x, p.y); dG.rotate(p.ang); dG.drawImage(CSMOOTH, -rw, -rh, 2 * rw, 2 * rh);
    }
    dG.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; dG.globalAlpha = 1;
    // the page is there only where the dust has been and has since thinned: reached x (1 - density)^3
    rG.drawImage(dCv, 0, 0); rG.drawImage(dCv, 0, 0); rG.drawImage(dCv, 0, 0);
    mG.globalCompositeOperation = 'source-over'; mG.clearRect(0, 0, mCv.width, mCv.height); mG.drawImage(rCv, 0, 0);
    // board the dust never reached comes up soon after, so the page grows in from the cloud's thin edges
    mG.fillStyle = `rgba(0,0,0,${sstep(PAGE0 + 0.15, PAGE0 + 0.65, te).toFixed(3)})`; mG.fillRect(0, 0, mCv.width, mCv.height);
    mG.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 4; k++) mG.drawImage(dCv, 0, 0);
    mG.globalCompositeOperation = 'source-over';
    return true;
  }
  const gauss = () => (rand() + rand() + rand() - 1.5) / 0.75;
  // launch direction (canvas y is down): mostly up and forward past the stop, some straight up and back, a few low
  // launch direction (canvas y is down): a fan shooting up from the felt, a few wider and lower
  function fanAngle() {
    const r = rand(), up = -Math.PI / 2;
    return r < 0.7 ? up + rnd(-0.42, 0.42) : r < 0.93 ? up + rnd(-0.95, 0.95) : up + (rand() < 0.5 ? -1 : 1) * rnd(0.95, 1.35);
  }
  function burstGrains() {
    const S = Math.max(0.6, Math.min(W, H * 1.4) / 900), band = st.wipeExt.b - st.wipeExt.t;
    for (let i = 0; i < 450; i++) {
      const ang = fanAngle(), sp = rnd(300, 1500) * S * (rand() < 0.15 ? 1.5 : 1), heavy = rand() < 0.3, big = rand() < 0.2;
      const x = st.x1 + st.feltExt.r * (0.3 + rnd(-0.6, 0.6)), y = NB.cy + gauss() * band * 0.25;
      spawn(heavy
        ? { k: big ? 1 : 0, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: rnd(1400, 2000), drag: rnd(1.2, 1.8), s: big ? rnd(0.5, 0.9) : rnd(0.6, 1.5), a: rnd(0.4, 0.75), life: rnd(1.3, 1.6), fy: floorY(), turb: 0.3 }
        : { k: big ? 1 : 0, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: rnd(10, 70), drag: rnd(4, 6), s: big ? rnd(0.4, 0.7) : rnd(0.4, 1.1), a: rnd(0.25, 0.55), life: rnd(0.7, 1.4), turb: 1 });
    }
    for (let i = 0; i < 24; i++) {
      const ang = fanAngle(), sp = rnd(1500, 2600) * S;
      spawn({ k: 3, x: st.x1 + st.feltExt.r * (0.3 + rnd(-0.5, 0.5)), y: NB.cy + gauss() * band * 0.22, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 500, drag: rnd(3.5, 5), s: rnd(0.7, 1.2), a: rnd(0.3, 0.6), life: rnd(0.2, 0.34), turb: 0 });
    }
  }
  function drawResidue() {
    resCv.style.height = H + 'px';
    resCv.width = Math.round(W * DPR); resCv.height = Math.round(H * DPR);
    rctx.setTransform(DPR, 0, 0, DPR, 0, 0); rctx.clearRect(0, 0, W, H);
    const ox = NB.x - PAD, oy = NB.y - PAD, w = nameCv.width / DPR, h = nameCv.height / DPR;
    for (let k = 0; k < 7; k++) { rctx.globalAlpha = 0.013; rctx.drawImage(resName, ox + k * 3.5 + rnd(-0.8, 0.8), oy + rnd(-1.5, 1.5), w, h); }
    const band = ER.L * 0.92;
    // wide felt streaks along the pass: soft-edged, a little uneven, never thin lines
    for (let i = 0; i < 16; i++) {
      const x = rnd(st.x0 - 20, NB.x + NB.w * 0.7), y = NB.cy + rnd(-0.38, 0.38) * band, L = rnd(160, 420) * Math.min(1, W / 700), hh = rnd(22, 46);
      rctx.globalAlpha = rnd(0.035, 0.06); rctx.drawImage(PUFF, x, y - hh / 2, L, hh);
    }
    rctx.globalAlpha = 1;
  }
  const [resName, resNameG] = mk();
  function keepNameForResidue() { resName.width = nameCv.width; resName.height = nameCv.height; resNameG.clearRect(0, 0, resName.width, resName.height); resNameG.drawImage(nameCv, 0, 0); }

  /* ---------- the scene ---------- */
  let samples = [], st = {};
  function sampleName() {
    const pts = [], sw = NB.sw / NB.s;
    for (const s of STROKES) for (let i = 0; i < s.pts.length; i += 2) {
      const [ux, uy] = s.pts[i], [vx, vy] = s.pts[Math.min(s.pts.length - 1, i + 1)];
      let nx = -(vy - uy), ny = vx - ux; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const j = rnd(-0.5, 0.5) * sw;
      const [x, y] = toScreen(ux + nx * j, uy + ny * j); pts.push({ x, y });
    }
    pts.sort((a, b) => a.x - b.x);
    return pts;
  }
  function reset() {
    seed = 7;
    resize();
    sizeScene(); sizeNameLayer(); resetName();
    makeStick(); SH = stickHome(); EH = eraserHome();
    samples = sampleName();
    P.length = 0;
    floorTop = ledge.getBoundingClientRect().top + 12;
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, settleCv.width, settleCv.height); sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const wipeExt = eraserExtent(Q_WIPE, KE), feltExt = eraserExtent(Q_WIPE, KE, 'felt');
    const x0 = Math.max(NB.x - wipeExt.r * 0.55, 4 - wipeExt.l), x1 = Math.min(NB.x + NB.w - wipeExt.l * 0.55, W - 4 - wipeExt.r);
    st = { te0: exitAt(), sampleIdx: 0, nextMote: W1 + 1.2, erasedTo: -1e9, felt: 0, stick: null, er: null, trayEr: true,
      wipeExt, feltExt, x0, x1, breathe: 1 };
    drawTrayEraser(true);
    makeCloud();
    // warm up: upload the dust sprites and prime the mask path before the puff, so its first frame does not stall
    ctx.globalAlpha = 0.002; CSPR.forEach(c => ctx.drawImage(c, -200, -200, 64, 64)); ctx.drawImage(CSMOOTH, -200, -200); ctx.globalAlpha = 1;
    st.warmMask = mCv.toDataURL();
    resCv.style.clipPath = 'inset(0 100% 0 0)'; resCv.style.opacity = 1;
  }
  const smoother = p => { p = clamp(p, 0, 1); return p * p * p * (p * (p * 6 - 15) + 10); };   // zero speed and acceleration at both ends
  const bez = (a, c, b, u) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * c + u * u * b;
  function eraserPose(te) {
    const cy = NB.cy, low = Math.min(H - 70, cy + NB.h * 0.5 + (st.wipeExt.b - st.wipeExt.t) * 0.75);
    if (te < E_PICK) {           // off the tray, along below the word, up to its left edge
      const u = smoother(te / E_PICK), cx = st.x0 + 10, ccy = low;
      const qu = smoother(seg(te, 0, E_PICK * 0.8));
      return { x: bez(EH.x, cx, st.x0, u), y: bez(EH.y, ccy, cy, u), q: qSlerp(Q_TRAY, Q_WIPE, qu), k: 1, lift: Math.sin(Math.PI * u) * 0.9, phase: 'pick' };
    }
    if (te < E_PICK + PASS) {    // pressed to the board, one steady pass
      const u = (te - E_PICK) / PASS, press = Math.sin(Math.PI * u);
      const q = qMul(qAxis(0, 0, 1, 0.5 * Math.sin(u * 9) * press), Q_WIPE);
      return { x: lerp(st.x0, st.x1, passPos(u)), y: cy + 0.5 * press, q, k: 1, lift: 0, phase: 'pass' };
    }
    if (te < E_DOWN0) return { x: st.x1, y: cy, q: Q_WIPE, k: 1, lift: 0, phase: 'pass' };
    const u = smoother(seg(te, E_DOWN0, E_DOWN0 + E_DOWN));
    if (u >= 1) return null;
    const qu = smoother(seg(te, E_DOWN0, E_DOWN0 + E_DOWN * 0.75));
    return { x: bez(st.x1, Math.min(st.x1, EH.x), EH.x, u), y: bez(cy, EH.y - 30, EH.y, u), q: qSlerp(Q_WIPE, Q_TRAY, qu), k: 1, lift: Math.sin(Math.PI * u), phase: 'down' };
  }
  function update(t, dt) {
    const te0 = st.te0;
    st.stick = stickPose(t);
    setTrayStick(st.stick ? 0 : '');
    // 1. writing
    if (!nameDone) {
      writeName(t >= W1 ? Infinity : t);
      if (t >= W1) { nameDone = true; keepNameForResidue(); }
      for (const s of STROKES) {
        const p = seg(t, s.a, s.b); if (p <= 0 || p >= 1) continue;
        if (rand() < 0.4) {      // a few grains, mostly left along the stroke
          const [ux, uy] = pointAt(s, strokeQ(s, t)), [x, y] = toScreen(ux, uy), big = rand() < 0.15;
          spawn({ k: big ? 1 : 0, x: x + rnd(-1.5, 1.5), y: y + rnd(-1, 2), vx: rnd(-4, 4), vy: rnd(0, 10), g: big ? rnd(90, 160) : rnd(30, 80), drag: rnd(3, 4), s: big ? rnd(0.45, 0.7) : rnd(0.4, 1.1), a: rnd(0.35, 0.75), life: rnd(0.4, 0.85), turb: 0.3 });
        }
      }
    }
    // 2. waiting: the name breathes very slightly
    let breathe = 1;
    if (t > W1 + 0.4 && t < te0) {
      const amp = seg(t, W1 + 0.4, W1 + 1.2) * seg(te0 - t, 0, 0.45);
      breathe = 1 - 0.09 * amp * (1 - Math.cos(2 * Math.PI * (t - W1 - 0.4) / 3.6)) / 2;
      if (t > st.nextMote && te0 - t > 1.0) {
        st.nextMote = t + rnd(0.3, 0.7);
        const s = samples[(rand() * samples.length) | 0];
        spawn({ x: s.x, y: s.y + rnd(0, 2), vx: rnd(-2, 2), vy: rnd(2, 6), g: rnd(14, 24), drag: 1.4, s: rnd(0.35, 0.8), a: rnd(0.25, 0.45), life: rnd(1.2, 1.8), turb: 0.4 });
      }
    }
    st.breathe = breathe;
    st.er = null; st.te = -1;
    if (t < te0) return false;
    // 3. the eraser comes off the tray, makes one pass, goes back
    const te = t - te0;
    const er = eraserPose(te);
    st.er = er;
    if (st.trayEr && er) { st.trayEr = false; drawTrayEraser(false); }
    if (!er && !st.trayEr) { st.trayEr = true; drawTrayEraser(true); }
    const cy = NB.cy, band = (st.wipeExt.b - st.wipeExt.t) * 0.94;
    let TE = -1e9;
    if (er && er.phase === 'pass') {
      TE = er.x + st.feltExt.l;          // trailing edge of the felt
      const under = (er.x + st.feltExt.r * 0.6 - NB.x + PAD) * DPR;
      if (under > st.erasedTo) {
        const to = Math.min(nameCv.width, Math.ceil(under));
        if (to > 0) { nctx.setTransform(1, 0, 0, 1, 0, 0); nctx.globalCompositeOperation = 'destination-out'; nctx.fillRect(0, 0, to, nameCv.height); nctx.globalCompositeOperation = 'source-over'; }
        st.erasedTo = under;
      }
    } else if (er && er.phase === 'down') TE = 1e9;
    if (!er && te > E_PICK) TE = 1e9;
    const tl = te0 + SETTLE - t;
    let onName = 0;
    while (st.sampleIdx < samples.length && samples[st.sampleIdx].x <= TE) {
      const s = samples[st.sampleIdx++]; onName++;
      if (tl < 0.5) continue;
      const ex = Math.max(TE, s.x);
      // the erased chalk is flung up off the felt as it goes: grains in an upward fan, now and then a fast speck
      for (let n = rand() < 0.35 ? 2 : 1; n > 0; n--) {
        const ang = fanAngle(), sp = rnd(250, 1200) * Math.max(0.6, Math.min(W, H * 1.4) / 900), big = rand() < 0.18;
        spawn({ k: big ? 1 : 0, x: s.x + rnd(-2, 8), y: s.y + rnd(-3, 3), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: rnd(10, 70), drag: rnd(4, 6),
          s: big ? rnd(0.4, 0.75) : rnd(0.45, 1.2), a: rnd(0.3, 0.6), life: Math.min(rnd(0.8, 1.4), tl + 0.6), turb: 1 });
      }
      if (rand() < 0.05) {
        const ang = fanAngle(), sp = rnd(1300, 2300) * Math.max(0.6, Math.min(W, H * 1.4) / 900);
        spawn({ k: 3, x: s.x, y: s.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 500, drag: rnd(3.5, 5), s: rnd(0.7, 1.1), a: rnd(0.3, 0.55), life: rnd(0.2, 0.32), turb: 0 });
      }
      // some of it still drops from the felt, sinking almost straight down to the tray
      if (rand() < 0.3) {
        const r = rand(), big = r < 0.16;
        spawn({ k: big ? 1 : 0, x: ex - rnd(0, 26), y: s.y + rnd(-3, 3), vx: rnd(-10, 14), vy: rnd(40, 140), g: rnd(1500, 2300), drag: rnd(1.3, 1.9),
          s: big ? rnd(0.55, 0.95) : (r < 0.6 ? rnd(0.45, 0.9) : rnd(0.9, 1.7)), a: big ? rnd(0.4, 0.7) : rnd(0.28, 0.62), life: Math.max(tl, 1.1), fy: floorY(), turb: 0.25 });
      }
    }
    if (onName) st.felt = Math.min(1, st.felt + onName / samples.length);
    st.wake = (st.wake || 0) * Math.exp(-dt * 7) + onName * 0.012; st.TE = TE;
    // soft haze hugging the felt while it is over chalk
    if (er && er.phase === 'pass' && TE > NB.x - 8 && TE < NB.x + NB.w + 8 && tl > 0.45) {
      for (let k = 0; k < 6; k++) {
        const hy = cy + rnd(-0.44, 0.44) * NB.h;
        spawn({ k: 2, x: TE - rnd(0, 12), y: hy, vx: rnd(-8, 12), vy: rnd(30, 90), g: rnd(120, 200), drag: 1.6, s: rnd(5, 9) * Math.min(1.4, KE), grow: rnd(1.6, 2.4), a: rnd(0.07, 0.13), life: Math.min(rnd(0.35, 0.55), tl), turb: 0.4 });
      }
    }
    // the burst: loose grains and a few fast streaking specks flung off the felt as it stops;
    // the heavier grains arc up and fall back onto the tray
    if (!st.burst && te >= PASS_END - 0.03) { st.burst = true; burstGrains(); }
    // the residue is left where the felt has passed
    if (te >= E_PICK && !st.resDrawn) { st.resDrawn = true; drawResidue(); }
    if (st.resDrawn) resCv.style.clipPath = er && er.phase === 'pass' ? `inset(0 ${Math.max(0, W - TE).toFixed(1)}px 0 0)` : 'none';
    // the page comes up under the puff and shows through as the cloud thins
    if (te >= PASS_END - 0.5 && te < PAGE0 && !st.maskPrimed) { st.maskPrimed = true; dest.style.webkitMaskImage = dest.style.maskImage = `url(${mCv.toDataURL()})`; }
    if (te >= PAGE0 && !st.pageFull) {
      const late = sstep(CL.end - 0.7, CL.end - 0.1, te);           // whatever the cloud missed comes up at the end
      if (late >= 1) { st.pageFull = true; showApp(); }
      else {
        dest.style.opacity = sstep(PAGE0, PAGE1, te).toFixed(3);
        const m = `url(${mCv.toDataURL()}), linear-gradient(rgba(0,0,0,${late.toFixed(3)}), rgba(0,0,0,${late.toFixed(3)}))`;
        dest.style.webkitMaskImage = dest.style.maskImage = m;
        dest.style.webkitMaskSize = dest.style.maskSize = `${mCv.width * MS}px ${mCv.height * MS}px, 100% 100%`;
        dest.style.webkitMaskRepeat = dest.style.maskRepeat = 'no-repeat';
        dest.style.webkitMaskComposite = 'source-over'; dest.style.maskComposite = 'add';
      }
    }
    st.te = te;
    return te >= Math.max(CL.end + 0.03, E_DOWN0 + E_DOWN) && !er;
  }
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    const ox = NB.x - PAD, oy = NB.y - PAD, w = nameCv.width / DPR, h = nameCv.height / DPR;
    ctx.globalAlpha = st.breathe ?? 1; ctx.drawImage(nameCv, ox, oy, w, h); ctx.globalAlpha = 1;
    if (st.stick) drawStick(st.stick);
    if (st.er && st.er.phase === 'pass' && st.wake > 0.02) {   // the wiped chalk: a cloud dense at the felt, thinning behind it
      const band = (st.wipeExt.b - st.wipeExt.t), a = Math.min(1, st.wake / 2.4), len = 100;
      ctx.globalAlpha = 0.85 * a; ctx.drawImage(CLOUD, st.TE - len + 6, NB.cy - band * 0.56, len, band * 1.12);
      ctx.globalAlpha = 1;
    }
    drawDust();
    if (st.te >= 0) drawCloud(st.te);
    if (st.er) drawEraser(ctx, st.er, 0.06 + 0.5 * st.felt);
  }

  /* ---------- loop ---------- */
  let warm = 0, t0 = 0, last = 0, running = false, finished = false;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = document.documentElement.clientWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const sw = Math.round(W * DPR), sh = Math.round(22 * DPR);
    if (settleCv.width !== sw || settleCv.height !== sh) {
      const old = settleCv.width ? (() => { const c = document.createElement('canvas'); c.width = settleCv.width; c.height = settleCv.height; c.getContext('2d').drawImage(settleCv, 0, 0); return c; })() : null;
      settleCv.width = sw; settleCv.height = sh;
      if (old) sctx.drawImage(old, 0, 0);
      sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    trayCv.width = Math.round(W * DPR); trayCv.height = Math.round(88 * DPR);
  }
  function finish() {
    finished = true; running = false;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H); P.length = 0;
    stage.style.visibility = 'hidden'; showApp(); setTrayStick(''); resCv.style.clipPath = 'none';
    st.trayEr = true; drawTrayEraser(true);
    srEl.textContent = 'ChalkedIn loaded';
    onDone();
  }
  function rmStep(t) {
    // reduced motion: the written name, still; then a plain crossfade to the page
    if (!nameDone) { writeName(Infinity); nameDone = true; keepNameForResidue(); drawResidue(); }
    st.breathe = 1; st.stick = null; st.er = null; st.te = -1;
    resCv.style.clipPath = 'none'; resCv.style.opacity = seg(t, WAIT, WAIT + 0.45);
    const f = seg(t, WAIT, WAIT + 0.45);
    stage.style.opacity = 1 - f;
    dest.style.webkitMaskImage = dest.style.maskImage = 'none'; dest.style.opacity = f;
    return f >= 1;
  }
  function frame(t, dt) {
    const fin = RM ? rmStep(t) : update(t, dt);
    stepDust(dt, t); draw();
    return fin && P.length === 0;
  }
  function tick(now) {
    if (!running) return;
    if (t0 < 0) { if (++warm < 3) { requestAnimationFrame(tick); return; } t0 = last = now; }
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (frame(t, dt)) { finish(); return; }
    requestAnimationFrame(tick);
  }
  function restart() {
    finished = false;
    srEl.textContent = 'Loading ChalkedIn';
    stage.style.visibility = 'visible'; stage.style.opacity = 1; hideApp(); setTrayStick('');
    reset();
    if (AT !== null) {
      let t = 0; const dt = 1 / 60;
      while (t < AT - 1e-6) { t += dt; if (frame(t, dt)) { finish(); return; } }
      return;
    }
    t0 = last = -1; warm = 0;
    if (!running) { running = true; requestAnimationFrame(tick); }
  }
  // A resize mid-animation, or any click or key press, skips straight to the page.
  // After the end, a resize only redraws the eraser in the tray.
  let rt;
  function onResize() {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (finished) { resize(); floorTop = ledge.getBoundingClientRect().top + 12; EH = eraserHome(); drawTrayEraser(true); return; }
      finish();
    }, 150);
  }
  function onSkip() { if (!finished) finish(); }
  addEventListener('resize', onResize);
  addEventListener('pointerdown', onSkip);
  addEventListener('keydown', onSkip);
  restart();
  return () => {
    running = false;
    clearTimeout(rt);
    removeEventListener('resize', onResize);
    removeEventListener('pointerdown', onSkip);
    removeEventListener('keydown', onSkip);
  };
}
// [GenAI Use] LLM Response End
// [GenAI Use] Reflection: I went through several rounds of feedback. I asked for the chalk stick writing the name, a bigger puff on the erase, and the page forming out of the cloud, plus clearer text over the leftover chalk. I checked that it plays once on first load and doesn't delay the page's data.
