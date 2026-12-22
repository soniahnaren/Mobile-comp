/* Module 4 – Visualization and performance evaluation
 * Canvas network map, legend, metric cards, SIR-vs-N chart, configuration
 * comparison table and CSV export.
 */
(function () {
  const Sim = window.Sim;
  const SQ3 = Math.sqrt(3);

  Sim.fmt = function (v, d) {
    if (v === Infinity) return '∞';
    if (v === -Infinity) return '−∞';
    if (v === undefined || v === null || isNaN(v)) return '–';
    return v.toFixed(d === undefined ? 1 : d).replace('-', '−');
  };

  Sim.groupColor = function (g) {
    const hue = (g * 137.508 + 205) % 360; // golden-angle spread keeps neighbours distinct
    return 'hsl(' + hue.toFixed(0) + ', 62%, 80%)';
  };

  const RATING_FILL = { good: '#bfe6cc', fair: '#ffe39a', poor: '#f6b7b7' };
  const SEL_COLOR = '#d1495b';
  const CO_COLOR = '#1f3b57';

  function sizeCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  /* ---------------- Network map ---------------- */

  function MapView(canvas, tooltip, onSelect) {
    this.canvas = canvas;
    this.tip = tooltip;
    this.state = null;
    const self = this;
    canvas.addEventListener('click', function (e) {
      const id = self.hit(e);
      if (id >= 0) onSelect(id);
    });
    canvas.addEventListener('mousemove', function (e) { self.showTip(self.hit(e), e); });
    canvas.addEventListener('mouseleave', function () { self.tip.hidden = true; });
  }

  MapView.prototype.hit = function (e) {
    if (!this.state || !this.view) return -1;
    const rect = this.canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left - this.view.ox) / this.view.scale;
    const y = (e.clientY - rect.top - this.view.oy) / this.view.scale;
    let best = -1, bestD = Infinity;
    this.state.grid.cells.forEach(function (c) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestD) { bestD = d; best = c.id; }
    });
    return bestD <= this.state.cfg.R ? best : -1;
  };

  MapView.prototype.showTip = function (id, e) {
    if (id < 0) { this.tip.hidden = true; this.canvas.style.cursor = 'default'; return; }
    this.canvas.style.cursor = 'pointer';
    const s = this.state, c = s.grid.cells[id], g = s.grid.groups[c.group];
    this.tip.innerHTML =
      '<b>' + c.name + (c.ring === 0 ? ' (centre)' : '') + ' · Group ' + g.label + '</b><br>' +
      'Channels: ' + g.channels.length + ' (' + Sim.channelListText(g.channels) + ')<br>' +
      'Co-channel cells in grid: ' + c.coChannel.length + '<br>' +
      'SIR ' + Sim.fmt(c.sirDb) + ' dB · SINR ' + Sim.fmt(c.sinrDb) + ' dB · ' + Sim.RATING_TEXT[c.rating];
    this.tip.hidden = false;
    const rect = this.canvas.getBoundingClientRect();
    let left = e.clientX - rect.left + 14, top = e.clientY - rect.top + 14;
    const tw = this.tip.offsetWidth, th = this.tip.offsetHeight;
    if (left + tw > rect.width - 4) left = e.clientX - rect.left - tw - 14;
    if (top + th > rect.height - 4) top = e.clientY - rect.top - th - 14;
    this.tip.style.left = Math.max(4, left) + 'px';
    this.tip.style.top = Math.max(4, top) + 'px';
  };

  function hexPath(ctx, x, y, r) {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (60 * k - 30) * Math.PI / 180;
      const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  MapView.prototype.render = function (state) {
    this.state = state;
    const c0 = sizeCanvas(this.canvas), ctx = c0.ctx, w = c0.w, h = c0.h;
    const grid = state.grid, cfg = state.cfg, R = cfg.R;

    let maxX = 0, maxY = 0;
    grid.cells.forEach(function (c) { maxX = Math.max(maxX, Math.abs(c.x)); maxY = Math.max(maxY, Math.abs(c.y)); });
    maxX += R * SQ3 / 2; maxY += R;
    const scale = Math.min((w - 24) / (2 * maxX), (h - 24) / (2 * maxY));
    const view = (this.view = { scale: scale, ox: w / 2, oy: h / 2 });
    const px = function (c) { return { x: view.ox + c.x * scale, y: view.oy + c.y * scale }; };
    const rpx = R * scale;

    const sel = grid.cells[state.selected];
    const coSet = new Set(sel ? sel.coChannel : []);
    const focus = state.mode === 'groups' && sel;

    // Cells
    grid.cells.forEach(function (c) {
      const p = px(c);
      hexPath(ctx, p.x, p.y, rpx);
      ctx.globalAlpha = focus && c.id !== sel.id && !coSet.has(c.id) ? 0.35 : 1;
      ctx.fillStyle = state.mode === 'groups' ? Sim.groupColor(c.group) : RATING_FILL[c.rating];
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    });

    // Reuse distance overlay
    if (state.showD && sel && sel.coChannel.length) {
      const sp = px(sel);
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(209, 73, 91, .75)';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sel.nearestCo * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = SEL_COLOR;
      ctx.lineWidth = 2;
      let labelled = false;
      sel.coChannel.forEach(function (id) {
        const o = grid.cells[id];
        const d = Math.hypot(o.x - sel.x, o.y - sel.y);
        if (d > sel.nearestCo * 1.01) return;
        const op = px(o);
        ctx.beginPath(); ctx.moveTo(sp.x, sp.y); ctx.lineTo(op.x, op.y); ctx.stroke();
        if (!labelled) {
          labelled = true;
          const mx = (sp.x + op.x) / 2, my = (sp.y + op.y) / 2;
          const text = 'D = ' + Sim.fmt(d, 2) + ' km';
          ctx.font = '600 12px Segoe UI, system-ui, sans-serif';
          const tw = ctx.measureText(text).width;
          ctx.fillStyle = 'rgba(255,255,255,.92)';
          ctx.fillRect(mx - tw / 2 - 5, my - 10, tw + 10, 20);
          ctx.fillStyle = SEL_COLOR;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(text, mx, my);
        }
      });
      ctx.restore();
    }

    // Outlines: co-channel then selected on top
    if (sel) {
      coSet.forEach(function (id) {
        const p = px(grid.cells[id]);
        hexPath(ctx, p.x, p.y, rpx - 2);
        ctx.lineWidth = 3; ctx.strokeStyle = CO_COLOR; ctx.stroke();
      });
      const p = px(sel);
      hexPath(ctx, p.x, p.y, rpx - 2);
      ctx.lineWidth = 4; ctx.strokeStyle = SEL_COLOR; ctx.stroke();
    }

    // Labels and base stations
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    grid.cells.forEach(function (c) {
      const p = px(c);
      const dim = focus && c.id !== sel.id && !coSet.has(c.id);
      ctx.fillStyle = dim ? 'rgba(27,38,51,.45)' : '#1b2633';
      if (rpx >= 14) {
        const big = Math.max(10, Math.min(20, rpx * 0.4));
        if (state.mode === 'sinr' && rpx >= 24) {
          ctx.font = '700 ' + big.toFixed(0) + 'px Segoe UI, system-ui, sans-serif';
          ctx.fillText(Sim.groupLabel(c.group), p.x, p.y - big * 0.45);
          ctx.font = '600 ' + Math.max(9, Math.min(13, rpx * 0.27)).toFixed(0) + 'px Segoe UI, system-ui, sans-serif';
          ctx.fillText(Sim.fmt(c.sinrDb) + ' dB', p.x, p.y + big * 0.6);
        } else {
          ctx.font = '700 ' + big.toFixed(0) + 'px Segoe UI, system-ui, sans-serif';
          ctx.fillText(Sim.groupLabel(c.group), p.x, p.y - (rpx >= 26 ? 4 : 0));
        }
      }
      if (rpx >= 26 && state.mode === 'groups') {
        ctx.beginPath();
        ctx.arc(p.x, p.y + rpx * 0.42, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  };

  Sim.MapView = MapView;

  /* ---------------- Legend ---------------- */

  Sim.renderLegend = function (el, state) {
    let html = '';
    if (state.mode === 'groups') {
      const n = Math.min(state.cfg.N, state.grid.groupsShown);
      for (let g = 0; g < n; g++) {
        html += '<span class="item"><span class="swatch" style="background:' + Sim.groupColor(g) + '"></span>Group ' + Sim.groupLabel(g) + '</span>';
      }
      html += '<span class="item"><span class="swatch outline-sel"></span>Selected cell</span>';
      html += '<span class="item"><span class="swatch outline-co"></span>Co-channel cells</span>';
    } else {
      html += '<span class="item"><span class="swatch" style="background:' + RATING_FILL.good + '"></span>Good: SINR ≥ 18 dB</span>';
      html += '<span class="item"><span class="swatch" style="background:' + RATING_FILL.fair + '"></span>Fair: 10–18 dB</span>';
      html += '<span class="item"><span class="swatch" style="background:' + RATING_FILL.poor + '"></span>Poor: &lt; 10 dB</span>';
      const k = state.analysis.counts;
      html += '<span class="item"><b>' + k.good + '</b>&nbsp;good · <b>' + k.fair + '</b>&nbsp;fair · <b>' + k.poor + '</b>&nbsp;poor of ' + state.analysis.total + ' cells</span>';
    }
    el.innerHTML = html;
  };

  /* ---------------- Metric cards ---------------- */

  Sim.renderCards = function (el, state) {
    const cfg = state.cfg, tb = state.tb, c = state.grid.cells[state.selected];
    const g = state.grid.groups[c.group];
    const cards = [
      { k: 'Reuse distance D', v: Sim.fmt(tb.D, 2), u: 'km', note: 'D = R·√(3N)' },
      { k: 'Reuse ratio D/R', v: Sim.fmt(tb.Q, 2), u: '', note: 'Q = √(3N), i = ' + cfg.shift.i + ', j = ' + cfg.shift.j },
      { k: 'Textbook SIR', v: Sim.fmt(tb.sirDb), u: 'dB', note: '(D/R)ⁿ / 6 with n = ' + cfg.n, hl: true },
      { k: 'Simulated SIR', v: Sim.fmt(c.sirDb), u: 'dB', note: 'Worst corner, ' + c.coChannel.length + ' co-channel cells', hl: true },
      { k: 'SINR', v: Sim.fmt(c.sinrDb), u: 'dB', note: 'Noise floor ' + Sim.fmt(state.analysis.noiseDbm) + ' dBm', hl: true },
      { k: 'Signal at cell edge', v: Sim.fmt(c.signalDbm), u: 'dBm', note: Sim.MODELS[cfg.model] + ' model' },
      { k: 'Interference', v: Sim.fmt(c.interfDbm), u: 'dBm', note: 'Sum over co-channel cells' },
      { k: 'Channels per cell', v: String(g.channels.length), u: '', note: 'S / N = ' + cfg.S + ' / ' + cfg.N },
      { k: 'Signal quality', badge: c.rating, note: 'Rated on SINR' }
    ];
    el.innerHTML = cards.map(function (x) {
      const val = x.badge
        ? '<span class="badge ' + x.badge + '">' + Sim.RATING_TEXT[x.badge] + '</span>'
        : x.v + (x.u ? '<small>' + x.u + '</small>' : '');
      return '<div class="card' + (x.hl ? ' hl' : '') + '"><div class="k">' + x.k + '</div><div class="v">' + val + '</div><div class="note">' + x.note + '</div></div>';
    }).join('');
  };

  /* ---------------- SIR vs N chart ---------------- */

  Sim.drawChart = function (canvas, data, currentN) {
    const c0 = sizeCanvas(canvas), ctx = c0.ctx, w = c0.w, h = c0.h;
    const m = { l: 46, r: 12, t: 34, b: 40 };
    const pw = w - m.l - m.r, ph = h - m.t - m.b;
    const vals = [];
    data.forEach(function (d) { vals.push(d.textbook); if (isFinite(d.simulated)) vals.push(d.simulated); });
    const step = 5;
    const lo = Math.min(0, Math.floor(Math.min.apply(null, vals) / step) * step);
    const hi = Math.ceil((Math.max.apply(null, vals.concat([Sim.THRESHOLDS.good])) + 2) / step) * step;
    const yOf = function (v) { return m.t + ph - (v - lo) / (hi - lo) * ph; };
    const font = 'Segoe UI, system-ui, sans-serif';

    // Grid + y labels
    ctx.font = '12px ' + font;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const gridStep = hi - lo > 60 ? 10 : 5;
    for (let v = lo; v <= hi; v += gridStep) {
      const y = yOf(v);
      ctx.strokeStyle = v === 0 ? '#9aa8b6' : '#e6ebf1';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(m.l, y); ctx.lineTo(w - m.r, y); ctx.stroke();
      ctx.fillStyle = '#5d6b7a';
      ctx.fillText(String(v), m.l - 6, y);
    }
    ctx.save();
    ctx.translate(12, m.t + ph / 2); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center'; ctx.fillText('SIR (dB)', 0, 0);
    ctx.restore();

    // Bars
    const slot = pw / data.length, bw = Math.min(16, slot * 0.32);
    data.forEach(function (d, i) {
      const cx = m.l + slot * i + slot / 2;
      if (d.N === currentN) {
        ctx.fillStyle = 'rgba(28,117,188,.08)';
        ctx.fillRect(m.l + slot * i + 2, m.t, slot - 4, ph);
      }
      const bars = [[d.textbook, '#1c75bc', cx - bw - 1], [d.simulated, '#f28c28', cx + 1]];
      bars.forEach(function (b) {
        if (!isFinite(b[0])) return;
        const y0 = yOf(0), y1 = yOf(b[0]);
        ctx.fillStyle = b[1];
        ctx.fillRect(b[2], Math.min(y0, y1), bw, Math.max(1, Math.abs(y1 - y0)));
      });
      if (d.N === currentN) {
        ctx.fillStyle = '#1b2633';
        ctx.font = '600 11px ' + font;
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        const top = Math.min(yOf(d.textbook), isFinite(d.simulated) ? yOf(d.simulated) : Infinity, yOf(0));
        ctx.fillText(Sim.fmt(d.textbook) + ' / ' + Sim.fmt(d.simulated), cx, top - 3);
      }
      ctx.fillStyle = d.N === currentN ? '#1c75bc' : '#5d6b7a';
      ctx.font = (d.N === currentN ? '700 ' : '') + '12px ' + font;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(String(d.N), cx, m.t + ph + 6);
    });
    ctx.fillStyle = '#5d6b7a'; ctx.font = '12px ' + font;
    ctx.fillText('Cluster size N', m.l + pw / 2, m.t + ph + 22);

    // 18 dB target
    const ty = yOf(Sim.THRESHOLDS.good);
    ctx.save();
    ctx.setLineDash([5, 4]); ctx.strokeStyle = '#c53030'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(m.l, ty); ctx.lineTo(w - m.r, ty); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#c53030'; ctx.font = '600 11px ' + font;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('18 dB target', m.l + 4, ty - 2);

    // Legend
    ctx.textBaseline = 'middle'; ctx.font = '12px ' + font;
    const items = [['Textbook (D/R)ⁿ/6', '#1c75bc'], ['Simulated, centre cell', '#f28c28']];
    let lx = m.l;
    items.forEach(function (it) {
      ctx.fillStyle = it[1]; ctx.fillRect(lx, 10, 12, 12);
      ctx.fillStyle = '#34414f'; ctx.textAlign = 'left'; ctx.fillText(it[0], lx + 17, 16);
      lx += ctx.measureText(it[0]).width + 36;
    });
  };

  /* ---------------- Compare table ---------------- */

  Sim.snapshot = function (state, name) {
    const cfg = state.cfg, c = state.grid.cells[0], k = state.analysis.counts;
    return {
      name: name,
      rows: [
        ['Cluster size N', cfg.N + ' (i=' + cfg.shift.i + ', j=' + cfg.shift.j + ')'],
        ['Cell radius R', cfg.R + ' km'],
        ['Propagation model', Sim.MODELS[cfg.model]],
        ['Path-loss exponent n', String(cfg.n)],
        ['Transmit power', cfg.Pt + ' dBm'],
        ['Channels per cell', String(state.grid.groups[0].channels.length)],
        ['Reuse distance D', Sim.fmt(state.tb.D, 2) + ' km'],
        ['D/R', Sim.fmt(state.tb.Q, 2)],
        ['Textbook SIR', Sim.fmt(state.tb.sirDb) + ' dB'],
        ['Simulated SIR (centre)', Sim.fmt(c.sirDb) + ' dB'],
        ['SINR (centre)', Sim.fmt(c.sinrDb) + ' dB'],
        ['Quality (centre)', Sim.RATING_TEXT[c.rating]],
        ['Cells good / fair / poor', k.good + ' / ' + k.fair + ' / ' + k.poor]
      ]
    };
  };

  Sim.renderCompare = function (el, snaps) {
    if (!snaps.length) {
      el.innerHTML = '<p class="empty">Press <b>Save to compare</b> to store the current configuration. Save up to 3 and compare them side by side.</p>';
      return;
    }
    let html = '<div class="cmp-scroll"><table class="cmp"><thead><tr><th>Metric</th>';
    snaps.forEach(function (s, i) {
      html += '<th>' + s.name + '<button class="rm" data-rm="' + i + '" title="Remove" aria-label="Remove ' + s.name + '">✕</button></th>';
    });
    html += '</tr></thead><tbody>';
    snaps[0].rows.forEach(function (row, r) {
      html += '<tr><td>' + row[0] + '</td>';
      snaps.forEach(function (s) { html += '<td>' + s.rows[r][1] + '</td>'; });
      html += '</tr>';
    });
    el.innerHTML = html + '</tbody></table></div>';
  };

  /* ---------------- CSV export ---------------- */

  function csvNum(v, d) {
    if (v === Infinity) return 'inf';
    if (v === -Infinity) return '-inf';
    return v.toFixed(d);
  }

  Sim.toCsv = function (state) {
    const cfg = state.cfg, tb = state.tb, grid = state.grid, a = state.analysis;
    const rows = [[
      'cell', 'q', 'r', 'ring', 'x_km', 'y_km', 'group', 'channels', 'channel_list',
      'co_channel_cells', 'nearest_co_channel_km', 'signal_dBm', 'interference_dBm', 'SIR_dB', 'SINR_dB', 'rating'
    ]];
    grid.cells.forEach(function (c) {
      const g = grid.groups[c.group];
      rows.push([
        c.name, c.q, c.r, c.ring, csvNum(c.x, 3), csvNum(c.y, 3), g.label, g.channels.length, g.channels.join(' '),
        c.coChannel.length, csvNum(c.nearestCo, 3), csvNum(c.signalDbm, 2), csvNum(c.interfDbm, 2),
        csvNum(c.sirDb, 2), csvNum(c.sinrDb, 2), Sim.RATING_TEXT[c.rating]
      ]);
    });
    rows.push([]);
    rows.push(['summary', 'value']);
    [
      ['cluster_size_N', cfg.N], ['shift_i', cfg.shift.i], ['shift_j', cfg.shift.j],
      ['cell_radius_km', cfg.R], ['transmit_power_dBm', cfg.Pt], ['total_channels', cfg.S],
      ['propagation_model', Sim.MODELS[cfg.model]], ['path_loss_exponent', cfg.n], ['frequency_MHz', cfg.f],
      ['bandwidth_kHz', cfg.bw], ['noise_figure_dB', cfg.nf], ['grid_rings', grid.K], ['cells', a.total],
      ['reuse_distance_km', csvNum(tb.D, 3)], ['reuse_ratio_D_over_R', csvNum(tb.Q, 3)],
      ['textbook_SIR_dB', csvNum(tb.sirDb, 2)], ['noise_floor_dBm', csvNum(a.noiseDbm, 2)],
      ['cells_good', a.counts.good], ['cells_fair', a.counts.fair], ['cells_poor', a.counts.poor]
    ].forEach(function (r) { rows.push(r); });

    return rows.map(function (r) {
      return r.map(function (v) {
        const s = String(v);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    }).join('\r\n');
  };

  Sim.downloadCsv = function (state) {
    const blob = new Blob(['﻿' + Sim.toCsv(state)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'frequency-reuse-N' + state.cfg.N + '-results.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };
})();
