import type { PlatformBridge } from '../types';
// Very Cute Cartoon Laughter by NicknameLarry (CC0)
// https://freesound.org/people/NicknameLarry/sounds/513983/
import naiwaLaughUrl from './naiwa-laugh.mp3';
// Slime jump effect by KobatoGames (CC0)
import slimeJumpUrl from './slime-jump.wav';
// Hop by AIR-pixel (MIT)
import dafeiyuHopUrl from './dafeiyu-hop.wav';

const CHARACTER_BOUNCE_URLS = { slime: slimeJumpUrl, dafeiyu: dafeiyuHopUrl };

/**
 * 零依赖 Web Audio 音效引擎
 * 支持五声音阶连击音、装甲破甲、脉冲星标、护盾偏折、减速力场、狂热低频与通关和弦
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private naiwaLaughBuffer: Promise<AudioBuffer | null> | null = null;
  private naiwaLaughSource: AudioBufferSourceNode | null = null;
  private lastNaiwaLaughAt = -Infinity;
  private characterBounceBuffers: Partial<Record<keyof typeof CHARACTER_BOUNCE_URLS, Promise<AudioBuffer | null>>> = {};
  private characterBounceSource: AudioBufferSourceNode | null = null;
  private platform: PlatformBridge;

  private smashOscillator: OscillatorNode | null = null;
  private smashFrequency = 261.63;

  constructor(platform: PlatformBridge) {
    this.platform = platform;
    const saved = platform.getStorage('breach_muted');
    if (saved === '1') this.muted = true;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopOverdriveDrone();
      this.naiwaLaughSource?.stop();
      this.naiwaLaughSource = null;
      this.characterBounceSource?.stop();
      this.characterBounceSource = null;
    }
    this.platform.setStorage('breach_muted', this.muted ? '1' : '0');
    return this.muted;
  }

  public ensureContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public playBounce(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(168, now);
    osc.frequency.exponentialRampToValueAtTime(76, now + 0.045);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playRhythmBeat(delay: number, downbeat: boolean, accent = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + Math.max(0, delay);
    const duration = accent ? 0.21 : downbeat ? 0.13 : 0.045;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = downbeat ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(accent ? 112 : downbeat ? 140 : 1700, start);
    osc.frequency.exponentialRampToValueAtTime(downbeat ? 42 : 540, start + duration);
    gain.gain.setValueAtTime(downbeat ? 0.24 : 0.1, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration);
  }

  public playSonar(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime;
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.frequency.setValueAtTime(620, start);
    tone.frequency.exponentialRampToValueAtTime(295, start + 0.2);
    gain.gain.setValueAtTime(0.14, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
    tone.connect(gain);
    gain.connect(ctx.destination);
    tone.start(start);
    tone.stop(start + 0.33);
  }

  public async playNaiwaLaugh(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || ctx.currentTime - this.lastNaiwaLaughAt < 1) return;
    this.lastNaiwaLaughAt = ctx.currentTime;
    this.naiwaLaughBuffer ??= fetch(naiwaLaughUrl)
      .then((response) => response.ok ? response.arrayBuffer() : null)
      .then((data) => data ? ctx.decodeAudioData(data) : null)
      .catch(() => null);
    const buffer = await this.naiwaLaughBuffer;
    if (!buffer || this.muted || this.naiwaLaughSource) return;

    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = 0.3;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => {
      if (this.naiwaLaughSource === source) this.naiwaLaughSource = null;
      source.disconnect();
      gain.disconnect();
    };
    this.naiwaLaughSource = source;
    source.start();
  }

  public async playCharacterBounce(character: keyof typeof CHARACTER_BOUNCE_URLS): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx || this.characterBounceSource) return;
    const sound = this.characterBounceBuffers[character] ??= fetch(CHARACTER_BOUNCE_URLS[character])
      .then((response) => response.ok ? response.arrayBuffer() : null)
      .then((data) => data ? ctx.decodeAudioData(data) : null)
      .catch(() => null);
    const buffer = await sound;
    if (this.muted || this.characterBounceSource) return;
    if (!buffer) {
      this.playBounce();
      return;
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = 0.3;
    source.connect(gain).connect(ctx.destination);
    source.onended = () => {
      if (this.characterBounceSource === source) this.characterBounceSource = null;
      source.disconnect();
      gain.disconnect();
    };
    this.characterBounceSource = source;
    source.start();
  }

  public playSmash(combo: number, isOverdrive: boolean, isCrit = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const semitones = Math.min(24, Math.max(0, combo - 1));
    const freq = 261.63 * 2 ** (semitones / 12) * (isOverdrive ? 1.25 : 1.0);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isOverdrive ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.13);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isOverdrive ? 2600 : 1950, now);

    gain.gain.setValueAtTime(isCrit ? 0.22 : isOverdrive ? 0.16 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
    this.smashOscillator = osc;
    this.smashFrequency = freq;
    osc.onended = () => {
      if (this.smashOscillator === osc) this.smashOscillator = null;
    };

    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(freq * (isCrit ? 2.6 : 2.1), now);
    clickOsc.frequency.exponentialRampToValueAtTime(120, now + 0.028);
    clickGain.gain.setValueAtTime(isCrit ? 0.15 : 0.11, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.032);
  }

  public releaseSmashPitch(): void {
    if (!this.ctx || !this.smashOscillator) return;
    const { currentTime } = this.ctx;
    const frequency = this.smashOscillator.frequency;
    frequency.cancelScheduledValues(currentTime);
    frequency.setValueAtTime(this.smashFrequency, currentTime);
    frequency.exponentialRampToValueAtTime(261.63, currentTime + 0.08);
  }

  public playArmorCrack(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.075);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playStarHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [783.99, 1046.5, 1567.98].forEach((freq, i) => {
      const t = now + i * 0.03;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playSlowMo(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.28);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playShieldDeflect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 659.25, 880].forEach((freq, i) => {
      const t = now + i * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.16);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playOverdriveStart(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.36);

    subGain.gain.setValueAtTime(0.3, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.4);

    this.stopOverdriveDrone();
    const drone = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const dGain = ctx.createGain();
    drone.type = 'sawtooth';
    drone.frequency.setValueAtTime(65.41, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);

    dGain.gain.setValueAtTime(0.001, now);
    dGain.gain.linearRampToValueAtTime(0.075, now + 0.12);

    drone.connect(filter);
    filter.connect(dGain);
    dGain.connect(ctx.destination);
    drone.start(now);

    this.droneOsc = drone;
    this.droneGain = dGain;
  }

  public stopOverdriveDrone(): void {
    if (!this.droneOsc || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      if (this.droneGain) {
        this.droneGain.gain.cancelScheduledValues(now);
        this.droneGain.gain.setValueAtTime(this.droneGain.gain.value || 0.05, now);
        this.droneGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
      }
      this.droneOsc.stop(now + 0.16);
    } catch {
      // Ignore already-stopped oscillator
    }
    this.droneOsc = null;
    this.droneGain = null;
  }

  public playNearMiss(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [987.77, 1318.51].forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playNewBest(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playStageClear(): void {
    this.stopOverdriveDrone();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playPenalty(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playDeath(): void {
    this.stopOverdriveDrone();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const bufferSize = Math.floor(ctx.sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1900, now);
    hp.Q.setValueAtTime(1.1, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.3, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'sawtooth';
    thud.frequency.setValueAtTime(115, now);
    thud.frequency.exponentialRampToValueAtTime(28, now + 0.26);
    tGain.gain.setValueAtTime(0.22, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    thud.connect(tGain);
    tGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.29);
  }
}
