// Interactive figure for "Instantaneous Axis (2): Rotating about Two Intersecting Axes".
// Shared by every language version; all user-visible text drawn here comes from
// the page's <script id="strings" type="application/json"> block.
//
// A wheel on an axle pivoted at O. The axis n̂ has tilt α from +z and turns about
// +z at ω2 (azimuth ψ = ω2 t); the wheel spins about n̂ at ω1 relative to that
// turning frame (spin angle χ = ω1 t). Hence Ω = ω1 n̂ + ω2 ẑ and v = Ω × r.
// The instantaneous axis is the line through O along Ω. It sweeps the space cone
// about ẑ and, in the body, the body cone about n̂; the body cone rolls on the space cone.
// With gravity (gyroscopic approximation L ≈ I1 ω1 n̂):
//   N = mgℓ ẑ × n̂ = dL/dt = I1 ω1 ω2 ẑ × n̂   ⇒   ω2 = K/ω1,  K = mgℓ/I1.
(() => {
  const K = 8;               // mgℓ/I1 in s⁻²
  const D = 0.9, RHO = 0.5, AXLE = 1.3;   // wheel centre along the axis, wheel radius, axle length
  const ARROW = 1.45;        // length of the longest of ω1, ω2, ω1+ω2
  const CONE = 1.55;         // generator length of the cones
  const VIEW = 1.95;         // world half-width shown

  const $ = id => document.getElementById(id);
  const STR = JSON.parse($('strings').textContent);
  const S = key => STR[key] ?? key;
  const num = (x, d) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d).replace('-', '−');
  const deg = x => `${num(x * 180 / Math.PI, 1)}°`;

  const cv = $('cv');
  const w1In = $('w1'), w2In = $('w2'), tiltIn = $('tilt'), speedIn = $('speed');
  const kinBtn = $('mode-kin'), gravBtn = $('mode-grav');
  const playBtn = $('play'), restartBtn = $('restart');
  const hChk = $('h'), coneChk = $('cones'), velChk = $('vel');

  // ---------- vectors ----------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => { const l = len(a); return l > 1e-12 ? scale(a, 1 / l) : [0, 0, 1]; };
  const Z = [0, 0, 1], O = [0, 0, 0];
  // rotate v about the unit vector k by angle t (Rodrigues)
  const turn = (v, k, t) => add(add(scale(v, Math.cos(t)), scale(cross(k, v), Math.sin(t))),
    scale(k, dotp(k, v) * (1 - Math.cos(t))));

  // ---------- state ----------
  const state = { t: 0, playing: true, mode: 'kin', az: 35 * Math.PI / 180, el: 18 * Math.PI / 180 };
  let par = null;
  function readPars() {
    const w1 = +w1In.value;
    const w2 = state.mode === 'grav' ? K / w1 : +w2In.value;
    const alpha = +tiltIn.value * Math.PI / 180;
    const big = Math.max(Math.abs(w1), Math.abs(w2), 1e-9);
    par = { w1, w2, alpha, speed: +speedIn.value };
    par.s = ARROW / Math.max(big, len(omegaSum(0)));
  }

  const axis = t => {
    const psi = par.w2 * t;
    return [Math.sin(par.alpha) * Math.cos(psi), Math.sin(par.alpha) * Math.sin(psi), Math.cos(par.alpha)];
  };
  // unit vectors across the axis: u in the vertical plane through the axis, e = n × u
  const across = t => {
    const psi = par.w2 * t, n = axis(t);
    const u = [Math.cos(par.alpha) * Math.cos(psi), Math.cos(par.alpha) * Math.sin(psi), -Math.sin(par.alpha)];
    return [u, cross(n, u)];
  };
  function omegaSum(t) {
    const psi = par.w2 * t;
    const n = [Math.sin(par.alpha) * Math.cos(psi), Math.sin(par.alpha) * Math.sin(psi), Math.cos(par.alpha)];
    return add(scale(n, par.w1), scale(Z, par.w2));
  }
  // a point of the wheel at radius r and body angle b
  function wheelPoint(t, r, b) {
    const n = axis(t), [u, e] = across(t), c = par.w1 * t + b;
    return add(scale(n, D), add(scale(u, r * Math.cos(c)), scale(e, r * Math.sin(c))));
  }

  // ---------- projection ----------
  const colors = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    for (const k of ['bg', 'surface', 'ink', 'muted', 'line', 'grid', 'axis', 'accent', 'b1', 'b2', 'warn', 'ext', 'bad', 'ok', 'chart-c2'])
      colors[k] = cs.getPropertyValue('--' + k).trim();
  }

  let view = null;
  function fitCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const k = (Math.min(w, h) / 2 - 10) / VIEW;
    const ca = Math.cos(state.az), sa = Math.sin(state.az), ce = Math.cos(state.el), se = Math.sin(state.el);
    const P = ([x, y, z]) => {
      const sx = -sa * x + ca * y;
      const sy = -se * (ca * x + sa * y) + ce * (z - 0.25);
      return [w / 2 + k * sx, h / 2 - k * sy];
    };
    view = { ctx, w, h, k, P };
    return view;
  }

  const font = px => `${px}px system-ui, sans-serif`;
  const mathFont = px => `italic ${px}px "Times New Roman", Times, serif`;

  function line(ctx, P, a, b, color, width = 1, dash = [], alpha = 1) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.globalAlpha = alpha; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke();
    ctx.restore();
  }

  function poly(ctx, P, pts, color, width = 1, dash = [], alpha = 1, fill = null, fillAlpha = 0) {
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => { const q = P(p); i ? ctx.lineTo(...q) : ctx.moveTo(...q); });
    if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.globalAlpha = fillAlpha; ctx.fill(); }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.globalAlpha = alpha;
    ctx.stroke();
    ctx.restore();
  }

  function arrow(ctx, P, from, vec, color, width = 2) {
    const [x0, y0] = P(from), [x1, y1] = P(add(from, vec));
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 2) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hd = Math.min(10, 0.45 * L);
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

  function dot(ctx, P, p, r, fill, stroke = null) {
    ctx.save();
    ctx.beginPath(); ctx.arc(...P(p), r, 0, 2 * Math.PI);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.restore();
  }

  // a label such as ω₁ or ω₁+ω₂: parts = [[text, subscript], ...]
  function label(ctx, P, p, parts, color, dx = 6, dy = -6) {
    ctx.save();
    ctx.fillStyle = color; ctx.textBaseline = 'alphabetic';
    let [x, y] = P(p); x += dx; y += dy;
    for (const [txt, sb] of parts) {
      ctx.font = mathFont(17); ctx.fillText(txt, x, y); x += ctx.measureText(txt).width;
      if (sb) { ctx.font = font(11); ctx.fillText(sb, x, y + 4); x += ctx.measureText(sb).width + 1; }
    }
    ctx.restore();
  }

  const ring = (centre, a, b, r, n = 64) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const c = 2 * Math.PI * i / n;
      return add(centre, add(scale(a, r * Math.cos(c)), scale(b, r * Math.sin(c))));
    });

  // ---------- frame ----------
  function render() {
    const { ctx, P } = fitCanvas();
    const t = state.t, n = axis(t), W = omegaSum(t), Wh = unit(W), s = par.s;

    // horizontal plane through O, and the vertical
    poly(ctx, P, ring(O, [1, 0, 0], [0, 1, 0], 1.6), colors.grid, 1, [], 0.9);
    line(ctx, P, [-1.6, 0, 0], [1.6, 0, 0], colors.line);
    line(ctx, P, [0, -1.6, 0], [0, 1.6, 0], colors.line);
    line(ctx, P, [0, 0, -1.2], [0, 0, 1.9], colors.axis, 1, [2, 4]);
    // the cone swept by the top's axis
    poly(ctx, P, ring([0, 0, Math.cos(par.alpha) * AXLE], [1, 0, 0], [0, 1, 0], Math.sin(par.alpha) * AXLE),
      colors.axis, 1, [2, 4], 0.7);

    // cones
    if (coneChk.checked && len(W) > 1e-9) {
      const g = scale(Wh, CONE);
      const gen0 = turn(g, Z, -par.w2 * t);                          // fixed in space
      const space = Array.from({ length: 65 }, (_, i) => turn(g, Z, 2 * Math.PI * i / 64));
      poly(ctx, P, space, colors.bad, 1.2, [], 0.8, colors.bad, 0.08);
      for (let i = 0; i < 8; i++) line(ctx, P, O, turn(gen0, Z, i * Math.PI / 4), colors.bad, 1, [], 0.45);
      const body = Array.from({ length: 65 }, (_, i) => turn(g, n, 2 * Math.PI * i / 64));
      poly(ctx, P, body, colors.warn, 1.2, [], 0.8, colors.warn, 0.08);
      for (let i = 0; i < 8; i++) line(ctx, P, O, turn(g, n, par.w1 * t + i * Math.PI / 4), colors.warn, 1, [], 0.45);
    }

    // instantaneous axis
    if (len(W) > 1e-9) line(ctx, P, scale(Wh, -VIEW), scale(Wh, VIEW), colors.warn, 1.2, [7, 5], 0.8);

    // the top: axle, wheel, spokes
    line(ctx, P, O, scale(n, AXLE), colors.muted, 4);
    const [u, e] = across(t), c = scale(n, D);
    poly(ctx, P, ring(c, u, e, RHO), colors.b2, 3, [], 1, colors.b2, 0.12);
    for (let i = 0; i < 6; i++) line(ctx, P, c, wheelPoint(t, RHO, i * Math.PI / 3), colors.b2, 1.2, [], 0.7);
    dot(ctx, P, wheelPoint(t, RHO, 0), 4.5, colors.b1, colors.bg);
    dot(ctx, P, O, 4, colors.ink);
    label(ctx, P, O, [['O', '']], colors.ink, -16, 14);

    // velocities of points of the rim
    if (velChk.checked && len(W) > 1e-9) {
      const pts = Array.from({ length: 12 }, (_, i) => wheelPoint(t, RHO, i * Math.PI / 6));
      pts.push(c);
      let vmax = 0;
      for (let i = 0; i < 36; i++) vmax = Math.max(vmax, len(cross(W, wheelPoint(t, RHO, i * Math.PI / 18))));
      const kv = 0.5 / vmax;
      for (const p of pts) arrow(ctx, P, p, scale(cross(W, p), kv), colors.accent, 1.4);
    }

    // the wheel's point at rest
    const cosg = dotp(Wh, n);
    let rest = null;
    if (len(W) > 1e-9 && Math.abs(cosg) > 1e-9) {
      const X = scale(Wh, D / cosg), r = len(sub(X, c));
      if (r <= RHO + 1e-9) rest = { X, r };
    }
    if (rest) { dot(ctx, P, rest.X, 6, colors.bad, colors.bg); label(ctx, P, rest.X, [['C', '']], colors.bad, 8, 14); }

    // gravity and torque
    if (state.mode === 'grav') {
      arrow(ctx, P, c, [0, 0, -0.6], colors.bad, 2.2);
      label(ctx, P, add(c, [0, 0, -0.6]), [['mg', '']], colors.bad, 6, 12);
      const N = cross(Z, n);                                    // direction of the torque, length sin α
      arrow(ctx, P, O, scale(N, 0.9), colors['chart-c2'], 2.4);
      label(ctx, P, scale(N, 0.9), [['N', '']], colors['chart-c2'], 6, 14);
      // the tip of ω1 moves the same way
      arrow(ctx, P, scale(n, par.w1 * s), scale(N, 0.45), colors['chart-c2'], 1.6);
    }

    // angular velocities and h1, h2
    const a1 = scale(n, par.w1 * s), a2 = scale(Z, par.w2 * s), aS = scale(W, s);
    line(ctx, P, a1, aS, colors.ext, 1, [2, 3], 0.7);
    line(ctx, P, a2, aS, colors.ext, 1, [2, 3], 0.7);
    if (hChk.checked) {
      const f1 = scale(n, dotp(aS, n)), f2 = [0, 0, aS[2]];
      line(ctx, P, n.map(x => -x * 0.4), scale(n, Math.max(AXLE, dotp(aS, n)) + 0.1), colors.ok, 1, [1, 3], 0.6);
      line(ctx, P, aS, f1, colors.ok, 2);
      line(ctx, P, aS, f2, colors.ok, 2);
      label(ctx, P, scale(add(aS, f1), 0.5), [['h', '1']], colors.ok, 4, 14);
      label(ctx, P, scale(add(aS, f2), 0.5), [['h', '2']], colors.ok, -6, -8);
    }
    arrow(ctx, P, O, a1, colors.ext, 2.2);
    arrow(ctx, P, O, a2, colors.ext, 2.2);
    arrow(ctx, P, O, aS, colors.warn, 2.6);
    label(ctx, P, a1, [['ω', '1']], colors.ext, 6, 4);
    label(ctx, P, a2, [['ω', '2']], colors.ext, -30, -4);
    label(ctx, P, aS, [['ω', '1'], ['+ω', '2']], colors.warn, 6, -6);

    // readings
    const Wm = len(W);
    const beta = Wm > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, Wh[2]))) : NaN;
    const gamma = Wm > 1e-9 ? Math.acos(Math.max(-1, Math.min(1, cosg))) : NaN;
    $('o-W').textContent = `${num(Wm, 2)} ${S('units')}`;
    $('o-beta').textContent = isFinite(beta) ? deg(beta) : '—';
    $('o-gamma').textContent = isFinite(gamma) ? deg(gamma) : '—';
    $('o-h1').textContent = isFinite(gamma) ? num(Math.abs(par.w1) * Math.sin(gamma), 3) : '—';
    $('o-h2').textContent = isFinite(beta) ? num(Math.abs(par.w2) * Math.sin(beta), 3) : '—';
    $('o-rest').textContent = rest ? S('yes').replace('{d}', num(rest.r, 2)) : S('no');
    const ratio = Math.abs(par.w2 / par.w1);
    const ro = $('o-ratio');
    if (state.mode === 'grav') {
      const ok = ratio < 0.2;
      ro.innerHTML = `${num(ratio, 3)} <span class="chip ${ok ? 'ok' : 'warn'}">${S(ok ? 'small' : 'large')}</span>`;
    } else {
      ro.textContent = isFinite(ratio) ? num(ratio, 3) : '—';
    }
  }

  // ---------- controls & animation ----------
  function syncButton() { playBtn.textContent = S(state.playing ? 'pause' : 'play'); }
  function syncOutputs() {
    $('w1-o').textContent = num(par.w1, 1);
    $('w2-o').textContent = num(par.w2, 2);
    $('tilt-o').textContent = `${tiltIn.value}°`;
    $('speed-o').textContent = `×${num(par.speed, 2)}`;
    kinBtn.setAttribute('aria-pressed', String(state.mode === 'kin'));
    gravBtn.setAttribute('aria-pressed', String(state.mode === 'grav'));
    w2In.disabled = state.mode === 'grav';
    if (state.mode === 'grav') w2In.value = String(Math.max(-6, Math.min(6, par.w2)));
    for (const b of document.querySelectorAll('.presets button')) {
      const on = b.dataset.mode === state.mode && +b.dataset.w1 === par.w1 && +b.dataset.tilt === +tiltIn.value &&
        (b.dataset.mode === 'grav' || +b.dataset.w2 === par.w2);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  function changed() { readPars(); syncOutputs(); render(); }
  function setMode(m) {
    state.mode = m;
    w1In.min = m === 'grav' ? '1' : '-24';      // with gravity the spin must not vanish
    if (+w1In.value < +w1In.min) w1In.value = w1In.min;
    changed();
  }

  w1In.addEventListener('input', changed);
  w2In.addEventListener('input', changed);
  tiltIn.addEventListener('input', changed);
  speedIn.addEventListener('input', changed);
  kinBtn.addEventListener('click', () => setMode('kin'));
  gravBtn.addEventListener('click', () => setMode('grav'));
  for (const b of document.querySelectorAll('.presets button')) {
    b.addEventListener('click', () => {
      state.mode = b.dataset.mode;
      w1In.min = state.mode === 'grav' ? '1' : '-24';
      w1In.value = b.dataset.w1; tiltIn.value = b.dataset.tilt;
      if (b.dataset.w2 !== undefined) w2In.value = b.dataset.w2;
      if (b.dataset.cones) coneChk.checked = true;
      state.t = 0;
      changed();
    });
  }
  for (const c of [hChk, coneChk, velChk]) c.addEventListener('change', render);
  playBtn.addEventListener('click', () => {
    state.playing = !state.playing; syncButton();
    if (state.playing) start();
  });
  restartBtn.addEventListener('click', () => { state.t = 0; render(); });

  // drag to turn the view
  let drag = null;
  cv.addEventListener('pointerdown', ev => {
    drag = { x: ev.clientX, y: ev.clientY, az: state.az, el: state.el };
    cv.setPointerCapture(ev.pointerId); cv.classList.add('dragging');
  });
  cv.addEventListener('pointermove', ev => {
    if (!drag) return;
    state.az = drag.az - (ev.clientX - drag.x) * 0.01;
    state.el = Math.max(-1.4, Math.min(1.4, drag.el + (ev.clientY - drag.y) * 0.01));
    render();
  });
  const endDrag = () => { drag = null; cv.classList.remove('dragging'); };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  let last = null, raf = 0;
  function tick(ms) {
    if (!state.playing) { raf = 0; last = null; return; }
    const now = ms / 1000;
    const dt = last === null ? 0 : Math.min(now - last, 0.1);
    last = now;
    state.t += dt * par.speed;
    render();
    raf = requestAnimationFrame(tick);
  }
  function start() { last = null; if (!raf) raf = requestAnimationFrame(tick); }

  new ResizeObserver(() => render()).observe(cv);

  readColors();
  readPars();
  syncOutputs();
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
