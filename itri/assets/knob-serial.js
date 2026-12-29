'use strict';

// One session per user-selected port. Only KNOB? is allowed before identification.
class KnobSerial {
  #port;
  #onDrop;
  #starting;
  #closing;
  #reader;
  #writer;
  #reading;
  #opened = false;
  #ready = false;
  #pending = null;
  #sequence = Math.floor(Math.random() * 999999999);

  constructor(port, onDrop) {
    this.#port = port;
    this.#onDrop = onDrop;
  }

  async #start() {
    await this.#port.open({ baudRate: 115200, dataBits: 8, stopBits: 1, parity: 'none' });
    this.#opened = true;
    if (this.#closing) return;
    if (this.#port.setSignals) {
      try { await this.#port.setSignals({ dataTerminalReady: true }); }
      catch { /* Some drivers assert DTR on open and cannot change it. */ }
    }
    if (this.#closing) return;
    this.#writer = this.#port.writable.getWriter();
    this.#reader = this.#port.readable.getReader();
    this.#reading = this.#listen();
  }

  async open() {
    if (this.#starting || this.#closing) throw new Error('請重新選擇旋鈕板連接埠。');
    try {
      this.#starting = this.#start();
      await this.#starting;
      const { levels } = await this.#exchange('KNOB?', /^KNOB\/1 READY ([01]{3})$/);
      if (this.#closing) throw new Error('旋鈕板已斷線。');
      this.#ready = true;
      return levels;
    } catch (error) {
      const opened = this.#opened;
      await this.close();
      if (!opened) throw new Error('無法開啟旋鈕板 USB，請確認連接埠未被占用。');
      throw error;
    }
  }

  async send(action) {
    if (!this.#ready || this.#closing) throw new Error('尚未辨識旋鈕板。');
    if (!['LEFT', 'RIGHT', 'PRESS', 'STATUS'].includes(action)) throw new Error('旋鈕操作無效。');
    const id = this.#sequence = this.#sequence % 999999999 + 1;
    const reply = new RegExp('^KNOB/1 ' + id + ' (OK|BLOCKED) ' + action + ' ([01]{3})$');
    return this.#exchange('KNOB/1 ' + id + ' ' + action, reply);
  }

  #exchange(line, pattern) {
    if (this.#closing) return Promise.reject(new Error('旋鈕板已斷線。'));
    if (this.#pending) return Promise.reject(new Error('請等上一筆操作完成。'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.#fail(this.#ready ?
        '旋鈕板未回覆，操作結果未確認。請先查看顯示板再重新連線。' :
        '未辨識到旋鈕板，請確認選到已載入 PicoKnob 的 K 板。'), 2500);
      this.#pending = { pattern, resolve, reject, timer };
      this.#writer.write(new TextEncoder().encode(line + '\n'))
        .catch(() => this.#fail('無法傳送至旋鈕板，請檢查 USB 連線。'));
    });
  }

  async #listen() {
    let line = '', dropping = false;
    try {
      while (!this.#closing) {
        const { value, done } = await this.#reader.read();
        if (done) break;
        for (const byte of value) {
          if (byte !== 10) {
            if (line.length >= 64) dropping = true;
            if (!dropping) line += String.fromCharCode(byte);
            continue;
          }
          const request = this.#pending;
          const match = !dropping && request?.pattern.exec(line.replace(/\r$/, ''));
          line = '';
          dropping = false;
          if (!match) continue;
          clearTimeout(request.timer);
          this.#pending = null;
          request.resolve({ blocked: match[1] === 'BLOCKED', levels: match[match.length - 1] });
        }
      }
    } catch { /* Cable removal may reject read() instead of returning done. */ }
    this.#fail('旋鈕板 USB 連線已中斷。');
  }

  #fail(reason) {
    if (this.#closing) return;
    const notify = this.#ready;
    this.close(reason).then(() => {
      if (notify) return this.#onDrop?.(reason);
    }).catch(error => console.error(error));
  }

  close(reason = '旋鈕板已中斷連線。') {
    if (this.#closing) return this.#closing;
    this.#ready = false;
    if (this.#pending) {
      clearTimeout(this.#pending.timer);
      this.#pending.reject(new Error(reason));
      this.#pending = null;
    }
    this.#closing = this.#release();
    return this.#closing;
  }

  async #release() {
    // The device may already be unplugged. Attempt every cleanup step independently.
    try { await this.#starting; } catch {}
    try { await this.#reader?.cancel(); } catch {}
    try { await this.#reading; } catch {}
    try { this.#reader?.releaseLock(); } catch {}
    try { await this.#writer?.abort(); } catch {}
    try { this.#writer?.releaseLock(); } catch {}
    if (this.#opened) {
      try { await this.#port.close(); } catch {}
    }
  }
}
