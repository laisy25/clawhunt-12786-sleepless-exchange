/**
 * Pure Canvas 2D renderer. Each frame is a function of (time, content, tokens),
 * never of wall-clock time or Math.random(). The browser preview and the frame
 * exporter call the same function.
 */

import {
  DURATION, FPS, BACKGROUND_CUTS, getSceneAt, getTradeCardAt,
  sceneIndexAt, frameAt, TRADE_START, TRADE_END, TRADE_STEP,
} from './timeline.js';

const W = 1080;
const H = 1920;
const TAU = Math.PI * 2;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeOut = (v) => 1 - (1 - clamp01(v)) ** 3;
const smooth = (v) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
const lerp = (a, b, t) => a + (b - a) * t;
const pct = (v) => `${(v * 100).toFixed(2)}%`;

function hexToRgb(hex) {
  const v = hex.replace('#', '');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function hashString(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function prng(seed) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function display(ctx, size, weight = 400) {
  ctx.font = `${weight} ${size}px "Smiley Sans", "Noto Sans SC", "Microsoft YaHei", sans-serif`;
}

function mono(ctx, size, weight = 500) {
  ctx.font = `${weight} ${size}px "IBM Plex Mono", "Courier New", monospace`;
}

function textWidth(ctx, text) {
  return ctx.measureText(text).width;
}

function fitSize(ctx, text, maxWidth, maxSize, family, weight = 400) {
  if (family === 'mono') mono(ctx, maxSize, weight);
  else display(ctx, maxSize, weight);
  const w = textWidth(ctx, text);
  if (w <= maxWidth) return maxSize;
  return Math.floor(maxSize * maxWidth / w);
}

function fillCentered(ctx, text, x, y, color, family, size, weight = 400) {
  if (family === 'mono') mono(ctx, size, weight);
  else display(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function fillRight(ctx, text, x, y, color, family, size, weight = 400) {
  if (family === 'mono') mono(ctx, size, weight);
  else display(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function fillLeft(ctx, text, x, y, color, family, size, weight = 400) {
  if (family === 'mono') mono(ctx, size, weight);
  else display(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function fitLine(ctx, text, x, y, maxWidth, maxSize, color, family = 'display', weight = 400) {
  const size = fitSize(ctx, text, maxWidth, maxSize, family, weight);
  if (family === 'mono') mono(ctx, size, weight);
  else display(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  return size;
}

function tracked(ctx, text, x, y, opts = {}) {
  const {
    color = '#000', size = 24, tracking = 2, align = 'left',
    family = 'mono', weight = 500,
  } = opts;
  if (family === 'mono') mono(ctx, size, weight);
  else display(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const chars = Array.from(text);
  const widths = chars.map((char) => textWidth(ctx, char));
  const total = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursor, y);
    cursor += widths[i] + tracking;
  }
  return total;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function dotField(ctx, x, y, w, h, color, spacing, radius, alpha = 1, offset = 0) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let yy = y; yy <= y + h; yy += spacing) {
    for (let xx = x; xx <= x + w; xx += spacing) {
      const r = radius * (0.7 + 0.3 * Math.sin((xx + yy + offset) * 0.13));
      ctx.beginPath();
      ctx.arc(xx, yy, r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBarcode(ctx, x, y, w, h, color, seedText) {
  const rand = prng(hashString(seedText));
  ctx.save();
  ctx.fillStyle = color;
  let cursor = x;
  while (cursor < x + w - 2) {
    const bar = 1 + Math.floor(rand() * 4);
    const gap = 1 + Math.floor(rand() * 3);
    ctx.fillRect(cursor, y, Math.min(bar, x + w - cursor), h);
    cursor += bar + gap;
  }
  ctx.restore();
}

function drawIcon(ctx, name, cx, cy, size, color, bg) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(6, size * 0.055);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = size / 2;

  if (name === 'moon') {
    ctx.beginPath();
    ctx.arc(-r * 0.12, 0, r * 0.72, 0, TAU);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(r * 0.27, -r * 0.17, r * 0.62, 0, TAU);
    ctx.fill();
  } else if (name === 'clock') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.5);
    ctx.lineTo(0, 0);
    ctx.lineTo(r * 0.42, r * 0.24);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66);
      ctx.lineTo(Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75);
      ctx.stroke();
    }
  } else if (name === 'message') {
    roundRectPath(ctx, -r * 0.82, -r * 0.62, r * 1.64, r * 1.12, r * 0.22);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, r * 0.48);
    ctx.lineTo(-r * 0.56, r * 0.86);
    ctx.lineTo(-r * 0.08, r * 0.5);
    ctx.stroke();
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.46, -r * 0.24 + i * r * 0.36);
      ctx.lineTo(r * 0.46, -r * 0.24 + i * r * 0.36);
      ctx.stroke();
    }
  } else if (name === 'sun') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54);
      ctx.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
      ctx.stroke();
    }
  } else if (name === 'tape') {
    roundRectPath(ctx, -r * 0.86, -r * 0.56, r * 1.72, r * 1.12, r * 0.12);
    ctx.stroke();
    for (const x of [-r * 0.42, r * 0.42]) {
      ctx.beginPath();
      ctx.arc(x, 0, r * 0.24, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, 0, r * 0.055, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.56);
    ctx.lineTo(-r * 0.2, -r * 0.82);
    ctx.lineTo(r * 0.2, -r * 0.82);
    ctx.lineTo(r * 0.4, -r * 0.56);
    ctx.stroke();
  } else {
    for (let line = 0; line < 4; line++) {
      ctx.beginPath();
      const amp = r * (0.08 + line * 0.03);
      for (let x = -r * 0.85; x <= r * 0.85; x += 5) {
        const y = Math.sin(x * 0.08 + line * 1.7) * amp + (line - 1.5) * r * 0.22;
        if (x === -r * 0.85) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawChrome(ctx, content, tokens, bg) {
  const { ink, paper, muted, signal } = tokens.palette;
  const fg = bg === 'ink' ? paper : ink;
  const dim = bg === 'ink' ? muted : rgba(ink, 0.68);
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  tracked(ctx, 'SLEEPLESS EXCHANGE', 72, 124, { color: fg, size: 21, tracking: 3.2 });
  tracked(ctx, `${content.event.edition} / ${content.event.date}`, 1008, 124, {
    color: fg, size: 21, tracking: 2.2, align: 'right',
  });

  ctx.fillStyle = rgba(fg, 0.28);
  ctx.fillRect(72, 158, 936, 2);

  tracked(ctx, content.event.disclaimer, 72, 1720, { color: dim, size: 18, tracking: 2 });
  tracked(ctx, 'NO SIGNAL / NO MONEY', 1008, 1720, {
    color: dim, size: 18, tracking: 2, align: 'right',
  });

  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = fg;
  ctx.lineWidth = 2;
  for (const [x, y, sx, sy] of [
    [36, 36, 1, 1], [1044, 36, -1, 1], [36, 1884, 1, -1], [1044, 1884, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x + 18 * sx, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + 18 * sy);
    ctx.stroke();
  }

  // A small maker's tick that keeps the frame feeling like a printed sheet.
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = signal;
  ctx.fillRect(986, 1668, 22, 7);
  ctx.fillStyle = fg;
  ctx.fillRect(966, 1668, 14, 7);
  ctx.restore();
}

function drawGrain(ctx, textures, frame) {
  if (!textures?.grain) return;
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.115;
  const ox = (frame * 7) % 24;
  const oy = (frame * 11) % 24;
  ctx.drawImage(textures.grain, -ox, -oy, W + 24, H + 24);
  ctx.restore();
}

function drawEnteringTitle(ctx, text, x, baseline, fontSize, color, local, opts = {}) {
  const chars = Array.from(text);
  const stagger = opts.stagger ?? 0.055;
  const duration = opts.duration ?? 0.34;
  const drift = opts.drift ?? 150;
  const gap = opts.gap ?? 0;
  ctx.save();
  display(ctx, fontSize, 400);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const widths = chars.map((char) => textWidth(ctx, char));
  let cursor = x;
  for (let i = 0; i < chars.length; i++) {
    const p = clamp01((local - i * stagger) / duration);
    const e = easeOut(p);
    const dy = (1 - e) * drift * (i % 2 ? -1 : 1);
    ctx.globalAlpha = p;
    ctx.fillText(chars[i], cursor, baseline + dy);
    cursor += widths[i] + gap;
  }
  ctx.restore();
  return cursor - x - gap;
}

function splitTitle(title) {
  const chars = Array.from(title);
  const mid = Math.ceil(chars.length / 2);
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
}

function drawTitleShadow(ctx, text, x, y, size, color, local, opts = {}) {
  ctx.save();
  ctx.globalAlpha = 0.4;
  drawEnteringTitle(ctx, text, x + 10, y + 12, size, color, local, opts);
  ctx.restore();
}

function fitTwo(ctx, a, b, maxWidth, maxSize) {
  display(ctx, maxSize, 400);
  const w = Math.max(textWidth(ctx, a), textWidth(ctx, b));
  return w > maxWidth ? Math.floor(maxSize * maxWidth / w) : maxSize;
}

function drawArrowLine(ctx, x1, x2, y, color, width = 4, direction = 1) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  const head = 18;
  const tip = x2;
  ctx.beginPath();
  ctx.moveTo(tip, y);
  ctx.lineTo(tip - head * direction, y - head * 0.55);
  ctx.lineTo(tip - head * direction, y + head * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCountdown(ctx, t, content, tokens, frame) {
  const { ink, paper, signal, muted } = tokens.palette;
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, W, H);
  drawChrome(ctx, content, tokens, 'ink');

  dotField(ctx, 882, 790, 96, 560, signal, 24, 2.1, 0.55, t * 3);

  const clock = t < 0.5 ? '23:59:58' : t < 1 ? '23:59:59' : '00:00:00';
  const clockColor = t >= 1 ? signal : paper;
  tracked(ctx, 'DOORS OPEN IN', 540, 300, {
    color: signal, size: 25, tracking: 5, align: 'center',
  });
  mono(ctx, 176, 500);
  ctx.fillStyle = clockColor;
  ctx.textAlign = 'center';
  ctx.fillText(clock, 540, 645);
  ctx.fillStyle = rgba(paper, 0.2);
  ctx.fillRect(72, 706, 936, 2);

  const hooks = content.copy.hook;
  fillLeft(ctx, hooks[0] ?? '今晚', 72, 900, signal, 'display', 68);
  fitLine(ctx, hooks[1] ?? '不卖东西', 72, 1090, 936, 182, paper, 'display');
  fitLine(ctx, hooks[2] ?? '只换时间', 72, 1290, 936, 182, signal, 'display');

  tracked(ctx, 'SLEEP IN / SOUND OUT', 72, 1410, {
    color: paper, size: 26, tracking: 3.4,
  });
  tracked(ctx, `${content.event.doors} OPEN / ${content.event.close} CLOSE`, 1008, 1410, {
    color: muted, size: 26, tracking: 2.2, align: 'right',
  });

  // A twelve-tick strip acts as a tiny mechanical clock for the 1.5 s opening.
  const active = Math.min(11, Math.floor(t / 0.125));
  for (let i = 0; i < 12; i++) {
    const x = 72 + i * 79.5;
    const h = i === active ? 58 : i < active ? 30 : 16;
    ctx.fillStyle = i <= active ? signal : rgba(paper, 0.2);
    ctx.fillRect(x, 1650 - h, 5, h);
  }
  ctx.fillStyle = rgba(paper, 0.2);
  ctx.fillRect(72, 1660, 936, 2);
  tracked(ctx, content.event.edition, 1008, 1644, {
    color: muted, size: 17, tracking: 2.2, align: 'right',
  });
}

function drawTitle(ctx, t, content, tokens) {
  const { ink, paper, signal } = tokens.palette;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  drawChrome(ctx, content, tokens, 'paper');
  dotField(ctx, 80, 1510, 150, 130, ink, 22, 1.6, 0.16, t);

  const local = t - 1.5;
  const [partA] = splitTitle(content.event.title);
  const grow = easeOut(clamp01(local / 0.28));
  ctx.fillStyle = signal;
  ctx.fillRect(646, 296, 362, 430 * grow);

  const maxW = 930;
  const size = fitSize(ctx, partA, maxW, 330, 'display');
  drawEnteringTitle(ctx, partA, 72, 700, size, ink, local, { drift: 130, stagger: 0.055 });

  const words = content.event.latin.split(/\s+/);
  const latinA = words[0] ?? content.event.latin;
  const latinB = words.slice(1).join(' ') || '';
  const en = easeOut(clamp01((local - 0.14) / 0.4));
  ctx.save();
  ctx.globalAlpha = en;
  tracked(ctx, latinA, 72, 842 - (1 - en) * 18, {
    color: ink, size: 74, tracking: 8,
  });
  if (latinB) {
    tracked(ctx, latinB, 72, 930 - (1 - en) * 18, {
      color: ink, size: 74, tracking: 8,
    });
  }
  ctx.restore();

  ctx.fillStyle = ink;
  ctx.fillRect(72, 986, 936 * en, 3);

  const tagParts = content.event.tagline.split(/[，,]/).map((s) => s.trim()).filter(Boolean);
  const tp = easeOut(clamp01((local - 0.18) / 0.4));
  ctx.save();
  ctx.globalAlpha = tp;
  if (tagParts.length > 1) {
    fillLeft(ctx, tagParts[0], 72, 1082 - (1 - tp) * 22, ink, 'display', 60);
    fitLeftLast(ctx, tagParts.slice(1).join('，'), 72, 1162 - (1 - tp) * 22, 700, 60, signal);
  } else {
    fitLeftLast(ctx, content.event.tagline, 72, 1100, 700, 58, ink);
  }
  ctx.restore();

  // Weekday block.
  const block = easeOut(clamp01((local - 0.1) / 0.32));
  ctx.save();
  ctx.translate(1008, 1310);
  ctx.rotate((1 - block) * 0.04);
  ctx.translate(-1008, -1310);
  ctx.globalAlpha = block;
  ctx.fillStyle = ink;
  ctx.fillRect(786, 1092, 222, 222);
  fillCentered(ctx, content.event.weekday, 897, 1206, paper, 'mono', 92, 500);
  tracked(ctx, content.event.edition, 897, 1262, {
    color: signal, size: 22, tracking: 2.2, align: 'center',
  });
  ctx.restore();

  const dateReveal = easeOut(clamp01((local - 0.22) / 0.36));
  ctx.save();
  ctx.globalAlpha = dateReveal;
  tracked(ctx, content.event.date, 72, 1372, {
    color: ink, size: 86, tracking: 1.5,
  });
  ctx.fillStyle = signal;
  ctx.fillRect(72, 1404, 550 * dateReveal, 9);
  tracked(ctx, `${content.event.doors} — ${content.event.close}`, 72, 1488, {
    color: ink, size: 44, tracking: 1.2,
  });
  fitLeftLast(ctx, content.event.venue, 72, 1570, 700, 46, ink);
  tracked(ctx, 'A FICTIONAL NIGHT EXCHANGE', 72, 1642, {
    color: ink, size: 20, tracking: 3,
  });
  ctx.restore();
}

function fitLeftLast(ctx, text, x, y, maxWidth, maxSize, color) {
  return fitLine(ctx, text, x, y, maxWidth, maxSize, color, 'display');
}

function drawExchange(ctx, t, content, tokens) {
  const { ink, paper, signal } = tokens.palette;
  ctx.fillStyle = signal;
  ctx.fillRect(0, 0, W, H);
  drawChrome(ctx, content, tokens, 'signal');

  const local = t - 3.0;
  const [, partB] = splitTitle(content.event.title);
  const size = fitSize(ctx, partB, 930, 330, 'display');
  drawTitleShadow(ctx, partB, 72, 704, size, paper, local, { drift: 145, stagger: 0.055 });
  drawEnteringTitle(ctx, partB, 72, 704, size, ink, local, { drift: 145, stagger: 0.055 });

  tracked(ctx, '02 / EXCHANGE', 72, 294, { color: ink, size: 24, tracking: 3.4 });
  ctx.fillStyle = ink;
  ctx.fillRect(72, 316, 220, 3);

  const tag = content.event.tagline;
  const tagReveal = easeOut(clamp01((local - 0.16) / 0.36));
  ctx.save();
  ctx.globalAlpha = tagReveal;
  fitLine(ctx, tag, 72, 842 - (1 - tagReveal) * 18, 936, 56, ink, 'display');
  ctx.restore();

  const block = easeOut(clamp01((local - 0.12) / 0.36));
  ctx.save();
  ctx.globalAlpha = block;
  ctx.fillStyle = ink;
  ctx.fillRect(766, 910, 242, 242);
  fillCentered(ctx, '6H', 887, 1026, paper, 'mono', 124, 500);
  tracked(ctx, 'ONE NIGHT', 887, 1086, {
    color: signal, size: 22, tracking: 2.6, align: 'center',
  });
  ctx.restore();

  // Receipt-ribbon ticker: the only continuously moving element in this scene.
  const ledger = content.copy.ledger;
  const phrase = `${ledger.join(' / ')} / `;
  display(ctx, 86, 400);
  const unit = textWidth(ctx, phrase);
  const offset = ((local * 210) % unit);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 1432, W, 154);
  ctx.clip();
  ctx.fillStyle = paper;
  ctx.fillRect(0, 1432, W, 154);
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (let x = -unit - offset; x < W + unit; x += unit) {
    ctx.fillText(phrase, x, 1554);
  }
  ctx.restore();
  ctx.fillStyle = ink;
  ctx.fillRect(0, 1432, W, 5);
  ctx.fillRect(0, 1581, W, 5);

  tracked(ctx, 'NO MONEY / NO PHONE / NO SIGNAL', 540, 1668, {
    color: ink, size: 26, tracking: 2.4, align: 'center',
  });
}

function drawTradeIcon(ctx, name, x, y, accent, ink) {
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, 110, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = rgba(accent, 0.25);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 128, 0, TAU);
  ctx.stroke();
  ctx.restore();
  drawIcon(ctx, name, x, y, 150, accent, ink);
}

function drawTrades(ctx, t, content, tokens) {
  const { ink, paper, signal, acid, muted } = tokens.palette;
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, W, H);
  drawChrome(ctx, content, tokens, 'ink');

  const card = getTradeCardAt(t, content.trades.length);
  if (!card) return;
  const trade = content.trades[card.index];
  const accents = [signal, acid, paper];
  const accent = accents[card.index % accents.length];
  const alignRight = card.index % 2 === 1;
  const x = alignRight ? 1008 : 72;
  const local = clamp01(card.local);
  const rise = (1 - easeOut(clamp01(local / 0.22))) * 16;

  // A wide accent fingerprint and a faint ledger number give each 0.25 s card
  // its own silhouette without touching the background luminance.
  ctx.fillStyle = accent;
  ctx.fillRect(0, 188, 16, 1440);
  ctx.fillRect(alignRight ? 0 : 640, 1237, alignRight ? 280 : 368, 9);

  ctx.save();
  ctx.globalAlpha = 0.055;
  fillRight(ctx, String(card.index + 1).padStart(2, '0'), 1008, 1636, paper, 'mono', 610, 500);
  ctx.restore();

  tracked(ctx, 'TRADE', 88, 304, { color: accent, size: 24, tracking: 4 });
  tracked(ctx, `${String(card.index + 1).padStart(2, '0')} / ${String(card.count).padStart(2, '0')}`, 992, 304, {
    color: muted, size: 26, tracking: 2.4, align: 'right',
  });

  const iconX = alignRight ? 220 : 860;
  drawTradeIcon(ctx, trade.icon, iconX, 492 + rise, accent, ink);

  // Top-right card number is deliberately omitted here: the ledger code lives
  // on the bottom rail so it never collides with the icon ring.
  ctx.save();
  const labelX = alignRight ? 1008 : 72;

  if (alignRight) {
    fillRight(ctx, '用', labelX, 614 + rise, muted, 'display', 38);
  } else {
    fillLeft(ctx, '用', labelX, 614 + rise, muted, 'display', 38);
  }
  const size = fitTwo(ctx, trade.give, trade.get, 900, 196);
  display(ctx, size, 400);
  ctx.fillStyle = paper;
  ctx.textAlign = alignRight ? 'right' : 'left';
  ctx.fillText(trade.give, x, 800 + rise);

  drawArrowLine(ctx, alignRight ? 1008 : 72, alignRight ? 72 : 1008, 900, accent, 4, alignRight ? -1 : 1);
  if (alignRight) {
    fillRight(ctx, '换', labelX, 1016 + rise, muted, 'display', 38);
  } else {
    fillLeft(ctx, '换', labelX, 1016 + rise, muted, 'display', 38);
  }
  ctx.textAlign = alignRight ? 'right' : 'left';
  ctx.font = `400 ${size}px "Smiley Sans", "Noto Sans SC", sans-serif`;
  ctx.fillStyle = accent;
  ctx.fillText(trade.get, x, 1204 + rise);

  ctx.restore();

  fitLine(ctx, content.copy.closing, 72, 1430, 760, 36, paper, 'display');
  ctx.fillStyle = rgba(paper, 0.2);
  ctx.fillRect(72, 1474, 936, 2);

  fillRight(ctx, trade.id, 992, 1462, muted, 'mono', 22, 500);

  // Six ticks show which trade is on screen; extra data still cycles through the
  // same 1.5 s window.
  const barW = 90;
  const gap = 12;
  for (let i = 0; i < card.count; i++) {
    const bx = 72 + i * (barW + gap);
    const active = i === card.index;
    ctx.fillStyle = active ? accent : rgba(paper, 0.18);
    ctx.fillRect(bx, 1680, barW, active ? 10 : 4);
  }
}

function drawHours(ctx, t, content, tokens) {
  const { ink, paper, signal, muted } = tokens.palette;
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, W, H);
  drawChrome(ctx, content, tokens, 'ink');
  dotField(ctx, 830, 290, 150, 310, paper, 24, 1.4, 0.14, t);

  const local = t - 6;
  const arc = easeOut(clamp01(local / 0.9));
  const cx = 842;
  const cy = 488;
  ctx.save();
  ctx.strokeStyle = rgba(paper, 0.22);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 142, 0, TAU);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 156, cy + Math.sin(a) * 156);
    ctx.lineTo(cx + Math.cos(a) * 170, cy + Math.sin(a) * 170);
    ctx.stroke();
  }
  ctx.strokeStyle = signal;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, 142, -Math.PI / 2, -Math.PI / 2 + Math.PI * arc);
  ctx.stroke();
  ctx.restore();
  fillCentered(ctx, content.event.weekday, cx, 502, paper, 'mono', 38, 500);

  tracked(ctx, '04 / OPEN HOURS', 72, 302, { color: signal, size: 24, tracking: 3.6 });
  fillLeft(ctx, '只营业', 72, 506, paper, 'display', 98);

  ctx.save();
  ctx.translate(72, 1270);
  const pop = 1.04 - 0.04 * easeOut(clamp01(local / 0.28));
  ctx.scale(pop, pop);
  mono(ctx, 760, 500);
  ctx.fillStyle = signal;
  ctx.textAlign = 'left';
  ctx.fillText('6', 0, 0);
  ctx.restore();

  fillLeft(ctx, '小时', 602, 1212, paper, 'display', 224);
  ctx.fillStyle = signal;
  ctx.fillRect(602, 1262, 350, 8);

  tracked(ctx, content.event.date, 72, 1414, { color: paper, size: 82, tracking: 1.6 });
  tracked(ctx, `${content.event.doors} — ${content.event.close}`, 72, 1526, {
    color: muted, size: 56, tracking: 1.3,
  });
  fillRight(ctx, content.event.date.split('.')[0], 1008, 1526, signal, 'mono', 56, 500);

  const activeHour = Math.min(5, Math.floor(((t - 6) / 1.5) * 6));
  for (let i = 0; i < 6; i++) {
    const x = 72 + i * 165;
    ctx.fillStyle = i === activeHour ? signal : rgba(paper, 0.24);
    ctx.beginPath();
    ctx.arc(x, 1628, i === activeHour ? 13 : 7, 0, TAU);
    ctx.fill();
    tracked(ctx, `0${i}`, x, 1680, {
      color: i === activeHour ? signal : muted, size: 28, tracking: 1.5,
    });
  }
}

