/* PLC playground: tiny ladder-logic engine scanned every frame + conveyor animation. */
Lab.register("plc", function () {
  const { C, $ } = Lab;
  const v = Lab.view($("plc-canvas"), 760, 170);
  const io = { START: false, STOP: false, SENSOR: false, MOTOR: false, CONVEYOR: false, LIGHT: false };

  // Ladder program. contact: closed when bit is true (NO) or false (NC).
  const W = () => ({ t: "wire" });
  const program = [
    { note: "Seal-in: START latches MOTOR on, STOP breaks it", parts: [W(), { t: "branch", rows: [[{ t: "c", bit: "START" }], [{ t: "c", bit: "MOTOR" }]] }, W(), { t: "c", bit: "STOP", nc: true }, W(), { t: "coil", bit: "MOTOR" }, W()] },
    { note: "Conveyor runs while MOTOR is on and no part is detected", parts: [W(), { t: "c", bit: "MOTOR" }, W(), { t: "c", bit: "SENSOR", nc: true }, W(), { t: "coil", bit: "CONVEYOR" }, W()] },
    { note: "LIGHT signals a part waiting at the station", parts: [W(), { t: "c", bit: "MOTOR" }, W(), { t: "c", bit: "SENSOR" }, W(), { t: "coil", bit: "LIGHT" }, W()] },
  ];

  // ---- build DOM ----
  const ladder = $("plc-ladder");
  function build(parts, parent) {
    for (const p of parts) {
      if (p.t === "wire") { p.el = document.createElement("span"); p.el.className = "wire"; }
      else if (p.t === "branch") {
        p.el = document.createElement("div"); p.el.className = "branch";
        for (const row of p.rows) {
          const r = document.createElement("div");
          const lw = document.createElement("span"); lw.className = "wire"; r.appendChild(lw); row.lw = lw;
          build(row, r);
          const rw = document.createElement("span"); rw.className = "wire"; r.appendChild(rw); row.rw = rw;
          p.el.appendChild(r);
        }
      } else {
        p.el = document.createElement("span");
        p.el.className = "el" + (p.t === "coil" ? " coil" : "");
        const sym = p.t === "coil" ? "( )" : p.nc ? "[/]" : "[ ]";
        p.el.innerHTML = '<span class="sym">' + sym + '</span><span class="lbl">' + p.bit + "</span>";
        p.el.title = p.t === "coil" ? "Output coil " + p.bit : (p.nc ? "Normally-closed contact (XIO) " : "Normally-open contact (XIC) ") + p.bit;
      }
      parent.appendChild(p.el);
    }
  }
  program.forEach((rung, i) => {
    const div = document.createElement("div"); div.className = "rung";
    div.innerHTML = '<span class="rung-num">' + String(i).padStart(3, "0") + '</span><span class="rail"></span>';
    build(rung.parts, div);
    const rr = document.createElement("span"); rr.className = "rail"; div.appendChild(rr);
    ladder.appendChild(div);
  });
  const note = document.createElement("p"); note.className = "ladder-note";
  note.textContent = "Rung 000: START OR MOTOR, AND NOT STOP → MOTOR (seal-in). Rung 001: MOTOR AND NOT SENSOR → CONVEYOR. Rung 002: MOTOR AND SENSOR → LIGHT.";
  ladder.appendChild(note);

  // ---- scan ----
  function evalSeq(parts, power) {
    for (const p of parts) {
      if (p.t === "wire") p.el.classList.toggle("hot", power);
      else if (p.t === "branch") {
        let any = false;
        for (const row of p.rows) {
          row.lw.classList.toggle("hot", power);
          const out = evalSeq(row, power);
          row.rw.classList.toggle("hot", out);
          any = any || out;
        }
        p.el.classList.toggle("hot", any);
        power = any;
      } else if (p.t === "c") {
        const closed = p.nc ? !io[p.bit] : io[p.bit];
        power = power && closed;
        p.el.classList.toggle("hot", closed);
      } else if (p.t === "coil") {
        io[p.bit] = power;
        p.el.classList.toggle("hot", power);
      }
    }
    return power;
  }
  function scan() {
    for (const r of program) evalSeq(r.parts, true);
    $("plc-out-motor").classList.toggle("on", io.MOTOR);
    $("plc-out-conv").classList.toggle("on", io.CONVEYOR);
    $("plc-out-light").classList.toggle("on", io.LIGHT);
  }

  // ---- inputs ----
  function momentary(btn, bit) {
    const set = (val) => { io[bit] = val; btn.setAttribute("aria-pressed", String(val)); scan(); };
    btn.addEventListener("pointerdown", (e) => { try { btn.setPointerCapture(e.pointerId); } catch (_) {} set(true); });
    btn.addEventListener("pointerup", () => set(false));
    btn.addEventListener("pointercancel", () => set(false));
    btn.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); set(true); } });
    btn.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") set(false); });
    btn.addEventListener("blur", () => { if (io[bit]) set(false); });
  }
  momentary($("plc-start"), "START");
  momentary($("plc-stop"), "STOP");
  const sensorBtn = $("plc-sensor");
  sensorBtn.addEventListener("click", () => {
    io.SENSOR = !io.SENSOR; sensorBtn.setAttribute("aria-pressed", String(io.SENSOR)); scan();
  });

  // ---- conveyor animation ----
  const anim = { belt: 0, rotor: 0, boxes: [60, 260, 470, 660] };
  const SENSOR_X = 520;
  function draw(dt) {
    const ctx = v.ctx;
    v.clear();
    if (io.CONVEYOR) {
      anim.belt = (anim.belt + 90 * dt) % 30;
      anim.boxes = anim.boxes.map((x) => (x + 90 * dt > v.W + 40 ? -60 : x + 90 * dt));
    }
    if (io.MOTOR) anim.rotor += 8 * dt;
    const by = 104, bh = 22;
    // belt
    Lab.roundRect(ctx, 30, by, v.W - 60, bh, 11); ctx.fillStyle = "#1d1736"; ctx.fill();
    ctx.strokeStyle = C.gridStrong; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.rect(40, by, v.W - 80, bh); ctx.clip();
    ctx.strokeStyle = "rgba(167,139,250,0.3)"; ctx.lineWidth = 2;
    for (let x = 40 + anim.belt - 30; x < v.W - 40; x += 30) { ctx.beginPath(); ctx.moveTo(x, by + 3); ctx.lineTo(x + 8, by + bh - 3); ctx.stroke(); }
    ctx.restore();
    // rollers
    for (const rx of [41, v.W - 41]) {
      ctx.save(); ctx.translate(rx, by + bh / 2); ctx.rotate(anim.rotor);
      ctx.fillStyle = "#3a3158"; ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = io.MOTOR ? C.amber : C.text; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
      ctx.restore();
    }
    // boxes
    for (const x of anim.boxes) {
      Lab.roundRect(ctx, x, by - 34, 44, 34, 5);
      ctx.fillStyle = "#c08457"; ctx.fill();
      ctx.strokeStyle = "#8a5a36"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.beginPath(); ctx.moveTo(x + 22, by - 34); ctx.lineTo(x + 22, by); ctx.stroke();
    }
    // sensor
    ctx.fillStyle = "#3a3158"; ctx.fillRect(SENSOR_X - 6, 18, 12, 24);
    ctx.strokeStyle = io.SENSOR ? C.green : "rgba(34,211,238,0.4)"; ctx.lineWidth = io.SENSOR ? 3 : 1.5; ctx.setLineDash(io.SENSOR ? [] : [4, 4]);
    ctx.beginPath(); ctx.moveTo(SENSOR_X, 42); ctx.lineTo(SENSOR_X, by); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = v.font(11, 600, true); ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText("SENSOR", SENSOR_X + 12, 30);
    // stack light
    const lx = 110;
    ctx.fillStyle = "#3a3158"; ctx.fillRect(lx - 3, 40, 6, 30);
    ctx.fillStyle = io.LIGHT ? C.amber : "#3d3460";
    if (io.LIGHT) { ctx.shadowColor = C.amber; ctx.shadowBlur = 24; }
    ctx.beginPath(); ctx.arc(lx, 30, 13, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = C.text; ctx.fillText("LIGHT", lx + 20, 30);
    // status
    ctx.textAlign = "right"; ctx.font = v.font(12, 600, true);
    ctx.fillStyle = io.CONVEYOR ? C.green : io.MOTOR ? C.amber : C.text;
    ctx.fillText(io.CONVEYOR ? "CONVEYOR RUNNING" : io.MOTOR ? "HOLD · PART AT STATION" : "STOPPED · press START", v.W - 30, 30);
    ctx.fillStyle = C.axis; ctx.font = v.font(10, 500, true);
    ctx.fillText("scan " + (scanCount % 100000), v.W - 30, 155);
  }

  let scanCount = 0;
  v.onResize = () => draw(0);
  scan();
  return {
    show() { v.resize(); draw(0); },
    frame(dt) { scan(); scanCount++; draw(dt); },
    _io: io,
  };
});
