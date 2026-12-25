/**
 * Fixed run-of-show for the 12 second poster.
 * All times are seconds from the first frame. The 0.25 s trade cards are
 * continuous-time boundaries; at 30 fps they sample as 8/7-frame alternation
 * (45 frames total), not as six exact 7.5-frame integers.
 */

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const DURATION = 12;
export const BPM = 120;

export const SCENES = [
  { id: 'countdown', index: 0, start: 0, end: 1.5, label: '23:59:58', short: '倒计时' },
  { id: 'title', index: 1, start: 1.5, end: 3, label: '失眠者', short: '标题' },
  { id: 'exchange', index: 2, start: 3, end: 4.5, label: '交易所', short: '交易所' },
  { id: 'trades', index: 3, start: 4.5, end: 6, label: '六组交换', short: '交换' },
  { id: 'hours', index: 4, start: 6, end: 7.5, label: '只营业 6 小时', short: '营业时间' },
  { id: 'venue', index: 5, start: 7.5, end: 9, label: '河岸仓库 3 号门', short: '凭证' },
  { id: 'flash', index: 6, start: 9, end: 10.5, label: '收睡眠 / 放声音', short: '快闪' },
  { id: 'lockup', index: 7, start: 10.5, end: 12, label: '00:00 见', short: '收尾' },
];

export const TRADE_START = 4.5;
export const TRADE_STEP = 0.25;
export const TRADE_END = 6;
export const TRADE_TOTAL_FRAMES = 45;
// 0.25 s is 7.5 frames at 30 fps. Sampling the continuous timeline at integer
// frames therefore yields six cards of 8,7,8,7,8,7 frames, not 6 x 7.5.
export const TRADE_FRAMES_AT_30FPS = [8, 7, 8, 7, 8, 7];
export const END_CARD_AT = 11.4;

/** Full-field luminance cuts, used by the flash-safety check. */
export const BACKGROUND_CUTS = [0, 1.5, 3, 4.5, 7.5, 9, 10.5, 11.4];

export function sceneIndexAt(time) {
  const t = Math.max(0, Math.min(DURATION - 1e-9, time));
  for (let i = SCENES.length - 1; i >= 0; i--) {
    if (t >= SCENES[i].start) return i;
  }
  return 0;
}

export function getSceneAt(time) {
  return SCENES[sceneIndexAt(time)];
}

export function getTradeCardAt(time, count) {
  if (!Number.isInteger(count) || count < 1) return null;
  if (time < TRADE_START || time >= TRADE_END) return null;
  const index = Math.floor((time - TRADE_START) / TRADE_STEP) % count;
  return {
    index,
    count,
    local: ((time - TRADE_START) % TRADE_STEP) / TRADE_STEP,
    start: TRADE_START + Math.floor((time - TRADE_START) / TRADE_STEP) * TRADE_STEP,
  };
}

export function frameAt(time, fps = FPS) {
  return Math.min(Math.floor(DURATION * fps) - 1, Math.max(0, Math.floor(time * fps)));
}

export function maxBackgroundCutsPerSecond(cuts = BACKGROUND_CUTS) {
  let max = 0;
  for (const start of cuts) {
    const count = cuts.filter((t) => t >= start && t < start + 1).length;
    max = Math.max(max, count);
  }
  return max;
}

export function buildTimeline(content, tokens) {
  return {
    width: tokens.canvas.width,
    height: tokens.canvas.height,
    fps: tokens.canvas.fps,
    duration: tokens.canvas.duration,
    bpm: tokens.motion.bpm,
    frameCount: tokens.canvas.fps * tokens.canvas.duration,
    scenes: SCENES.map((scene) => ({ ...scene })),
    tradeStart: TRADE_START,
    tradeStep: TRADE_STEP,
    tradeEnd: TRADE_END,
    tradeTotalFrames: TRADE_TOTAL_FRAMES,
    tradeFramesAt30fps: [...TRADE_FRAMES_AT_30FPS],
    endCardAt: END_CARD_AT,
    tradeCount: content.trades.length,
    maxBackgroundCutsPerSecond: maxBackgroundCutsPerSecond(),
  };
}

export function validateTimeline(timeline) {
  const errors = [];
  if (timeline.duration !== 12) errors.push('timeline.duration 必须为 12');
  if (timeline.fps !== 30) errors.push('timeline.fps 必须为 30');
  if (timeline.frameCount !== 360) errors.push('timeline.frameCount 必须为 360');
  if (timeline.width !== 1080 || timeline.height !== 1920) errors.push('timeline 尺寸必须为 1080×1920');
  if (timeline.maxBackgroundCutsPerSecond > 3) errors.push('全屏亮度切点超过每秒 3 次');
  if (timeline.tradeCount < 1) errors.push('tradeCount 必须至少为 1');
  return errors;
}

export function getTimecode(time) {
  const safe = Math.max(0, Math.min(DURATION, time));
  const seconds = Math.floor(safe);
  const hundredths = Math.floor((safe - seconds) * 100);
  return `00:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}