function drawVenue(ctx, t, content, tokens) {
  const { ink, paper, signal, muted } = tokens.palette;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  drawChrome(ctx, content, tokens, 'paper');

  const local = t - 7.5;
  const enter = easeOut(clamp01(local / 0.34));
  const entry = (1 - enter) * 170;
  const rotation = -0.032 + (1 - enter) * 0.032;

  fillLeft(ctx, '入场凭证', 72, 326, ink, 'display', 76);
  tracked(ctx, 'ADMIT ONE / ONE NIGHT ONLY', 1008, 300, {
    color: ink, size: 20, tracking: 2.2, align: 'right',
  });
  ctx.fillStyle = ink;
  ctx.fillRect(72, 352, 936, 2);

  ctx.save();
  ctx.translate(540, 985);
  ctx.rotate(rotation);
  ctx.translate(-540, -985 + entry);

  ctx.fillStyle = ink;
  roundRectPath(ctx, 82, 400, 916, 1170, 18);
  ctx.fill();
  ctx.strokeStyle = rgba(paper, 0.32);
  ctx.lineWidth = 2;
  roundRectPath(ctx, 100, 418, 880, 1134, 10);
  ctx.stroke();

  // Ticket header and perforation.
  tracked(ctx, 'ADMIT ONE', 146, 484, { color: signal, size: 26, tracking: 3.2 });
  tracked(ctx, `NO. ${content.event.edition.split(' ').pop()}`, 928, 484, {
    color: paper, size: 26, tracking: 2.2, align: 'right',
  });
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = rgba(paper, 0.35);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(146, 512);
  ctx.lineTo(934, 512);
  ctx.stroke();
  ctx.restore();

  const venueSize = fitSize(ctx, content.event.venue, 780, 146, 'display');
  fillLeft(ctx, content.event.venue.split(' ')[0] ?? content.event.venue, 146, 690, paper, 'display', venueSize);
  const suffix = content.event.venue.split(' ').slice(1).join(' ');
  if (suffix) {
    fitLine(ctx, suffix, 146, 880, 620, 200, signal, 'display');
  } else {
    fillLeft(ctx, '', 146, 880, signal, 'display', 200);
  }

  tracked(ctx, `${content.event.city} / ${content.event.date} / ${content.event.weekday}`, 146, 942, {
    color: muted, size: 27, tracking: 1.5,
  });
  const timeSize = fitSize(ctx, `${content.event.doors} — ${content.event.close}`, 780, 106, 'mono');
  tracked(ctx, `${content.event.doors} — ${content.event.close}`, 146, 1058, {
    color: paper, size: timeSize, tracking: 1.2,
  });
  ctx.fillStyle = rgba(paper, 0.28);
  ctx.fillRect(146, 1100, 788, 2);

  fillLeft(ctx, `仅 ${content.event.capacity} 人`, 146, 1208, signal, 'display', 78);
  fitLine(ctx, content.event.admission, 146, 1272, 700, 46, paper, 'display');
  tracked(ctx, `${content.copy.venue_note} / 非真实售票`, 146, 1322, {
    color: muted, size: 23, tracking: 2,
  });

  const barcodeW = 390 * easeOut(clamp01((local - 0.38) / 0.36));
  if (barcodeW > 12) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(146, 1344, barcodeW, 78);
    ctx.clip();
    drawBarcode(ctx, 146, 1344, 390, 78, paper, `${content.event.title}${content.event.date}${content.event.edition}`);
    ctx.restore();
  }
  tracked(ctx, content.copy.ticket_note, 146, 1464, {
    color: signal, size: 22, tracking: 2.2,
  });

  // "LIMITED / 60" stamp. It is deliberately not a QR code and has no ticket URL.
  const stamp = easeOut(clamp01((local - 0.55) / 0.28));
  if (stamp > 0) {
    ctx.save();
    ctx.translate(756, 1370);
    ctx.rotate(0.18 + (1 - stamp) * 0.25);
    ctx.globalAlpha = stamp;
    ctx.strokeStyle = signal;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 106 * (0.82 + stamp * 0.18), 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, TAU);
    ctx.strokeStyle = rgba(signal, 0.65);
    ctx.lineWidth = 2;
    ctx.stroke();
    fillCentered(ctx, 'LIMITED', 0, -28, signal, 'mono', 24, 500);
    fillCentered(ctx, String(content.event.capacity), 0, 54, signal, 'display', 92);
    fillCentered(ctx, `NO. ${content.event.edition.split(' ').pop()}`, 0, 83, signal, 'mono', 16, 500);
    ctx.restore();
  }
  ctx.restore();

  fillLeft(ctx, '只开一晚，带一小时没睡的时间来。', 72, 1648, ink, 'display', 38);
}

