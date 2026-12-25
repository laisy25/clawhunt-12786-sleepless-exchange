# Fixed environment and reproducibility scope

## Tested stack

| Component | Version / identity |
| --- | --- |
| OS | Windows 11 家庭版, 10.0.26300 |
| Node.js | 24.14.0 |
| npm | 11.9.0 |
| npm lockfile | `package-lock.json` (2 packages; Playwright 1.66.1) |
| Browser | Google Chrome 159.0.8154.113 (system install) |
| Automation | Playwright 1.66.1, headless, `--disable-gpu --disable-accelerated-2d-canvas --force-device-scale-factor=1` |
| FFmpeg / ffprobe | 8.0.1-full_build-www.gyan.dev |
| Renderer | Canvas 2D on CPU rasterization |
| Reference build | 1080×1920, 30 fps, 360 frames, 12.000 s, H.264 + AAC |

Commands that produced this record:

```bash
npm ci --no-audit --no-fund
npm run doctor
npm test
node scripts/export.mjs --stills 0.75,2.25,3.75,4.625,6.75,8.25,9.55,11.05 --out out
node scripts/export.mjs --out out2
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate,nb_frames -of json reference/dist/sleepless-exchange-1080x1920-30fps.mp4
```

`npm run doctor` starts the detected browser, reports Chrome/Node/FFmpeg
versions, and exits non-zero if a prerequisite is missing. It does not install
software.

## Supported hosts and missing prerequisites

| Host | Status | Notes |
| --- | --- | --- |
| Windows 11 x64 | tested here | system Chrome 159, FFmpeg 8.0.1 |
| Windows 10/11 x64 other versions | expected, not pixel-verified | `npm run doctor`; system Chrome/Edge or `npm run browser:install` |
| macOS | command paths included, not verified | install Chrome/Edge or run `npm run browser:install`; `brew install ffmpeg` |
| Linux | command paths included, not verified | install Chrome/Chromium or run `npm run browser:install`; `sudo apt-get install -y ffmpeg` (or distro equivalent) |

Fallback browser installation: `npm run browser:install` downloads Playwright's
Chromium; `scripts/browser.mjs` then finds it if no system browser exists.
FFmpeg is optional for preview and `npm test`, mandatory for MP4 export. The
`ffmpeg`/`ffprobe` 8.0.1 full build used here is not distributed.
`ffmpeg` from a distribution may have a different component/licence mix; see
`THIRD_PARTY.md` for the codec/patent disclosure.

## What is pinned

- npm dependencies: `package-lock.json`.
- Canvas path: CPU 2D flags in `scripts/browser.mjs` (needed; GPU rasterization
  changed the rotated ticket frame across launches).
- Frame output: deterministic `drawFrame(ctx, time, ...)`, no `Math.random()`
  or wall-clock use; seeded grain and barcode functions.
- Audio: regenerated from `scripts/build-audio.mjs`; WAV hash in
  `docs/provenance.md`.

## What is not pinned

- The **browser binary** is a host dependency, not shipped here. Chrome 159 on
  this Windows host produced the recorded MP4/PNG hashes. A different Chrome,
  OS, or FFmpeg version may produce different anti-aliased pixels/bitstreams.
  It is expected to start and export successfully, but cross-environment
  byte-identity is **not** claimed.
- FFmpeg is a host dependency. Its codec version affects the H.264/AAC
  bitstream; only the decoded dimensions, frame count, duration, and codec
  identity are cross-version assertions.
- No Docker image is included. This file makes the tested stack explicit instead
  of implying that `npm ci` alone pins the browser and encoder.

## Scope of evidence

- **In-environment determinism:** proven by tests at 2.333 s / 5.125 s and by
  two independent Chrome launches at 0.75 / 5.125 / 8.25 s; full MP4 hashes from
  repeated exports also matched in this exact stack.
- **Clean install:** proven by `npm ci` followed by the suite and export.
- **Cross-environment byte identity:** not claimed. A reviewer using a different
  browser/encoder should treat theme, text, timing and structural checks as
  portable, and re-baseline frame hashes/MP4 hash for that environment.
