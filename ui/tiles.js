// ==========================================================================
// PonderSPL — Shared Tile System
// Used by BOTH the main window (index.html) and the Breakout HUD (hud.html),
// so every tile type, time window and color rule is identical in both.
// ==========================================================================
(function (global) {
  'use strict';

  // ---------------------------------------------------------------- catalog
  const TILE_TYPES = [
    { key: 'dBA',     label: 'A-Weighted (dBA)' },
    { key: 'dBC',     label: 'C-Weighted (dBC)' },
    { key: 'dBZ',     label: 'Z-Weighted (dBZ)' },
    { key: 'CA',      label: 'C − A  Sub-Bass Balance' },
    { key: 'LCpk',    label: 'C-Weighted Peak (LCpk)' },
    { key: 'Leq',     label: 'Leq (A-Weighted)' },
    { key: 'History', label: 'SPL History Over Time' },
    { key: 'RTA',     label: '1/3-Oct RTA Spectrum' }
  ];

  // Exponential time weightings (IEC Fast / Slow, plus a 2000 ms extra-slow)
  const EXP_WINDOWS = [
    { id: 'fast',  label: 'Fast (125 ms)',   short: 'FAST 125ms'  },
    { id: 'slow',  label: 'Slow (1000 ms)',  short: 'SLOW 1000ms' },
    { id: 'slow2', label: 'Slow (2000 ms)',  short: 'SLOW 2000ms' }
  ];
  const LEQ_WINDOWS = [
    { id: '1s',    label: 'Leq 1 sec',      short: 'LEQ 1S'  },
    { id: '5s',    label: 'Leq 5 sec',      short: 'LEQ 5S'  },
    { id: '10s',   label: 'Leq 10 sec',     short: 'LEQ 10S' },
    { id: '30s',   label: 'Leq 30 sec',     short: 'LEQ 30S' },
    { id: '1m',    label: 'Leq 1 min',      short: 'LEQ 1M'  },
    { id: '5m',    label: 'Leq 5 min',      short: 'LEQ 5M'  },
    { id: '10m',   label: 'Leq 10 min',     short: 'LEQ 10M' },
    { id: '15m',   label: 'Leq 15 min',     short: 'LEQ 15M' },
    { id: 'total', label: 'Leq Cumulative', short: 'TOTAL'   }
  ];
  const ALL_WINDOWS = EXP_WINDOWS.concat(LEQ_WINDOWS);

  // Old HUD layouts saved { metric: 'LA' } instead of { type: 'dBA' }
  const LEGACY_METRIC = { LA: 'dBA', LC: 'dBC', LZ: 'dBZ', CA: 'CA', LCpk: 'LCpk' };

  const RTA_LABELS = [
    '20','25','31.5','40','50','63','80','100','125','160',
    '200','250','315','400','500','630','800','1k','1.25k','1.6k',
    '2k','2.5k','3.15k','4k','5k','6.3k','8k','10k','12.5k','16k','20k'
  ];

  // C and Z default to "follow A": they are colored by the A-weighted level of the
  // same sound, so a C or Z tile turns yellow exactly when the A tile would.
  const DEFAULT_THRESHOLDS = {
    splLow: 60, splWarn: 85, splAlert: 95,                  // A-weighting
    cLow: 70,   cWarn: 95,   cAlert: 105, cFollowA: true,   // C-weighting
    zLow: 72,   zWarn: 97,   zAlert: 107, zFollowA: true,   // Z-weighting
    caLow: 4,   caWarn: 12,  caAlert: 18                     // C − A delta
  };

  function windowsFor(type) {
    if (type === 'Leq') return LEQ_WINDOWS;
    if (['dBA', 'dBC', 'dBZ', 'CA'].includes(type)) return ALL_WINDOWS;
    return [];
  }
  function hasWindow(type) { return windowsFor(type).length > 0; }
  function defaultWindow(type) { return type === 'Leq' ? '1m' : (hasWindow(type) ? 'slow' : ''); }
  function shortWindowLabel(win) {
    const w = ALL_WINDOWS.find(x => x.id === win);
    return w ? w.short : (win || '').toUpperCase();
  }

  // ---------------------------------------------------------------- values
  // prefix: 'LA' | 'LC' | 'LZ'
  function levelFor(m, prefix, win) {
    if (win === 'fast')  return m[prefix + 'F'];
    if (win === 'slow')  return m[prefix + 'S'];
    if (win === 'slow2') return m[prefix + 'S2'] !== undefined ? m[prefix + 'S2'] : m[prefix + 'S'];
    const v = m[`${prefix}eq_${win}`];
    return v !== undefined ? v : m[prefix + 'S'];
  }

  function valueFor(m, tile) {
    switch (tile.type) {
      case 'dBA':
      case 'Leq':  return levelFor(m, 'LA', tile.window);
      case 'dBC':  return levelFor(m, 'LC', tile.window);
      case 'dBZ':  return levelFor(m, 'LZ', tile.window);
      case 'CA':   return levelFor(m, 'LC', tile.window) - levelFor(m, 'LA', tile.window);
      case 'LCpk': return m.LCpeak;
      default:     return null;
    }
  }

  // ---------------------------------------------------------------- colors
  function zone(val, lo, warn, alert) {
    if (val < lo)    return 'color-gray';
    if (val < warn)  return 'color-green';
    if (val < alert) return 'color-yellow';
    return 'color-red';
  }
  function aZone(val, th) { return zone(val, th.splLow, th.splWarn, th.splAlert); }

  function colorFor(tile, val, m, th) {
    switch (tile.type) {
      case 'CA':
        return zone(val, th.caLow, th.caWarn, th.caAlert);
      case 'dBC':
        return th.cFollowA ? aZone(levelFor(m, 'LA', tile.window), th) : zone(val, th.cLow, th.cWarn, th.cAlert);
      case 'dBZ':
        return th.zFollowA ? aZone(levelFor(m, 'LA', tile.window), th) : zone(val, th.zLow, th.zWarn, th.zAlert);
      case 'LCpk':
        return th.cFollowA ? aZone(m.LAF, th) : zone(val, th.cLow, th.cWarn, th.cAlert);
      default:
        return aZone(val, th);
    }
  }

  function caDescription(val, th) {
    if (val < th.caLow)   return 'Lean — Sub-bass Attenuated';
    if (val < th.caWarn)  return 'Balanced Low-End ✔';
    if (val < th.caAlert) return 'Heavy Bass Dominance';
    return 'Excessive Sub-Bass Rumble!';
  }

  function fmt(n) { return (Math.round(n * 10) / 10).toString(); }

  // ---------------------------------------------------------------- shared live data
  const live = {
    thresholds: Object.assign({}, DEFAULT_THRESHOLDS),
    rtaBands: new Array(31).fill(30),
    history: [],           // { las, lcs, ca }
    historyTick: 0
  };

  function setThresholds(th) {
    if (th && typeof th === 'object') Object.assign(live.thresholds, th);
  }

  function ingest(m) {
    if (Array.isArray(m.rta) && m.rta.length === 31) live.rtaBands = m.rta;
    live.historyTick++;
    if (live.historyTick % 3 === 0) {              // ~10 points / sec
      live.history.push({ las: m.LAS, lcs: m.LCS, ca: m.LCS - m.LAS });
      if (live.history.length > 900) live.history.shift();
    }
  }

  // ---------------------------------------------------------------- canvas drawing
  function drawHistory(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const th = live.thresholds;
    ctx.fillStyle = '#1c222d';
    ctx.fillRect(0, 0, w, h);

    const minDB = 30.0, maxDB = 115.0, dbRange = maxDB - minDB;
    const yOf = db => h - ((db - minDB) / dbRange) * h;
    ctx.lineWidth = 1;
    ctx.font = '9px monospace';

    [40, 60, 80, 100].forEach(db => {
      ctx.strokeStyle = '#2b3342';
      ctx.beginPath(); ctx.moveTo(35, yOf(db)); ctx.lineTo(w, yOf(db)); ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.fillText(`${db}`, 5, yOf(db) + 3);
    });
    // A-weighted warning / alert lines from the color settings
    [[th.splWarn, 'rgba(245,158,11,0.45)'], [th.splAlert, 'rgba(239,68,68,0.5)']].forEach(([db, col]) => {
      ctx.strokeStyle = col;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(35, yOf(db)); ctx.lineTo(w, yOf(db)); ctx.stroke();
      ctx.setLineDash([]);
    });

    // Legend
    ctx.font = '9px -apple-system, sans-serif';
    [['LAS', '#10b981'], ['LCS', '#06b6d4'], ['C−A', '#f59e0b']].forEach(([txt, col], i) => {
      ctx.fillStyle = col;
      ctx.fillText(txt, w - 120 + i * 38, 12);
    });

    const pts = live.history;
    if (pts.length < 2) return;
    const stepX = (w - 40) / (pts.length - 1);
    function line(prop, color, lw) {
      ctx.strokeStyle = color; ctx.lineWidth = lw;
      ctx.beginPath();
      pts.forEach((pt, i) => {
        let v = pt[prop];
        if (prop === 'ca') v = 40.0 + pt.ca * 2.5;
        const x = 38 + i * stepX, y = yOf(v);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    line('lcs', '#06b6d4', 1.5);
    line('las', '#10b981', 2.0);
    line('ca',  '#f59e0b', 1.5);
  }

  function drawRTA(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#1c222d';
    ctx.fillRect(0, 0, w, h);

    const bands = live.rtaBands;
    const minDB = 25.0, maxDB = 110.0, range = maxDB - minDB;
    const padLeft = 28, padBottom = 18;
    const chartW = w - padLeft - 8, chartH = h - padBottom - 8;

    ctx.strokeStyle = '#283141'; ctx.lineWidth = 1;
    ctx.font = '8px monospace'; ctx.fillStyle = '#64748b';
    [40, 60, 80, 100].forEach(db => {
      const y = 8 + chartH - ((db - minDB) / range) * chartH;
      ctx.beginPath(); ctx.moveTo(padLeft, y); ctx.lineTo(w - 8, y); ctx.stroke();
      ctx.fillText(`${db}`, 2, y + 3);
    });

    const barW = (chartW / 31) - 1.5;
    for (let i = 0; i < 31; i++) {
      const db = bands[i];
      const barH = Math.max(2, ((db - minDB) / range) * chartH);
      const x = padLeft + i * (barW + 1.5), y = 8 + chartH - barH;
      let col = '#10b981';
      if (db > 85) col = '#f59e0b';
      if (db > 95) col = '#ef4444';
      if (db < 50) col = '#64748b';
      ctx.fillStyle = col;
      ctx.fillRect(x, y, barW, barH);
      if (i % 3 === 0 || i === 30) {
        ctx.fillStyle = '#8b949e';
        ctx.fillText(RTA_LABELS[i], x - 1, h - 3);
      }
    }
  }

  // ---------------------------------------------------------------- tile grid
  let idCounter = 0;

  function normalizeTile(cfg) {
    cfg = cfg || {};
    let type = cfg.type || LEGACY_METRIC[cfg.metric] || 'dBA';
    if (!TILE_TYPES.some(t => t.key === type)) type = 'dBA';
    let win = cfg.window || cfg.leqWindow || '';
    if (hasWindow(type)) {
      if (!windowsFor(type).some(w => w.id === win)) win = defaultWindow(type);
    } else {
      win = '';
    }
    return { type, window: win, max: -Infinity, min: Infinity, id: 'tile_' + (++idCounter), els: null };
  }

  function optionsHTML(list, current, keyProp) {
    return list.map(o => {
      const k = o[keyProp];
      return `<option value="${k}"${k === current ? ' selected' : ''}>${o.label}</option>`;
    }).join('');
  }

  function bodyHTML(tile) {
    switch (tile.type) {
      case 'dBA': case 'dBC': case 'dBZ': case 'Leq': case 'LCpk': {
        const unit = { dBA: 'dBA', Leq: 'dBA', dBC: 'dBC', dBZ: 'dBZ', LCpk: 'dBC PEAK' }[tile.type];
        const time = tile.type === 'LCpk' ? 'PEAK' : shortWindowLabel(tile.window);
        return `
          <div class="tile-number color-gray" data-el="num">--.-</div>
          <div class="tile-unit-label">${unit}</div>
          <div class="tile-bar-track"><div class="tile-bar-fill" data-el="bar"></div></div>
          <div class="tile-stats-row">
            <div class="tile-stat"><span class="tile-stat-lbl">MAX</span><span class="tile-stat-val" data-el="max">--.-</span></div>
            <div class="tile-stat"><span class="tile-stat-lbl">MIN</span><span class="tile-stat-val" data-el="min">--.-</span></div>
            <div class="tile-stat"><span class="tile-stat-lbl">TIME</span><span class="tile-stat-val" data-el="time">${time}</span></div>
          </div>`;
      }
      case 'CA': {
        const th = live.thresholds;
        return `
          <div class="tile-ca-number color-gray" data-el="num">--.-</div>
          <div class="tile-unit-label" style="color:var(--accent-cyan)">C − A dB delta &middot; <span data-el="time">${shortWindowLabel(tile.window)}</span></div>
          <div class="tile-ca-balance-wrap">
            <div class="tile-ca-balance-track"><div class="tile-ca-indicator" data-el="ind"></div></div>
            <div class="tile-ca-zone-labels">
              <span>LEAN &lt;${fmt(th.caLow)}</span>
              <span>BALANCED ${fmt(th.caLow)}–${fmt(th.caWarn)}</span>
              <span>HEAVY ${fmt(th.caWarn)}–${fmt(th.caAlert)}</span>
              <span>EXCESS &gt;${fmt(th.caAlert)}</span>
            </div>
          </div>
          <div class="tile-ca-desc" data-el="desc">Awaiting audio…</div>`;
      }
      case 'History':
        return `<div class="tile-canvas-wrap"><canvas data-el="canvas" data-canvas-type="history"></canvas></div>`;
      case 'RTA':
        return `<div class="tile-canvas-wrap"><canvas data-el="canvas" data-canvas-type="rta"></canvas></div>`;
      default:
        return '';
    }
  }

  /**
   * createGrid({ container, initialTiles, maxTiles, gridClass, onLayoutChange })
   *   container      – element the tile cards go into
   *   initialTiles   – saved configs ([{type, window}] or legacy [{metric, window}])
   *   gridClass(n)   – returns the className for the grid given a tile count
   *   onLayoutChange – called with [{type, window}] whenever tiles are changed
   */
  function createGrid(opts) {
    const container = opts.container;
    const maxTiles = opts.maxTiles || 6;
    const gridClass = opts.gridClass || (n => 'tile-grid');
    const onLayoutChange = opts.onLayoutChange || function () {};
    const listeners = [];

    let tiles = (opts.initialTiles && opts.initialTiles.length ? opts.initialTiles : [{ type: 'dBA', window: 'slow' }])
      .slice(0, maxTiles).map(normalizeTile);

    function layout() { return tiles.map(t => ({ type: t.type, window: t.window || '' })); }
    function changed() { onLayoutChange(layout()); listeners.forEach(fn => fn(tiles.length)); }

    function cardFor(tile) {
      const card = document.createElement('div');
      card.className = 'tile-card';
      card.innerHTML = `
        <div class="tile-header">
          <select class="tile-type-select" title="Tile type">${optionsHTML(TILE_TYPES, tile.type, 'key')}</select>
          ${hasWindow(tile.type) ? `<select class="tile-window-select" title="Time weighting / window">${optionsHTML(windowsFor(tile.type), tile.window, 'id')}</select>` : ''}
          <button class="tile-remove-btn" title="Remove tile"${tiles.length <= 1 ? ' style="visibility:hidden"' : ''}>×</button>
        </div>
        <div class="tile-body">${bodyHTML(tile)}</div>`;

      card.querySelector('.tile-type-select').addEventListener('change', e => {
        const fresh = normalizeTile({ type: e.target.value, window: tile.window });
        Object.assign(tile, { type: fresh.type, window: fresh.window, max: -Infinity, min: Infinity });
        render(); changed();
      });
      const winSel = card.querySelector('.tile-window-select');
      if (winSel) winSel.addEventListener('change', e => {
        tile.window = e.target.value;
        tile.max = -Infinity; tile.min = Infinity;
        if (tile.els.max) tile.els.max.textContent = '--.-';
        if (tile.els.min) tile.els.min.textContent = '--.-';
        if (tile.els.time) tile.els.time.textContent = shortWindowLabel(tile.window);
        changed();
      });
      card.querySelector('.tile-remove-btn').addEventListener('click', () => {
        if (tiles.length <= 1) return;
        tiles = tiles.filter(t => t !== tile);
        render(); changed();
      });

      tile.els = {};
      card.querySelectorAll('[data-el]').forEach(el => { tile.els[el.dataset.el] = el; });
      return card;
    }

    function render() {
      container.innerHTML = '';
      container.className = gridClass(tiles.length);
      tiles.forEach(t => container.appendChild(cardFor(t)));
    }

    function update(m) {
      const th = live.thresholds;
      tiles.forEach(tile => {
        const els = tile.els;
        if (!els) return;
        const val = valueFor(m, tile);
        if (val === null || val === undefined || isNaN(val)) return;
        const col = colorFor(tile, val, m, th);

        if (tile.type === 'CA') {
          els.num.textContent = (val >= 0 ? '+' : '') + val.toFixed(1);
          els.num.className = 'tile-ca-number ' + col;
          els.ind.style.left = Math.max(2, Math.min(98, (val / 25.0) * 100)) + '%';
          els.desc.textContent = caDescription(val, th);
          return;
        }
        if (val > 0) {
          if (val > tile.max) tile.max = val;
          if (val < tile.min) tile.min = val;
        }
        els.num.textContent = val > 0 ? val.toFixed(1) : '--.-';
        els.num.className = 'tile-number ' + col;
        els.bar.style.width = Math.max(0, Math.min(100, ((val - 40.0) / 80.0) * 100.0)) + '%';
        if (tile.max > -Infinity) els.max.textContent = tile.max.toFixed(1);
        if (tile.min <  Infinity) els.min.textContent = tile.min.toFixed(1);
      });
    }

    function drawCanvases() {
      tiles.forEach(tile => {
        const canvas = tile.els && tile.els.canvas;
        if (!canvas) return;
        const wrap = canvas.parentElement;
        const w = wrap.clientWidth, h = wrap.clientHeight;
        if (!w || !h) return;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        if (canvas.dataset.canvasType === 'history') drawHistory(canvas);
        else drawRTA(canvas);
      });
    }
    (function loop() { drawCanvases(); requestAnimationFrame(loop); })();

    render();

    return {
      update,
      render,                                     // re-render (e.g. after threshold changes)
      get count() { return tiles.length; },
      maxTiles,
      addTile(cfg) {
        if (tiles.length >= maxTiles) return false;
        tiles.push(normalizeTile(cfg || { type: 'dBA', window: 'slow' }));
        render(); changed();
        return true;
      },
      removeLast() {
        if (tiles.length <= 1) return false;
        tiles.pop(); render(); changed();
        return true;
      },
      resetStats() {
        tiles.forEach(t => {
          t.max = -Infinity; t.min = Infinity;
          if (t.els && t.els.max) t.els.max.textContent = '--.-';
          if (t.els && t.els.min) t.els.min.textContent = '--.-';
        });
      },
      onCountChange(fn) { listeners.push(fn); }
    };
  }

  global.PonderTiles = {
    TILE_TYPES, EXP_WINDOWS, LEQ_WINDOWS, DEFAULT_THRESHOLDS,
    thresholds: live.thresholds,
    setThresholds, ingest, createGrid, valueFor, colorFor
  };
})(window);
