'use strict';

const $ = id => document.getElementById(id);
const MAX_AGE_MS = 3500; // BoardLink::MaxAgeMs
const state = { client: null, ready: false, connecting: false, busy: false, polling: false,
  snapshot: null, fields: [], draft: new Map(), selected: '', lastAt: 0, updated: '', view: 'settings',
  logs: [], ports: [], collapsed: new Set(), clockPending: null };
const fieldRows = new Map();
const controlStatusNames = new Map([
  ['starting', '啟動中'], ['io-offline', 'I/O 通訊中斷'], ['sensor-fault', '資料異常'],
  ['taking-control', '接管中'], ['write-failed', '寫入失敗'], ['ownership-lost', '失去控制權'],
  ['running', '自主控制'], ['fault', '故障保護'], ['relay-test', '繼電器測試']
]);
const fmt = value => value == null ? '—' : typeof value === 'boolean' ? (value ? '是' : '否') :
  typeof value === 'number' ? (Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(7)))) : String(value);
const age = () => performance.now() - state.lastAt;
const fresh = () => !!state.client && state.ready && !!state.snapshot && age() < MAX_AGE_MS;
const linked = () => fresh() && state.snapshot.execution.controllerOnline === true &&
  Number.isFinite(state.snapshot.execution.linkAgeMs) && state.snapshot.execution.linkAgeMs >= 0 &&
  state.snapshot.execution.linkAgeMs + age() < MAX_AGE_MS;
const validData = () => linked() && state.snapshot.execution.modbusOnline === true &&
  state.snapshot.modbusValid === true && state.snapshot.modbusFresh === true &&
  Number.isInteger(state.snapshot.uptimeMs) && Number.isInteger(state.snapshot.runtime?.lastModbusSuccess) &&
  // Match the panel's unsigned millis() subtraction, including counter wrap.
  ((state.snapshot.uptimeMs - state.snapshot.runtime.lastModbusSuccess) >>> 0) +
    state.snapshot.execution.linkAgeMs + age() < 5000 &&
  Number.isFinite(state.snapshot.modbus?.storageTemperature1) &&
  Number.isInteger(state.snapshot.modbus.errorCode) && Number.isInteger(state.snapshot.runtime?.errorCode) &&
  [0, 1, 2].includes(state.snapshot.runtime.runState);
// Settings belong to A. A healthy A–B link is sufficient even before Modbus is ready.
const hasConfig = () => linked() && state.snapshot.storage.owner === 'controller' &&
  state.snapshot.config?.schemaVersion === 1 && !!state.fields.length &&
  state.fields.every(field => Number.isFinite(state.snapshot.config[field.name]));
const editable = () => hasConfig() && !state.busy && !relayLocked();
const defrostAllowed = () => editable() && validData() && canDefrost(state.snapshot);
// Preserve both fields in imported and saved configurations for older firmware.
const inactiveSetting = key => state.snapshot?.modbus?.compressorStateTelemetryOnly === true &&
  (key === 'Mode_ReleaseError16' || key === 'Cp60TimeHold');

let defrostDialog = null;
function cancelDefrostPrompt() {
  defrostDialog = null;
  if ($('confirm-dialog').open) $('confirm-dialog').close('cancel');
}

