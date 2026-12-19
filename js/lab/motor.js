/* Brushed DC motor: i = (V - Ke ω)/R, J dω/dt = Kt i - b ω - T_load (load only opposes motion). */
Lab.register("motor", function () {
  const { C, $, setText } = Lab;
  const vr = Lab.view($("motor-rotor"), 260, 260);
  const vp = Lab.view($("motor-plot"), 520, 260, 400);
  const R = 1.0, K = 0.05, J = 4e-4, B = 2e-5, DT = 1 / 1000, WINDOW = 10;
  const volts = Lab.range("motor-v", (x) => x.toFixed(1) + " V");
  const load = Lab.range("motor-l", (x) => x.toFixed(2) + " N·m");
  const s = { w: 0, i: 0, tm: 0, t: 0, angle: 0, hist: [], stalled: false };

  function simulate(dt) {
    let n = Math.round(dt / DT);
    const V = volts.value, TL = load.value;
    while (n-- > 0) {
      s.i = (V - K * s.w) / R;
      s.tm = K * s.i;
      const drive = s.tm - B * s.w;
      let acc;
      if (s.w > 1e-6) acc = (drive - TL) / J;
      else {
        // at rest: static load holds it unless motor torque exceeds it
        acc = drive > TL ? (drive - TL) / J : 0;
      }
      s.w = Math.max(0, s.w + acc * DT);
      s.t += DT;
    }
    s.stalled = s.w < 1 && V > 0 && K * V / R <= TL + 1e-6; // powered, but load ≥ stall torque
    s.angle += s.w * dt * 0.08; // slowed for visibility (aliasing)
    const rpm = s.w * 60 / (2 * Math.PI);
    s.hist.push([s.t, rpm]);
    while (s.hist.length && s.hist[0][0] < s.t - WINDOW) s.hist.shift();
  }

  function readouts() {
    const rpm = s.w * 60 / (2 * Math.PI);
    setText("motor-rpm", rpm.toFixed(0) + " RPM");
    setText("motor-i", s.i.toFixed(2) + " A", s.i > 15 ? "bad" : s.i > 8 ? "warn" : "");
    setText("motor-t", s.tm.toFixed(3) + " N·m");
    const st = volts.value === 0 ? ["off", ""] : s.stalled ? ["STALLED", "bad"] : load.value > 0.6 * K * volts.value / R ? ["heavy load", "warn"] : ["running", "good"];
    setText("motor-status", st[0], st[1]);
  }

  function drawRotor() {
    const ctx = vr.ctx, cx = vr.W / 2, cy = vr.H / 2;
    vr.clear();
    // stator magnets
    ctx.lineWidth = 18;
    ctx.strokeStyle = "rgba(244,114,182,0.75)"; ctx.beginPath(); ctx.arc(cx, cy, 100, Math.PI * 0.65, Math.PI * 1.35); ctx.stroke();
    ctx.strokeStyle = "rgba(34,211,238,0.75)"; ctx.beginPath(); ctx.arc(cx, cy, 100, -Math.PI * 0.35, Math.PI * 0.35); ctx.stroke();
    ctx.font = vr.font(13, 700, true); ctx.fillStyle = "#0c0a17"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("N", cx - 100, cy); ctx.fillText("S", cx + 100, cy);
    // rotor
    const speedNorm = Math.min(1, s.w / 480);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(s.angle);
    if (speedNorm > 0.05) { ctx.shadowColor = C.accentStrong; ctx.shadowBlur = 30 * speedNorm; }
    for (let k = 0; k < 3; k++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.fillStyle = k === 0 ? C.accent : C.accentStrong;
      Lab.roundRect(ctx, -9, -70, 18, 56, 6); ctx.fill();
      Lab.roundRect(ctx, -26, -80, 52, 14, 5); ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#0c0a17"; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    // motion blur ring
    if (speedNorm > 0.15) {
      ctx.strokeStyle = "rgba(196,181,253," + (speedNorm * 0.35).toFixed(2) + ")"; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(cx, cy, 76, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.font = vr.font(13, 700, true); ctx.fillStyle = C.textBright; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillText((s.w * 60 / (2 * Math.PI)).toFixed(0) + " RPM", cx, vr.H - 6);
  }

  function drawPlot() {
    vp.clear();
    const t1 = Math.max(WINDOW, s.t), t0 = t1 - WINDOW;
    const noLoad = volts.value / K * 60 / (2 * Math.PI);
    Lab.plot(vp, {
      x: 0, y: 0, w: vp.W, h: vp.H, xMin: t0, xMax: t1, yMin: 0, yMax: 5000, title: "Speed (RPM)", xLabel: "time (s)",
      series: [
        { pts: [[t0, noLoad], [t1, noLoad]], color: "rgba(251,191,36,0.6)", dash: [4, 5], width: 1.2, label: "no-load speed" },
        { pts: s.hist, color: C.accent, width: 2.6, glow: true },
      ],
    });
  }

  vr.onResize = drawRotor; vp.onResize = drawPlot;
  return {
    show() { vr.resize(); vp.resize(); drawRotor(); drawPlot(); },
    frame(dt) { simulate(dt); readouts(); drawRotor(); drawPlot(); },
    _state: s,
  };
});
