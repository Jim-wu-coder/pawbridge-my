import type { ShelterTwinArchetype } from '../types';

export type PawCardMode = 'adoption_poster' | 'pet_parent_card';

export interface PawCardParams {
  sourceCanvas: HTMLCanvasElement;
  mode: PawCardMode;
  petName: string;
  species: 'Dog' | 'Cat';
  stateName: string;
  colorName: string;
  pawpularityScore: number;
  sharpnessScore: number;
  twin: ShelterTwinArchetype;
}

function fitTextEllipsisWithMeasure(
  measureWidth: (s: string) => number,
  text: string,
  maxWidth: number,
  suffix = '…'
): string {
  if (measureWidth(text) <= maxWidth) return text;
  let trimmed = text.trimEnd();
  while (trimmed.length > 1 && measureWidth(trimmed + suffix) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  trimmed = trimmed.replace(/[\s,;:\-–—]+$/, '');
  return trimmed + suffix;
}

function fitTextEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  return fitTextEllipsisWithMeasure((s) => ctx.measureText(s).width, text, maxWidth);
}

/**
 * Wraps text strictly at word boundaries into at most `maxLines` lines.
 * If text exceeds `maxLines`, truncates the final line cleanly at a word boundary
 * with `…` (preserving a closing quote if wrapped in quotes) so no sentence ever
 * cuts mid-word or clips near the bottom badge.
 */
export function wrapTextLines(
  measureWidth: (s: string) => number,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned || maxLines <= 0) return [];

  const hasWrappingQuotes =
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith('“') && cleaned.endsWith('”'));
  const closingQuote = hasWrappingQuotes ? cleaned[cleaned.length - 1] : '';
  const ellipsisSuffix = `…${closingQuote}`;

  const words = cleaned.split(' ');
  const lines: string[] = [];
  let idx = 0;

  while (idx < words.length && lines.length < maxLines - 1) {
    let current = words[idx];
    idx++;
    while (idx < words.length) {
      const candidate = `${current} ${words[idx]}`;
      if (measureWidth(candidate) <= maxWidth) {
        current = candidate;
        idx++;
      } else {
        break;
      }
    }
    lines.push(current);
  }

  if (idx < words.length) {
    const remainingWords = words.slice(idx);
    const fullRemainder = remainingWords.join(' ');
    if (measureWidth(fullRemainder) <= maxWidth) {
      lines.push(fullRemainder);
    } else {
      let fitted = '';
      for (const word of remainingWords) {
        const candidate = fitted ? `${fitted} ${word}` : word;
        const cleanCandidate = candidate.replace(/[\s,;:\-–—"”]+$/, '');
        if (measureWidth(cleanCandidate + ellipsisSuffix) <= maxWidth) {
          fitted = candidate;
        } else {
          break;
        }
      }
      if (fitted) {
        const cleanFinal = fitted.replace(/[\s,;:\-–—"”]+$/, '');
        lines.push(cleanFinal + ellipsisSuffix);
      } else {
        lines.push(
          fitTextEllipsisWithMeasure(measureWidth, remainingWords[0], maxWidth, ellipsisSuffix)
        );
      }
    }
  }

  return lines.slice(0, maxLines);
}

function drawWrappedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): void {
  const lines = wrapTextLines((s) => ctx.measureText(s).width, text, maxWidth, maxLines);
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, x, y + idx * lineHeight);
  });
}

function drawDeterministicQrPattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  seedText: string
): void {
  const cells = 15;
  const cell = size / cells;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x - 6, y - 6, size + 12, size + 12);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const drawFinder = (cx: number, cy: number) => {
    ctx.fillStyle = '#0F524C';
    ctx.fillRect(x + cx * cell, y + cy * cell, cell * 4, cell * 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + (cx + 0.8) * cell, y + (cy + 0.8) * cell, cell * 2.4, cell * 2.4);
    ctx.fillStyle = '#0F524C';
    ctx.fillRect(x + (cx + 1.4) * cell, y + (cy + 1.4) * cell, cell * 1.2, cell * 1.2);
  };

  drawFinder(0, 0);
  drawFinder(cells - 4, 0);
  drawFinder(0, cells - 4);

  ctx.fillStyle = '#0F524C';
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const inFinder =
        (r < 5 && c < 5) || (r < 5 && c >= cells - 5) || (r >= cells - 5 && c < 5);
      if (inFinder) continue;
      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      if ((hash >>> 0) % 2 === 0) {
        ctx.fillRect(x + c * cell, y + r * cell, cell - 0.5, cell - 0.5);
      }
    }
  }
}

