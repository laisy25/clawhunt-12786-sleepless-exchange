import { loadInputs, InputValidationError } from './content.js';
import {
  SCENES, DURATION, FPS, getSceneAt, getTradeCardAt, frameAt, getTimecode,
  buildTimeline, TRADE_START, TRADE_STEP, TRADE_TOTAL_FRAMES,
} from './timeline.js';
import { drawFrame } from './draw-frame.js';
import { createGrainTexture } from './textures.js';

const els = {
  poster: document.getElementById('poster'),
  stageBadgeText: document.getElementById('stageBadgeText'),
  loading: document.getElementById('loading'),
  error: document.getElementById('error'),
  playBtn: document.getElementById('playBtn'),
  playLabel: document.getElementById('playLabel'),
  restartBtn: document.getElementById('restartBtn'),
  timecode: document.getElementById('timecode'),
  sceneNow: document.getElementById('sceneNow'),
  scrub: document.getElementById('scrub'),
  muteBtn: document.getElementById('muteBtn'),
  muteLabel: document.getElementById('muteLabel'),
  loopBtn: document.getElementById('loopBtn'),
  safeBtn: document.getElementById('safeBtn'),
  safeOverlay: document.getElementById('safeOverlay'),
  exportBtn: document.getElementById('exportBtn'),
  soundHint: document.getElementById('soundHint'),
  sceneList: document.getElementById('sceneList'),
  tradeList: document.getElementById('tradeList'),
  storyboard: document.getElementById('storyboard'),
  liveStatus: document.getElementById('liveStatus'),
  brandTitle: document.querySelector('.brand h1'),
};

const KEYFRAMES = [
  { t: 0.75, scene: 0 },
  { t: 2.25, scene: 1 },
  { t: 3.75, scene: 2 },
  { t: 4.625, scene: 3 },
  { t: 6.75, scene: 4 },
  { t: 8.25, scene: 5 },
  { t: 9.55, scene: 6 },
  { t: 11.05, scene: 7 },
];

const state = {
  ready: false,
  content: null,
  tokens: null,
  textures: null,
  time: 0,
  playing: false,
  muted: false,
  loop: true,
  safeArea: false,
  scrubbing: false,
  auto: false,
};

let ctx = null;
let audio = null;
let raf = 0;
let anchorNow = 0;
let anchorTime = 0;
let lastScene = -1;
let lastTrade = -2;
let soundHintShown = false;
let playbackToken = 0;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(window.location.search);

function clampTime(value) {
  return Math.max(0, Math.min(DURATION, Number.isFinite(value) ? value : 0));
}

function titleHalves(title) {
  const chars = Array.from(title);
  const mid = Math.ceil(chars.length / 2);
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
}

function sceneCopy(scene, content) {
  const [a, b] = titleHalves(content.event.title);
  if (scene.id === 'countdown') return { short: '倒计时', label: `${content.event.doors} 开门` };
  if (scene.id === 'title') return { short: '标题', label: a };
  if (scene.id === 'exchange') return { short: '交易所', label: b };
  if (scene.id === 'trades') return { short: '交换', label: `${content.trades.length} cards / ${TRADE_TOTAL_FRAMES} frames` };
  if (scene.id === 'hours') return { short: '营业时间', label: `${content.event.doors} — ${content.event.close}` };
  if (scene.id === 'venue') return { short: '凭证', label: content.event.venue };
  if (scene.id === 'flash') return { short: '快闪', label: `${content.copy.warning[0]} / ${content.copy.warning[1]}` };
  return { short: '收尾', label: content.copy.final };
}

function setLive(text) {
  if (els.liveStatus.textContent !== text) els.liveStatus.textContent = text;
}

function buildSceneList() {
  const fragment = document.createDocumentFragment();
  for (const scene of SCENES) {
    const copy = sceneCopy(scene, state.content);
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'scene-row';
    button.dataset.scene = String(scene.index);
    button.setAttribute('aria-label', `跳到 ${scene.start.toFixed(2)} 秒：${copy.short}（${copy.label}）`);
    const time = document.createElement('span');
    time.className = 'scene-time';
    time.textContent = `${scene.start.toFixed(2).padStart(5, '0')}s`;
    const short = document.createElement('span');
    short.className = 'scene-short';
    short.textContent = copy.short;
    const label = document.createElement('span');
    label.className = 'scene-label';
    label.textContent = copy.label;
    button.append(time, short, label);
    button.addEventListener('click', () => goToScene(scene.index));
    li.append(button);
    fragment.append(li);
  }
  els.sceneList.replaceChildren(fragment);
}

