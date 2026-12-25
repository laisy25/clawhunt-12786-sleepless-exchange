# Public repository scope

This repository is the public task package for **B1 Visual Coding · 快闪海报 ·
困难 · #03775**:

- Code repository: <https://github.com/laisy25/clawhunt-12786-sleepless-exchange>
- Live reference player: <https://laisy25.github.io/clawhunt-12786-sleepless-exchange/reference/>
- Initial public commit: `0d08e5a` (2026-12-25)

## What was checked before publishing

- The repository contains only this task package: `README.md`, `TASK.md`,
  `briefs/`, `inputs/`, `reference/`, `rubric.md`, `scripts/`, `tests/`,
  `docs/`, `licenses/`, the package manifests and root redirect.
- It does **not** contain `submission.json`, bidding/review records, the
  internal pricing basis, or any owner-level notes.
- No real client, venue, ticket, person, contact, production data, credential,
  personal data, or real QR code is included. The event is fictional.
- Third-party creative material: only the two OFL fonts (unmodified, with
  licences). Playwright is a dev dependency; Chrome/Edge, Node and FFmpeg are
  host tools. The codec/patent disclosure is in `THIRD_PARTY.md`.
- Original code is MIT; original media/data/docs are CC BY 4.0, with an
  author statement that training/evaluation/modification uses are permitted.
  CC BY 4.0 itself has no field-of-use limitation.

This is a scope/authorisation check for the repository, not a legal opinion.
The source-path limits in `docs/provenance.md` remain: this is an original
fictional event authored by an AI agent, not a redacted real commission and not
a human designer's real-project portfolio. Publishing it does not change that.

The reference solution is intentionally included: this order asks for a
reference implementation and a rubric, not a hidden test item. If a downstream
benchmark needs the reference withheld, use a private evaluation copy rather
than this public repository.

## Live-player verification

The live GitHub Pages player was opened in headless Chrome 159 on 2026-12-25:

- `window.__flashReady` became true; page title was
  `失眠者交易所 / SLEEPLESS EXCHANGE — Reference Master`.
- No page errors or console errors.
- `renderAt(5.125)` reported scene 3, trade index 2, trade id `T-003`.
- Clicking play advanced the visual clock; after 0.9 s the state was
  `time=0.9177`, `audio.currentTime=0.8862` (difference 0.0315 s). After a seek
  to 7.0 s and another 0.45 s, `time=7.4502`, `audio.currentTime=7.4170`
  (difference 0.0332 s). The audio duration was 12 s and the audio was unpaused,
  readyState 4. This is inside the repository's <0.06 s test threshold.
- The live check was run against commit `6d1b666`; the repository test asserts
  the same <0.06 s threshold after startup and after a 7.0 s seek.
- The same page, code and assets are reproducible locally from this repository
  with `npm ci && npm run dev` (or `npm run verify` for the export).