function drawFlash(ctx, t, content, tokens) {
  const { ink, paper, signal, acid, muted } = tokens.palette;
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, W, H);
  drawChrome(ctx, content, tokens, 'ink');

  const phrases = [
    content.copy.ledger[0],
    content.copy.ledger[1],
    content.copy.warning[0],
    content.copy.warning[1],
  ];
  const cues = ['DEPOSIT SLEEP', 'WITHDRAW SOUND', 'DO NOT SLEEP', 'JUST LISTEN'];
  const colors = [signal, acid, paper, signal];
  const index = Math.min(3, Math.floor((t - 9) / 0.375));
  const local = (t - 9) - index * 0.375;
  const text = phrases[index];
  const accent = colors[index];
  const align = index === 1 ? 'right' : index === 2 ? 'center' : 'left';
  const x = index === 1 ? 1008 : index === 2 ? 540 : 72;
  const baseline = [1000, 930, 1040, 968][index];
  const angle = [-0.014, 0.016, -0.01, 0.018][index];
  const size = fitSize(ctx, text, 910, 350, 'display');
  const pop = 1.06 - 0.06 * easeOut(clamp01(local / 0.07));

  tracked(ctx, cues[index], x, 402, {
    color: accent, size: 26, tracking: 4.2, align: align === 'right' ? 'right' : align === 'center' ? 'center' : 'left',
  });

  ctx.save();
  ctx.translate(x, baseline);
  ctx.rotate(angle);
  ctx.scale(pop, pop);
  display(ctx, size, 400);
  ctx.fillStyle = accent;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  const width = textWidth(ctx, text);
  ctx.fillText(text, 0, 0);
  ctx.fillStyle = rgba(accent, 0.9);
  const startX = align === 'right' ? -width : align === 'center' ? -width / 2 : 0;
  ctx.fillRect(startX, 42, width, 9);
  ctx.restore();

  // Frame marks and a low marquee keep the sequence physically anchored while
  // the giant words cut from one phrase to the next.
  ctx.fillStyle = accent;
  ctx.fillRect(72, 1560, 936, 4);
  const marquee = 'STAY AWAKE / DO NOT SLEEP / STAY AWAKE / ';
  tracked(ctx, marquee, 72, 1626, { color: accent, size: 24, tracking: 3.4 });
  fillRight(ctx, `${String(index + 1).padStart(2, '0')} / 04`, 1008, 1626, muted, 'mono', 24, 500);

  ctx.save();
  ctx.globalAlpha = 0.06;
  fillRight(ctx, String(index + 1).padStart(2, '0'), 1008, 1420, accent, 'mono', 520, 500);
  ctx.restore();
}

