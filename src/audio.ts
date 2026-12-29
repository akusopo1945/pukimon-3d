type ThemeName = 'title' | 'palmwind' | 'mosswood' | 'ember' | 'tidal' | 'center' | 'battle';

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
  center: { stepMs: 260, melody: [60, 64, 67, 64, 60, 64, 67, 64, 62, 65, 69, 65, 62, 65, 69, 65], bass: [48, 0, 0, 0, 45, 0, 0, 0, 43, 0, 0, 0, 41, 0, 0, 0] },
  battle: { stepMs: 150, melody: [57, 60, 64, 69, 64, 60, 59, 60, 57, 60, 64, 69, 71, 69, 67, 64], bass: [45, 45, 0, 45, 40, 0, 43, 0, 45, 45, 0, 45, 41, 0, 43, 0] },
};

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private enabled: boolean;
  private currentTheme: ThemeName = 'title';
  private timer: number | null = null;
  private noiseBuf: AudioBuffer | null = null;

  constructor() {
    let saved = '1';
    try { saved = localStorage.getItem('pukimon3d_sound') ?? '1'; } catch { /* ignore */ }
    this.enabled = saved !== '0';
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  unlock(): void {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.55 : 0;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.timer) this.startScheduler();
  }

  toggleMute(): boolean {
    this.enabled = !this.enabled;
    try { localStorage.setItem('pukimon3d_sound', this.enabled ? '1' : '0'); } catch { /* ignore */ }
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.enabled ? 0.55 : 0, this.ctx.currentTime, 0.02);
    return this.enabled;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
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
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  startMusic(theme: ThemeName): void {
    if (this.currentTheme === theme && this.timer) return;
    this.currentTheme = theme;
    this.startScheduler();
  }

  stopMusic(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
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
      if (!this.ctx || !this.enabled) return;
      const m = th.melody[step % th.melody.length];
      if (m > 0) this.tone(midi(m), th.stepMs / 1000 * 0.85, 'square', 0.035);
      const b = th.bass[step % th.bass.length];
      if (b > 0) this.tone(midi(b), th.stepMs / 1000 * 1.6, 'triangle', 0.07);
      step += 1;
    };
    this.timer = window.setInterval(tick, th.stepMs);
    if (this.ctx && this.enabled) tick();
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
    catchOk: () => { this.tone(523, 0.1, 'square', 0.06); this.tone(659, 0.1, 'square', 0.06, undefined, 0.1); this.tone(784, 0.18, 'square', 0.07, undefined, 0.2); },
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
  };
}
