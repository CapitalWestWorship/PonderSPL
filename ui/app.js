// ==========================================================================
// PonderSPL - Main Window (tile grid lives in tiles.js)
// ==========================================================================

// ---- NATIVE BRIDGE ----
function postNative(action, payload = {}) {
  if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.pondera) {
    window.webkit.messageHandlers.pondera.postMessage({ action, ...payload });
  } else {
    console.log('[NativeBridge Mock]', action, payload);
  }
}

// ---- GLOBAL STATE ----
const state = {
  offset: 100.0,
  schedules: [],
  isCalLoaded: false,
  isCalEnabled: true,
  calFileName: '',
  calPoints: []
};

// Color thresholds live in the shared tile module (tiles.js) so the HUD uses the same rules.
const thresholds = PonderTiles.thresholds;

// ============================================================
//  TILE GRID  (shared implementation in tiles.js)
// ============================================================
const DEFAULT_TILES = [
  { type: 'dBA', window: 'slow' },
  { type: 'dBC', window: 'slow' },
  { type: 'CA',  window: 'slow' },
  { type: 'RTA' }
];

function loadTileLayout() {
  try {
    const saved = JSON.parse(localStorage.getItem('ponderTileLayout'));
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch (e) {}
  return DEFAULT_TILES;
}

const addTileBtn = document.getElementById('btnAddTile');
const grid = PonderTiles.createGrid({
  container: document.getElementById('tileGrid'),
  initialTiles: loadTileLayout(),
  maxTiles: 6,
  gridClass: n => 'tile-grid cols-' + Math.min(6, Math.max(1, n)),
  onLayoutChange: layout => {
    try { localStorage.setItem('ponderTileLayout', JSON.stringify(layout)); } catch (e) {}
  }
});
function updateAddTileBtn(n) { addTileBtn.style.display = n >= grid.maxTiles ? 'none' : 'block'; }
grid.onCountChange(updateAddTileBtn);
updateAddTileBtn(grid.count);
addTileBtn.addEventListener('click', () => grid.addTile({ type: 'dBA', window: 'slow' }));

// ============================================================
//  NATIVE BRIDGE CALLBACKS
// ============================================================

window.onInitialState = function(data) {
  if (data.devices) {
    const sel = document.getElementById('deviceSelect');
    sel.innerHTML = '';
    data.devices.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.uid;
      opt.textContent = `${d.name} (${d.channels} ch, ${Math.round(d.sampleRate)} Hz)`;
      if (d.uid === data.currentDeviceUID) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  if (data.currentChannel !== undefined) {
    document.getElementById('channelSelect').value = String(data.currentChannel);
  }

  if (data.offset !== undefined) {
    state.offset = data.offset;
    updateOffsetDisplay(state.offset);
  }

  if (data.thresholds && typeof data.thresholds === 'object') {
    PonderTiles.setThresholds(data.thresholds);
    grid.render();
  }
  populateThresholdInputs();

  if (data.isCalLoaded) {
    state.isCalLoaded   = true;
    state.isCalEnabled  = data.isCalEnabled;
    state.calFileName   = data.calFileName;
    state.calPoints     = data.calPoints || [];
    document.getElementById('calFileName').textContent = data.calFileName;
    document.getElementById('calFileMeta').textContent = `${state.calPoints.length} correction points (10Hz – 20kHz)`;
    document.getElementById('btnClearCalFile').style.display = 'inline-block';
    document.getElementById('calCurveContainer').style.display = 'flex';
    document.getElementById('calEnabledCheckbox').checked = state.isCalEnabled;
    drawCalibrationCurve(state.calPoints);
  } else {
    document.getElementById('calFileName').textContent = 'No calibration file loaded';
    document.getElementById('calFileMeta').textContent = 'Flat uncorrected response';
    document.getElementById('btnClearCalFile').style.display = 'none';
    document.getElementById('calCurveContainer').style.display = 'none';
  }

  if (data.defaultLogDir) {
    document.getElementById('logDirectoryInput').value = data.defaultLogDir;
  }

  if (data.schedules) {
    state.schedules = data.schedules;
    renderScheduleList();
  }
};

window.onLogFolderSelected = function(folderPath) {
  document.getElementById('logDirectoryInput').value = folderPath;
};

// Live metrics at 30 fps
window.onMetrics = function(m) {
  PonderTiles.ingest(m);
  grid.update(m);

  // Update cal modal live reading
  document.getElementById('calCurrentLAS').textContent =
    (m.LAS > 0 ? m.LAS.toFixed(1) : '--.-') + ' dBA';

  // Logger status
  const btnLog   = document.getElementById('btnToggleLogging');
  const recText  = document.getElementById('recText');
  const logPulse = document.getElementById('logPulse');

  if (m.isLogging) {
    btnLog.classList.add('recording-active');
    recText.textContent = m.isPaused ? 'REC PAUSED' : 'LOGGING...';
    logPulse.className  = m.isPaused ? 'status-pulse' : 'status-pulse recording';
    document.getElementById('logStatusText').textContent   = m.isPaused ? 'LOGGER: PAUSED' : 'LOGGER: ACTIVE [REC]';
    document.getElementById('logRecordCount').textContent  = `${(m.logRecords || 0).toLocaleString()} rows`;
    document.getElementById('logFormatBadge').textContent  = (m.logFormat || 'TXT').toUpperCase();
    const sec = m.logElapsed || 0;
    const hh = String(Math.floor(sec / 3600)).padStart(2,'0');
    const mm = String(Math.floor((sec % 3600) / 60)).padStart(2,'0');
    const ss = String(Math.floor(sec % 60)).padStart(2,'0');
    document.getElementById('logDuration').textContent = `${hh}:${mm}:${ss}`;
  } else {
    btnLog.classList.remove('recording-active');
    recText.textContent = 'REC LOG';
    logPulse.className  = 'status-pulse';
    document.getElementById('logStatusText').textContent  = 'LOGGER: IDLE';
    document.getElementById('logRecordCount').textContent = '0 records';
    document.getElementById('logDuration').textContent    = '00:00:00';
  }
};

// ============================================================
//  UI EVENT LISTENERS
// ============================================================

// Device / Channel
document.getElementById('deviceSelect').addEventListener('change', () => {
  postNative('setDevice', {
    deviceUID: document.getElementById('deviceSelect').value,
    channel:   parseInt(document.getElementById('channelSelect').value)
  });
});
document.getElementById('channelSelect').addEventListener('change', () => {
  postNative('setChannel', { channel: parseInt(document.getElementById('channelSelect').value) });
});

// Reset stats — clears tile max/min
document.getElementById('btnResetStats').addEventListener('click', () => {
  grid.resetStats();
  postNative('resetStats');
});

// Latest PonderSPL release on GitHub (opens in the default browser)
document.getElementById('btnOpenGitHub').addEventListener('click', () => postNative('openGitHub'));

// HUD
document.getElementById('btnOpenHUD').addEventListener('click', () => postNative('openHUD'));

// Logging
document.getElementById('btnToggleLogging').addEventListener('click', () => {
  const btn = document.getElementById('btnToggleLogging');
  if (btn.classList.contains('recording-active')) {
    postNative('stopLogging');
  } else {
    postNative('startLogging', {
      intervalMs:   parseInt(document.getElementById('logIntervalSelect').value) || 3000,
      format:       document.getElementById('logFormatSelect').value,
      eventName:    'Manual',
      directory:    document.getElementById('logDirectoryInput').value,
      preventSleep: document.getElementById('chkManualPreventSleep').checked
    });
  }
});

document.getElementById('btnBrowseLogFolder').addEventListener('click', () => postNative('chooseLogFolder'));
document.getElementById('btnOpenLogFolder').addEventListener('click',   () => postNative('revealLogFile'));

// Modal open
document.getElementById('btnOpenSchedule').addEventListener('click', () => openModal('modalSchedule'));
document.getElementById('btnOpenCal').addEventListener('click',      () => openModal('modalCal'));
document.getElementById('btnOpenThresholds').addEventListener('click',() => openModal('modalThresholds'));
document.getElementById('btnConfigureLogger').addEventListener('click',() => openModal('modalLogger'));

function openModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.add('show');
}

// Generic close buttons
document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => {
    const m = document.getElementById(btn.getAttribute('data-close'));
    if (m) m.classList.remove('show');
  });
});

