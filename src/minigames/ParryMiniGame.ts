import { AudioEngine } from '../audio';
import { MiniGameResult } from '../types';

interface ParryConfig {
  title: string;
  difficulty: 1 | 2;
  reflexBonus: number;
  onHudUpdate: (progressText: string, timerText: string) => void;
  onFinish: (result: MiniGameResult) => void;
}

export class ParryMiniGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: AudioEngine;
  private config: ParryConfig;

  private rafId: number | null = null;
  private lastTs = 0;
  private running = false;

  private viewW = 800;
  private viewH = 500;
  private dpr = 1;

  private targetTotal: number;
  private hits = 0;
  private attempts = 0;
  private score = 0;
  private timeLeft = 22;

  // Current incoming spirit orb
  private orbX = 400;
  private orbY = 250;
  private ringRadius = 150;
  private coreRadius = 38;
  private shrinkSpeed = 125;
  private feedbackText = '等待金色光環貼近核心！';
  private feedbackColor = '#38e8ff';
  private feedbackTimer = 0;

  private onPointerDownBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, audio: AudioEngine, config: ParryConfig) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('無法取得小遊戲繪圖環境');
    this.ctx = ctx;
    this.audio = audio;
    this.config = config;
    this.targetTotal = config.difficulty === 2 ? 10 : 7;
    this.timeLeft = config.difficulty === 2 ? 22 : 24;
    this.shrinkSpeed = config.difficulty === 2 ? 168 : 122;

    this.onPointerDownBound = () => this.attemptParry();
    this.onKeyDownBound = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.attemptParry();
      }
    };
    this.onResizeBound = () => this.resize();
  }

  public start(): void {
    this.resize();
    this.spawnNextOrb();
    this.running = true;
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('resize', this.onResizeBound);
    this.lastTs = performance.now();
    this.emitHud();
    this.loop(this.lastTs);
  }

  public destroy(): void {
    this.running = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('resize', this.onResizeBound);
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect() ?? { width: 800, height: 500 };
    this.viewW = Math.max(320, Math.floor(rect.width));
    this.viewH = Math.max(300, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);
    this.orbX = this.viewW * 0.5;
    this.orbY = this.viewH * 0.5;
  }

  private spawnNextOrb(): void {
    const padX = Math.min(140, this.viewW * 0.22);
    const padY = Math.min(110, this.viewH * 0.24);
    this.orbX = padX + Math.random() * Math.max(40, this.viewW - padX * 2);
    this.orbY = padY + Math.random() * Math.max(40, this.viewH - padY * 2);
    this.ringRadius = 155 + Math.random() * 35;
  }

  private attemptParry(): void {
    if (!this.running) return;
    this.audio.unlock();
    const diff = Math.abs(this.ringRadius - this.coreRadius);
    const windowPx = 28 + this.config.reflexBonus * 4;

    this.attempts++;
    if (diff <= windowPx) {
      this.hits++;
      const perfect = diff <= windowPx * 0.45;
      this.score += perfect ? 300 : 180;
      this.feedbackText = perfect ? '完美格擋！' : '成功格擋！';
      this.feedbackColor = perfect ? '#ffd15c' : '#42ffb8';
      this.feedbackTimer = 0.65;
      this.audio.playSfx('parryOk');
      if (this.hits >= this.targetTotal) {
        this.finish(true);
        return;
      }
      this.spawnNextOrb();
    } else {
      this.feedbackText = this.ringRadius > this.coreRadius ? '太早了！再等一下' : '太慢了！';
      this.feedbackColor = '#ff5268';
      this.feedbackTimer = 0.55;
      this.audio.playSfx('parryFail');
      this.spawnNextOrb();
    }
    this.emitHud();
  }

  private emitHud(): void {
    this.config.onHudUpdate(`${this.hits}/${this.targetTotal}`, `${Math.max(0, this.timeLeft).toFixed(1)}秒`);
  }

  private finish(cleared: boolean): void {
    this.running = false;
    this.destroy();
    const rank: MiniGameResult['rank'] = !cleared
      ? 'C'
      : this.attempts <= this.targetTotal + 1
        ? 'S'
        : this.attempts <= this.targetTotal + 3
          ? 'A'
          : 'B';
    if (cleared) this.audio.playSfx('victory');
    this.config.onFinish({
      title: this.config.title,
      cleared,
      score: this.score + Math.round(this.timeLeft * 25),
      hits: this.hits,
      total: this.targetTotal,
      rank,
    });
  }

  private loop = (ts: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.finish(this.hits >= Math.ceil(this.targetTotal * 0.7));
      return;
    }

    this.ringRadius -= this.shrinkSpeed * dt;
    if (this.ringRadius < 8) {
      this.attempts++;
      this.feedbackText = '遭到衝擊！重新鎖定';
      this.feedbackColor = '#ff5268';
      this.feedbackTimer = 0.5;
      this.audio.playSfx('parryFail');
      this.spawnNextOrb();
    }

    if (this.feedbackTimer > 0) this.feedbackTimer -= dt;
    this.emitHud();
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#0a0e22';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Subtle shrine/cyber grid
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.viewW; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.viewH);
      ctx.stroke();
    }
    for (let y = 0; y < this.viewH; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.viewW, y);
      ctx.stroke();
    }

    const inWindow = Math.abs(this.ringRadius - this.coreRadius) <= 28 + this.config.reflexBonus * 4;

    // Target core
    ctx.fillStyle = inWindow ? 'rgba(255, 209, 92, 0.38)' : 'rgba(255, 62, 157, 0.28)';
    ctx.strokeStyle = inWindow ? '#ffd15c' : '#ff3e9d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(this.orbX, this.orbY, this.coreRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Shrinking parry ring
    ctx.strokeStyle = inWindow ? '#42ffb8' : '#38e8ff';
    ctx.lineWidth = inWindow ? 6 : 3.5;
    ctx.beginPath();
    ctx.arc(this.orbX, this.orbY, Math.max(4, this.ringRadius), 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(inWindow ? '就是現在！' : '集中', this.orbX, this.orbY + 5);

    if (this.feedbackTimer > 0) {
      ctx.fillStyle = this.feedbackColor;
      ctx.font = '700 24px "Noto Sans TC", sans-serif';
      ctx.fillText(this.feedbackText, this.viewW * 0.5, 48);
    }

    ctx.fillStyle = 'rgba(166, 180, 212, 0.9)';
    ctx.font = '700 14px "Noto Sans TC", sans-serif';
    ctx.fillText('點擊畫面任意處或按空白鍵進行格擋', this.viewW * 0.5, this.viewH - 22);

    ctx.restore();
  }
}
