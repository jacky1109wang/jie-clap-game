/**
 * 游戏音效导演。
 *
 * 设计原则：
 * - 不播放背景音乐，只播放与操作、招式、结算对应的短音效。
 * - 绝大多数音效由 Web Audio 即时合成，避免额外授权与网络依赖。
 * - 青龙波 / 金龙波使用 CC0 的真实龙吼素材（见 audio/LICENSE.md），
 *   金龙版本做了降调、叠层、加长与压缩处理，听感明显更重。
 * - 所有播放都经过压缩器与总音量，避免多段攻击叠加时爆音。
 */

const SFX_STORAGE_KEY = "jie_sfx_enabled_v1";
const ROAR_FILES = {
  cyan: "dragon-cyan.wav",
  gold: "dragon-gold.wav",
};

function readSfxPreference() {
  try {
    return localStorage.getItem(SFX_STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

function saveSfxPreference(enabled) {
  try {
    localStorage.setItem(SFX_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // 当前页面仍然生效。
  }
}

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.enabled = readSfxPreference();
    this.volume = 0.72;
    this.roars = {};
    this.roarPromise = null;
  }

  get supported() {
    return Boolean(window.AudioContext || window.webkitAudioContext);
  }

  setEnabled(enabled) {
    if (this.enabled === enabled) return;
    if (enabled) {
      this.enabled = true;
      saveSfxPreference(true);
      this.unlock();
      this._setMasterVolume(this.volume);
      this.ui("toggle");
    } else {
      this.ui("toggle");
      this.enabled = false;
      saveSfxPreference(false);
      this._setMasterVolume(0);
    }
  }

  async unlock() {
    if (!this.enabled || !this.supported) return;
    if (!this.ctx) this._create();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // 浏览器拒绝时保持静音；下一次用户操作会继续尝试。
      }
    }
    this._loadRoars();
  }

  _create() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    try {
      this.ctx = new Ctx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.24;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? this.volume : 0;
      this.master.connect(this.compressor).connect(this.ctx.destination);

      const length = Math.floor(this.ctx.sampleRate * 2);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  _setMasterVolume(value) {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.025);
  }

  _loadRoars() {
    if (this.roarPromise || !this.ctx) return;
    this.roarPromise = Promise.all(Object.entries(ROAR_FILES).map(async ([name, file]) => {
      try {
        const embedded = window.__JIE_ROARS__?.[name];
        const url = embedded
          ? `data:audio/wav;base64,${embedded}`
          : new URL(`audio/${file}`, document.baseURI).href;
        const response = await fetch(url, { cache: "force-cache" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const bytes = await response.arrayBuffer();
        const decoded = await this.ctx.decodeAudioData(bytes);
        this.roars[name] = decoded;
      } catch {
        // 素材读取失败时使用实时合成的龙吼兜底。
      }
    }));
  }

  _canPlay() {
    if (!this.enabled) return false;
    if (!this.ctx) {
      void this.unlock();
      return false;
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  _tick() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  _out(pan = 0) {
    if (!pan || typeof this.ctx.createStereoPanner !== "function") return this.master;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.master);
    return panner;
  }

  _tone({
    type = "sine",
    freq = 220,
    endFreq = null,
    duration = 0.2,
    gain = 0.08,
    attack = 0.004,
    pan = 0,
    delay = 0,
    filterType = null,
    filterFreq = null,
    filterQ = 0.7,
  } = {}) {
    if (!this._canPlay()) return;
    const ctx = this.ctx;
    const start = this._tick() + Math.max(0, delay);
    const stop = start + Math.max(0.02, duration);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), stop);
    }

    let node = osc;
    if (filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = filterType || "lowpass";
      filter.frequency.value = filterFreq;
      filter.Q.value = filterQ;
      node.connect(filter);
      node = filter;
    }

    const amp = ctx.createGain();
    const attackTime = Math.min(attack, Math.max(0.005, duration * 0.35));
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(gain, start + attackTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, stop);
    node.connect(amp).connect(this._out(pan));
    osc.start(start);
    osc.stop(stop + 0.03);
  }

  _noise({
    duration = 0.2,
    gain = 0.08,
    type = "bandpass",
    freq = 1200,
    endFreq = null,
    q = 1,
    pan = 0,
    delay = 0,
    attack = 0.003,
  } = {}) {
    if (!this._canPlay() || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const start = this._tick() + Math.max(0, delay);
    const stop = start + Math.max(0.02, duration);
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(Math.max(30, freq), start);
    if (endFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), stop);
    }
    filter.Q.value = q;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.linearRampToValueAtTime(gain, start + Math.min(attack, duration * 0.4));
    amp.gain.exponentialRampToValueAtTime(0.0001, stop);
    source.connect(filter).connect(amp).connect(this._out(pan));
    source.start(start, Math.random() * 0.6);
    source.stop(stop + 0.03);
  }

  _playBuffer(name, { delay = 0, gain = 0.5, pan = 0, rate = 1 } = {}) {
    if (!this._canPlay()) return false;
    const buffer = this.roars[name];
    if (!buffer) return false;
    const ctx = this.ctx;
    const start = this._tick() + Math.max(0, delay);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    source.connect(amp).connect(this._out(pan));
    source.start(start);
    return true;
  }

  _synthRoar(name, { delay = 0, pan = 0 } = {}) {
    const gold = name === "gold";
    const base = gold ? 52 : 78;
    const duration = gold ? 2.15 : 1.45;
    const gain = gold ? 0.26 : 0.17;
    this._tone({
      type: "sawtooth",
      freq: base,
      endFreq: base * 0.58,
      duration,
      gain,
      attack: 0.12,
      pan,
      delay,
      filterType: "lowpass",
      filterFreq: gold ? 720 : 1050,
      filterQ: 1.2,
    });
    this._tone({
      type: "square",
      freq: base * 1.5,
      endFreq: base * 0.7,
      duration: duration * 0.8,
      gain: gain * 0.42,
      attack: 0.1,
      pan,
      delay: delay + 0.05,
      filterType: "lowpass",
      filterFreq: gold ? 600 : 900,
    });
    this._noise({
      duration: duration * 0.9,
      gain: gold ? 0.11 : 0.075,
      type: "bandpass",
      freq: gold ? 260 : 420,
      endFreq: gold ? 120 : 230,
      q: 0.8,
      pan,
      delay: delay + 0.06,
    });
  }

  _roar(name, { delay = 0, pan = 0 } = {}) {
    if (!this._canPlay()) return;
    const played = this._playBuffer(name, {
      delay,
      gain: name === "gold" ? 0.66 : 0.46,
      pan,
    });
    if (!played) this._synthRoar(name, { delay, pan });
  }

  ui(kind = "tap") {
    if (!this._canPlay()) return;
    switch (kind) {
      case "back":
        this._tone({ freq: 420, endFreq: 270, duration: 0.1, gain: 0.035, type: "triangle" });
        this._noise({ duration: 0.06, gain: 0.018, type: "highpass", freq: 1200 });
        break;
      case "toggle":
        this._tone({ freq: 520, duration: 0.055, gain: 0.03, type: "triangle" });
        this._tone({ freq: 780, duration: 0.06, gain: 0.027, type: "triangle", delay: 0.045 });
        break;
      case "select":
        this._tone({ freq: 660, endFreq: 940, duration: 0.075, gain: 0.035, type: "triangle" });
        break;
      case "confirm":
        this._tone({ freq: 520, endFreq: 780, duration: 0.12, gain: 0.05, type: "triangle" });
        this._tone({ freq: 1040, duration: 0.16, gain: 0.035, type: "sine", delay: 0.07 });
        break;
      case "locked":
        this._tone({ freq: 150, endFreq: 95, duration: 0.14, gain: 0.045, type: "sawtooth", filterType: "lowpass", filterFreq: 500 });
        this._noise({ duration: 0.1, gain: 0.025, type: "lowpass", freq: 350 });
        break;
      case "error":
        this._tone({ freq: 220, endFreq: 120, duration: 0.25, gain: 0.055, type: "sawtooth", filterType: "lowpass", filterFreq: 600 });
        break;
      case "tick":
        this._tone({ freq: 1030, duration: 0.032, gain: 0.022, type: "triangle" });
        break;
      case "page":
        this._noise({ duration: 0.2, gain: 0.03, type: "bandpass", freq: 420, endFreq: 1100, q: 0.6 });
        break;
      default:
        this._tone({ freq: 740, endFreq: 620, duration: 0.05, gain: 0.03, type: "triangle" });
        this._noise({ duration: 0.035, gain: 0.018, type: "highpass", freq: 1500 });
    }
  }

  clap() {
    if (!this._canPlay()) return;
    this._noise({ duration: 0.075, gain: 0.16, type: "bandpass", freq: 1450, q: 0.8 });
    this._noise({ duration: 0.08, gain: 0.14, type: "bandpass", freq: 1150, q: 0.9, delay: 0.105 });
    this._tone({ freq: 155, endFreq: 95, duration: 0.09, gain: 0.09, type: "triangle" });
  }

  storyStart() {
    if (!this._canPlay()) return;
    this.clap();
    this._tone({ freq: 46, endFreq: 28, duration: 0.7, gain: 0.2, type: "sine" });
    this._noise({ duration: 0.5, gain: 0.09, type: "lowpass", freq: 220, endFreq: 90, q: 0.6, delay: 0.02 });
    this._tone({ freq: 660, endFreq: 990, duration: 0.4, gain: 0.035, type: "sine", delay: 0.12 });
  }

  battleStart() {
    if (!this._canPlay()) return;
    this._tone({ freq: 150, endFreq: 62, duration: 0.3, gain: 0.2, type: "triangle" });
    this._noise({ duration: 0.28, gain: 0.12, type: "bandpass", freq: 520, endFreq: 1300, q: 0.6 });
    this._tone({ freq: 440, endFreq: 660, duration: 0.35, gain: 0.045, type: "sine", delay: 0.16 });
  }

  bossStart() {
    if (!this._canPlay()) return;
    this.clap();
    this._tone({ freq: 42, endFreq: 24, duration: 1.8, gain: 0.22, type: "sine" });
    this._noise({ duration: 1.4, gain: 0.16, type: "lowpass", freq: 180, endFreq: 60, q: 0.6 });
    this._tone({ freq: 55, endFreq: 38, duration: 1.5, gain: 0.14, type: "triangle", delay: 0.2 });
    [220, 277, 330].forEach((freq, index) => {
      this._tone({ freq, duration: 0.8, gain: 0.035, type: "sine", delay: 0.55 + index * 0.12 });
    });
    this._noise({ duration: 0.6, gain: 0.1, type: "highpass", freq: 1500, endFreq: 400, q: 0.6, delay: 1.1 });
  }

  playRound({ playerAction, aiAction, result } = {}) {
    if (!this._canPlay() || !playerAction || !aiAction || !result) return;
    const actions = [playerAction, aiAction];
    const nukeSide = actions.findIndex((action) => action.sid === 24);
    const blockedSides = new Set(
      (result.events || [])
        .filter((event) => event.type === "blocked")
        .map((event) => event.defender),
    );
    const nukeBlocked = nukeSide >= 0 && blockedSides.has(1 - nukeSide);

    this._skill(playerAction.sid, 0, playerAction.n || 1, {
      delay: 0.01,
      nukeBlocked: nukeSide === 0 && nukeBlocked,
    });
    this._skill(aiAction.sid, 1, aiAction.n || 1, {
      delay: 0.09,
      nukeBlocked: nukeSide === 1 && nukeBlocked,
    });

    for (const defender of blockedSides) {
      this._block(defender, { delay: 0.95 });
    }
  }

  _skill(sid, side, n = 1, { delay = 0, nukeBlocked = false } = {}) {
    if (!this._canPlay()) return;
    const pan = side === 0 ? -0.3 : 0.3;
    const count = Math.max(1, Math.min(10, Number(n) || 1));
    switch (sid) {
      case 1:
        this._noise({ duration: 0.24, gain: 0.34, type: "highpass", freq: 620, endFreq: 3200, q: 0.8, pan, delay });
        this._tone({ freq: 112, endFreq: 45, duration: 0.26, gain: 0.24, type: "triangle", pan, delay });
        this._tone({ freq: 1750, endFreq: 820, duration: 0.09, gain: 0.085, type: "square", pan, delay: delay + 0.012 });
        this._tone({ freq: 72, endFreq: 34, duration: 0.3, gain: 0.13, type: "sine", pan, delay: delay + 0.01 });
        if (count > 3) {
          this._noise({ duration: 0.16, gain: 0.2, type: "highpass", freq: 1000, endFreq: 2800, pan, delay: delay + 0.075 });
        }
        break;
      case 2:
        for (let i = 0; i < Math.min(3, Math.ceil(count / 3)); i += 1) {
          this._noise({ duration: 0.24, gain: 0.18, type: "bandpass", freq: 2400, endFreq: 900, q: 0.7, pan, delay: delay + i * 0.065 });
          this._tone({ type: "sawtooth", freq: 360, endFreq: 70, duration: 0.25, gain: 0.1, filterType: "lowpass", filterFreq: 1800, pan, delay: delay + i * 0.065 });
        }
        break;
      case 3:
        this._noise({ duration: 0.34, gain: 0.22, type: "highpass", freq: 2900, endFreq: 520, q: 0.7, pan, delay });
        this._tone({ type: "sawtooth", freq: 190, endFreq: 62, duration: 0.32, gain: 0.11, filterType: "lowpass", filterFreq: 900, pan, delay });
        this._tone({ freq: 92, endFreq: 42, duration: 0.3, gain: 0.12, type: "triangle", pan, delay: delay + 0.02 });
        break;
      case 4:
        // 地波：低频为主，但必须补一层中频“地鸣”，否则笔记本喇叭听不见。
        this._tone({ type: "sine", freq: 72, endFreq: 34, duration: 0.95, gain: 0.34, pan, delay });
        this._tone({ type: "triangle", freq: 165, endFreq: 68, duration: 0.55, gain: 0.16, pan, delay: delay + 0.02 });
        this._noise({ duration: 0.8, gain: 0.2, type: "lowpass", freq: 300, endFreq: 80, q: 0.5, pan, delay });
        this._noise({ duration: 0.32, gain: 0.09, type: "bandpass", freq: 760, endFreq: 190, q: 0.8, pan, delay: delay + 0.03 });
        break;
      case 5:
        for (let i = 0; i < Math.min(8, 4 + count); i += 1) {
          this._tone({ freq: 1700 + Math.random() * 1400, endFreq: 1200, duration: 0.07 + Math.random() * 0.06, gain: 0.042, type: "triangle", pan, delay: delay + i * 0.035 });
        }
        this._noise({ duration: 0.42, gain: 0.1, type: "highpass", freq: 1500, q: 0.6, pan, delay });
        this._tone({ freq: 145, endFreq: 60, duration: 0.32, gain: 0.09, type: "triangle", pan, delay });
        break;
      case 6:
        this._noise({ duration: 0.7, gain: 0.19, type: "bandpass", freq: 380, endFreq: 1200, q: 0.55, pan, delay });
        this._tone({ freq: 120, endFreq: 210, duration: 0.55, gain: 0.05, type: "sine", pan, delay });
        this._tone({ freq: 210, endFreq: 80, duration: 0.3, gain: 0.1, type: "triangle", pan, delay: delay + 0.1 });
        break;
      case 7:
        this._noise({ duration: 0.95, gain: 0.26, type: "bandpass", freq: 300, endFreq: 1700, q: 0.45, pan, delay });
        this._tone({ freq: 90, endFreq: 180, duration: 0.8, gain: 0.07, type: "sine", pan, delay });
        this._tone({ freq: 150, endFreq: 55, duration: 0.42, gain: 0.11, type: "triangle", pan, delay: delay + 0.15 });
        break;
      case 8:
        this._roar("cyan", { delay, pan });
        break;
      case 12:
        this._roar("gold", { delay, pan });
        break;
      case 9:
        this._tone({ freq: 660, duration: 0.52, gain: 0.055, type: "sine", pan, delay });
        this._tone({ freq: 990, duration: 0.44, gain: 0.045, type: "sine", pan, delay: delay + 0.055 });
        this._tone({ freq: 1320, duration: 0.28, gain: 0.02, type: "sine", pan, delay: delay + 0.12 });
        break;
      case 10:
        this._tone({ freq: 1850, endFreq: 2450, duration: 0.16, gain: 0.04, type: "sine", pan, delay });
        this._noise({ duration: 0.2, gain: 0.045, type: "bandpass", freq: 2800, endFreq: 1300, q: 2, pan, delay });
        break;
      case 11:
      case 13:
        this._tone({ freq: sid === 13 ? 175 : 245, endFreq: sid === 13 ? 120 : 190, duration: sid === 13 ? 0.28 : 0.16, gain: sid === 13 ? 0.075 : 0.055, type: "square", filterType: "lowpass", filterFreq: 900, pan, delay });
        this._noise({ duration: 0.1, gain: 0.035, type: "bandpass", freq: 1700, q: 1.5, pan, delay });
        break;
      case 14:
        for (let i = 0; i < Math.min(8, 3 + count); i += 1) {
          this._tone({ freq: 2300 + Math.random() * 900, duration: 0.05, gain: 0.04, type: "square", pan, delay: delay + i * 0.045 });
          this._noise({ duration: 0.045, gain: 0.04, type: "highpass", freq: 2800, pan, delay: delay + i * 0.045 });
        }
        this._tone({ freq: 180, endFreq: 90, duration: 0.18, gain: 0.08, type: "triangle", pan, delay });
        break;
      case 15:
      case 16:
        this._noise({ duration: sid === 16 ? 0.42 : 0.55, gain: sid === 16 ? 0.14 : 0.1, type: "bandpass", freq: 260, endFreq: 1250, q: 0.8, pan, delay });
        this._tone({ freq: 75, endFreq: 190, duration: 0.48, gain: sid === 16 ? 0.06 : 0.04, type: "sine", pan, delay });
        break;
      case 17:
      case 18:
        for (let i = 0; i < 4; i += 1) {
          this._tone({ freq: 1100 + i * 90, endFreq: 760, duration: 0.06, gain: 0.03, type: "square", pan, delay: delay + i * 0.075 });
          this._noise({ duration: 0.08, gain: 0.035, type: "bandpass", freq: 2200, q: 2, pan, delay: delay + i * 0.075 });
        }
        if (sid === 18) {
          this._tone({ freq: 95, endFreq: 60, duration: 0.35, gain: 0.08, type: "triangle", pan, delay: delay + 0.25 });
        }
        break;
      case 19:
      case 20: {
        const big = sid === 20;
        this._noise({ duration: big ? 0.1 : 0.07, gain: big ? 0.2 : 0.14, type: "bandpass", freq: big ? 900 : 1300, q: 0.9, pan, delay });
        this._noise({ duration: big ? 0.11 : 0.08, gain: big ? 0.18 : 0.12, type: "bandpass", freq: 760, q: 0.9, pan, delay: delay + 0.11 });
        this._tone({ freq: big ? 118 : 155, endFreq: 70, duration: big ? 0.18 : 0.1, gain: big ? 0.11 : 0.07, type: "triangle", pan, delay });
        break;
      }
      case 21:
      case 22:
      case 23:
        this._noise({ duration: 0.42, gain: 0.075, type: "bandpass", freq: 1600, endFreq: 420, q: 1.2, pan, delay });
        this._tone({ freq: 880, endFreq: 540, duration: 0.36, gain: 0.025, type: "sine", pan, delay });
        break;
      case 24:
        this._nuke(side, { delay, blocked: nukeBlocked, pan });
        break;
      default:
        this._tone({ freq: 300, endFreq: 200, duration: 0.12, gain: 0.04, type: "triangle", pan, delay });
    }
  }

  _nuke(side, { delay = 0, blocked = false, pan = 0 } = {}) {
    if (blocked) {
      this._noise({ duration: 0.32, gain: 0.1, type: "highpass", freq: 2200, endFreq: 800, q: 0.7, pan, delay });
      this._tone({ freq: 210, endFreq: 70, duration: 0.42, gain: 0.07, type: "sawtooth", filterType: "lowpass", filterFreq: 700, pan, delay });
      return;
    }
    this._tone({ type: "sawtooth", freq: 38, endFreq: 92, duration: 1.15, gain: 0.12, filterType: "lowpass", filterFreq: 260, pan, delay });
    this._noise({ duration: 1.0, gain: 0.13, type: "bandpass", freq: 80, endFreq: 240, q: 0.7, pan, delay });
    this._tone({ type: "sine", freq: 44, endFreq: 30, duration: 1.25, gain: 0.32, pan, delay: delay + 1.15 });
    this._noise({ duration: 1.15, gain: 0.38, type: "lowpass", freq: 150, endFreq: 60, q: 0.5, pan, delay: delay + 1.15 });
    this._noise({ duration: 0.55, gain: 0.12, type: "highpass", freq: 1200, endFreq: 300, q: 0.7, pan, delay: delay + 1.2 });
    this._noise({ duration: 0.6, gain: 0.08, type: "highpass", freq: 3000, endFreq: 600, q: 0.8, pan, delay: delay + 2.0 });
  }

  playHurt(side, damage = 0) {
    if (!this._canPlay() || !(damage > 0)) return;
    this._hit(side, damage, { delay: 0 });
  }

  guardBreak(side = 1) {
    if (!this._canPlay()) return;
    const pan = side === 0 ? -0.3 : 0.3;
    this._noise({ duration: 0.16, gain: 0.26, type: "highpass", freq: 2400, endFreq: 420, q: 0.7, pan });
    this._tone({ freq: 680, endFreq: 130, duration: 0.28, gain: 0.13, type: "sawtooth", filterType: "lowpass", filterFreq: 1200, pan });
    this._tone({ freq: 92, endFreq: 42, duration: 0.24, gain: 0.15, type: "triangle", pan, delay: 0.02 });
  }

  guardSuccess(side = 0) {
    if (!this._canPlay()) return;
    const pan = side === 0 ? -0.3 : 0.3;
    this._tone({ freq: 1180, endFreq: 1480, duration: 0.12, gain: 0.08, type: "sine", pan });
    this._tone({ freq: 1760, endFreq: 1320, duration: 0.2, gain: 0.055, type: "sine", pan, delay: 0.035 });
    this._noise({ duration: 0.08, gain: 0.055, type: "highpass", freq: 2600, pan, delay: 0.01 });
  }

  _hit(side, damage, { delay = 0 } = {}) {
    const pan = side === 0 ? -0.32 : 0.32;
    const strength = Math.min(1, 0.72 + Number(damage || 0) * 0.12);
    // 受击反馈：高频破裂 + 低频闷响 + 中频身体感，确保明显长于施放音。
    this._noise({ duration: 0.16, gain: 0.3 * strength, type: "bandpass", freq: 1180, endFreq: 360, q: 1, pan, delay });
    this._tone({ freq: 92, endFreq: 38, duration: 0.34, gain: 0.24 * strength, type: "triangle", pan, delay });
    this._noise({ duration: 0.34, gain: 0.2 * strength, type: "lowpass", freq: 480, endFreq: 120, q: 0.7, pan, delay: delay + 0.02 });
    this._tone({ freq: 250, endFreq: 120, duration: 0.16, gain: 0.08 * strength, type: "square", filterType: "lowpass", filterFreq: 760, pan, delay: delay + 0.02 });
    this._noise({ duration: 0.08, gain: 0.1 * strength, type: "highpass", freq: 2000, pan, delay: delay + 0.005 });
  }

  _block(side, { delay = 0 } = {}) {
    const pan = side === 0 ? -0.28 : 0.28;
    this._tone({ freq: 640, endFreq: 520, duration: 0.14, gain: 0.045, type: "square", filterType: "lowpass", filterFreq: 1800, pan, delay });
    this._noise({ duration: 0.12, gain: 0.05, type: "bandpass", freq: 2000, endFreq: 1100, q: 1.5, pan, delay });
  }

  result(winner) {
    if (!this._canPlay()) return;
    const draw = winner === "draw";
    if (draw) {
      this._tone({ freq: 330, duration: 0.55, gain: 0.06, type: "sine" });
      this._tone({ freq: 346, duration: 0.55, gain: 0.05, type: "sine", delay: 0.03 });
      this._tone({ freq: 220, duration: 0.7, gain: 0.035, type: "triangle", delay: 0.1 });
      return;
    }
    if (winner === 0) {
      [440, 554, 659].forEach((freq, index) => {
        this._tone({ freq, duration: 0.45, gain: 0.055, type: "sine", delay: index * 0.1 });
      });
      this._tone({ freq: 880, duration: 0.7, gain: 0.04, type: "sine", delay: 0.2 });
      this._noise({ duration: 0.25, gain: 0.03, type: "highpass", freq: 2200, delay: 0.18 });
      return;
    }
    this._tone({ freq: 392, endFreq: 196, duration: 0.65, gain: 0.06, type: "triangle" });
    this._tone({ freq: 294, endFreq: 147, duration: 0.8, gain: 0.045, type: "sine", delay: 0.12 });
    this._tone({ freq: 98, duration: 0.9, gain: 0.05, type: "sine", delay: 0.08 });
  }

  loadingStart() {
    if (!this._canPlay()) return;
    this._tone({ freq: 180, endFreq: 260, duration: 0.35, gain: 0.025, type: "sine" });
    this._noise({ duration: 0.4, gain: 0.018, type: "bandpass", freq: 600, endFreq: 1200, q: 1.2 });
  }

  loadingReady() {
    if (!this._canPlay()) return;
    [523, 659, 784].forEach((freq, index) => {
      this._tone({ freq, duration: 0.3, gain: 0.035, type: "sine", delay: index * 0.07 });
    });
  }

  replayStep() {
    this.ui("tick");
  }

  debugTick() {
    this.ui("tick");
  }
}
