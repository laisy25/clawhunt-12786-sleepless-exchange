import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { findBrowserExecutable, launchBrowser } from './browser.mjs';

const problems = [];
const major = Number(process.versions.node.split('.')[0]);
if (major < 20) problems.push(`Node.js 20+ required; found ${process.versions.node}`);

const browserPath = findBrowserExecutable();
let browserVersion = null;
if (browserPath) {
  try {
    const browser = await launchBrowser();
    browserVersion = await browser.version();
    await browser.close();
  } catch (error) {
    problems.push(`Browser found at ${browserPath}, but it failed to launch: ${error.message}`);
  }
} else {
  problems.push('No Chrome/Edge/Playwright Chromium found. Run `npm run browser:install` or install Chrome/Edge.');
}

function toolVersion(bin, args = ['-version']) {
  const result = spawnSync(bin, args, { encoding: 'utf8' });
  if (result.error || result.status !== 0) return null;
  return `${result.stdout || result.stderr}`.split(/\r?\n/)[0].trim();
}

const ffmpeg = toolVersion('ffmpeg');
const ffprobe = toolVersion('ffprobe');
if (!ffmpeg) problems.push('ffmpeg not found. Install it to produce the MP4 (preview and npm test do not need it).');
if (!ffprobe) problems.push('ffprobe not found. Install FFmpeg tools to inspect the MP4.');

console.log(JSON.stringify({
  platform: `${os.platform()} ${os.release()} (${os.arch()})`,
  node: process.versions.node,
  npm: process.env.npm_config_user_agent || null,
  browser: browserPath ? { path: browserPath, version: browserVersion } : null,
  ffmpeg,
  ffprobe,
  ok: problems.length === 0,
  problems,
  installHints: {
    browser: 'npm run browser:install (Playwright Chromium), or install Chrome/Edge',
    ffmpegWindows: 'winget install --id Gyan.FFmpeg -e',
    ffmpegMacos: 'brew install ffmpeg',
    ffmpegDebian: 'sudo apt-get install -y ffmpeg',
  },
}, null, 2));

if (problems.length) process.exitCode = 1;