function message(text, error = false) { $('status').textContent = text; $('status').classList.toggle('error', error); }
function log(text, error = false) {
  state.logs.push(`${new Date().toLocaleTimeString('zh-TW', { hour12: false })} ${error ? '[錯誤] ' : ''}${text}`);
  if (state.logs.length > 500) state.logs.shift();
  const node = $('log-lines'), bottom = node.scrollHeight - node.scrollTop - node.clientHeight < 50;
  node.textContent = state.logs.join('\n'); if (bottom) node.scrollTop = node.scrollHeight;
}
function view(name) {
  if (state.view === 'relays' && name !== 'relays') void leaveRelayTest();
  state.view = name;
  document.querySelectorAll('[data-panel]').forEach(node => { node.hidden = node.dataset.panel !== name; });
  document.querySelectorAll('[data-view]').forEach(node => {
    const active = node.dataset.view === name; node.classList.toggle('active', active);
    if (active) node.setAttribute('aria-current', 'page'); else node.removeAttribute('aria-current');
  });
  if (name === 'live') renderLive();
  renderRelays();
}
function clearDraft() { state.draft.clear(); renderSettings(); controls(); }
function resetEditor() {
  state.draft.clear();
  resetSelection();
}
function resetSelection() {
  state.selected = '';
  $('selected-name').textContent = '先選擇一個設定';
  $('edit-value').value = '';
  for (const item of fieldRows.values()) {
    item.row.classList.remove('selected');
    item.row.setAttribute('aria-selected', 'false');
  }
}
function selectSetting(key) {
  if (!editable() || inactiveSetting(key)) return false;
  state.selected = key; $('selected-name').textContent = key;
  $('edit-value').value = fmt(state.draft.get(key) ?? state.snapshot?.config[key]);
  for (const [name, item] of fieldRows) { item.row.classList.toggle('selected', name === key); item.row.setAttribute('aria-selected', name === key ? 'true' : 'false'); }
  controls();
  return true;
}
function groupOf(key) { return labels.basic.includes(key) ? 'basic' : labels.model.includes(key) ? 'model' : 'advanced'; }
function showEmptyTable(body, columns, text) {
  const row = document.createElement('tr');
  const cell = document.createElement('td');
  cell.className = 'empty-table';
  cell.colSpan = columns;
  cell.textContent = text;
  row.append(cell);
  body.replaceChildren(row);
}
function renderSettings() {
  if (inactiveSetting(state.selected)) resetSelection();
  const config = hasConfig() ? state.snapshot.config : {};
  const canEdit = editable();
  if (!state.fields.length) {
    showEmptyTable($('settings-body'), 5, '經面板 B 連上控制板 A 後，這裡會顯示 A 的運轉參數。');
  }
  if (state.fields.length && !fieldRows.size) {
    const body = $('settings-body'); body.replaceChildren();
    for (const [group, title] of [['basic', '基本設定'], ['advanced', '進階設定'], ['model', '模型校正係數']]) {
      const row = document.createElement('tr'); row.className = 'group-row';
      const cell = document.createElement('th'); cell.colSpan = 5;
      const button = document.createElement('button'); button.textContent = `▾ ${title}`; button.setAttribute('aria-expanded', 'true');
      button.addEventListener('click', () => {
        if (state.collapsed.has(group)) state.collapsed.delete(group); else state.collapsed.add(group);
        button.textContent = `${state.collapsed.has(group) ? '▸' : '▾'} ${title}`;
        button.setAttribute('aria-expanded', String(!state.collapsed.has(group))); renderSettings();
      });
      cell.append(button); row.append(cell); body.append(row);
      for (const spec of state.fields.filter(field => groupOf(field.name) === group)) {
        const key = spec.name, item = document.createElement('tr'); item.className = 'setting'; item.tabIndex = 0;
        item.dataset.field = key;
        const name = document.createElement('td'); name.textContent = key;
        const description = document.createElement('td'), [label, unit] = labels.config[key] || [key, ''];
        description.textContent = label + (unit ? `（${unit}）` : '');
        const current = document.createElement('td'); current.className = 'value';
        const pending = document.createElement('td'); pending.className = 'pending';
        const bounds = document.createElement('td'); bounds.className = 'bounds';
        bounds.textContent = labels.model.includes(key) ? '有限小數' : `${spec.min} ～ ${spec.max}`;
        item.append(name, description, current, pending, bounds); body.append(item);
        item.addEventListener('click', () => selectSetting(key));
        item.addEventListener('dblclick', () => { if (selectSetting(key)) $('edit-value').focus(); });
        item.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (selectSetting(key)) $('edit-value').focus(); } });
        fieldRows.set(key, { row: item, current, pending, group, description, label: description.textContent });
      }
    }
  }
  for (const [key, item] of fieldRows) {
    const inactive = inactiveSetting(key);
    item.description.textContent = inactive ? '已停用，僅保留舊版設定值' : item.label;
    item.current.textContent = fmt(config[key]); item.pending.textContent = state.draft.has(key) ? fmt(state.draft.get(key)) : '';
    item.row.hidden = state.collapsed.has(item.group);
    item.row.tabIndex = canEdit && !inactive ? 0 : -1;
    item.row.setAttribute('aria-disabled', String(!canEdit || inactive));
  }
  $('draft-count').textContent = state.draft.size ? `尚有 ${state.draft.size} 項待套用。相關上下限可一起修改。` : '尚無待套用修改';
}
function renderLive() {
  const valid = validData();
  const polarity = linked() ? state.snapshot.execution.doorOpenValue : null;
  $('door-note').textContent = '門訊號 335、336 顯示原始值。' +
    ([0, 1].includes(polarity) ? `程式以 ${polarity} 為開門，請核對實際門開關及 302 告警。` : '開關極性待實機核對。');
  for (const kind of ['modbus', 'ioParams', 'runtime']) {
    if (!valid) {
      showEmptyTable($(`${kind}-body`), 3, '等待有效的控制板資料。');
      continue;
    }
    const fragment = document.createDocumentFragment();
    for (const [key, label] of Object.entries(labels[kind])) {
      if (kind === 'runtime' && state.snapshot.modbus.compressorStateTelemetryOnly === true &&
          (key === 'Error16_protectState' || key === 'CompSetError')) continue;
      const row = document.createElement('tr');
      const value = state.snapshot[kind]?.[key];
      const address = kind === 'modbus' ? labels.address[key] : key;
      const annotated = kind === 'modbus' && labels.bits[address] && Number.isInteger(value);
      const display = annotated ? `${value} · 0x${value.toString(16).padStart(4, '0').toUpperCase()}` : fmt(value);
      row.title = key;
      for (const text of [address, label, display]) {
        const cell = document.createElement('td'); cell.textContent = text; row.append(cell);
      }
      fragment.append(row);
    }
    $(`${kind}-body`).replaceChildren(fragment);
  }
}
function renderAlerts(m) {
  const active = [];
  const ignoredHigh = ignoredFaultMask(m) >>> 16;
  // These are app_settings alarm thresholds, independent from any bit mask.
  if (m.systemMode === 8) active.push('點表提示 301　系統模式為 8');
  if (m.powerCommand === 1) active.push('點表提示 305　開關機值為 1');
  if (m.overloadSignal === 1) active.push('告警 347　壓縮機過載');
  for (const key of ['warningCode', 'errorCodeLow', 'errorCodeHigh']) {
    const value = m[key], address = labels.address[key];
    if (!Number.isInteger(value)) continue;
    for (let bit = 0; bit < 16; bit++) {
      if (!(value & (1 << bit))) continue;
      if (key === 'errorCodeHigh' && (ignoredHigh & (1 << bit))) continue;
      const name = labels.bits[address][bit] || '未定義位元';
      active.push(`${address === 302 ? '告警' : '故障'} ${address}.${bit}　${name}`);
    }
  }
  $('alerts').hidden = !active.length;
  $('alerts').textContent = active.join('　/　');
}