export function renderPawCardCanvas(params: PawCardParams): HTMLCanvasElement {
  const W = 900;
  const H = 1125;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const isPoster = params.mode === 'adoption_poster';
  const safeName = (params.petName || 'My Pet').trim().slice(0, 26);

  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = isPoster ? '#0F524C' : '#1E3A3A';
  ctx.fillRect(0, 0, W, 122);

  ctx.fillStyle = '#F4D58D';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('PAWBRIDGE MY  ·  PETFINDER.MY AI FUR GOOD', 48, 48);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText(
    isPoster ? 'ADOPT OR SPONSOR ME' : 'PROUD PET PARENT PAWCARD',
    48,
    95
  );

  // Pawpularity badge
  ctx.fillStyle = '#C84B31';
  ctx.beginPath();
  ctx.roundRect(W - 220, 24, 174, 74, 16);
  ctx.fill();
  ctx.fillStyle = '#FFF5EC';
  ctx.font = '600 15px -apple-system, sans-serif';
  ctx.fillText('PAWPULARITY', W - 196, 49);
  ctx.font = '800 33px ui-monospace, Menlo, monospace';
  ctx.fillText(`${params.pawpularityScore.toFixed(0)}/100`, W - 196, 85);

  // Photo frame
  const frameX = 48;
  const frameY = 150;
  const frameW = W - 96;
  const frameH = 576;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(frameX, frameY, frameW, frameH, 24);
  ctx.clip();

  const srcW = params.sourceCanvas.width || 1;
  const srcH = params.sourceCanvas.height || 1;
  const scale = Math.max(frameW / srcW, frameH / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  ctx.drawImage(
    params.sourceCanvas,
    frameX + (frameW - drawW) / 2,
    frameY + (frameH - drawH) / 2,
    drawW,
    drawH
  );

  const vig = ctx.createLinearGradient(0, frameY + frameH - 165, 0, frameY + frameH);
  vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
  vig.addColorStop(1, 'rgba(15, 23, 42, 0.78)');
  ctx.fillStyle = vig;
  ctx.fillRect(frameX, frameY + frameH - 165, frameW, 165);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 50px Georgia, serif';
  ctx.fillText(fitTextEllipsis(ctx, safeName, frameW - 56), frameX + 28, frameY + frameH - 58);

  ctx.fillStyle = '#F3EDE3';
  ctx.font = '600 21px -apple-system, sans-serif';
  ctx.fillText(
    fitTextEllipsis(
      ctx,
      `${params.species}  ·  ${params.colorName} Coat  ·  ${params.stateName}, Malaysia`,
      frameW - 56
    ),
    frameX + 28,
    frameY + frameH - 22
  );
  ctx.restore();

  ctx.strokeStyle = '#DFD5C5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(frameX, frameY, frameW, frameH, 24);
  ctx.stroke();

  // Bottom editorial panel
  const panelY = 754;
  const panelH = 324;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(48, panelY, W - 96, panelH, 24);
  ctx.fill();
  ctx.strokeStyle = '#E6DDD0';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (isPoster) {
    const leftMax = W - 96 - 210;
    ctx.fillStyle = '#0F524C';
    ctx.font = '700 22px -apple-system, sans-serif';
    ctx.fillText('VERIFIED MILESTONE CARE & ADOPTION CARD', 78, panelY + 46);

    ctx.fillStyle = '#334155';
    ctx.font = '500 19px -apple-system, sans-serif';
    ctx.fillText(
      fitTextEllipsis(ctx, `• Photo Sharpness: ${params.sharpnessScore.toFixed(0)}/100 (In-Browser Audit)`, leftMax),
      78,
      panelY + 92
    );
    ctx.fillText(
      fitTextEllipsis(ctx, '• Vet Clinic Escrow: RM 15 Deworm / RM 45 Vaccine', leftMax),
      78,
      panelY + 130
    );
    ctx.fillText(
      fitTextEllipsis(ctx, '• 100% Private Photo Check — 0 Bytes Uploaded', leftMax),
      78,
      panelY + 168
    );

    ctx.fillStyle = '#C84B31';
    ctx.font = '700 20px -apple-system, sans-serif';
    ctx.fillText(
      fitTextEllipsis(ctx, 'Scan QR to sponsor a vet milestone on PetFinder.my', leftMax),
      78,
      panelY + 228
    );

    ctx.fillStyle = '#64748B';
    ctx.font = '500 16px -apple-system, sans-serif';
    ctx.fillText(
      fitTextEllipsis(ctx, '30-day unclaimed voucher auto-reallocates within state.', leftMax),
      78,
      panelY + 266
    );

    drawDeterministicQrPattern(
      ctx,
      W - 222,
      panelY + 76,
      144,
      `pawbridge-my:${safeName}:${params.stateName}:${params.twin.twin_id}`
    );
  } else {
    const contentW = W - 156;
    ctx.fillStyle = '#C84B31';
    ctx.font = '700 18px -apple-system, sans-serif';
    ctx.fillText('SHELTER TWIN MATCH  ·  PAY IT FORWARD', 78, panelY + 44);

    ctx.fillStyle = '#0F524C';
    ctx.font = '700 29px Georgia, serif';
    ctx.fillText(
      fitTextEllipsis(
        ctx,
        `Meet ${safeName}'s Shelter Twin: ${params.twin.name} (${params.twin.state_name})`,
        contentW
      ),
      78,
      panelY + 88
    );

    ctx.fillStyle = '#334155';
    ctx.font = '600 19px -apple-system, sans-serif';
    ctx.fillText(
      fitTextEllipsis(
        ctx,
        `${params.twin.species} · ${params.twin.color_name} · ${Math.round(
          params.twin.capacity_adjusted_risk * 100
        )}% Long-Stay Risk · RM ${Math.round(params.twin.total_care_gap_myr)} Care Gap`,
        contentW
      ),
      78,
      panelY + 128
    );

    ctx.fillStyle = '#475569';
    ctx.font = 'italic 18px Georgia, serif';
    drawWrappedLines(ctx, `"${params.twin.bio_en}"`, 78, panelY + 166, contentW, 26, 2);

    // Teal callout pill with safely centered text (zero overflow!)
    const pillX = 78;
    const pillY = panelY + 232;
    const pillW = contentW;
    const pillH = 60;
    ctx.fillStyle = '#E6F2F0';
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 14);
    ctx.fill();

    ctx.fillStyle = '#0F524C';
    ctx.font = '700 18px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      fitTextEllipsis(
        ctx,
        'RM 5–20 Paw-Tip → Verified Vet Escrow · DuitNow / FPX · 1:1 Brand Match',
        pillW - 36
      ),
      pillX + pillW / 2,
      pillY + 37
    );
    ctx.textAlign = 'left';
  }

  return canvas;
}
