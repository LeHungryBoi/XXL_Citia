import { SongChart } from './types';

export type SfxType =
  | 'perfect'
  | 'great'
  | 'good'
  | 'miss'
  | 'flick'
  | 'hold'
  | 'holdTick'
  | 'holdEnd'
  | 'uiClick'
  | 'dialogue'
  | 'parryOk'
  | 'parryFail'
  | 'victory';

function resolveAudioElement(logicalPath: string): HTMLAudioElement {
  const bank = document.getElementById('asset-bank');
  if (bank) {
    const els = bank.querySelectorAll<HTMLAudioElement>('audio[data-asset]');
    for (let i = 0; i < els.length; i++) {
      if (els[i].dataset.asset === logicalPath) {
        return els[i];
      }
    }
  }
  const el = new Audio(logicalPath);
  el.preload = 'auto';
  return el;
}

/** Deterministic PRNG for crisp, reproducible pre-rendered SFX buffers */
function createSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/** Simple soft-clipping saturator for punchy arcade transients without harsh digital clipping */
function softClip(x: number, drive = 1.4): number {
  return Math.tanh(x * drive) / Math.tanh(drive);
}

const DEFAULT_RHYTHM_BGM_GAIN = 0.54;
const DEFAULT_CITY_BGM_VOL = 0.34;
const DEFAULT_HIT_SFX_VOLUME = 0.35;
const HIT_SFX_BUS_MAKEUP = 1.55;
const PREVIEW_BGM_LEVEL = 0.88;
const PREVIEW_DIRECT_VOL = DEFAULT_RHYTHM_BGM_GAIN * PREVIEW_BGM_LEVEL;
const PREVIEW_FADE_IN_SEC = 0.45;
const PREVIEW_LOOP_FADE_OUT_SEC = 0.65;
const PREVIEW_STOP_FADE_OUT_SEC = 0.22;

export interface PreviewStatus {
  active: boolean;
  playing: boolean;
  blocked: boolean;
  muted: boolean;
  path: string | null;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;

  // Dedicated SFX buses: UI/minigame SFX + independent user-adjustable rhythm hit SFX bus
  private sfxBus: GainNode | null = null;
  private hitSfxBus: GainNode | null = null;
  private hitSfxVolume = DEFAULT_HIT_SFX_VOLUME;

  // Dedicated BGM bus with subtle complementary mid-high pocket + gentle auto-ducking
  private bgmBus: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private routedElements = new WeakSet<HTMLAudioElement>();
  private elementGains = new WeakMap<HTMLAudioElement, GainNode>();
  private fallbackDirectElements = new WeakSet<HTMLAudioElement>();

  // Pre-rendered crisp SFX buffers + seamless looping hold sustain buffer
  private sfxBuffers = new Map<SfxType, AudioBuffer>();
  private holdLoopBuffer: AudioBuffer | null = null;
  private holdLoopSource: AudioBufferSourceNode | null = null;
  private holdLoopGain: GainNode | null = null;
  private holdLoopActive = false;

  private cityBgm: HTMLAudioElement | null = null;
  private rhythmAudioCache = new Map<string, HTMLAudioElement>();
  private activeRhythmAudio: HTMLAudioElement | null = null;
  private rhythmAudioStarted = false;
  private muted = false;
  private unlocked = false;

  // Rhythm track clock
  private activeChart: SongChart | null = null;
  private trackStartCtxTime = 0;
  private pausedElapsed = 0;
  private isRhythmPlaying = false;
  private isRhythmPaused = false;
  private startCheckTimer: number | null = null;

  // Free Mode song preview state
  private previewAudio: HTMLAudioElement | null = null;
  private fadingOutPreviewAudio: HTMLAudioElement | null = null;
  private previewPath: string | null = null;
  private previewStartSec = 6;
  private previewEndSec = 20;
  private previewActive = false;
  private previewPlaying = false;
  private previewBlocked = false;
  private previewFadingOutForLoop = false;
  private previewLoopTimer: number | null = null;
  private previewFadeRaf: number | null = null;
  private previewStopTimer: number | null = null;
  private previewToken = 0;
  private previewStateListener: ((status: PreviewStatus) => void) | null = null;

  constructor() {
    this.cityBgm = resolveAudioElement('assets/audio/bgm_city.mp3');
    this.cityBgm.loop = true;
    this.cityBgm.volume = DEFAULT_CITY_BGM_VOL;
  }

  private getRhythmAudio(path: string): HTMLAudioElement {
    let el = this.rhythmAudioCache.get(path);
    if (!el) {
      el = resolveAudioElement(path);
      el.loop = true;
      el.volume = DEFAULT_RHYTHM_BGM_GAIN;
      this.rhythmAudioCache.set(path, el);
    }
    return el;
  }

  private ensureBgmRouted(el: HTMLAudioElement): boolean {
    if (!this.ctx || !this.bgmBus) {
      return false;
    }
    if (this.routedElements.has(el)) {
      el.volume = 1.0;
      return true;
    }
    if (this.fallbackDirectElements.has(el)) {
      return false;
    }
    try {
      const src = this.ctx.createMediaElementSource(el);
      const elGain = this.ctx.createGain();
      elGain.gain.value = 1.0;
      src.connect(elGain);
      elGain.connect(this.bgmBus);
      this.routedElements.add(el);
      this.elementGains.set(el, elGain);
      // Level is controlled by elGain -> bgmBus (0.44) + EQ + ducking
      el.volume = 1.0;
      return true;
    } catch {
      // Fallback gracefully if MediaElementAudioSource is unsupported or already attached
      this.fallbackDirectElements.add(el);
      return false;
    }
  }