function wallTime(now) {
  // DS1302 stores local wall time without a UTC offset.
  const pad = n => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}
function clockError(error) {
  const errors = {
    'DS1302 not initialized': '時鐘尚未初始化',
    'DS1302 waiting for tick': '等待時鐘走時',
    'DS1302 clock stalled': '時鐘停止走時，請檢查模組與供電',
    'DS1302 unavailable or invalid registers': '未偵測到時鐘或讀值無效，請檢查接線或校時',
    'DS1302 halted': '時鐘已停振，請校時',
    'DS1302 invalid date or time': '日期或時間無效，請校時',
    'DS1302 invalid 12-hour value': '12 小時制的時數無效，請校時',
    'DS1302 control or weekday readback failed': '控制或星期暫存器回讀失敗，請檢查時鐘接線',
    'DS1302 time readback failed': '時間回讀失敗，請檢查時鐘接線'
  };
  return errors[error] || error || '時鐘尚未就緒';
}
function renderClock() {
  const clock = fresh() && state.snapshot.clock;
  const valid = clock?.valid === true && typeof clock.localTime === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(clock.localTime);
  if (state.clockPending !== null) {
    if (valid && state.lastAt > state.clockPending && Math.abs(Date.parse(clock.localTime) - Date.now()) < 4000) {
      state.clockPending = null;
      message('DS1302 已校時並確認走時。');
      log('DS1302 已確認走時');
    } else if (performance.now() - state.clockPending < 6000) {
      statusLine('clock-line', '已送出校時，等待時鐘走時確認…');
      return;
    } else {
      state.clockPending = null;
      message('未能確認 DS1302 走時，請查看讀值與接線。', true);
      log('DS1302 走時確認逾時', true);
    }
  }
  statusLine('clock-line', !fresh() ? '等待面板 B 回報' :
    valid ? clock.localTime.replace('T', ' ') : clockError(clock?.error), fresh() && !valid);
}
function card(id, value, unit = '') {
  const node = $(id);
  node.textContent = value;
  if (unit && value !== '—') {
    const small = document.createElement('small');
    small.textContent = ' ' + unit;
    node.append(small);
  }
}
function statusLine(id, text, warning = false) {
  $(id).textContent = text;
  $(id).classList.toggle('warning', warning);
}
function render() {
  const s = state.snapshot, active = fresh(), valid = validData();
  const m = valid ? s.modbus : {}, r = valid ? s.runtime : {};
  const online = linked();
  const control = online ? s.execution.controlStatus : null;
  renderClock();
  renderAlerts(m);
  card('storage-value', valid ? m.storageTemperature1.toFixed(1) : '—', '°C');
  card('target-value', hasConfig() ? fmt(s.config.targetTemp) : '—', '°C');
  card('compressor-value', fmt(m.compressorSpeedFeedback), 'RPS');
  card('eev-value', fmt(m.eevOpening), '步');
  const operation = ['啟動中', '製冷', '除霜'][r.runState] || '未知';
  const running = control === 'running' && s.execution.controllerReady === true;
  const faults = controlFaults(m);
  let summary = '—';
  if (control === 'running') {
    if (!running || !valid) summary = '等待有效資料';
    else summary = r.errorCode || faults !== 0 ? operation + '／異常' : operation;
  } else if (online) summary = controlStatusNames.get(control) || '狀態未確認';
  card('system-state', summary);

  if (!hasConfig() && (state.selected || state.draft.size)) resetEditor();
  $('diagnostic-line').hidden = !online;
  if (!online) {
    statusLine('execution-line', active ? '尚未連上控制板 A，無法確認運轉狀態' : '等待面板 B 回報控制板 A 的狀態', active);
    statusLine('diagnostic-line', '');
    statusLine('flash-line', '等待控制板 A 回報設定');
  } else {
    const { execution, storage } = s;
    const bus = valid ? `Modbus 讀取正常 · A 錯誤碼 ${r.errorCode} · I/O 原始故障值 ${m.errorCode}` :
      execution.lastReadResult === 255 ? '等待首次讀取' : 'Modbus 資料無效或過期';
    statusLine('execution-line', `板間通訊正常 · ${execution.linkAgeMs} ms 前收到資料 · ${bus}`,
      !valid || !running || faults !== 0 || !!r.errorCode);
    const failed = execution.lastFailedAddress, failedParam = execution.paramFailedAddress;
    const code = Number.isInteger(execution.lastReadResult) ?
      '0x' + execution.lastReadResult.toString(16).padStart(2, '0').toUpperCase() : '—';
    const diagnostics = [`讀取結果 ${code}`, `最近失敗位址 ${failed > 0 ? failed : '—'}`,
      `寫入失敗 ${fmt(execution.writeFailures)} 次`];
    if (failedParam > 0) diagnostics.push(`參數讀取失敗位址 ${failedParam}`);
    if (ignoredFaultMask(m)) diagnostics.push(`R304.4–6 僅記錄 · 控制故障值 ${faults}`);
    if (valid && m.compressorStateTelemetryOnly === true) diagnostics.push(`壓縮機狀態 R314 原始值 ${fmt(m.compressorState)}`);
    statusLine('diagnostic-line', diagnostics.join(' · '),
      !!execution.lastReadResult || !!execution.writeFailures || failedParam > 0);
    const source = storage.source === 'flash' ? 'Flash 設定' : storage.source === 'backup' ? '備份設定' :
      storage.source === 'defaults' ? '內建預設值' : '來源未確認';
    const flash = [source];
    if (storage.hasSavedConfig) flash.push(`版本 ${fmt(storage.generation)}`);
    if (!storage.ready) flash.push('無法寫入 Flash');
    if (storage.configWarning) flash.push('設定檔異常');
    if (storage.error) flash.push(storage.error);
    flash.push(!hasConfig() ? '運轉參數不完整' :
      storage.unsavedChanges || !storage.hasSavedConfig ? '運轉參數尚未儲存' : '運轉參數已儲存');
    statusLine('flash-line', flash.join(' · '), !storage.ready || storage.configWarning || !hasConfig() || !!storage.error);
  }
  if (!active) {
    statusLine('health-line', state.ready ? 'USB 資料逾時，已停用操作' : '請將電腦接到面板 B 的 USB 連接埠', state.ready);
    statusLine('logger-line', '尚無即時記錄狀態');
  } else {
    const { storage, logger } = s;
    const panel = [`USB 更新於 ${state.updated}`];
    if ('oledReady' in storage) panel.push(storage.oledReady ? 'OLED 正常' : '未偵測到 OLED');
    statusLine('health-line', panel.join(' · '), storage.oledReady === false);
    const progress = logger.rowsPerFile ? `${logger.rowsSent}/${logger.rowsPerFile}` : fmt(logger.rowsSent);
    const phase = logger.failed ? '記錄異常 ' + (logger.error || '') : logger.stopping ? '關檔中' :
      logger.closed ? '已關檔' : logger.recording ? '記錄中' : '準備中';
    statusLine('logger-line', `${phase} · ${logger.filename || '尚無檔案'} · ${progress} 筆 · 缺筆 ${fmt(logger.dropped)}`, !!logger.failed);
  }
  renderSettings();
  if (state.view === 'live') renderLive();
  controls();
}
function loggerAllowed(action) {
  // The SD card can be closed even when the control Pico is offline.
  if (!fresh() || state.busy) return false;
  const l = state.snapshot.logger;
  if (l.stopping) return false;
  if (action === 'retry') return l.failed === true;
  if (action === 'start') return !l.failed && !l.recording && l.closed === true;
  return action === 'stop' && !l.failed && l.recording === true;
}
function controls() {
  const active = fresh(), allowed = editable();
  $('connection-label').textContent = state.connecting ? '正在連線…' : !state.client ? '未連線' :
    active ? '面板 B USB 已連線' : '等待面板 B 回覆';
  $('connection-label').classList.toggle('online', active);
  $('connect-button').textContent = state.client ? '中斷連線' : '連線';
  $('connect-button').disabled = state.connecting || state.busy || !navigator.serial || !window.isSecureContext;
  $('ports').disabled = !!state.client || state.connecting || !navigator.serial;
  $('scan-button').disabled = !!state.client || state.connecting || !navigator.serial;
  $('read-button').disabled = !state.ready || state.busy || state.polling;
  $('export-button').disabled = !editable();
  $('clock-set').disabled = !active || state.busy || relayLocked() || state.clockPending !== null;
  $('import-button').disabled = !allowed;
  $('apply-button').disabled = !allowed || !state.draft.size;
  $('save-button').disabled = !allowed || !!state.draft.size || !state.snapshot.storage.ready;
  $('edit-value').disabled = !allowed || !state.selected;
  $('stage-button').disabled = !allowed || !state.selected;
  $('clear-button').disabled = !state.draft.size || state.busy;
  $('defrost-button').disabled = !defrostAllowed();
  if (defrostDialog && !defrostAllowed()) cancelDefrostPrompt();
  for (const action of ['start', 'stop', 'retry']) $('logger-' + action).disabled = !loggerAllowed(action) || relayLocked();
  renderRelays();
}
function acceptSnapshot(data) {
  if (data?.execution?.mode !== 'dual-pico') throw new Error('請選擇面板 B 的 USB 連接埠');
  const { execution, storage } = data;
  if (storage?.owner !== 'controller' || typeof execution.controlStatus !== 'string' ||
      typeof execution.controllerOnline !== 'boolean' || typeof execution.controllerReady !== 'boolean') {
    throw new Error('請使用支援控制板 A 自主控制與 Flash 設定的雙 Pico 程式');
  }
  if (!['storage', 'logger', 'clock', 'ioParams'].every(key =>
      data[key] && typeof data[key] === 'object' && !Array.isArray(data[key])) ||
      !['ready', 'hasSavedConfig', 'configWarning', 'unsavedChanges'].every(key => typeof storage[key] === 'boolean')) {
    throw new Error('韌體狀態封包不完整');
  }
  if (state.snapshot && execution.boot !== state.snapshot.execution.boot) {
    resetEditor();
    resetRelayTest();
    cancelDefrostPrompt();
  }
  state.snapshot = data;
  state.lastAt = performance.now();
  state.updated = new Date().toLocaleTimeString('zh-TW', { hour12: false });
  render();
}
async function scanPorts() {
  if (!navigator.serial) return;
  const prior = state.ports[$('ports').value]; state.ports = await navigator.serial.getPorts(); $('ports').replaceChildren();
  const option = document.createElement('option'); option.value = ''; option.textContent = '選擇其他連接埠…'; $('ports').append(option);
  state.ports.forEach((port, index) => {
    const info = port.getInfo(), option = document.createElement('option'); option.value = index;
    const vendor = info.usbVendorId == null ? '' : info.usbVendorId.toString(16).padStart(4, '0').toUpperCase();
    const product = info.usbProductId == null ? '' : info.usbProductId.toString(16).padStart(4, '0').toUpperCase();
    option.textContent = `USB ${vendor}:${product} · ${index + 1}`;
    if (port === prior || (!prior && state.ports.length === 1)) option.selected = true; $('ports').append(option);
  });
}
async function disconnect() {
  cancelDefrostPrompt();
  await leaveRelayTest();
  resetRelayTest();
  const client = state.client; state.client = null; state.ready = false; state.polling = false;
  state.snapshot = null; state.fields = []; state.collapsed.clear();
  state.clockPending = null;
  fieldRows.clear(); $('settings-body').replaceChildren(); resetEditor();
  renderLive(); render();
  if (client) {
    message('USB 已中斷連線');
    await client.close();
    log('連線已結束');
  }
}
async function connect() {
  if (state.connecting || state.busy) return;
  if (state.client) { await disconnect(); return; }
  let client;
  try {
    state.connecting = true;
    controls();
    const selected = $('ports').value;
    const port = selected === '' ? await navigator.serial.requestPort() : state.ports[Number(selected)];
    if (!port) throw new Error('請選擇面板 B 的 USB Serial 連接埠');
    await disconnect();
    client = new PicoClient(port);
    state.client = client;
    client.addEventListener('log', event => { if (state.client === client) log(event.detail); });
    client.addEventListener('error', event => { if (state.client === client) { state.ready = false; render(); log(event.detail, true); message(event.detail, true); } });
    client.addEventListener('closed', () => { if (state.client === client) void disconnect(); });
    await client.open(); const description = await client.request('describe');
    if (!Array.isArray(description.fields) || !description.fields.length || description.fields.some(field => !field ||
      typeof field.name !== 'string' || !['int', 'float'].includes(field.type) || !Number.isFinite(field.min) || !Number.isFinite(field.max)) ||
      new Set(description.fields.map(field => field.name)).size !== description.fields.length) throw new Error('韌體參數描述不完整，請更新 Pico 韌體');
    const snapshot = await client.request('snapshot');
    if (client !== state.client) return;
    state.fields = description.fields;
    state.ready = true;
    acceptSnapshot(snapshot);
    log('面板 B USB 連線完成');
    message('已連線至面板 B');
  } catch (error) {
    if (client && client === state.client) await disconnect();
    if (error.name !== 'NotFoundError') { log(error.message, true); message(error.message, true); }
  } finally { state.connecting = false; render(); }
}
async function poll() {
  if (!state.client || !state.ready || state.polling || state.busy || relayPending) return;
  const client = state.client; state.polling = true;
  try { const snapshot = await client.request('snapshot', snapshotArgs()); if (state.client === client) acceptSnapshot(snapshot); }
  catch (error) {
    if (state.client === client) {
      state.snapshot = null;
      render();
      log(error.message, true);
      message(error.message, true);
    }
  }
  finally { if (state.client === client) { state.polling = false; controls(); } }
}
async function mutate(op, values) {
  if (relayLocked()) return;
  if (op.startsWith('defrost.') && (op !== 'defrost.force' || !defrostAllowed() ||
      values?.client !== state.client || values.boot !== state.snapshot.execution.boot || document.hidden)) return;
  if (op === 'clock.set') {
    if (!fresh() || state.busy || state.clockPending !== null) return;
  } else if (op.startsWith('logger.') ? !loggerAllowed(op.slice(7)) : !editable()) return;
  if (op === 'config.save' && (!state.snapshot.storage.ready || state.draft.size)) return;
  if (op === 'config.apply') { try { validateConfig({ ...state.snapshot.config, ...values }, state.fields); } catch (error) { message(error.message, true); return; } }
  state.busy = true; controls(); const client = state.client;
  try {
    const args = op === 'clock.set' ? { localTime: wallTime(new Date()) } :
      op === 'defrost.force' ? {} : values ? { values } : {};
    await client.request(op, args);
    if (state.client !== client) return;
    if (op === 'clock.set') state.clockPending = performance.now();
    if (op === 'config.apply') state.draft.clear();
    const notice = {
      'config.apply': '已暫時套用運轉參數。若需保留，請再儲存至控制板 A 的 Flash。',
      'config.save': '設定已儲存至控制板 A 的 Flash。',
      'defrost.force': '除霜請求已接受，請查看設備回饋。',
      'clock.set': '已寫入電腦本地時間，等待 DS1302 確認走時。',
      'logger.start': '已要求開始記錄，請查看 SD 卡狀態。',
      'logger.stop': '已要求停止記錄，請等候顯示「已關檔」。',
      'logger.retry': '已要求重試 SD 卡記錄。'
    }[op];
    message(notice);
    log(notice);
    const next = await client.request('snapshot');
    if (state.client === client) acceptSnapshot(next);
  } catch (error) {
    if (state.client === client) {
      state.snapshot = null;
      log(`${op} · ${error.message}`, true);
      message(op === 'clock.set' ? clockError(error.message) : error.message, true);
    }
  }
  finally { state.busy = false; render(); }
}
function downloadConfig() {
  if (!editable()) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(state.snapshot.config, null, 2) + '\n'], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = 'config.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  message('已匯出控制板 A 目前的參數（不含待套用編輯）');
}
initRelays();
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  view(button.dataset.view);
  if (state.view === 'relays' || location.hash === '#relays') location.hash = state.view;
}));
window.addEventListener('hashchange', () => {
  const next = location.hash.slice(1) || 'settings';
  if (['settings', 'live', 'relays', 'logs'].includes(next)) view(next);
});
if (location.hash === '#relays') view('relays');
$('connect-button').addEventListener('click', () => void connect());
$('scan-button').addEventListener('click', () => scanPorts().catch(error => message(error.message, true)));
$('read-button').addEventListener('click', () => void poll());
$('clock-set').addEventListener('click', () => void mutate('clock.set'));
$('editor').addEventListener('submit', event => {
  event.preventDefault(); if (!editable() || !state.selected || inactiveSetting(state.selected)) return;
  const key = state.selected, spec = state.fields.find(field => field.name === key);
  try {
    const value = parseSetting($('edit-value').value, spec);
    if (value === state.snapshot.config[key]) state.draft.delete(key); else state.draft.set(key, value);
    message('已加入待套用值'); renderSettings(); controls();
  } catch (error) { message(error.message, true); }
});
$('clear-button').addEventListener('click', clearDraft);
$('apply-button').addEventListener('click', () => void mutate('config.apply', Object.fromEntries(state.draft)));
$('save-button').addEventListener('click', () => void mutate('config.save'));
for (const action of ['start', 'stop', 'retry']) {
  $('logger-' + action).addEventListener('click', () => void mutate('logger.' + action));
}
$('defrost-button').addEventListener('click', () => {
  if (defrostDialog || !defrostAllowed() || document.hidden) return;
  defrostDialog = { client: state.client, boot: state.snapshot.execution.boot };
  $('confirm-dialog').returnValue = 'cancel';
  $('confirm-dialog').showModal();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelDefrostPrompt(); });
