import type { ShiftResult } from '../core/types';

export interface TabloidCardMeta {
  readonly masthead: string;
  readonly headline: string;
  readonly subline: string;
  readonly tipsLabel: string;
  readonly comboLabel: string;
  readonly starsText: string;
}

/**
 * Renders a viral 600x900 Cartoon Tabloid Newspaper PNG share card.
 */
export function renderTabloidCardCanvas(
  result: ShiftResult,
  meta: TabloidCardMeta,
): HTMLCanvasElement {
  const w = 600;
  const h = 900;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Vintage tabloid newsprint background
  ctx.fillStyle = '#f5eedc';
  ctx.fillRect(0, 0, w, h);

  // Outer ink border
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Masthead banner
  ctx.fillStyle = result.cleared ? '#0f172a' : '#be123c';
  ctx.fillRect(36, 38, w - 72, 92);

  ctx.fillStyle = '#ffd166';
  ctx.font = '900 36px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(meta.masthead, w / 2, 86);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 14px Inter, system-ui, sans-serif';
  ctx.fillText(meta.subline, w / 2, 114);

  // Bold Newspaper Headline (wrapped cleanly)
  ctx.fillStyle = '#18181b';
  ctx.font = '900 28px Georgia, serif';
  const words = meta.headline.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > 500) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  let y = 184;
  for (const line of lines.slice(0, 3)) {
    ctx.fillText(line, w / 2, y);
    y += 38;
  }

  // Divider
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 320);
  ctx.lineTo(w - 40, 320);
  ctx.stroke();

  // Comic Snapshot Box
  ctx.fillStyle = result.cleared ? '#160b2e' : '#3b0a18';
  ctx.fillRect(46, 344, w - 92, 320);
  ctx.strokeRect(46, 344, w - 92, 320);

  ctx.fillStyle = result.cleared ? '#00f5d4' : '#ff3366';
  ctx.font = '900 68px Inter, system-ui, sans-serif';
  ctx.fillText(result.cleared ? 'VIP ★' : 'FIRED!', w / 2, 470);

  ctx.fillStyle = '#ffd166';
  ctx.font = '900 42px Inter, system-ui, sans-serif';
  ctx.fillText(meta.starsText, w / 2, 550);

  // Bottom Stats Strip
  ctx.fillStyle = '#e7dec8';
  ctx.fillRect(46, 692, w - 92, 148);
  ctx.strokeRect(46, 692, w - 92, 148);

  ctx.fillStyle = '#52525b';
  ctx.font = '800 16px Inter, system-ui, sans-serif';
  ctx.fillText(meta.tipsLabel, 175, 738);
  ctx.fillText(meta.comboLabel, 425, 738);

  ctx.fillStyle = '#18181b';
  ctx.font = '900 44px Inter, system-ui, sans-serif';
  ctx.fillText(String(result.totalTips), 175, 796);
  ctx.fillText(`${result.maxCombo}x`, 425, 796);

  return canvas;
}

export async function shareOrDownloadTabloid(
  canvas: HTMLCanvasElement,
  filename: string,
  shareText: string,
): Promise<'shared' | 'downloaded'> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  if (!blob) throw new Error('Tabloid PNG render failed.');

  const file = new File([blob], filename, { type: 'image/png' });
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ title: 'BOUNCE! Tabloid', text: shareText, files: [file] });
      return 'shared';
    } catch {
      // Fallback to download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return 'downloaded';
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Ignore
    }
  }
  return false;
}
