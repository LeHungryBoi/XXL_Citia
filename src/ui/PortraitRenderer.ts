import { CharacterId } from '../types';

export interface PortraitDrawOptions {
  characterId?: CharacterId;
  speakerName?: string;
  closeUp?: boolean;
  flipX?: boolean;
}

const CHAR_PALETTES: Record<string, { primary: string; accent: string; bg: string }> = {
  raiga: { primary: '#38e8ff', accent: '#ff3e9d', bg: '#101d3c' },
  tetsuo: { primary: '#ffb84d', accent: '#38e8ff', bg: '#261a14' },
  goro: { primary: '#ff5252', accent: '#ffd15c', bg: '#2c1220' },
  kurokiba: { primary: '#d946ef', accent: '#38e8ff', bg: '#1a1033' },
  narrator: { primary: '#8ea4d2', accent: '#38e8ff', bg: '#11162c' },
};

const pendingRedraws = new WeakMap<HTMLCanvasElement, () => void>();

/**
 * Looks up a pre-declared static <img> inside #asset-bank so that any
 * preview/hosting asset rewriter's resolved URL is always used.
 */
export function getAssetImage(logicalPath: string): HTMLImageElement | null {
  const bank = document.getElementById('asset-bank');
  if (!bank) return null;
  const imgs = bank.querySelectorAll<HTMLImageElement>('img[data-asset]');
  for (let i = 0; i < imgs.length; i++) {
    if (imgs[i].dataset.asset === logicalPath) {
      return imgs[i];
    }
  }
  return null;
}

export function getResolvedAssetUrl(logicalPath: string): string {
  const img = getAssetImage(logicalPath);
  if (img) {
    return img.currentSrc || img.src || logicalPath;
  }
  return logicalPath;
}

