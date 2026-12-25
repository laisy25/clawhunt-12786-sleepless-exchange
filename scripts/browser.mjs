import { existsSync } from 'node:fs';
import { chromium } from 'playwright';

const candidates = [
  process.env.CHROME_PATH,
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

export function findSystemBrowser() {
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

export function findBrowserExecutable() {
  const system = findSystemBrowser();
  if (system) return system;
  try {
    const bundled = chromium.executablePath();
    if (bundled && existsSync(bundled)) return bundled;
  } catch {
    // Playwright's bundled browser is optional; the host browser may be used.
  }
  return null;
}

export async function launchBrowser() {
  // Rasterize the Canvas on the CPU. Chromium can produce different
  // anti-aliased pixels for rotated/scaled 2D drawing across GPU-backed runs;
  // frame capture and tests must be byte-stable across launches.
  const args = [
    '--disable-gpu',
    '--disable-accelerated-2d-canvas',
    '--force-device-scale-factor=1',
  ];
  const executablePath = findBrowserExecutable();
  if (executablePath) {
    return chromium.launch({ headless: true, executablePath, args });
  }
  try {
    return await chromium.launch({ headless: true, args });
  } catch (error) {
    throw new Error(
      '找不到 Chromium。请安装 Chrome/Edge，或运行 `npm run browser:install` 后重试。\n'
      + `原始错误：${error.message}`,
    );
  }
}
