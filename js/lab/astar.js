/* A* on a 4-connected grid with Manhattan heuristic, animated a few expansions per frame. */
Lab.register("astar", function () {
  const { C, $, setText } = Lab;
  const COLS = 31, ROWS = 19, CELL = 24;
  const v = Lab.view($("astar-canvas"), COLS * CELL, ROWS * CELL);
  const N = COLS * ROWS;
  const idx = (c, r) => r * COLS + c;

  const s = {
    walls: new Uint8Array(N), start: idx(3, 9), goal: idx(27, 9),
    search: null, path: null, visitedCount: 0, mode: null, paintVal: 1, dragKind: null, lastCell: -1,
  };
  const speed = Lab.range("astar-speed", (x) => x + "×");

  function clearSearch() { s.search = null; s.path = null; s.visitedCount = 0; status("Ready"); setText("astar-visited", "0"); setText("astar-len", "—", ""); }
  function status(t, cls) { setText("astar-status", t, cls || ""); }

  // --- binary heap keyed by f then h ---
  function Heap() { this.a = []; }
  Heap.prototype.push = function (n) {
    const a = this.a; a.push(n); let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (less(a[i], a[p])) { [a[i], a[p]] = [a[p], a[i]]; i = p; } else break; }
  };
  Heap.prototype.pop = function () {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && less(a[l], a[m])) m = l;
        if (r < a.length && less(a[r], a[m])) m = r;
        if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  };
  function less(x, y) { return x.f < y.f || (x.f === y.f && x.h < y.h); }
  const H = (i) => Math.abs((i % COLS) - (s.goal % COLS)) + Math.abs(Math.floor(i / COLS) - Math.floor(s.goal / COLS));

  function beginSearch() {
    clearSearch();
    const g = new Float64Array(N).fill(Infinity);
    g[s.start] = 0;
    const open = new Heap();
    open.push({ i: s.start, f: H(s.start), h: H(s.start) });
    s.search = { g, came: new Int32Array(N).fill(-1), closed: new Uint8Array(N), inOpen: new Uint8Array(N), open, done: false, current: -1 };
    s.search.inOpen[s.start] = 1;
    status("Searching…", "warn");
  }

  function expand() {
    const S = s.search;
    while (S.open.a.length) {
      const { i } = S.open.pop();
      if (S.closed[i]) continue;
      S.closed[i] = 1; S.inOpen[i] = 0; S.current = i; s.visitedCount++;
      if (i === s.goal) {
        const path = []; let k = i;
        while (k !== -1) { path.push(k); k = S.came[k]; }
        s.path = path.reverse(); S.done = true;
        status("Path found", "good");
        setText("astar-len", (s.path.length - 1) + " steps", "good");
        return;
      }
      const c = i % COLS, r = (i / COLS) | 0;
      const nb = [];
      if (c > 0) nb.push(i - 1); if (c < COLS - 1) nb.push(i + 1);
      if (r > 0) nb.push(i - COLS); if (r < ROWS - 1) nb.push(i + COLS);
      for (const j of nb) {
        if (s.walls[j] || S.closed[j]) continue;
        const ng = S.g[i] + 1;
        if (ng < S.g[j]) { S.g[j] = ng; S.came[j] = i; const h = H(j); S.open.push({ i: j, f: ng + h, h }); S.inOpen[j] = 1; }
      }
      return;
    }
    S.done = true; S.current = -1;
    status("No path!", "bad");
    setText("astar-len", "unreachable", "bad");
  }

  function randomMaze() {
    clearSearch();
    s.walls.fill(1);
    // recursive backtracker on odd cells
    const stack = [[1, 1]];
    s.walls[idx(1, 1)] = 0;
    while (stack.length) {
      const [c, r] = stack[stack.length - 1];
      const opts = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dc, dr]) => {
        const nc = c + dc, nr = r + dr;
        return nc > 0 && nc < COLS - 1 && nr > 0 && nr < ROWS - 1 && s.walls[idx(nc, nr)];
      });
      if (!opts.length) { stack.pop(); continue; }
      const [dc, dr] = opts[(Math.random() * opts.length) | 0];
      s.walls[idx(c + dc / 2, r + dr / 2)] = 0;
      s.walls[idx(c + dc, r + dr)] = 0;
      stack.push([c + dc, r + dr]);
    }
    // knock out some walls to create loops, so A* has choices
    for (let k = 0; k < 70; k++) {
      const c = 1 + ((Math.random() * (COLS - 2)) | 0), r = 1 + ((Math.random() * (ROWS - 2)) | 0);
      if ((c % 2) !== (r % 2)) s.walls[idx(c, r)] = 0;
    }
    s.start = idx(1, 1); s.goal = idx(COLS - 2, ROWS - 2);
  }

  function cellAt(e) {
    const p = v.pt(e);
    const c = Math.floor(p.x / CELL), r = Math.floor(p.y / CELL);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return -1;
    return idx(c, r);
  }

  const cv = v.canvas;
  cv.addEventListener("pointerdown", (e) => {
    const i = cellAt(e); if (i < 0) return;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    if (i === s.start) s.dragKind = "start";
    else if (i === s.goal) s.dragKind = "goal";
    else { s.dragKind = "paint"; s.paintVal = s.walls[i] ? 0 : 1; s.walls[i] = s.paintVal; }
    s.lastCell = i;
    clearSearch();
  });
  cv.addEventListener("pointermove", (e) => {
    if (!s.dragKind) return;
    const i = cellAt(e); if (i < 0 || i === s.lastCell) return;
    s.lastCell = i;
    if (s.dragKind === "paint") { if (i !== s.start && i !== s.goal) s.walls[i] = s.paintVal; }
    else if (!s.walls[i] && i !== s.start && i !== s.goal) s[s.dragKind] = i;
  });
  const up = () => { s.dragKind = null; };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);

  $("astar-find").addEventListener("click", beginSearch);
  $("astar-clear").addEventListener("click", () => { s.walls.fill(0); clearSearch(); });
  $("astar-maze").addEventListener("click", randomMaze);

  function draw() {
    const ctx = v.ctx;
    v.clear();
    const S = s.search;
    const onPath = new Uint8Array(N);
    if (s.path) for (const i of s.path) onPath[i] = 1;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = idx(c, r), x = c * CELL, y = r * CELL;
        let fill = null;
        if (s.walls[i]) fill = "#c4b5fd";
        else if (S && S.closed[i]) fill = "rgba(139,92,246,0.38)";
        else if (S && S.inOpen[i]) fill = "rgba(34,211,238,0.35)";
        if (fill) { ctx.fillStyle = fill; ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2); }
        else { ctx.fillStyle = "#14102a"; ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2); }
      }
    }
    if (S && S.current >= 0 && !S.done) {
      const c = S.current % COLS, r = (S.current / COLS) | 0;
      ctx.strokeStyle = C.amber; ctx.lineWidth = 2; ctx.strokeRect(c * CELL + 2, r * CELL + 2, CELL - 4, CELL - 4);
    }
    if (s.path) {
      ctx.strokeStyle = C.amber; ctx.lineWidth = 5; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.shadowColor = C.amber; ctx.shadowBlur = 10;
      ctx.beginPath();
      s.path.forEach((i, k) => {
        const x = (i % COLS) * CELL + CELL / 2, y = ((i / COLS) | 0) * CELL + CELL / 2;
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.stroke(); ctx.shadowBlur = 0;
    }
    const mark = (i, color, label) => {
      const x = (i % COLS) * CELL, y = ((i / COLS) | 0) * CELL;
      ctx.fillStyle = color; Lab.roundRect(ctx, x + 2, y + 2, CELL - 4, CELL - 4, 6); ctx.fill();
      ctx.fillStyle = "#0c0a17"; ctx.font = "700 13px 'Space Grotesk', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(label, x + CELL / 2, y + CELL / 2 + 1);
    };
    mark(s.start, C.green, "S");
    mark(s.goal, C.pink, "G");
  }

  v.onResize = draw;
  let first = true;
  return {
    show() {
      v.resize();
      if (first) { first = false; randomMaze(); beginSearch(); }
      draw();
    },
    frame() {
      if (s.search && !s.search.done) {
        for (let k = 0; k < speed.value && !s.search.done; k++) expand();
        setText("astar-visited", String(s.visitedCount));
      }
      draw();
    },
    _state: s,
  };
});
