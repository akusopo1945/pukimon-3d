type ThemeName = 'title' | 'palmwind' | 'mosswood' | 'ember' | 'tidal' | 'frostpeak' | 'center' | 'battle';

interface ThemeDef {
  stepMs: number;
  melody: number[];
  bass: number[];
}

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

const THEMES: Record<ThemeName, ThemeDef> = {
  title: { stepMs: 220, melody: [60, 64, 67, 72, 67, 64, 62, 64, 65, 69, 72, 77, 72, 69, 67, 64], bass: [48, 0, 43, 0, 45, 0, 41, 0, 48, 0, 43, 0, 45, 0, 40, 0] },
  palmwind: { stepMs: 190, melody: [60, 64, 67, 72, 67, 64, 62, 67, 65, 69, 72, 76, 72, 69, 67, 64], bass: [48, 0, 45, 0, 41, 0, 43, 0, 48, 0, 45, 0, 41, 0, 43, 0] },
  mosswood: { stepMs: 240, melody: [57, 60, 64, 67, 64, 60, 62, 64, 55, 59, 62, 67, 62, 59, 57, 60], bass: [45, 0, 0, 41, 0, 0, 43, 0, 45, 0, 0, 40, 0, 0, 43, 0] },
  ember: { stepMs: 170, melody: [50, 53, 57, 62, 57, 53, 55, 57, 48, 52, 55, 60, 55, 52, 50, 53], bass: [38, 38, 0, 45, 0, 38, 0, 43, 38, 38, 0, 45, 0, 36, 0, 43] },
  tidal: { stepMs: 205, melody: [65, 69, 72, 77, 72, 69, 67, 72, 65, 69, 72, 76, 72, 69, 67, 65], bass: [41, 0, 48, 0, 45, 0, 43, 0, 41, 0, 48, 0, 45, 0, 40, 0] },
  frostpeak: { stepMs: 225, melody: [67, 71, 74, 79, 74, 71, 69, 74, 66, 69, 74, 78, 74, 69, 67, 66], bass: [43, 0, 50, 0, 47, 0, 45, 0, 43, 0, 50, 0, 47, 0, 42, 0] },
  center: { stepMs: 260, melody: [60, 64, 67, 64, 60, 64, 67, 64, 62, 65, 69, 65, 62, 65, 69, 65], bass: [48, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0, 41, 0, 0, 0] },
  battle: { stepMs: 150, melody: [57, 60, 64, 69, 64, 60, 59, 60, 57, 60, 64, 69, 71, 69, 67, 64], bass: [45, 45, 0, 45, 40, 0, 43, 0, 45, 45, 0, 45, 41, 0, 43, 0] },
};

/** Real BGM tracks shipped in public/bgm; themes without a file use the procedural themes above. */
const BGM_FILES: Partial<Record<ThemeName, string>> = {
  title: './bgm/beyond-the-final-gate.mp3',
  palmwind: './bgm/nature-song.mp3',
  mosswood: './bgm/nature-song.mp3',
  tidal: './bgm/nature-song.mp3',
  ember: './bgm/legend-of-rock.mp3',
  battle: './bgm/battle-bgm.mp3',
  frostpeak: './bgm/beyond-the-final-gate.mp3',
};

/** Real SFX clips; procedural tone fallback is used if a file fails to load. */
const SFX_FILES = {
  catchOk: './bgm/caught-a-pukimon.mp3',
  itemFound: './bgm/yellow-item-found.mp3',
  dialogue: './bgm/dialogue-sfx.mp3',
};

const BGM_BASE_VOL = 0.55;
const BGM_FADE_MS = 800;

export interface AudioSettings {
  musicOn: boolean;
  sfxOn: boolean;
  musicVol: number;
  sfxVol: number;
}

