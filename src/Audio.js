const AUDIO_FILES = {
  chhayLow: 'assets/audio/chhay_low.wav',
  chhayHigh: 'assets/audio/chhay_high.wav',
  chhayRoll: 'assets/audio/chhay_roll.wav',
};

export class AudioManager {
  constructor() {
    /** @type {AudioContext|null} */
    this.ctx = null;
    this.enabled = true;
    this._buffers = {};
    this._loaded = false;
    this._crowdIntensity = 0;
    this._crowdTimer = null;
    this._crowdBeat = 0;
    this._masterGain = null;
  }

  init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this._masterGain = this.ctx.createGain();
    this._masterGain.gain.value = 1;
    this._masterGain.connect(this.ctx.destination);
  }

  async loadSamples() {
    if (this._loaded) return;
    this.init();
    if (!this.ctx) return;

    await Promise.all(
      Object.entries(AUDIO_FILES).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const buf = await res.arrayBuffer();
          this._buffers[key] = await this.ctx.decodeAudioData(buf);
        } catch {
          /* fallback to synthesis */
        }
      }),
    );
    this._loaded = true;
  }

  _ensure() {
    if (!this.ctx) this.init();
    if (this.ctx?.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  /** @param {string} name @param {number} vol @param {number} rate */
  _playSample(name, vol = 0.5, rate = 1) {
    const ctx = this._ensure();
    if (!ctx || !this.enabled) return;
    const buffer = this._buffers[name];
    if (!buffer) return;

    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(this._masterGain || ctx.destination);
    src.start();
  }

  /** @param {number} freq @param {number} dur @param {string} type @param {number} vol */
  _beep(freq, dur, type = 'sine', vol = 0.15) {
    const ctx = this._ensure();
    if (!ctx || !this.enabled) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(this._masterGain || ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  _chhayHit(kind = 'low', vol = 0.55) {
    if (this._buffers[kind === 'high' ? 'chhayHigh' : 'chhayLow']) {
      this._playSample(kind === 'high' ? 'chhayHigh' : 'chhayLow', vol, kind === 'high' ? 1.05 : 1);
    } else {
      this._beep(kind === 'high' ? 320 : 92, kind === 'high' ? 0.12 : 0.22, 'sine', vol * 0.25);
    }
  }

  playPerfect() {
    this._chhayHit('high', 0.45);
    setTimeout(() => this._chhayHit('low', 0.35), 70);
  }

  playGood() {
    this._chhayHit('low', 0.35);
  }

  playMiss() {
    this._beep(180, 0.15, 'sawtooth', 0.06);
  }

  playCombo() {
    this._chhayHit('high', 0.5);
    setTimeout(() => this._chhayHit('high', 0.45), 80);
    setTimeout(() => this._chhayHit('low', 0.55), 160);
  }

  playWin() {
    [0, 140, 280, 420].forEach((delay, i) => {
      setTimeout(() => this._chhayHit(i % 2 ? 'high' : 'low', 0.5 - i * 0.05), delay);
    });
  }

  playLose() {
    this._beep(220, 0.2, 'sawtooth', 0.1);
    setTimeout(() => this._beep(165, 0.3, 'sawtooth', 0.08), 150);
  }

  playStomp() {
    this._chhayHit('low', 0.75);
    setTimeout(() => this._chhayHit('high', 0.55), 60);
    setTimeout(() => this._chhayHit('low', 0.65), 130);
  }

  _stopCrowdLoop() {
    if (this._crowdTimer) {
      clearTimeout(this._crowdTimer);
      this._crowdTimer = null;
    }
  }

  _scheduleCrowdBeat() {
    if (!this.enabled || this._crowdIntensity < 0.08) {
      this._crowdTimer = null;
      return;
    }
    const intervalMs = Math.max(120, 520 - this._crowdIntensity * 400);
    this._crowdTimer = setTimeout(() => {
      const hit = this._crowdBeat % 2 === 0 ? 'low' : 'high';
      this._crowdBeat += 1;
      this._chhayHit(hit, 0.12 + this._crowdIntensity * 0.35);
      this._scheduleCrowdBeat();
    }, intervalMs);
  }

  /** Trống Chhay-dăm — nhịp dồn dập theo sát máy */
  setCrowdIntensity(intensity) {
    this._crowdIntensity = intensity;
    if (!this.enabled || intensity < 0.08) {
      this._stopCrowdLoop();
      return;
    }
    if (!this._crowdTimer) {
      this._crowdBeat = 0;
      this._scheduleCrowdBeat();
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) this.setCrowdIntensity(0);
    return this.enabled;
  }
}
