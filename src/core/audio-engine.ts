import type { AudioAPI } from './game-interface';

/**
 * Procedural Web Audio Synthesizer for Hangzhou Embodied Robotics Lab
 * Combines robotic servo actuators, martial-arts steel parry harmonics,
 * tactile pluck cues, factory pneumatic bolts, and Jiangnan pentatonic chimes.
 */
export class AudioEngine implements AudioAPI {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastServoAt = 0;
  private lastStepAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  playClick(): void {
    this.tone(720, 0.042, 'triangle', 0.052, 980);
  }

  playHover(): void {
    this.tone(540, 0.022, 'sine', 0.02, 660);
  }

  playSwitch(): void {
    this.tone(420, 0.055, 'triangle', 0.04, 780);
  }

  playServo(pitch = 1.0): void {
    const now = performance.now();
    if (now - this.lastServoAt < 65) return;
    this.lastServoAt = now;
    const base = 240 * Math.max(0.5, Math.min(2.2, pitch));
    this.tone(base, 0.085, 'sawtooth', 0.028, base * 1.48);
  }

  playFootstep(heavy = 0.6): void {
    const now = performance.now();
    if (now - this.lastStepAt < 55) return;
    this.lastStepAt = now;
    const f = 140 - Math.min(1, Math.max(0, heavy)) * 55;
    this.tone(f, 0.065, 'triangle', 0.055, 48);
  }

  playParry(perfect = true): void {
    if (perfect) {
      // Resonant metallic Jiangnan chime + sword-clang harmonic
      this.tone(1180, 0.16, 'triangle', 0.075, 1760);
      this.tone(2350, 0.12, 'sine', 0.048, 1980);
      this.noiseBurst(0.055, 1800, 0.055);
    } else {
      this.tone(420, 0.08, 'square', 0.045, 290);
      this.noiseBurst(0.04, 900, 0.04);
    }
  }

  playHit(power = 0.8): void {
    const p = Math.max(0.3, Math.min(1.5, power));
    this.tone(180 * p, 0.11, 'sawtooth', 0.065, 58);
    this.noiseBurst(0.07, 650, 0.055 * Math.min(1.2, p));
  }

  playPluck(sweet = true): void {
    if (sweet) {
      // Crisp guzheng-inspired pentatonic pluck
      const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
      const f = notes[Math.floor(Math.random() * notes.length)];
      this.tone(f, 0.17, 'triangle', 0.062, f * 1.005);
      this.tone(f * 2, 0.07, 'sine', 0.025);
    } else {
      this.tone(220, 0.11, 'sawtooth', 0.045, 130);
    }
  }

  playBolt(): void {
    this.tone(540, 0.05, 'square', 0.036, 920);
    setTimeout(() => this.tone(1060, 0.06, 'triangle', 0.045, 1280), 42);
  }

  playBeat(lane: number, quality: 'perfect' | 'good' | 'miss'): void {
    // Chinese pentatonic scale (C5, D5, E5, G5)
    const freqs = [523.25, 587.33, 659.25, 783.99];
    const base = freqs[((lane % 4) + 4) % 4];
    if (quality === 'perfect') {
      this.tone(base, 0.14, 'triangle', 0.075, base * 1.01);
      this.tone(base * 2, 0.08, 'sine', 0.032);
      this.tone(130, 0.05, 'sine', 0.06, 65);
    } else if (quality === 'good') {
      this.tone(base, 0.1, 'sine', 0.052);
    } else {
      this.tone(165, 0.12, 'sawtooth', 0.045, 110);
    }
  }

  playNote(freq: number, duration = 0.14, type: OscillatorType = 'triangle', vol = 0.055): void {
    this.tone(freq, duration, type, vol);
  }

  playWarning(): void {
    this.tone(620, 0.1, 'sawtooth', 0.04, 480);
  }

  playCritical(): void {
    this.tone(860, 0.095, 'square', 0.048, 540);
    setTimeout(() => this.tone(760, 0.11, 'square', 0.048, 460), 125);
  }

  playSuccess(): void {
    // Jiangnan pentatonic fanfare (C5 - D5 - E5 - G5 - C6)
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 0.19, 'triangle', 0.062), idx * 72);
    });
  }

  private noiseBurst(dur: number, centerHz: number, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerHz;
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.012);
  }
}
