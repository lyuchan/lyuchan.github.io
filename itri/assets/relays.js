'use strict';

// FC03 field names define the readback. Only these nine integer addresses
// can be selected, even if another row is added to the live-data table.
const relayChannels = [
  [337, 'indoorFanRelay', '內風機'],
  [338, 'outdoorFanRelay', '外風機'],
  [339, 'defrostRelay1', '除霜加熱 1'],
  [340, 'defrostRelay2', '除霜加熱 2'],
  [341, 'defogRelay', '除霧'],
  [342, 'lightRelay1', '燈管 1'],
  [343, 'lightRelay2', '燈管 2／可能接液管閥'],
  [344, 'fourWayValveRelay', '四方閥'],
  [345, 'faultRelay', '故障繼電器']
];
const relayPhases = new Map([
  ['off', '尚未進入'], ['preparing', '接管與關閉中'], ['ready', '可選擇一路'],
  ['starting', '等待開啟回讀'], ['on', '已回讀開啟'], ['stopping', '等待關閉回讀'],
  ['held', '已結束測試'], ['fault', '測試異常'], ['resuming', '恢復控制中']
]);
const relayReasons = new Map([
  ['stale', '資料已逾時，請檢查通訊。'],
  ['not-idle', '系統尚未停止，無法進入測試。'],
  ['compressor', '僅限未接壓縮機、R304.7 為唯一故障且 R352 為 0 時進入。'],
  ['other-fault', '另有故障，請核對上方告警和即時狀態。'],
  ['motion', '轉速命令或回授尚未歸零。'],
  ['unsafe', '設備未符合測試保護條件，請核對即時狀態。'],
  ['not-standby', 'I/O 板未處於待機狀態。'],
  ['not-owner', 'A 未確認取得 I/O 控制權。'],
  ['relay-on', '仍有繼電器回讀為開啟，請核對實際輸出。'],
  ['unconfirmed', '尚未確認輸出已關閉，請維持隔離。'],
  ['timeout', '測試已逾時。'], ['link-lost', '測試心跳中斷。'],
  ['write-failed', 'I/O 寫入未獲確認。'], ['readback', '回讀與命令不符。'],
  ['release-failed', '控制權釋放未確認。'], ['io-offline', 'I/O 通訊中斷。'],
  ['Controller offline', '控制板 A 離線。'], ['Controller restarted', '控制板 A 已重啟。'],
  ['Controller reply timeout', '控制板 A 回覆逾時。'], ['Expired relay command', '操作已過期。'],
  ['Invalid relay protocol or controller boot', '控制板已重啟或通訊版本不符。'],
  ['Relay test unavailable on controller', '目前控制板韌體未支援繼電器測試。'],
  ['Invalid or blocked relay pulse', '本次開啟要求已被拒絕。'],
  ['Relay test entry blocked', '目前不符合進入條件。'], ['Autonomous restart blocked', '目前無法恢復自主控制。']
]);
const relayCards = new Map();
const relayLive = phase => ['preparing', 'ready', 'starting', 'on', 'stopping'].includes(phase);
const uint32 = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
let relayPending = null, relayDialog = null, relayConsent = null, relayNotice = '';

function relayState() {
  if (!linked()) return null;
  const s = state.snapshot, t = s.relayTest;
  if (!uint32(s.execution.boot) || t?.version !== 1 || !relayPhases.has(t.phase) ||
      !uint32(t.token) || !t.token || !uint32(t.remainingMs) ||
      !(t.address === 0 || relayCards.has(t.address)) ||
      !['canEnter', 'canPulse', 'canResume'].every(k => typeof t[k] === 'boolean')) return null;
  return t;
}
function relayLocked() {
  const s = state.snapshot;
  return !!relayPending || s?.execution?.controlStatus === 'relay-test' ||
    (s?.relayTest != null && s.relayTest.phase !== 'off');
}
function snapshotArgs() {
  // The panel may forward this heartbeat only while the test tab is visible.
  return state.view === 'relays' && !document.hidden && relayLive(relayState()?.phase) ?
    { relayBoot: state.snapshot.execution.boot } : {};
}
function relayAllowed(op, address) {
  const t = relayState();
  if (!t) return false;
  // A can still attempt shutdown without fresh Modbus values. Never let an
  // outstanding start command disable a manual stop.
  if (op === 'relay.exit') return relayPending?.op !== 'relay.exit' &&
    (relayLive(t.phase) || t.phase === 'fault' || relayPending?.op === 'relay.enter');
  if (op === 'relay.stop') return !['relay.stop', 'relay.exit'].includes(relayPending?.op) &&
    (['starting', 'on'].includes(t.phase) && t.address === address ||
      relayPending?.op === 'relay.pulse' && relayPending.address === address);
  if (state.view !== 'relays' || document.hidden || state.busy || relayPending || !validData()) return false;
  if (op === 'relay.enter') return t.canEnter && ['off', 'held'].includes(t.phase);
  if (op === 'relay.resume') return t.canResume && t.phase === 'held';
  return op === 'relay.pulse' && relayConsent === state.snapshot.execution.boot &&
    t.phase === 'ready' && t.canPulse && t.address === 0 && relayCards.has(address) &&
    relayChannels.every(([, key]) => state.snapshot.modbus[key] === 0);
}

