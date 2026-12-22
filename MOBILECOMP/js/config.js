/* Module 1 – Cellular network configuration
 * Holds defaults, limits and validation for every input. The other modules
 * only read the validated config object returned by Sim.readConfig().
 */
(function () {
  const Sim = (window.Sim = window.Sim || {});

  // Cluster sizes that satisfy N = i² + ij + j²
  Sim.VALID_N = [1, 3, 4, 7, 9, 12, 13, 16, 19, 21];

  /** Returns the shift parameters {i, j} for a cluster size, or null if N is invalid. */
  Sim.shiftFor = function (N) {
    for (let i = 1; i * i <= N; i++) {
      for (let j = 0; j <= i; j++) {
        if (i * i + i * j + j * j === N) return { i: i, j: j };
      }
    }
    return null;
  };

  Sim.FIELDS = {
    R:     { label: 'Cell radius',         min: 0.5, max: 10,    unit: 'km' },
    Pt:    { label: 'Transmit power',      min: 20,  max: 50,    unit: 'dBm' },
    S:     { label: 'Total channels',      min: 50,  max: 1000,  unit: '', int: true },
    rings: { label: 'Grid size',           min: 2,   max: 6,     unit: 'rings', int: true },
    n:     { label: 'Path-loss exponent',  min: 2,   max: 5,     unit: '' },
    f:     { label: 'Carrier frequency',   min: 150, max: 2000,  unit: 'MHz' },
    hb:    { label: 'Base station height', min: 30,  max: 200,   unit: 'm' },
    hm:    { label: 'Mobile height',       min: 1,   max: 10,    unit: 'm' },
    bw:    { label: 'Bandwidth',           min: 10,  max: 20000, unit: 'kHz' },
    nf:    { label: 'Noise figure',        min: 0,   max: 20,    unit: 'dB' }
  };

  Sim.DEFAULTS = {
    N: 7, R: 2, Pt: 43, S: 420, rings: 3,
    model: 'logdist', n: 4, f: 900, hb: 30, hm: 1.5,
    bw: 200, nf: 7
  };

  Sim.MODELS = {
    logdist: 'Log-distance',
    free: 'Free-space',
    hata: 'Okumura–Hata (urban)'
  };

  Sim.setDefaults = function () {
    Object.keys(Sim.DEFAULTS).forEach(function (k) {
      const el = document.getElementById(k);
      if (el) el.value = Sim.DEFAULTS[k];
    });
  };

  /** Reads and validates every input. Returns { cfg, errors, warnings }. */
  Sim.readConfig = function () {
    const cfg = {};
    const errors = [];
    const warnings = [];

    Object.keys(Sim.FIELDS).forEach(function (k) {
      const spec = Sim.FIELDS[k];
      const el = document.getElementById(k);
      const raw = String(el.value).trim();
      const v = Number(raw);
      let msg = null;
      if (raw === '' || !isFinite(v)) msg = spec.label + ' must be a number.';
      else if (v < spec.min || v > spec.max) {
        msg = spec.label + ' must be between ' + spec.min + ' and ' + spec.max + (spec.unit ? ' ' + spec.unit : '') + '.';
      } else if (spec.int && !Number.isInteger(v)) msg = spec.label + ' must be a whole number.';
      el.classList.toggle('invalid', !!msg);
      if (msg) errors.push(msg);
      else cfg[k] = v;
    });

    cfg.N = Number(document.getElementById('N').value);
    cfg.shift = Sim.shiftFor(cfg.N);
    if (!cfg.shift) errors.push('N = ' + cfg.N + ' is not a valid cluster size (N must equal i² + ij + j²).');

    cfg.model = document.getElementById('model').value;
    if (!Sim.MODELS[cfg.model]) errors.push('Unknown propagation model.');

    if (cfg.model === 'hata' && !errors.length) {
      if (cfg.f < 150 || cfg.f > 1500) warnings.push('Okumura–Hata is defined for 150–1500 MHz, so results at ' + cfg.f + ' MHz are extrapolated.');
      if (cfg.R < 1) warnings.push('Okumura–Hata is defined for distances of 1–20 km, so the cell-edge signal for R < 1 km is extrapolated.');
    }

    return { cfg: cfg, errors: errors, warnings: warnings };
  };
})();
