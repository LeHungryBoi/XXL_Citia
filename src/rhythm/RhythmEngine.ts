import { AudioEngine } from '../audio';
import { ChartNote, JudgmentType, NoteType, RhythmResult, SongChart } from '../types';

interface RuntimeNote extends ChartNote {
  hitTime: number;
  endTime: number;
  pageIndex: number;
  state: 'pending' | 'holding' | 'hit' | 'missed';
  holdTickAccum: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingJudge {
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface ActivePointer {
  lane: number;
  startX: number;
  startY: number;
  flicked: boolean;
}

export interface RhythmConfig {
  chart: SongChart;
  hiSpeed: number;
  audioOffsetMs?: number;
  autoplay?: boolean;
  maxHp: number;
  scoreMult: number;
  feverMult: number;
  missDamage: number;
  onHudUpdate: (hud: {
    score: number;
    hp: number;
    maxHp: number;
    combo: number;
    fever: number;
  }) => void;
  onFinish: (result: RhythmResult) => void;
}

const LANE_COLORS = ['#38e8ff', '#ff4fa3', '#ffd15c', '#42ffb8'];
const LANE_KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
const LANE_KEY_LABELS = ['D', 'F', 'J', 'K'];
const BEATS_PER_PAGE = 8; // 2 measures of 4/4

const JUDGE_WINDOWS = {
  perfect: 0.052,
  great: 0.098,
  good: 0.145,
  miss: 0.175,
};

const JUDGE_TEXT: Record<JudgmentType, { label: string; color: string }> = {
  perfect: { label: '完美', color: '#ffd15c' },
  great: { label: '極佳', color: '#38e8ff' },
  good: { label: '良好', color: '#42ffb8' },
  miss: { label: '失誤', color: '#ff5268' },
};

export class RhythmEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: AudioEngine;
  private config: RhythmConfig;

  private notes: RuntimeNote[] = [];
  private particles: BurstParticle[] = [];
  private rings: ShockRing[] = [];
  private judges: FloatingJudge[] = [];

  private rafId: number | null = null;
  private lastFrameTs = 0;
  private running = false;
  private paused = false;
  private finished = false;
  private autoplay = false;
  private usedAutoplay = false;

  // Layout geometry (recomputed on resize)
  private viewW = 1280;
  private viewH = 640;
  private dpr = 1;
  private playfieldX = 0;
  private playfieldW = 520;
  private laneW = 130;
  private topWinY = 10;
  private topWinH = 310;
  private dividerY = 326;
  private botWinY = 348;
  private botWinH = 280;
  private judgeLineY = 576;

  // Gameplay state
  public score = 0;
  public combo = 0;
  public maxCombo = 0;
  public hp = 100;
  public fever = 0;
  private counts: Record<JudgmentType, number> = { perfect: 0, great: 0, good: 0, miss: 0 };
  private lanePressed = [false, false, false, false];
  private laneFlash = [0, 0, 0, 0];
  private activePointers = new Map<number, ActivePointer>();
  private prevGamepadButtons = [false, false, false, false];

  // Bound event listeners
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, audio: AudioEngine, config: RhythmConfig) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('無法取得 2D 繪圖環境');
    this.ctx = context;
    this.audio = audio;
    this.config = config;
    this.hp = config.maxHp;
    this.autoplay = Boolean(config.autoplay);
    this.usedAutoplay = this.autoplay;

