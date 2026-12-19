// Procedural Web Audio API sound effects for Four Souls (zero external files, zero 404s)

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('four_souls_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    try {
      localStorage.setItem('four_souls_muted', m ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gainVal: number, delay = 0, freqEnd?: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  public cardSnap(): void {
    this.tone(420, 0.06, 'triangle', 0.08, 0, 180);
    this.tone(860, 0.035, 'sine', 0.04, 0.01, 520);
  }

  public diceRoll(): void {
    const freqs = [240, 310, 270, 390, 330];
    freqs.forEach((f, i) => {
      this.tone(f, 0.045, 'square', 0.045, i * 0.045, f * 0.7);
    });
  }

  public hit(): void {
    this.tone(160, 0.14, 'sawtooth', 0.1, 0, 55);
    this.tone(320, 0.08, 'triangle', 0.07, 0.02, 120);
  }

  public hurt(): void {
    this.tone(140, 0.22, 'sawtooth', 0.11, 0, 48);
    this.tone(95, 0.24, 'square', 0.07, 0.03, 40);
  }

  public coin(): void {
    this.tone(1180, 0.08, 'sine', 0.07, 0);
    this.tone(1560, 0.16, 'sine', 0.08, 0.06);
  }

  public stackInterrupt(): void {
    this.tone(523.25, 0.11, 'triangle', 0.07, 0);
    this.tone(659.25, 0.16, 'triangle', 0.07, 0.07);
  }

  public soulClaim(): void {
    this.tone(440, 0.35, 'sine', 0.08, 0);
    this.tone(554.37, 0.38, 'sine', 0.07, 0.07);
    this.tone(659.25, 0.45, 'sine', 0.08, 0.14);
    this.tone(880, 0.55, 'triangle', 0.09, 0.22);
  }

  public victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, 0.32, 'triangle', 0.09, i * 0.11);
    });
  }
}

export const sfx = new SoundEngine();