function buildTradeList() {
  const fragment = document.createDocumentFragment();
  state.content.trades.forEach((trade, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'trade-row';
    button.dataset.trade = String(index);
    button.setAttribute('aria-label', `跳到交换卡 ${index + 1}：用 ${trade.give} 换 ${trade.get}`);
    const id = document.createElement('span');
    id.className = 'trade-id';
    id.textContent = trade.id;
    const give = document.createElement('span');
    give.className = 'trade-give';
    give.textContent = trade.give;
    const arrow = document.createElement('span');
    arrow.className = 'trade-arrow';
    arrow.textContent = '→';
    const get = document.createElement('span');
    get.className = 'trade-get';
    get.textContent = trade.get;
    button.append(id, give, arrow, get);
    button.addEventListener('click', () => {
      seekTo(TRADE_START + index * TRADE_STEP);
    });
    fragment.append(button);
  });
  els.tradeList.replaceChildren(fragment);
}

function buildStoryboard() {
  const fragment = document.createDocumentFragment();
  for (const key of KEYFRAMES) {
    const scene = SCENES[key.scene];
    const canvas = document.createElement('canvas');
    canvas.width = 270;
    canvas.height = 480;
    const thumbnailContext = canvas.getContext('2d', { alpha: false });
    thumbnailContext.scale(0.25, 0.25);
    drawFrame(thumbnailContext, key.t, {
      content: state.content,
      tokens: state.tokens,
      textures: state.textures,
    });
    const img = document.createElement('img');
    img.src = canvas.toDataURL('image/jpeg', 0.84);
    img.alt = '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'thumb';
    button.dataset.scene = String(scene.index);
    button.setAttribute('aria-label', `分镜 ${scene.index + 1}，${key.t.toFixed(2)} 秒，${sceneCopy(scene, state.content).short}`);
    const time = document.createElement('span');
    time.className = 'thumb-time';
    time.textContent = `${key.t.toFixed(2)}s`;
    const name = document.createElement('span');
    name.className = 'thumb-name';
    name.textContent = sceneCopy(scene, state.content).short;
    button.append(img, time, name);
    button.addEventListener('click', () => seekTo(key.t));
    fragment.append(button);
  }
  els.storyboard.replaceChildren(fragment);
}

function buildUI() {
  els.brandTitle.textContent = state.content.event.title;
  document.title = `${state.content.event.title} / ${state.content.event.latin} — Reference Master`;
  buildSceneList();
  buildTradeList();
  buildStoryboard();
  els.scrub.max = String(DURATION);
}

function draw() {
  drawFrame(ctx, state.time, {
    content: state.content,
    tokens: state.tokens,
    textures: state.textures,
  });
}

function syncAudioTime() {
  if (!audio) return;
  try {
    audio.currentTime = Math.min(state.time, DURATION - 0.02);
  } catch {
    // The media element can reject a seek before metadata arrives; the next
    // tick will reconcile once it is ready.
  }
}

function playAudio() {
  if (!audio) return Promise.resolve();
  audio.loop = state.loop;
  syncAudioTime();
  try {
    return audio.play();
  } catch (error) {
    return Promise.reject(error);
  }
}

function showSoundHint() {
  if (soundHintShown) return;
  soundHintShown = true;
  els.soundHint.hidden = false;
}

