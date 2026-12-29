'use strict';

const $ = id => document.getElementById(id);
const wheel = $('wheel');
const buttons = [...document.querySelectorAll('[data-action]')];
const names = { LEFT: '左轉一格', RIGHT: '右轉一格', PRESS: '按下旋鈕' };
const serialAvailable = !!navigator.serial && window.isSecureContext;
const detents = 24; // One displayed revolution. Each action sends exactly one detent.
let device = null, phase = 'preview', busy = false;
let steps = 0, presses = 0, levels = '', drag = null;
let lastScroll = -Infinity;
const ticks = [];
for (let i = 0; i < detents; i++) {
  const tick = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  tick.setAttribute('transform', 'rotate(' + (i * 360 / detents) + ' 160 160)');
  tick.setAttribute('x1', '160');
  tick.setAttribute('x2', '160');
  tick.setAttribute('y1', '7');
  tick.setAttribute('y2', i % 3 ? '15' : '21');
  if (!(i % 3)) tick.classList.add('major');
  $('ticks').append(tick);
  ticks.push(tick);
}

function warn(text = '') {
  $('warning').textContent = text;
  $('warning').hidden = !text;
}

function updateWheel() {
  $('needle').style.transform = 'rotate(' + steps * 360 / detents + 'deg)';
  const selected = ((steps % detents) + detents) % detents;
  ticks.forEach((el, i) => el.classList.toggle('selected', i === selected));
  $('steps').textContent = steps > 0 ? '+' + steps : String(steps);
  $('clicks').textContent = String(presses);
}

function resetSession() {
  steps = presses = 0;
  clearLog();
  updateWheel();
}

function clearLog() {
  $('log').replaceChildren();
  $('empty').hidden = false;
  $('clear').disabled = true;
}

function log(action, result) {
  const item = document.createElement('li');
  const time = document.createElement('time');
  time.textContent = new Date().toLocaleTimeString('zh-TW', { hour12: false });
  const detail = document.createElement('small');
  detail.textContent = result;
  item.append(time, names[action], detail);
  $('log').prepend(item);
  if ($('log').children.length > 3) $('log').lastElementChild.remove();
  $('empty').hidden = true;
  $('clear').disabled = false;
}

function enabled() {
  return phase === 'preview' || (phase === 'live' && levels === '111');
}

function render() {
  const live = phase === 'live';
  const switching = phase === 'opening' || phase === 'closing';
  document.body.classList.toggle('live', live);
  $('mode').textContent = { preview: '離線預覽', opening: '辨識中', live: '已連接 K', closing: '中斷中' }[phase];
  $('connectText').textContent = live ? '中斷連線' : switching ? '請稍候…' : '連接旋鈕 Pico';
  $('connect').disabled = !serialAvailable || switching || busy;
  $('refresh').disabled = !live || busy;
  for (const el of buttons) el.disabled = !enabled();
  ['clk', 'dt', 'sw'].forEach((key, i) => {
    const bit = live ? levels[i] : '';
    $(key).dataset.level = bit;
    $(key).textContent = bit === '1' ? '高' : bit === '0' ? '低' : '—';
  });
  $('hint').textContent = live ?
    (levels !== '111' ? '訊號尚未回到高電位，請檢查接線後重讀腳位。' :
      'K 回覆代表脈衝已送出，請看 B 的 OLED 確認反應。') :
    switching ? '正在切換 USB 連線，暫停旋鈕操作。' :
      '目前在預覽模式，操作只會顯示在本頁。';
}

async function disconnect(reason = '') {
  const previous = device;
  device = null;
  phase = 'closing';
  levels = '';
  busy = false;
  endDrag();
  render();
  await previous?.close();
  phase = 'preview';
  resetSession();
  warn(reason);
  render();
}

async function connect() {
  if (busy || !serialAvailable) return;
  if (phase === 'live') return disconnect();
  if (phase !== 'preview') return;
  phase = 'opening';
  endDrag();
  warn();
  render();
  try {
    // Only Raspberry Pi USB devices are listed. Require K's firmware handshake as well.
    const port = await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x2e8a }] });
    const chosen = new KnobSerial(port, reason => {
      if (device === chosen) void disconnect(reason);
    });
    device = chosen;
    const bits = await chosen.open();
    if (device !== chosen) return;
    levels = bits;
    phase = 'live';
    resetSession();
    render();
    wheel.focus({ preventScroll: true });
  } catch (error) {
    if (error.name === 'NotFoundError') {
      phase = 'preview';
      render();
      return;
    }
    await disconnect(error.message);
  }
}

