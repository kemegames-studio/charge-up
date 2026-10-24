/* Cable solver: finds non-crossing paths from every charger to the phone (depth-first, with a step budget).
   Used by the Hint power-up, and so the hopping phone only lands where the level can still be finished. */
const cellKey = (x, y) => x + "," + y;

/* outlets: [{x,y,id}], phone: {x,y}, walls: [{x,y}], fixed: {id: path} kept as they are.
   Returns {id: [{x,y}, ...]} covering every outlet, or null if none is found within the budget. */
function solveBoard(outlets, phone, walls, fixed, budget) {
  const pk = cellKey(phone.x, phone.y);
  const blocked = new Set(walls.map((w) => cellKey(w.x, w.y)));
  outlets.forEach((o) => blocked.add(cellKey(o.x, o.y)));
  if (blocked.has(pk)) return null;

  const used = new Set();
  const result = {};
  for (const id in fixed || {}) {
    result[id] = fixed[id];
    fixed[id].forEach((p) => { const k = cellKey(p.x, p.y); if (k !== pk) used.add(k); });
  }
  const dist = (o) => Math.abs(o.x - phone.x) + Math.abs(o.y - phone.y);
  const todo = outlets.filter((o) => !result[o.id]).sort((a, b) => dist(a) - dist(b));
  let steps = budget || 80000;

  function route(i) {
    if (i === todo.length) return true;
    const o = todo[i];
    const path = [{ x: o.x, y: o.y }];
    function dfs(x, y) {
      if (--steps < 0) return false;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .sort((a, b) => (Math.abs(x + a[0] - phone.x) + Math.abs(y + a[1] - phone.y)) -
                        (Math.abs(x + b[0] - phone.x) + Math.abs(y + b[1] - phone.y)));
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const k = cellKey(nx, ny);
        if (k === pk) {
          path.push({ x: nx, y: ny });
          result[o.id] = path.slice();
          if (route(i + 1)) return true;
          path.pop(); delete result[o.id];
          continue;
        }
        if (blocked.has(k) || used.has(k)) continue;
        used.add(k); path.push({ x: nx, y: ny });
        if (dfs(nx, ny)) return true;
        path.pop(); used.delete(k);
      }
      return false;
    }
    return dfs(o.x, o.y);
  }
  return route(0) ? result : null;
}

/* Where may the phone hop next? Any free cell one or two steps away from which the level is still solvable.
   Returns a cell, or null to stay put. */
function pickHop(outlets, phone, walls) {
  const taken = new Set([...walls, ...outlets].map((p) => cellKey(p.x, p.y)));
  const options = [];
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d < 1 || d > 2) continue;
      const x = phone.x + dx, y = phone.y + dy;
      if (x < 0 || y < 0 || x >= GRID || y >= GRID || taken.has(cellKey(x, y))) continue;
      options.push({ x, y });
    }
  }
  for (let i = options.length - 1; i > 0; i--) {   // shuffle, then take the first solvable one
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options.find((c) => solveBoard(outlets, c, walls, null, 20000)) || null;
}