function updateTransport() {
  els.timecode.textContent = getTimecode(state.time);
  if (!state.scrubbing) els.scrub.value = String(state.time);
  els.scrub.style.setProperty('--progress', `${(state.time / DURATION) * 100}%`);

  els.playBtn.setAttribute('aria-label', state.playing ? '暂停' : '播放');
  els.playLabel.textContent = state.playing ? '暂停' : '播放';
  els.playBtn.querySelector('.icon-play').hidden = state.playing;
  els.playBtn.querySelector('.icon-pause').hidden = !state.playing;

  els.muteBtn.setAttribute('aria-pressed', String(state.muted));
  els.muteBtn.setAttribute('aria-label', state.muted ? '取消静音' : '静音');
  els.muteLabel.textContent = state.muted ? '取消静音' : '静音';
  els.loopBtn.setAttribute('aria-pressed', String(state.loop));
  els.safeBtn.setAttribute('aria-pressed', String(state.safeArea));
  els.safeOverlay.hidden = !state.safeArea;

  els.stageBadgeText.textContent = state.playing
    ? 'PLAYING'
    : reducedMotion
      ? 'REDUCED MOTION'
      : 'PAUSED';
}

function updateActiveScene(scene, trade) {
  const sceneIndex = scene.index;
  if (sceneIndex !== lastScene) {
    lastScene = sceneIndex;
    for (const button of els.sceneList.querySelectorAll('.scene-row')) {
      const active = Number(button.dataset.scene) === sceneIndex;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-current', active ? 'true' : 'false');
    }
    for (const button of els.storyboard.querySelectorAll('.thumb')) {
      const active = Number(button.dataset.scene) === sceneIndex;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-current', active ? 'true' : 'false');
    }
    const copy = sceneCopy(scene, state.content);
    els.sceneNow.textContent = `${String(sceneIndex + 1).padStart(2, '0')} / 08`;
    els.poster.setAttribute(
      'aria-label',
      `${state.content.event.title}快闪海报，第 ${sceneIndex + 1} 幕，${copy.short}，当前 ${state.time.toFixed(2)} 秒。`,
    );
    setLive(`第 ${sceneIndex + 1} 幕，${copy.short}`);
  }

  const tradeIndex = trade ? trade.index : -1;
  if (tradeIndex !== lastTrade) {
    lastTrade = tradeIndex;
    for (const button of els.tradeList.querySelectorAll('.trade-row')) {
      const active = Number(button.dataset.trade) === tradeIndex;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-current', active ? 'true' : 'false');
    }
  }
}

function updateUI() {
  const scene = getSceneAt(state.time);
  const trade = getTradeCardAt(state.time, state.content.trades.length);
  updateTransport();
  updateActiveScene(scene, trade);
}

function tick(now) {
  raf = 0;
  if (!state.playing) return;
  let t = anchorTime + (now - anchorNow) / 1000;
  if (t >= DURATION) {
    if (state.loop) {
      t = t % DURATION;
      anchorNow = now;
      anchorTime = t;
      if (audio) {
        try { audio.currentTime = t; } catch { /* metadata race */ }
      }
    } else {
      state.time = DURATION;
      state.playing = false;
      if (audio) audio.pause();
      draw();
      updateUI();
      return;
    }
  }
  state.time = t;

  if (audio && state.playing && audio.readyState >= 1) {
    const drift = Math.abs(audio.currentTime - state.time);
    if (drift > 0.04) {
      try { audio.currentTime = state.time; } catch { /* ignore */ }
    }
  }

  draw();
  updateUI();
  raf = window.requestAnimationFrame(tick);
}

function startPlayback({ autoplay = false } = {}) {
  if (!state.ready || state.playing) return;
  if (state.time >= DURATION - 0.001) state.time = 0;
  const token = ++playbackToken;
  state.playing = true;
  anchorNow = performance.now();
  anchorTime = state.time;
  updateUI();

  const begin = () => {
    if (token !== playbackToken || !state.playing) return;
    anchorNow = performance.now();
    // Starting the visual clock only when media playback has actually begun
    // avoids a persistent audio lead of 0.2 s+ on cold media startup. A shared
    // late start is coordinated; the clock then follows elapsed time with a
    // tight correction threshold in tick().
    anchorTime = audio && !audio.paused ? audio.currentTime : state.time;
    if (!raf) raf = window.requestAnimationFrame(tick);
    updateUI();
  };

  if (!audio) {
    begin();
    return;
  }
  playAudio().then(begin).catch(() => {
    if (token !== playbackToken) return;
    if (autoplay && !state.muted) {
      audio.muted = true;
      state.muted = true;
      showSoundHint();
      updateTransport();
      playAudio().then(begin).catch(begin);
      return;
    }
    begin();
  });
}