function relayPrompt(op) {
  if (!relayAllowed(op)) return;
  const enter = op === 'relay.enter';
  relayDialog = { op, boot: state.snapshot.execution.boot, token: relayState().token };
  $('relay-dialog-title').textContent = enter ? '確認進入繼電器測試' : '確認恢復自主控制';
  $('relay-dialog-detail').textContent = enter ?
    '控制板 A 將暫停自主控制，接管 I/O 並先要求關閉全部繼電器，包含故障繼電器。請先確認現場接線及隔離狀態。' :
    'A 將重新檢查啟動條件。條件滿足後可能自動啟動壓縮機及其他設備，請先確認現場可以運轉。';
  $('relay-isolation').hidden = !enter;
  $('relay-isolated').checked = false;
  $('relay-confirm').textContent = enter ? '確認進入' : '確認恢復';
  $('relay-confirm').disabled = enter;
  $('relay-dialog').returnValue = 'cancel';
  $('relay-dialog').showModal();
}
function relayPromptValid() {
  return relayDialog && relayAllowed(relayDialog.op) &&
    relayDialog.boot === state.snapshot.execution.boot && relayDialog.token === relayState().token;
}

async function relayCommand(op, address = 0) {
  if (!relayAllowed(op, address)) return;
  const t = relayState(), boot = state.snapshot.execution.boot, client = state.client;
  const args = { boot };
  if (op === 'relay.enter' || op === 'relay.resume') {
    if (!relayPromptValid() || relayDialog.op !== op) return;
    args.token = t.token;
    if (op === 'relay.enter') {
      if (!$('relay-isolated').checked) return;
      args.isolated = true;
    } else args.confirm = true;
  } else if (op === 'relay.pulse') {
    const seconds = Number($('relay-seconds').value);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 5) return;
    Object.assign(args, { token: t.token, address, seconds });
  }
  if (op === 'relay.exit') relayConsent = null;
  const task = { op, address };
  relayPending = task;
  relayNotice = '';
  const label = op + (address ? ' R' + address : '');
  log('送出 ' + label);
  render();
  try {
    const ack = await client.request(op, args);
    if (state.client !== client || relayPending !== task) return;
    if (ack?.accepted !== true) throw new Error('未收到受理確認。');
    log('已受理 ' + label + '，等待控制板回讀。');
    if (op === 'relay.enter') relayConsent = boot;
    const next = await client.request('snapshot', snapshotArgs());
    if (state.client === client && relayPending === task) acceptSnapshot(next);
  } catch (error) {
    if (state.client !== client || relayPending !== task) return;
    relayNotice = label + ' 未確認，請核對現場輸出。' + (relayReasons.get(error.message) || error.message);
    log(relayNotice, true);
    message(relayNotice, true);
    // Require a new state before any further energizing action. Never retry.
    relayConsent = null;
  } finally {
    if (relayPending === task) { relayPending = null; render(); }
  }
}

function leaveRelayTest() {
  relayConsent = null;
  if (relayLive(relayState()?.phase) || relayPending?.op === 'relay.enter')
    return relayCommand('relay.exit');
}
function resetRelayTest() {
  relayConsent = relayPending = null;
  relayNotice = '';
  if ($('relay-dialog').open) $('relay-dialog').close('cancel');
}

