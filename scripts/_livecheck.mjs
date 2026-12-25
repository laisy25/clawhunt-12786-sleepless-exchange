import { chromium } from 'playwright';

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  args: ['--disable-gpu', '--disable-accelerated-2d-canvas', '--force-device-scale-factor=1'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
await page.goto('https://laisy25.github.io/clawhunt-12786-sleepless-exchange/reference/?autoplay=0', { waitUntil: 'load' });
await page.waitForFunction(() => window.__flashReady === true, null, { timeout: 30000 });
await page.locator('#playBtn').click();
await page.waitForTimeout(900);
const playing = await page.evaluate(() => window.__flash.getState());
await page.evaluate(() => window.__flash.seekTo(7.0));
await page.waitForTimeout(450);
const afterSeek = await page.evaluate(() => window.__flash.getState());
console.log(JSON.stringify({
  title: await page.title(),
  playing: { time: playing.time, audio: playing.audio },
  afterSeek: { time: afterSeek.time, audio: afterSeek.audio },
  ready: await page.evaluate(() => window.__flashReady),
  errors,
}, null, 2));
await browser.close();