function stopPlayback() {
  playbackToken += 1;
  state.playing = false;
  if (raf) {
    window.cancelAnimationFrame(raf);
    raf = 0;
  }
  if (audio) audio.pause();
  updateUI();
}

function seekTo(value) {
  state.time = clampTime(value);
  if (state.playing) {
    anchorNow = performance.now();
    anchorTime = state.time;
  }
  if (audio) {
    audio.loop = state.loop;
    syncAudioTime();
  }
  draw();
  updateUI();
}

function goToScene(index) {
  const scene = SCENES[index];
  if (scene) seekTo(scene.start);
}

function renderAt(value) {
  state.playing = false;
  if (raf) {
    window.cancelAnimationFrame(raf);
    raf = 0;
  }
  if (audio) audio.pause();
  state.time = clampTime(value);
  anchorNow = performance.now();
  anchorTime = state.time;
  syncAudioTime();
  draw();
  updateUI();
  return getState();
}

function togglePlay() {
  if (state.playing) stopPlayback();
  else startPlayback();
}

function toggleMute() {
  if (!audio) return;
  state.muted = !state.muted;
  audio.muted = state.muted;
  if (!state.muted && state.playing && audio.paused) {
    playAudio().catch(() => {});
  }
  if (!state.muted) els.soundHint.hidden = true;
  updateTransport();
}

function toggleSafeArea(value) {
  state.safeArea = typeof value === 'boolean' ? value : !state.safeArea;
  updateTransport();
}

function exportFrame() {
  const filename = `sleepless-exchange-${state.time.toFixed(2).replace('.', '_')}s.png`;
  els.poster.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, 'image/png');
}

function getState() {
  const scene = getSceneAt(state.time);
  const trade = getTradeCardAt(state.time, state.content?.trades.length ?? 0);
  return {
    ready: state.ready,
    time: state.time,
    frame: frameAt(state.time),
    frameCount: FPS * DURATION,
    sceneIndex: scene.index,
    sceneId: scene.id,
    sceneLabel: scene.label,
    tradeIndex: trade ? trade.index : null,
    tradeId: trade ? state.content.trades[trade.index].id : null,
    trade: trade ? state.content.trades[trade.index] : null,
    playing: state.playing,
    paused: !state.playing,
    muted: state.muted,
    loop: state.loop,
    safeArea: state.safeArea,
    reducedMotion,
    autoplay: state.auto,
    width: state.tokens?.canvas.width ?? null,
    height: state.tokens?.canvas.height ?? null,
    fps: state.tokens?.canvas.fps ?? null,
    duration: state.tokens?.canvas.duration ?? null,
    audio: audio ? {
      paused: audio.paused,
      muted: audio.muted,
      currentTime: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      duration: Number.isFinite(audio.duration) ? audio.duration : null,
      readyState: audio.readyState,
    } : null,
  };
}

function getFlashApi() {
  return {
    version: '1.0.0',
    renderAt,
    seekTo,
    play: () => startPlayback(),
    pause: stopPlayback,
    togglePlay,
    getState,
    getContent: () => structuredClone(state.content),
    getTimeline: () => buildTimeline(state.content, state.tokens),
    setSafeArea: toggleSafeArea,
    exportFrame,
  };
}

function showError(error) {
  els.loading.hidden = true;
  els.error.hidden = false;
  const message = error instanceof InputValidationError
    ? `输入文件不合规，已停止渲染。\n${error.errors.join('\n')}`
    : `无法启动参考成品。\n${error?.message ?? String(error)}`;
  els.error.textContent = message;
  console.error(error);
  window.__flashError = error;
}

