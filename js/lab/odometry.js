/* Differential-drive odometry: integrate wheel encoder distances into pose (x, y, θ). */
Lab.register("odom", function () {
  const { C, $, setText, wrapAngle } = Lab;
  const v = Lab.view($("odom-canvas"), 760, 480);
  const PPM = 110;             // pixels per metre
  const AW = v.W / PPM, AH = v.H / PPM; // arena size in metres
  const B = 0.32;              // wheel base (m)
  const DT = 1 / 240;

  // Each path: start pose + command generator (v, ω) as a function of path time.
  const PATHS = {
    square: {
      start: [-1.2, -1.2, 0],
      // side = 3 s at 0.8 m/s (2.4 m), turn = 1.1 s at π/2.2 rad/s (exactly 90°); both whole multiples of DT
      cmd(t) {
        const c = (t + 1e-9) % 4.1;
        return c < 3 ? [0.8, 0] : [0, Math.PI / 2.2];
      },
    },
    circle: { start: [0, -1.5, 0], cmd() { return [0.8, 0.8 / 1.5]; } },
    eight: {
      start: [0, 0, Math.PI / 4],
      // one full loop left, then one loop right; period snapped to whole sim steps so the 8 closes exactly
      per: Math.round((2 * Math.PI * 1.0 / 0.8) * 240) / 240,
      cmd(t) {
        const w = 2 * Math.PI / this.per;
        return [w * 1.0, (Math.floor((t + 1e-9) / this.per) % 2 === 0 ? 1 : -1) * w];
      },
    },
    random: {
      start: [0, 0, 0],
      seg: null,
      cmd(t, pose) {
        if (!this.seg || t >= this.seg.end) {
          this.seg = { end: t + 0.8 + Math.random() * 1.8, v: 0.4 + Math.random() * 0.6, w: (Math.random() - 0.5) * 3 };
        }
        let w = this.seg.w;
        // steer back toward the centre near walls
        const [x, y, th] = pose;
        if (Math.abs(x) > AW / 2 - 0.7 || Math.abs(y) > AH / 2 - 0.7) {
          const want = Math.atan2(-y, -x);
          w = Lab.clamp(4 * wrapAngle(want - th), -3, 3);
        }
        return [this.seg.v, w];
      },
    },
  };

  const s = {
    path: "square", t: 0, running: true, noise: false,
    truth: [0, 0, 0], est: [0, 0, 0], trail: [], ghost: [], wl: 0, wr: 0, bias: 1.0,
  };

  function reset() {
    const p = PATHS[s.path];
    if (p.seg !== undefined) p.seg = null;
    s.t = 0; s.n = 0; s.acc = 0;
    s.truth = p.start.slice();
    s.est = p.start.slice();
    s.trail = [[s.est[0], s.est[1]]];
    s.ghost = [[s.truth[0], s.truth[1]]];
    s.bias = 1 + (Math.random() < 0.5 ? -1 : 1) * (0.006 + Math.random() * 0.006);
    readouts();
  }

  function integrate(pose, dl, dr) {
    const d = (dl + dr) / 2, dth = (dr - dl) / B;
    const mid = pose[2] + dth / 2;
    pose[0] += d * Math.cos(mid);
    pose[1] += d * Math.sin(mid);
    pose[2] = wrapAngle(pose[2] + dth);
  }

  function simulate(dt) {
    s.acc += dt;
    let n = Math.floor(s.acc / DT);
    s.acc -= n * DT;
    const p = PATHS[s.path];
    while (n-- > 0) {
      s.t = s.n * DT;
      s.n++;
      const [vel, w] = p.cmd.call(p, s.t, s.truth);
      const vl = vel - w * B / 2, vr = vel + w * B / 2;
      s.wl = vl; s.wr = vr;
      const dl = vl * DT, dr = vr * DT;
      integrate(s.truth, dl, dr);
      if (s.noise) {
        // right encoder reads slightly off (bias) + random tick noise
        const ml = dl * (1 + (Math.random() - 0.5) * 0.06);
        const mr = dr * s.bias * (1 + (Math.random() - 0.5) * 0.06);
        integrate(s.est, ml, mr);
      } else {
        s.est = s.truth.slice();
      }
    }
    const last = s.trail[s.trail.length - 1];
    if (Math.hypot(s.est[0] - last[0], s.est[1] - last[1]) > 0.02) {
      s.trail.push([s.est[0], s.est[1]]);
      s.ghost.push([s.truth[0], s.truth[1]]);
      if (s.trail.length > 3000) { s.trail.splice(0, 500); s.ghost.splice(0, 500); }
    }
  }

  const X = (x) => v.W / 2 + x * PPM;
  const Y = (y) => v.H / 2 - y * PPM;

  function drawRobot(pose, ghost) {
    const ctx = v.ctx;
    ctx.save();
    ctx.translate(X(pose[0]), Y(pose[1]));
    ctx.rotate(-pose[2]);
    const L = 0.36 * PPM, Wd = 0.3 * PPM;
    ctx.globalAlpha = ghost ? 0.35 : 1;
    // wheels
    ctx.fillStyle = ghost ? C.text : "#3a3158";
    ctx.fillRect(-L * 0.28, -Wd / 2 - 5, L * 0.56, 5);
    ctx.fillRect(-L * 0.28, Wd / 2, L * 0.56, 5);
    // body
    Lab.roundRect(ctx, -L / 2, -Wd / 2, L, Wd, 7);
    ctx.fillStyle = ghost ? "rgba(166,158,196,0.25)" : C.accentStrong;
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = ghost ? C.text : "#c4b5fd"; ctx.stroke();
    // heading arrow
    ctx.strokeStyle = ghost ? C.text : "#fff"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-L * 0.1, 0); ctx.lineTo(L * 0.42, 0); ctx.moveTo(L * 0.28, -6); ctx.lineTo(L * 0.42, 0); ctx.lineTo(L * 0.28, 6); ctx.stroke();
    ctx.restore();
  }

  function drawTrail(pts, color, width, alpha) {
    if (pts.length < 2) return;
    const ctx = v.ctx;
    ctx.save();
    ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i][0]), Y(pts[i][1]));
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    const ctx = v.ctx;
    v.clear();
    // grid every 0.5 m
    ctx.lineWidth = 1;
    for (let gx = -Math.floor(AW); gx <= AW; gx += 0.5) {
      ctx.strokeStyle = Math.abs(gx % 1) < 1e-6 ? C.gridStrong : C.grid;
      ctx.beginPath(); ctx.moveTo(X(gx), 0); ctx.lineTo(X(gx), v.H); ctx.stroke();
    }
    for (let gy = -Math.floor(AH); gy <= AH; gy += 0.5) {
      ctx.strokeStyle = Math.abs(gy % 1) < 1e-6 ? C.gridStrong : C.grid;
      ctx.beginPath(); ctx.moveTo(0, Y(gy)); ctx.lineTo(v.W, Y(gy)); ctx.stroke();
    }
    // origin axes
    ctx.strokeStyle = C.pink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(0.4), Y(0)); ctx.stroke();
    ctx.strokeStyle = C.green;
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(0), Y(0.4)); ctx.stroke();
    ctx.font = v.font(11, 500, true); ctx.fillStyle = C.axis; ctx.textBaseline = "top"; ctx.textAlign = "left";
    ctx.fillText("1 m grid", 10, 10);

    if (s.noise) drawTrail(s.ghost, C.text, 2, 0.35);
    drawTrail(s.trail, C.accent, 3, 0.9);
    if (s.noise) drawRobot(s.truth, true);
    drawRobot(s.est, false);

    if (s.noise) {
      ctx.font = v.font(11, 500); ctx.textAlign = "right";
      ctx.fillStyle = C.accent; ctx.fillText("● odometry estimate", v.W - 12, 10);
      ctx.fillStyle = C.text; ctx.fillText("● true pose", v.W - 12, 10 + v.fs(17));
    }
  }

  function readouts() {
    const e = s.est;
    setText("odom-x", e[0].toFixed(2) + " m");
    setText("odom-y", e[1].toFixed(2) + " m");
    setText("odom-th", (e[2] * 180 / Math.PI).toFixed(1) + "°");
    setText("odom-w", s.wl.toFixed(2) + " / " + s.wr.toFixed(2) + " m/s");
    const drift = Math.hypot(s.truth[0] - e[0], s.truth[1] - e[1]);
    setText("odom-drift", s.noise ? (drift * 100).toFixed(1) + " cm" : "0 (ideal)", s.noise ? (drift > 0.3 ? "bad" : drift > 0.1 ? "warn" : "good") : "");
  }

  const playBtn = $("odom-play");
  playBtn.addEventListener("click", () => {
    s.running = !s.running;
    playBtn.textContent = s.running ? "Pause" : "Play";
  });
  $("odom-reset").addEventListener("click", () => { reset(); draw(); });
  document.querySelectorAll("[data-odom-path]").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("[data-odom-path]").forEach((o) => o.classList.toggle("active", o === b));
    s.path = b.dataset.odomPath;
    reset();
    s.running = true; playBtn.textContent = "Pause";
  }));
  $("odom-noise").addEventListener("change", (e) => { s.noise = e.target.checked; reset(); });
  v.onResize = draw;

  reset();
  return {
    show() { v.resize(); draw(); },
    frame(dt) {
      if (s.running) { simulate(dt); readouts(); }
      draw();
    },
    _state: s,
  };
});
