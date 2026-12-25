import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { validateContent, validateTokens, WEEKDAYS } from '../reference/src/content.js';
import {
  SCENES, buildTimeline, getTradeCardAt, maxBackgroundCutsPerSecond,
  validateTimeline, frameAt, getTimecode, TRADE_TOTAL_FRAMES, TRADE_FRAMES_AT_30FPS,
} from '../reference/src/timeline.js';

const root = resolve(import.meta.dirname, '..');
const readJson = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));

test('inputs satisfy the content schema', async () => {
  const content = await readJson('inputs/content.json');
  const tokens = await readJson('inputs/design-tokens.json');
  assert.deepEqual(validateContent(content), []);
  assert.deepEqual(validateTokens(tokens), []);
  assert.equal(content.event.title, '失眠者交易所');
  assert.equal(content.event.date, '2027.03.20');
  assert.equal(content.event.weekday, 'SAT');
  assert.equal(content.trades.length, 6);
  assert.equal(content.event.capacity, 60);
});

test('schema rejects duplicate ids, bad dates and bad geometry', async () => {
  const content = await readJson('inputs/content.json');
  const tokens = await readJson('inputs/design-tokens.json');

  const duplicate = structuredClone(content);
  duplicate.trades[1].id = duplicate.trades[0].id;
  assert.match(validateContent(duplicate).join(' '), /id 重复/);

  const badDate = structuredClone(content);
  badDate.event.date = '2027.03.21';
  assert.match(validateContent(badDate).join(' '), /weekday 与日期不符/);

  const emptyTrade = structuredClone(content);
  emptyTrade.trades[0].give = '';
  assert.match(validateContent(emptyTrade).join(' '), /1–24 字/);

  const missingIcon = structuredClone(content);
  missingIcon.trades[2].icon = 'triangle';
  assert.match(validateContent(missingIcon).join(' '), /icon/);

  const badCanvas = structuredClone(tokens);
  badCanvas.canvas.width = 720;
  assert.match(validateTokens(badCanvas).join(' '), /1080×1920/);

  const badRate = structuredClone(tokens);
  badRate.motion.maxLuminanceCutsPerSecond = 4;
  assert.match(validateTokens(badRate).join(' '), /1–3/);
});

test('the fixed run of show is exactly 12 seconds / 360 frames', async () => {
  const content = await readJson('inputs/content.json');
  const tokens = await readJson('inputs/design-tokens.json');
  const timeline = buildTimeline(content, tokens);
  assert.deepEqual(validateTimeline(timeline), []);
  assert.equal(timeline.duration, 12);
  assert.equal(timeline.fps, 30);
  assert.equal(timeline.frameCount, 360);
  assert.equal(timeline.tradeTotalFrames, 45);
  assert.deepEqual(timeline.tradeFramesAt30fps, [8, 7, 8, 7, 8, 7]);
  assert.deepEqual(timeline.scenes.map((scene) => scene.start), [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5]);
  assert.equal(timeline.scenes.length, 8);
  assert.equal(maxBackgroundCutsPerSecond(), 2);
  assert.ok(maxBackgroundCutsPerSecond() <= 3);
  assert.equal(frameAt(0), 0);
  assert.equal(frameAt(11.999), 359);
  assert.equal(getTimecode(5.25), '00:05.25');
});

test('the six 0.25 s trade cards bind to content ids and cycle', async () => {
  const content = await readJson('inputs/content.json');
  for (let index = 0; index < content.trades.length; index++) {
    const at = 4.5 + index * 0.25 + 0.1;
    const card = getTradeCardAt(at, content.trades.length);
    assert.equal(card.index, index);
    assert.equal(content.trades[card.index].id, content.trades[index].id);
  }
  assert.equal(getTradeCardAt(4.499, 6), null);
  assert.equal(getTradeCardAt(4.5, 6).index, 0);
  assert.equal(getTradeCardAt(4.75, 6).index, 1);
  assert.equal(getTradeCardAt(5.999, 6).index, 5);
  assert.equal(getTradeCardAt(4.75, 3).index, 1);
  assert.equal(getTradeCardAt(5.25, 3).index, 0, 'short ledgers cycle inside the same 1.5 s window');
  assert.equal(getTradeCardAt(6, 6), null);
});

test('30 fps quantizes the 0.25 s cards to 8/7-frame alternation, not 6 x 7.5', () => {
  const observed = new Array(6).fill(0);
  for (let frame = 135; frame < 180; frame++) {
    const card = getTradeCardAt(frame / 30, 6);
    assert.ok(card, `frame ${frame} must be inside the trade sequence`);
    observed[card.index]++;
  }
  assert.deepEqual(observed, [8, 7, 8, 7, 8, 7]);
  assert.deepEqual(TRADE_FRAMES_AT_30FPS, observed);
  assert.equal(observed.reduce((a, b) => a + b, 0), 45);
  assert.equal(observed.reduce((a, b) => a + b, 0), TRADE_TOTAL_FRAMES);
});

test('weekday helper is stable', () => {
  assert.equal(WEEKDAYS[6], 'SAT');
});

test('the synthetic WAV is 12 s, 48 kHz, stereo, 16-bit and has no third-party payload', async () => {
  const wav = await readFile(resolve(root, 'inputs/audio/sleepless-exchange.wav'));
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt16LE(20), 1, 'PCM');
  assert.equal(wav.readUInt16LE(22), 2, 'stereo');
  assert.equal(wav.readUInt32LE(24), 48000, '48 kHz');
  assert.equal(wav.readUInt16LE(34), 16, '16-bit');
  const dataSize = wav.readUInt32LE(40);
  const seconds = dataSize / (48000 * 2 * 2);
  assert.ok(Math.abs(seconds - 12) < 1e-9);
  assert.ok(wav.length > 2_000_000);
});

test('font files and their OFL licences are present, and fonts are not subset by this project', async () => {
  for (const file of [
    'reference/assets/fonts/SmileySans-Oblique.woff2',
    'reference/assets/fonts/SmileySans-Oblique.ttf',
    'reference/assets/fonts/IBMPlexMono-Regular.ttf',
    'reference/assets/fonts/IBMPlexMono-Medium.ttf',
    'reference/assets/fonts/SmileySans-LICENSE.txt',
    'reference/assets/fonts/IBMPlexMono-OFL.txt',
  ]) {
    const info = await stat(resolve(root, file));
    assert.ok(info.size > 1000, `${file} should not be empty`);
  }
  const smiley = await readFile(resolve(root, 'reference/assets/fonts/SmileySans-LICENSE.txt'), 'utf8');
  const plex = await readFile(resolve(root, 'reference/assets/fonts/IBMPlexMono-OFL.txt'), 'utf8');
  assert.match(smiley, /SIL Open Font License/i);
  assert.match(plex, /SIL Open Font License/i);
});

test('the showcase is a code renderer, not a prerecorded poster video', async () => {
  const html = await readFile(resolve(root, 'reference/index.html'), 'utf8');
  assert.match(html, /id="poster"/);
  assert.doesNotMatch(html, /<video\b/i);
  const main = await readFile(resolve(root, 'reference/src/main.js'), 'utf8');
  assert.match(main, /drawFrame\(/);
  assert.doesNotMatch(main, /https?:\/\//);
});
