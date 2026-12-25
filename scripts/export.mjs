import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { startServer } from './serve.mjs';
import { launchBrowser } from './browser.mjs';

const execFileAsync = promisify(execFile);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO = resolve(ROOT, 'inputs/audio/sleepless-exchange.wav');
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';
const DURATION = 12;
const FPS = 30;
const FRAME_COUNT = DURATION * FPS;

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback = null) => {
  const index = args.indexOf(name);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback;
};

const stillsArg = option('--stills', '') || '';
const stills = stillsArg
  ? stillsArg
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isFinite(value) && value >= 0 && value <= DURATION)
  : [];
const outDir = resolve(ROOT, option('--out', 'out'));
const stillsDir = resolve(ROOT, option('--stills-dir', 'inputs/styleframes'));
const framesDir = resolve(ROOT, option('--frames-dir', resolve(outDir, 'frames')));
const noVideo = flag('--no-video');
const keepFrames = flag('--keep-frames');
const wantStills = stills.length > 0;
const wantVideo = !noVideo;

if (!wantStills && !wantVideo) {
  console.error('Nothing to do. Pass --stills 0.75,2.25 or omit --no-video.');
  process.exit(2);
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

async function renderDataUrl(page, time, type, quality) {
  const dataUrl = await page.evaluate(({ t, mime, q }) => {
    window.__flash.renderAt(t);
    return document.getElementById('poster').toDataURL(mime, q);
  }, { t: time, mime: type, q: quality });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function fileHash(path) {
  return sha256(await readFile(path));
}

async function main() {
  const server = await startServer({ port: 0 });
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1200 },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const report = {
    generator: 'scripts/export.mjs',
    startedAt: new Date().toISOString(),
    durationSeconds: DURATION,
    fps: FPS,
    framesExpected: FRAME_COUNT,
    stills: [],
    video: null,
    consoleErrors,
    pageErrors,
  };

  try {
    await page.goto(`${server.url}/reference/?autoplay=0`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__flashReady === true, null, { timeout: 30000 });
    const state = await page.evaluate(() => window.__flash.getState());
    report.canvas = { width: state.width, height: state.height, fps: state.fps, duration: state.duration };

    if (wantStills) {
      await mkdir(stillsDir, { recursive: true });
      for (const [index, time] of stills.entries()) {
        const buffer = await renderDataUrl(page, time, 'image/png');
        const filename = `kf-${String(index + 1).padStart(2, '0')}-${time}s.png`;
        const target = resolve(stillsDir, filename);
        await writeFile(target, buffer);
        const frameState = await page.evaluate(() => window.__flash.getState());
        report.stills.push({
          index: index + 1,
          time,
          filename,
          scene: frameState.sceneId,
          width: state.width,
          height: state.height,
          bytes: buffer.length,
          sha256: sha256(buffer),
        });
        console.log(`still ${String(index + 1).padStart(2, '0')} ${time.toFixed(2)}s -> ${filename}`);
      }
      await writeFile(resolve(stillsDir, 'styleframes.json'), `${JSON.stringify({
        generatedBy: 'scripts/export.mjs from reference/src/draw-frame.js',
        note: 'Target keyframes rendered by the reference implementation. They are design targets, not textures.',
        times: stills,
        files: report.stills.map(({ filename, time, scene, sha256: hash }) => ({ filename, time, scene, sha256: hash })),
      }, null, 2)}\n`);
    }

    if (wantVideo) {
      await mkdir(outDir, { recursive: true });
      await mkdir(framesDir, { recursive: true });
      for (let frame = 0; frame < FRAME_COUNT; frame++) {
        const time = frame / FPS;
        const buffer = await renderDataUrl(page, time, 'image/jpeg', 0.94);
        await writeFile(resolve(framesDir, `frame-${String(frame).padStart(4, '0')}.jpg`), buffer);
        if (frame % 30 === 0 || frame === FRAME_COUNT - 1) {
          console.log(`frame ${String(frame + 1).padStart(3, '0')}/${FRAME_COUNT}`);
        }
      }

      const videoPath = resolve(outDir, 'sleepless-exchange-1080x1920-30fps.mp4');
      const ffmpegArgs = [
        '-y', '-hide_banner', '-loglevel', 'error',
        '-framerate', String(FPS),
        '-i', resolve(framesDir, 'frame-%04d.jpg'),
        '-i', AUDIO,
        '-frames:v', String(FRAME_COUNT),
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
        '-pix_fmt', 'yuv420p', '-r', String(FPS),
        '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
        '-t', String(DURATION), '-shortest', '-movflags', '+faststart',
        videoPath,
      ];
      await execFileAsync(FFMPEG, ffmpegArgs, { maxBuffer: 8 * 1024 * 1024 });
      const stat = await readFile(videoPath);
      let probe = null;
      try {
        const { stdout } = await execFileAsync(FFPROBE, [
          '-v', 'error', '-show_entries',
          'format=duration,size,bit_rate:stream=codec_name,codec_type,width,height,r_frame_rate,nb_frames,sample_rate,channels',
          '-of', 'json', videoPath,
        ], { maxBuffer: 4 * 1024 * 1024 });
        probe = JSON.parse(stdout);
      } catch (error) {
        report.ffprobeWarning = error.message;
      }
      report.video = {
        filename: 'sleepless-exchange-1080x1920-30fps.mp4',
        path: relative(ROOT, videoPath).replaceAll('\\', '/'),
        bytes: stat.length,
        sha256: sha256(stat),
        probe,
      };
      if (!keepFrames) await rm(framesDir, { recursive: true, force: true });
    }

    report.finishedAt = new Date().toISOString();
    await mkdir(outDir, { recursive: true });
    await writeFile(resolve(outDir, 'export-report.json'), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify({
      stills: report.stills.length,
      video: report.video ? {
        filename: report.video.filename,
        bytes: report.video.bytes,
        duration: report.video.probe?.format?.duration ?? null,
      } : null,
      pageErrors: pageErrors.length,
      consoleErrors: consoleErrors.length,
    }, null, 2));
    if (pageErrors.length || consoleErrors.length) {
      throw new Error(`Page reported errors: ${[...pageErrors, ...consoleErrors].join(' | ')}`);
    }
  } finally {
    await context.close();
    await browser.close();
    await server.close();
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