async function initAudio() {
  audio = new Audio();
  audio.preload = 'auto';
  audio.loop = state.loop;
  audio.volume = 0.9;
  audio.addEventListener('error', showSoundHint);
  const direct = new URL('../../inputs/audio/sleepless-exchange.wav', import.meta.url).href;
  try {
    // Load the 2.3 MB bed once at boot so play() starts without a cold-media
    // delay that would make the visual clock lead the audio.
    const response = await fetch(direct, { cache: 'force-cache' });
    if (!response.ok) throw new Error(`audio HTTP ${response.status}`);
    audio.src = URL.createObjectURL(await response.blob());
  } catch {
    audio.src = direct;
  }
  audio.load();
  await new Promise((resolve) => {
    if (audio.readyState >= 1) {
      resolve();
      return;
    }
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    audio.addEventListener('loadedmetadata', done, { once: true });
    audio.addEventListener('error', done, { once: true });
    window.setTimeout(done, 4000);
  });
}

function bindEvents() {
  els.playBtn.addEventListener('click', togglePlay);
  els.restartBtn.addEventListener('click', () => seekTo(0));
  els.muteBtn.addEventListener('click', toggleMute);
  els.loopBtn.addEventListener('click', () => {
    state.loop = !state.loop;
    if (audio) audio.loop = state.loop;
    updateTransport();
  });
  els.safeBtn.addEventListener('click', () => toggleSafeArea());
  els.exportBtn.addEventListener('click', exportFrame);

  els.scrub.addEventListener('pointerdown', () => {
    state.scrubbing = true;
  });
  els.scrub.addEventListener('input', () => {
    state.time = clampTime(Number(els.scrub.value));
    if (state.playing) {
      anchorNow = performance.now();
      anchorTime = state.time;
    }
    if (audio) syncAudioTime();
    draw();
    updateUI();
  });
  window.addEventListener('pointerup', () => {
    if (!state.scrubbing) return;
    state.scrubbing = false;
    syncAudioTime();
    updateTransport();
  });
  els.scrub.addEventListener('change', () => {
    state.scrubbing = false;
    if (state.playing) {
      anchorNow = performance.now();
      anchorTime = state.time;
    }
    syncAudioTime();
    updateUI();
  });

  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    const tag = target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
    const onControl = target?.closest?.('button, a');
    if (event.key === ' ') {
      if (onControl) return;
      event.preventDefault();
      togglePlay();
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      seekTo(state.time - 0.1);
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      seekTo(state.time + 0.1);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      seekTo(0);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      seekTo(DURATION);
      return;
    }
    if (/^[1-8]$/.test(event.key)) {
      event.preventDefault();
      goToScene(Number(event.key) - 1);
      return;
    }
    if (event.key.toLowerCase() === 'g') {
      event.preventDefault();
      toggleSafeArea();
      return;
    }
    if (event.key.toLowerCase() === 'm') {
      event.preventDefault();
      toggleMute();
    }
  });
}

async function boot() {
  ctx = els.poster.getContext('2d', { alpha: false });
  bindEvents();

  try {
    const [loaded] = await Promise.all([
      loadInputs(),
      document.fonts.load('400 100px "Smiley Sans"', '失眠者交易所'),
      document.fonts.load('400 100px "IBM Plex Mono"', 'SLEEPLESS EXCHANGE'),
      document.fonts.load('500 100px "IBM Plex Mono"', 'SLEEPLESS EXCHANGE'),
    ]);
    await document.fonts.ready;
    if (!document.fonts.check('400 100px "Smiley Sans"', '失眠者交易所')) {
      throw new Error('Smiley Sans 未加载；请检查 reference/assets/fonts 与本地静态服务器。');
    }
    if (!document.fonts.check('500 100px "IBM Plex Mono"', 'SLEEPLESS EXCHANGE')) {
      throw new Error('IBM Plex Mono 未加载；请检查 reference/assets/fonts 与本地静态服务器。');
    }

    state.content = loaded.content;
    state.tokens = loaded.tokens;
    state.textures = { grain: createGrainTexture() };
    state.auto = params.get('autoplay') !== '0' && !reducedMotion;
    els.poster.width = state.tokens.canvas.width;
    els.poster.height = state.tokens.canvas.height;

    await initAudio();
    buildUI();    state.ready = true;
    document.body.dataset.ready = 'true';
    draw();
    updateUI();
    els.loading.hidden = true;
    window.__flash = getFlashApi();
    window.__flashReady = true;

    if (state.auto) startPlayback({ autoplay: true });
  } catch (error) {
    showError(error);
  }
}

boot();
