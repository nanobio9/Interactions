// Interactive figure for "Instantaneous Axis (1): Rotating about Two Parallel Axes".
// Shared by every language version; all user-visible text drawn here comes from
// the page's <script id="strings" type="application/json"> block.
//
// Subscript 1 = the body's own axis, 2 = the axis that carries it (as in Part 2).
// The arm O2O1 (length R = 1) turns about the fixed axis O2 (the origin) at ω2;
// the disk S turns about its axle O1 at ω1 relative to the arm, so in the fixed frame
//   θ = ω2 t   (arm),   φ = Ω t with Ω = ω1 + ω2   (a line fixed in the disk).
// A point of the disk with body coordinates p (relative to the axle) is at
//   x = R e(θ) + Rot(φ) p,     v = R ω2 e⊥(θ) + Ω ẑ × (x − axle).
// The instantaneous centre: C = (R + r_C) e(θ), r_C = −R ω2 / Ω, and v = Ω ẑ × (x − C).
// Fixed centrode: circle |R + r_C| about O2.  Body centrode: circle |r_C| about O1,
// carried by the disk; it rolls on the fixed one.
(() => {
  const R = 1;
  const TRAIL = 40;          // s of path of P drawn behind it
  const EPS = 1e-9;
  const SPAN_MAX = 6;       // largest half-size of the picture, in units of R

  const $ = id => document.getElementById(id);
  const STR = JSON.parse($('strings').textContent);
  const S = key => STR[key] ?? key;
  const num = (x, d) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d).replace('-', '−');

  const cv = $('cv');
  const w1In = $('w1'), w2In = $('w2'), aIn = $('a');
  const playBtn = $('play'), restartBtn = $('restart');
  const traceChk = $('trace'), centChk = $('centrodes'), velChk = $('vel');

  const e = t => [Math.cos(t), Math.sin(t)];
  const rot = ([x, y], t) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const scale = (a, s) => [a[0] * s, a[1] * s];
  const perp = ([x, y]) => [-y, x];
  const len = a => Math.hypot(a[0], a[1]);

  // ---------- state ----------
  const state = { t: 0, playing: true, pb: [0.8, 0] };   // pb: P in disk coordinates
  let par = null;
  function readPars() {
    const w1 = +w1In.value, w2 = +w2In.value, a = +aIn.value, W = w1 + w2;   // w1 disk, w2 arm
    const still = Math.abs(W) < EPS;
    const rc = still ? Infinity : -R * w2 / W;
    // everything moves on circles about O2, so the picture is fitted to the largest of
    // them: the disk's rim, the circle of P, and the two centrodes (R + |r_C| covers both);
    // capped at SPAN_MAX, beyond which an arrow on the edge points to C
    const span = 1.08 * Math.min(SPAN_MAX, Math.max(R + a, R + len(state.pb), still ? 0 : R + Math.abs(rc)));
    // velocity arrows: the fastest point of the disk gets 0.3·span
    const vmax = still ? R * Math.abs(w2) : Math.abs(W) * (Math.abs(rc) + Math.max(a, len(state.pb)));
    par = { w1, w2, a, W, still, rc, span, kv: vmax > EPS ? 0.3 * span / vmax : 0 };
  }

  const theta = t => par.w2 * t;
  const phi = t => par.W * t;
  const axleAt = t => scale(e(theta(t)), R);
  const place = (p, t) => add(axleAt(t), rot(p, phi(t)));
  const velAt = (x, t) => add(scale(perp(e(theta(t))), R * par.w2), scale(perp(sub(x, axleAt(t))), par.W));

  // ---------- drawing ----------
  const colors = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    for (const k of ['bg', 'surface', 'ink', 'muted', 'line', 'grid', 'axis', 'accent', 'b1', 'b2', 'warn', 'ext', 'bad', 'ok', 'chart-c4'])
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
    const k = (Math.min(w, h) / 2 - 10) / par.span;
    const P = ([x, y]) => [w / 2 + k * x, h / 2 - k * y];
    const unP = ([sx, sy]) => [(sx - w / 2) / k, -(sy - h / 2) / k];
    view = { ctx, w, h, k, P, unP };
    return view;
  }

  const font = px => `${px}px system-ui, sans-serif`;
  const mathFont = px => `italic ${px}px "Times New Roman", Times, serif`;

  function arrow(ctx, P, from, vec, color, width = 1.8) {
    const [x0, y0] = P(from), [x1, y1] = P(add(from, vec));
    const L = Math.hypot(x1 - x0, y1 - y0);
    if (L < 2) return;
    const ux = (x1 - x0) / L, uy = (y1 - y0) / L, hd = Math.min(8, 0.45 * L);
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

  function circle(ctx, P, k, c, r, stroke, width = 1.2, dash = [], fill = null) {
    ctx.save();
    ctx.beginPath(); ctx.arc(...P(c), Math.abs(r) * k, 0, 2 * Math.PI);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.stroke(); }
    ctx.restore();
  }

  function dot(ctx, P, p, r, fill, stroke = null) {
    ctx.save();
    ctx.beginPath(); ctx.arc(...P(p), r, 0, 2 * Math.PI);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.restore();
  }

  function label(ctx, P, p, text, color, dx = 8, dy = -8, sub = '') {
    ctx.save();
    ctx.fillStyle = color; ctx.font = mathFont(17); ctx.textBaseline = 'alphabetic';
    const [x, y] = P(p);
    ctx.fillText(text, x + dx, y + dy);
    if (sub) {
      const w = ctx.measureText(text).width;
      ctx.font = font(11); ctx.fillText(sub, x + dx + w, y + dy + 4);
    }
    ctx.restore();
  }

  // when C lies outside the picture: an arrow on the edge pointing to it, with its distance
  function offscreen(ctx, P, C) {
    const { w, h } = view, m = 22;
    const [x, y] = P(C), cx = w / 2, cy = h / 2;
    if (x >= m && x <= w - m && y >= m && y <= h - m) return;
    const dx = x - cx, dy = y - cy;
    const f = Math.min((w / 2 - m) / Math.abs(dx || EPS), (h / 2 - m) / Math.abs(dy || EPS));
    const ex = cx + dx * f, ey = cy + dy * f, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    ctx.save();
    ctx.fillStyle = colors.bad;
    ctx.beginPath();
    ctx.moveTo(ex + ux * 10, ey + uy * 10);
    ctx.lineTo(ex - ux * 6 - uy * 7, ey - uy * 6 + ux * 7);
    ctx.lineTo(ex - ux * 6 + uy * 7, ey - uy * 6 - ux * 7);
    ctx.closePath(); ctx.fill();
    ctx.font = mathFont(15);
    ctx.textAlign = ux > 0.3 ? 'right' : ux < -0.3 ? 'left' : 'center';
    ctx.textBaseline = uy > 0.3 ? 'bottom' : uy < -0.3 ? 'top' : 'middle';
    ctx.fillText(`C: ${num(Math.abs(R + par.rc), 1)} R`, ex - ux * 14, ey - uy * 14);
    ctx.restore();
  }

  function render() {
    const { ctx, k, P } = fitCanvas();
    const t = state.t, th = theta(t), ph = phi(t);
    const PIVOT = [0, 0], AXLE = axleAt(t);

    // faint fixed line through the pivot O2
    ctx.save();
    ctx.strokeStyle = colors.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(...P([-par.span, 0])); ctx.lineTo(...P([par.span, 0])); ctx.stroke();
    ctx.restore();

    // the disk, with spokes that turn with it
    circle(ctx, P, k, AXLE, par.a, colors.ok, 1.5, [], colors.grid);
    ctx.save();
    ctx.strokeStyle = colors.ok; ctx.globalAlpha = 0.45; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      const d = rot([par.a, 0], ph + i * Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(...P(sub(AXLE, d))); ctx.lineTo(...P(add(AXLE, d))); ctx.stroke();
    }
    ctx.restore();

    // the arm
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = colors.ext; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(...P(PIVOT)); ctx.lineTo(...P(AXLE)); ctx.stroke();
    ctx.strokeStyle = colors.bg; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(...P(PIVOT)); ctx.lineTo(...P(AXLE)); ctx.stroke();
    ctx.restore();
    dot(ctx, P, PIVOT, 5, colors.b2, colors.bg);
    dot(ctx, P, AXLE, 5, colors.b2, colors.bg);
    label(ctx, P, PIVOT, 'O', colors.ink, -10, 24, '2');
    label(ctx, P, AXLE, 'O', colors.ink, -10, 24, '1');

    // centrodes and C
    let C = null;
    if (!par.still) {
      C = scale(e(th), R + par.rc);
      if (centChk.checked) {
        circle(ctx, P, k, PIVOT, R + par.rc, colors.bad, 1.3, [3, 4]);
        circle(ctx, P, k, AXLE, par.rc, colors.warn, 1.3, [6, 4]);
        // ticks fixed in the disk, so that the rolling shows
        for (let i = 0; i < 12; i++) {
          const m = place(rot([Math.abs(par.rc), 0], i * Math.PI / 6), t);
          dot(ctx, P, m, 2.2, colors.warn);
        }
        // ticks fixed in the plane on the fixed centrode
        for (let i = 0; i < 12; i++) dot(ctx, P, scale(e(i * Math.PI / 6), Math.abs(R + par.rc)), 2.2, colors.bad);
      }
    }

    // path of P
    const Pp = place(state.pb, t);
    if (traceChk.checked) {
      const t0 = Math.max(0, t - TRAIL), n = Math.max(2, Math.ceil((t - t0) * 40));
      ctx.save();
      ctx.strokeStyle = colors.b1; ctx.globalAlpha = 0.85; ctx.lineWidth = 1.3; ctx.setLineDash([2, 3]);
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const q = P(place(state.pb, t0 + (t - t0) * i / n));
        i ? ctx.lineTo(...q) : ctx.moveTo(...q);
      }
      ctx.stroke();
      ctx.restore();
    }

    // velocities: sample points of the disk, then P
    if (velChk.checked) {
      const samples = [[0, 0]];
      for (let i = 0; i < 6; i++) samples.push(rot([par.a / 2, 0], i * Math.PI / 3 + Math.PI / 6));
      for (let i = 0; i < 12; i++) samples.push(rot([par.a, 0], i * Math.PI / 6));
      for (const s of samples) {
        const x = place(s, t);
        arrow(ctx, P, x, scale(velAt(x, t), par.kv), colors.accent, 1.3);
      }
    }
    if (C) {
      ctx.save();
      ctx.strokeStyle = colors.bad; ctx.globalAlpha = 0.7; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(...P(C)); ctx.lineTo(...P(Pp)); ctx.stroke();
      ctx.restore();
    }
    arrow(ctx, P, Pp, scale(velAt(Pp, t), par.kv), colors.accent, 2.4);
    dot(ctx, P, Pp, 5.5, colors.b1, colors.bg);
    label(ctx, P, Pp, 'P', colors.b1, 8, -8);
    if (C) {
      dot(ctx, P, C, 6, colors.bad, colors.bg);
      label(ctx, P, C, 'C', colors.bad, 8, -10);
      offscreen(ctx, P, C);
    }
    label(ctx, P, add(AXLE, rot([par.a, 0], Math.PI / 4)), 'S', colors.ok, 4, -2);

    // readings
    const vp = len(velAt(Pp, t));
    $('o-W').textContent = `${num(par.W, 2)} ${S('units')}`;
    if (par.still) {
      $('o-rc').textContent = S('infinity');
      $('o-oc').textContent = S('infinity');
      $('o-cp').textContent = S('translation');
      $('o-ac').textContent = '—';
    } else {
      $('o-rc').textContent = num(par.rc, 3);
      $('o-oc').textContent = num(R + par.rc, 3);
      $('o-cp').textContent = num(Math.abs(par.W) * len(sub(Pp, C)), 3);
      $('o-ac').textContent = num(Math.abs(R * par.w1 * par.w2), 3);
    }
    $('o-vp').textContent = num(vp, 3);
  }

  // ---------- controls & animation ----------
  function syncButton() { playBtn.textContent = S(state.playing ? 'pause' : 'play'); }
  function syncOutputs() {
    $('w1-o').textContent = num(+w1In.value, 2);
    $('w2-o').textContent = num(+w2In.value, 2);
    $('a-o').textContent = num(+aIn.value, 2);
    for (const b of document.querySelectorAll('.presets button')) {
      const on = +b.dataset.w1 === +w1In.value && +b.dataset.w2 === +w2In.value && +b.dataset.a === +aIn.value;
      b.setAttribute('aria-pressed', String(on));
    }
  }
  function changed() { readPars(); syncOutputs(); render(); }

  w1In.addEventListener('input', changed);
  w2In.addEventListener('input', changed);
  aIn.addEventListener('input', () => { state.pb = [+aIn.value, 0]; state.t = 0; changed(); });
  for (const b of document.querySelectorAll('.presets button')) {
    b.addEventListener('click', () => {
      w1In.value = b.dataset.w1; w2In.value = b.dataset.w2; aIn.value = b.dataset.a;
      state.pb = [+aIn.value, 0]; state.t = 0;
      changed();
    });
  }
  for (const c of [traceChk, centChk, velChk]) c.addEventListener('change', render);
  playBtn.addEventListener('click', () => {
    state.playing = !state.playing; syncButton();
    if (state.playing) start();
  });
  restartBtn.addEventListener('click', () => { state.t = 0; render(); });

  // choose P by clicking or dragging on the picture
  let dragging = false;
  function pick(ev) {
    if (!view) return;
    const r = cv.getBoundingClientRect();
    let x = view.unP([ev.clientX - r.left, ev.clientY - r.top]);
    state.pb = rot(sub(x, axleAt(state.t)), -phi(state.t));
    render();
  }
  cv.addEventListener('pointerdown', ev => { dragging = true; cv.setPointerCapture(ev.pointerId); pick(ev); });
  cv.addEventListener('pointermove', ev => { if (dragging) pick(ev); });
  // the scale is refitted when the point is released, not while dragging
  const drop = () => { if (dragging) { dragging = false; readPars(); render(); } };
  cv.addEventListener('pointerup', drop);
  cv.addEventListener('pointercancel', drop);

  let last = null, raf = 0;
  function tick(ms) {
    if (!state.playing) { raf = 0; last = null; return; }
    const now = ms / 1000;
    const dt = last === null ? 0 : Math.min(now - last, 0.1);
    last = now;
    state.t += dt;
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
