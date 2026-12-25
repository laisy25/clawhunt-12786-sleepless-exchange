import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startServer } from '../scripts/serve.mjs';
import { launchBrowser } from '../scripts/browser.mjs';

const root = resolve(import.meta.dirname, '..');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const json = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));

async function capture(page, time, mime = 'image/jpeg', quality = 0.9) {
  return page.evaluate(({ t, type, q }) => {
    window.__flash.renderAt(t);
    return {
      state: window.__flash.getState(),
      data: document.getElementById('poster').toDataURL(type, q),
    };
  }, { t: time, type: mime, q: quality });
}

async function waitReady(page) {
  await page.waitForFunction(() => window.__flashReady === true, null, { timeout: 30000 });
}

test('reference acceptance', { timeout: 420000 }, async (t) => {
  const server = await startServer({ port: 0 });
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1200 },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const requests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => requests.push(request.url()));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await mkdir(resolve(root, 'out/test-artifacts'), { recursive: true });

  try {
    await page.goto(`${server.url}/reference/?autoplay=0`, { waitUntil: 'load' });
    await waitReady(page);
    const initial = await page.evaluate(() => window.__flash.getState());

    await t.test('metadata, dimensions and 360-frame timeline', async () => {
      assert.equal(initial.width, 1080);
      assert.equal(initial.height, 1920);
      assert.equal(initial.fps, 30);
      assert.equal(initial.duration, 12);
      assert.equal(initial.frameCount, 360);
      assert.equal(initial.playing, false);
      assert.equal(initial.muted, false);
      assert.equal(await page.locator('#poster').getAttribute('width'), '1080');
      assert.equal(await page.locator('#poster').getAttribute('height'), '1920');
      assert.equal(await page.locator('.scene-row').count(), 8);
      assert.equal(await page.locator('.trade-row').count(), 6);
      assert.equal(await page.locator('.thumb').count(), 8);
      assert.equal(await page.locator('video').count(), 0);
      assert.equal((await page.locator('#poster').getAttribute('aria-label')).includes('失眠者交易所'), true);
    });

    await t.test('the canvas is a rendered image, not a blank rectangle', async () => {
      const probe = await page.evaluate(() => {
        const canvas = document.getElementById('poster');
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let min = 255;
        let max = 0;
        let lit = 0;
        for (let i = 0; i < data.length; i += 4 * 997) {
          const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
          min = Math.min(min, v);
          max = Math.max(max, v);
          if (v > 128) lit++;
        }
        return { min, max, lit, samples: Math.floor(data.length / (4 * 997)) };
      });
      assert.ok(probe.max - probe.min > 100);
      assert.ok(probe.lit > 10);
      const image = await capture(page, 2.25, 'image/png');
      assert.ok(image.data.startsWith('data:image/png;base64,'));
      assert.ok(image.data.length > 100000);
    });

    await t.test('same time renders identical pixels after seeking away and back', async () => {
      const first = await capture(page, 2.333, 'image/png');
      await capture(page, 8.25, 'image/png');
      const second = await capture(page, 2.333, 'image/png');
      assert.equal(digest(first.data), digest(second.data));
      const again = await capture(page, 5.125, 'image/jpeg');
      const again2 = await capture(page, 5.125, 'image/jpeg');
      assert.equal(digest(again.data), digest(again2.data));
    });

    await t.test('all eight scene boundaries resolve at the right frame', async () => {
      const probes = await page.evaluate((times) => times.map((time) => {
        const state = window.__flash.renderAt(time);
        return { time, sceneIndex: state.sceneIndex, sceneId: state.sceneId, frame: state.frame };
      }), [0, 1.499, 1.5, 2.999, 3, 4.499, 4.5, 5.999, 6, 7.499, 7.5, 8.999, 9, 10.499, 10.5, 11.399, 11.4, 11.999, 12]);
      assert.deepEqual(probes.map((p) => p.sceneIndex), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 7, 7, 7]);
      assert.equal(probes.at(-1).frame, 359);
      assert.equal(probes.find((p) => p.time === 11.4).frame, 342);
    });

    await t.test('the six trade cards bind to content and 30 fps gives 8/7-frame alternation', async () => {
      const content = await json('inputs/content.json');
      for (let index = 0; index < content.trades.length; index++) {
        const state = await page.evaluate((time) => window.__flash.renderAt(time), 4.5 + index * 0.25 + 0.1);
        assert.equal(state.tradeIndex, index);
        assert.equal(state.tradeId, content.trades[index].id);
        assert.equal(state.trade.give, content.trades[index].give);
        assert.equal(state.trade.get, content.trades[index].get);
      }
      const after = await page.evaluate(() => window.__flash.renderAt(6));
      assert.equal(after.tradeIndex, null);
      const occupancy = await page.evaluate(() => {
        const counts = new Array(6).fill(0);
        for (let frame = 135; frame < 180; frame++) {
          const state = window.__flash.renderAt(frame / 30);
          counts[state.tradeIndex]++;
        }
        return counts;
      });
      assert.deepEqual(occupancy, [8, 7, 8, 7, 8, 7]);
      assert.equal(occupancy.reduce((a, b) => a + b, 0), 45);
      const hashes = [];
      for (let index = 0; index < content.trades.length; index++) {
        const shot = await capture(page, 4.5 + index * 0.25 + 0.1, 'image/jpeg');
        hashes.push(digest(shot.data));
      }
      assert.equal(new Set(hashes).size, 6, 'each trade card must have a distinct image');
    });

    await t.test('keyframes are visually distinct across the eight scenes', async () => {
      const times = [0.75, 2.25, 3.75, 4.625, 6.75, 8.25, 9.55, 11.05];
      const hashes = [];
      for (const time of times) {
        const shot = await capture(page, time, 'image/jpeg');
        hashes.push(digest(shot.data));
        assert.equal(shot.state.sceneIndex, times.indexOf(time) === -1 ? 0 : times.indexOf(time));
      }
      assert.equal(new Set(hashes).size, 8);
    });

    await t.test('play / pause / restart controls drive the clock', async () => {
      await page.evaluate(() => window.__flash.renderAt(0));
      await page.locator('#playBtn').click();
      await page.waitForTimeout(900);
      const playing = await page.evaluate(() => window.__flash.getState());
      assert.equal(playing.playing, true);
      assert.ok(playing.time > 0.4, `time should advance, got ${playing.time}`);
      await page.locator('#playBtn').click();
      const pausedA = await page.evaluate(() => window.__flash.getState());
      await page.waitForTimeout(250);
      const pausedB = await page.evaluate(() => window.__flash.getState());
      assert.equal(pausedA.playing, false);
      assert.ok(Math.abs(pausedB.time - pausedA.time) < 0.03, 'paused time must not drift');
      await page.locator('#restartBtn').click();
      assert.equal((await page.evaluate(() => window.__flash.getState())).time, 0);
    });

    await t.test('sound starts on a user gesture and follows the visual clock', async () => {
      await page.evaluate(() => window.__flash.renderAt(0));
      await page.locator('#playBtn').click();
      await page.waitForTimeout(900);
      const state = await page.evaluate(() => window.__flash.getState());
      assert.equal(state.playing, true);
      assert.equal(state.audio.paused, false, 'audio should be playing after a trusted click');
      assert.ok(Math.abs(state.audio.currentTime - state.time) < 0.06, `audio ${state.audio.currentTime} vs visual ${state.time}`);
      await page.evaluate(() => window.__flash.seekTo(7.0));
      await page.waitForTimeout(450);
      const afterSeek = await page.evaluate(() => window.__flash.getState());
      assert.ok(Math.abs(afterSeek.audio.currentTime - afterSeek.time) < 0.06, `after seek audio ${afterSeek.audio.currentTime} vs visual ${afterSeek.time}`);
      await page.locator('#playBtn').click();
    });

    await t.test('turning the loop off stops at the end card', async () => {
      await page.evaluate(() => window.__flash.renderAt(11.5));
      assert.equal(await page.locator('#loopBtn').getAttribute('aria-pressed'), 'true');
      await page.locator('#loopBtn').click();
      assert.equal(await page.locator('#loopBtn').getAttribute('aria-pressed'), 'false');
      await page.locator('#playBtn').click();
      await page.waitForTimeout(1000);
      const ended = await page.evaluate(() => window.__flash.getState());
      assert.equal(ended.loop, false);
      assert.equal(ended.playing, false);
      assert.equal(ended.time, 12);
      await page.locator('#loopBtn').click();
      assert.equal(await page.locator('#loopBtn').getAttribute('aria-pressed'), 'true');
    });

    await t.test('slider, scene row and storyboard clicks seek accurately', async () => {
      await page.evaluate(() => window.__flash.pause());
      await page.locator('.scene-row[data-scene="2"]').click();
      let state = await page.evaluate(() => window.__flash.getState());
      assert.ok(Math.abs(state.time - 3) < 0.001);
      assert.equal(state.sceneIndex, 2);

      await page.locator('#scrub').evaluate((input) => {
        input.value = '6.5';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      state = await page.evaluate(() => window.__flash.getState());
      assert.ok(Math.abs(state.time - 6.5) < 0.001);
      assert.equal(state.sceneIndex, 4);

      await page.locator('.thumb').nth(4).click();
      state = await page.evaluate(() => window.__flash.getState());
      assert.ok(Math.abs(state.time - 6.75) < 0.001);
      assert.equal(state.sceneIndex, 4);
    });

    await t.test('keyboard shortcuts cover transport, scrub, chapters, safe area and mute', async () => {
      await page.evaluate(() => {
        window.__flash.pause();
        window.__flash.renderAt(2.0);
        document.activeElement?.blur();
      });
      await page.keyboard.press('ArrowRight');
      assert.ok(Math.abs((await page.evaluate(() => window.__flash.getState())).time - 2.1) < 0.001);
      await page.keyboard.press('3');
      assert.ok(Math.abs((await page.evaluate(() => window.__flash.getState())).time - 3) < 0.001);
      await page.keyboard.press('Home');
      assert.equal((await page.evaluate(() => window.__flash.getState())).time, 0);
      await page.keyboard.press('g');
      assert.equal(await page.locator('#safeOverlay').isVisible(), true);
      await page.keyboard.press('g');
      assert.equal(await page.locator('#safeOverlay').isVisible(), false);
      const beforeMute = await page.evaluate(() => window.__flash.getState().muted);
      await page.keyboard.press('m');
      assert.equal((await page.evaluate(() => window.__flash.getState())).muted, !beforeMute);
      await page.keyboard.press('m');
      await page.keyboard.press('Space');
      await page.waitForTimeout(80);
      assert.equal((await page.evaluate(() => window.__flash.getState())).playing, true);
      await page.keyboard.press('Space');
      assert.equal((await page.evaluate(() => window.__flash.getState())).playing, false);
    });

    await t.test('safe-area overlay does not alter the exported canvas', async () => {
      await page.evaluate(() => window.__flash.renderAt(5.125));
      const before = await capture(page, 5.125, 'image/png');
      await page.locator('#safeBtn').click();
      assert.equal(await page.locator('#safeBtn').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#safeOverlay').isVisible(), true);
      const after = await page.evaluate(() => {
        window.__flash.renderAt(5.125);
        return document.getElementById('poster').toDataURL('image/png');
      });
      assert.equal(digest(before.data), digest(after));
      await page.locator('#safeBtn').click();
    });

    await t.test('frame export downloads a 1080x1920 PNG at the current time', async () => {
      await page.evaluate(() => window.__flash.renderAt(5.125));
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 10000 }),
        page.locator('#exportBtn').click(),
      ]);
      assert.match(download.suggestedFilename(), /sleepless-exchange-5_1[23]s\.png/);
      const target = resolve(root, 'out/test-artifacts/frame-export.png');
      await download.saveAs(target);
      const png = await readFile(target);
      assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
      assert.equal(png.readUInt32BE(16), 1080);
      assert.equal(png.readUInt32BE(20), 1920);
      assert.ok(png.length > 100000);
    });

    await t.test('storyboard thumbnails are real canvases with all eight images loaded', async () => {
      const thumbs = await page.evaluate(() => [...document.querySelectorAll('.thumb')].map((button) => {
        const img = button.querySelector('img');
        return { label: button.getAttribute('aria-label'), width: img.naturalWidth, height: img.naturalHeight, src: img.src.slice(0, 23) };
      }));
      assert.equal(thumbs.length, 8);
      assert.ok(thumbs.every((thumb) => thumb.width === 270 && thumb.height === 480));
      assert.ok(thumbs.every((thumb) => thumb.src === 'data:image/jpeg;base64,'));
      assert.ok(thumbs.every((thumb) => thumb.label && thumb.label.length > 0));
    });

    await t.test('audio metadata is 12 seconds and loads from the local package', async () => {
      const audio = await page.evaluate(async () => {
        const element = new Audio(new URL('../../inputs/audio/sleepless-exchange.wav', location.href).href);
        element.preload = 'auto';
        await new Promise((resolveLoad, rejectLoad) => {
          element.addEventListener('loadedmetadata', resolveLoad, { once: true });
          element.addEventListener('error', () => rejectLoad(new Error('audio failed to load')), { once: true });
          element.load();
        });
        return { duration: element.duration, readyState: element.readyState, src: element.src };
      });
      assert.ok(Math.abs(audio.duration - 12) < 0.01, `audio duration ${audio.duration}`);
      assert.ok(audio.readyState >= 1);
      assert.match(audio.src, /sleepless-exchange\.wav$/);
    });

    await t.test('every control has an accessible name', async () => {
      const names = await page.evaluate(() => [...document.querySelectorAll('button')].map((button) => (
        button.getAttribute('aria-label') ?? button.textContent.trim()
      )));
      assert.equal(names.length, 28);
      assert.ok(names.every((name) => name.length > 0));
      assert.equal(await page.locator('#scrub').getAttribute('aria-label'), '时间轴，0 到 12 秒');
      assert.equal(await page.locator('#poster').getAttribute('role'), 'img');
    });

    await t.test('the supplied content row count is reflected in the ledger panel', async () => {
      const rows = await page.evaluate(() => [...document.querySelectorAll('.trade-row')].map((row) => row.innerText));
      assert.equal(rows.length, 6);
      assert.ok(rows[0].includes('一场噩梦'));
      assert.ok(rows[0].includes('一段白噪音'));
      assert.ok(rows[5].includes('一整夜低频'));
    });

    await t.test('editing content.json changes titles, venue, date and trade length without touching code', async () => {
      const content = await json('inputs/content.json');
      const changed = structuredClone(content);
      changed.event.title = '深夜交易所';
      changed.event.date = '2028.02.29';
      changed.event.weekday = 'TUE';
      changed.event.venue = '旧码头 7 号仓';
      changed.event.capacity = 42;
      changed.trades = changed.trades.slice(0, 5);
      const changedPage = await context.newPage();
      await changedPage.route('**/inputs/content.json', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(changed),
      }));
      await changedPage.goto(`${server.url}/reference/?autoplay=0`, { waitUntil: 'load' });
      await waitReady(changedPage);
      const brand = await changedPage.locator('.brand h1').innerText();
      assert.equal(brand, '深夜交易所');
      const state = await changedPage.evaluate(() => window.__flash.renderAt(5.0));
      assert.equal(state.tradeIndex, 2);
      assert.equal(state.trade.give, changed.trades[2].give);
      const wrapped = await changedPage.evaluate(() => window.__flash.renderAt(5.75));
      assert.equal(wrapped.tradeIndex, 0, 'a five-item ledger must cycle to keep the 1.5 s window full');
      const exported = await changedPage.evaluate(() => window.__flash.getContent());
      assert.equal(exported.trades.length, 5);
      assert.equal(exported.event.venue, '旧码头 7 号仓');
      await changedPage.close();
    });

    await t.test('default motion starts playing, reduced motion starts paused but can be played', async () => {
      const normal = await context.newPage();
      const normalErrors = [];
      normal.on('pageerror', (error) => normalErrors.push(error.message));
      await normal.goto(`${server.url}/reference/`, { waitUntil: 'load' });
      await waitReady(normal);
      await normal.waitForTimeout(800);
      const auto = await normal.evaluate(() => window.__flash.getState());
      assert.equal(auto.playing, true);
      assert.ok(auto.time > 0.2);
      await normal.close();

      const reducedContext = await browser.newContext({ reducedMotion: 'reduce' });
      const reduced = await reducedContext.newPage();
      await reduced.goto(`${server.url}/reference/`, { waitUntil: 'load' });
      await waitReady(reduced);
      await reduced.waitForTimeout(300);
      const paused = await reduced.evaluate(() => window.__flash.getState());
      assert.equal(paused.reducedMotion, true);
      assert.equal(paused.playing, false);
      assert.equal(paused.audio?.paused, true);
      await reduced.locator('#playBtn').click();
      await reduced.waitForTimeout(500);
      assert.equal((await reduced.evaluate(() => window.__flash.getState())).playing, true);
      await reduced.context().close();
      assert.deepEqual(normalErrors, []);
    });

    await t.test('invalid content stops rendering and shows a readable error', async () => {
      const content = await json('inputs/content.json');
      const invalid = structuredClone(content);
      invalid.trades = [];
      const invalidPage = await context.newPage();
      await invalidPage.route('**/inputs/content.json', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(invalid),
      }));
      await invalidPage.goto(`${server.url}/reference/?autoplay=0`, { waitUntil: 'load' });
      await invalidPage.waitForSelector('#error:not([hidden])', { timeout: 15000 });
      const text = await invalidPage.locator('#error').innerText();
      assert.match(text, /trades/);
      assert.equal(await invalidPage.evaluate(() => typeof window.__flash), 'undefined');
      assert.equal(await invalidPage.locator('#loading').isHidden(), true);
    });

    await t.test('the page console is clean during these interactions', async () => {
      assert.deepEqual(pageErrors, []);
      assert.deepEqual(consoleErrors, []);
      const external = requests.filter((url) => !url.startsWith(server.url) && !url.startsWith('data:') && !url.startsWith('blob:'));
      assert.deepEqual(external, [], 'runtime must not request remote resources');
      await page.screenshot({ path: resolve(root, 'out/test-artifacts/page.png'), fullPage: true });
    });

    await t.test('two independent browser launches render byte-identical frames', async () => {
      const times = [0.75, 5.125, 8.25];
      const first = [];
      for (const time of times) first.push(digest((await capture(page, time, 'image/png')).data));

      const secondBrowser = await launchBrowser();
      try {
        const secondContext = await secondBrowser.newContext({
          viewport: { width: 1440, height: 1200 },
          deviceScaleFactor: 1,
          reducedMotion: 'no-preference',
        });
        const secondPage = await secondContext.newPage();
        const secondErrors = [];
        secondPage.on('pageerror', (error) => secondErrors.push(error.message));
        await secondPage.goto(`${server.url}/reference/?autoplay=0`, { waitUntil: 'load' });
        await waitReady(secondPage);
        const second = [];
        for (const time of times) second.push(digest((await capture(secondPage, time, 'image/png')).data));
        assert.deepEqual(second, first);
        assert.deepEqual(secondErrors, []);
        await secondContext.close();
      } finally {
        await secondBrowser.close();
      }
    });

    await t.test('the packaged stills manifest exists', async () => {
      const files = await readdir(resolve(root, 'inputs/styleframes'));
      for (let i = 1; i <= 8; i++) {
        const found = files.find((name) => name.startsWith(`kf-${String(i).padStart(2, '0')}-`) && name.endsWith('.png'));
        assert.ok(found, `missing kf-${String(i).padStart(2, '0')}-*.png`);
      }
      const manifest = await json('inputs/styleframes/styleframes.json');
      assert.equal(manifest.files.length, 8);
    });
  } finally {
    await context.close();
    await browser.close();
    await server.close();
  }
});