// ---- CALIBRATION OFFSET ----
function updateOffsetDisplay(val) {
  state.offset = val;
  document.getElementById('topOffsetVal').textContent = (val >= 0 ? '+' : '') + val.toFixed(1) + ' dB';
  document.getElementById('manualOffsetInput').value  = val.toFixed(1);
}

function nudgeOffset(delta) {
  const cur = parseFloat(document.getElementById('manualOffsetInput').value) || state.offset;
  const updated = Math.round((cur + delta) * 10) / 10;
  updateOffsetDisplay(updated);
  postNative('setOffset', { offset: updated });
}

document.getElementById('btnOffsetMinus1').addEventListener('click',  () => nudgeOffset(-1.0));
document.getElementById('btnOffsetMinus01').addEventListener('click', () => nudgeOffset(-0.1));
document.getElementById('btnOffsetPlus01').addEventListener('click',  () => nudgeOffset( 0.1));
document.getElementById('btnOffsetPlus1').addEventListener('click',   () => nudgeOffset( 1.0));
document.getElementById('manualOffsetInput').addEventListener('change', () => {
  const v = parseFloat(document.getElementById('manualOffsetInput').value);
  if (!isNaN(v)) { updateOffsetDisplay(v); postNative('setOffset', { offset: v }); }
});

