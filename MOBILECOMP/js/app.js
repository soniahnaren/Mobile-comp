/* Wires the four modules to the page: read inputs -> build grid -> analyse -> render. */
(function () {
  const Sim = window.Sim;
  const $ = function (id) { return document.getElementById(id); };

  const ui = { mode: 'groups', showD: true, selected: 0, snapshots: [], saved: 0 };
  let current = null; // last valid simulation state
  let queued = false;

  const OUTPUTS = {
    R: function (v) { return v + ' km'; },
    Pt: function (v) { return v + ' dBm'; },
    n: function (v) { return Number(v).toFixed(1); },
    rings: function (v) { return v + ' rings'; }
  };

  function populateN() {
    const sel = $('N');
    Sim.VALID_N.forEach(function (N) {
      const s = Sim.shiftFor(N);
      const o = document.createElement('option');
      o.value = N;
      o.textContent = 'N = ' + N + '   (i = ' + s.i + ', j = ' + s.j + ')';
      sel.appendChild(o);
    });
  }

  function updateOutputs() {
    Object.keys(OUTPUTS).forEach(function (k) { $(k + '_out').textContent = OUTPUTS[k]($(k).value); });
    $('hataFields').hidden = $('model').value !== 'hata';
  }

  function compute() {
    queued = false;
    updateOutputs();
    const res = Sim.readConfig();
    $('errors').innerHTML = res.errors.map(function (e) { return '<p>' + e + '</p>'; }).join('');
    if (res.errors.length) return; // keep showing the last valid result

    const cfg = res.cfg;
    const warnings = res.warnings.slice();
    // The first ring of co-channel cells sits i + j rings from a cell, so the grid
    // must be at least that big for the centre cell to see any interference.
    const need = cfg.shift.i + cfg.shift.j;
    if (cfg.rings < need) {
      warnings.push('Grid enlarged from ' + cfg.rings + ' to ' + need + ' rings so the centre cell has its full first ring of co-channel cells for N = ' + cfg.N + '.');
      cfg.rings = need;
    }
    const grid = Sim.buildGrid(cfg);
    const analysis = Sim.analyze(grid, cfg);
    if (grid.groupsShown < cfg.N) {
      warnings.push('Only ' + grid.groupsShown + ' of the ' + cfg.N + ' channel groups fit in this grid.');
    }
    if (ui.selected >= grid.cells.length) ui.selected = 0;

    current = {
      cfg: cfg, grid: grid, analysis: analysis, tb: Sim.textbook(cfg),
      warnings: warnings, chart: Sim.sirVsN(cfg)
    };
    render();
  }

  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(compute);
  }

  function render() {
    if (!current) return;
    const state = Object.assign({}, current, { mode: ui.mode, showD: ui.showD, selected: ui.selected });
    map.render(state);
    Sim.renderLegend($('legend'), state);
    Sim.renderCards($('cards'), state);
    const c = state.grid.cells[state.selected];
    $('selLabel').textContent = '· ' + c.name + (c.ring === 0 ? ' (centre)' : '') + ', group ' + Sim.groupLabel(c.group);
    $('warnings').innerHTML = state.warnings.map(function (w) { return '<p>' + w + '</p>'; }).join('');
    Sim.drawChart($('chart'), state.chart, state.cfg.N);
    Sim.renderCompare($('compare'), ui.snapshots);
  }

  const map = new Sim.MapView($('map'), $('tooltip'), function (id) {
    ui.selected = id;
    render();
  });

  // Inputs
  populateN();
  Sim.setDefaults();
  document.querySelectorAll('.controls input, .controls select').forEach(function (el) {
    el.addEventListener('input', schedule);
    el.addEventListener('change', schedule);
  });

  $('btnReset').addEventListener('click', function () {
    Sim.setDefaults();
    ui.selected = 0;
    schedule();
  });

  document.querySelectorAll('.seg button').forEach(function (b) {
    b.addEventListener('click', function () {
      ui.mode = b.dataset.mode;
      document.querySelectorAll('.seg button').forEach(function (x) { x.classList.toggle('active', x === b); });
      render();
    });
  });

  $('showD').addEventListener('change', function (e) { ui.showD = e.target.checked; render(); });

  $('btnSave').addEventListener('click', function () {
    if (!current) return;
    ui.saved += 1;
    ui.snapshots.push(Sim.snapshot(current, 'Config ' + ui.saved));
    if (ui.snapshots.length > 3) ui.snapshots.shift();
    Sim.renderCompare($('compare'), ui.snapshots);
  });

  $('compare').addEventListener('click', function (e) {
    const i = e.target.getAttribute('data-rm');
    if (i === null) return;
    ui.snapshots.splice(Number(i), 1);
    Sim.renderCompare($('compare'), ui.snapshots);
  });

  $('btnCsv').addEventListener('click', function () { if (current) Sim.downloadCsv(current); });

  window.addEventListener('resize', function () { requestAnimationFrame(render); });

  compute();
})();
