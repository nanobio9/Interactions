// Interactive figure for "Eastward Deflection of a Falling Body".
// Shared by every language version; all user-visible text drawn here comes from
// the page's <script id="strings" type="application/json"> block.
//
// Thornton & Marion, Section 10.4, Examples 10.3 and 10.4.
// The drawing is at the equator, seen from above the North Pole, so the whole
// motion lies in the equatorial plane and Earth turns counterclockwise (east is
// to the left of a tower drawn pointing up).  To make the effect visible the
// planet is exaggerated: units R = 1, g0 = GM/R² = 1, time √(R/g0), and the spin
// s = ω √(R/g0) is a slider (Earth: 0.0588).
//
// Inertial frame: a particle released from rest at the top of a tower of height h
// moves on a Kepler orbit, r'' = −r/|r|³, starting at r = (0, 1+h) with the
// tower's velocity ω ẑ × r.  It is integrated with RK4 until |r| = 1.
// Rotating frame: r_rot = Rot(−ωt) r.  There the accelerations are
//   gravity −r/|r|³,  centrifugal ω² r (vertical at the equator),
//   Coriolis −2 ω × v_r.
// Deflection d = R × (angle of the landing point east of the tower's foot).
(() => {
  const EARTH_S = 7.292e-5 * Math.sqrt(6.371e6 / 9.80);
  const FALL_SEC = 3.0, HOLD_SEC = 1.5;
  const ARROW = 0.45;        // tower heights per g0 for the force arrows
  const G_EARTH = 9.80, W_EARTH = 7.292e-5;

  const $ = id => document.getElementById(id);
  const STR = JSON.parse($('strings').textContent);
  const S = key => STR[key] ?? key;
  const num = (x, d) => x.toFixed(d).replace('-', '−');

  const inCv = $('inertial-canvas'), rotCv = $('rot-canvas');
  const hIn = $('h'), hOut = $('h-o'), sIn = $('s'), sOut = $('s-o');
  const tIn = $('time'), tOut = $('time-o');
  const playBtn = $('play'), restartBtn = $('restart'), arrowChk = $('arrows');

  const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const scale = (a, k) => [a[0] * k, a[1] * k];
  const eastAngle = ([x, y]) => Math.atan2(-x, y);   // counterclockwise from +y

  // ---------- the fall ----------
  let M = null;
  function setup() {
    const h = +hIn.value, w = +sIn.value;
    const acc = (x, y) => { const r3 = Math.hypot(x, y) ** 3; return [-x / r3, -y / r3]; };
    let st = [0, 1 + h, -w * (1 + h), 0];                // x, y, vx, vy
    const f = s => { const [ax, ay] = acc(s[0], s[1]); return [s[2], s[3], ax, ay]; };
    const T0 = Math.sqrt(2 * h);
    const dt = T0 / 4000;
    const samples = [{ t: 0, s: st }];
    let t = 0;
    while (t < 10 * T0) {
      const k1 = f(st);
      const k2 = f(st.map((v, i) => v + dt / 2 * k1[i]));
      const k3 = f(st.map((v, i) => v + dt / 2 * k2[i]));
      const k4 = f(st.map((v, i) => v + dt * k3[i]));
      const nx = st.map((v, i) => v + dt / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
      const r0 = Math.hypot(st[0], st[1]), r1 = Math.hypot(nx[0], nx[1]);
      if (r1 <= 1) {
        const u = (r0 - 1) / (r0 - r1);                  // linear interpolation to the ground
        const s = st.map((v, i) => v + u * (nx[i] - v));
        samples.push({ t: t + u * dt, s });
        break;
      }
      st = nx; t += dt;
      samples.push({ t, s: st });
    }
    const T = samples[samples.length - 1].t;
    const land = rot(samples[samples.length - 1].s.slice(0, 2), -w * T);
    const d = eastAngle(land);                           // R = 1
    // Equation 10.35 with the effective g at the equator, g = g0 − ω²R
    const gEff = 1 - w * w;
    const d35 = w * Math.sqrt(8 * h ** 3 / gEff) / 3;
    M = { h, w, T, samples, d, d35, wT: w * T };
  }

  // state at time t (linear interpolation between RK4 samples)
  function at(t) {
    const sm = M.samples, n = sm.length - 1;
    let i = Math.min(n - 1, Math.max(0, Math.floor(t / M.T * n)));
    while (i > 0 && sm[i].t > t) i--;
    while (i < n - 1 && sm[i + 1].t < t) i++;
    const a = sm[i], b = sm[i + 1], u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    const s = a.s.map((v, k) => v + u * (b.s[k] - v));
    const r = [s[0], s[1]], v = [s[2], s[3]];
    const ang = -M.w * t;
    const rr = rot(r, ang);
    const vr = add(rot(v, ang), [M.w * rr[1], -M.w * rr[0]]);   // v_r = Rot v − ω × r_rot
    const r3 = Math.hypot(...rr) ** 3;
    return {
      r, rr, vr,
      grav: [-rr[0] / r3, -rr[1] / r3],
      cf: scale(rr, M.w * M.w),
      cor: [2 * M.w * vr[1], -2 * M.w * vr[0]],                    // −2 ω ẑ × v_r
    };
  }

  // ---------- drawing ----------
  let colors = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    for (const k of ['bg', 'surface', 'ink', 'muted', 'line', 'grid', 'axis', 'accent', 'b1', 'b2', 'warn', 'ext', 'level', 'chart-c2', 'chart-c4'])
      colors[k] = cs.getPropertyValue('--' + k).trim();
  }
  const font = px => `${px}px system-ui, sans-serif`;

  // canvas fitted to a box of world coordinates [x0, x1] × [y0, y1], equal scales
  function fitCanvas(cv, box) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const [x0, x1, y0, y1] = box, pad = 28;
    const k = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const P = ([x, y]) => [w / 2 + k * (x - cx), h / 2 - k * (y - cy)];
    return { ctx, w, h, k, P };
  }

  function boxOf(pts, margin) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const m = margin * Math.max(x1 - x0, y1 - y0);
    return [x0 - m, x1 + m, y0 - m, y1 + m];
  }

  function arrow(ctx, P, from, vec, color, width = 2.2) {
    const [x0, y0] = P(from), [x1, y1] = P(add(from, vec));
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 2) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hd = Math.min(9, 0.45 * L);
    ctx.save();
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * hd * 0.8, y1 - uy * hd * 0.8); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - ux * hd - uy * hd * 0.5, y1 - uy * hd + ux * hd * 0.5);
    ctx.lineTo(x1 - ux * hd + uy * hd * 0.5, y1 - uy * hd - ux * hd * 0.5);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function line(ctx, P, a, b, color, width, dash = [], alpha = 1) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke();
    ctx.restore();
  }

  function ground(ctx, P, k, a0, a1) {
    // Earth's surface (radius 1) between angles a0..a1 (from +x), filled below
    const [cx, cy] = P([0, 0]);
    ctx.save();
    ctx.fillStyle = colors.bg; ctx.strokeStyle = colors.axis; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, k, -a0, -a1, true); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, k, -a0, -a1, true); ctx.stroke();
    ctx.restore();
  }

  function tower(ctx, P, ang, alpha = 1) {
    const base = rot([0, 1], ang), top = rot([0, 1 + M.h], ang);
    line(ctx, P, base, top, colors.axis, 5, [], alpha);
  }

  function particle(ctx, P, p) {
    ctx.save();
    ctx.fillStyle = colors.warn; ctx.strokeStyle = colors.bg; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(...P(p), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function path(ctx, P, t1, frame, color, width, alpha = 1, dash = []) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.setLineDash(dash);
    ctx.beginPath();
    const n = 160;
    for (let i = 0; i <= n; i++) {
      const s = at(t1 * i / n), p = frame === 'rot' ? s.rr : s.r;
      const [x, y] = P(p);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function label(ctx, P, p, text, color, align = 'left', base = 'middle', dx = 0, dy = 0) {
    const [x, y] = P(p);
    ctx.save();
    ctx.fillStyle = color; ctx.font = font(12); ctx.textAlign = align; ctx.textBaseline = base;
    ctx.fillText(text, x + dx, y + dy);
    ctx.restore();
  }

  function corner(ctx, text, eastText) {
    ctx.save();
    ctx.fillStyle = colors.muted; ctx.font = font(12); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(text, 8, 8);
    ctx.fillText('← ' + eastText, 8, 26);
    ctx.restore();
  }

  function render() {
    const t = state.t, s = at(t), T = M.T, w = M.w, h = M.h;
    const land = at(T);

    // inertial frame: zoomed on the tower's sweep and the path, Earth's centre below
    {
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const a = w * T * i / 20;
        pts.push(rot([0, 1], a), rot([0, 1 + h], a));
      }
      for (let i = 0; i <= 20; i++) pts.push(at(T * i / 20).r);
      const box = boxOf(pts, 0.12);
      const { ctx, k, P } = fitCanvas(inCv, box);
      ground(ctx, P, k, Math.PI / 2 - 0.2, Math.PI / 2 + w * T + 0.4);
      tower(ctx, P, 0, 0.3);
      // radius lines toward Earth's centre: tower now, particle now
      const towerTop = rot([0, 1 + h], w * t);
      line(ctx, P, [0, 0], towerTop, colors.axis, 1.2, [5, 5]);
      line(ctx, P, [0, 0], s.r, colors.level, 1.4, [2, 3]);
      tower(ctx, P, w * t);
      path(ctx, P, T, 'in', colors.warn, 1.2, 0.35, [4, 5]);
      path(ctx, P, t, 'in', colors.warn, 2.4);
      particle(ctx, P, s.r);
      label(ctx, P, rot([0, 1 + h], 0), S('released'), colors.muted, 'left', 'bottom', 6, -4);
      corner(ctx, S('inertialTitle'), S('east'));
      ctx.save();
      ctx.fillStyle = colors.muted; ctx.font = font(12); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText(S('toCentre') + ' ↓', inCv.clientWidth - 8, inCv.clientHeight - 6);
      ctx.restore();
    }

    // rotating frame: the tower stands still, pointing up
    {
      const wT = M.wT, picks = [wT, wT / 3, 2 * wT / 3].map(f => rot([0, 1], f * h));
      const pts = [[0, 1], [0, 1 + h], land.rr, ...picks];
      for (let i = 0; i <= 20; i++) pts.push(at(T * i / 20).rr);
      const box = boxOf(pts, 0.14);
      const { ctx, k, P } = fitCanvas(rotCv, box);
      ground(ctx, P, k, Math.PI / 2 - 0.3, Math.PI / 2 + 1.5 * wT * h + 0.3);
      tower(ctx, P, 0);
      // the three pictures, marked on the ground
      const marks = [[wT, '×1'], [wT / 3, '×⅓'], [2 * wT / 3, '×⅔']];
      for (const [f, txt] of marks) {
        const a = f * h;
        line(ctx, P, rot([0, 1], a), rot([0, 0.985], a), colors['chart-c4'], 1.6);
        label(ctx, P, rot([0, 0.985], a), txt, colors['chart-c4'], 'center', 'top', 0, 2);
      }
      path(ctx, P, T, 'rot', colors.warn, 1.2, 0.35, [4, 5]);
      path(ctx, P, t, 'rot', colors.warn, 2.4);
      if (arrowChk.checked) {
        const L = ARROW * h;
        arrow(ctx, P, s.rr, scale(s.grav, L), colors.ext);
        arrow(ctx, P, s.rr, scale(s.cf, L), colors.b1);
        arrow(ctx, P, s.rr, scale(s.cor, L), colors['chart-c2']);
      }
      particle(ctx, P, s.rr);
      label(ctx, P, [0, 1 + h], S('plumb'), colors.muted, 'left', 'bottom', 6, -4);
      corner(ctx, S('rotTitle'), S('east'));
    }

    // readouts
    tOut.textContent = `${Math.round(100 * t / T)}%`;
    tIn.value = String(Math.round(1000 * t / T));
    $('o-T').textContent = num(T, 3);
    $('o-wT').textContent = `${num(M.wT * 180 / Math.PI, 2)}°`;
    $('o-d').textContent = num(M.d / h, 4);
    $('o-1').textContent = num(M.wT, 4);
    $('o-13').textContent = num(M.wT / 3, 4);
    $('o-23').textContent = num(2 * M.wT / 3, 4);
    $('o-35').textContent = num(M.d35 / h, 4);
  }

  // ---------- real Earth ----------
  const rhIn = $('real-h'), rhOut = $('real-h-o'), latIn = $('lat'), latOut = $('lat-o');
  function realEarth() {
    const h = +rhIn.value, lat = +latIn.value * Math.PI / 180;
    rhOut.textContent = `${h} m`;
    latOut.textContent = `${latIn.value}°`;
    const T = Math.sqrt(2 * h / G_EARTH);
    const d = W_EARTH * Math.cos(lat) * Math.sqrt(8 * h ** 3 / G_EARTH) / 3;
    $('o-real-T').textContent = `${num(T, 2)} s`;
    $('o-real-d').textContent = `${num(100 * d, 2)} cm`;
  }
  rhIn.addEventListener('input', realEarth);
  latIn.addEventListener('input', realEarth);
  for (const b of document.querySelectorAll('[data-real]')) {
    b.addEventListener('click', () => {
      const [h, lat] = b.dataset.real.split(',');
      rhIn.value = h; latIn.value = lat; realEarth();
    });
  }

  // ---------- controls & animation ----------
  const state = { t: 0, playing: true, holdUntil: 0 };
  function syncButton() { playBtn.textContent = S(state.playing ? 'pause' : 'play'); }
  function syncInputs() {
    hOut.textContent = num(+hIn.value, 2);
    sOut.textContent = num(+sIn.value, 3);
    $('o-s-earth').textContent = num(+sIn.value / EARTH_S, 1);
  }
  function restart() {
    state.t = 0; state.holdUntil = 0;
    if (!state.playing) { state.playing = true; syncButton(); start(); }
  }
  function changed() { setup(); syncInputs(); restart(); render(); }
  hIn.addEventListener('input', changed);
  sIn.addEventListener('input', changed);
  arrowChk.addEventListener('change', render);
  playBtn.addEventListener('click', () => {
    state.playing = !state.playing;
    if (state.playing && state.t >= M.T) state.t = 0;
    syncButton();
    if (state.playing) start();
  });
  restartBtn.addEventListener('click', () => { restart(); render(); });
  tIn.addEventListener('input', () => {
    state.t = M.T * (+tIn.value) / 1000; state.holdUntil = 0;
    if (state.playing) { state.playing = false; syncButton(); }
    render();
  });

  let last = null, raf = 0;
  function tick(ms) {
    if (!state.playing) { raf = 0; last = null; return; }
    const now = ms / 1000;
    const dt = last === null ? 0 : Math.min(now - last, 0.1);
    last = now;
    if (state.holdUntil) {
      if (now >= state.holdUntil) { state.t = 0; state.holdUntil = 0; render(); }
    } else {
      state.t = Math.min(state.t + dt * M.T / FALL_SEC, M.T);
      if (state.t >= M.T) state.holdUntil = now + HOLD_SEC;
      render();
    }
    raf = requestAnimationFrame(tick);
  }
  function start() { last = null; if (!raf) raf = requestAnimationFrame(tick); }

  const ro = new ResizeObserver(() => render());
  ro.observe(inCv); ro.observe(rotCv);

  readColors();
  setup();
  syncInputs();
  syncButton();
  realEarth();
  render();
  start();

  window.addEventListener('DOMContentLoaded', () => {
    if (window.renderMathInElement) {
      renderMathInElement(document.body, {
        delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }],
        throwOnError: false
      });
    }
  });
})();
