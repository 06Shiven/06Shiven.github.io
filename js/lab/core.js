/* Lab core: shared canvas helpers, plotting, slider binding, demo registry. */
(function () {
  "use strict";

  const C = {
    bg: "#0c0a17",
    grid: "rgba(167,139,250,0.09)",
    gridStrong: "rgba(167,139,250,0.22)",
    axis: "#6f6790",
    text: "#a69ec4",
    textBright: "#eeeaf9",
    accent: "#a78bfa",
    accentStrong: "#8b5cf6",
    cyan: "#22d3ee",
    pink: "#f472b6",
    green: "#34d399",
    amber: "#fbbf24",
    surface: "#15112a",
    surface2: "#1d1736",
    surface3: "#261e47",
  };

  /**
   * Make a canvas draw in fixed logical units (W x H) at any CSS size,
   * crisp on HiDPI. Font sizes scale up a bit on small screens.
   */
  function view(canvas, W, H, narrowH) {
    const ctx = canvas.getContext("2d");
    const wideH = H;
    canvas.style.aspectRatio = W + " / " + H;
    const v = {
      canvas, ctx, W, H, k: 1, onResize: null,
      /** font size in logical units that stays readable on phones */
      fs(px) { return px * Math.max(1, 0.72 / v.k); },
      font(px, weight, mono) {
        return (weight || 400) + " " + v.fs(px).toFixed(1) + "px " + (mono ? '"JetBrains Mono", Consolas, monospace' : '"Space Grotesk", system-ui, sans-serif');
      },
      resize() {
        const cssW = canvas.clientWidth;
        if (!cssW) return false;
        // plots get a taller logical canvas on phones so they stay readable
        if (narrowH) {
          const want = cssW < 560 ? narrowH : wideH;
          if (want !== H) { H = v.H = want; canvas.style.aspectRatio = W + " / " + H; }
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssH = cssW * H / W;
        const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
        v.k = cssW / W;
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
        ctx.setTransform(pw / W, 0, 0, ph / H, 0, 0);
        if (v.onResize) v.onResize();
        return true;
      },
      /** pointer event -> logical coordinates */
      pt(e) {
        const r = canvas.getBoundingClientRect();
        return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
      },
      clear(color) { ctx.fillStyle = color || C.bg; ctx.fillRect(0, 0, W, H); },
    };
    if ("ResizeObserver" in window) new ResizeObserver(() => v.resize()).observe(canvas);
    else window.addEventListener("resize", () => v.resize());
    v.resize();
    return v;
  }

  function niceStep(range, target) {
    const raw = range / Math.max(1, target);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  }
  function fmtTick(v, step) {
    const d = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
    return (Math.abs(v) < 1e-9 ? 0 : v).toFixed(d);
  }

  /**
   * Draw a line plot. opts: {x,y,w,h, xMin,xMax,yMin,yMax, xLabel,yLabel,title, series:[{pts:[[x,y]...], color, width, dash, label}]}
   */
  function plot(v, o) {
    const ctx = v.ctx;
    const padL = v.fs(46), padB = v.fs(30), padT = o.title ? v.fs(30) : v.fs(12), padR = v.fs(14);
    const px = o.x + padL, py = o.y + padT, pw = o.w - padL - padR, ph = o.h - padT - padB;
    const sx = (x) => px + (x - o.xMin) / (o.xMax - o.xMin) * pw;
    const sy = (y) => py + ph - (y - o.yMin) / (o.yMax - o.yMin) * ph;

    // grid + ticks
    ctx.font = v.font(11, 400, true);
    ctx.lineWidth = 1;
    const xs = niceStep(o.xMax - o.xMin, Math.max(3, Math.round(pw / (v.fs(70)))));
    const ys = niceStep(o.yMax - o.yMin, Math.max(3, Math.round(ph / (v.fs(46)))));
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let x = Math.ceil(o.xMin / xs) * xs; x <= o.xMax + 1e-9; x += xs) {
      const X = sx(x);
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(X, py); ctx.lineTo(X, py + ph); ctx.stroke();
      ctx.fillStyle = C.axis; ctx.fillText(fmtTick(x, xs), X, py + ph + v.fs(6));
    }
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (let y = Math.ceil(o.yMin / ys) * ys; y <= o.yMax + 1e-9; y += ys) {
      const Y = sy(y);
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(px, Y); ctx.lineTo(px + pw, Y); ctx.stroke();
      ctx.fillStyle = C.axis; ctx.fillText(fmtTick(y, ys), px - v.fs(6), Y);
    }
    ctx.strokeStyle = C.gridStrong;
    ctx.strokeRect(px, py, pw, ph);

    // labels
    ctx.fillStyle = C.text; ctx.font = v.font(11, 500);
    if (o.xLabel) { ctx.textAlign = "right"; ctx.textBaseline = "bottom"; ctx.fillText(o.xLabel, px + pw, py + ph - v.fs(4)); }
    if (o.yLabel) { ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(o.yLabel, px + v.fs(6), py + v.fs(5)); }
    if (o.title) {
      ctx.fillStyle = C.textBright; ctx.font = v.font(13, 600); ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(o.title, px, o.y + padT / 2);
    }

    // series
    ctx.save();
    ctx.beginPath(); ctx.rect(px, py - 2, pw, ph + 4); ctx.clip();
    for (const s of o.series) {
      if (!s.pts || s.pts.length < 2) continue;
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2; ctx.lineJoin = "round";
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      ctx.moveTo(sx(s.pts[0][0]), sy(s.pts[0][1]));
      for (let i = 1; i < s.pts.length; i++) ctx.lineTo(sx(s.pts[i][0]), sy(s.pts[i][1]));
      ctx.stroke();
      if (s.glow) {
        const last = s.pts[s.pts.length - 1];
        ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(sx(last[0]), sy(last[1]), 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    ctx.setLineDash([]);

    // legend
    const legend = o.series.filter((s) => s.label);
    if (legend.length) {
      ctx.font = v.font(11, 500); ctx.textBaseline = "middle";
      let lx = px + pw - v.fs(8), ly = o.title ? o.y + padT / 2 : py + v.fs(14);
      ctx.textAlign = "right";
      for (let i = legend.length - 1; i >= 0; i--) {
        const s = legend[i];
        ctx.fillStyle = C.text; ctx.fillText(s.label, lx, ly);
        const tw = ctx.measureText(s.label).width;
        ctx.strokeStyle = s.color; ctx.lineWidth = 2.5; ctx.setLineDash(s.dash || []);
        ctx.beginPath(); ctx.moveTo(lx - tw - v.fs(26), ly); ctx.lineTo(lx - tw - v.fs(6), ly); ctx.stroke();
        ctx.setLineDash([]);
        lx -= tw + v.fs(40);
      }
    }
    return { sx, sy, px, py, pw, ph };
  }

  /** Bind a range input to its <output id="{id}-v">, keep the track fill in sync. */
  function range(id, fmt, onInput) {
    const el = document.getElementById(id);
    const out = document.getElementById(id + "-v");
    const update = (fire) => {
      const val = parseFloat(el.value);
      const pct = (val - el.min) / (el.max - el.min) * 100;
      el.style.setProperty("--fill", pct + "%");
      if (out) out.textContent = fmt ? fmt(val) : String(val);
      if (fire && onInput) onInput(val);
    };
    el.addEventListener("input", () => update(true));
    // After a mouse/touch drag, drop focus. Otherwise a later Home / End / PageUp / PageDown /
    // arrow key (meant to scroll the page) silently moves this slider, e.g. Home snaps it to min.
    // Keyboard users who Tab to the slider keep full arrow/Home/End control.
    let byPointer = false;
    const release = () => { if (byPointer && document.activeElement === el) el.blur(); };
    el.addEventListener("pointerdown", () => { byPointer = true; });
    // pointerup / change / click all fire after focus lands; whichever comes last wins
    ["pointerup", "pointercancel", "change", "click"].forEach((ev) => el.addEventListener(ev, release));
    el.addEventListener("keydown", () => { byPointer = false; });
    update(false);
    return {
      el,
      get value() { return parseFloat(el.value); },
      set(v, fire) { el.value = v; update(fire !== false); },
    };
  }

  function $(id) { return document.getElementById(id); }
  function setText(id, text, cls) {
    const el = typeof id === "string" ? $(id) : id;
    if (el.textContent !== text) el.textContent = text;
    if (cls !== undefined) el.className = "ro-v" + (cls ? " " + cls : "");
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------- registry + scheduler ----------
  const demos = {};
  const state = { active: null, inView: false, raf: 0, last: 0 };

  function register(id, factory) { demos[id] = { factory, inst: null }; }

  function activate(id) {
    const d = demos[id];
    if (!d) return;
    if (state.active && state.active !== id) {
      const prev = demos[state.active];
      if (prev.inst && prev.inst.hide) prev.inst.hide();
    }
    state.active = id;
    if (!d.inst) d.inst = d.factory();
    if (d.inst.show) d.inst.show();
    kick();
  }

  function frame(t) {
    state.raf = 0;
    if (!state.inView || document.hidden || !state.active) return;
    const dt = Math.min(0.05, Math.max(0, (t - (state.last || t)) / 1000));
    state.last = t;
    const d = demos[state.active];
    if (d && d.inst && d.inst.frame) d.inst.frame(dt);
    state.raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (!state.raf && state.inView && !document.hidden) {
      state.last = 0;
      state.raf = requestAnimationFrame(frame);
    }
  }
  function setInView(v) { state.inView = v; if (v) kick(); }
  document.addEventListener("visibilitychange", kick);

  window.Lab = { C, view, plot, range, $, setText, roundRect, clamp, wrapAngle, register, activate, setInView, state, demos };
})();
