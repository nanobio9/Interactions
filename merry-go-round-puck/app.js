// Interactive figure for "A Puck on a Merry-Go-Round: Centrifugal and Coriolis Forces".
// Shared by every language version; all user-visible text drawn here comes from
// the page's <script id="strings" type="application/json"> block.
//
// Thornton & Marion, Section 10.3, Example 10.2 and Figure 10-4.
// Units as in the book: R = 1 m, ω = 1 rad/s (counterclockwise, out of the page).
// The puck starts at r0 = (−0.5, 0) with velocity v0 (direction θ) measured on
// the merry-go-round.  No real force acts in the plane, so in the fixed frame
// it moves in a straight line with   v_f = v_r(0) + ω × r0     (10.17, V = 0)
//   r_f(t) = r0 + v_f t,        r_rot(t) = Rot(−ωt) r_f(t)
//   v_r = Rot(−ωt) v_f − ω × r_rot
// and on the merry-go-round (10.26):
//   centrifugal  −ω × (ω × r) = ω² r,      Coriolis  −2 ω × v_r.
// It leaves the disk when |r_f| = R (exit time T, in closed form).
(() => {
  const W = 1, R = 1, R0 = [-0.5, 0];
  const T_MAX = 40;          // s; cases that never leave (or leave very late) loop after this
  const HOLD_END = 1.2;      // s of real time the final state is held before looping
  const ARROW = 0.28;        // disk radii per (m/s²) for the force arrows
  const VEL = 0.28;          // disk radii per (m/s) for the velocity arrow

  const PRESETS = {
    a: [1.5, 90], b: [0.8, 90], c: [0.45, 90], d: [0.328, 90],
    e: [0.47, 45], f: [0.283, 45], p4: [0.5, 90],
  };

  const $ = id => document.getElementById(id);
  const STR = JSON.parse($('strings').textContent);
  const S = key => STR[key] ?? key;
  const num = (x, d) => x.toFixed(d).replace('-', '−');

  const fixedCv = $('fixed-canvas'), rotCv = $('rot-canvas');
  const v0In = $('v0'), v0Out = $('v0-o'), dirIn = $('dir'), dirOut = $('dir-o');
  const tIn = $('time'), tOut = $('time-o');
  const playBtn = $('play'), restartBtn = $('restart');
  const inkChk = $('ink'), arrowChk = $('arrows');

  const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const cross = ([x, y]) => [-W * y, W * x];          // ω × (x, y) with ω along +z
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const scale = (a, s) => [a[0] * s, a[1] * s];
  const len = a => Math.hypot(a[0], a[1]);

  // ---------- the motion for the current initial velocity ----------
  let M = null;
  function setup() {
    const v0 = +v0In.value, th = +dirIn.value * Math.PI / 180;
    const vr0 = [v0 * Math.cos(th), v0 * Math.sin(th)];
    const vf = add(vr0, cross(R0));
    const vv = vf[0] ** 2 + vf[1] ** 2, rv = R0[0] * vf[0] + R0[1] * vf[1];
    const rr = R0[0] ** 2 + R0[1] ** 2;
    const T = vv < 1e-12 ? Infinity : (-rv + Math.sqrt(rv * rv + vv * (R * R - rr))) / vv;
    const tEnd = Math.min(T, T_MAX);
    const n = Math.max(200, Math.ceil(tEnd * 60));
    const pathRot = [];
    for (let i = 0; i <= n; i++) pathRot.push(posRot(vf, tEnd * i / n));
    M = { v0, vf, T, tEnd, n, pathRot };
    tIn.max = String(tEnd);
    tIn.step = '0.01';
  }
  const posFixed = (vf, t) => add(R0, scale(vf, t));
  const posRot = (vf, t) => rot(posFixed(vf, t), -W * t);
  function kinematics(t) {
    const rf = posFixed(M.vf, t), r = rot(rf, -W * t);
    const vr = add(rot(M.vf, -W * t), scale(cross(r), -1));
    const acf = scale(r, W * W);                       // −ω × (ω × r) in the plane
    const acor = scale(cross(vr), -2);                 // −2 ω × v_r
    return { rf, r, vr, acf, acor, anet: add(acf, acor) };
  }

  // ---------- drawing ----------
  let colors = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    for (const k of ['bg', 'surface', 'ink', 'muted', 'line', 'grid', 'axis', 'accent', 'b1', 'b2', 'warn', 'ext', 'chart-c2', 'chart-c4'])
      colors[k] = cs.getPropertyValue('--' + k).trim();
  }

  function fitCanvas(cv) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const k = (Math.min(w, h) / 2 - 14) / (1.18 * R);
    const P = ([x, y]) => [w / 2 + k * x, h / 2 - k * y];
    return { ctx, w, h, k, P };
  }

  const font = px => `${px}px system-ui, sans-serif`;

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

  // the merry-go-round turned through angle a: disk, spokes, launch point, rotation sense
  function disk(ctx, P, k, a) {
    const [cx, cy] = P([0, 0]);
    ctx.save();
    ctx.fillStyle = colors.bg; ctx.strokeStyle = colors.axis; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, k * R, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = colors.grid; ctx.lineWidth = 1; ctx.setLineDash([3, 5]);
    for (let i = 0; i < 4; i++) {
      const e = rot([R, 0], a + i * Math.PI / 4);
      ctx.beginPath(); ctx.moveTo(...P(scale(e, -1))); ctx.lineTo(...P(e)); ctx.stroke();
    }
    ctx.setLineDash([]);
    // a fixed mark on the rim, so the turning shows
    const m = rot([R, 0], a + Math.PI / 2);
    ctx.fillStyle = colors.axis;
    ctx.beginPath(); ctx.arc(...P(m), 4, 0, 2 * Math.PI); ctx.fill();
    // launch point, carried by the disk
    ctx.strokeStyle = colors.muted; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(...P(rot(R0, a)), 5, 0, 2 * Math.PI); ctx.stroke();
    // centre
    ctx.fillStyle = colors.muted;
    ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }

  // sense of rotation: a curved arrow outside the rim, top right
  function spinMark(ctx, P, k, label) {
    const [cx, cy] = P([0, 0]), r = k * R * 1.1;
    const a0 = -Math.PI * 0.30, a1 = -Math.PI * 0.12;
    ctx.save();
    ctx.strokeStyle = colors.muted; ctx.fillStyle = colors.muted; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, r, a1, a0, true); ctx.stroke();
    const hx = cx + r * Math.cos(a0), hy = cy + r * Math.sin(a0);
    const tx = Math.sin(a0), ty = -Math.cos(a0);       // tangent in the counterclockwise sense
    ctx.beginPath();
    ctx.moveTo(hx - tx * 8, hy - ty * 8);
    ctx.lineTo(hx + ty * 4, hy - tx * 4);
    ctx.lineTo(hx - ty * 4, hy + tx * 4);
    ctx.closePath(); ctx.fill();
    ctx.font = font(12); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, cx + r * Math.cos(a1) + 6, cy + r * Math.sin(a1));
    ctx.restore();
  }

  function polyline(ctx, P, pts, color, width, alpha = 1, dash = []) {
    if (pts.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.setLineDash(dash);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => { const [x, y] = P(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
    ctx.restore();
  }

  function puck(ctx, P, p) {
    ctx.save();
    ctx.fillStyle = colors.warn; ctx.strokeStyle = colors.bg; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(...P(p), 6, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function title(ctx, text) {
    ctx.save();
    ctx.fillStyle = colors.muted; ctx.font = font(12); ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(text, 8, 8);
    ctx.restore();
  }

  // index of the last path sample at or before t
  const upto = t => Math.min(M.n, Math.floor(t / M.tEnd * M.n + 1e-9));

  function render() {
    const t = state.t, kin = kinematics(t);

    // fixed frame
    {
      const { ctx, k, P } = fitCanvas(fixedCv);
      disk(ctx, P, k, W * t);
      spinMark(ctx, P, k, 'ω');
      if (inkChk.checked) {
        const ink = M.pathRot.slice(0, upto(t) + 1).map(p => rot(p, W * t));
        ink.push(kin.rf);
        polyline(ctx, P, ink, colors['chart-c4'], 2, 0.9);
      }
      const end = posFixed(M.vf, M.tEnd);
      polyline(ctx, P, [R0, end], colors.warn, 1.2, 0.35, [4, 5]);
      polyline(ctx, P, [R0, kin.rf], colors.warn, 2.4);
      if (arrowChk.checked) arrow(ctx, P, kin.rf, scale(M.vf, VEL), colors.accent, 1.6);
      puck(ctx, P, kin.rf);
      title(ctx, S('fixedTitle'));
    }

    // rotating frame
    {
      const { ctx, k, P } = fitCanvas(rotCv);
      disk(ctx, P, k, 0);
      const i = upto(t);
      polyline(ctx, P, M.pathRot, colors.warn, 1.2, 0.35, [4, 5]);
      polyline(ctx, P, [...M.pathRot.slice(0, i + 1), kin.r], colors.warn, 2.4);
      if (arrowChk.checked) {
        arrow(ctx, P, kin.r, scale(kin.vr, VEL), colors.accent, 1.6);
        arrow(ctx, P, kin.r, scale(kin.acf, ARROW), colors.b1);
        arrow(ctx, P, kin.r, scale(kin.acor, ARROW), colors['chart-c2']);
        arrow(ctx, P, kin.r, scale(kin.anet, ARROW), colors.ext, 1.6);
      }
      puck(ctx, P, kin.r);
      title(ctx, S('rotTitle'));
    }

    // readouts
    tOut.textContent = num(t, 2);
    tIn.value = String(t);
    $('o-t').textContent = `${num(t, 2)} s`;
    $('o-vf').textContent = `${num(len(M.vf), 3)} m/s`;
    $('o-T').textContent = isFinite(M.T) ? `${num(M.T, 2)} s` : S('never');
    $('o-acf').textContent = `${num(len(kin.acf), 3)} m/s²`;
    $('o-acor').textContent = `${num(len(kin.acor), 3)} m/s²`;
    $('o-anet').textContent = `${num(len(kin.anet), 3)} m/s²`;
    const ratio = len(kin.acf) > 1e-9 ? len(kin.acor) / len(kin.acf) : NaN;
    $('o-ratio').textContent = isFinite(ratio) ? num(ratio, 3) : '—';
  }

  // ---------- controls & animation ----------
  const state = { t: 0, playing: true, holdUntil: 0 };
  function syncButton() { playBtn.textContent = S(state.playing ? 'pause' : 'play'); }
  function syncInputs() {
    v0Out.textContent = num(+v0In.value, 3);
    dirOut.textContent = `${dirIn.value}°`;
    for (const row of document.querySelectorAll('[data-preset]')) {
      const [v, d] = PRESETS[row.dataset.preset];
      const on = Math.abs(v - v0In.value) < 1e-9 && +d === +dirIn.value;
      row.querySelectorAll('td').forEach(td => td.classList.toggle('cur', on));
      row.setAttribute('aria-pressed', String(on));
    }
  }
  function restart() {
    state.t = 0; state.holdUntil = 0;
    if (!state.playing) { state.playing = true; syncButton(); start(); }
  }
  function changed() { setup(); syncInputs(); restart(); render(); }

  v0In.addEventListener('input', changed);
  dirIn.addEventListener('input', changed);
  for (const row of document.querySelectorAll('[data-preset]')) {
    const pick = () => {
      const [v, d] = PRESETS[row.dataset.preset];
      v0In.value = String(v); dirIn.value = String(d);
      changed();
    };
    row.addEventListener('click', pick);
    row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  }
  inkChk.addEventListener('change', render);
  arrowChk.addEventListener('change', render);
  playBtn.addEventListener('click', () => {
    state.playing = !state.playing;
    if (state.playing && state.t >= M.tEnd) state.t = 0;
    syncButton();
    if (state.playing) start();
  });
  restartBtn.addEventListener('click', () => { restart(); render(); });
  tIn.addEventListener('input', () => {
    state.t = Math.min(+tIn.value, M.tEnd); state.holdUntil = 0;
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
      state.t = Math.min(state.t + dt, M.tEnd);       // ω = 1 rad/s: one second per second
      if (state.t >= M.tEnd) state.holdUntil = now + HOLD_END;
      render();
    }
    raf = requestAnimationFrame(tick);
  }
  function start() { last = null; if (!raf) raf = requestAnimationFrame(tick); }

  const ro = new ResizeObserver(() => render());
  ro.observe(fixedCv); ro.observe(rotCv);

  readColors();
  setup();
  syncInputs();
  syncButton();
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