    const secPerBeat = 60 / config.chart.bpm;
    this.notes = config.chart.notes.map((n) => ({
      ...n,
      hitTime: n.beat * secPerBeat,
      endTime: (n.endBeat ?? n.beat) * secPerBeat,
      pageIndex: Math.floor(n.beat / BEATS_PER_PAGE),
      state: 'pending',
      holdTickAccum: 0,
    }));

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onResizeBound = () => this.resize();
  }

  public start(): void {
    this.resize();
    this.attachEvents();
    this.running = true;
    this.paused = false;
    this.finished = false;
    this.audio.startRhythmTrack(this.config.chart, 1.5);
    this.emitHud();
    this.lastFrameTs = performance.now();
    this.loop(this.lastFrameTs);
  }

  public setHiSpeed(speed: number): void {
    this.config.hiSpeed = Math.max(1.0, Math.min(3.0, Math.round(speed * 100) / 100));
  }

  public setAudioOffsetMs(offsetMs: number): void {
    this.config.audioOffsetMs = Math.max(-120, Math.min(120, Math.round(offsetMs / 10) * 10));
  }

  public setAutoplay(enabled: boolean): void {
    this.autoplay = enabled;
    if (enabled) {
      this.usedAutoplay = true;
    } else {
      this.lanePressed = [false, false, false, false];
      this.syncHoldLoopAudio();
    }
  }

  public isAutoplay(): boolean {
    return this.autoplay;
  }

  public hasUsedAutoplay(): boolean {
    return this.usedAutoplay;
  }

  private getSongTime(): number {
    return this.audio.getRhythmTime() + (this.config.audioOffsetMs ?? 0) / 1000;
  }

  private syncHoldLoopAudio(): void {
    const hasActiveHold =
      this.running && !this.paused && !this.finished && this.notes.some((n) => n.state === 'holding');
    this.audio.setHoldLoopActive(hasActiveHold);
  }

  public pause(): void {
    if (!this.running || this.paused) return;
    this.paused = true;
    this.audio.setHoldLoopActive(false);
    this.audio.pauseRhythmTrack();
  }

  public resume(): void {
    if (!this.running || !this.paused) return;
    this.paused = false;
    this.audio.resumeRhythmTrack();
    this.syncHoldLoopAudio();
    this.lastFrameTs = performance.now();
  }

  public destroy(): void {
    this.running = false;
    this.audio.setHoldLoopActive(false);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.audio.stopRhythmTrack();
    this.detachEvents();
  }

  /** Deterministic step for window.game.sim(seconds) */
  public stepSim(seconds: number): void {
    if (!this.running || this.paused || this.finished) return;
    this.audio.advanceRhythmClock(seconds);
    this.update(seconds);
    this.render();
  }

  public triggerLaneInput(lane: number): void {
    if (!this.running || this.paused || this.finished) return;
    this.lanePressed[lane] = true;
    this.laneFlash[lane] = 1;
    this.tryHitLane(lane, null);
  }

  private attachEvents(): void {
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('resize', this.onResizeBound);
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
  }

  private detachEvents(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('resize', this.onResizeBound);
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight - 60 };
    this.viewW = Math.max(320, Math.floor(rect.width));
    this.viewH = Math.max(320, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);

    this.playfieldW = Math.min(Math.max(this.viewW * 0.62, 312), 560);
    if (this.viewW < 460) {
      this.playfieldW = this.viewW - 16;
    }
    this.playfieldX = (this.viewW - this.playfieldW) * 0.5;
    this.laneW = this.playfieldW / 4;

    const padTop = 12;
    const dividerH = 26;
    const padBot = 10;
    const usableH = this.viewH - padTop - dividerH - padBot;

    this.topWinY = padTop;
    this.topWinH = Math.floor(usableH * 0.54);
    this.dividerY = this.topWinY + this.topWinH;
    this.botWinY = this.dividerY + dividerH;
    this.botWinH = usableH - this.topWinH;
    this.judgeLineY = this.botWinY + this.botWinH * 0.78;
  }

  private laneCenterX(lane: number): number {
    return this.playfieldX + (lane + 0.5) * this.laneW;
  }

  /** Computes static Y coordinate inside the Top Window (bottom -> top) for a beat within a 2-measure page */
  private topNoteY(beatInPage: number): number {
    const margin = 24;
    const innerH = Math.max(40, this.topWinH - margin * 2);
    const frac = Math.max(0, Math.min(1, beatInPage / BEATS_PER_PAGE));
    return this.topWinY + this.topWinH - margin - frac * innerH;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.running || this.paused || this.finished || this.autoplay) return;
    if (e.repeat) return;

    const laneIdx = LANE_KEYS.indexOf(e.code);
    if (laneIdx !== -1) {
      e.preventDefault();
      this.lanePressed[laneIdx] = true;
      this.laneFlash[laneIdx] = 1;
      this.tryHitLane(laneIdx, null);
      return;
    }

    // Directional flick keys (ArrowLeft / ArrowRight / ArrowUp)
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'ArrowUp') {
      e.preventDefault();
      const dir: NoteType =
        e.code === 'ArrowLeft' ? 'flick_left' : e.code === 'ArrowRight' ? 'flick_right' : 'flick_up';
      this.tryHitDirectionalFlick(dir);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (this.autoplay) return;
    const laneIdx = LANE_KEYS.indexOf(e.code);
    if (laneIdx !== -1) {
      this.lanePressed[laneIdx] = false;
      this.releaseHoldInLane(laneIdx);
    }
  }

  private pointerToLane(clientX: number): number {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const rel = Math.floor((x - this.playfieldX) / this.laneW);
    return Math.max(0, Math.min(3, rel));
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.running || this.paused || this.finished) return;
    this.audio.unlock();
    if (this.autoplay) return;
    const lane = this.pointerToLane(e.clientX);
    this.activePointers.set(e.pointerId, {
      lane,
      startX: e.clientX,
      startY: e.clientY,
      flicked: false,
    });
    this.lanePressed[lane] = true;
    this.laneFlash[lane] = 1;
    this.tryHitLane(lane, null);
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.running || this.paused || this.finished || this.autoplay) return;
    const ptr = this.activePointers.get(e.pointerId);
    if (!ptr || ptr.flicked) return;

    const dx = e.clientX - ptr.startX;
    const dy = e.clientY - ptr.startY;
    const threshold = 22;

    if (Math.abs(dx) >= threshold || dy <= -threshold) {
      let dir: NoteType = 'flick_up';
      if (Math.abs(dx) > Math.abs(dy)) {
        dir = dx < 0 ? 'flick_left' : 'flick_right';
      } else if (dy < 0) {
        dir = 'flick_up';
      }
      ptr.flicked = true;
      this.laneFlash[ptr.lane] = 1;
      if (!this.tryHitLane(ptr.lane, dir)) {
        this.tryHitDirectionalFlick(dir);
      }
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.autoplay) return;
    const ptr = this.activePointers.get(e.pointerId);
    if (!ptr) return;
    this.activePointers.delete(e.pointerId);
    const stillHeld = Array.from(this.activePointers.values()).some((p) => p.lane === ptr.lane);
    if (!stillHeld) {
      this.lanePressed[ptr.lane] = false;
      this.releaseHoldInLane(ptr.lane);
    }
  }

  private pollGamepad(): void {
    if (this.autoplay) return;
    const pads = navigator.getGamepads?.();
    if (!pads) return;
    const pad = pads[0];
    if (!pad) return;
    const mapping = [14, 15, 2, 1]; // Left, Right, X, B
    for (let lane = 0; lane < 4; lane++) {
      const pressed = Boolean(pad.buttons[mapping[lane]]?.pressed);
      if (pressed && !this.prevGamepadButtons[lane]) {
        this.lanePressed[lane] = true;
        this.laneFlash[lane] = 1;
        this.tryHitLane(lane, null);
      } else if (!pressed && this.prevGamepadButtons[lane]) {
        this.lanePressed[lane] = false;
        this.releaseHoldInLane(lane);
      }
      this.prevGamepadButtons[lane] = pressed;
    }
  }

  private tryHitDirectionalFlick(dir: NoteType): boolean {
    const songTime = this.getSongTime();
    let best: RuntimeNote | null = null;
    let bestDelta = Infinity;
    for (const n of this.notes) {
      if (n.state !== 'pending' || n.type !== dir) continue;
      const delta = Math.abs(n.hitTime - songTime);
      if (delta <= JUDGE_WINDOWS.good && delta < bestDelta) {
        best = n;
        bestDelta = delta;
      }
    }
    if (best) {
      this.laneFlash[best.lane] = 1;
      this.resolveNoteHit(best, bestDelta, true);
      return true;
    }
    return false;
  }

  private tryHitLane(lane: number, flickDir: NoteType | null): boolean {
    const songTime = this.getSongTime();
    let best: RuntimeNote | null = null;
    let bestDelta = Infinity;

    for (const n of this.notes) {
      if (n.state !== 'pending' || n.lane !== lane) continue;
      if (flickDir && n.type !== flickDir) continue;
      const delta = Math.abs(n.hitTime - songTime);
      if (delta <= JUDGE_WINDOWS.good && delta < bestDelta) {
        best = n;
        bestDelta = delta;
      }
    }

    if (!best) return false;

    const isFlickNote = best.type !== 'tap' && best.type !== 'hold';
    // Allow direct tap on flick note as "good", or matching swipe/arrow as full perfect/great!
    if (isFlickNote && flickDir === null) {
      this.resolveNoteHit(best, Math.max(bestDelta, JUDGE_WINDOWS.great + 0.01), true);
      return true;
    }

    if (best.type === 'hold') {
      best.state = 'holding';
      best.holdTickAccum = 0;
      this.applyJudgment(best, bestDelta, false, 'hold');
      this.syncHoldLoopAudio();
      return true;
    }

    this.resolveNoteHit(best, bestDelta, isFlickNote);
    return true;
  }

  private releaseHoldInLane(lane: number): void {
    const songTime = this.getSongTime();
    let changed = false;
    for (const n of this.notes) {
      if (n.state === 'holding' && n.lane === lane) {
        changed = true;
        if (songTime >= n.endTime - 0.16) {
          n.state = 'hit';
          this.applyJudgment(n, 0.03, false, 'holdEnd', true);
        } else {
          n.state = 'missed';
          this.applyMiss(n);
        }
      }
    }
    if (changed) {
      this.syncHoldLoopAudio();
    }
  }

  private resolveNoteHit(note: RuntimeNote, absDelta: number, isFlick: boolean): void {
    note.state = 'hit';
    this.applyJudgment(note, absDelta, isFlick);
  }

  private applyJudgment(
    note: RuntimeNote,
    absDelta: number,
    isFlick: boolean,
    sfxOverride?: 'hold' | 'holdEnd',
    useEndBeat = false
  ): void {
    let judge: JudgmentType = 'good';
    let basePts = 180;
    if (absDelta <= JUDGE_WINDOWS.perfect) {
      judge = 'perfect';
      basePts = 350;
    } else if (absDelta <= JUDGE_WINDOWS.great) {
      judge = 'great';
      basePts = 260;
    }

    this.counts[judge]++;
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const comboBonus = 1 + Math.min(this.combo, 60) * 0.012;
    const feverBonus = this.fever >= 100 ? 1.25 : 1.0;
    this.score += Math.round(basePts * comboBonus * feverBonus * this.config.scoreMult);

    this.fever = Math.min(100, this.fever + (judge === 'perfect' ? 4.5 : 2.5) * this.config.feverMult);
    this.hp = Math.min(this.config.maxHp, this.hp + (judge === 'perfect' ? 1.2 : 0.4));

    if (sfxOverride) {
      this.audio.playSfx(sfxOverride);
    } else {
      this.audio.playSfx(isFlick ? 'flick' : judge);
    }

    // Dual-window synchronized visual hit bursts!
    const x = this.laneCenterX(note.lane);
    const color = isFlick ? '#ff4fa3' : JUDGE_TEXT[judge].color;
    const targetBeat = useEndBeat && note.endBeat !== undefined ? note.endBeat : note.beat;
    const targetPage = Math.floor(targetBeat / BEATS_PER_PAGE);
    const beatInPage = targetBeat - targetPage * BEATS_PER_PAGE;
    const topY = this.topNoteY(beatInPage);
    this.spawnBurst(x, topY, color);
    this.spawnBurst(x, this.judgeLineY, color);

    this.judges.push({
      text: JUDGE_TEXT[judge].label,
      color: JUDGE_TEXT[judge].color,
      life: 0.45,
      maxLife: 0.45,
    });
    this.emitHud();
  }

  private applyMiss(note: RuntimeNote): void {
    this.counts.miss++;
    this.combo = 0;
    this.fever = Math.max(0, this.fever - 12);
    this.hp = Math.max(0, this.hp - this.config.missDamage);
    this.audio.playSfx('miss');

    this.judges.push({
      text: JUDGE_TEXT.miss.label,
      color: JUDGE_TEXT.miss.color,
      life: 0.48,
      maxLife: 0.48,
    });

    const x = this.laneCenterX(note.lane);
    this.spawnBurst(x, this.judgeLineY, '#ff5268', 6);
    this.emitHud();

    if (this.hp <= 0) {
      this.finishSong(false);
    }
  }

  private spawnBurst(x: number, y: number, color: string, count = 12): void {
    this.rings.push({
      x,
      y,
      radius: 10,
      maxRadius: 44,
      life: 0.28,
      maxLife: 0.28,
      color,
    });
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 70 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.32 + Math.random() * 0.14,
        maxLife: 0.46,
        color,
        size: 3 + Math.random() * 3,
      });
    }
  }

  private emitHud(): void {
    this.config.onHudUpdate({
      score: this.score,
      hp: Math.ceil(this.hp),
      maxHp: this.config.maxHp,
      combo: this.combo,
      fever: Math.round(this.fever),
    });
  }

  private finishSong(cleared: boolean): void {
    if (this.finished) return;
    this.finished = true;
    this.running = false;
    this.audio.setHoldLoopActive(false);
    this.audio.stopRhythmTrack();

    const total = this.counts.perfect + this.counts.great + this.counts.good + this.counts.miss;
    const weighted = this.counts.perfect * 1 + this.counts.great * 0.75 + this.counts.good * 0.45;
    const accuracy = total > 0 ? Math.round((weighted / total) * 1000) / 10 : 100;

    let rank: RhythmResult['rank'] = 'D';
    if (cleared) {
      if (accuracy >= 92) rank = 'S';
      else if (accuracy >= 82) rank = 'A';
      else if (accuracy >= 70) rank = 'B';
      else rank = 'C';
      this.audio.playSfx('victory');
    }

    this.config.onFinish({
      songId: this.config.chart.id,
      songTitle: this.config.chart.title,
      difficulty: this.config.chart.difficulty,
      difficultyLevel: this.config.chart.difficultyLevel,
      difficultyLabel: this.config.chart.difficultyLabel,
      cleared,
      autoplay: this.usedAutoplay,
      score: this.score,
      maxCombo: this.maxCombo,
      perfect: this.counts.perfect,
      great: this.counts.great,
      good: this.counts.good,
      miss: this.counts.miss,
      accuracy,
      rank,
    });
  }

  private loop = (ts: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;

    if (!this.paused && !this.finished) {
      this.pollGamepad();
      this.update(dt);
    }
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    const songTime = this.getSongTime();
    const secPerBeat = 60 / this.config.chart.bpm;
    const songDuration = this.config.chart.totalBeats * secPerBeat + 1.2;

    // Update lane glow decays
    for (let i = 0; i < 4; i++) {
      this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt * 5.2);
    }

    if (this.autoplay) {
      // Reset lanePressed and re-apply for any actively held notes
      this.lanePressed[0] = false;
      this.lanePressed[1] = false;
      this.lanePressed[2] = false;
      this.lanePressed[3] = false;
    }

    // Check Autoplay hits, misses & active holds
    for (const n of this.notes) {
      if (this.autoplay && n.state === 'pending' && songTime >= n.hitTime) {
        this.laneFlash[n.lane] = 1;
        if (n.type === 'hold') {
          n.state = 'holding';
          n.holdTickAccum = 0;
          this.lanePressed[n.lane] = true;
          this.applyJudgment(n, 0, false, 'hold');
        } else {
          const isFlick = n.type !== 'tap';
          this.resolveNoteHit(n, 0, isFlick);
        }
      } else if (!this.autoplay && n.state === 'pending' && songTime - n.hitTime > JUDGE_WINDOWS.miss) {
        n.state = 'missed';
        this.applyMiss(n);
        if (this.finished) return;
      } else if (n.state === 'holding') {
        if (this.autoplay) {
          this.lanePressed[n.lane] = true;
        }
        n.holdTickAccum += dt;
        if (n.holdTickAccum >= 0.14) {
          n.holdTickAccum = 0;
          this.score += Math.round(45 * this.config.scoreMult);
          const x = this.laneCenterX(n.lane);
          this.spawnBurst(x, this.judgeLineY, LANE_COLORS[n.lane], 4);
          this.emitHud();
        }
        if (songTime >= n.endTime) {
          n.state = 'hit';
          this.laneFlash[n.lane] = 1;
          if (this.autoplay) {
            this.lanePressed[n.lane] = false;
          }
          this.applyJudgment(n, 0, false, 'holdEnd', true);
        }
      }
    }

    this.syncHoldLoopAudio();

    // Update particles & rings
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 10 + (r.maxRadius - 10) * t;
      if (r.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.judges.length - 1; i >= 0; i--) {
      this.judges[i].life -= dt;
      if (this.judges[i].life <= 0) this.judges.splice(i, 1);
    }

    if (songTime >= songDuration) {
      this.finishSong(true);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Clear canvas with deep cyberpunk gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.viewH);
    bgGrad.addColorStop(0, '#090d1f');
    bgGrad.addColorStop(0.54, '#11142d');
    bgGrad.addColorStop(1, '#080b19');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const songTime = this.getSongTime();
    const secPerBeat = 60 / this.config.chart.bpm;
    const currentBeat = songTime / secPerBeat;
    const currentPage = Math.max(0, Math.floor(Math.max(0, currentBeat) / BEATS_PER_PAGE));
    const pageBeatOffset = currentBeat >= 0 ? currentBeat - currentPage * BEATS_PER_PAGE : 0;
    const pageProgress = Math.max(0, Math.min(1, pageBeatOffset / BEATS_PER_PAGE));

    this.drawPlayfieldColumns(ctx);
    this.drawTopWiperWindow(ctx, songTime, currentBeat, currentPage, pageProgress, secPerBeat);
    this.drawCenterDivider(ctx, currentPage);
    this.drawBottomFallingHighway(ctx, songTime, secPerBeat);
    this.drawEffectsAndCombo(ctx, songTime);

    ctx.restore();
  }

  private drawPlayfieldColumns(ctx: CanvasRenderingContext2D): void {
    // Shared 4-lane backdrop across BOTH top and bottom windows
    for (let i = 0; i < 4; i++) {
      const lx = this.playfieldX + i * this.laneW;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(18, 28, 58, 0.56)' : 'rgba(13, 20, 44, 0.56)';
      ctx.fillRect(lx, this.topWinY, this.laneW, this.topWinH);
      ctx.fillRect(lx, this.botWinY, this.laneW, this.botWinH);

      // Press highlight on bottom lane
      if (this.lanePressed[i] || this.laneFlash[i] > 0.01) {
        const alpha = Math.max(this.lanePressed[i] ? 0.24 : 0, this.laneFlash[i] * 0.34);
        const grad = ctx.createLinearGradient(0, this.botWinY, 0, this.botWinY + this.botWinH);
        grad.addColorStop(0, 'rgba(56, 232, 255, 0)');
        grad.addColorStop(1, this.hexToRgba(LANE_COLORS[i], alpha));
        ctx.fillStyle = grad;
        ctx.fillRect(lx, this.botWinY, this.laneW, this.botWinH);
      }

      // Vertical lane divider line
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx, this.topWinY);
      ctx.lineTo(lx, this.botWinY + this.botWinH);
      ctx.stroke();
    }

    // Outer neon border
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(this.playfieldX, this.topWinY, this.playfieldW, this.topWinH);
    ctx.strokeRect(this.playfieldX, this.botWinY, this.playfieldW, this.botWinH);
  }

  /**
   * TOP WINDOW: Static Paginated Lookahead (Bottom-to-Top Wiper)
   * - Discrete 2-measure (8-beat) pages
   * - Stationary notes with shrinking approach rings
   * - Pre-spawns next page notes smoothly once wiper passes 65%
   */
  private drawTopWiperWindow(
    ctx: CanvasRenderingContext2D,
    songTime: number,
    currentBeat: number,
    currentPage: number,
    pageProgress: number,
    secPerBeat: number
  ): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.playfieldX, this.topWinY, this.playfieldW, this.topWinH);
    ctx.clip();

    // Measure grid lines (8 beats)
    for (let b = 0; b <= BEATS_PER_PAGE; b += 2) {
      const y = this.topNoteY(b);
      ctx.strokeStyle = b === 4 ? 'rgba(255, 62, 157, 0.32)' : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = b === 4 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(this.playfieldX, y);
      ctx.lineTo(this.playfieldX + this.playfieldW, y);
      ctx.stroke();
    }

    // Pre-spawn upcoming page (page + 1) when wiper passes 65%
    const showNextPage = currentBeat >= 0 && pageProgress >= 0.65;
    const nextPageAlpha = showNextPage ? Math.min(0.68, ((pageProgress - 0.65) / 0.35) * 0.68) : 0;
    const nextPageScale = showNextPage ? 0.55 + ((pageProgress - 0.65) / 0.35) * 0.45 : 0.55;

    // Draw simultaneous chord connector lines on current/next page for instant double readability
    const topChordGroups = new Map<number, { minX: number; maxX: number; y: number; alpha: number }>();
    for (const n of this.notes) {
      if (n.state === 'hit' || n.state === 'missed') continue;
      const isCurrentPage = n.pageIndex === currentPage;
      const isNextPage = showNextPage && n.pageIndex === currentPage + 1;
      if (!isCurrentPage && !isNextPage) continue;
      const x = this.laneCenterX(n.lane);
      const localBeat = n.beat - n.pageIndex * BEATS_PER_PAGE;
      const y = this.topNoteY(localBeat);
      const alpha = isCurrentPage ? 0.85 : nextPageAlpha * 0.7;
      const g = topChordGroups.get(n.beat);
      if (!g) {
        topChordGroups.set(n.beat, { minX: x, maxX: x, y, alpha });
      } else {
        g.minX = Math.min(g.minX, x);
        g.maxX = Math.max(g.maxX, x);
      }
    }
    topChordGroups.forEach((g) => {
      if (g.maxX - g.minX < 2) return;
      ctx.save();
      ctx.globalAlpha = g.alpha;
      ctx.strokeStyle = '#ffd15c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(g.minX, g.y);
      ctx.lineTo(g.maxX, g.y);
      ctx.stroke();
      ctx.restore();
    });

    for (const n of this.notes) {
      if (n.state === 'hit' || n.state === 'missed') continue;

      const isCurrentPage = n.pageIndex === currentPage;
      const isNextPage = showNextPage && n.pageIndex === currentPage + 1;
      if (!isCurrentPage && !isNextPage) continue;

      const x = this.laneCenterX(n.lane);
      const localBeat = n.beat - n.pageIndex * BEATS_PER_PAGE;
      const y = this.topNoteY(localBeat);
      const alpha = isCurrentPage ? 1.0 : nextPageAlpha;
      const scale = isCurrentPage ? 1.0 : nextPageScale;
      const color = LANE_COLORS[n.lane];

      ctx.save();
      ctx.globalAlpha = alpha;

      // Static Hold Bar (clamped to page bounds)
      if (n.type === 'hold' && n.endBeat !== undefined) {
        const endLocalBeat = Math.min(BEATS_PER_PAGE, n.endBeat - n.pageIndex * BEATS_PER_PAGE);
        const endY = this.topNoteY(endLocalBeat);
        const barW = Math.min(24, this.laneW * 0.22) * scale;
        ctx.fillStyle = this.hexToRgba(color, 0.38);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.fillRect(x - barW * 0.5, endY, barW, Math.max(4, y - endY));
        ctx.strokeRect(x - barW * 0.5, endY, barW, Math.max(4, y - endY));
      }

      // Shrinking approach indicator on current page (matches note shape: circle for tap/hold, directional chevron for flick)
      const isFlick = this.isFlickType(n.type);
      const baseGlyphR = isFlick ? 14.5 : 13.5;
      if (isCurrentPage) {
        const timeToHit = n.hitTime - songTime;
        const approachWindow = secPerBeat * 2.5;
        if (timeToHit > -0.08 && timeToHit < approachWindow) {
          const ratio = Math.max(0, timeToHit / approachWindow);
          if (isFlick) {
            const approachScale = 1 + ratio * 1.15;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(this.getFlickAngle(n.type));
            ctx.scale(approachScale, approachScale);
            ctx.strokeStyle = this.hexToRgba('#ffd15c', 0.94 * (1 - ratio * 0.42));
            ctx.lineWidth = 2.4 / approachScale;
            ctx.lineJoin = 'round';
            this.traceCenteredFlickPath(ctx, baseGlyphR);
            ctx.stroke();
            ctx.restore();
          } else {
            const ringR = 14 + ratio * 26;
            ctx.strokeStyle = this.hexToRgba(color, 0.85 * (1 - ratio * 0.5));
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.arc(x, y, ringR, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      this.drawNoteGlyph(ctx, x, y, n.type, color, baseGlyphR * scale);
      ctx.restore();
    }

    // Bottom-to-top horizontal wiper scanline
    const wiperY = this.topNoteY(pageProgress * BEATS_PER_PAGE);
    const glow = ctx.createLinearGradient(0, wiperY - 12, 0, wiperY + 12);
    glow.addColorStop(0, 'rgba(56, 232, 255, 0)');
    glow.addColorStop(0.5, 'rgba(56, 232, 255, 0.45)');
    glow.addColorStop(1, 'rgba(56, 232, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(this.playfieldX, wiperY - 12, this.playfieldW, 24);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(this.playfieldX, wiperY);
    ctx.lineTo(this.playfieldX + this.playfieldW, wiperY);
    ctx.stroke();

    // Top window tag
    ctx.fillStyle = 'rgba(9, 13, 28, 0.78)';
    ctx.fillRect(this.playfieldX + 6, this.topWinY + 6, 176, 22);
    ctx.fillStyle = '#38e8ff';
    ctx.font = '700 12px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`預視掃描視窗 · 第 ${currentPage + 1} 頁`, this.playfieldX + 12, this.topWinY + 21);

    // Diegetic AUTOPLAY badge when active
    if (this.autoplay) {
      const badgeW = 104;
      const badgeH = 22;
      const bx = this.playfieldX + this.playfieldW - badgeW - 6;
      const by = this.topWinY + 6;
      ctx.fillStyle = 'rgba(255, 209, 92, 0.22)';
      ctx.strokeStyle = '#ffd15c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, badgeW, badgeH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffd15c';
      ctx.font = '700 12px "ChakraPetch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ AUTOPLAY', bx + badgeW * 0.5, by + 15);
    }

    ctx.restore();
  }

  private drawCenterDivider(ctx: CanvasRenderingContext2D, currentPage: number): void {
    const h = this.botWinY - this.dividerY;
    const grad = ctx.createLinearGradient(this.playfieldX, 0, this.playfieldX + this.playfieldW, 0);
    grad.addColorStop(0, 'rgba(56, 232, 255, 0.18)');
    grad.addColorStop(0.5, 'rgba(255, 62, 157, 0.36)');
    grad.addColorStop(1, 'rgba(56, 232, 255, 0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(this.playfieldX, this.dividerY, this.playfieldW, h);

    ctx.fillStyle = '#f4f7ff';
    ctx.font = '700 12px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `▲ 靜態分頁預視（第 ${currentPage + 1} 頁）  |  ▼ 下落判定軌道（D / F / J / K 或觸控）`,
      this.playfieldX + this.playfieldW * 0.5,
      this.dividerY + h * 0.68
    );
  }

  /**
   * BOTTOM WINDOW: Tactile Alignment Highway (Falling Lanes)
   * - Notes within active lookahead travelTime fall top-to-bottom toward fixed judgment line
   */
  private drawBottomFallingHighway(ctx: CanvasRenderingContext2D, songTime: number, _secPerBeat: number): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.playfieldX, this.botWinY, this.playfieldW, this.botWinH);
    ctx.clip();

    const travelTime = 1.65 / this.config.hiSpeed;
    const fallDist = this.judgeLineY - this.botWinY;

    // Judgment line glow
    ctx.strokeStyle = '#ff3e9d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(this.playfieldX, this.judgeLineY);
    ctx.lineTo(this.playfieldX + this.playfieldW, this.judgeLineY);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(this.playfieldX, this.judgeLineY);
    ctx.lineTo(this.playfieldX + this.playfieldW, this.judgeLineY);
    ctx.stroke();

    // Receptors & keycap badges on each lane
    for (let i = 0; i < 4; i++) {
      const cx = this.laneCenterX(i);
      const col = LANE_COLORS[i];
      ctx.fillStyle = this.lanePressed[i] ? this.hexToRgba(col, 0.48) : 'rgba(10, 16, 36, 0.85)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - this.laneW * 0.36, this.judgeLineY - 12, this.laneW * 0.72, 24, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 14px "ChakraPetch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(LANE_KEY_LABELS[i], cx, this.judgeLineY + 34);
    }

    // Draw simultaneous chord connector bars on bottom falling highway
    const botChordGroups = new Map<number, { minX: number; maxX: number; y: number }>();
    for (const n of this.notes) {
      if (n.state !== 'pending') continue;
      const dtHead = n.hitTime - songTime;
      if (dtHead > travelTime || dtHead < -0.18) continue;
      const x = this.laneCenterX(n.lane);
      const y = this.judgeLineY - (dtHead / travelTime) * fallDist;
      const g = botChordGroups.get(n.beat);
      if (!g) {
        botChordGroups.set(n.beat, { minX: x, maxX: x, y });
      } else {
        g.minX = Math.min(g.minX, x);
        g.maxX = Math.max(g.maxX, x);
      }
    }
    botChordGroups.forEach((g) => {
      if (g.maxX - g.minX < 2) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 209, 92, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(g.minX, g.y);
      ctx.lineTo(g.maxX, g.y);
      ctx.stroke();
      ctx.restore();
    });

    // Falling notes
    for (const n of this.notes) {
      if (n.state === 'hit' || n.state === 'missed') continue;

      const dtHead = n.hitTime - songTime;
      const dtTail = n.endTime - songTime;
      if (dtHead > travelTime || dtTail < -0.22) continue;

      const x = this.laneCenterX(n.lane);
      const headY = this.judgeLineY - (dtHead / travelTime) * fallDist;
      const color = LANE_COLORS[n.lane];

      if (n.type === 'hold') {
        const tailY = this.judgeLineY - (dtTail / travelTime) * fallDist;
        const clampedHeadY = n.state === 'holding' ? this.judgeLineY : headY;
        const barW = Math.min(32, this.laneW * 0.32);
        ctx.fillStyle = this.hexToRgba(color, 0.45);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.fillRect(x - barW * 0.5, tailY, barW, Math.max(4, clampedHeadY - tailY));
        ctx.strokeRect(x - barW * 0.5, tailY, barW, Math.max(4, clampedHeadY - tailY));
      }

      if (n.state === 'pending') {
        if (n.type === 'tap' || n.type === 'hold') {
          // Crisp tactile falling bar
          const w = this.laneW * 0.68;
          ctx.fillStyle = color;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(x - w * 0.5, headY - 8, w, 16, 5);
          ctx.fill();
          ctx.stroke();
        } else {
          this.drawNoteGlyph(ctx, x, headY, n.type, color, 16.5);
        }
      }
    }

    ctx.restore();
  }

  private isFlickType(type: NoteType): boolean {
    return type === 'flick_left' || type === 'flick_right' || type === 'flick_up';
  }

  private getFlickAngle(type: NoteType): number {
    if (type === 'flick_left') return -Math.PI * 0.5;
    if (type === 'flick_right') return Math.PI * 0.5;
    return 0; // flick_up points straight up (0, -1)
  }

  /**
   * Traces a bold directional swept chevron-arrowhead silhouette centered
   * symmetrically on local origin (0, 0) so uniform ctx.scale() converges
   * every edge, tip, and back wing corner at the exact same rate.
   */
  private traceCenteredFlickPath(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 1.15, r * 1.05);
    ctx.lineTo(0, r * 0.45);
    ctx.lineTo(-r * 1.15, r * 1.05);
    ctx.closePath();
  }

  private drawNoteGlyph(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    type: NoteType,
    color: string,
    r: number
  ): void {
    if (type === 'tap' || type === 'hold') {
      ctx.fillStyle = this.hexToRgba(color, 0.88);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Directional Flick: bold swept chevron-arrowhead silhouette centered on (0, 0)
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.getFlickAngle(type));

    // Gradient from bright neon tip to vibrant magenta wings
    const grad = ctx.createLinearGradient(0, -r * 1.15, 0, r * 1.05);
    grad.addColorStop(0, '#ff77c8');
    grad.addColorStop(0.45, '#ff2e93');
    grad.addColorStop(1, '#c9126a');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#ffd15c';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    this.traceCenteredFlickPath(ctx, r);
    ctx.fill();
    ctx.stroke();

    // Crisp high-contrast white inner chevron ridge reinforcing the exact flick direction
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2.0, r * 0.16);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, r * 0.36);
    ctx.lineTo(0, -r * 0.52);
    ctx.lineTo(r * 0.52, r * 0.36);
    ctx.stroke();

    ctx.restore();
  }

  private drawEffectsAndCombo(ctx: CanvasRenderingContext2D, songTime: number): void {
    // Shockwave rings
    for (const r of this.rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Hit burst particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Lead-in countdown
    if (songTime < 0) {
      const count = Math.ceil(-songTime);
      ctx.fillStyle = 'rgba(9, 13, 28, 0.72)';
      ctx.fillRect(this.playfieldX, this.botWinY + 26, this.playfieldW, 56);
      ctx.fillStyle = '#ffd15c';
      ctx.font = '700 28px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`準備同步… ${count}`, this.playfieldX + this.playfieldW * 0.5, this.botWinY + 64);
    }

    // Combo & Judgment banner (side on desktop, top-center on narrow mobile)
    const showSide = this.viewW - this.playfieldW >= 240;
    const cx = showSide ? this.playfieldX + this.playfieldW + 100 : this.playfieldX + this.playfieldW * 0.5;
    const cy = showSide ? this.dividerY : this.botWinY + 42;

    if (this.combo >= 2) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd15c';
      ctx.font = '700 38px "ChakraPetch", sans-serif';
      ctx.fillText(String(this.combo), cx, cy);
      ctx.fillStyle = '#38e8ff';
      ctx.font = '700 14px "Noto Sans TC", sans-serif';
      ctx.fillText('連擊', cx, cy + 18);
      ctx.restore();
    }

    const latest = this.judges[this.judges.length - 1];
    if (latest) {
      ctx.save();
      const alpha = Math.min(1, (latest.life / latest.maxLife) * 1.6);
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.fillStyle = latest.color;
      ctx.font = '700 26px "Noto Sans TC", sans-serif';
      ctx.fillText(latest.text, cx, cy - 44);
      ctx.restore();
    }
  }

  private hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
}
