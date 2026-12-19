/* 2-link planar arm, analytic inverse kinematics with rate-limited joints. 1 logical px = 1 mm. */
Lab.register("ik", function () {
  const { C, $, setText, wrapAngle, clamp } = Lab;
  const v = Lab.view($("ik-canvas"), 760, 440);
  const L1 = 170, L2 = 125;
  const BX = v.W / 2, BY = v.H - 60;    // base position (canvas)
  const RMAX = L1 + L2, RMIN = Math.abs(L1 - L2);
  const WMAX = 3.2;                     // joint speed limit rad/s

  const s = {
    th1: Math.PI / 2, th2: -Math.PI / 2, // current joint angles
    tgt: { x: 150, y: 160 }, reach: { x: 150, y: 160 }, clamped: false,
    showWS: true, elbowDown: false, dragging: false, auto: true, autoT: 0, idle: 0, trail: [],
  };

  function solve(x, y) {
    // clamp into reachable annulus
    let r = Math.hypot(x, y), clamped = false;
    if (r > RMAX - 0.5) { const k = (RMAX - 0.5) / r; x *= k; y *= k; clamped = true; }
    else if (r < RMIN + 0.5) { const k = (RMIN + 0.5) / Math.max(r, 1e-6); x = r < 1e-6 ? RMIN + 0.5 : x * k; y *= k; clamped = true; }
    const c2 = clamp((x * x + y * y - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
    const th2 = (s.elbowDown ? 1 : -1) * Math.acos(c2);
    const th1 = Math.atan2(y, x) - Math.atan2(L2 * Math.sin(th2), L1 + L2 * Math.cos(th2));
    return { th1, th2, x, y, clamped };
  }

  function fk(t1, t2) {
    const ex = L1 * Math.cos(t1), ey = L1 * Math.sin(t1);
    return { ex, ey, x: ex + L2 * Math.cos(t1 + t2), y: ey + L2 * Math.sin(t1 + t2) };
  }

  function setTarget(p) {
    s.tgt.x = p.x - BX; s.tgt.y = BY - p.y;
  }

  function step(dt) {
    if (s.auto) {
      s.autoT += dt;
      const t = s.autoT;
      s.tgt.x = 150 * Math.sin(t * 0.7);
      s.tgt.y = 165 + 85 * Math.sin(t * 1.3 + 0.6);
    } else if (!s.dragging) {
      s.idle += dt;
      if (s.idle > 7) startAuto();
    }
    const sol = solve(s.tgt.x, s.tgt.y);
    s.reach = sol; s.clamped = sol.clamped;
    const d1 = wrapAngle(sol.th1 - s.th1), d2 = wrapAngle(sol.th2 - s.th2);
    const m = WMAX * dt;
    // scale both joints together so the motion is coordinated
    const k = Math.min(1, m / Math.max(Math.abs(d1), Math.abs(d2), 1e-9));
    s.th1 = wrapAngle(s.th1 + d1 * k);
    s.th2 = wrapAngle(s.th2 + d2 * k);
    const e = fk(s.th1, s.th2);
    s.trail.push([e.x, e.y]);
    if (s.trail.length > 90) s.trail.shift();
  }

  function startAuto() { s.auto = true; s.idle = 0; $("ik-auto").classList.add("active"); }
  function stopAuto() { s.auto = false; s.idle = 0; $("ik-auto").classList.remove("active"); }

  const P = (x, y) => [BX + x, BY - y];

  function draw() {
    const ctx = v.ctx;
    v.clear();
    // floor grid
    ctx.lineWidth = 1;
    for (let gx = BX % 50; gx < v.W; gx += 50) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, v.H); ctx.stroke(); }
    for (let gy = BY % 50; gy < v.H; gy += 50) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(v.W, gy); ctx.stroke(); }
    // axes through base
    ctx.strokeStyle = C.gridStrong;
    ctx.beginPath(); ctx.moveTo(0, BY); ctx.lineTo(v.W, BY); ctx.moveTo(BX, 0); ctx.lineTo(BX, v.H); ctx.stroke();

    if (s.showWS) {
      ctx.save();
      ctx.beginPath(); ctx.arc(BX, BY, RMAX, 0, Math.PI * 2); ctx.arc(BX, BY, RMIN, 0, Math.PI * 2, true);
      ctx.fillStyle = "rgba(139,92,246,0.08)"; ctx.fill("evenodd");
      ctx.setLineDash([6, 6]); ctx.strokeStyle = "rgba(167,139,250,0.5)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(BX, BY, RMAX, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(BX, BY, RMIN, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      ctx.font = v.font(11, 500); ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.fillText("reachable workspace", BX + RMAX * 0.72 + 6, BY - RMAX * 0.72);
    }

    // trail
    if (s.trail.length > 1) {
      for (let i = 1; i < s.trail.length; i++) {
        const a = P(...s.trail[i - 1]), b = P(...s.trail[i]);
        ctx.strokeStyle = "rgba(34,211,238," + (i / s.trail.length * 0.6).toFixed(3) + ")";
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    }

    // target
    const [tx, ty] = P(s.tgt.x, s.tgt.y);
    ctx.strokeStyle = s.clamped ? C.amber : C.pink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(tx, ty, 11, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx - 17, ty); ctx.lineTo(tx - 6, ty); ctx.moveTo(tx + 6, ty); ctx.lineTo(tx + 17, ty);
    ctx.moveTo(tx, ty - 17); ctx.lineTo(tx, ty - 6); ctx.moveTo(tx, ty + 6); ctx.lineTo(tx, ty + 17); ctx.stroke();
    if (s.clamped) {
      const [rx, ry] = P(s.reach.x, s.reach.y);
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    }

    // arm
    const e = fk(s.th1, s.th2);
    const [x0, y0] = [BX, BY], [x1, y1] = P(e.ex, e.ey), [x2, y2] = P(e.x, e.y);
    // base plate
    Lab.roundRect(ctx, BX - 46, BY + 8, 92, 22, 6); ctx.fillStyle = C.surface3; ctx.fill();
    ctx.strokeStyle = C.border || "rgba(167,139,250,0.35)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.lineCap = "round";
    ctx.strokeStyle = "#5b21b6"; ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = C.accentStrong; ctx.lineWidth = 18; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = "#6d28d9"; ctx.lineWidth = 20; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = C.accent; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // angle arcs
    ctx.lineWidth = 2; ctx.strokeStyle = C.cyan;
    ctx.beginPath(); ctx.arc(x0, y0, 44, 0, -s.th1, s.th1 > 0); ctx.stroke();
    ctx.strokeStyle = C.green;
    ctx.beginPath(); ctx.arc(x1, y1, 34, -s.th1, -(s.th1 + s.th2), s.th2 > 0); ctx.stroke();
    // joints
    for (const [jx, jy, r] of [[x0, y0, 15], [x1, y1, 12]]) {
      ctx.fillStyle = "#0c0a17"; ctx.beginPath(); ctx.arc(jx, jy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
    }
    // gripper
    ctx.save(); ctx.translate(x2, y2); ctx.rotate(-(s.th1 + s.th2));
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(13, -11); ctx.moveTo(0, 11); ctx.lineTo(13, 11); ctx.moveTo(0, -11); ctx.lineTo(0, 11); ctx.stroke();
    ctx.restore();
    // labels
    ctx.font = v.font(12, 600, true); ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.fillStyle = C.cyan; ctx.fillText("θ1", x0 + 50 * Math.cos(s.th1 / 2), y0 - 50 * Math.sin(s.th1 / 2));
    ctx.fillStyle = C.green; ctx.fillText("θ2", x1 + 42 * Math.cos(s.th1 + s.th2 / 2), y1 - 42 * Math.sin(s.th1 + s.th2 / 2));
    if (s.auto) {
      ctx.font = v.font(12, 500); ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText("Auto demo · click or drag to take control", 12, 12);
    }
  }

  function readouts() {
    const e = fk(s.th1, s.th2);
    setText("ik-t1", (s.th1 * 180 / Math.PI).toFixed(1) + "°");
    setText("ik-t2", (s.th2 * 180 / Math.PI).toFixed(1) + "°");
    setText("ik-x", e.x.toFixed(0) + " mm");
    setText("ik-y", e.y.toFixed(0) + " mm");
    setText("ik-reach", s.clamped ? "out of reach" : "reachable", s.clamped ? "warn" : "good");
  }

  const cv = v.canvas;
  cv.addEventListener("pointerdown", (e) => {
    stopAuto(); s.dragging = true; try { cv.setPointerCapture(e.pointerId); } catch (_) {} setTarget(v.pt(e));
  });
  cv.addEventListener("pointermove", (e) => { if (s.dragging) { setTarget(v.pt(e)); s.idle = 0; } });
  const up = () => { s.dragging = false; s.idle = 0; };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  $("ik-ws").addEventListener("change", (e) => { s.showWS = e.target.checked; });
  $("ik-elbow").addEventListener("change", (e) => { s.elbowDown = e.target.checked; });
  $("ik-auto").addEventListener("click", () => (s.auto ? stopAuto() : startAuto()));
  $("ik-auto").classList.add("active");
  v.onResize = draw;

  return {
    show() { v.resize(); draw(); },
    frame(dt) { step(dt); readouts(); draw(); },
    _state: s,
  };
});