  private setElementLevelImmediate(el: HTMLAudioElement, level: number, directScale = DEFAULT_RHYTHM_BGM_GAIN): void {
    const elGain = this.elementGains.get(el);
    if (elGain && this.ctx && this.routedElements.has(el)) {
      const now = this.ctx.currentTime;
      elGain.gain.cancelScheduledValues(now);
      elGain.gain.setValueAtTime(Math.max(0.0001, level), now);
      el.volume = 1.0;
    } else {
      el.volume = Math.max(0, Math.min(1, level * directScale));
    }
  }

  private rampElementLevel(
    el: HTMLAudioElement,
    fromLevel: number | null,
    toLevel: number,
    durationSec: number,
    directScale = DEFAULT_RHYTHM_BGM_GAIN
  ): void {
    if (this.previewFadeRaf !== null) {
      cancelAnimationFrame(this.previewFadeRaf);
      this.previewFadeRaf = null;
    }
    const elGain = this.elementGains.get(el);
    if (elGain && this.ctx && this.routedElements.has(el)) {
      const now = this.ctx.currentTime;
      elGain.gain.cancelScheduledValues(now);
      const startVal = fromLevel !== null ? Math.max(0.0001, fromLevel) : Math.max(0.0001, elGain.gain.value);
      elGain.gain.setValueAtTime(startVal, now);
      elGain.gain.linearRampToValueAtTime(Math.max(0.0001, toLevel), now + Math.max(0.02, durationSec));
      el.volume = 1.0;
      return;
    }

    const startVol = fromLevel !== null ? Math.max(0, Math.min(1, fromLevel * directScale)) : el.volume;
    const targetVol = Math.max(0, Math.min(1, toLevel * directScale));
    el.volume = startVol;
    const startMs = performance.now();
    const durMs = Math.max(20, durationSec * 1000);
    const step = (nowMs: number) => {
      const p = Math.min(1, (nowMs - startMs) / durMs);
      el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * p));
      if (p < 1) {
        this.previewFadeRaf = requestAnimationFrame(step);
      } else {
        this.previewFadeRaf = null;
      }
    };
    this.previewFadeRaf = requestAnimationFrame(step);
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();

        // Master output stage: DynamicsCompressor -> MasterGain -> Destination
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.96;
        this.masterGain.connect(this.ctx.destination);

        this.masterCompressor = this.ctx.createDynamicsCompressor();
        this.masterCompressor.threshold.value = -10;
        this.masterCompressor.knee.value = 12;
        this.masterCompressor.ratio.value = 4.0;
        this.masterCompressor.attack.value = 0.002;
        this.masterCompressor.release.value = 0.075;
        this.masterCompressor.connect(this.masterGain);

        // SFX Buses: UI/minigame SFX + independent user-adjustable rhythm hit SFX bus
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.85;

        this.hitSfxBus = this.ctx.createGain();
        this.hitSfxBus.gain.value = this.hitSfxVolume * HIT_SFX_BUS_MAKEUP;

        // Clean high-pass on rhythm hit SFX: removes sub/low-mid mud while keeping tactile upper-mid body (800-1800 Hz)
        const hitHighPass = this.ctx.createBiquadFilter();
        hitHighPass.type = 'highpass';
        hitHighPass.frequency.value = 680;
        hitHighPass.Q.value = 0.7;

        const sfxPresenceEq = this.ctx.createBiquadFilter();
        sfxPresenceEq.type = 'peaking';
        sfxPresenceEq.frequency.value = 3600;
        sfxPresenceEq.Q.value = 0.95;
        sfxPresenceEq.gain.value = 2.6;

        const sfxAirShelf = this.ctx.createBiquadFilter();
        sfxAirShelf.type = 'highshelf';
        sfxAirShelf.frequency.value = 7400;
        sfxAirShelf.gain.value = 1.4;

        this.sfxBus.connect(sfxPresenceEq);
        this.hitSfxBus.connect(hitHighPass);
        hitHighPass.connect(sfxPresenceEq);
        sfxPresenceEq.connect(sfxAirShelf);
        sfxAirShelf.connect(this.masterCompressor);

        // BGM Bus: Balanced gain + subtle frequency pocket (-1.8 dB @ 3.2 kHz) + gentle auto-ducking
        this.bgmBus = this.ctx.createGain();
        this.bgmBus.gain.value = DEFAULT_RHYTHM_BGM_GAIN;

        const bgmCarveEq = this.ctx.createBiquadFilter();
        bgmCarveEq.type = 'peaking';
        bgmCarveEq.frequency.value = 3200;
        bgmCarveEq.Q.value = 1.1;
        bgmCarveEq.gain.value = -1.8;

        this.bgmDuckGain = this.ctx.createGain();
        this.bgmDuckGain.gain.value = 1.0;

        this.bgmBus.connect(bgmCarveEq);
        bgmCarveEq.connect(this.bgmDuckGain);
        this.bgmDuckGain.connect(this.masterCompressor);

        this.buildSfxBuffers();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
  }

  /**
   * Pre-renders balanced, tactile rhythm hit SFX buffers:
   * - Tap (perfect/great/good): tight upper-mid tactile body + razor-crisp high transient click
   * - Flick: crisp onset pop + airy high-end whoosh + bright upward crystalline sweep
   * - Hold: tactile onset click + seamless looping rhythmic high-end shimmer + crisp release sparkle
   */
  private buildSfxBuffers(): void {
    if (!this.ctx) return;
    const sr = this.ctx.sampleRate;

    const makeBuffer = (durationSec: number, generator: (t: number, i: number, n: number) => number): AudioBuffer => {
      const length = Math.max(1, Math.floor(sr * durationSec));
      const buf = this.ctx!.createBuffer(1, length, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = generator(i / sr, i, length);
      }
      return buf;
    };

    // 1. PERFECT (Tap): Crisp, punchy tactile click with tight upper-mid body (52 ms)
    {
      const rand = createSeededRand(101);
      let prev1 = 0;
      let prev2 = 0;
      let bodyPhase = 0;
      let clickPhase = 0;
      this.sfxBuffers.set(
        'perfect',
        makeBuffer(0.052, (t) => {
          // Tight upper-mid wood/rim tactile body (1680 Hz -> 920 Hz, clear punch without mud)
          const bodyFreq = 920 + 760 * Math.exp(-t * 175);
          bodyPhase += (2 * Math.PI * bodyFreq) / sr;
          const body = Math.sin(bodyPhase) * Math.exp(-t * 125) * 0.62;

          // Crisp high-end glass/click transient (3800 Hz -> 2200 Hz)
          const clickFreq = 2200 + 1600 * Math.exp(-t * 240);
          clickPhase += (2 * Math.PI * clickFreq) / sr;
          const click = Math.sin(clickPhase) * Math.exp(-t * 195) * 0.56;

          // Second-order high-passed noise snap for instant attack clarity
          const raw = rand();
          const hp = raw - 1.45 * prev1 + 0.55 * prev2;
          prev2 = prev1;
          prev1 = raw;
          const tick = hp * Math.exp(-t * 215) * 0.54;

          // Bright crystalline overtone shimmer (E7 + B7)
          const pingEnv = Math.exp(-t * 84) * Math.min(1, t / 0.0012);
          const ping =
            (Math.sin(2 * Math.PI * 2637.02 * t) * 0.30 + Math.sin(2 * Math.PI * 3951.07 * t) * 0.22) * pingEnv;

          return softClip(body + click + tick + ping, 1.42) * 0.96;
        })
      );
    }

    // 2. GREAT (Tap): Clean tactile click slightly softer/warmer than Perfect (46 ms)
    {
      const rand = createSeededRand(202);
      let prev1 = 0;
      let prev2 = 0;
      let bodyPhase = 0;
      let clickPhase = 0;
      this.sfxBuffers.set(
        'great',
        makeBuffer(0.046, (t) => {
          const bodyFreq = 820 + 640 * Math.exp(-t * 180);
          bodyPhase += (2 * Math.PI * bodyFreq) / sr;
          const body = Math.sin(bodyPhase) * Math.exp(-t * 135) * 0.54;

          const clickFreq = 1950 + 1250 * Math.exp(-t * 240);
          clickPhase += (2 * Math.PI * clickFreq) / sr;
          const click = Math.sin(clickPhase) * Math.exp(-t * 210) * 0.48;

          const raw = rand();
          const hp = raw - 1.35 * prev1 + 0.45 * prev2;
          prev2 = prev1;
          prev1 = raw;
          const tick = hp * Math.exp(-t * 225) * 0.46;

          const pingEnv = Math.exp(-t * 96) * Math.min(1, t / 0.0012);
          const ping = Math.sin(2 * Math.PI * 2349.32 * t) * 0.26 * pingEnv;

          return softClip(body + click + tick + ping, 1.36) * 0.88;
        })
      );
    }

    // 3. GOOD (Tap): Short, dry tactile upper-mid tick (38 ms)
    {
      const rand = createSeededRand(303);
      let prev1 = 0;
      let prev2 = 0;
      let bodyPhase = 0;
      let clickPhase = 0;
      this.sfxBuffers.set(
        'good',
        makeBuffer(0.038, (t) => {
          const bodyFreq = 740 + 500 * Math.exp(-t * 195);
          bodyPhase += (2 * Math.PI * bodyFreq) / sr;
          const body = Math.sin(bodyPhase) * Math.exp(-t * 155) * 0.48;

          const clickFreq = 1650 + 750 * Math.exp(-t * 250);
          clickPhase += (2 * Math.PI * clickFreq) / sr;
          const click = Math.sin(clickPhase) * Math.exp(-t * 230) * 0.40;

          const raw = rand();
          const hp = raw - 1.2 * prev1 + 0.35 * prev2;
          prev2 = prev1;
          prev1 = raw;
          const tick = hp * Math.exp(-t * 245) * 0.34;

          return softClip(body + click + tick, 1.28) * 0.78;
        })
      );
    }

    // 4. FLICK: Crisp onset pop + snappy high-end whoosh + bright upward chime sweep (84 ms)
    {
      const rand = createSeededRand(404);
      let prev1 = 0;
      let prev2 = 0;
      let bodyPhase = 0;
      let sweepPhase1 = 0;
      let sweepPhase2 = 0;
      this.sfxBuffers.set(
        'flick',
        makeBuffer(0.084, (t) => {
          // Instant upper-mid tactile onset pop so flicks feel locked to the beat
          const bodyFreq = 1050 + 750 * Math.exp(-t * 200);
          bodyPhase += (2 * Math.PI * bodyFreq) / sr;
          const body = Math.sin(bodyPhase) * Math.exp(-t * 145) * 0.50;

          // Snappy high-frequency air whoosh (2nd-order HPF noise)
          const raw = rand();
          const hp = raw - 1.5 * prev1 + 0.6 * prev2;
          prev2 = prev1;
          prev1 = raw;
          const whooshEnv = Math.sin(Math.min(1, t / 0.01) * (Math.PI * 0.5)) * Math.exp(-t * 54);
          const whoosh = hp * whooshEnv * 0.62;

          // Bright upward crystalline frequency sweep (1900 Hz -> 5800 Hz + overtone 2850 Hz -> 7600 Hz)
          const p = Math.min(1, t / 0.064);
          const f1 = 1900 * Math.pow(3.05, p);
          const f2 = 2850 * Math.pow(2.66, p);
          sweepPhase1 += (2 * Math.PI * f1) / sr;
          sweepPhase2 += (2 * Math.PI * f2) / sr;
          const chimeEnv = Math.exp(-t * 46) * Math.min(1, t / 0.0015);
          const chime = (Math.sin(sweepPhase1) * 0.50 + Math.sin(sweepPhase2) * 0.30) * chimeEnv;

          // Razor-sharp top-end snap at t=0
          const snap = Math.sin(2 * Math.PI * 4200 * t) * Math.exp(-t * 260) * 0.38;

          return softClip(body + whoosh + chime + snap, 1.45) * 0.98;
        })
      );
    }

    // 5. HOLD (Head start): Crisp tactile onset click + bright shimmer lead-in (64 ms)
    {
      const rand = createSeededRand(505);
      let prev1 = 0;
      let prev2 = 0;
      let bodyPhase = 0;
      this.sfxBuffers.set(
        'hold',
        makeBuffer(0.064, (t) => {
          // Tactile onset body (1580 -> 960 Hz) so starting a hold feels responsive
          const bodyFreq = 960 + 620 * Math.exp(-t * 175);
          bodyPhase += (2 * Math.PI * bodyFreq) / sr;
          const body = Math.sin(bodyPhase) * Math.exp(-t * 130) * 0.56;

          // Crisp high-end micro-tick
          const onset = Math.sin(2 * Math.PI * 3136 * t) * Math.exp(-t * 210) * 0.42;

          // Light airy high-frequency attack
          const raw = rand();
          const hp = raw - 1.5 * prev1 + 0.6 * prev2;
          prev2 = prev1;
          prev1 = raw;
          const air = hp * Math.min(1, t / 0.002) * Math.exp(-t * 110) * 0.34;

          // Crystalline shimmer lead-in (C7 + G7 + C8) bridging into the continuous hold loop
          const shimmerEnv = Math.min(1, t / 0.003) * Math.exp(-t * 48);
          const shimmer =
            (Math.sin(2 * Math.PI * 2093.0 * t) * 0.34 +
              Math.sin(2 * Math.PI * 3135.96 * t) * 0.28 +
              Math.sin(2 * Math.PI * 4186.01 * t) * 0.18) *
            shimmerEnv;

          return softClip(body + onset + air + shimmer, 1.35) * 0.92;
        })
      );
    }

    // 6. HOLD TICK: Subtle high-frequency shimmer accent (28 ms)
    {
      this.sfxBuffers.set(
        'holdTick',
        makeBuffer(0.028, (t) => {
          const env = Math.min(1, t / 0.0015) * Math.exp(-t * 165);
          const sig =
            (Math.sin(2 * Math.PI * 3135.96 * t) * 0.45 + Math.sin(2 * Math.PI * 4698.63 * t) * 0.30) * env;
          return softClip(sig, 1.15) * 0.42;
        })
      );
    }

    // 7. HOLD END: Crisp upward release pop + bright sparkle (58 ms)
    {
      let phase = 0;
      this.sfxBuffers.set(
        'holdEnd',
        makeBuffer(0.058, (t) => {
          const freq = 1760 + 1376 * Math.min(1, t / 0.032);
          phase += (2 * Math.PI * freq) / sr;
          const env = Math.min(1, t / 0.0015) * Math.exp(-t * 68);
          const snap = Math.sin(2 * Math.PI * 1318.5 * t) * Math.exp(-t * 150) * 0.42;
          const overtone =
            (Math.sin(2 * Math.PI * 3520 * t) * 0.32 + Math.sin(2 * Math.PI * 5274 * t) * 0.20) *
            Math.exp(-t * 82);
          return softClip(Math.sin(phase) * env * 0.56 + snap + overtone, 1.32) * 0.88;
        })
      );
    }

    // 8. HOLD LOOP: Seamless click-free looping high-end synth shimmer / rhythmic soft pulse (0.24 s)
    {
      const loopLength = Math.max(1, Math.round(sr * 0.24));
      const loopDur = loopLength / sr;
      const buf = this.ctx.createBuffer(1, loopLength, sr);
      const data = buf.getChannelData(0);

      // Quantize all harmonic frequencies to exact integer cycles over loopDur for 100% click-free looping
      const c1 = Math.round(1046.5 * loopDur); // ~C6 (upper-mid anchor)
      const c2 = Math.round(1567.98 * loopDur); // ~G6 (fifth)
      const c3 = Math.round(2093.0 * loopDur); // ~C7 (bright octave)
      const c4 = Math.round(3135.96 * loopDur); // ~G7 (airy shimmer)
      const c5 = Math.round(4186.01 * loopDur); // ~C8 (crystalline sparkle)
      const pulseCycles = 3; // 3 rhythmic soft pulses per 0.24s (~12.5 Hz electric shimmer pulse)

      for (let i = 0; i < loopLength; i++) {
        const u = i / loopLength; // [0, 1) exact phase around the loop
        const twoPiU = 2 * Math.PI * u;

        // Smooth rhythmic pulse envelope + gentle 1-cycle shimmer swirl
        const pulse = 0.56 + 0.44 * (0.5 + 0.5 * Math.sin(twoPiU * pulseCycles - Math.PI * 0.5));
        const shimmerMod = 0.84 + 0.16 * Math.sin(twoPiU);

        const tone =
          Math.sin(twoPiU * c1) * 0.26 +
          Math.sin(twoPiU * c2) * 0.24 +
          Math.sin(twoPiU * c3) * 0.28 +
          Math.sin(twoPiU * c4) * 0.18 * shimmerMod +
          Math.sin(twoPiU * c5) * 0.10 * pulse;

        data[i] = softClip(tone * pulse, 1.2) * 0.72;
      }
      this.holdLoopBuffer = buf;
    }

    // 9. MISS: Short, clean low-muffled thud (95 ms, kept brief so it doesn't muddy the track)
    {
      let phase1 = 0;
      let phase2 = 0;
      this.sfxBuffers.set(
        'miss',
        makeBuffer(0.095, (t) => {
          const f1 = 165 * Math.exp(-t * 6.5);
          const f2 = 118 * Math.exp(-t * 5.5);
          phase1 += (2 * Math.PI * f1) / sr;
          phase2 += (2 * Math.PI * f2) / sr;
          const env = Math.min(1, t / 0.003) * Math.exp(-t * 32);
          const thud = Math.sin(phase1) * 0.5 + Math.sin(phase2) * 0.32;
          return softClip(thud * env, 1.45) * 0.78;
        })
      );
    }
  }

  /** Starts or stops the continuous looping hold-note sustain SFX cleanly (zero clicks) */
  public setHoldLoopActive(active: boolean): void {
    if (!active) {
      if (!this.holdLoopActive && !this.holdLoopSource) return;
      this.holdLoopActive = false;
      const src = this.holdLoopSource;
      const gain = this.holdLoopGain;
      this.holdLoopSource = null;
      this.holdLoopGain = null;
      if (this.ctx && gain && src) {
        const now = this.ctx.currentTime;
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
          src.stop(now + 0.028);
        } catch {
          try {
            src.stop();
          } catch {
            // Already stopped
          }
        }
      } else if (src) {
        try {
          src.stop();
        } catch {
          // Already stopped
        }
      }
      return;
    }

    if (this.holdLoopActive) return;
    if (this.muted || this.hitSfxVolume <= 0.0001) return;
    this.unlock();
    if (!this.ctx || !this.hitSfxBus || !this.holdLoopBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.holdLoopBuffer;
    src.loop = true;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.72, now + 0.018);

    src.connect(gain);
    gain.connect(this.hitSfxBus);
    src.start(now);

    this.holdLoopSource = src;
    this.holdLoopGain = gain;
    this.holdLoopActive = true;
  }

  public isHoldLoopActive(): boolean {
    return this.holdLoopActive;
  }

  /** Applies gentle auto-ducking on BGM scaled by hitSfxVolume so vocals/instruments stay clear */
  private triggerBgmDuck(depth = 0.85, releaseSec = 0.055): void {
    if (!this.ctx || !this.bgmDuckGain || this.hitSfxVolume <= 0.0001) return;
    const scaledDepth = 1 - (1 - depth) * 0.55 * Math.min(1, this.hitSfxVolume * 1.25);
    const now = this.ctx.currentTime;
    const g = this.bgmDuckGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.min(g.value, scaledDepth), now);
    g.exponentialRampToValueAtTime(1.0, now + releaseSec);
  }

  public setHitSfxVolume(volume: number): void {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : DEFAULT_HIT_SFX_VOLUME;
    this.hitSfxVolume = clamped;
    if (clamped <= 0.0001) {
      this.setHoldLoopActive(false);
    }
    if (this.hitSfxBus && this.ctx) {
      const now = this.ctx.currentTime;
      this.hitSfxBus.gain.cancelScheduledValues(now);
      this.hitSfxBus.gain.setTargetAtTime(clamped * HIT_SFX_BUS_MAKEUP, now, 0.01);
    }
  }

  public getHitSfxVolume(): number {
    return this.hitSfxVolume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.setHoldLoopActive(false);
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.96, this.ctx.currentTime, 0.02);
    }
    if (this.cityBgm) {
      this.cityBgm.muted = muted;
    }
    if (this.activeRhythmAudio) {
      this.activeRhythmAudio.muted = muted;
    }
    if (this.previewAudio) {
      this.previewAudio.muted = muted;
    }
    this.emitPreviewStatus();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setPreviewStateListener(listener: ((status: PreviewStatus) => void) | null): void {
    this.previewStateListener = listener;
    this.emitPreviewStatus();
  }

  public getPreviewStatus(): PreviewStatus {
    return {
      active: this.previewActive,
      playing: this.previewActive && this.previewPlaying && !this.muted,
      blocked: this.previewActive && this.previewBlocked,
      muted: this.muted,
      path: this.previewPath,
    };
  }

  public isPreviewActive(): boolean {
    return this.previewActive;
  }

  private emitPreviewStatus(): void {
    this.previewStateListener?.(this.getPreviewStatus());
  }

  private clearPreviewTimers(): void {
    if (this.previewLoopTimer !== null) {
      window.clearInterval(this.previewLoopTimer);
      this.previewLoopTimer = null;
    }
    if (this.previewFadeRaf !== null) {
      cancelAnimationFrame(this.previewFadeRaf);
      this.previewFadeRaf = null;
    }
    if (this.previewStopTimer !== null) {
      window.clearTimeout(this.previewStopTimer);
      this.previewStopTimer = null;
    }
    if (this.fadingOutPreviewAudio) {
      const oldEl = this.fadingOutPreviewAudio;
      this.fadingOutPreviewAudio = null;
      if (oldEl !== this.activeRhythmAudio) {
        oldEl.pause();
        this.setElementLevelImmediate(oldEl, 1.0, DEFAULT_RHYTHM_BGM_GAIN);
      }
    }
  }

  private seekPreviewStart(el: HTMLAudioElement, startSec: number): void {
    const applySeek = () => {
      if (this.previewAudio !== el || !this.previewActive) return;
      const dur = Number.isFinite(el.duration) && el.duration > 1 ? el.duration : 0;
      const clampedStart = dur > 0 ? Math.min(startSec, Math.max(0, dur - 2)) : startSec;
      try {
        el.currentTime = clampedStart;
      } catch {
        // Ignore seek error before readyState
      }
    };

    if (el.readyState >= 1) {
      applySeek();
    } else {
      const onMeta = () => {
        el.removeEventListener('loadedmetadata', onMeta);
        applySeek();
      };
      el.addEventListener('loadedmetadata', onMeta);
    }
  }

  private attemptPreviewPlay(el: HTMLAudioElement, token: number): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.ensureBgmRouted(el);
    el.muted = this.muted;
    this.setElementLevelImmediate(el, 0.001, DEFAULT_RHYTHM_BGM_GAIN);

    const playPromise = el.play();
    const onStarted = () => {
      if (token !== this.previewToken || !this.previewActive || this.previewAudio !== el) return;
      if (this.previewStartSec > 0 && el.currentTime < this.previewStartSec - 0.5) {
        const dur = Number.isFinite(el.duration) && el.duration > 1 ? el.duration : 0;
        const clampedStart = dur > 0 ? Math.min(this.previewStartSec, Math.max(0, dur - 2)) : this.previewStartSec;
        try {
          el.currentTime = clampedStart;
        } catch {
          // Ignore seek failure
        }
      }
      this.previewPlaying = true;
      this.previewBlocked = false;
      this.previewFadingOutForLoop = false;
      this.rampElementLevel(el, 0.001, PREVIEW_BGM_LEVEL, PREVIEW_FADE_IN_SEC, DEFAULT_RHYTHM_BGM_GAIN);
      if (this.previewLoopTimer !== null) {
        window.clearInterval(this.previewLoopTimer);
      }
      this.previewLoopTimer = window.setInterval(() => this.tickPreviewLoop(), 50);
      this.emitPreviewStatus();
    };

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(onStarted).catch(() => {
        if (token !== this.previewToken || !this.previewActive || this.previewAudio !== el) return;
        this.previewPlaying = false;
        this.previewBlocked = true;
        this.emitPreviewStatus();
      });
    } else {
      onStarted();
    }
  }

  public playSongPreview(path: string, startSec = 6, durationSec = 14): void {
    // Always silence city BGM while in Free Mode song preview
    this.stopCityBgm();

    // If the exact same track is already active in preview:
    if (this.previewActive && this.previewPath === path && this.previewAudio) {
      if (this.previewBlocked || this.previewAudio.paused) {
        const token = ++this.previewToken;
        this.attemptPreviewPlay(this.previewAudio, token);
      }
      return;
    }

    // Stop any previous preview immediately so two songs never overlap
    this.stopSongPreview(true);

    const token = ++this.previewToken;
    const el = this.getRhythmAudio(path);
    el.pause();
    el.loop = true;
    el.muted = this.muted;

    this.previewAudio = el;
    this.previewPath = path;
    this.previewStartSec = Math.max(0, startSec);
    this.previewEndSec = Math.max(this.previewStartSec + 4, this.previewStartSec + durationSec);
    this.previewActive = true;
    this.previewPlaying = false;
    this.previewBlocked = false;
    this.previewFadingOutForLoop = false;

    this.seekPreviewStart(el, this.previewStartSec);
    this.attemptPreviewPlay(el, token);
    this.emitPreviewStatus();
  }

  public resumeBlockedPreview(): void {
    this.unlock();
    if (!this.previewActive || !this.previewAudio) return;
    if (this.previewBlocked || this.previewAudio.paused) {
      const token = ++this.previewToken;
      if (this.previewAudio.currentTime < 0.5 && this.previewStartSec > 0) {
        this.seekPreviewStart(this.previewAudio, this.previewStartSec);
      }
      this.attemptPreviewPlay(this.previewAudio, token);
    }
  }

  private tickPreviewLoop(): void {
    if (!this.previewActive || !this.previewAudio || this.previewAudio.paused) return;
    const el = this.previewAudio;
    const dur = Number.isFinite(el.duration) && el.duration > 1 ? el.duration : this.previewEndSec;
    const loopEnd = Math.min(this.previewEndSec, Math.max(this.previewStartSec + 4, dur - 0.15));

    if (!this.previewFadingOutForLoop && el.currentTime >= loopEnd - PREVIEW_LOOP_FADE_OUT_SEC) {
      this.previewFadingOutForLoop = true;
      this.rampElementLevel(el, null, 0.001, PREVIEW_LOOP_FADE_OUT_SEC, DEFAULT_RHYTHM_BGM_GAIN);
    }

    if (el.currentTime >= loopEnd || (this.previewFadingOutForLoop && el.currentTime < this.previewStartSec)) {
      this.previewFadingOutForLoop = false;
      const restartPos = Math.min(this.previewStartSec, Math.max(0, dur - 2));
      try {
        el.currentTime = restartPos;
      } catch {
        // Ignore seek failure
      }
      this.rampElementLevel(el, 0.001, PREVIEW_BGM_LEVEL, PREVIEW_FADE_IN_SEC, DEFAULT_RHYTHM_BGM_GAIN);
    }
  }

  public stopSongPreview(immediate = false): void {
    this.previewToken++;
    this.clearPreviewTimers();

    const el = this.previewAudio;
    const wasActive = this.previewActive;
    this.previewAudio = null;
    this.previewPath = null;
    this.previewActive = false;
    this.previewPlaying = false;
    this.previewBlocked = false;
    this.previewFadingOutForLoop = false;

    if (wasActive) {
      this.emitPreviewStatus();
    }

    if (!el) return;

    if (immediate || el.paused || this.muted) {
      el.pause();
      this.setElementLevelImmediate(el, 1.0, DEFAULT_RHYTHM_BGM_GAIN);
      return;
    }

    // Smooth fade-out when leaving Free Mode back to map/title
    this.fadingOutPreviewAudio = el;
    this.rampElementLevel(el, null, 0.001, PREVIEW_STOP_FADE_OUT_SEC, DEFAULT_RHYTHM_BGM_GAIN);
    this.previewStopTimer = window.setTimeout(() => {
      this.previewStopTimer = null;
      if (this.fadingOutPreviewAudio === el) {
        this.fadingOutPreviewAudio = null;
      }
      if (this.previewAudio !== el && this.activeRhythmAudio !== el) {
        el.pause();
        this.setElementLevelImmediate(el, 1.0, DEFAULT_RHYTHM_BGM_GAIN);
      }
    }, Math.round(PREVIEW_STOP_FADE_OUT_SEC * 1000) + 30);
  }

  public playCityBgm(): void {
    if (!this.unlocked || !this.cityBgm) return;
    this.cityBgm.muted = this.muted;
    this.cityBgm.volume = DEFAULT_CITY_BGM_VOL;
    if (this.cityBgm.paused) {
      void this.cityBgm.play().catch(() => {});
    }
  }

  public stopCityBgm(): void {
    if (this.cityBgm && !this.cityBgm.paused) {
      this.cityBgm.pause();
    }
  }

  public startRhythmTrack(chart: SongChart, leadInSec = 1.5): void {
    this.unlock();
    this.stopCityBgm();
    this.stopSongPreview(true);
    this.stopRhythmTrack();

    this.activeChart = chart;
    this.isRhythmPlaying = true;
    this.isRhythmPaused = false;
    this.pausedElapsed = -leadInSec;
    this.rhythmAudioStarted = false;

    const audioEl = this.getRhythmAudio(chart.audioPath);
    audioEl.pause();
    try {
      audioEl.currentTime = 0;
    } catch {
      // Ignore if metadata not yet loaded
    }
    audioEl.loop = !chart.noLoop;
    this.ensureBgmRouted(audioEl);
    this.setElementLevelImmediate(audioEl, 1.0, DEFAULT_RHYTHM_BGM_GAIN);
    audioEl.muted = this.muted;
    this.activeRhythmAudio = audioEl;

    if (this.ctx) {
      this.trackStartCtxTime = this.ctx.currentTime + leadInSec;
    } else {
      this.trackStartCtxTime = performance.now() / 1000 + leadInSec;
    }

    this.startCheckTimer = window.setInterval(() => this.syncRhythmAudioPlayback(), 20);
  }

  private syncRhythmAudioPlayback(): void {
    if (!this.isRhythmPlaying || this.isRhythmPaused || !this.activeRhythmAudio) return;
    const songTime = this.getRawClockTime();
    const shouldLoop = !this.activeChart?.noLoop;

    if (!this.rhythmAudioStarted && songTime >= 0) {
      this.rhythmAudioStarted = true;
      const el = this.activeRhythmAudio;
      el.muted = this.muted;
      this.ensureBgmRouted(el);
      try {
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
        if (dur > 0) {
          el.currentTime = shouldLoop ? songTime % dur : Math.min(dur - 0.05, Math.max(0, songTime));
        } else {
          el.currentTime = Math.max(0, songTime);
        }
      } catch {
        // Ignore seek error before readyState
      }
      void el.play().catch(() => {});
      return;
    }

    // Gently correct long-term drift between AudioContext clock and HTMLAudioElement playback
    if (this.rhythmAudioStarted && !this.activeRhythmAudio.paused && this.activeRhythmAudio.readyState >= 2) {
      const el = this.activeRhythmAudio;
      const dur = Number.isFinite(el.duration) && el.duration > 1 ? el.duration : 9999;
      if (!shouldLoop && songTime >= dur - 0.1) return;
      const expectedInLoop = shouldLoop ? songTime % dur : songTime;
      const drift = expectedInLoop - el.currentTime;
      if (Math.abs(drift) > 0.06 && Math.abs(drift) < 0.8) {
        this.trackStartCtxTime += drift * 0.25;
      }
    }
  }

  public pauseRhythmTrack(): void {
    this.setHoldLoopActive(false);
    if (!this.isRhythmPlaying || this.isRhythmPaused) return;
    this.pausedElapsed = this.getRhythmTime();
    this.isRhythmPaused = true;
    if (this.activeRhythmAudio && !this.activeRhythmAudio.paused) {
      this.activeRhythmAudio.pause();
    }
  }

  public resumeRhythmTrack(): void {
    if (!this.isRhythmPlaying || !this.isRhythmPaused) return;
    this.isRhythmPaused = false;
    if (this.ctx) {
      this.trackStartCtxTime = this.ctx.currentTime - this.pausedElapsed;
    } else {
      this.trackStartCtxTime = performance.now() / 1000 - this.pausedElapsed;
    }
    if (this.rhythmAudioStarted && this.activeRhythmAudio && this.pausedElapsed >= 0) {
      this.activeRhythmAudio.muted = this.muted;
      void this.activeRhythmAudio.play().catch(() => {});
    }
  }

  public stopRhythmTrack(): void {
    this.setHoldLoopActive(false);
    this.isRhythmPlaying = false;
    this.isRhythmPaused = false;
    this.activeChart = null;
    this.rhythmAudioStarted = false;
    if (this.startCheckTimer !== null) {
      window.clearInterval(this.startCheckTimer);
      this.startCheckTimer = null;
    }
    if (this.activeRhythmAudio) {
      this.activeRhythmAudio.pause();
      try {
        this.activeRhythmAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeRhythmAudio = null;
    }
  }

  private getRawClockTime(): number {
    if (this.ctx) {
      return this.ctx.currentTime - this.trackStartCtxTime;
    }
    return performance.now() / 1000 - this.trackStartCtxTime;
  }

  public getRhythmTime(): number {
    if (!this.isRhythmPlaying) return 0;
    if (this.isRhythmPaused) return this.pausedElapsed;
    const t = this.getRawClockTime();
    if (!this.rhythmAudioStarted && t >= 0) {
      this.syncRhythmAudioPlayback();
    }
    return t;
  }

  /** Allow deterministic simulation stepping in headless tests */
  public advanceRhythmClock(seconds: number): void {
    if (!this.isRhythmPlaying || this.isRhythmPaused) return;
    this.trackStartCtxTime -= seconds;
  }

  private playBufferSfx(kind: SfxType, gainLevel: number, playbackRate = 1.0, useHitBus = true): boolean {
    if (!this.ctx) return false;
    const targetBus = useHitBus ? this.hitSfxBus : this.sfxBus;
    if (!targetBus) return false;
    if (useHitBus && this.hitSfxVolume <= 0.0001) return false;
    const buf = this.sfxBuffers.get(kind);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;
    const g = this.ctx.createGain();
    g.gain.value = gainLevel;
    src.connect(g);
    g.connect(targetBus);
    src.start(this.ctx.currentTime);
    return true;
  }

  private synthClick(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const bufSize = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.25));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    noise.start(time);
  }

  private synthTone(
    freq: number,
    time: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    cutoff: number,
    endFreq?: number
  ): void {
    if (!this.ctx || !this.sfxBus) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, time + dur);
    }
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(time);
    osc.stop(time + dur + 0.015);
  }

  public playSfx(kind: SfxType): void {
    this.unlock();
    if (!this.ctx || !this.sfxBus || this.muted) return;
    const now = this.ctx.currentTime;

    switch (kind) {
      case 'perfect':
        this.triggerBgmDuck(0.84, 0.042);
        this.playBufferSfx('perfect', 1.0, 1.0, true);
        break;
      case 'great':
        this.triggerBgmDuck(0.87, 0.038);
        this.playBufferSfx('great', 0.92, 1.0, true);
        break;
      case 'good':
        this.triggerBgmDuck(0.90, 0.034);
        this.playBufferSfx('good', 0.82, 1.0, true);
        break;
      case 'flick':
        this.triggerBgmDuck(0.82, 0.055);
        this.playBufferSfx('flick', 1.04, 1.0, true);
        break;
      case 'hold':
        this.triggerBgmDuck(0.86, 0.045);
        this.playBufferSfx('hold', 0.94, 1.0, true);
        break;
      case 'holdTick':
        this.playBufferSfx('holdTick', 0.58, 1.0, true);
        break;
      case 'holdEnd':
        this.triggerBgmDuck(0.88, 0.04);
        this.playBufferSfx('holdEnd', 0.90, 1.0, true);
        break;
      case 'miss':
        if (this.hitSfxVolume > 0.0001) {
          this.playBufferSfx('miss', 0.72 * this.hitSfxVolume, 1.0, false);
        }
        break;
      case 'uiClick':
        this.synthClick(now, 2800, 0.018, 0.16);
        this.synthTone(720, now, 0.04, 'triangle', 0.14, 4200);
        break;
      case 'dialogue':
        this.synthTone(490 + Math.random() * 80, now, 0.026, 'sine', 0.06, 2400);
        break;
      case 'parryOk':
        this.playBufferSfx('perfect', 0.55, 1.0, false);
        this.synthTone(1174.66, now + 0.03, 0.11, 'sine', 0.2, 6800);
        break;
      case 'parryFail':
        this.playBufferSfx('miss', 0.55, 1.0, false);
        break;
      case 'victory':
        this.synthTone(523.25, now, 0.14, 'triangle', 0.24, 5200);
        this.synthTone(659.25, now + 0.09, 0.14, 'triangle', 0.24, 5200);
        this.synthTone(783.99, now + 0.18, 0.16, 'triangle', 0.26, 5800);
        this.synthTone(1046.5, now + 0.28, 0.28, 'triangle', 0.28, 6600);
        break;
    }
  }
}
