# Requirement traceability

This table maps the three rounds in [../briefs/original-request.md](../briefs/original-request.md)
to the delivered implementation, tests and rubric. It is a traceability aid, not
a second source of requirements.

## Round 1 — a moving street poster

| Brief requirement | Delivered in | Automated check | Rubric |
| --- | --- | --- | --- |
| 12 s, 1080×1920, 30 fps, 120 BPM; 8 hard cuts at 0 / 1.5 / 3 / 4.5 / 6 / 7.5 / 9 / 10.5 s | `reference/src/timeline.js` (`SCENES`, `DURATION`, `FPS`); `drawFrame(ctx,t)` dispatch | `metadata, dimensions and 360-frame timeline`; `all eight scene boundaries resolve at the right frame` | V1, Q1, Q2 |
| Six trade cards in 4.5–6.0 s; order from `content.json`; 0.25 s continuous boundaries | `getTradeCardAt(t, count)`; `drawTrades()`; `TRADE_FRAMES_AT_30FPS`; `beat-map.json` | `the six trade cards bind to content and 30 fps gives 8/7-frame alternation`; `30 fps quantizes ...` | V5, Q3 |
| Title, date, weekday, doors/close, venue, city, 60-person cap and admission on screen | `drawTitle`, `drawExchange`, `drawHours`, `drawVenue`, `drawLockup`; `content.json` | keyframe/canvas checks; `the supplied content row count...`; visual review | V1–V6, V10 |
| No scannable QR; decorative barcode must say `NOT A TICKET` | `drawBarcode` + `drawVenue`/`drawLockup` labels; no QR library or URL | V6 manual check; `no <video>`/source check | V6 |
| Use the provided audio only | `scripts/build-audio.mjs`; `inputs/audio/sleepless-exchange.wav`; HTMLAudioElement in `main.js` | `audio metadata is 12 seconds and loads...`; `sound starts on a user gesture...` | F9, Q6 |
| 12 s H.264+AAC MP4 and PNG stills | `scripts/export.mjs`; `reference/dist/*.mp4`; `npm run export/verify` | `npm run verify`; ffprobe metadata | F7, F8, Q5, Q10 |

## Round 2 — make it a ledger, make it survive pause

| Brief requirement | Delivered in | Automated check | Rubric |
| --- | --- | --- | --- |
| Title enters by typographic displacement/overlap, not blur | per-character entrance in `drawEnteringTitle`, orange overlap block in `drawTitle`, paper offset in `drawExchange` | keyframe image hashes; video/visual review | V3, V4, V12 |
| Six cards distinguish accent/icon/alignment; hard cuts, no crossfade | `drawTrades` accents `[signal, acid, paper]`, icons, alternating alignment; no fade | six trade card image hashes are distinct; 45-frame occupancy | V5, Q3 |
| Venue page as a ticket: venue/time/capacity/admission/barcode; `NOT A TICKET` | `drawVenue`; `LIMITED / 60` stamp; decorative barcode | visual review; `V6` example; no QR source | V6 |
| No real brands/people/sites/contact; fictional date/location | `content.json`; no external images/links; README/provenance | no remote request test; asset manifest; manual | V6, S3, S4 |
| Eight target styleframes for layout/type/safe-area | `inputs/styleframes/`; `scripts/export.mjs`; `styleframes.json` | `keyframes are visually distinct...`; `the packaged stills manifest exists` | V2, V8 |

## Round 3 — verifiable reference

| Brief requirement | Delivered in | Automated check | Rubric |
| --- | --- | --- | --- |
| Play/pause, 0–12 s scrub, 8 chapters, 8 storyboards, G safe area, PNG frame | `main.js`; `index.html`; `style.css` | play/pause/restart, slider/chapter/storyboard, safe-area/export checks | F2–F7 |
| Space, arrows, Home/End, 1–8; G and M; no input hijack | keydown handler in `main.js` | keyboard subtest | F5 |
| `prefers-reduced-motion`: start paused; still playable | `reducedMotion` detection + initial state; CSS reduced-motion | `default motion starts playing, reduced motion starts paused...` | F2, F14 |
| Audio mute/unmute and time sync after seek/chapter | `toggleMute`, `syncAudioTime`, `tick` drift check | sound-follow test; audio metadata test | F9 |
| Content-driven title/date/venue/trades; variable length cycles in 1.5 s | `content.js`, `timeline.js`, `main.js`; 5-card test | `editing content.json...`; cycle checks | F10 |
| Invalid content shows readable error, no half poster | `validateContent`, `validateTokens`; `showError`; `role=alert` | `invalid content stops rendering...` | F11 |
| 360 frames / 30 fps / 12.000 s / H.264+AAC export; determinism | `scripts/export.mjs`, CPU-raster flags, `drawFrame` deterministic inputs | ffprobe; same-time PNG hashes; two-launch hash test; two full MP4 hashes | F8, Q1, Q4, Q5 |
| Accessibility names/roles | buttons, canvas role/label, `aria-current`, live status | `every control has an accessible name` | F13 |
| Flash safety ≤3 full-field luminance cuts/s | `BACKGROUND_CUTS`; dark trade cards; no video replacement | source assertion; visual/video review | V7, Q7 |
| License + AI training/redistribution | `LICENSE-CODE.md`, `LICENSE-ASSETS.md`, `THIRD_PARTY.md`, manifest | asset/hash review | S1–S8, P9 |

## 30 fps quantization

- 0.25 s × 30 fps = 7.5 frames. Six cards occupy 45 frames in 4.5–6.0 s.
- The continuous boundaries remain at 4.5 / 4.75 / 5.0 / 5.25 / 5.5 / 5.75 / 6.0.
- Sampling frames 135–179 yields card counts `[8,7,8,7,8,7]`; it is not six
  exact integer-length 0.25 s segments. This is intentional and tested both in
  the pure model and through the browser `renderAt(frame/30)`.
