const PREFIX = '@pico ';
function encodeRequest(id, op, args = {}) {
  const raw = PREFIX + JSON.stringify({ ...args, protocol: 1, id, op }, (_, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('不接受 NaN 或 Infinity');
    return value;
  });
  const data = new TextEncoder().encode(raw);
  if (data.length > 4096) throw new Error('指令超過 4096 bytes 限制');
  return new TextEncoder().encode(raw + '\n');
}

class LineDecoder {
  bytes = []; dropping = false;
  feed(data) {
    const events = [];
    for (const byte of data) {
      if (byte !== 10) {
        if (!this.dropping) this.bytes.push(byte);
        if (this.bytes.length > 65536) { this.bytes = []; this.dropping = true; }
        continue;
      }
      if (this.dropping) {
        events.push({ type: 'log', text: '丟棄過長序列資料' });
        this.bytes = []; this.dropping = false; continue;
      }
      const text = new TextDecoder().decode(new Uint8Array(this.bytes)).replace(/\r$/, '');
      this.bytes = [];
      if (!text.startsWith(PREFIX)) { if (text) events.push({ type: 'log', text }); continue; }
      try {
        const packet = JSON.parse(text.slice(PREFIX.length), (_, value) => {
          if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('非有限數值');
          return value;
        });
        if (!packet || packet.protocol !== 1 || !Number.isInteger(packet.id) || packet.id < 0 ||
          typeof packet.ok !== 'boolean' || typeof packet.op !== 'string') throw new Error('協定封包不完整');
        events.push({ type: 'packet', packet });
      } catch (error) { events.push({ type: 'log', text: `無效協定資料：${error.message}` }); }
    }
    return events;
  }
}

function parseSetting(raw, spec) {
  const text = String(raw).trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) throw new Error('請輸入有效數字');
  const value = Number(text);
  if (!Number.isFinite(value)) throw new Error('不接受 NaN 或 Infinity');
  if (spec.type === 'int' && !Number.isInteger(value)) throw new Error('此參數需要整數');
  if (value < spec.min || value > spec.max) throw new Error(`範圍 ${spec.min} ～ ${spec.max}`);
  return value;
}
function validateConfig(config, fields) {
  for (const [key, value] of Object.entries(config)) {
    if (key === 'schemaVersion') { if (value !== 1) throw new Error('需要 schemaVersion: 1'); continue; }
    const spec = fields.find(field => field.name === key);
    if (!spec || typeof value !== 'number') throw new Error(`未知欄位或錯誤型別：${key}`);
    parseSetting(value, spec);
  }
  if (config.Min_CompressorSpeed > config.Max_CompressorSpeed ||
    [config.Fix_CompressorSpeed, config.defrostCompressorSpeed].some(value =>
      value < config.Min_CompressorSpeed || value > config.Max_CompressorSpeed)) throw new Error('壓縮機最低、最高、固定與除霜轉速有衝突');
  if (config.eev_opening > config.EEVMax || config.Fix_eevOpening > config.EEVMax) throw new Error('EEV 初始／固定開度不可超過最大開度');
  if (config.SHDMin >= config.SHDMax) throw new Error('過熱度最小值必須低於最大值');
  if (config.bb === 0 && config.cc === 0) throw new Error('bb 與 cc 不能同時為零');
  return config;
}
// 舊版 A 未回報遮罩時沿用原始值。只接受這台設備指定的 R304.4–6。
function ignoredFaultMask(m) {
  return m.ignoredFaultMask === 0x00700000 ? m.ignoredFaultMask : 0;
}
function controlFaults(m) {
  if (!Number.isInteger(m.errorCode) || m.errorCode < 0 || m.errorCode > 0xffffffff) return null;
  return (m.errorCode & ~ignoredFaultMask(m)) >>> 0;
}
function canDefrost(snapshot) {
  const { execution, runtime: r, modbus: m } = snapshot;
  // Only an explicit capability from A makes R314 informational. Older A
  // firmware still rejects state 16 and its recovery interval.
  return execution.controllerReady === true && execution.controlStatus === 'running' &&
    r.runState === 1 && r.f_defrost === false && r.errorCode === 0 &&
    Number.isInteger(m.compressorState) && m.compressorState >= 0 && m.compressorState <= 0xffff &&
    (m.compressorStateTelemetryOnly === true || (m.compressorState !== 16 && r.Error16_protectState === 0)) &&
    m.overloadSignal === 0 && controlFaults(m) === 0;
}

class PicoClient extends EventTarget {
  port; reader; writer; closed = false; pending = new Map(); sequence = 0; writeChain = Promise.resolve();
  constructor(port) { super(); this.port = port; }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  async open() {
    await this.port.open({ baudRate: 115200, dataBits: 8, stopBits: 1, parity: 'none', bufferSize: 65536 });
    this.writer = this.port.writable.getWriter(); this.reader = this.port.readable.getReader();
    this.readTask = this.readLoop();
  }
  async readLoop() {
    const decoder = new LineDecoder();
    try {
      while (!this.closed) {
        const { value, done } = await this.reader.read();
        if (done) break;
        for (const event of decoder.feed(value)) {
          if (event.type === 'log') { this.emit('log', event.text); continue; }
          const packet = event.packet, request = this.pending.get(packet.id);
          if (!request || request.op !== packet.op) { this.emit('log', '忽略無對應請求的封包'); continue; }
          this.pending.delete(packet.id); clearTimeout(request.timer);
          if (packet.ok) request.resolve(packet.data ?? {});
          else request.reject(new Error(packet.error || '設備拒絕指令'));
        }
      }
      if (!this.closed) throw new Error('USB 連線已結束');
    } catch (error) {
      if (!this.closed) { this.emit('error', error.message); void this.close(error.message); }
    } finally { this.reader?.releaseLock(); this.reader = null; }
  }
  request(op, args = {}, timeout = 5000) {
    if (this.closed || !this.writer) return Promise.reject(new Error('USB 尚未連線'));
    if (this.pending.size >= 32) return Promise.reject(new Error('待處理請求過多'));
    const id = ++this.sequence, data = encodeRequest(id, op, args);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id); reject(new Error(`${op} 等待逾時，請檢查最新狀態。系統不會重送操作。`));
      }, timeout);
      this.pending.set(id, { op, resolve, reject, timer });
      this.writeChain = this.writeChain.then(async () => {
        if (this.closed || !this.pending.has(id)) return;
        await this.writer.write(data);
      }).catch(error => {
        const request = this.pending.get(id);
        if (request) { clearTimeout(request.timer); this.pending.delete(id); reject(error); }
        if (!this.closed) { this.emit('error', error.message); void this.close(error.message); }
      });
    });
  }
  async close(reason = 'USB 已中斷') {
    if (this.closed) return;
    this.closed = true;
    for (const request of this.pending.values()) { clearTimeout(request.timer); request.reject(new Error(reason)); }
    this.pending.clear();
    try { await this.reader?.cancel(); } catch { /* Device may already be removed. */ }
    try { await this.readTask; } catch { /* Reader cleanup must precede port.close(). */ }
    try { await this.writer?.abort(); } catch { /* Release the writer even after an unplug. */ }
    try { this.writer?.releaseLock(); } catch { /* Already released. */ }
    this.writer = null;
    try { await this.port.close(); } catch { /* Port may already be closed. */ }
    this.emit('closed', reason);
  }
}