$('confirm-dialog').addEventListener('close', () => {
  const action = defrostDialog;
  defrostDialog = null;
  if (action && $('confirm-dialog').returnValue === 'confirm') void mutate('defrost.force', action);
});
$('import-button').addEventListener('click', () => { if (editable()) $('import-file').click(); });
$('import-file').addEventListener('change', async event => {
  const file = event.target.files[0], client = state.client; event.target.value = ''; if (!file || !editable()) return;
  try {
    if (file.size > 65536) throw new Error('設定檔超過 64KB');
    const config = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    if (client !== state.client || !editable()) throw new Error('連線狀態已改變，請重新匯入');
    if (!config || Array.isArray(config) || config.schemaVersion !== 1) throw new Error('需要 schemaVersion: 1 的設定檔');
    const next = new Map(state.draft);
    for (const [key, value] of Object.entries(config)) {
      if (key === 'schemaVersion') continue; const spec = state.fields.find(field => field.name === key);
      if (!spec || typeof value !== 'number') throw new Error(`未知欄位或錯誤型別：${key}`); parseSetting(value, spec);
      if (value === state.snapshot.config[key]) next.delete(key); else next.set(key, value);
    }
    state.draft = next; renderSettings(); controls(); message('已匯入為待套用值，尚未傳送到 Pico'); log(`匯入設定檔 ${file.name}`);
  } catch (error) { message(`匯入失敗：${error.message}`, true); }
});
$('export-button').addEventListener('click', downloadConfig);
navigator.serial?.addEventListener('disconnect', event => { if (state.client?.port === event.target) void disconnect(); });
window.addEventListener('beforeunload', () => { void leaveRelayTest(); });
setInterval(() => void poll(), 500);
setInterval(() => { if (state.ready && !validData()) render(); }, 250);
render();
if (!navigator.serial || !window.isSecureContext) message('請使用桌面版 Chrome 或 Edge。若瀏覽器限制本機檔案的 USB 存取，請從 localhost 開啟。', true);
else scanPorts().catch(error => message(error.message, true));