function drawLockup(ctx, t, content, tokens) {
  const { ink, paper, signal, muted } = tokens.palette;
  const localA = t - 10.5;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  drawChrome(ctx, content, tokens, 'paper');

  const titleSize = fitSize(ctx, content.event.title, 936, 162, 'display');
  drawEnteringTitle(ctx, content.event.title, 72, 584, titleSize, ink, localA, {
    drift: 90, stagger: 0.045, duration: 0.3,
  });

  const line = easeOut(clamp01((localA - 0.08) / 0.34));
  tracked(ctx, content.event.latin, 72, 666, {
    color: ink, size: 56, tracking: 5,
  });
  ctx.fillStyle = signal;
  ctx.fillRect(72, 700, 936 * line, 8);

  const reveal = easeOut(clamp01((localA - 0.12) / 0.38));
  ctx.save();
  ctx.globalAlpha = reveal;
  tracked(ctx, `${content.event.date} / ${content.event.weekday}`, 72, 832 - (1 - reveal) * 20, {
    color: ink, size: 56, tracking: 1.5,
  });
  const timeSize = fitSize(ctx, `${content.event.doors} — ${content.event.close}`, 936, 112, 'mono');
  tracked(ctx, `${content.event.doors} — ${content.event.close}`, 72, 958 - (1 - reveal) * 20, {
    color: ink, size: timeSize, tracking: 1.3,
  });
  fitLine(ctx, content.event.venue, 72, 1080, 650, 82, ink, 'display');
  tracked(ctx, `${content.event.city} / 仅 ${content.event.capacity} 人`, 72, 1146, {
    color: ink, size: 30, tracking: 1.8,
  });
  fitLine(ctx, content.event.admission, 72, 1248, 760, 50, signal, 'display');
  tracked(ctx, content.copy.closing, 72, 1314, {
    color: ink, size: 30, tracking: 1.2,
  });
  ctx.restore();

  const barcode = easeOut(clamp01((localA - 0.3) / 0.36));
  if (barcode > 0.05) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(72, 1382, 440 * barcode, 80);
    ctx.clip();
    drawBarcode(ctx, 72, 1382, 440, 80, ink, `${content.event.title}${content.event.date}`);
    ctx.restore();
    tracked(ctx, content.copy.ticket_note, 72, 1512, {
      color: ink, size: 22, tracking: 2.6,
    });
  }

  ctx.save();
  ctx.globalAlpha = reach(reveal, 0.4);
  ctx.fillStyle = ink;
  ctx.fillRect(786, 1370, 222, 222);
  fillCentered(ctx, content.event.edition.split(' ').pop(), 897, 1510, paper, 'mono', 128, 500);
  tracked(ctx, content.event.weekday, 897, 1554, {
    color: signal, size: 22, tracking: 3, align: 'center',
  });
  ctx.restore();

  fillLeft(ctx, '一个只营业 6 小时的虚构夜间交易所。', 72, 1660, ink, 'display', 34);

  // Last 0.6 s: stop on a clean invitation.
  if (t >= 11.4) {
    const localB = t - 11.4;
    const scale = 1.04 - 0.04 * easeOut(clamp01(localB / 0.14));
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, W, H);
    drawChrome(ctx, content, tokens, 'ink');
    ctx.save();
    ctx.translate(540, 800);
    ctx.scale(scale, scale);
    mono(ctx, 264, 500);
    ctx.fillStyle = paper;
    ctx.textAlign = 'center';
    ctx.fillText('00:00', 0, 0);
    display(ctx, 360, 400);
    ctx.fillStyle = signal;
    ctx.fillText('见', 0, 400);
    ctx.restore();
    tracked(ctx, content.event.latin, 540, 1364, {
      color: paper, size: 30, tracking: 4.4, align: 'center',
    });
    tracked(ctx, content.copy.closing, 540, 1438, {
      color: muted, size: 26, tracking: 1.5, align: 'center',
    });
    ctx.fillStyle = signal;
    ctx.fillRect(72, 1606, 936, 4);
  }
}