function feedback(action) {
  const target = document.querySelector('.controls [data-action="' + action + '"]');
  target.classList.add('pulse');
  if (action === 'PRESS') wheel.classList.add('pressing');
  setTimeout(() => {
    target.classList.remove('pulse');
    if (action === 'PRESS') wheel.classList.remove('pressing');
  }, 135);
}

async function execute(action) {
  // Ignore repeats during a pulse. Never queue or retry a click on the panel.
  if (busy || document.hidden) return;
  const read = action === 'STATUS';
  if (read ? phase !== 'live' : !enabled()) return;
  const session = device;
  if (phase === 'live') {
    busy = true;
    render();
    try {
      const reply = await session.send(action);
      if (device !== session) return;
      levels = reply.levels;
      if (read) return;
      if (reply.blocked) {
        log(action, '訊號忙碌，未送出');
        return;
      }
    } catch (error) {
      if (device === session) await disconnect(error.message);
      return;
    } finally {
      if (device === session) {
        busy = false;
        render();
      }
    }
  }
  if (action === 'PRESS') presses++;
  else steps += action === 'RIGHT' ? 1 : -1;
  updateWheel();
  feedback(action);
  log(action, session ? 'K 已送出' : '預覽');
}

$('connect').addEventListener('click', connect);
$('refresh').addEventListener('click', () => void execute('STATUS'));
$('clear').addEventListener('click', clearLog);
for (const button of buttons) {
  button.addEventListener('click', event => {
    // Move pointer users back to dial shortcuts without changing keyboard navigation.
    if (event.detail) wheel.focus({ preventScroll: true });
    void execute(button.dataset.action);
  });
}
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
  const action = { ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Enter: 'PRESS', ' ': 'PRESS' }[event.key];
  if (!action || event.target.closest('a,input,select,textarea')) return;
  // Enter and Space on a focused button retain native activation, including Tab navigation.
  if (action === 'PRESS' && event.target.closest('button')) {
    if (event.repeat) event.preventDefault();
    return;
  }
  event.preventDefault();
  if (action === 'PRESS' && event.repeat) return;
  void execute(action);
});

wheel.addEventListener('wheel', event => {
  if (event.ctrlKey || event.metaKey || !enabled() || !event.deltaY) return;
  event.preventDefault();
  const now = performance.now();
  // Suppress the momentum events that follow a single trackpad stroke.
  const gap = now - lastScroll;
  lastScroll = now;
  if (gap >= 85 && !busy) {
    wheel.focus({ preventScroll: true });
    void execute(event.deltaY < 0 ? 'RIGHT' : 'LEFT');
  }
}, { passive: false });

function angle(event, origin) {
  const x = event.clientX - origin.x, y = event.clientY - origin.y;
  return Math.hypot(x, y) < origin.radius * .3 ? null : Math.atan2(y, x);
}
function endDrag() {
  drag = null;
  wheel.classList.remove('dragging');
}
wheel.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || event.target.closest('button') ||
      !enabled() || busy || drag) return;
  const rect = wheel.getBoundingClientRect();
  const origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, radius: rect.width / 2 };
  if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > origin.radius) return;
  wheel.setPointerCapture(event.pointerId);
  wheel.focus({ preventScroll: true });
  wheel.classList.add('dragging');
  drag = { id: event.pointerId, origin, last: angle(event, origin), delta: 0 };
});
wheel.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  const next = angle(event, drag.origin);
  const prev = drag.last;
  drag.last = next;
  if (prev === null || next === null) { drag.delta = 0; return; }
  const distance = next - prev;
  drag.delta += Math.atan2(Math.sin(distance), Math.cos(distance));
  const one = 2 * Math.PI / detents;
  if (Math.abs(drag.delta) >= one && !busy) {
    const clockwise = drag.delta > 0;
    drag.delta %= one;
    void execute(clockwise ? 'RIGHT' : 'LEFT');
  }
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  wheel.addEventListener(name, event => { if (event.pointerId === drag?.id) endDrag(); });
}
window.addEventListener('blur', endDrag);
window.addEventListener('pagehide', () => { if (device) void disconnect(); });
if (!serialAvailable) warn('這個瀏覽器只能預覽。請使用桌面版 Chrome 或 Edge 開啟控制頁，再選擇旋鈕板的 USB 連接埠。');
updateWheel();
render();
