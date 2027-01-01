/**
 * @file src/lib/faceFilterRenderer.ts
 * @description Real-time HTML5 Canvas renderer for Snapchat-style funny-face warps,
 * AR vector props, pixelate/glitch/thermal/VHS FX, and color grades. Works both for
 * live camera preview AND baking filters directly into captured photos/videos via captureStream().
 */

import { getFaceFilterById } from '../shared/faceFilters';

let scratchCanvas: HTMLCanvasElement | null = null;
function getScratchCanvas(w: number, h: number): HTMLCanvasElement {
  if (!scratchCanvas) scratchCanvas = document.createElement('canvas');
  if (scratchCanvas.width !== w) scratchCanvas.width = w;
  if (scratchCanvas.height !== h) scratchCanvas.height = h;
  return scratchCanvas;
}

/**
 * Renders a single camera video frame (or ambient fallback) onto `ctx` with the
 * active face/AR/FX filter applied in real time.
 */
export function renderFilterFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | null,
  width: number,
  height: number,
  filterId: string,
  opts: { mirror?: boolean; timeSec?: number } = {},
): void {
  const filter = getFaceFilterById(filterId);
  const mirror = Boolean(opts.mirror);
  const t = opts.timeSec ?? performance.now() / 1000;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const hasVideo = Boolean(source && source.readyState >= 2 && source.videoWidth > 0 && source.videoHeight > 0);

  const drawCover = (targetCtx: CanvasRenderingContext2D, tw: number, th: number, applyMirror: boolean) => {
    if (hasVideo && source) {
      const vw = source.videoWidth;
      const vh = source.videoHeight;
      const scale = Math.max(tw / vw, th / vh);
      const sw = vw * scale;
      const sh = vh * scale;
      const dx = (tw - sw) / 2;
      const dy = (th - sh) / 2;
      targetCtx.save();
      if (applyMirror) {
        targetCtx.translate(tw, 0);
        targetCtx.scale(-1, 1);
      }
      targetCtx.drawImage(source, dx, dy, sw, sh);
      targetCtx.restore();
    } else {
      const grad = targetCtx.createLinearGradient(0, 0, tw, th);
      grad.addColorStop(0, '#0d223e');
      grad.addColorStop(0.55, '#09182e');
      grad.addColorStop(1, '#040a14');
      targetCtx.fillStyle = grad;
      targetCtx.fillRect(0, 0, tw, th);
    }
  };

  // Base image with CSS filter grade where supported
  ctx.filter = filter.cssFilter && filter.cssFilter !== 'none' ? filter.cssFilter : 'none';

  switch (filter.kind) {
    case 'pixel_face': {
      const block = Math.max(8, Math.round(Math.min(width, height) / 42));
      const sw = Math.max(12, Math.round(width / block));
      const sh = Math.max(12, Math.round(height / block));
      const sCanvas = getScratchCanvas(sw, sh);
      const sCtx = sCanvas.getContext('2d');
      if (sCtx) {
        sCtx.imageSmoothingEnabled = false;
        drawCover(sCtx, sw, sh, mirror);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sCanvas, 0, 0, sw, sh, 0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
      }
      break;
    }

    case 'mirror_twin': {
      const half = Math.floor(width / 2);
      const sCanvas = getScratchCanvas(width, height);
      const sCtx = sCanvas.getContext('2d');
      if (sCtx) {
        drawCover(sCtx, width, height, mirror);
        ctx.drawImage(sCanvas, 0, 0, half, height, 0, 0, half, height);
        ctx.save();
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sCanvas, 0, 0, half, height, 0, 0, half, height);
        ctx.restore();
      }
      break;
    }

    case 'kaleidoscope': {
      const halfW = Math.ceil(width / 2);
      const halfH = Math.ceil(height / 2);
      const sCanvas = getScratchCanvas(halfW, halfH);
      const sCtx = sCanvas.getContext('2d');
      if (sCtx) {
        drawCover(sCtx, halfW, halfH, mirror);
        ctx.drawImage(sCanvas, 0, 0);
        ctx.save();
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sCanvas, 0, 0);
        ctx.restore();
        ctx.save();
        ctx.translate(0, height);
        ctx.scale(1, -1);
        ctx.drawImage(sCanvas, 0, 0);
        ctx.restore();
        ctx.save();
        ctx.translate(width, height);
        ctx.scale(-1, -1);
        ctx.drawImage(sCanvas, 0, 0);
        ctx.restore();
      }
      break;
    }

    case 'fisheye':
    case 'alien_stretch':
    case 'wide_mouth':
    case 'bulge_eyes': {
      const sCanvas = getScratchCanvas(width, height);
      const sCtx = sCanvas.getContext('2d');
      if (sCtx) {
        drawCover(sCtx, width, height, mirror);
        ctx.drawImage(sCanvas, 0, 0);
        const cx = width * 0.5;
        const cy = filter.kind === 'wide_mouth' ? height * 0.58 : filter.kind === 'alien_stretch' ? height * 0.36 : height * 0.44;
        const rad = Math.min(width, height) * (filter.kind === 'fisheye' ? 0.42 : 0.3);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.clip();
        const sx = filter.kind === 'wide_mouth' ? 1.48 : filter.kind === 'alien_stretch' ? 1.24 : 1.32;
        const sy = filter.kind === 'alien_stretch' ? 1.55 : filter.kind === 'wide_mouth' ? 0.92 : 1.32;
        ctx.translate(cx, cy);
        ctx.scale(sx, sy);
        ctx.drawImage(sCanvas, -cx, -cy);
        ctx.restore();

        if (filter.kind === 'bulge_eyes') {
          drawGooglyEyes(ctx, width, height, t);
        } else if (filter.kind === 'alien_stretch') {
          drawAlienEyes(ctx, width, height);
        }
      }
      break;
    }

    case 'glitch_pop': {
      const sCanvas = getScratchCanvas(width, height);
      const sCtx = sCanvas.getContext('2d');
      if (sCtx) {
        drawCover(sCtx, width, height, mirror);
        ctx.drawImage(sCanvas, 0, 0);
        const shift = Math.sin(t * 14) > 0.25 ? 10 : 4;
        ctx.globalAlpha = 0.38;
        ctx.drawImage(sCanvas, -shift, 0);
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = 'rgba(0, 207, 255, 0.16)';
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        // Horizontal glitch slices
        const slices = 5;
        for (let i = 0; i < slices; i += 1) {
          const sy = ((Math.sin(t * 6 + i * 2.1) * 0.5 + 0.5) * height) | 0;
          const sh = Math.max(4, Math.round(height * 0.025));
          const ox = Math.round(Math.cos(t * 19 + i) * 18);
          ctx.drawImage(sCanvas, 0, sy, width, sh, ox, sy, width, sh);
        }
      }
      break;
    }

    case 'vhs': {
      drawCover(ctx, width, height, mirror);
      ctx.filter = 'none';
      // Subtle scanlines
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let y = 0; y < height; y += 4) {
        ctx.fillRect(0, y, width, 1);
      }
      // Timestamp stamp
      ctx.font = `bold ${Math.max(12, Math.round(width * 0.036))}px monospace`;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 4;
      ctx.fillText('PLAY ▶ 1998', width * 0.06, height * 0.88);
      ctx.shadowBlur = 0;
      break;
    }

    default: {
      drawCover(ctx, width, height, mirror);
      break;
    }
  }

  // Vector AR overlays rendered crisp on top of face zone (filter reset)
  ctx.filter = 'none';
  const cx = width * 0.5;
  const cy = height * 0.44;
  const faceW = Math.min(width, height) * 0.44;

  switch (filter.kind) {
    case 'clown_nose': {
      // Red shiny nose
      ctx.fillStyle = '#ff2947';
      ctx.beginPath();
      ctx.arc(cx, cy + faceW * 0.14, faceW * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(cx - faceW * 0.045, cy + faceW * 0.095, faceW * 0.04, 0, Math.PI * 2);
      ctx.fill();
      // Rosy cheeks
      ctx.fillStyle = 'rgba(255,90,120,0.38)';
      ctx.beginPath();
      ctx.arc(cx - faceW * 0.28, cy + faceW * 0.16, faceW * 0.11, 0, Math.PI * 2);
      ctx.arc(cx + faceW * 0.28, cy + faceW * 0.16, faceW * 0.11, 0, Math.PI * 2);
      ctx.fill();
      // Rainbow afro tuft hint
      const cols = ['#ef4444', '#f59e0b', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];
      cols.forEach((c, idx) => {
        ctx.fillStyle = c;
        const a = Math.PI + (idx / (cols.length - 1)) * Math.PI;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * faceW * 0.48, cy - faceW * 0.34 + Math.sin(a) * faceW * 0.28, faceW * 0.15, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }

    case 'dog_ears': {
      // Floppy puppy ears
      ctx.fillStyle = '#8b5e3c';
      ctx.beginPath();
      ctx.ellipse(cx - faceW * 0.42, cy - faceW * 0.45, faceW * 0.18, faceW * 0.34, -0.35, 0, Math.PI * 2);
      ctx.ellipse(cx + faceW * 0.42, cy - faceW * 0.45, faceW * 0.18, faceW * 0.34, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d4a373';
      ctx.beginPath();
      ctx.ellipse(cx - faceW * 0.42, cy - faceW * 0.42, faceW * 0.1, faceW * 0.22, -0.35, 0, Math.PI * 2);
      ctx.ellipse(cx + faceW * 0.42, cy - faceW * 0.42, faceW * 0.1, faceW * 0.22, 0.35, 0, Math.PI * 2);
      ctx.fill();
      // Cute dark button nose + pink tongue
      ctx.fillStyle = '#1f1612';
      ctx.beginPath();
      ctx.ellipse(cx, cy + faceW * 0.14, faceW * 0.12, faceW * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(cx, cy + faceW * 0.44 + Math.sin(t * 5) * 4, faceW * 0.11, faceW * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'cool_shades': {
      const y = cy - faceW * 0.05;
      ctx.fillStyle = '#09090b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, faceW * 0.02);
      roundRect(ctx, cx - faceW * 0.42, y - faceW * 0.12, faceW * 0.37, faceW * 0.22, faceW * 0.06);
      ctx.fill();
      ctx.stroke();
      roundRect(ctx, cx + faceW * 0.05, y - faceW * 0.12, faceW * 0.37, faceW * 0.22, faceW * 0.06);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(cx - faceW * 0.06, y - faceW * 0.05, faceW * 0.12, faceW * 0.05);
      // Glossy diagonal reflections
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(cx - faceW * 0.33, y - faceW * 0.08, faceW * 0.08, faceW * 0.14);
      ctx.fillRect(cx + faceW * 0.14, y - faceW * 0.08, faceW * 0.08, faceW * 0.14);
      break;
    }

    case 'heart_eyes': {
      const pulse = 1 + Math.sin(t * 6) * 0.08;
      drawHeart(ctx, cx - faceW * 0.22, cy - faceW * 0.04, faceW * 0.16 * pulse, '#fb3b6a');
      drawHeart(ctx, cx + faceW * 0.22, cy - faceW * 0.04, faceW * 0.16 * pulse, '#fb3b6a');
      break;
    }

    case 'royal_crown': {
      const y = cy - faceW * 0.56;
      const cw = faceW * 0.72;
      const ch = faceW * 0.36;
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = Math.max(2, faceW * 0.02);
      ctx.beginPath();
      ctx.moveTo(cx - cw / 2, y + ch);
      ctx.lineTo(cx - cw / 2, y + ch * 0.2);
      ctx.lineTo(cx - cw * 0.22, y + ch * 0.55);
      ctx.lineTo(cx, y);
      ctx.lineTo(cx + cw * 0.22, y + ch * 0.55);
      ctx.lineTo(cx + cw / 2, y + ch * 0.2);
      ctx.lineTo(cx + cw / 2, y + ch);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Jewels
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, y + ch * 0.68, faceW * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx - cw * 0.26, y + ch * 0.72, faceW * 0.032, 0, Math.PI * 2);
      ctx.arc(cx + cw * 0.26, y + ch * 0.72, faceW * 0.032, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'demon_horns': {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - faceW * 0.34, cy - faceW * 0.42);
      ctx.quadraticCurveTo(cx - faceW * 0.56, cy - faceW * 0.88, cx - faceW * 0.22, cy - faceW * 0.92);
      ctx.quadraticCurveTo(cx - faceW * 0.28, cy - faceW * 0.62, cx - faceW * 0.12, cy - faceW * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx + faceW * 0.34, cy - faceW * 0.42);
      ctx.quadraticCurveTo(cx + faceW * 0.56, cy - faceW * 0.88, cx + faceW * 0.22, cy - faceW * 0.92);
      ctx.quadraticCurveTo(cx + faceW * 0.28, cy - faceW * 0.62, cx + faceW * 0.12, cy - faceW * 0.46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'cyber_visor': {
      const y = cy - faceW * 0.05;
      const g = ctx.createLinearGradient(cx - faceW * 0.46, y, cx + faceW * 0.46, y);
      g.addColorStop(0, 'rgba(0, 207, 255, 0.86)');
      g.addColorStop(0.5, 'rgba(22, 119, 255, 0.92)');
      g.addColorStop(1, 'rgba(124, 92, 255, 0.86)');
      ctx.fillStyle = g;
      roundRect(ctx, cx - faceW * 0.46, y - faceW * 0.11, faceW * 0.92, faceW * 0.21, faceW * 0.09);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(2, faceW * 0.018);
      ctx.stroke();
      break;
    }

    case 'anime_blush': {
      ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
      ctx.beginPath();
      ctx.ellipse(cx - faceW * 0.29, cy + faceW * 0.14, faceW * 0.15, faceW * 0.08, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + faceW * 0.29, cy + faceW * 0.14, faceW * 0.15, faceW * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.65)';
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        for (let i = -1; i <= 1; i += 1) {
          const sx = cx + side * faceW * 0.29 + i * faceW * 0.05;
          const sy = cy + faceW * 0.14;
          ctx.beginPath();
          ctx.moveTo(sx - 3, sy + 6);
          ctx.lineTo(sx + 3, sy - 6);
          ctx.stroke();
        }
      }
      break;
    }

    case 'halo_angel': {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 18;
      ctx.lineWidth = Math.max(4, faceW * 0.05);
      ctx.beginPath();
      ctx.ellipse(cx, cy - faceW * 0.68 + Math.sin(t * 3) * 4, faceW * 0.42, faceW * 0.12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }

    default:
      break;
  }

  ctx.restore();
}

function drawGooglyEyes(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const cx = w * 0.5;
  const ey = h * 0.41;
  const gap = Math.min(w, h) * 0.11;
  const r = Math.min(w, h) * 0.068;
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + s * gap, ey, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(cx + s * gap + Math.cos(t * 4 + s) * r * 0.25, ey + Math.sin(t * 4) * r * 0.25, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAlienEyes(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const cx = w * 0.5;
  const ey = h * 0.42;
  const gap = Math.min(w, h) * 0.12;
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#050811';
    ctx.beginPath();
    ctx.ellipse(cx + s * gap, ey, Math.min(w, h) * 0.068, Math.min(w, h) * 0.11, s * -0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHeart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.35, -size * 0.55, -size * 0.95, 0, -size * 0.32);
  ctx.bezierCurveTo(size * 0.55, -size * 0.95, size, -size * 0.35, 0, size * 0.35);
  ctx.fill();
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
