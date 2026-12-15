// Interactive figure for "A Ball Bouncing Between Capacitor Plates: Surface Charge and Field Lines".
// Shared by every language version; all user-visible text drawn here comes from
// the page's <script id="strings" type="application/json"> block.
//
// Electrostatics (quasi-static): a conducting sphere of radius a between two infinite
// plates at x = ±h (d = 2h = 5a), the + plate at +h.  The exterior potential of the
// ball is an axial multipole series  Σ A_l P_l(cos θ)/r^{l+1};  the plates add an
// infinite set of images.  The coefficients are linear in the ball charge q and the
// field E = V/d, so tools/make_table.py precomputes two basis solutions on a grid of
// ball positions (data.js, window.BBP_TABLE).  From them, at every frame:
//   surface charge   σ/(ε0 E) = Σ (2l+1) Â_l P_l(cos θ)        (Â = A/E)
//   field lines      contours of the Stokes flux function
//                    Ψ = Σ_sources Â_l g_l(μ)/r^l − ρ²/2,  g_0 = 1 − μ,
//                    g_l = −(l+1)(P_{l+1} − P_{l−1})/(2l+1)
//   force            F_x = q²/(ε0 a²) fQQ + q E fQE + ε0 a² E² fEE
// Images: same type at s + 4kh (k ≠ 0), opposite type at (4k+2)h − s with moment
// factor −(−1)^l.  All lengths in the field code are in units of a.
//
// Dynamics: a pendulum (length L) with Schiller–Naumann air drag, the electric force
// above, restitution e at the plates, and an ideal voltage source.  At contact the
// ball takes the charge that makes it equipotential with the plate (gap 0.02a).
(() => {
  const TBL = window.BBP_TABLE;
  const H = TBL.h, N = TBL.N, QC = TBL.Qc;
  const XP = H - 1 - TBL.gapC;               // centre position at contact, units of a

  // Physical parameters (SI)
  const EPS0 = 8.8541878128e-12;
  const A = 0.01;                            // ball radius
  const D = 2 * H * A;                       // plate separation
  const MASS = 0.5e-3, LEN = 0.30, G = 9.81;
  const KG = MASS * G / LEN;                 // pendulum stiffness
  const RHO_AIR = 1.2, MU_AIR = 1.81e-5;
  const EA2 = EPS0 * A * A;
  const DT = 5e-5;                           // integration step (s)
  const WIN = 2.0;                           // strip-chart window (s of motion)
  const VIEW_X = H + 0.3;                    // half-width of the view, units of a
  const SIG_SAT = 8;                         // σ/(ε0E) at which the ring colour saturates

  const $ = id => document.getElementById(id);
  const STR = JSON.parse($('strings').textContent);
  const S = key => STR[key] ?? key;
  const fmt = (x, d) => x.toFixed(d).replace('-', '−');

  const fieldCv = $('field-canvas'), stripCv = $('strip-canvas');
  const vIn = $('volt'), vOut = $('volt-o'), eIn = $('rest'), eOut = $('rest-o');
  const playBtn = $('play'), lineChk = $('lines'), arrowChk = $('arrow');
  const speedBtns = [...document.querySelectorAll('#speed button')];

  // ---------- the precomputed table ----------
  const ROWS = TBL.rows;
  const SS = Float64Array.from(ROWS, r => r.s);
  const pad = a => { const o = new Float64Array(N + 1); o.set(a); return o; };
  const AQ = ROWS.map(r => pad(r.AQ)), AE = ROWS.map(r => pad(r.AE));
  const FQQ = ROWS.map(r => r.fQQ), FQE = ROWS.map(r => r.fQE), FEE = ROWS.map(r => r.fEE);

  function locate(s) {                       // index and weight for |s|
    const u = Math.min(Math.abs(s), SS[SS.length - 1]);
    let lo = 0, hi = SS.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (SS[m] <= u) lo = m; else hi = m; }
    return [lo, (u - SS[lo]) / (SS[hi] - SS[lo])];
  }
  // Force coefficients at ball position s (units of a); fQQ and fEE are odd, fQE even
  function fcoef(s) {
    const [i, t] = locate(s), sg = s < 0 ? -1 : 1;
    const lin = f => f[i] + t * (f[i + 1] - f[i]);
    return [sg * lin(FQQ), lin(FQE), sg * lin(FEE)];
  }
  // Combined coefficients Â_l = (q/(ε0 a² E)) AQ_l + AE_l
  function coeffs(s, qn) {
    const [i, t] = locate(s), neg = s < 0;
    const out = new Float64Array(N + 1);
    for (let l = 0; l <= N; l++) {
      let aq = AQ[i][l] + t * (AQ[i + 1][l] - AQ[i][l]);
      let ae = AE[i][l] + t * (AE[i + 1][l] - AE[i][l]);
      if (neg) { const p = l % 2 ? -1 : 1; aq *= p; ae *= -p; }
      out[l] = qn * aq + ae;
    }
    return out;
  }
  function sigma(Ah, mu) {                   // σ/(ε0 E) at cos θ = mu
    let p0 = 1, p1 = mu, sum = Ah[0] + 3 * Ah[1] * mu;
    for (let l = 1; l < N; l++) {
      const p2 = ((2 * l + 1) * mu * p1 - l * p0) / (l + 1);
      sum += (2 * l + 3) * Ah[l + 1] * p2;
      p0 = p1; p1 = p2;
    }
    return sum;
  }

  // ---------- physics ----------
  const st = { x: 0, v: 0, q: 0, t: 0 };
  let contacts = [];                         // [t, plate]
  let hist = [];                             // [t, x/a]

  const field = () => +vIn.value * 1000 / D;
  function elecForce(x, q, E) {
    const [fqq, fqe, fee] = fcoef(x / A);
    return q * q / EA2 * fqq + q * E * fqe + EA2 * E * E * fee;
  }
  function dragForce(v) {
    const re = RHO_AIR * Math.abs(v) * 2 * A / MU_AIR;
    return -3 * Math.PI * MU_AIR * 2 * A * v * (1 + 0.15 * Math.pow(re, 0.687));
  }
  const accel = (x, v, q, E) => (elecForce(x, q, E) - KG * x + dragForce(v)) / MASS;

  function step(E, e) {
    const { x, v, q } = st;
    const k1x = v, k1v = accel(x, v, q, E);
    const k2x = v + 0.5 * DT * k1v, k2v = accel(x + 0.5 * DT * k1x, k2x, q, E);
    const k3x = v + 0.5 * DT * k2v, k3v = accel(x + 0.5 * DT * k2x, k3x, q, E);
    const k4x = v + DT * k3v, k4v = accel(x + DT * k3x, k4x, q, E);
    st.x += DT / 6 * (k1x + 2 * k2x + 2 * k3x + k4x);
    st.v += DT / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
    st.t += DT;
    const xc = XP * A;
    for (const plate of [1, -1]) {
      if (plate * st.x >= xc) {
        st.x = plate * xc;
        if (plate * st.v > 0) st.v = -e * st.v;
        st.q = plate * QC * EA2 * E;
        contacts.push([st.t, plate]);
        if (contacts.length > 400) contacts.splice(0, 200);
      }
    }
  }

  function reset(kind) {
    st.t = 0; contacts = []; hist = [];
    if (kind === 'plate') {                  // touched to the − plate, released at rest
      st.x = -XP * A; st.v = 0; st.q = -QC * EA2 * field();
      contacts.push([0, -1]);
    } else {                                 // neutral, given a small push
      st.x = 0; st.v = 0.25; st.q = 0;
    }
    dirty = true;
  }

  // Transfer frequency from the last few contacts that changed plate
  function frequency() {
    const tr = [];
    for (let i = 1; i < contacts.length; i++)
      if (contacts[i][1] !== contacts[i - 1][1]) tr.push(contacts[i][0]);
    if (tr.length < 3 || st.t - tr[tr.length - 1] > 3) return null;
    const k = Math.min(8, tr.length - 1);
    return 0.5 * k / (tr[tr.length - 1] - tr[tr.length - 1 - k]);
  }

  // ---------- field lines ----------
  function sources(s, Ah, rmaxY) {
    // [centre, coefficient array, number of terms] for the ball and its images
    let lb = N;
    while (lb > 1 && Math.abs(Ah[lb]) < 1e-7) lb--;
    const list = [[s, Ah, lb]];
    const K = 16;                            // far image pairs nearly cancel (error ~1e-4)
    for (let k = -K; k <= K; k++) {
      const imgs = [];
      if (k !== 0) imgs.push([s + 4 * k * H, false]);
      imgs.push([(4 * k + 2) * H - s, true]);
      for (const [c, opp] of imgs) {
        const a = new Float64Array(N + 1);
        for (let l = 0; l <= N; l++) a[l] = opp ? (l % 2 ? Ah[l] : -Ah[l]) : Ah[l];
        // farthest-term cut: drop orders that stay below 1e-6 everywhere in the view
        const rmin = Math.max(Math.abs(c) - H, 1);
        let lm = 0;
        for (let l = N, rp = Math.pow(rmin, -N); l >= 1; l--, rp *= rmin)
          if (Math.abs(a[l]) * rp > 1e-6) { lm = l; break; }
        list.push([c, a, lm]);
      }
    }
    return list;
  }
  function psiAt(src, x, rho) {
    let psi = -0.5 * rho * rho;
    for (const [c, a, lm] of src) {
      const dx = x - c, r = Math.hypot(dx, rho) || 1e-12, mu = dx / r;
      psi += a[0] * (1 - mu);
      let pm = 1, p = mu, ir = 1;            // P_{l-1}, P_l, r^{-l}
      for (let l = 1; l <= lm; l++) {
        const pn = ((2 * l + 1) * mu * p - l * pm) / (l + 1);
        ir /= r;
        psi += a[l] * (-(l + 1) * (pn - pm) / (2 * l + 1)) * ir;
        pm = p; p = pn;
      }
    }
    return psi;
  }

  let grid = null;                           // { nx, ny, xs, ys, val }
  function computeField(s, Ah, ymax) {
    const nx = 121, dx = 2 * H / (nx - 1);
    const ny = Math.ceil(ymax / dx) + 1;
    const src = sources(s, Ah, ymax);
    const val = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      const y = j * dx;
      for (let i = 0; i < nx; i++) {
        const x = -H + i * dx;
        val[j * nx + i] = (x - s) ** 2 + y * y < 1 ? NaN : psiAt(src, x, y);
      }
    }
    // Levels: flux through evenly spaced points on both plates, with duplicates
    // (lines that reach both plates) removed
    const cand = [];
    for (let r = 0.2; r < ymax; r += 0.2) {
      const tol = 0.5 * 0.2 * Math.max(r, 1);
      cand.push([psiAt(src, -H + 1e-6, r), tol], [psiAt(src, H - 1e-6, r), tol]);
    }
    const levels = [];
    for (const [v, tol] of cand)
      if (!levels.length || Math.min(...levels.map(u => Math.abs(u - v))) > tol) levels.push(v);
    grid = { nx, ny, dx, val, levels };
  }

  // Marching squares: segments of every level, in field coordinates
  function contourSegments() {
    const { nx, ny, dx, val, levels } = grid;
    const segs = [];
    for (const lv of levels) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          const a = val[j * nx + i], b = val[j * nx + i + 1];
          const c = val[(j + 1) * nx + i + 1], d = val[(j + 1) * nx + i];
          if (Number.isNaN(a + b + c + d)) continue;
          const idx = (a > lv) | ((b > lv) << 1) | ((c > lv) << 2) | ((d > lv) << 3);
          if (idx === 0 || idx === 15) continue;
          const x0 = -H + i * dx, y0 = j * dx;
          const E = [
            () => [x0 + dx * (lv - a) / (b - a), y0],            // bottom a-b
            () => [x0 + dx, y0 + dx * (lv - b) / (c - b)],       // right b-c
            () => [x0 + dx * (lv - d) / (c - d), y0 + dx],       // top d-c
            () => [x0, y0 + dx * (lv - a) / (d - a)],            // left a-d
          ];
          const add = (p, q) => segs.push([...E[p](), ...E[q]()]);
          switch (idx) {
            case 1: case 14: add(0, 3); break;
            case 2: case 13: add(0, 1); break;
            case 3: case 12: add(1, 3); break;
            case 4: case 11: add(1, 2); break;
            case 6: case 9: add(0, 2); break;
            case 7: case 8: add(2, 3); break;
            case 5: case 10: {
              const ctr = (a + b + c + d) / 4 > lv;
              if ((idx === 5) === ctr) { add(0, 1); add(2, 3); } else { add(0, 3); add(1, 2); }
              break;
            }
          }
        }
      }
    }
    return segs;
  }

  // ---------- drawing ----------
  const colors = {};
  function readColors() {
    const cs = getComputedStyle(document.documentElement);
    for (const k of ['bg', 'surface', 'ink', 'muted', 'line', 'axis', 'accent', 'level', 'warn', 'chart-c1', 'chart-c2'])
      colors[k] = cs.getPropertyValue('--' + k).trim();
  }
  const rgb = hex => { const h = hex.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  function sigmaColor(sg) {
    const u = Math.pow(Math.min(1, Math.abs(sg) / SIG_SAT), 0.55);
    const z = rgb(colors.line), e = rgb(sg > 0 ? colors['chart-c2'] : colors['chart-c1']);
    return `rgb(${z.map((v, i) => Math.round(v + u * (e[i] - v))).join(',')})`;
  }

  function fitCanvas(cv) {
    const dpr = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return [w, h, dpr];
  }

  let view = null;                           // { sc, cx, cy, ymax }
  let dirty = true, lastS = null, lastQn = null, lastAh = null;

  function drawField() {
    const [w, h, dpr] = fitCanvas(fieldCv);
    const ctx = fieldCv.getContext('2d');
    const sc = w / (2 * VIEW_X), cx = w / 2, cy = h / 2, ymax = cy / sc;
    view = { sc, cx, cy, ymax, dpr };
    const px = x => cx + x * sc, py = y => cy - y * sc;

    const E = field(), s = st.x / A, qn = st.q / (EA2 * E);
    if (dirty || s !== lastS || qn !== lastQn || !grid) {
      lastAh = coeffs(s, qn);
      computeField(s, lastAh, ymax);
      lastS = s; lastQn = qn; dirty = false;
    }
    const Ah = lastAh;

    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);

    if (lineChk.checked) {
      ctx.strokeStyle = colors.level;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.1 * dpr;
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of contourSegments()) {
        ctx.moveTo(px(x1), py(y1)); ctx.lineTo(px(x2), py(y2));
        ctx.moveTo(px(x1), py(-y1)); ctx.lineTo(px(x2), py(-y2));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // plates
    const pw = 6 * dpr;
    ctx.fillStyle = colors['chart-c2'];
    ctx.fillRect(px(H), 0, pw, h);
    ctx.fillStyle = colors['chart-c1'];
    ctx.fillRect(px(-H) - pw, 0, pw, h);
    ctx.font = `bold ${22 * dpr}px system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'right';
    ctx.fillStyle = colors['chart-c2'];
    ctx.fillText('+', px(H) - 8 * dpr, 6 * dpr);
    ctx.textAlign = 'left';
    ctx.fillStyle = colors['chart-c1'];
    ctx.fillText('−', px(-H) + 8 * dpr, 6 * dpr);

    // thread (the pendulum is long, so it is nearly vertical)
    ctx.strokeStyle = colors.muted;
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(px(s), py(1)); ctx.lineTo(px(s * (1 - (ymax - 1) * A / LEN)), 0);
    ctx.stroke();

    // ball and its surface charge
    const R = sc, ring = Math.max(5, 0.09 * sc / dpr) * dpr;
    ctx.fillStyle = colors.surface;
    ctx.beginPath(); ctx.arc(px(s), py(0), R - ring / 2, 0, 2 * Math.PI); ctx.fill();
    const n = 240;
    ctx.lineWidth = ring;
    for (let k = 0; k < n; k++) {
      const p0 = 2 * Math.PI * k / n, p1 = 2 * Math.PI * (k + 1) / n, pm = 0.5 * (p0 + p1);
      ctx.strokeStyle = sigmaColor(sigma(Ah, Math.cos(pm)));
      ctx.beginPath();
      ctx.arc(px(s), py(0), R, -p1, -p0 + 0.004);
      ctx.stroke();
    }

    // electric force
    if (arrowChk.checked) {
      const F = elecForce(st.x, st.q, E);
      const ref = QC * EA2 * E * E;          // |q_c| E
      let lenA = Math.sign(F) * Math.min(2.2, 0.8 * Math.abs(F) / ref);
      lenA = Math.max(-H + 0.1 - s, Math.min(H - 0.1 - s, lenA));   // keep the tip between the plates
      if (Math.abs(lenA) > 0.03) {
        const x0 = px(s), y0 = py(0), x1 = px(s + lenA);
        const hd = 9 * dpr * Math.sign(lenA);
        ctx.strokeStyle = ctx.fillStyle = colors.warn;
        ctx.lineWidth = 3 * dpr;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - hd, y0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1, y0); ctx.lineTo(x1 - hd * 1.4, y0 - 6 * dpr); ctx.lineTo(x1 - hd * 1.4, y0 + 6 * dpr); ctx.fill();
      }
    }
  }

  function drawStrip() {
    const [w, h, dpr] = fitCanvas(stripCv);
    const ctx = stripCv.getContext('2d');
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);
    const ml = 40 * dpr, mr = 8 * dpr, mt = 8 * dpr, mb = 20 * dpr;
    const t1 = Math.max(st.t, WIN), t0 = t1 - WIN;
    const X = t => ml + (t - t0) / WIN * (w - ml - mr);
    const Y = x => mt + (1 - (x / XP + 1) / 2) * (h - mt - mb);
    ctx.lineWidth = 2 * dpr;
    ctx.strokeStyle = colors['chart-c2'];
    ctx.beginPath(); ctx.moveTo(ml, Y(XP)); ctx.lineTo(w - mr, Y(XP)); ctx.stroke();
    ctx.strokeStyle = colors['chart-c1'];
    ctx.beginPath(); ctx.moveTo(ml, Y(-XP)); ctx.lineTo(w - mr, Y(-XP)); ctx.stroke();
    ctx.strokeStyle = colors.line;
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath(); ctx.moveTo(ml, Y(0)); ctx.lineTo(w - mr, Y(0)); ctx.stroke();
    ctx.fillStyle = colors.muted;
    ctx.font = `${11 * dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText('+', ml - 6 * dpr, Y(XP));
    ctx.fillText('0', ml - 6 * dpr, Y(0));
    ctx.fillText('−', ml - 6 * dpr, Y(-XP));
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(S('stripLabel'), ml, h - 2 * dpr);
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 1.6 * dpr;
    ctx.beginPath();
    let started = false;
    for (const [t, x] of hist) {
      if (t < t0) continue;
      if (!started) { ctx.moveTo(X(t), Y(x)); started = true; } else ctx.lineTo(X(t), Y(x));
    }
    ctx.stroke();
  }

  function updateReadout() {
    const E = field();
    const qc = QC * EA2 * E;
    const F = elecForce(st.x, st.q, E);
    const Ah = lastAh || coeffs(st.x / A, st.q / (EA2 * E));
    let smax = 0;
    for (let k = 0; k <= 180; k++) { const sg = sigma(Ah, Math.cos(Math.PI * k / 180)); if (Math.abs(sg) > Math.abs(smax)) smax = sg; }
    const f = frequency();
    $('o-q').textContent = `${fmt(st.q * 1e12, 1)} pC`;
    $('o-qr').textContent = fmt(st.q / qc, 2);
    $('o-qc').textContent = `${fmt(qc * 1e12, 1)} pC`;
    $('o-F').textContent = `${fmt(F * 1e6, 2)} µN`;
    $('o-Fr').textContent = st.q ? fmt(Math.abs(F / (st.q * E)), 2) : S('none');
    $('o-kx').textContent = `${fmt(-KG * st.x * 1e6, 2)} µN`;
    $('o-sig').textContent = fmt(smax, 2);
    $('o-f').textContent = f ? `${fmt(f, 2)} Hz` : st.t < 3 ? S('none') : S('stopped');
    $('o-I').textContent = f ? `${fmt(2 * qc * f * 1e9, 2)} nA` : S('none');
  }

  // ---------- controls and loop ----------
  let playing = true, speed = 0.1, lastFrame = null, lastReadout = 0;

  function syncLabels() {
    vOut.textContent = fmt(+vIn.value, 1);
    eOut.textContent = fmt(+eIn.value, 2);
    playBtn.textContent = playing ? S('pause') : S('play');
  }

  function frame(now) {
    if (playing && lastFrame !== null) {
      const dt = Math.min(0.05, (now - lastFrame) / 1000) * speed;
      const E = field(), e = +eIn.value;
      const nsteps = Math.round(dt / DT);
      for (let k = 0; k < nsteps; k++) {
        step(E, e);
        if (k % 20 === 0) hist.push([st.t, st.x / A]);
      }
      while (hist.length && hist[0][0] < st.t - WIN - 0.5) hist.shift();
    }
    lastFrame = now;
    drawField();
    drawStrip();
    if (now - lastReadout > 150) { updateReadout(); lastReadout = now; }
    requestAnimationFrame(frame);
  }

  playBtn.addEventListener('click', () => { playing = !playing; syncLabels(); });
  $('reset-plate').addEventListener('click', () => reset('plate'));
  $('reset-push').addEventListener('click', () => reset('push'));
  vIn.addEventListener('input', () => { syncLabels(); dirty = true; });
  eIn.addEventListener('input', syncLabels);
  lineChk.addEventListener('change', () => { dirty = true; });
  for (const b of speedBtns) {
    b.addEventListener('click', () => {
      speed = +b.dataset.speed;
      for (const o of speedBtns) o.setAttribute('aria-pressed', String(o === b));
    });
  }

  // Drag the ball (pauses the motion; the ball keeps its charge)
  let dragging = false;
  const toX = ev => {
    const r = fieldCv.getBoundingClientRect();
    return ((ev.clientX - r.left) * view.dpr - view.cx) / view.sc;
  };
  fieldCv.addEventListener('pointerdown', ev => {
    if (!view) return;
    const r = fieldCv.getBoundingClientRect();
    const yy = ((ev.clientY - r.top) * view.dpr - view.cy) / view.sc;
    if (Math.abs(toX(ev) - st.x / A) > 1.3 || Math.abs(yy) > 1.3) return;
    dragging = true; playing = false; syncLabels();
    fieldCv.setPointerCapture(ev.pointerId);
    fieldCv.classList.add('dragging');
  });
  fieldCv.addEventListener('pointermove', ev => {
    if (!dragging) return;
    st.x = Math.max(-XP, Math.min(XP, toX(ev))) * A;
    st.v = 0;
  });
  const endDrag = () => { dragging = false; fieldCv.classList.remove('dragging'); };
  fieldCv.addEventListener('pointerup', endDrag);
  fieldCv.addEventListener('pointercancel', endDrag);
  window.addEventListener('resize', () => { dirty = true; });

  // for checking against tools/field_sphere.py from a console
  window.BBP_DEBUG = { coeffs, sigma, sources, psiAt, fcoef, computeField, st, step, reset, frequency, field };

  readColors();
  syncLabels();
  reset('plate');
  requestAnimationFrame(frame);

  window.addEventListener('DOMContentLoaded', () => {
    if (window.renderMathInElement) {
      renderMathInElement(document.body, {
        delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }],
        throwOnError: false
      });
    }
  });
})();
