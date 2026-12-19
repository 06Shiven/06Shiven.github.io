/* Line follower: P-controller on a look-ahead sensor, with steering actuator lag. */
Lab.register("line", function () {
  const { C, $, setText, wrapAngle, clamp } = Lab;
  const v = Lab.view($("line-canvas"), 760, 460);
  const CX = 380, CY = 232, NPTS = 900;
  const SENSE = 26, HALF = 6, WMAX = 6, DT = 1 / 240;
  // tuned so that, at default speed, low Kp misses turns, mid Kp tracks, high Kp oscillates
  const cfg = { look: 28, tau: 0.08, gain: 2.5, period: 0.04 };
  let LOOK = cfg.look;

  // Build closed track
  const track = [];
  for (let k = 0; k < NPTS; k++) {
    const p = (k / NPTS) * Math.PI * 2;
    const r = 1 + 0.2 * Math.sin(3 * p) + 0.07 * Math.cos(2 * p);
    track.push([CX + 268 * r * Math.cos(p), CY + 150 * r * Math.sin(p)]);
  }
  const tangent = track.map((q, k) => {
    const n = track[(k + 1) % NPTS], pr = track[(k - 1 + NPTS) % NPTS];
    const dx = n[0] - pr[0], dy = n[1] - pr[1], l = Math.hypot(dx, dy);
    return [dx / l, dy / l];
  });

  const speed = Lab.range("line-speed", (x) => x.toFixed(0) + " px/s");
  const kp = Lab.range("line-kp", (x) => x.toFixed(3));

  const s = { x: 0, y: 0, th: 0, w: 0, idx: 0, sIdx: 0, lastE: 0, onT: 0, totT: 0, laps: 0, prog: 0, running: true, lostT: 0, err: 0, trail: [], status: "" };

  function nearest(px, py, hint, win) {
    let best = hint, bd = Infinity;
    const range = win || NPTS / 2;
    for (let o = -range; o <= range; o++) {
      const k = (hint + o + NPTS) % NPTS;
      const dx = px - track[k][0], dy = py - track[k][1], d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  function signedErr(px, py, k) {
    const q = track[k], t = tangent[k];
    return t[0] * (py - q[1]) - t[1] * (px - q[0]); // >0: right of travel direction (y-down canvas)
  }

  function reset() {
    s.remaining = 0;
    s.status = "";
    const k = 0;
    s.idx = s.sIdx = k;
    s.x = track[k][0]; s.y = track[k][1];
    s.th = Math.atan2(tangent[k][1], tangent[k][0]);
    s.w = 0; s.wCmd = 0; s.eSample = 0; s.ctlT = 0; s.onT = 0; s.totT = 0; s.laps = 0; s.prog = 0; s.lostT = 0; s.lastE = 0; s.trail = [];
    readouts();
  }

  function respawn() {
    const k = s.idx;
    s.x = track[k][0]; s.y = track[k][1];
    s.th = Math.atan2(tangent[k][1], tangent[k][0]); s.w = 0; s.wCmd = 0; s.eSample = 0; s.lostT = 0; s.trail = [];
  }

  function simulate(dt) {
    // Carry fractions across animation frames, including high refresh displays.
    s.remaining += dt;
    let n = Math.floor(s.remaining / DT + 1e-9);
    if (!n) return;
    s.remaining -= n * DT;
    const vel = speed.value, K = kp.value, TAU = cfg.tau;
    LOOK = cfg.look;
    while (n-- > 0) {
      // sensor ahead of the bot
      const sx = s.x + LOOK * Math.cos(s.th), sy = s.y + LOOK * Math.sin(s.th);
      s.sIdx = nearest(sx, sy, s.sIdx, 60);
      let e = signedErr(sx, sy, s.sIdx);
      const dLine = Math.hypot(sx - track[s.sIdx][0], sy - track[s.sIdx][1]);
      if (dLine > SENSE) e = Math.sign(s.lastE || 1) * SENSE; // sensor lost the line: remember last side
      else s.lastE = e;
      // discrete controller: runs every cfg.period seconds and acts on the previous sample (sensor/compute delay)
      s.ctlT += DT;
      if (s.ctlT >= cfg.period) {
        s.ctlT -= cfg.period;
        s.wCmd = clamp(-K * s.eSample * cfg.gain, -WMAX, WMAX);
        s.eSample = e;
      }
      s.w += (s.wCmd - s.w) * Math.min(1, DT / TAU); // actuator lag
      s.th = wrapAngle(s.th + s.w * DT);
      s.x += vel * Math.cos(s.th) * DT;
      s.y += vel * Math.sin(s.th) * DT;

      const prevIdx = s.idx;
      s.idx = nearest(s.x, s.y, s.idx, 60);
      let d = s.idx - prevIdx;
      if (d > NPTS / 2) d -= NPTS; else if (d < -NPTS / 2) d += NPTS;
      s.prog += d;
      if (s.prog >= NPTS) { s.prog -= NPTS; s.laps++; }
      s.err = signedErr(s.x, s.y, s.idx);
      const off = Math.hypot(s.x - track[s.idx][0], s.y - track[s.idx][1]);
      s.totT += DT;
      if (off <= HALF + 3) { s.onT += DT; s.status = "on line"; s.lostT = 0; }
      else if (off < 60) { s.status = "drifting"; s.lostT = 0; }
      else { s.status = "lost the line!"; s.lostT += DT; }
      if (s.lostT > 1.2 || s.x < -40 || s.x > v.W + 40 || s.y < -40 || s.y > v.H + 40) {
        s.idx = nearest(s.x, s.y, s.idx);
        respawn();
      }
    }
    s.trail.push([s.x, s.y]);
    if (s.trail.length > 160) s.trail.shift();
  }

  function readouts() {
    const pct = s.totT > 0 ? (s.onT / s.totT) * 100 : 0;
    setText("line-score", s.totT > 0 ? pct.toFixed(1) + " %" : "—", s.totT > 0 ? (pct > 85 ? "good" : pct > 50 ? "warn" : "bad") : "");
    setText("line-err", s.totT > 0 ? s.err.toFixed(1) + " px" : "—");
    setText("line-laps", String(s.laps));
    setText("line-status", s.status || "—", s.status === "on line" ? "good" : s.status === "drifting" ? "warn" : s.status ? "bad" : "");
  }

  function draw() {
    const ctx = v.ctx;
    v.clear();
    // mat
    Lab.roundRect(ctx, 8, 8, v.W - 16, v.H - 16, 14);
    ctx.fillStyle = "#ebe7f7"; ctx.fill();
    // line
    ctx.strokeStyle = "#141020"; ctx.lineWidth = HALF * 2; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(track[0][0], track[0][1]);
    for (let k = 1; k < NPTS; k++) ctx.lineTo(track[k][0], track[k][1]);
    ctx.closePath(); ctx.stroke();
    // start mark
    const t0 = tangent[0], q0 = track[0];
    ctx.strokeStyle = C.pink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(q0[0] - t0[1] * 16, q0[1] + t0[0] * 16); ctx.lineTo(q0[0] + t0[1] * 16, q0[1] - t0[0] * 16); ctx.stroke();
    // trail
    if (s.trail.length > 1) {
      ctx.strokeStyle = "rgba(139,92,246,0.55)"; ctx.lineWidth = 2.5; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(s.trail[0][0], s.trail[0][1]);
      for (const p of s.trail) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
    // bot
    ctx.save();
    ctx.translate(s.x, s.y); ctx.rotate(s.th);
    ctx.fillStyle = "#2b2442"; ctx.fillRect(-9, -15, 14, 5); ctx.fillRect(-9, 10, 14, 5);
    Lab.roundRect(ctx, -14, -11, 30, 22, 6); ctx.fillStyle = C.accentStrong; ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    // sensor arm + sensor
    ctx.strokeStyle = "#5b21b6"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(LOOK, 0); ctx.stroke();
    const seeing = Math.abs(s.lastE) < SENSE && s.status !== "lost the line!";
    ctx.fillStyle = seeing ? C.green : C.pink;
    ctx.beginPath(); ctx.arc(LOOK, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const playBtn = $("line-play");
  playBtn.addEventListener("click", () => { s.running = !s.running; playBtn.textContent = s.running ? "Pause" : "Play"; });
  $("line-reset").addEventListener("click", () => { reset(); draw(); });
  [speed.el, kp.el].forEach((el) => el.addEventListener("input", () => { s.onT = 0; s.totT = 0; }));
  v.onResize = draw;
  reset();

  return {
    show() { v.resize(); draw(); },
    frame(dt) { if (s.running) { simulate(dt); readouts(); } draw(); },
    _state: s, _cfg: cfg, _sim: simulate, _reset: reset, _speed: speed, _kp: kp,
  };
});