document.getElementById('btnMatchReference').addEventListener('click', () => {
  const target = parseFloat(document.getElementById('calTargetInput').value);
  if (!isNaN(target) && target > 20 && target < 150) postNative('calibrateToTarget', { target });
});

document.getElementById('btnLoadCalFile').addEventListener('click',  () => postNative('chooseCalFile'));
document.getElementById('btnClearCalFile').addEventListener('click', () => postNative('clearCalFile'));
document.getElementById('calEnabledCheckbox').addEventListener('change', () => {
  postNative('setCalEnabled', { enabled: document.getElementById('calEnabledCheckbox').checked });
});

// ---- CALIBRATION CURVE PLOT ----
function drawCalibrationCurve(points) {
  const canvas = document.getElementById('calCurveCanvas');
  if (!canvas || !points || points.length < 2) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#161b22';
  ctx.fillRect(0, 0, w, h);

  let minDB = -10, maxDB = 10;
  points.forEach(p => { if (p.db < minDB) minDB = p.db; if (p.db > maxDB) maxDB = p.db; });
  minDB = Math.floor(minDB - 2); maxDB = Math.ceil(maxDB + 2);
  const dbSpan = maxDB - minDB;

  const zeroY = h - ((0 - minDB) / dbSpan) * h;
  ctx.strokeStyle = '#374151'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, zeroY); ctx.lineTo(w, zeroY); ctx.stroke();
  ctx.fillStyle = '#64748b'; ctx.font = '9px monospace';
  ctx.fillText('0 dB', 4, zeroY - 2);

  const logMin = Math.log10(10), logMax = Math.log10(20000);
  ctx.strokeStyle = '#06b6d4'; ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((p, i) => {
    const logF = Math.log10(Math.max(10, p.freq));
    const x = ((logF - logMin) / (logMax - logMin)) * w;
    const y = h - ((p.db - minDB) / dbSpan) * h;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

// ---- THRESHOLDS (color ranges) ----
// Edits happen on a draft copy; APPLY & SAVE commits it, closing with × discards it.
const WEIGHT_KEYS = {
  a: { low: 'splLow', warn: 'splWarn', alert: 'splAlert', follow: null,       unit: 'dBA', name: 'A' },
  c: { low: 'cLow',   warn: 'cWarn',   alert: 'cAlert',   follow: 'cFollowA', unit: 'dBC', name: 'C' },
  z: { low: 'zLow',   warn: 'zWarn',   alert: 'zAlert',   follow: 'zFollowA', unit: 'dBZ', name: 'Z' }
};
let threshDraft = Object.assign({}, thresholds);
let activeWeight = 'a';

function numOr(id, fallback) {
  const v = parseFloat(document.getElementById(id).value);
  return isNaN(v) ? fallback : v;
}

// Copy the visible A/C/Z inputs back into the draft
function stashWeightInputs() {
  const k = WEIGHT_KEYS[activeWeight];
  threshDraft[k.low]   = numOr('thWLow',   threshDraft[k.low]);
  threshDraft[k.warn]  = numOr('thWWarn',  threshDraft[k.warn]);
  threshDraft[k.alert] = numOr('thWAlert', threshDraft[k.alert]);
  if (k.follow) threshDraft[k.follow] = document.getElementById('chkFollowA').checked;
}

function showWeight(w) {
  activeWeight = w;
  const k = WEIGHT_KEYS[w];
  document.querySelectorAll('.weight-tab').forEach(b => b.classList.toggle('active', b.dataset.weight === w));
  document.getElementById('thWLow').value   = threshDraft[k.low].toFixed(1);
  document.getElementById('thWWarn').value  = threshDraft[k.warn].toFixed(1);
  document.getElementById('thWAlert').value = threshDraft[k.alert].toFixed(1);
  document.querySelectorAll('.weight-unit').forEach(u => { u.textContent = k.unit; });

  const followRow = document.getElementById('followRow');
  followRow.style.display = k.follow ? 'flex' : 'none';
  const following = !!(k.follow && threshDraft[k.follow]);
  if (k.follow) {
    document.getElementById('chkFollowA').checked = following;
    document.getElementById('followWeightName').textContent = k.name;
  }
  const fields = document.getElementById('weightZoneFields');
  fields.classList.toggle('zones-disabled', following);
  fields.querySelectorAll('input').forEach(inp => { inp.disabled = following; });
}

function populateThresholdInputs() {
  threshDraft = Object.assign({}, thresholds);
  showWeight(activeWeight);
  document.getElementById('thCaLow').value   = threshDraft.caLow.toFixed(1);
  document.getElementById('thCaWarn').value  = threshDraft.caWarn.toFixed(1);
  document.getElementById('thCaAlert').value = threshDraft.caAlert.toFixed(1);
  document.getElementById('threshPresetSelect').value = 'custom';
}

document.getElementById('btnOpenThresholds').addEventListener('click', populateThresholdInputs);

document.querySelectorAll('.weight-tab').forEach(btn => {
  btn.addEventListener('click', () => { stashWeightInputs(); showWeight(btn.dataset.weight); });
});
document.getElementById('chkFollowA').addEventListener('change', () => {
  stashWeightInputs();
  showWeight(activeWeight);
});

const THRESH_PRESETS = {
  foh:    { splLow: 65, splWarn: 85, splAlert: 98,  caLow: 4, caWarn: 12, caAlert: 18 },
  osha:   { splLow: 60, splWarn: 80, splAlert: 85,  caLow: 3, caWarn: 10, caAlert: 15 },
  studio: { splLow: 55, splWarn: 75, splAlert: 85,  caLow: 3, caWarn: 8,  caAlert: 14 },
  club:   { splLow: 70, splWarn: 95, splAlert: 102, caLow: 6, caWarn: 14, caAlert: 20 }
};
document.getElementById('threshPresetSelect').addEventListener('change', () => {
  const preset = THRESH_PRESETS[document.getElementById('threshPresetSelect').value];
  if (!preset) return;
  stashWeightInputs();
  Object.assign(threshDraft, preset);
  showWeight(activeWeight);
  document.getElementById('thCaLow').value   = threshDraft.caLow.toFixed(1);
  document.getElementById('thCaWarn').value  = threshDraft.caWarn.toFixed(1);
  document.getElementById('thCaAlert').value = threshDraft.caAlert.toFixed(1);
});

document.getElementById('btnSaveThresholds').addEventListener('click', () => {
  stashWeightInputs();
  threshDraft.caLow   = numOr('thCaLow',   threshDraft.caLow);
  threshDraft.caWarn  = numOr('thCaWarn',  threshDraft.caWarn);
  threshDraft.caAlert = numOr('thCaAlert', threshDraft.caAlert);
  PonderTiles.setThresholds(threshDraft);
  grid.render();   // refresh C−A zone labels
  postNative('saveThresholds', { thresholds: Object.assign({}, thresholds) });
});

// ---- SCHEDULE MANAGER ----
let editingScheduleId = null;

function resetScheduleForm() {
  editingScheduleId = null;
  const titleEl = document.getElementById('schedFormTitle');
  if (titleEl) titleEl.textContent = '+ ADD SCHEDULED LOGGING EVENT';
  const saveBtn = document.getElementById('btnAddScheduleEvent');
  if (saveBtn) saveBtn.textContent = 'SAVE TO SCHEDULE';
  const cancelBtn = document.getElementById('btnCancelEditSchedule');
  if (cancelBtn) cancelBtn.style.display = 'none';

  document.getElementById('schedName').value = '';
  document.getElementById('schedRecurrence').value = 'weekly';
  document.getElementById('groupSchedDate').style.display = 'none';
  document.getElementById('groupSchedDays').style.display = 'flex';
  document.getElementById('schedDate').value = '';
  document.querySelectorAll('input[name="schedDay"]').forEach((cb, i) => {
    cb.checked = (i === 0);
  });
  document.getElementById('schedStartTime').value = '08:30';
  document.getElementById('schedEndTime').value = '12:30';
  document.getElementById('schedInterval').value = '3000';
  document.getElementById('schedFormat').value = 'txt';
  document.getElementById('schedPreventSleep').checked = false;
}

function renderScheduleList() {
  const container = document.getElementById('scheduleListContainer');
  const statusEl  = document.getElementById('topScheduleStatus');
  container.innerHTML = '';

  if (state.schedules.length === 0) {
    container.innerHTML = '<span class="cal-guide" style="font-style:italic">No scheduled events yet. Add one below!</span>';
    statusEl.textContent = 'OFF';
    statusEl.classList.add('status-dim');
    return;
  }

  let anyActive = false;
  const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  state.schedules.forEach((ev, idx) => {
    if (ev.enabled) anyActive = true;
    const item = document.createElement('div');
    item.className = 'sched-item' + (ev.enabled ? ' sched-active' : '');
    let meta = '';
    if (ev.recurrence === 'one-off') meta = `One-off on ${ev.date} @ ${ev.startTime}\u2013${ev.endTime}`;
    else if (ev.recurrence === 'weekly') {
      const days = (ev.days || []).map(d => dayNames[d]).join(', ');
      meta = `Every ${days || 'Week'} @ ${ev.startTime}\u2013${ev.endTime}`;
    } else meta = `Daily @ ${ev.startTime}\u2013${ev.endTime}`;
    meta += ` \u2022 ${ev.intervalMs / 1000}s \u2022 ${(ev.format || 'txt').toUpperCase()}`;
    if (ev.preventSleep) meta += ' \u2022 [Sleep Prevent]';

    item.innerHTML = `
      <div class="sched-item-info">
        <span class="sched-item-name">${ev.name}</span>
        <span class="sched-item-meta">${meta}</span>
      </div>
      <div class="sched-item-actions">
        <button class="btn-sm" data-edit-idx="${idx}" title="Edit schedule">EDIT</button>
        <label class="toggle-switch">
          <input type="checkbox" ${ev.enabled ? 'checked' : ''} data-toggle-idx="${idx}">
          <span class="slider"></span>
        </label>
        <button class="btn-sm btn-danger" data-del-idx="${idx}">\u00d7</button>
      </div>`;
    container.appendChild(item);
  });

  statusEl.textContent = anyActive ? 'ACTIVE' : 'STANDBY';
  anyActive ? statusEl.classList.remove('status-dim') : statusEl.classList.add('status-dim');

  // Edit schedule
  container.querySelectorAll('[data-edit-idx]').forEach(btn => {
    btn.addEventListener('click', e => {
      const idx = parseInt(e.currentTarget.dataset.editIdx);
      const ev = state.schedules[idx];
      if (!ev) return;
      editingScheduleId = ev.id;
      const titleEl = document.getElementById('schedFormTitle');
      if (titleEl) titleEl.textContent = `\u270e EDIT SCHEDULE: ${ev.name}`;
      const saveBtn = document.getElementById('btnAddScheduleEvent');
      if (saveBtn) saveBtn.textContent = 'UPDATE SCHEDULE';
      const cancelBtn = document.getElementById('btnCancelEditSchedule');
      if (cancelBtn) cancelBtn.style.display = 'inline-block';

      document.getElementById('schedName').value = ev.name || '';
      document.getElementById('schedRecurrence').value = ev.recurrence || 'weekly';
      const rec = ev.recurrence || 'weekly';
      document.getElementById('groupSchedDate').style.display = rec === 'one-off' ? 'flex' : 'none';
      document.getElementById('groupSchedDays').style.display = rec === 'weekly'  ? 'flex' : 'none';
      document.getElementById('schedDate').value = ev.date || '';

      const days = ev.days || [];
      document.querySelectorAll('input[name="schedDay"]').forEach(cb => {
        cb.checked = days.includes(parseInt(cb.value));
      });

      document.getElementById('schedStartTime').value = ev.startTime || '08:30';
      document.getElementById('schedEndTime').value   = ev.endTime || '12:30';
      document.getElementById('schedInterval').value  = String(ev.intervalMs || 3000);
      document.getElementById('schedFormat').value    = ev.format || 'txt';
      document.getElementById('schedPreventSleep').checked = !!ev.preventSleep;

      const addBox = document.querySelector('.add-event-box');
      if (addBox) addBox.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // Toggle active
  container.querySelectorAll('[data-toggle-idx]').forEach(input => {
    input.addEventListener('change', e => {
      const idx = parseInt(e.target.dataset.toggleIdx);
      state.schedules[idx].enabled = e.target.checked;
      postNative('saveSchedules', { schedules: state.schedules });
      renderScheduleList();
    });
  });

  // Delete
  container.querySelectorAll('[data-del-idx]').forEach(btn => {
    btn.addEventListener('click', e => {
      const idx = parseInt(e.target.dataset.delIdx);
      if (state.schedules[idx] && state.schedules[idx].id === editingScheduleId) {
        resetScheduleForm();
      }
      state.schedules.splice(idx, 1);
      postNative('saveSchedules', { schedules: state.schedules });
      renderScheduleList();
    });
  });
}

document.getElementById('schedRecurrence').addEventListener('change', () => {
  const rec = document.getElementById('schedRecurrence').value;
  document.getElementById('groupSchedDate').style.display = rec === 'one-off' ? 'flex' : 'none';
  document.getElementById('groupSchedDays').style.display = rec === 'weekly'  ? 'flex' : 'none';
});

document.getElementById('btnCancelEditSchedule').addEventListener('click', () => {
  resetScheduleForm();
});

document.getElementById('btnAddScheduleEvent').addEventListener('click', () => {
  const name = document.getElementById('schedName').value.trim() || 'Scheduled Session';
  const rec  = document.getElementById('schedRecurrence').value;
  const days = [];
  document.querySelectorAll('input[name="schedDay"]:checked').forEach(cb => days.push(parseInt(cb.value)));
  const dateVal = document.getElementById('schedDate').value;
  const startTime = document.getElementById('schedStartTime').value || '08:30';
  const endTime = document.getElementById('schedEndTime').value   || '12:30';
  const intervalMs = parseInt(document.getElementById('schedInterval').value) || 3000;
  const format = document.getElementById('schedFormat').value || 'txt';
  const preventSleep = document.getElementById('schedPreventSleep').checked;

  if (editingScheduleId) {
    const ev = state.schedules.find(s => s.id === editingScheduleId);
    if (ev) {
      ev.name = name;
      ev.recurrence = rec;
      ev.days = days.length > 0 ? days : [0];
      ev.date = dateVal;
      ev.startTime = startTime;
      ev.endTime = endTime;
      ev.intervalMs = intervalMs;
      ev.format = format;
      ev.preventSleep = preventSleep;
    }
    resetScheduleForm();
  } else {
    const ev = {
      id: 'ev_' + Date.now(),
      name,
      enabled: true,
      recurrence: rec,
      days: days.length > 0 ? days : [0],
      date: dateVal,
      startTime,
      endTime,
      intervalMs,
      format,
      preventSleep
    };
    state.schedules.push(ev);
    resetScheduleForm();
  }

  postNative('saveSchedules', { schedules: state.schedules });
  renderScheduleList();
});

// ---- BOOTSTRAP ----
postNative('getInitialState');