function reach(value, threshold) {
  return clamp01((value - threshold) / (1 - threshold));
}

const SCENE_RENDERERS = {
  countdown: drawCountdown,
  title: drawTitle,
  exchange: drawExchange,
  trades: drawTrades,
  hours: drawHours,
  venue: drawVenue,
  flash: drawFlash,
  lockup: drawLockup,
};

export function drawFrame(ctx, time, { content, tokens, textures }) {
  const t = Math.max(0, Math.min(DURATION - 1e-6, time));
  const scene = getSceneAt(t);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = tokens.palette.ink;
  ctx.fillRect(0, 0, W, H);
  SCENE_RENDERERS[scene.id](ctx, t, content, tokens, frameAt(t));
  drawGrain(ctx, textures, frameAt(t));
  ctx.restore();
}

export function describeFrame(time, content, tokens) {
  const t = Math.max(0, Math.min(DURATION - 1e-6, time));
  const scene = getSceneAt(t);
  const trade = getTradeCardAt(t, content.trades.length);
  return {
    time: t,
    frame: frameAt(t),
    sceneId: scene.id,
    sceneIndex: scene.index,
    sceneLabel: scene.label,
    tradeIndex: trade ? trade.index : null,
    tradeId: trade ? content.trades[trade.index].id : null,
    title: content.event.title,
    width: tokens.canvas.width,
    height: tokens.canvas.height,
    fps: tokens.canvas.fps,
    duration: tokens.canvas.duration,
    backgroundCutsPerSecond: BACKGROUND_CUTS.length,
  };
}

export { BACKGROUND_CUTS, TRADE_START, TRADE_END, TRADE_STEP };
