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
 * Renders a 600x900 Tactile Obsidian & Champagne-Gold Studio Tabloid Edition PNG share card.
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

  const accent = result.cleared ? '#14f1d9' : '#ff3b6b';
  const secondaryAccent = '#ffd166';

  // Deep obsidian editorial background + top ambient spotlight
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, result.cleared ? '#100c24' : '#210913');
  bg.addColorStop(0.55, '#080612');
  bg.addColorStop(1, '#040308');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(300, 320, 20, 300, 340, 340);
  glow.addColorStop(0, result.cleared ? 'rgba(20, 241, 217, 0.16)' : 'rgba(255, 59, 107, 0.18)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Sculpted art-deco double frame
  ctx.strokeStyle = secondaryAccent;
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // Masthead plaque
  const headGrad = ctx.createLinearGradient(42, 46, 558, 134);
  headGrad.addColorStop(0, result.cleared ? '#181433' : '#3a0d1d');
  headGrad.addColorStop(1, '#0c0918');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.roundRect(42, 46, w - 84, 90, 12);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = secondaryAccent;
  ctx.font = '900 30px Vazirmatn, Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(meta.masthead, w / 2, 80);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 13px Vazirmatn, Inter, system-ui, sans-serif';
  ctx.fillText(meta.subline, w / 2, 114);

  // Bilingual Headline (wrapped cleanly)
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 25px Vazirmatn, Inter, system-ui, sans-serif';
  const words = meta.headline.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > 480) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  let y = 192;
  for (const line of lines.slice(0, 3)) {
    ctx.fillText(line, w / 2, y);
    y += 38;
  }

  // Centerpiece Crest Box
  const boxGrad = ctx.createLinearGradient(48, 330, 552, 650);
  boxGrad.addColorStop(0, '#141129');
  boxGrad.addColorStop(1, '#090714');
  ctx.fillStyle = boxGrad;
  ctx.beginPath();
  ctx.roundRect(48, 330, w - 96, 316, 20);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Vector centerpiece emblem (Star or Fractured Diamond)
  ctx.save();
  ctx.translate(300, 442);
  ctx.fillStyle = result.cleared ? secondaryAccent : accent;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 54 : 24;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = accent;
  ctx.font = '900 34px Vazirmatn, Inter, system-ui, sans-serif';
  ctx.fillText(result.cleared ? 'BOUNCE! VIP EDITION' : 'DOOR INCIDENT', w / 2, 540);

  ctx.fillStyle = secondaryAccent;
  ctx.font = '900 40px Inter, system-ui, sans-serif';
  ctx.fillText(meta.starsText, w / 2, 598);

  // Dual Stat Metric Plaques
  for (const [cx, label, value, color] of [
    [172, meta.tipsLabel, String(result.totalTips), '#14f1d9'],
    [428, meta.comboLabel, `${result.maxCombo}x`, '#ffd166'],
  ] as const) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.beginPath();
    ctx.roundRect(cx - 118, 682, 236, 152, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 15px Vazirmatn, Inter, system-ui, sans-serif';
    ctx.fillText(label, cx, 728);

    ctx.fillStyle = color;
    ctx.font = '900 44px Inter, system-ui, sans-serif';
    ctx.fillText(value, cx, 788);
  }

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
