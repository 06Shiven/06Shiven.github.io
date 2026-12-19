/* PID simulator: plant x'' = u - 3x' - 2x, derivative on measurement, output saturation + anti-windup. */
Lab.register("pid", function () {
  const { C, $, setText } = Lab;
  const v = Lab.view($("pid-canvas"), 760, 380, 640);
  const T = 10, DT = 0.002, SPEED = 1.6, UMAX = 600;
  const PRESETS = { under: [4, 8, 0.5], tuned: [30, 10, 6], over: [4, 1, 5] };

  const s = { t: 0, x: 0, xd: 0, I: 0, running: false, done: false, sp: 60, ys: [], sps: [], t0: 0, y0: 0, peak: 0, lastOut: 0, t10: null, t90: null };

  const kp = Lab.range("pid-kp", (x) => x.toFixed(1), markPreset);
  const ki = Lab.range("pid-ki", (x) => x.toFixed(1), markPreset);
  const kd = Lab.range("pid-kd", (x) => x.toFixed(1), markPreset);
  const sp = Lab.range("pid-sp", (x) => x.toFixed(0), (val) => {
    if (s.t > 0 && !s.done) { s.sps.push([s.t, s.sp], [s.t, val]); newStep(val); }
    else { reset(); draw(); }
  });
  s.sp = sp.value;
  const startBtn = $("pid-start");
  const presetBtns = document.querySelectorAll("[data-pid-preset]");

  function markPreset() {
    presetBtns.forEach((b) => {
      const p = PRESETS[b.dataset.pidPreset];
      b.classList.toggle("active", p[0] === kp.value && p[1] === ki.value && p[2] === kd.value);
    });
  }

  function newStep(target) {
    s.t0 = s.t; s.y0 = s.x; s.peak = s.x; s.lastOut = s.t; s.t10 = null; s.t90 = null;
    s.sp = target;
  }

  function reset() {
    Object.assign(s, { t: 0, x: 0, xd: 0, I: 0, running: false, done: false, ys: [[0, 0]], sps: [[0, sp.value]] });
    newStep(sp.value);
    startBtn.textContent = "Start";
    updateReadouts();
  }

  function start() {
    if (s.done || s.t === 0) reset();
    s.running = !s.running;
    startBtn.textContent = s.running ? "Pause" : "Resume";
  }

  function simulate(dt) {
    let steps = Math.round(dt * SPEED / DT);
    const Kp = kp.value, Ki = ki.value, Kd = kd.value;
    while (steps-- > 0 && s.t < T) {
      const e = s.sp - s.x;
      s.I += e * DT;
      let u = Kp * e + Ki * s.I - Kd * s.xd;
      if (Math.abs(u) > UMAX) { u = Math.sign(u) * UMAX; s.I -= e * DT; }
      const a = u - 3 * s.xd - 2 * s.x;
      s.xd += a * DT; s.x += s.xd * DT; s.t += DT;

      // metrics relative to the current step
      const span = s.sp - s.y0, dir = Math.sign(span) || 1;
      if ((s.x - s.peak) * dir > 0) s.peak = s.x;
      if (Math.abs(s.x - s.sp) > 0.02 * Math.max(1, Math.abs(span))) s.lastOut = s.t;
      const frac = span !== 0 ? (s.x - s.y0) / span : 1;
      if (s.t10 === null && frac >= 0.1) s.t10 = s.t;
      if (s.t90 === null && frac >= 0.9) s.t90 = s.t;
    }
    if (s.ys.length === 0 || s.t - s.ys[s.ys.length - 1][0] > 0.015) s.ys.push([s.t, s.x]);
    if (s.t >= T) {
      s.running = false; s.done = true; s.ys.push([s.t, s.x]);
      startBtn.textContent = "Start";
    }
  }

  function updateReadouts() {
    const span = s.sp - s.y0;
    if (s.t === 0) {
      ["pid-os", "pid-ts", "pid-tr", "pid-err"].forEach((id) => setText(id, "—", ""));
      return;
    }
    const os = span !== 0 ? Math.max(0, (s.peak - s.sp) / span * 100) : 0;
    setText("pid-os", os.toFixed(1) + " %", os < 5 ? "good" : os < 20 ? "warn" : "bad");
    const settled = s.t - s.lastOut > 0.3 || (s.done && Math.abs(s.x - s.sp) <= 0.02 * Math.abs(span));
    if (settled) {
      const ts = s.lastOut - s.t0;
      setText("pid-ts", ts.toFixed(2) + " s", ts < 2 ? "good" : ts < 5 ? "warn" : "bad");
    } else setText("pid-ts", s.done ? "not settled" : "settling…", s.done ? "bad" : "");
    setText("pid-tr", s.t10 !== null && s.t90 !== null ? (s.t90 - s.t10).toFixed(2) + " s" : "—", "");
    setText("pid-err", (s.sp - s.x).toFixed(2), "");
  }

  function draw() {
    v.clear();
    const ptsSp = s.sps.concat([[s.t === 0 ? T : s.t, s.sp]]);
    Lab.plot(v, {
      x: 0, y: 0, w: v.W, h: v.H, xMin: 0, xMax: T, yMin: 0, yMax: Math.max(150, s.peak * 1.1),
      xLabel: "time (s)", yLabel: "position", title: "Step response",
      series: [
        { pts: ptsSp, color: C.cyan, dash: [6, 5], width: 1.6, label: "setpoint" },
        { pts: s.ys.length ? s.ys.concat(s.running ? [[s.t, s.x]] : []) : [], color: C.accent, width: 2.6, label: "response", glow: s.running },
      ],
    });
  }

  startBtn.addEventListener("click", start);
  $("pid-reset").addEventListener("click", () => { reset(); draw(); });
  presetBtns.forEach((b) => b.addEventListener("click", () => {
    const p = PRESETS[b.dataset.pidPreset];
    kp.set(p[0], false); ki.set(p[1], false); kd.set(p[2], false);
    markPreset();
    reset(); start();
  }));
  v.onResize = draw;

  reset(); markPreset();
  let autoStarted = false;
  return {
    show() { v.resize(); if (!autoStarted) { autoStarted = true; start(); } draw(); },
    frame(dt) {
      if (s.running) { simulate(dt); updateReadouts(); }
      draw();
    },
    _state: s,
  };
});
