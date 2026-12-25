import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

/**
 * Sleepless Exchange — 12 second stereo bed.
 * Everything here is synthesized from sine, triangle, saw and deterministic noise.
 * No samples, loops or third-party recordings.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'inputs/audio/sleepless-exchange.wav');
const SR = 48000;
const DURATION = 12;
const N = SR * DURATION;
const TAU = Math.PI * 2;

const L = new Float64Array(N);
const R = new Float64Array(N);

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x) => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};

function hash01(i, salt = 0) {
  let x = Math.imul((i + 1) * 374761393 + salt * 668265263, 1274126177);
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967295;
}

function tone(start, dur, fn, pan = 0) {
  const s0 = Math.max(0, Math.floor(start * SR));
  const s1 = Math.min(N, Math.ceil((start + dur) * SR));
  const left = Math.cos((pan + 1) * Math.PI / 4);
  const right = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = s0; i < s1; i++) {
    const t = (i - s0) / SR;
    const v = fn(t, i);
    L[i] += v * left;
    R[i] += v * right;
  }
}

function kick(start, amp = 0.9, length = 0.42, pan = 0) {
  tone(start, length, (t) => {
    const env = Math.exp(-t * 13) * smooth(t / 0.004);
    const phase = TAU * (46 * t + 150 * (1 - Math.exp(-t * 26)) / 26);
    const click = hash01((start * SR + t * SR) | 0, 17) * Math.exp(-t * 160) * 0.18;
    return (Math.sin(phase) * env + click) * amp;
  }, pan);
}

function snare(start, amp = 0.35, pan = 0) {
  let hp = 0;
  let prev = 0;
  tone(start, 0.26, (t, i) => {
    const n = hash01(i, 231) * 2 - 1;
    hp = n - prev;
    prev = n;
    const env = Math.exp(-t * 27) * smooth(t / 0.002);
    const body = Math.sin(TAU * 185 * t) * Math.exp(-t * 40) * 0.38;
    return (hp * 0.38 + body) * env * amp;
  }, pan);
}

function hat(start, amp = 0.12, open = false, pan = 0) {
  let hp = 0;
  let prev = 0;
  tone(start, open ? 0.22 : 0.065, (t, i) => {
    const n = hash01(i, 907 + (start * 10 | 0)) * 2 - 1;
    hp = n - prev;
    prev = n;
    const env = Math.exp(-t * (open ? 20 : 70));
    return hp * env * amp;
  }, pan);
}

function tick(start, amp = 0.22, pan = 0, pitch = 1850) {
  tone(start, 0.055, (t) => {
    const env = Math.exp(-t * 95) * smooth(t / 0.001);
    return (Math.sin(TAU * pitch * t) * 0.8 + Math.sin(TAU * pitch * 2.04 * t) * 0.2) * env * amp;
  }, pan);
}

function boom(start, amp = 0.7) {
  tone(start, 1.1, (t) => {
    const env = Math.exp(-t * 3.4) * smooth(t / 0.006);
    const phase = TAU * (38 * t + 30 * (1 - Math.exp(-t * 12)) / 12);
    return Math.sin(phase) * env * amp;
  });
}

function whoosh(start, amp = 0.22, pan = 0) {
  let lp = 0;
  tone(start - 0.16, 0.46, (t) => {
    const u = clamp(t / 0.46);
    const env = Math.sin(Math.PI * u) ** 2;
    const n = hash01(((start * SR + t * SR) | 0), 443) * 2 - 1;
    lp = lp * 0.86 + n * 0.14;
    return lp * env * amp;
  }, pan);
}

function bassNote(start, dur, freq, amp = 0.32, pan = 0) {
  let lp = 0;
  tone(start, dur, (t) => {
    const env = smooth(t / 0.006) * Math.exp(-t * 5.5);
    const saw = ((freq * t) % 1) * 2 - 1;
    lp = lp * 0.9 + saw * 0.1;
    return (lp * 0.55 + Math.sin(TAU * freq * t) * 0.55) * env * amp;
  }, pan);
}

function pluck(start, freq, amp = 0.13, pan = 0, delay = true) {
  tone(start, 0.5, (t) => {
    const env = Math.exp(-t * 8.5) * smooth(t / 0.003);
    return (Math.sin(TAU * freq * t) + Math.sin(TAU * freq * 2 * t) * 0.22) * env * amp;
  }, pan);
  if (delay) {
    tone(start + 0.1875, 0.45, (t) => {
      const env = Math.exp(-t * 10);
      return Math.sin(TAU * freq * t) * env * amp * 0.33;
    }, -pan * 0.8);
    tone(start + 0.375, 0.4, (t) => {
      const env = Math.exp(-t * 13);
      return Math.sin(TAU * freq * t) * env * amp * 0.17;
    }, pan * 0.8);
  }
}

function padBar(start, dur, notes, amp = 0.085) {
  for (const [n, freq] of notes.entries()) {
    const pan = [-0.55, 0, 0.55][n % 3];
    tone(start, dur, (t) => {
      const attack = smooth(t / 0.35);
      const release = smooth((dur - t) / 0.55);
      const env = attack * release;
      const f = freq * (1 + (n - 1) * 0.0018);
      return (Math.sin(TAU * f * t) + Math.sin(TAU * f * 1.5 * t + 0.6) * 0.16) * env * amp;
    }, pan);
  }
}

// ——— 0.0–1.5: clock, dust, first hit ————————————————————————————————
boom(0.0, 0.55);
whoosh(0.0, 0.12);
for (let step = 0; step < 12; step++) {
  const t = step * 0.125;
  tick(t, step % 4 === 0 ? 0.22 : 0.1, step % 2 ? 0.3 : -0.3, 1700 + (step % 3) * 180);
}
for (let i = 0; i < 12; i++) {
  const t = 1.5 * (i / 12);
  if (i > 2) tick(t, 0.05, 0, 820);
}

// ——— 1.5–10.5: the engine ————————————————————————————————————————
const sceneHits = [1.5, 3.0, 6.0, 7.5, 9.0, 10.5];
for (const t of sceneHits) {
  boom(t, 0.58);
  whoosh(t, 0.2);
}
for (let beat = 3; beat < 21; beat++) {
  const t = beat * 0.5;
  if (t >= 4.5 && t < 6) continue;
  kick(t, beat % 4 === 0 ? 0.88 : 0.7);
}
for (let step = 3 * 8; step < 21 * 8; step++) {
  const t = step * 0.125;
  const inTrade = t >= 4.5 && t < 6;
  hat(t, inTrade ? 0.075 : (step % 2 ? 0.075 : 0.045), false, (step % 2 ? 0.3 : -0.3));
  if (inTrade && step % 2 === 0) tick(t, 0.16, -0.25, 1250 + (step % 3) * 100);
}
for (let beat = 3; beat < 21; beat += 2) {
  const t = beat * 0.5;
  if (t >= 4.5 && t < 6) continue;
  snare(t, 0.3, 0.1);
}

// Six 0.25 s trade hits: a small pressure pulse under each card.
for (let card = 0; card < 6; card++) {
  const t = 4.5 + card * 0.25;
  kick(t, 0.34, 0.22);
  tick(t + 0.06, 0.08, card % 2 ? 0.4 : -0.4, 980);
}

// Bass: six 2 s bars, 16th-note cuts.
const basses = [
  { root: 55.0, steps: '1010010100100100' },
  { root: 55.0, steps: '1010010100100100' },
  { root: 65.41, steps: '1010010100101000' },
  { root: 49.0, steps: '1001010100100100' },
  { root: 55.0, steps: '1010010100100100' },
  { root: 82.41, steps: '1001001001001000' },
];
for (let bar = 0; bar < 6; bar++) {
  for (let step = 0; step < 16; step++) {
    if (basses[bar].steps[step] !== '1') continue;
    const t = bar * 2 + step * 0.125;
    if (t < 1.5 || t >= 11.4) continue;
    if (t >= 4.5 && t < 6) continue;
    bassNote(t, 0.105, basses[bar].root, 0.28);
  }
}

// Pads: A minor / F / C / G / A minor / A minor.
const chords = [
  [[110.0, 130.81, 164.81]],
  [[110.0, 130.81, 164.81]],
  [[87.31, 110.0, 130.81]],
  [[130.81, 164.81, 196.0]],
  [[98.0, 123.47, 146.83]],
  [[110.0, 130.81, 164.81]],
];
for (let bar = 0; bar < 6; bar++) {
  padBar(bar * 2, 2, chords[bar][0], bar === 5 ? 0.1 : 0.075);
}

// Sparse high plucks: only in selected scenes, with two echo taps.
const arpNotes = [440, 523.25, 659.25, 587.33, 440, 329.63, 392, 523.25];
const arpTimes = [1.5, 1.75, 2.25, 2.5, 3.0, 3.25, 3.5, 3.75, 6.0, 6.5, 7.0, 9.0, 9.25, 9.5, 9.875];
for (const [i, t] of arpTimes.entries()) {
  pluck(t, arpNotes[i % arpNotes.length], 0.105, i % 2 ? 0.38 : -0.38);
}

// ——— 10.5–12: resolve and close ————————————————————————————————————
// A held minor chord with a slowly closing filter-like amplitude shape.
for (const [i, freq] of [110, 130.81, 164.81, 220].entries()) {
  tone(10.5, 1.4, (t) => {
    const env = smooth(t / 0.02) * smooth((1.4 - t) / 0.75);
    return (Math.sin(TAU * freq * t) + Math.sin(TAU * freq * 2.0 * t) * 0.1) * env * 0.09;
  }, (i - 1.5) * 0.35);
}
boom(11.4, 0.45);
tick(11.4, 0.2, 0, 2200);
for (let s = 0; s < 6; s++) tick(11.4 + s * 0.1, 0.045 - s * 0.006, 0, 900);

// ——— Master ————————————————————————————————————————————————————————
let peak = 0;
for (let i = 0; i < N; i++) {
  const fadeIn = Math.min(1, i / (SR * 0.006));
  const fadeOut = Math.min(1, (N - 1 - i) / (SR * 0.02));
  const g = fadeIn * fadeOut;
  L[i] = Math.tanh(L[i] * 1.25) * 0.9 * g;
  R[i] = Math.tanh(R[i] * 1.25) * 0.9 * g;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
if (peak > 0.94) {
  const k = 0.94 / peak;
  for (let i = 0; i < N; i++) { L[i] *= k; R[i] *= k; }
}

const bytes = Buffer.alloc(44 + N * 4);
bytes.write('RIFF', 0);
bytes.writeUInt32LE(36 + N * 4, 4);
bytes.write('WAVE', 8);
bytes.write('fmt ', 12);
bytes.writeUInt32LE(16, 16);
bytes.writeUInt16LE(1, 20);
bytes.writeUInt16LE(2, 22);
bytes.writeUInt32LE(SR, 24);
bytes.writeUInt32LE(SR * 4, 28);
bytes.writeUInt16LE(4, 32);
bytes.writeUInt16LE(16, 34);
bytes.write('data', 36);
bytes.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  bytes.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), 44 + i * 4);
  bytes.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), 46 + i * 4);
}

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, bytes);
const sha = createHash('sha256').update(bytes).digest('hex');
console.log(JSON.stringify({
  file: OUT,
  seconds: DURATION,
  sampleRate: SR,
  channels: 2,
  bits: 16,
  bytes: bytes.length,
  peak: Number(peak.toFixed(3)),
  sha256: sha,
}, null, 2));
