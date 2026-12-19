/* Hyperloop pod launch: a = (F - c v^2) / m. Simplified model for intuition, not a design tool. */
Lab.register("hyper", function () {
  const { C, $, setText } = Lab;
  const vt = Lab.view($("hyper-tube"), 760, 120);
  const vs = Lab.view($("hyper-speed"), 380, 260);
  const vd = Lab.view($("hyper-dist"), 380, 260);
  const T = 20, DT = 0.01;

  const F = Lab.range("hyper-f", (x) => x.toFixed(1) + " kN", onParam);
  const M = Lab.range("hyper-m", (x) => x.toFixed(0) + " kg", onParam);
  const CD = Lab.range("hyper-c", (x) => x.toFixed(1) + " N·s²/m²", onParam);

  const s = { run: null, t: 0, running: false, scroll: 0 };

  function compute() {
    const f = F.value * 1000, m = M.value, c = CD.value;
    let vel = 0, x = 0, t = 0, t100 = null;
    const sp = [[0, 0]], dist = [[0, 0]];
    for (let n = 1; n <= T / DT; n++) {
      const a = (f - c * vel * vel) / m;
      vel += a * DT; x += vel * DT; t = n * DT;
      if (t100 === null && vel * 3.6 >= 100) t100 = t;
      if (n % 5 === 0) { sp.push([t, vel * 3.6]); dist.push([t, x]); }
    }
    return { sp, dist, t100, vTerm: Math.sqrt(f / c) * 3.6, top: vel * 3.6, final: x };
  }

  function onParam() {
    // Compare launches at the same elapsed time as the sliders move.
    s.run = compute();
    readouts();
    drawPlots();
    drawTube(0);
  }

  function launch() {
    s.run = compute(); s.t = 0; s.running = true;
    $("hyper-start").textContent = "Relaunch";
    readouts();
  }
  function reset() {
    s.run = compute(); s.t = 0; s.running = false;
    $("hyper-start").textContent = "Launch";
    readouts();
  }

  function sample(arr, t) {
    const i = Math.min(arr.length - 1, Math.floor(t / (DT * 5)));
    return arr[i][1];
  }

  function readouts() {
    const r = s.run;
    if (!s.t) {
      setText("hyper-v", "0 km/h"); setText("hyper-top", "—", ""); setText("hyper-0100", "—", ""); setText("hyper-d", "0 m");
      return;
    }
    const vel = sample(r.sp, s.t), d = sample(r.dist, s.t);
    setText("hyper-v", vel.toFixed(0) + " km/h");
    setText("hyper-top", vel.toFixed(0) + " km/h" + (s.t >= T ? "" : "…"), s.t >= T ? "good" : "");
    if (r.t100 !== null && s.t >= r.t100) setText("hyper-0100", r.t100.toFixed(2) + " s", r.t100 < 3 ? "good" : r.t100 < 8 ? "warn" : "");
    else setText("hyper-0100", s.t >= T ? "not reached" : "…", s.t >= T ? "bad" : "");
    setText("hyper-d", d >= 1000 ? (d / 1000).toFixed(2) + " km" : d.toFixed(0) + " m");
  }

  function niceMax(x) {
    const mag = Math.pow(10, Math.floor(Math.log10(x)));
    for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * mag >= x) return m * mag;
    return 10 * mag;
  }

  function drawPlots() {
    const r = s.run;
    const cut = (arr) => arr.slice(0, Math.max(1, Math.floor(s.t / (DT * 5)) + 1));
    vs.clear();
    Lab.plot(vs, {
      x: 0, y: 0, w: vs.W, h: vs.H, xMin: 0, xMax: T, yMin: 0, yMax: niceMax(Math.max(r.top * 1.12, 120)), title: "Speed (km/h)", xLabel: "time (s)",
      series: [
        { pts: [[0, 100], [T, 100]], color: "rgba(251,191,36,0.6)", dash: [4, 5], width: 1.2, label: "100 km/h" },
        { pts: cut(r.sp), color: C.accent, width: 2.6, glow: s.running },
      ],
    });
    vd.clear();
    Lab.plot(vd, {
      x: 0, y: 0, w: vd.W, h: vd.H, xMin: 0, xMax: T, yMin: 0, yMax: niceMax(Math.max(r.final * 1.1, 50)), title: "Distance (m)", xLabel: "time (s)",
      series: [{ pts: cut(r.dist), color: C.cyan, width: 2.6, glow: s.running }],
    });
  }

  function drawTube(dt) {
    const ctx = vt.ctx, W = vt.W, H = vt.H;
    vt.clear();
    const vel = s.t ? sample(s.run.sp, s.t) / 3.6 : 0;
    s.scroll = (s.scroll + vel * dt * 6) % 80; // background scroll (exaggerated)
    // tube
    const ty = 30, th = 60;
    const g = ctx.createLinearGradient(0, ty, 0, ty + th);
    g.addColorStop(0, "#1d1736"); g.addColorStop(0.5, "#120e24"); g.addColorStop(1, "#1d1736");
    ctx.fillStyle = g; ctx.fillRect(0, ty, W, th);
    ctx.strokeStyle = C.gridStrong; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(W, ty); ctx.moveTo(0, ty + th); ctx.lineTo(W, ty + th); ctx.stroke();
    // ribs
    ctx.strokeStyle = "rgba(167,139,250,0.25)"; ctx.lineWidth = 2;
    for (let x = -s.scroll; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, ty); ctx.lineTo(x, ty + th); ctx.stroke(); }
    // LIM track (reaction plate)
    ctx.fillStyle = "rgba(34,211,238,0.25)"; ctx.fillRect(0, ty + th - 8, W, 4);
    // speed lines
    if (vel > 3) {
      ctx.strokeStyle = "rgba(196,181,253," + Math.min(0.5, vel / 120).toFixed(2) + ")"; ctx.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) {
        const y = ty + 12 + k * 7, len = Math.min(160, vel * 2.2);
        const x0 = (W * 0.42 - 40 - ((k * 53 + s.scroll * 3) % 120));
        ctx.beginPath(); ctx.moveTo(x0 - len, y); ctx.lineTo(x0, y); ctx.stroke();
      }
    }
    // pod (moves right slightly with speed, stays in view)
    const frac = Math.min(1, vel / 120);
    const px = W * 0.25 + frac * W * 0.3, py = ty + 14, pw = 150, ph = 30;
    ctx.save();
    ctx.shadowColor = C.accentStrong; ctx.shadowBlur = 18 * frac + 4;
    const pg = ctx.createLinearGradient(px, py, px, py + ph);
    pg.addColorStop(0, "#c4b5fd"); pg.addColorStop(1, "#7c3aed");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(px, py + ph); ctx.lineTo(px, py + 8); ctx.quadraticCurveTo(px, py, px + 14, py);
    ctx.lineTo(px + pw - 40, py); ctx.quadraticCurveTo(px + pw, py + 2, px + pw, py + ph);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(12,10,23,0.7)"; Lab.roundRect(ctx, px + 70, py + 6, 36, 10, 4); ctx.fill();
    ctx.fillStyle = "#0c0a17"; ctx.font = "700 11px 'JetBrains Mono', monospace"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText("MH", px + 18, py + ph / 2 + 3);
    // HUD
    ctx.fillStyle = C.textBright; ctx.font = vt.font(14, 700, true); ctx.textAlign = "right"; ctx.textBaseline = "top";
    ctx.fillText((vel * 3.6).toFixed(0) + " km/h", W - 12, 6);
    ctx.fillStyle = C.text; ctx.font = vt.font(11, 500); ctx.textAlign = "left";
    ctx.fillText("t = " + s.t.toFixed(1) + " s", 12, 8);
    ctx.textBaseline = "bottom";
    ctx.fillText("terminal speed ≈ " + s.run.vTerm.toFixed(0) + " km/h", 12, H - 4);
  }

  $("hyper-start").addEventListener("click", launch);
  $("hyper-reset").addEventListener("click", reset);
  vs.onResize = vd.onResize = vt.onResize = () => { drawPlots(); drawTube(0); };
  reset();

  let first = true;
  return {
    show() {
      vt.resize(); vs.resize(); vd.resize();
      if (first) { first = false; launch(); }
      drawPlots(); drawTube(0);
    },
    frame(dt) {
      if (s.running) {
        s.t = Math.min(T, s.t + dt);
        if (s.t >= T) { s.running = false; }
        readouts();
      }
      drawPlots(); drawTube(dt);
    },
    _state: s,
  };
});
