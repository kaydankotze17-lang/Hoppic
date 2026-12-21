/**
 * @file src/lib/videoWatermark.ts
 * @description Client-side Canvas + MediaRecorder video watermarker that composites the
 * HopPic badge (brand mark + "HopPic" + optional @creator handle) directly onto every
 * frame of a downloaded HopPic-original video while preserving its audio track.
 */

export interface WatermarkRenderOptions {
  watermarkLabel: string;
  includeCreatorHandle: boolean;
  creatorUsername: string;
  mimeType?: string;
  onProgress?: (percent: number) => void;
}

function pickSupportedRecorderMime(): { mimeType: string; ext: 'webm' | 'mp4' } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates: Array<{ mimeType: string; ext: 'webm' | 'mp4' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    } catch {
      // keep trying
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawHopPicWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: WatermarkRenderOptions,
  timeSec: number,
) {
  const scale = Math.max(0.75, Math.min(1.6, Math.min(width, height) / 720));
  const pad = Math.round(20 * scale);
  const logoSize = Math.round(28 * scale);
  const fontSize = Math.round(16 * scale);
  const subFontSize = Math.round(12 * scale);

  const primaryText = 'HopPic';
  const secondaryText = options.includeCreatorHandle
    ? `@${options.creatorUsername.replace(/^@/, '')}`
    : '';

  ctx.save();
  ctx.font = `700 ${fontSize}px "DM Sans", system-ui, -apple-system, sans-serif`;
  const primaryW = ctx.measureText(primaryText).width;
  ctx.font = `600 ${subFontSize}px "DM Sans", system-ui, -apple-system, sans-serif`;
  const secondaryW = secondaryText ? ctx.measureText(secondaryText).width : 0;

  const textW = Math.max(primaryW, secondaryW);
  const pillW = Math.round(logoSize + textW + 28 * scale);
  const pillH = Math.round((secondaryText ? 44 : 36) * scale);

  // Alternate cleanly between bottom-right and top-left every 5s (TikTok style)
  const topLeft = Math.floor(timeSec / 5) % 2 === 1;
  const x = topLeft ? pad : width - pillW - pad;
  const y = topLeft ? pad : height - pillH - pad;

  // Soft dark translucent pill for crisp legibility on any frame
  drawRoundedRect(ctx, x, y, pillW, pillH, Math.round(10 * scale));
  ctx.fillStyle = 'rgba(7, 20, 38, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = Math.max(1, scale);
  ctx.stroke();

  // HopPic logo mark square
  const lx = x + Math.round(8 * scale);
  const ly = y + Math.round((pillH - logoSize) / 2);
  drawRoundedRect(ctx, lx, ly, logoSize, logoSize, Math.round(7 * scale));
  const grad = ctx.createLinearGradient(lx, ly, lx + logoSize, ly + logoSize);
  grad.addColorStop(0, '#1677FF');
  grad.addColorStop(1, '#00CFFF');
  ctx.fillStyle = grad;
  ctx.fill();

  // Bold white "H" inside logo square
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(17 * scale)}px "DM Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', lx + logoSize / 2, ly + logoSize / 2 + 0.5);

  // Brand name + optional @handle
  const tx = lx + logoSize + Math.round(9 * scale);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if (secondaryText) {
    ctx.font = `800 ${fontSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 4;
    ctx.fillText(primaryText, tx, y + Math.round(20 * scale));

    ctx.font = `600 ${subFontSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(184, 231, 255, 0.95)';
    ctx.fillText(secondaryText, tx, y + Math.round(35 * scale));
  } else {
    ctx.font = `800 ${fontSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.fillText(primaryText, tx, y + pillH / 2 + 0.5);
  }

  ctx.restore();
}

/**
 * Renders the HopPic watermark directly onto every video frame client-side.
 * Returns the watermarked video Blob + file extension, or null if the browser
 * does not support Canvas/MediaRecorder capture so caller can gracefully fall back.
 */
export async function burnHopPicWatermark(
  sourceBlob: Blob,
  options: WatermarkRenderOptions,
): Promise<{ blob: Blob; ext: 'webm' | 'mp4'; watermarked: boolean }> {
  const chosen = pickSupportedRecorderMime();
  if (
    !chosen ||
    typeof document === 'undefined' ||
    typeof HTMLCanvasElement === 'undefined' ||
    !('captureStream' in HTMLCanvasElement.prototype)
  ) {
    return {
      blob: sourceBlob,
      ext: options.mimeType === 'video/webm' ? 'webm' : 'mp4',
      watermarked: false,
    };
  }

  const objectUrl = URL.createObjectURL(sourceBlob);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.muted = false;
  video.volume = 1;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Video metadata timeout')), 10_000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('Could not decode video for watermarking.'));
      };
    });

    const rawW = video.videoWidth || 720;
    const rawH = video.videoHeight || 1280;
    const maxDim = 1080;
    const ratio = Math.min(1, maxDim / Math.max(rawW, rawH));
    const width = Math.max(2, Math.round((rawW * ratio) / 2) * 2);
    const height = Math.max(2, Math.round((rawH * ratio) / 2) * 2);
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

    // Guard very long videos (> 95s) against excessive browser memory/time
    if (duration > 95) {
      return {
        blob: sourceBlob,
        ext: options.mimeType === 'video/webm' ? 'webm' : 'mp4',
        watermarked: false,
      };
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: sourceBlob,
        ext: options.mimeType === 'video/webm' ? 'webm' : 'mp4',
        watermarked: false,
      };
    }

    const canvasStream = canvas.captureStream(30);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Preserve original audio track when browser supports captureStream on <video>
    try {
      const videoCapture = (video as HTMLVideoElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      });
      const vStream = videoCapture.captureStream?.() || videoCapture.mozCaptureStream?.();
      if (vStream) {
        const audioTracks = vStream.getAudioTracks();
        if (audioTracks.length > 0) {
          combinedTracks.push(...audioTracks);
        }
      }
    } catch {
      // proceed video-only if audio capture is unavailable
    }

    const combinedStream = new MediaStream(combinedTracks);
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: chosen.mimeType,
      videoBitsPerSecond: 3_200_000,
    });

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        if (chunks.length === 0) {
          reject(new Error('Watermark encoder produced an empty file.'));
          return;
        }
        resolve(new Blob(chunks, { type: chosen.mimeType }));
      };
      recorder.onerror = () => reject(new Error('Watermark recording failed.'));
    });

    // Draw initial frame + watermark before recording starts
    video.currentTime = 0;
    ctx.drawImage(video, 0, 0, width, height);
    drawHopPicWatermark(ctx, width, height, options, 0);

    recorder.start(250);

    let rafId = 0;
    let finished = false;
    const renderFrame = () => {
      if (finished) return;
      ctx.drawImage(video, 0, 0, width, height);
      drawHopPicWatermark(ctx, width, height, options, video.currentTime || 0);
      if (duration > 0) {
        const pct = Math.min(99, Math.max(1, Math.round((video.currentTime / duration) * 100)));
        options.onProgress?.(pct);
      }
      if (!video.paused && !video.ended) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    // Use Web Audio silent sink if we need audio tracks without blasting speakers during export
    video.muted = true;
    await video.play();
    renderFrame();

    await new Promise<void>((resolve) => {
      const hardTimeout = window.setTimeout(
        () => resolve(),
        Math.max(15_000, Math.round((duration || 30) * 1250)),
      );
      video.onended = () => {
        window.clearTimeout(hardTimeout);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(hardTimeout);
        resolve();
      };
    });

    finished = true;
    window.cancelAnimationFrame(rafId);
    // Render one final frame cleanly
    ctx.drawImage(video, 0, 0, width, height);
    drawHopPicWatermark(ctx, width, height, options, video.currentTime || duration);
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const watermarkedBlob = await stoppedPromise;
    options.onProgress?.(100);
    return {
      blob: watermarkedBlob,
      ext: chosen.ext,
      watermarked: true,
    };
  } catch {
    return {
      blob: sourceBlob,
      ext: options.mimeType === 'video/webm' ? 'webm' : 'mp4',
      watermarked: false,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
