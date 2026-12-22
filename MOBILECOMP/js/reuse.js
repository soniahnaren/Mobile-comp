/* Module 2 – Frequency reuse planning
 * Builds a hexagonal grid (axial coordinates, pointy-top cells), assigns every
 * cell to one of N channel groups using the (i, j) reuse lattice, and lists the
 * co-channel cells of each cell.
 */
(function () {
  const Sim = window.Sim;
  const SQ3 = Math.sqrt(3);

  /** Axial hex coordinate -> position in km (distance between neighbours = √3·R). */
  Sim.hexToKm = function (q, r, R) {
    return { x: R * SQ3 * (q + r / 2), y: R * 1.5 * r };
  };

  Sim.groupLabel = function (g) {
    return String.fromCharCode(65 + g); // A, B, C, ...
  };

  /**
   * Co-channel lattice: u = (i, j) and v = (-j, i + j) in axial coordinates.
   * Two cells share a channel group when their difference is a whole-number
   * combination of u and v. Reducing a cell into the lattice's fundamental
   * parallelogram gives a key that is identical for all cells of one group.
   */
  function groupKey(q, r, i, j, N) {
    const A = Math.floor(((i + j) * q + j * r) / N);
    const B = Math.floor((-j * q + i * r) / N);
    return (q - A * i + B * j) + ',' + (r - A * j - B * (i + j));
  }

  /** Builds the grid. `rings` overrides cfg.rings when given. */
  Sim.buildGrid = function (cfg, rings) {
    const K = rings || cfg.rings;
    const R = cfg.R, N = cfg.N, i = cfg.shift.i, j = cfg.shift.j;
    const cells = [];

    for (let q = -K; q <= K; q++) {
      for (let r = -K; r <= K; r++) {
        const s = -q - r;
        const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
        if (ring > K) continue;
        const p = Sim.hexToKm(q, r, R);
        cells.push({ q: q, r: r, x: p.x, y: p.y, ring: ring, angle: Math.atan2(p.y, p.x) });
      }
    }

    // Centre cell first, then ring by ring, so the centre is group A and its neighbours B, C, ...
    cells.sort(function (a, b) { return a.ring - b.ring || a.angle - b.angle; });

    const keyToGroup = new Map();
    cells.forEach(function (c, idx) {
      const key = groupKey(c.q, c.r, i, j, N);
      if (!keyToGroup.has(key)) keyToGroup.set(key, keyToGroup.size);
      c.group = keyToGroup.get(key);
      c.id = idx;
      c.name = 'C' + idx;
    });

    // Fixed channel assignment: group g gets channels g+1, g+1+N, g+1+2N, ...
    const groups = [];
    for (let g = 0; g < N; g++) {
      const ch = [];
      for (let c = g + 1; c <= cfg.S; c += N) ch.push(c);
      groups.push({ index: g, label: Sim.groupLabel(g), channels: ch });
    }

    const byGroup = {};
    cells.forEach(function (c) { (byGroup[c.group] = byGroup[c.group] || []).push(c.id); });
    cells.forEach(function (c) {
      c.channels = groups[c.group].channels.length;
      c.coChannel = byGroup[c.group].filter(function (id) { return id !== c.id; });
    });

    return { cells: cells, groups: groups, K: K, groupsShown: keyToGroup.size };
  };

  Sim.channelListText = function (ch) {
    if (ch.length <= 4) return ch.join(', ');
    return ch.slice(0, 3).join(', ') + ', … ' + ch[ch.length - 1];
  };
})();