interface SfxHandle {
  stop: () => void;
}

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicOn: boolean;
  private sfxOn: boolean;
  private musicVol: number;
  private sfxVol: number;
  private currentTheme: ThemeName = 'title';
  private timer: number | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private bgmPlayers = new Map<string, HTMLAudioElement>();
  private bgmCurrent: string | null = null;
  private bgmTargets = new Map<string, number>();
  private bgmFadeTimer: number | null = null;
  private bgmFailed = new Set<string>();
  private sfxTracks = new Map<string, HTMLAudioElement>();
  private sfxFailed = new Set<string>();
  private sfxRaw = new Map<string, ArrayBuffer>();
  private sfxBuffers = new Map<string, { buffer: AudioBuffer; offset: number }>();
  private dialogueHandle: SfxHandle | null = null;

  constructor() {
    const num = (key: string, def: number, min: number, max: number) => {
      try {
        const v = Number(localStorage.getItem(key));
        return Number.isFinite(v) && localStorage.getItem(key) !== null ? Math.min(max, Math.max(min, v)) : def;
      } catch { return def; }
    };
    const bool = (key: string, def: boolean) => {
      try { const v = localStorage.getItem(key); return v === null ? def : v === '1'; } catch { return def; }
    };
    const legacy = bool('pukimon3d_sound', true);
    this.musicOn = bool('pukimon3d_music_on', legacy);
    this.sfxOn = bool('pukimon3d_sfx_on', legacy);
    this.musicVol = num('pukimon3d_music_vol', 0.55, 0, 1);
    this.sfxVol = num('pukimon3d_sfx_vol', 0.8, 0, 1);
    this.preloadSfx();
  }

  /** Fetch & decode SFX clips up front so the first trigger has no network/decode delay. */
  private preloadSfx(): void {
    for (const url of Object.values(SFX_FILES)) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('sfx fetch failed'))))
        .then((raw) => {
          this.sfxRaw.set(url, raw);
          if (this.ctx) void this.decodeSfx(url, raw);
        })
        .catch(() => { /* procedural fallback stays available */ });
    }
  }

  private async decodeSfx(url: string, raw: ArrayBuffer): Promise<void> {
    if (!this.ctx || this.sfxBuffers.has(url)) return;
    try {
      const buffer = await this.ctx.decodeAudioData(raw.slice(0));
      // Skip leading silence so the audible effect starts immediately on trigger.
      const ch = buffer.getChannelData(0);
      let offset = 0;
      const scan = Math.min(ch.length, Math.floor(buffer.sampleRate * 0.5));
      for (let i = 0; i < scan; i++) {
        if (Math.abs(ch[i]) > 0.015) { offset = Math.max(0, i / buffer.sampleRate - 0.005); break; }
      }
      this.sfxBuffers.set(url, { buffer, offset });
    } catch { /* HTMLAudioElement / procedural fallback */ }
  }

  get isEnabled(): boolean {
    return this.musicOn || this.sfxOn;
  }

  getSettings(): AudioSettings {
    return { musicOn: this.musicOn, sfxOn: this.sfxOn, musicVol: this.musicVol, sfxVol: this.sfxVol };
  }

  applySettings(next: Partial<AudioSettings>): AudioSettings {
    if (typeof next.musicOn === 'boolean') this.musicOn = next.musicOn;
    if (typeof next.sfxOn === 'boolean') this.sfxOn = next.sfxOn;
    if (typeof next.musicVol === 'number') this.musicVol = Math.min(1, Math.max(0, next.musicVol));
    if (typeof next.sfxVol === 'number') this.sfxVol = Math.min(1, Math.max(0, next.sfxVol));
    try {
      localStorage.setItem('pukimon3d_music_on', this.musicOn ? '1' : '0');
      localStorage.setItem('pukimon3d_sfx_on', this.sfxOn ? '1' : '0');
      localStorage.setItem('pukimon3d_music_vol', String(this.musicVol));
      localStorage.setItem('pukimon3d_sfx_vol', String(this.sfxVol));
    } catch { /* ignore */ }
    this.syncGains();
    return this.getSettings();
  }

  private syncGains(): void {
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (this.musicGain) this.musicGain.gain.setTargetAtTime(this.musicOn ? this.musicVol : 0, t, 0.02);
      if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.sfxOn ? this.sfxVol : 0, t, 0.02);
    }
    this.updateBgmTargets();
  }

  unlock(): void {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 1;
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.connect(this.master);
        this.sfxGain.connect(this.master);
        this.master.connect(this.ctx.destination);
        this.syncGains();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    for (const [url, raw] of this.sfxRaw) void this.decodeSfx(url, raw);
    if (this.bgmCurrent) {
      this.playBgm(this.bgmCurrent);
    } else if (!this.timer) {
      this.startScheduler();
    }
  }

  toggleMute(): boolean {
    const next = !(this.musicOn || this.sfxOn);
    this.applySettings({ musicOn: next, sfxOn: next });
    try { localStorage.setItem('pukimon3d_sound', next ? '1' : '0'); } catch { /* ignore */ }
    return next;
  }

  private bus(channel: 'music' | 'sfx'): GainNode | null {
    if (!this.ctx) return null;
    if (channel === 'music') return this.musicOn ? this.musicGain : null;
    return this.sfxOn ? this.sfxGain : null;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0, channel: 'music' | 'sfx' = 'sfx'): void {
    const ctx = this.ctx;
    const out = this.bus(channel);
    if (!ctx || !out) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number, delay = 0, channel: 'music' | 'sfx' = 'sfx'): void {
    const ctx = this.ctx;
    const out = this.bus(channel);
    if (!ctx || !out) return;
    if (!this.noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.5);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(out);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  startMusic(theme: ThemeName): void {
    if (this.currentTheme === theme && (this.timer || this.bgmCurrent)) return;
    this.currentTheme = theme;
    const file = BGM_FILES[theme] ?? null;
    const target = file && !this.bgmFailed.has(file) ? file : null;
    if (target) {
      this.stopScheduler();
      this.bgmCurrent = target;
      this.getBgmPlayer(target);
      this.updateBgmTargets();
      this.playBgm(target);
    } else {
      this.bgmCurrent = null;
      this.updateBgmTargets();
      this.startScheduler();
    }
  }

  stopMusic(): void {
    this.stopScheduler();
    this.bgmCurrent = null;
    this.updateBgmTargets();
  }

  private stopScheduler(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private getBgmPlayer(url: string): HTMLAudioElement {
    let el = this.bgmPlayers.get(url);
    if (!el) {
      el = new Audio(url);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.addEventListener('error', () => {
        this.bgmFailed.add(url);
        if (this.bgmCurrent === url) {
          this.bgmCurrent = null;
          this.bgmTargets.set(url, 0);
          this.startScheduler();
        }
      });
      this.bgmPlayers.set(url, el);
    }
    return el;
  }

  private playBgm(url: string): void {
    const el = this.getBgmPlayer(url);
    if (!this.musicOn) return;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Autoplay may be blocked until the first gesture; unlock() retries on pointer/key input.
      });
    }
  }

  private updateBgmTargets(): void {
    const peak = this.musicOn ? BGM_BASE_VOL * this.musicVol : 0;
    for (const url of this.bgmPlayers.keys()) {
      this.bgmTargets.set(url, url === this.bgmCurrent ? peak : 0);
    }
    if (this.bgmPlayers.size === 0) return;
    if (this.bgmFadeTimer !== null) return;
    const stepMs = 50;
    const step = (peak || 1) / (BGM_FADE_MS / stepMs);
    this.bgmFadeTimer = window.setInterval(() => {
      let active = false;
      for (const [url, el] of this.bgmPlayers) {
        const target = this.bgmTargets.get(url) ?? 0;
        const diff = target - el.volume;
        if (Math.abs(diff) <= step) {
          el.volume = target;
        } else {
          el.volume = Math.max(0, Math.min(1, el.volume + Math.sign(diff) * step));
          active = true;
        }
        if (el.volume <= 0.001 && target === 0 && !el.paused) el.pause();
      }
      if (!active && this.bgmFadeTimer !== null) {
        window.clearInterval(this.bgmFadeTimer);
        this.bgmFadeTimer = null;
      }
    }, stepMs);
  }

  private startScheduler(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const th = THEMES[this.currentTheme];
    if (!th) return;
    let step = 0;
    const tick = () => {
      if (!this.ctx || !this.musicOn) return;
      const m = th.melody[step % th.melody.length];
      if (m > 0) this.tone(midi(m), th.stepMs / 1000 * 0.85, 'square', 0.035, undefined, 0, 'music');
      const b = th.bass[step % th.bass.length];
      if (b > 0) this.tone(midi(b), th.stepMs / 1000 * 1.6, 'triangle', 0.07, undefined, 0, 'music');
      step += 1;
    };
    this.timer = window.setInterval(tick, th.stepMs);
    if (this.ctx && this.musicOn) tick();
  }

  private playSfxTrack(url: string, vol = 1, loop = false): SfxHandle | null {
    if (!this.sfxOn || this.sfxFailed.has(url)) return null;
    const decoded = this.sfxBuffers.get(url);
    if (decoded && this.ctx && this.sfxGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = decoded.buffer;
      src.loop = loop;
      const g = this.ctx.createGain();
      g.gain.value = Math.min(1, this.sfxVol * vol);
      src.connect(g).connect(this.sfxGain);
      src.start(0, decoded.offset);
      return { stop: () => { try { src.stop(); } catch { /* already stopped */ } src.disconnect(); g.disconnect(); } };
    }
    let el = this.sfxTracks.get(url);
    if (!el) {
      el = new Audio(url);
      el.preload = 'auto';
      el.addEventListener('error', () => this.sfxFailed.add(url));
      this.sfxTracks.set(url, el);
    }
    el.loop = loop;
    el.volume = Math.min(1, this.sfxVol * vol);
    if (!loop) el.currentTime = 0;
    const p = el.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
    return { stop: () => { el.pause(); if (!loop) el.currentTime = 0; } };
  }

  dialogueStart(): void {
    if (this.dialogueHandle) return;
    this.dialogueHandle = this.playSfxTrack(SFX_FILES.dialogue, 0.35, true);
  }

  dialogueStop(): void {
    this.dialogueHandle?.stop();
    this.dialogueHandle = null;
  }

  sfx = {
    click: () => this.tone(520, 0.06, 'square', 0.05),
    confirm: () => { this.tone(520, 0.07, 'square', 0.05); this.tone(780, 0.1, 'square', 0.05, undefined, 0.06); },
    error: () => this.tone(180, 0.14, 'sawtooth', 0.06, 120),
    hit: (eff: number) => {
      this.noise(0.12, 0.14, 1400);
      this.tone(eff > 1 ? 220 : 160, 0.12, 'square', 0.07, 90);
      if (eff > 1) this.tone(660, 0.12, 'square', 0.05, 330, 0.05);
    },
    orbThrow: () => { this.tone(300, 0.18, 'sine', 0.06, 720); },
    catchOk: () => {
      if (this.playSfxTrack(SFX_FILES.catchOk, 0.9)) return;
      this.tone(523, 0.1, 'square', 0.06); this.tone(659, 0.1, 'square', 0.06, undefined, 0.1); this.tone(784, 0.18, 'square', 0.07, undefined, 0.2);
    },
    itemFound: () => {
      if (this.playSfxTrack(SFX_FILES.itemFound, 0.9)) return;
      this.tone(700, 0.06, 'sine', 0.08, 1200);
      this.tone(880, 0.1, 'square', 0.06, undefined, 0.08);
    },
    catchFail: () => { this.tone(360, 0.12, 'square', 0.05, 240); this.noise(0.1, 0.08, 900); },
    heal: () => { this.tone(523, 0.12, 'sine', 0.06); this.tone(659, 0.12, 'sine', 0.06, undefined, 0.1); this.tone(784, 0.12, 'sine', 0.06, undefined, 0.2); this.tone(1046, 0.2, 'sine', 0.06, undefined, 0.3); },
    levelup: () => { this.tone(523, 0.09, 'square', 0.06); this.tone(659, 0.09, 'square', 0.06, undefined, 0.09); this.tone(784, 0.09, 'square', 0.06, undefined, 0.18); this.tone(1046, 0.22, 'square', 0.07, undefined, 0.27); },
    evolution: () => { for (let i = 0; i < 6; i++) this.tone(330 + i * 110, 0.14, 'triangle', 0.06, 660 + i * 110, i * 0.09); this.tone(1046, 0.35, 'square', 0.06, undefined, 0.6); },
    encounter: () => { this.tone(440, 0.1, 'square', 0.07, 220); this.tone(660, 0.1, 'square', 0.07, 330, 0.11); this.tone(880, 0.18, 'square', 0.07, 440, 0.22); },
    transition: () => { this.noise(0.5, 0.09, 600); this.tone(220, 0.5, 'sine', 0.05, 660); },
    buy: () => { this.tone(880, 0.06, 'square', 0.05); this.tone(1175, 0.1, 'square', 0.05, undefined, 0.06); },
    cast: () => { this.tone(240, 0.25, 'sine', 0.05, 520); this.noise(0.18, 0.05, 1800); },
    fishOk: () => { this.tone(660, 0.1, 'square', 0.06); this.tone(990, 0.18, 'square', 0.06, undefined, 0.1); },
    fishFail: () => { this.tone(300, 0.2, 'triangle', 0.05, 160); },
    boing: () => { this.tone(180, 0.22, 'sine', 0.07, 520); this.tone(520, 0.18, 'sine', 0.05, 240, 0.16); },
    bonk: () => { this.tone(140, 0.12, 'triangle', 0.09, 70); this.noise(0.08, 0.12, 700); },
    slideWhistle: () => { this.tone(900, 0.35, 'sine', 0.05, 260); },
    pop: () => { this.tone(700, 0.06, 'sine', 0.08, 1200); },
    giggle: () => { [0, 1, 2, 3].forEach((i) => this.tone(620 + (i % 2) * 140, 0.07, 'triangle', 0.05, 520 + (i % 2) * 140, i * 0.08)); },
    sadTrombone: () => { [0, 1, 2].forEach((i) => this.tone(330 - i * 45, 0.22, 'sawtooth', 0.06, 300 - i * 45, i * 0.2)); this.tone(180, 0.45, 'sawtooth', 0.07, 150, 0.62); },
    crit: () => {
      this.noise(0.08, 0.16, 2000);
      this.tone(880, 0.06, 'square', 0.08);
      this.tone(1320, 0.1, 'square', 0.06, undefined, 0.04);
      this.tone(1760, 0.14, 'square', 0.05, undefined, 0.08);
    },
    whoosh: () => { this.noise(0.15, 0.06, 1600); },
    rumble: (dur = 0.3) => { this.tone(60, dur, 'sine', 0.12); this.noise(dur * 0.6, 0.08, 200); },
    thunder: () => { this.noise(0.2, 0.14, 3000); this.tone(120, 0.15, 'sawtooth', 0.08); },
    slash: () => { this.noise(0.06, 0.1, 5000); this.tone(2000, 0.04, 'triangle', 0.04, 800); },
    splash: () => { this.noise(0.1, 0.05, 2400); this.tone(440, 0.08, 'sine', 0.04, 880); },
    drain: () => {
      this.tone(330, 0.12, 'sine', 0.06, 660);
      this.tone(440, 0.12, 'sine', 0.05, 880, 0.1);
      this.tone(550, 0.1, 'sine', 0.04, 1100, 0.2);
    },
    heartbeat: () => { this.tone(80, 0.08, 'sine', 0.1); this.tone(60, 0.12, 'sine', 0.08, undefined, 0.1); },
  };
}
