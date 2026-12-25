/**
 * Loads and validates the artist's inputs. No DOM code in this module so the
 * schema can also be exercised by `node --test`.
 */

export const ICONS = ['moon', 'clock', 'message', 'sun', 'tape', 'wave'];
export const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const HEX = /^#[0-9a-fA-F]{6}$/;
const DATE = /^(\d{4})\.(\d{2})\.(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isInt = (v) => Number.isInteger(v);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export class InputValidationError extends Error {
  constructor(errors) {
    super(`输入校验失败：${errors.join('；')}`);
    this.name = 'InputValidationError';
    this.errors = errors;
  }
}

export function validateContent(data) {
  const errors = [];
  if (!isObject(data)) return ['content.json 必须是对象'];

  const e = data.event;
  if (!isObject(e)) {
    errors.push('event 缺失');
  } else {
    for (const key of [
      'title', 'latin', 'edition', 'tagline', 'date', 'weekday', 'doors',
      'close', 'venue', 'city', 'admission', 'disclaimer',
    ]) {
      if (!isText(e[key])) errors.push(`event.${key} 必须是非空字符串`);
    }
    if (isText(e.date)) {
      const m = e.date.match(DATE);
      if (!m) {
        errors.push('event.date 必须是 YYYY.MM.DD');
      } else {
        const [, y, mo, d] = m.map(Number);
        const dt = new Date(Date.UTC(y, mo - 1, d));
        if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
          errors.push('event.date 不是有效的日历日期');
        } else if (isText(e.weekday) && castWeekday(dt.getUTCDay()) !== e.weekday) {
          errors.push(`event.weekday 与日期不符（应为 ${castWeekday(dt.getUTCDay())}）`);
        }
      }
    }
    if (isText(e.weekday) && !WEEKDAYS.includes(e.weekday)) {
      errors.push(`event.weekday 必须是 ${WEEKDAYS.join('/')}`);
    }
    for (const key of ['doors', 'close']) {
      if (!isText(e[key]) || !TIME.test(e[key])) errors.push(`event.${key} 必须是 24 小时制 HH:MM`);
    }
    if (isText(e.doors) && isText(e.close) && TIME.test(e.doors) && TIME.test(e.close) && e.doors === e.close) {
      errors.push('event.doors 与 event.close 不能相同');
    }
    if (!isInt(e.capacity) || e.capacity < 1 || e.capacity > 999) {
      errors.push('event.capacity 必须是 1–999 的整数');
    }
  }

  const copy = data.copy;
  if (!isObject(copy)) {
    errors.push('copy 缺失');
  } else {
    for (const key of ['hook', 'ledger', 'warning']) {
      if (!Array.isArray(copy[key]) || copy[key].length < 2 || copy[key].some((x) => !isText(x))) {
        errors.push(`copy.${key} 必须是至少两项的非空字符串数组`);
      }
    }
    for (const key of ['final', 'venue_note', 'ticket_note', 'closing']) {
      if (!isText(copy[key])) errors.push(`copy.${key} 必须是非空字符串`);
    }
  }

  if (!Array.isArray(data.trades) || data.trades.length < 1 || data.trades.length > 12) {
    errors.push('trades 必须是 1–12 项的数组');
  } else {
    const ids = new Set();
    data.trades.forEach((trade, i) => {
      if (!isObject(trade)) {
        errors.push(`trades[${i}] 必须是对象`);
        return;
      }
      if (!isText(trade.id)) errors.push(`trades[${i}].id 不能为空`);
      else if (ids.has(trade.id)) errors.push(`trades[${i}].id 重复：${trade.id}`);
      else ids.add(trade.id);
      for (const key of ['give', 'get']) {
        if (!isText(trade[key]) || trade[key].length > 24) {
          errors.push(`trades[${i}].${key} 必须是 1–24 字字符串`);
        }
      }
      if (!ICONS.includes(trade.icon)) errors.push(`trades[${i}].icon 必须是 ${ICONS.join('/')}`);
    });
  }

  return errors;
}

export function validateTokens(tokens) {
  const errors = [];
  if (!isObject(tokens)) return ['design-tokens.json 必须是对象'];
  const c = tokens.canvas;
  if (!isObject(c)) errors.push('canvas 缺失');
  else {
    if (c.width !== 1080 || c.height !== 1920) errors.push('canvas 必须固定为 1080×1920（本单规格）');
    if (c.fps !== 30) errors.push('canvas.fps 必须为 30（本单规格）');
    if (c.duration !== 12) errors.push('canvas.duration 必须为 12（本单规格）');
  }
  const p = tokens.palette;
  if (!isObject(p)) errors.push('palette 缺失');
  else {
    for (const key of ['ink', 'paper', 'signal', 'acid', 'muted']) {
      if (!HEX.test(p[key] ?? '')) errors.push(`palette.${key} 必须是 #RRGGBB`);
    }
  }
  const safe = tokens.safeArea;
  if (!isObject(safe)) errors.push('safeArea 缺失');
  else {
    for (const key of ['top', 'bottom', 'side']) {
      if (!isInt(safe[key]) || safe[key] < 0) errors.push(`safeArea.${key} 必须是非负整数`);
    }
    if (safe.side * 2 >= 1080) errors.push('safeArea.side 过大');
    if (safe.top + safe.bottom >= 1920) errors.push('safeArea 垂直边距过大');
  }
  if (!isObject(tokens.motion)) errors.push('motion 缺失');
  else {
    if (tokens.motion.bpm !== 120) errors.push('motion.bpm 必须为 120（本单规格）');
    if (tokens.motion.beatSeconds !== 0.5) errors.push('motion.beatSeconds 必须为 0.5');
    if (!isInt(tokens.motion.maxLuminanceCutsPerSecond)
      || tokens.motion.maxLuminanceCutsPerSecond < 1
      || tokens.motion.maxLuminanceCutsPerSecond > 3) {
      errors.push('motion.maxLuminanceCutsPerSecond 必须在 1–3 之间');
    }
  }
  if (!isObject(tokens.type) || !isText(tokens.type.display) || !isText(tokens.type.mono)) {
    errors.push('type.display 与 type.mono 必须命名字体');
  }
  return errors;
}

function castWeekday(day) {
  return WEEKDAYS[day];
}

export async function loadInputs() {
  const contentUrl = new URL('../../inputs/content.json', import.meta.url);
  const tokensUrl = new URL('../../inputs/design-tokens.json', import.meta.url);
  const [contentResponse, tokensResponse] = await Promise.all([
    fetch(contentUrl, { cache: 'no-store' }),
    fetch(tokensUrl, { cache: 'no-store' }),
  ]);
  if (!contentResponse.ok) throw new Error(`无法读取 content.json（HTTP ${contentResponse.status}）`);
  if (!tokensResponse.ok) throw new Error(`无法读取 design-tokens.json（HTTP ${tokensResponse.status}）`);
  let content;
  let tokens;
  try {
    [content, tokens] = await Promise.all([contentResponse.json(), tokensResponse.json()]);
  } catch (error) {
    throw new InputValidationError([`JSON 解析失败：${error.message}`]);
  }
  const errors = [...validateContent(content), ...validateTokens(tokens)];
  if (errors.length) throw new InputValidationError(errors);
  return { content, tokens };
}
