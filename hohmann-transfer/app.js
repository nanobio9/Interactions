// Interactive figure for "Orbital Dynamics — Hohmann Transfer".
// Shared by every language version; all user-visible text comes from the
// page's <script id="strings" type="application/json"> block.
//
// Earth–Mars round trip on Hohmann ellipses, circular coplanar orbits
// (Thornton & Marion, Section 8.8, Example 8.5, Figure 8-11a):
//   a_t = (r1 + r2)/2,  T_t = π √(a_t³/GM)   (half the transfer period)
//   v1 = √(GM/r1),  v_t1 = √(2GM r2 / (r1 (r1+r2)))   Δv1 = v_t1 − v1
//   v2 = √(GM/r2),  v_t2 = √(2GM r1 / (r2 (r1+r2)))   Δv2 = v2 − v_t2
// The return legs reverse these burns (the spacecraft slows down).
// Phase φ = θ_Mars − θ_Earth needed at launch:  φ_out = 180° − ω_M T_t
// and at the departure from Mars:               φ_ret = ω_E T_t − 180°.
// φ decreases at ω_E − ω_M, so the stay on Mars is the time for φ to go from
// its value on arrival down to φ_ret.  Launch windows repeat every synodic
// period S; the round trip takes longer than S, so the cycle shown is 2S.
(() => {
  // ---------- physics (SI, then days and degrees) ----------
  const AU = 1.496e11, GM = 1.327e20, DAY = 86400;
  const R1 = 1, R2 = 1.524;                     // orbit radii in AU
  const r1 = R1 * AU, r2 = R2 * AU, at = (r1 + r2) / 2;
  const ECC = (r2 - r1) / (r2 + r1);
  const A = (R1 + R2) / 2, B = A * Math.sqrt(1 - ECC * ECC);   // transfer ellipse in AU

  const TT = Math.PI * Math.sqrt(at ** 3 / GM) / DAY;
  const TE = 2 * Math.PI * Math.sqrt(r1 ** 3 / GM) / DAY;
  const TM = 2 * Math.PI * Math.sqrt(r2 ** 3 / GM) / DAY;
  const WE = 360 / TE, WM = 360 / TM;           // degrees per day
  const SYN = 1 / (1 / TE - 1 / TM);
  const LOOP = 2 * SYN;

  const mod360 = x => ((x % 360) + 360) % 360;
  const PHI_OUT = 180 - WM * TT;
  const PHI_RET = mod360(WE * TT - 180);
  const WAIT = mod360(PHI_OUT - (WE - WM) * TT - PHI_RET) / (WE - WM);

  const T2 = TT, T3 = TT + WAIT, T4 = 2 * TT + WAIT;   // burns 2–4 (burn 1 at t = 0)

  const v1 = Math.sqrt(GM / r1), vt1 = Math.sqrt(2 * GM * r2 / (r1 * (r1 + r2)));
  const v2 = Math.sqrt(GM / r2), vt2 = Math.sqrt(2 * GM * r1 / (r2 * (r1 + r2)));
  const DV1 = (vt1 - v1) / 1000, DV2 = (v2 - vt2) / 1000;   // km/s
  const BURNS = [
    { day: 0,  dv: +DV1 }, { day: T2, dv: +DV2 },
    { day: T3, dv: -DV2 }, { day: T4, dv: -DV1 }
  ];

  // ---------- animation settings ----------
  const DAYS_PER_SEC = 20;
  const HOLD = { start: 1.0, burn: 0.8, mars: 1.5, end: 2.0 };   // seconds
  const WINDOW = 60;         // days before a departure during which the phase angle is drawn
  const NOTICE = 40;         // days a burn label stays on the canvas
  const RING_SEC = 1.8;      // duration of the expanding burn ring
  const PLANET_TAIL = 40;    // days of planet trail

  const $ = id => document.getElementById(id);
  const STR = JSON.parse($('strings').textContent);
  const S = key => STR[key] ?? key;
  const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  const num = (x, d) => x.toFixed(d).replace('-', '−');

  const cv = $('hohmann-plot'), dayIn = $('day'), dayOut = $('day-o');
  const playBtn = $('play'), restartBtn = $('restart'), phaseOut = $('phase');
  dayIn.max = String(Math.floor(LOOP));

  // The motion is the content, so the page starts playing; Pause stops it (WCAG 2.2.2).
  const state = { t: 0, loop: 0, playing: true, holdUntil: 0, holdThen: null, rings: [] };

  const earth0 = () => mod360(state.loop * WE * LOOP);   // Earth's angle at this cycle's launch
  const earthAng = t => earth0() + WE * t;
  const marsAng = t => earth0() + PHI_OUT + WM * t;

  // position on a transfer ellipse whose perihelion points along `peri` (deg), τ days after perihelion
  function onEllipse(tau, peri) {
    const M = Math.PI * tau / TT;
    let E = M;
    for (let i = 0; i < 50; i++) {
      const d = (E - ECC * Math.sin(E) - M) / (1 - ECC * Math.cos(E));
      E -= d;
      if (Math.abs(d) < 1e-12) break;
    }
    const x = A * (Math.cos(E) - ECC), y = B * Math.sin(E), p = peri * Math.PI / 180;
    return [x * Math.cos(p) - y * Math.sin(p), x * Math.sin(p) + y * Math.cos(p)];
  }
  const polar = (r, deg) => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];
  const periOut = () => earth0();
  const periRet = () => marsAng(T3) + 180;

  function craftPos(t) {
    if (t <= T2) return onEllipse(t, periOut());
    if (t <= T3) return polar(R2, marsAng(t));
    if (t <= T4) return onEllipse(TT + (t - T3), periRet());   // aphelion → perihelion
    return polar(R1, earthAng(t));
  }

  function phaseName(t) {
    if (t < T2) return 'phaseOut';
    if (t < T3) return 'phaseMars';
    if (t < T4) return 'phaseRet';
    return t < LOOP - WINDOW ? 'phaseEarth' : 'phaseWindow';
  }

  // ---------- drawing ----------
  let colors = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    for (const k of ['bg', 'ink', 'muted', 'grid', 'axis', 'accent', 'b1', 'chart-c2', 'warn', 'ext'])
      colors[k] = cs.getPropertyValue('--' + k).trim();
  }

  function fitCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function render(now = performance.now() / 1000) {
    const { ctx, w, h } = fitCanvas();
    const t = state.t;
    const cx = w / 2, cy = h / 2 + 8;
    const k = (Math.min(w, h) / 2 - 34) / R2;
    const P = ([x, y]) => [cx + k * x, cy - k * y];
    const font = px => `${px}px system-ui, sans-serif`;
    const EARTH = colors.b1, MARS = colors['chart-c2'], CRAFT = colors.warn;

    // planetary orbits
    ctx.save();
    ctx.setLineDash([4, 6]); ctx.lineWidth = 1.2;
    ctx.strokeStyle = EARTH; ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.arc(cx, cy, k * R1, 0, 2 * Math.PI); ctx.stroke();
    ctx.strokeStyle = MARS;
    ctx.beginPath(); ctx.arc(cx, cy, k * R2, 0, 2 * Math.PI); ctx.stroke();
    ctx.restore();

    // transfer ellipses: the one in use is brighter
    const ellipse = (peri, alpha) => {
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(-peri * Math.PI / 180); ctx.translate(-k * A * ECC, 0);
      ctx.beginPath(); ctx.ellipse(0, 0, k * A, k * B, 0, 0, 2 * Math.PI);
      ctx.strokeStyle = colors.axis; ctx.globalAlpha = alpha; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.restore();
    };
    ellipse(periOut(), t <= T3 ? 0.7 : 0.2);
    ellipse(periRet(), t >= T3 ? 0.7 : 0.2);

    // phase angle φ = θ_Mars − θ_Earth before each departure
    const nearRet = t >= T3 - WINDOW && t <= T3;
    const nearOut = t >= LOOP - WINDOW || t === 0;
    if (nearRet || nearOut) {
      const t0 = nearRet ? T3 - WINDOW : LOOP - WINDOW;
      const alpha = t === 0 ? 1 : Math.min((t - t0) / 10, 1);
      const eA = earthAng(t), mA = marsAng(t), phi = mod360(mA - eA);
      ctx.save();
      ctx.globalAlpha = alpha; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]);
      for (const [r, a, c] of [[R1, eA, EARTH], [R2, mA, MARS]]) {
        ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...P(polar(r, a))); ctx.stroke();
      }
      ctx.setLineDash([]);
      const ar = k * 0.5;
      ctx.strokeStyle = colors.accent; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, ar, -eA * Math.PI / 180, -mA * Math.PI / 180, true); ctx.stroke();
      const [lx, ly] = P(polar(0.5 + 42 / k, eA + phi / 2));
      ctx.fillStyle = colors.accent; ctx.font = font(13);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`φ = ${phi.toFixed(1)}°`, lx, ly);
      ctx.font = font(12); ctx.textBaseline = 'top';
      ctx.fillText(fill(S(nearRet ? 'windowRet' : 'windowOut'), { phi: (nearRet ? PHI_RET : PHI_OUT).toFixed(1) }), w / 2, 8);
      ctx.restore();
    }

    // the Sun
    ctx.fillStyle = colors.warn;
    ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = colors.muted; ctx.font = font(11);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(S('sun'), cx, cy + 11);

    // spacecraft path so far: the two transfer legs
    const leg = (t0, t1) => {
      if (t1 <= t0) return;
      ctx.beginPath();
      const n = Math.max(2, Math.ceil((t1 - t0) / 2));
      for (let i = 0; i <= n; i++) {
        const [x, y] = P(craftPos(t0 + (t1 - t0) * i / n));
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.strokeStyle = CRAFT; ctx.lineWidth = 2.2; ctx.stroke();
    };
    leg(0, Math.min(t, T2));
    leg(T3, Math.min(t, T4));

    // planet trails and planets
    const planet = (r, angAt, color, label, rad) => {
      const a1 = angAt(t), a0 = angAt(Math.max(0, t - PLANET_TAIL));
      ctx.save();
      ctx.strokeStyle = color; ctx.globalAlpha = 0.6; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, k * r, -a0 * Math.PI / 180, -a1 * Math.PI / 180, true); ctx.stroke();
      ctx.restore();
      const [x, y] = P(polar(r, a1));
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, rad, 0, 2 * Math.PI); ctx.fill();
      ctx.font = font(12); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x + rad + 5, y);
    };
    planet(R1, earthAng, EARTH, S('earth'), 6);
    planet(R2, marsAng, MARS, S('mars'), 5);

    // burn rings (real time, only while playing through a burn)
    state.rings = state.rings.filter(r => now - r.t0 < RING_SEC);
    for (const r of state.rings) {
      const p = (now - r.t0) / RING_SEC;
      const [x, y] = P(r.pos);
      ctx.save();
      ctx.strokeStyle = colors.warn; ctx.globalAlpha = 0.85 * (1 - p); ctx.lineWidth = 2.5 - 2 * p;
      ctx.beginPath(); ctx.arc(x, y, 7 + 30 * p, 0, 2 * Math.PI); ctx.stroke();
      ctx.restore();
    }

    // spacecraft
    const [sx, sy] = P(craftPos(t));
    ctx.strokeStyle = colors.ext; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx - 8, sy); ctx.lineTo(sx + 8, sy); ctx.moveTo(sx, sy - 8); ctx.lineTo(sx, sy + 8);
    ctx.stroke();
    ctx.fillStyle = CRAFT; ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, 2 * Math.PI); ctx.fill();

    // burn label for a short while after each burn
    const bi = BURNS.findIndex(b => t >= b.day && t - b.day < NOTICE);
    if (bi >= 0) {
      const b = BURNS[bi];
      ctx.save();
      ctx.globalAlpha = Math.min(1, 1.5 * (1 - (t - b.day) / NOTICE));
      ctx.fillStyle = colors.warn; ctx.font = font(13);
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(fill(S('burn' + (bi + 1)), { dv: (b.dv > 0 ? '+' : '−') + Math.abs(b.dv).toFixed(2) }), w / 2, h - 8);
      ctx.restore();
    }

    // side panel
    dayOut.textContent = Math.floor(t);
    dayIn.value = String(Math.floor(t));
    phaseOut.textContent = S(phaseName(t));
    BURNS.forEach((b, i) => {
      const on = Math.abs(t - b.day) < NOTICE / 2 || (i === 0 && t > LOOP - NOTICE / 2);
      for (const el of document.querySelectorAll(`[data-burn="${i + 1}"]`)) el.classList.toggle('is-active', on);
    });
  }

  // ---------- static readouts ----------
  const dUnit = S('dayUnit'), vUnit = S('speedUnit');
  $('o-tt').textContent = `${TT.toFixed(1)} ${dUnit}`;
  $('o-wait').textContent = `${WAIT.toFixed(1)} ${dUnit}`;
  $('o-total').textContent = `${T4.toFixed(1)} ${dUnit}`;
  $('o-syn').textContent = `${SYN.toFixed(1)} ${dUnit}`;
  $('o-loop').textContent = `${LOOP.toFixed(1)} ${dUnit}`;
  $('o-phi-out').textContent = `${PHI_OUT.toFixed(1)}°`;
  $('o-phi-ret').textContent = `${PHI_RET.toFixed(1)}°`;
  BURNS.forEach((b, i) => { $('o-dv' + (i + 1)).textContent = `${b.dv > 0 ? '+' : '−'}${Math.abs(b.dv).toFixed(2)} ${vUnit}`; });
  $('o-v1').textContent = `${(v1 / 1000).toFixed(1)} → ${(vt1 / 1000).toFixed(1)} ${vUnit}`;
  $('o-v2').textContent = `${(vt2 / 1000).toFixed(1)} → ${(v2 / 1000).toFixed(1)} ${vUnit}`;

  // ---------- controls & animation ----------
  function hold(sec, then = null) { state.holdUntil = performance.now() / 1000 + sec; state.holdThen = then; }
  function fire(i, now) { state.rings.push({ pos: craftPos(BURNS[i].day), t0: now }); }

  function syncButton() { playBtn.textContent = S(state.playing ? 'pause' : 'play'); }

  playBtn.addEventListener('click', () => {
    state.playing = !state.playing;
    syncButton();
    if (state.playing) { state.holdUntil = 0; start(); }
  });
  restartBtn.addEventListener('click', () => {
    Object.assign(state, { t: 0, loop: 0, rings: [], holdThen: null });
    fire(0, performance.now() / 1000);
    hold(HOLD.start);
    if (!state.playing) { state.playing = true; syncButton(); start(); }
    render();
  });
  dayIn.addEventListener('input', () => {
    state.t = Math.min(+dayIn.value, LOOP); state.rings = []; state.holdUntil = 0; state.holdThen = null;
    if (state.playing) { state.playing = false; syncButton(); }
    render();
  });

  let last = null, raf = 0;
  function tick(ms) {
    if (!state.playing) { raf = 0; last = null; return; }
    const now = ms / 1000;
    const dt = last === null ? 0 : Math.min(now - last, 0.1);
    last = now;
    if (now < state.holdUntil) { render(now); raf = requestAnimationFrame(tick); return; }
    if (state.holdThen) { const f = state.holdThen; state.holdThen = null; f(now); render(now); raf = requestAnimationFrame(tick); return; }

    const prev = state.t;
    let t = prev + dt * DAYS_PER_SEC;
    for (const [i, h] of [[1, HOLD.burn], [2, HOLD.mars], [3, HOLD.burn]]) {
      if (prev < BURNS[i].day && t >= BURNS[i].day) { t = BURNS[i].day; fire(i, now); hold(h); break; }
    }
    if (t >= LOOP) {
      t = LOOP;
      hold(HOLD.end, n => { state.loop++; state.t = 0; fire(0, n); hold(HOLD.start); });
    }
    state.t = t;
    render(now);
    raf = requestAnimationFrame(tick);
  }
  function start() { last = null; if (!raf) raf = requestAnimationFrame(tick); }

  new ResizeObserver(() => render()).observe(cv);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColors(); render(); });

  readColors();
  syncButton();
  fire(0, performance.now() / 1000);
  hold(HOLD.start);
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
