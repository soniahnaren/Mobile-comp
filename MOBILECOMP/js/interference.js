/* Module 3 – Interference and signal quality analysis
 * Reuse distance, textbook SIR, path-loss models, and the per-cell simulated
 * SIR / SINR (worst corner of each cell, interference from every co-channel cell).
 */
(function () {
  const Sim = window.Sim;
  const log10 = Math.log10;

  Sim.THRESHOLDS = { good: 18, fair: 10 }; // SINR in dB

  Sim.dbmToMw = function (dbm) { return Math.pow(10, dbm / 10); };
  Sim.mwToDbm = function (mw) { return 10 * log10(mw); };

  function freeSpace(dKm, fMHz) {
    return 20 * log10(dKm) + 20 * log10(fMHz) + 32.44;
  }

  /** Path loss in dB at distance dKm for the selected model. */
  Sim.pathLoss = function (dKm, cfg) {
    const d = Math.max(dKm, 0.001);
    if (cfg.model === 'free') return freeSpace(d, cfg.f);
    if (cfg.model === 'logdist') {
      const d0 = 0.1; // 100 m reference distance
      if (d <= d0) return freeSpace(d, cfg.f);
      return freeSpace(d0, cfg.f) + 10 * cfg.n * log10(d / d0);
    }
    // Okumura–Hata, urban, small/medium city
    const lf = log10(cfg.f), lhb = log10(cfg.hb);
    const ahm = (1.1 * lf - 0.7) * cfg.hm - (1.56 * lf - 0.8);
    return 69.55 + 26.16 * lf - 13.82 * lhb - ahm + (44.9 - 6.55 * lhb) * log10(d);
  };

  /** Thermal noise floor in dBm. */
  Sim.noiseDbm = function (cfg) {
    return -174 + 10 * log10(cfg.bw * 1000) + cfg.nf;
  };

  /** Textbook values: D = R√(3N), Q = √(3N), SIR = Qⁿ / 6. */
  Sim.textbook = function (cfg) {
    const Q = Math.sqrt(3 * cfg.N);
    const sir = Math.pow(Q, cfg.n) / 6;
    return { D: Q * cfg.R, Q: Q, sirLin: sir, sirDb: 10 * log10(sir) };
  };

  Sim.rate = function (sinrDb) {
    if (sinrDb >= Sim.THRESHOLDS.good) return 'good';
    if (sinrDb >= Sim.THRESHOLDS.fair) return 'fair';
    return 'poor';
  };
  Sim.RATING_TEXT = { good: 'Good', fair: 'Fair', poor: 'Poor' };

  // The 6 corners of a pointy-top hexagon (unit radius)
  const CORNERS = [0, 1, 2, 3, 4, 5].map(function (k) {
    const a = (60 * k - 30) * Math.PI / 180;
    return [Math.cos(a), Math.sin(a)];
  });

  /** Computes signal, interference, SIR and SINR for one cell (mutates the cell). */
  Sim.analyzeCell = function (c, grid, cfg, ctx) {
    let worst = null;
    for (let k = 0; k < CORNERS.length; k++) {
      const ux = c.x + CORNERS[k][0] * cfg.R;
      const uy = c.y + CORNERS[k][1] * cfg.R;
      let I = 0;
      for (let m = 0; m < c.coChannel.length; m++) {
        const o = grid.cells[c.coChannel[m]];
        const d = Math.hypot(o.x - ux, o.y - uy);
        I += Sim.dbmToMw(cfg.Pt - Sim.pathLoss(d, cfg));
      }
      const sinr = ctx.Smw / (I + ctx.noiseMw);
      if (!worst || sinr < worst.sinr) worst = { sinr: sinr, I: I };
    }

    let nearest = Infinity;
    c.coChannel.forEach(function (id) {
      const o = grid.cells[id];
      nearest = Math.min(nearest, Math.hypot(o.x - c.x, o.y - c.y));
    });

    c.signalDbm = ctx.Sdbm;
    c.interfDbm = worst.I > 0 ? Sim.mwToDbm(worst.I) : -Infinity;
    c.sirDb = worst.I > 0 ? 10 * log10(ctx.Smw / worst.I) : Infinity;
    c.sinrDb = 10 * log10(worst.sinr);
    c.rating = Sim.rate(c.sinrDb);
    c.nearestCo = nearest;
    return c;
  };

  function context(cfg) {
    const Sdbm = cfg.Pt - Sim.pathLoss(cfg.R, cfg); // user at the cell edge
    const nDbm = Sim.noiseDbm(cfg);
    return { Sdbm: Sdbm, Smw: Sim.dbmToMw(Sdbm), noiseDbm: nDbm, noiseMw: Sim.dbmToMw(nDbm) };
  }

  /** Analyses every cell of the grid and returns a summary. */
  Sim.analyze = function (grid, cfg) {
    const ctx = context(cfg);
    const counts = { good: 0, fair: 0, poor: 0 };
    grid.cells.forEach(function (c) {
      Sim.analyzeCell(c, grid, cfg, ctx);
      counts[c.rating]++;
    });
    return { signalDbm: ctx.Sdbm, noiseDbm: ctx.noiseDbm, counts: counts, total: grid.cells.length };
  };

  /**
   * SIR against cluster size for the chart: textbook value and the simulated
   * centre-cell value. The grid is enlarged when needed so the first ring of
   * co-channel cells is always included.
   */
  Sim.sirVsN = function (cfg) {
    return Sim.VALID_N.map(function (N) {
      const shift = Sim.shiftFor(N);
      const c2 = Object.assign({}, cfg, { N: N, shift: shift });
      const grid = Sim.buildGrid(c2, Math.max(cfg.rings, shift.i + shift.j));
      const centre = Sim.analyzeCell(grid.cells[0], grid, c2, context(c2));
      return { N: N, textbook: Sim.textbook(c2).sirDb, simulated: centre.sirDb };
    });
  };
})();