function drawFallbackPortrait(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  options?: PortraitDrawOptions
): void {
  const id = options?.characterId ?? 'raiga';
  const pal = CHAR_PALETTES[id] ?? CHAR_PALETTES.raiga;
  const cx = w * 0.5;

  ctx.save();
  const aura = ctx.createRadialGradient(cx, h * 0.48, w * 0.08, cx, h * 0.52, w * 0.46);
  aura.addColorStop(0, `${pal.primary}55`);
  aura.addColorStop(0.6, `${pal.accent}22`);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  // Broad muscular bara torso silhouette
  ctx.fillStyle = pal.bg;
  ctx.strokeStyle = pal.primary;
  ctx.lineWidth = Math.max(2, w * 0.008);
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.42, h);
  ctx.quadraticCurveTo(cx - w * 0.38, h * 0.52, cx - w * 0.14, h * 0.48);
  ctx.lineTo(cx + w * 0.14, h * 0.48);
  ctx.quadraticCurveTo(cx + w * 0.38, h * 0.52, cx + w * 0.42, h);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, h * 0.3, w * 0.15, 0, Math.PI * 2);
  ctx.fillStyle = '#182342';
  ctx.fill();
  ctx.strokeStyle = pal.accent;
  ctx.stroke();

  if (options?.speakerName) {
    ctx.font = `700 ${Math.round(Math.max(14, w * 0.065))}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4f7ff';
    ctx.fillText(options.speakerName, cx, h * 0.84);
  }
  ctx.restore();
}

function getSourceCrop(
  img: HTMLImageElement,
  expr: number,
  singleFrame: boolean,
  closeUp?: boolean
): { sx: number; sy: number; sw: number; sh: number } {
  const isSheet = !singleFrame && img.naturalWidth >= img.naturalHeight * 2.5;
  const frameW = isSheet ? img.naturalWidth / 4 : img.naturalWidth;
  const frameH = img.naturalHeight;
  const clampedExpr = isSheet ? Math.max(0, Math.min(3, Math.floor(expr))) : 0;

  const baseX = clampedExpr * frameW;

  if (closeUp) {
    return {
      sx: baseX + frameW * 0.14,
      sy: frameH * 0.02,
      sw: frameW * 0.72,
      sh: frameH * 0.56,
    };
  }

  return {
    sx: baseX,
    sy: 0,
    sw: frameW,
    sh: frameH,
  };
}

/**
 * Renders a character portrait (either a 4-frame horizontal expression sheet or
 * a single-frame outfit sprite) onto a canvas, anchored bottom-center so the
 * character's head is never clipped at any viewport aspect ratio.
 */
export function drawPortraitToCanvas(
  canvas: HTMLCanvasElement,
  logicalPath: string,
  expr: number,
  singleFrame: boolean,
  options?: PortraitDrawOptions
): void {
  const render = () => {
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 16 ? rect.width : canvas.width || 360;
    const cssH = rect.height > 16 ? rect.height : canvas.height || 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const img = getAssetImage(logicalPath);
    if (!img) {
      drawFallbackPortrait(ctx, cssW, cssH, options);
      return;
    }

    if (!img.complete) {
      drawFallbackPortrait(ctx, cssW, cssH, options);
      pendingRedraws.set(canvas, render);
      img.addEventListener(
        'load',
        () => {
          if (pendingRedraws.get(canvas) === render) {
            render();
          }
        },
        { once: true }
      );
      return;
    }

    if (img.naturalWidth === 0 || img.naturalHeight === 0) {
      drawFallbackPortrait(ctx, cssW, cssH, options);
      return;
    }

    const { sx, sy, sw, sh } = getSourceCrop(img, expr, singleFrame, options?.closeUp);

    const scale = options?.closeUp
      ? Math.max(cssW / sw, cssH / sh)
      : Math.min(cssW / sw, cssH / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (cssW - dw) * 0.5;
    const dy = options?.closeUp ? (cssH - dh) * 0.35 : cssH - dh;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (options?.flipX) {
      ctx.translate(cssW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.restore();
  };

  pendingRedraws.set(canvas, render);
  render();
}

/**
 * Renders the dramatic 4-character bara/anthro cast ensemble on the Title / Splash screen,
 * featuring Raiga front-and-center flanked by Tetsuo (bear), Goro (sumo guardian), and Kurokiba (wolf DJ).
 */
export interface CastMemberSprite {
  spritePath: string;
  singleFrame: boolean;
}

export function drawTitleCastShowcase(
  canvas: HTMLCanvasElement,
  cast: Record<'raiga' | 'tetsuo' | 'goro' | 'kurokiba', CastMemberSprite>
): void {
  const members = [
    {
      path: cast.tetsuo.spritePath,
      expr: 0,
      singleFrame: cast.tetsuo.singleFrame,
      cxFrac: 0.21,
      heightFrac: 0.80,
      yOffsetFrac: 0.02,
      glow: 'rgba(255, 184, 77, 0.45)',
    },
    {
      path: cast.goro.spritePath,
      expr: 0,
      singleFrame: cast.goro.singleFrame,
      cxFrac: 0.79,
      heightFrac: 0.80,
      yOffsetFrac: 0.02,
      glow: 'rgba(255, 82, 82, 0.45)',
    },
    {
      path: cast.kurokiba.spritePath,
      expr: 0,
      singleFrame: cast.kurokiba.singleFrame,
      cxFrac: 0.63,
      heightFrac: 0.86,
      yOffsetFrac: 0.01,
      glow: 'rgba(217, 70, 239, 0.55)',
    },
    {
      path: cast.raiga.spritePath,
      expr: 0,
      singleFrame: cast.raiga.singleFrame,
      cxFrac: 0.41,
      heightFrac: 0.94,
      yOffsetFrac: 0,
      glow: 'rgba(56, 232, 255, 0.65)',
    },
  ];

  const render = () => {
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 16 ? rect.width : canvas.width || 620;
    const cssH = rect.height > 16 ? rect.height : canvas.height || 520;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Bold neon spotlight halo behind the cast
    const halo = ctx.createRadialGradient(
      cssW * 0.5,
      cssH * 0.58,
      cssW * 0.05,
      cssW * 0.5,
      cssH * 0.58,
      cssW * 0.52
    );
    halo.addColorStop(0, 'rgba(255, 62, 157, 0.34)');
    halo.addColorStop(0.55, 'rgba(56, 232, 255, 0.16)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, cssW, cssH);

    let anyPending = false;
    for (const m of members) {
      const img = getAssetImage(m.path);
      if (!img) continue;
      if (!img.complete) {
        anyPending = true;
        img.addEventListener(
          'load',
          () => {
            if (pendingRedraws.get(canvas) === render) {
              render();
            }
          },
          { once: true }
        );
        continue;
      }
      if (img.naturalWidth === 0 || img.naturalHeight === 0) continue;

      const { sx, sy, sw, sh } = getSourceCrop(img, m.expr, m.singleFrame, false);
      const targetCharH = cssH * m.heightFrac;
      const scale = Math.min(targetCharH / sh, (cssW * 0.56) / sw);
      const dw = sw * scale;
      const dh = sh * scale;
      const dx = cssW * m.cxFrac - dw * 0.5;
      const dy = cssH - dh + cssH * m.yOffsetFrac;

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.shadowColor = m.glow;
      ctx.shadowBlur = 18;
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      ctx.restore();
    }

    if (anyPending) {
      pendingRedraws.set(canvas, render);
    }
  };

  pendingRedraws.set(canvas, render);
  render();
}