function relayHint(t, valid) {
  if (!fresh()) return '連接面板 B 後即可檢查測試條件。';
  if (!linked()) return '尚未收到 A 的最新狀態，無法確認輸出。';
  if (!t) return '繼電器測試需要 A、B 同時更新至支援測試的韌體。';
  if (t.error) return (t.failedAddress ? 'R' + t.failedAddress + ' · ' : '') +
    (relayReasons.get(t.error) || t.error);
  if (!valid) return '等待 I/O 最新回讀，請維持負載隔離。';
  if (t.phase === 'held') return '自主控制暫停中。' +
    (t.reason ? relayReasons.get(t.reason) || t.reason : '請檢查現場，再決定是否恢復。');
  if (t.phase === 'ready' && relayConsent !== state.snapshot.execution.boot)
    return '請先全部關閉並結束，再由本頁重新確認現場隔離。';
  if (t.phase === 'off' && t.canEnter) return 'A 已確認測試條件。進入時將先要求所有繼電器關閉。';
  if (t.phase === 'ready' && t.canPulse) return relayCards.has(t.lastVerified) ?
    'R' + t.lastVerified + ' 已先後回讀開啟、關閉。可選擇下一路。' : '選擇一路開啟，可隨時手動關閉。';
  if (['starting', 'on'].includes(t.phase)) return 'R' + t.address + ' 已選取。請核對回讀與實際觸點。';
  if (t.phase === 'stopping') return '確認全部關閉後才能操作下一路。';
  if (t.reason) return relayReasons.get(t.reason) || t.reason;
  return '請等待控制板 A 核對輸出狀態。';
}
function renderRelayTimer() {
  const t = relayState();
  let text = '';
  if (['starting', 'on'].includes(t?.phase)) {
    const remaining = t.remainingMs - state.snapshot.execution.linkAgeMs - age();
    text = 'R' + t.address + ' · ' + (remaining > 0 ? '剩 ' + (remaining / 1000).toFixed(1) + ' 秒' :
      t.phase === 'starting' && !t.remainingMs ? '準備開啟' : '等待關閉確認');
  }
  if ($('relay-timer').textContent !== text) $('relay-timer').textContent = text;
}
function renderRelays() {
  const t = relayState(), valid = validData();
  if (relayDialog && !relayPromptValid() && $('relay-dialog').open) $('relay-dialog').close('cancel');
  if (!t || (!relayPending && !relayLive(t.phase))) relayConsent = null;
  const phase = relayPhases.get(t?.phase) || (linked() ? '尚未支援' : '未連線');
  const check = $('relay-phase').parentElement;
  const reason = t?.error ? relayHint(t, valid) : relayNotice || relayHint(t, valid);
  const pending = relayPending ? '要求已送出' : phase;
  if ($('relay-phase').textContent !== pending) $('relay-phase').textContent = pending;
  if ($('relay-reason').textContent !== reason) $('relay-reason').textContent = reason;
  check.dataset.level = relayNotice || t?.error || t?.phase === 'fault' ? 'error' :
    t?.phase === 'ready' && valid && t.canPulse ? 'ok' : linked() ? 'warning' : '';
  const exiting = relayPending?.op === 'relay.exit';
  $('relay-banner').hidden = !relayLocked();
  $('relay-summary').textContent = exiting ? '已要求全部關閉' : !t ? '無法確認繼電器狀態' : '繼電器測試 · ' + phase;
  $('relay-exit').hidden = t?.phase === 'held' || t?.phase === 'resuming';
  $('relay-exit').disabled = !relayAllowed('relay.exit');
  $('relay-exit').textContent = t?.phase === 'fault' ? '重試全部關閉' : '全部關閉並結束';
  $('relay-enter').hidden = !!t && !['off', 'held'].includes(t.phase);
  $('relay-enter').disabled = !relayAllowed('relay.enter');
  $('relay-resume').hidden = t?.phase !== 'held';
  $('relay-resume').disabled = !relayAllowed('relay.resume');
  $('relay-seconds').disabled = !!relayPending || !!t && !['off', 'ready', 'held'].includes(t.phase);
  for (const [address, item] of relayCards) {
    const value = valid ? state.snapshot.modbus[item.key] : undefined;
    item.card.dataset.value = value === 0 || value === 1 ? String(value) : '';
    item.card.classList.toggle('selected', t?.address === address);
    item.read.textContent = value === 0 ? '回讀 關' : value === 1 ? '回讀 開' : '回讀 —';
    item.open.disabled = !relayAllowed('relay.pulse', address);
    item.open.textContent = '開啟 ' + $('relay-seconds').value + ' 秒';
    item.close.disabled = !relayAllowed('relay.stop', address);
  }
  renderRelayTimer();
}
function initRelays() {
  for (const [address, key, name] of relayChannels) {
    const card = document.createElement('article');
    card.className = 'relay-channel';
    card.dataset.address = address;
    const info = document.createElement('div'), actions = document.createElement('div');
    const reg = document.createElement('span'), title = document.createElement('h3'), read = document.createElement('span');
    reg.className = 'relay-reg';
    reg.textContent = 'R' + address;
    title.textContent = name;
    read.className = 'relay-readback';
    const open = document.createElement('button'), close = document.createElement('button');
    open.className = 'primary relay-open';
    close.className = 'relay-close';
    open.disabled = close.disabled = true;
    open.setAttribute('aria-label', '開啟 ' + name + ' R' + address);
    close.setAttribute('aria-label', '關閉 ' + name + ' R' + address);
    close.textContent = '關閉';
    open.addEventListener('click', () => void relayCommand('relay.pulse', address));
    close.addEventListener('click', () => void relayCommand('relay.stop', address));
    info.append(reg, title, read);
    actions.append(open, close);
    card.append(info, actions);
    $('relay-grid').append(card);
    relayCards.set(address, { key, card, read, open, close });
  }
  $('relay-seconds').addEventListener('change', renderRelays);
  $('relay-enter').addEventListener('click', () => relayPrompt('relay.enter'));
  $('relay-resume').addEventListener('click', () => relayPrompt('relay.resume'));
  $('relay-exit').addEventListener('click', () => void relayCommand('relay.exit'));
  $('relay-isolated').addEventListener('change', () => { $('relay-confirm').disabled = !$('relay-isolated').checked; });
  $('relay-dialog').addEventListener('close', () => {
    if ($('relay-dialog').returnValue === 'confirm' && relayPromptValid()) void relayCommand(relayDialog.op);
    relayDialog = null;
    $('relay-isolated').checked = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.view === 'relays') void leaveRelayTest();
    renderRelays();
  });
  window.addEventListener('pagehide', () => { void leaveRelayTest(); });
  setInterval(() => { if (!$('relay-banner').hidden) renderRelayTimer(); }, 100);
}
