import { AudioEngine } from '../audio';
import { MiniGameResult } from '../types';

interface CircuitConfig {
  title: string;
  difficulty: 1 | 2;
  onHudUpdate: (progressText: string, timerText: string) => void;
  onFinish: (result: MiniGameResult) => void;
}

interface NodeCard {
  id: number;
  symbol: string;
  color: string;
  matched: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
}

const SYMBOLS = [
  { sym: '⚡', color: '#ffd15c' },
  { sym: '◈', color: '#38e8ff' },
  { sym: '✦', color: '#ff3e9d' },
  { sym: '❖', color: '#42ffb8' },
  { sym: '⬡', color: '#b47cff' },
  { sym: '✿', color: '#ff7052' },
];

export class CircuitMiniGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: AudioEngine;
  private config: CircuitConfig;

  private rafId: number | null = null;
  private lastTs = 0;
  private running = false;

  private viewW = 800;
  private viewH = 500;
  private dpr = 1;

  private cards: NodeCard[] = [];
  private selectedIdx: number | null = null;
  private matchedPairs = 0;
  private totalPairs = 6;
  private score = 0;
  private timeLeft = 26;
  private toastText = '點擊兩個相同符號的霓虹節點完成接線！';
  private toastColor = '#38e8ff';

  private onPointerDownBound: (e: PointerEvent) => void;
  private onResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, audio: AudioEngine, config: CircuitConfig) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('無法取得電路小遊戲繪圖環境');
    this.ctx = ctx;
    this.audio = audio;
    this.config = config;
    this.totalPairs = config.difficulty === 2 ? 6 : 6;
    this.timeLeft = config.difficulty === 2 ? 22 : 28;

    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onResizeBound = () => this.resize();
  }

  public start(): void {
    this.initCards();
    this.resize();
    this.running = true;
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('resize', this.onResizeBound);
    this.lastTs = performance.now();
    this.emitHud();
    this.loop(this.lastTs);
  }

  public destroy(): void {
    this.running = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('resize', this.onResizeBound);
  }

  private initCards(): void {
    const pool: Array<{ sym: string; color: string }> = [];
    for (let i = 0; i < this.totalPairs; i++) {
      const s = SYMBOLS[i % SYMBOLS.length];
      pool.push(s, s);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.cards = pool.map((item, idx) => ({
      id: idx,
      symbol: item.sym,
      color: item.color,
      matched: false,
      x: 0,
      y: 0,
      w: 80,
      h: 80,
    }));
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect() ?? { width: 800, height: 500 };
    this.viewW = Math.max(320, Math.floor(rect.width));
    this.viewH = Math.max(300, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);

    const cols = 4;
    const rows = 3;
    const gap = 14;
    const maxBoardW = Math.min(this.viewW - 40, 520);
    const maxBoardH = Math.min(this.viewH - 110, 360);
    const cellW = Math.floor((maxBoardW - gap * (cols - 1)) / cols);
    const cellH = Math.floor((maxBoardH - gap * (rows - 1)) / rows);
    const size = Math.max(54, Math.min(cellW, cellH));

    const totalW = cols * size + (cols - 1) * gap;
    const totalH = rows * size + (rows - 1) * gap;
    const startX = (this.viewW - totalW) * 0.5;
    const startY = (this.viewH - totalH) * 0.5 + 10;

    this.cards.forEach((c, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      c.x = startX + col * (size + gap);
      c.y = startY + row * (size + gap);
      c.w = size;
      c.h = size;
    });
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.running) return;
    this.audio.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const idx = this.cards.findIndex(
      (c) => !c.matched && px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h
    );
    if (idx === -1) return;

    if (this.selectedIdx === null) {
      this.selectedIdx = idx;
      this.audio.playSfx('uiClick');
      return;
    }

    if (this.selectedIdx === idx) {
      this.selectedIdx = null;
      return;
    }

    const first = this.cards[this.selectedIdx];
    const second = this.cards[idx];
    if (first.symbol === second.symbol) {
      first.matched = true;
      second.matched = true;
      this.matchedPairs++;
      this.score += 250;
      this.toastText = '迴路導通！能量穩定上升';
      this.toastColor = '#42ffb8';
      this.audio.playSfx('parryOk');
      this.selectedIdx = null;
      this.emitHud();
      if (this.matchedPairs >= this.totalPairs) {
        this.finish(true);
      }
    } else {
      this.toastText = '符號不符，請重新選擇節點！';
      this.toastColor = '#ff5268';
      this.audio.playSfx('parryFail');
      this.selectedIdx = null;
    }
  }

  private emitHud(): void {
    this.config.onHudUpdate(`${this.matchedPairs}/${this.totalPairs}`, `${Math.max(0, this.timeLeft).toFixed(1)}秒`);
  }

  private finish(cleared: boolean): void {
    this.running = false;
    this.destroy();
    const rank: MiniGameResult['rank'] = !cleared ? 'C' : this.timeLeft >= 12 ? 'S' : this.timeLeft >= 6 ? 'A' : 'B';
    if (cleared) this.audio.playSfx('victory');
    this.config.onFinish({
      title: this.config.title,
      cleared,
      score: this.score + Math.round(Math.max(0, this.timeLeft) * 35),
      hits: this.matchedPairs,
      total: this.totalPairs,
      rank,
    });
  }

  private loop = (ts: number): void => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.finish(false);
      return;
    }

    this.emitHud();
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    ctx.fillStyle = '#090d1f';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Status message
    ctx.fillStyle = this.toastColor;
    ctx.font = '700 17px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.toastText, this.viewW * 0.5, 36);

    for (let i = 0; i < this.cards.length; i++) {
      const c = this.cards[i];
      const isSel = this.selectedIdx === i;

      ctx.save();
      ctx.fillStyle = c.matched
        ? 'rgba(66, 255, 184, 0.14)'
        : isSel
          ? 'rgba(56, 232, 255, 0.28)'
          : 'rgba(18, 28, 58, 0.92)';
      ctx.strokeStyle = c.matched ? '#42ffb8' : isSel ? '#ffffff' : c.color;
      ctx.lineWidth = isSel ? 3.5 : 2;
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, c.w, c.h, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = c.matched ? 'rgba(66, 255, 184, 0.5)' : c.color;
      ctx.font = `700 ${Math.round(c.w * 0.44)}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.matched ? '✓' : c.symbol, c.x + c.w * 0.5, c.y + c.h * 0.52);
      ctx.restore();
    }

    ctx.restore();
  }
}
