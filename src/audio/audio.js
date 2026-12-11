/**
 * 网页音频：背景音乐（三首顺序循环 + 曲间重叠过渡）与点击音效。
 *
 * 背景音乐
 * --------
 * 成品文件已烘焙头部 0.25 秒淡入与尾部 0.3 秒淡出（见 dev/audio-candidates/build_bgm.py），
 * 且在「时长 - BGM_OVERLAP」处本曲已自然衰减到 -32 dB 以下。
 * 所以这里只做一件事：在那个时刻启动下一首。
 * 旧曲余音自然散去、新曲按自己的起拍进来，不做额外增益曲线，
 * 这样既没有硬切爆音，也不会把新曲的前奏压掉。
 * 循环回到第一首用的是同一套机制。
 *
 * 状态以「媒体元素的实际状态」为准，而不是以我们的推断为准：
 * 系统媒体键、蓝牙耳机上的暂停键、浏览器标签页的媒体控件都会直接改 HTMLMediaElement，
 * 它们不会通知我们。所以开着音乐时轮询一直在跑，发现元素被外部暂停就跟着显示「关」，
 * 发现被外部恢复就跟着显示「开」——既不跟用户抢，也不出现「图标亮着但没声音」。
 *
 * 浏览器自动播放策略要求用户手势后才能出声，所以默认「想要播放」，
 * 被拦截时等第一次点击或按键再启动；页头的开关随时可关，偏好记在 localStorage。
 *
 * 点击音效
 * --------
 * 全站只用 ui-click-66 一个音色。只对真实交互元素发声，
 * 拖动（地图平移、滚轮、选字）不出声，也不碰用户自己上传的音频控件。
 */

import { BGM_OVERLAP, BGM_TRACKS } from './tracklist.js';

// public/ 下的资源一律走 base 前缀。base 为相对路径时按「当前文档」解析，
// 所以非根目录的页面（dev/graft/…）需要自己传入 '../../' 之类的值。
const DEFAULT_BASE = import.meta.env.BASE_URL;

const PREF_KEY = 'myhust:music';
const MUSIC_VOLUME = 0.3;
const CLICK_VOLUME = 0.55;
const CLICK_POOL = 4;
const DRAG_THRESHOLD = 6;
const TICK_MS = 200;

// 本模块自己创建的全部媒体元素。背景音乐靠它区分「用户上传的音频」与「我们自己的声音」：
// 点击音效也是 HTMLMediaElement，若不登记，它一响就会把背景音乐判成该让位而暂停。
const OWNED = new WeakSet();

// 真实可交互元素；故意不含 label（点 label 会再触发一次控件的合成点击，会响两声）
// 也不含 file/range（前者是脚本代点的隐藏控件，后者是拖动）。
const CLICKABLE = [
  'button',
  'a[href]',
  '[role="button"]',
  'summary',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
  'input[type="checkbox"]',
  'input[type="radio"]',
].join(', ');

function readPref() {
  try {
    return window.localStorage.getItem(PREF_KEY) !== 'off';
  } catch {
    return true; // 隐私模式等场景读不到，按默认开处理
  }
}

function writePref(on) {
  try {
    window.localStorage.setItem(PREF_KEY, on ? 'on' : 'off');
  } catch { /* 存不了不影响本次播放 */ }
}

/* ------------------------------ 背景音乐 ------------------------------ */

export function createBackgroundMusic({
  tracks = BGM_TRACKS,
  overlap = BGM_OVERLAP,
  volume = MUSIC_VOLUME,
  base = DEFAULT_BASE,
} = {}) {
  if (!tracks.length) {
    return {
      start() {}, stop() {}, toggle() { return false; },
      state: { on: false, want: false, index: -1, track: null },
      onChange() { return () => {}; }, destroy() {},
    };
  }

  // 元素先建好但先不设 src：音乐没开就不该白下 4.3 MB。
  const els = tracks.map(() => {
    const el = new Audio();
    el.preload = 'auto';
    el.volume = volume;
    OWNED.add(el);
    return el;
  });
  const loaded = tracks.map(() => false);

  const state = {
    index: 0,
    want: readPref(),   // 用户意图（开关）
    playing: false,     // 当前曲目确实在播
    advanced: false,    // 本曲是否已启动下一首
    ducked: false,      // 用户自己的音频在播，暂时让位
    starting: false,    // 有一次 start() 还没落定，挡住重复的首次手势
    token: 0,           // 每次 start/stop 递增，用来丢弃过期的异步结果
  };
  let timer = 0;
  const listeners = new Set();

  // 用户相册里可能同时有多段音频，所以按「正在播放的外部元素集合」判断：
  // 只要还有一段在播就继续让位，全部停下才恢复。
  const foreignPlaying = new Set();

  const audible = () => state.playing && !state.ducked;
  const emit = () => {
    const snapshot = { on: audible(), want: state.want, track: tracks[state.index] };
    for (const fn of listeners) fn(snapshot);
  };

  function ensure(i) {
    if (loaded[i]) return;
    els[i].src = `${base}audio/${tracks[i].id}.mp3`;
    loaded[i] = true;
  }

  function disarm() {
    if (!timer) return;
    clearInterval(timer);
    timer = 0;
  }

  function arm() {
    disarm();
    timer = window.setInterval(tick, TICK_MS);
  }

  /**
   * 清掉「已经不再出声」的外部音频，返回还在播的数量。
   * 「不再出声」包括三种：停了、被移出文档、被静音（用原生控件静音只触发 volumechange，
   * 不触发 pause，所以必须在这里兜住，否则音乐会一直让位）。
   */
  function sweep() {
    for (const el of foreignPlaying) {
      if (el.paused || !el.isConnected || el.muted || el.volume === 0) foreignPlaying.delete(el);
    }
    return foreignPlaying.size;
  }

  /** 启动第 i 首。token 过期（期间被 stop 或再次 start）就立刻停掉并返回 false。 */
  async function playIndex(i, token) {
    ensure(i);
    const el = els[i];
    try { el.pause(); } catch { /* 尚未播放 */ }
    try { el.currentTime = 0; } catch { /* 元数据未就绪 */ }
    el.volume = volume;
    try {
      await el.play();
    } catch {
      return false; // 被自动播放策略拦截，或文件加载失败
    }
    if (token !== state.token) {
      try { el.pause(); } catch { /* 已停 */ }
      return false;
    }
    return true;
  }

  async function start() {
    state.want = true;
    writePref(true);
    const token = ++state.token;
    state.starting = true;
    const ok = await playIndex(state.index, token);
    if (token !== state.token) return;
    state.starting = false;
    if (!ok) {
      state.playing = false;
      emit();
      return;
    }
    state.playing = true;
    state.advanced = false;
    ensure((state.index + 1) % tracks.length); // 提前 90 秒预载下一首，过渡不会卡
    arm();
    // 启动时用户自己的音频可能正在播（例如刚点开关），照常让位。
    if (sweep()) duck(); else emit();
  }

  function stop() {
    state.want = false;
    writePref(false);
    ++state.token;
    state.starting = false;
    state.playing = false;
    state.ducked = false;
    disarm();
    for (const el of els) {
      try { el.pause(); } catch { /* 已停 */ }
    }
    emit();
  }

  function next() {
    const token = state.token;
    state.index = (state.index + 1) % tracks.length;
    state.advanced = false;
    // 旧曲不暂停：让它把烘焙好的尾音放完，这正是重叠过渡要的效果。
    void playIndex(state.index, token).then((ok) => {
      if (token !== state.token) return;
      if (!ok) {
        state.playing = false;
        emit();
        return;
      }
      state.playing = true;
      ensure((state.index + 1) % tracks.length);
      emit();
    });
  }

  // 用户自己上传的音频播放时让位，播完再接上，位置不丢。
  function duck() {
    if (state.ducked || !state.playing) return;
    state.ducked = true;
    for (const el of els) {
      try { el.pause(); } catch { /* 已停 */ }
    }
    emit();
  }

  function unduck() {
    if (!state.ducked) return;
    state.ducked = false;
    if (!state.want || !state.playing) { emit(); return; }
    const token = state.token;
    const el = els[state.index];
    const p = el.play();
    if (!p?.then) { emit(); return; }
    p.then(() => {
      if (token !== state.token) return;
      emit();
    }).catch(() => {
      if (token !== state.token) return;
      state.playing = false;
      emit();
    });
  }

  function onMediaEvent(event) {
    const target = event.target;
    if (!(target instanceof HTMLMediaElement)) return;
    if (OWNED.has(target)) return; // 我们自己的元素（含点击音效）不算

    // 只看元素此刻的实际状态，不看事件类型：
    // - 静音或音量为 0 不算「用户自己的声音」。页面的装饰背景视频是 autoplay muted loop，
    //   一直播着，算进来会让背景音乐永久停摆。
    // - 用原生控件静音、把音量拉到 0 都只触发 volumechange 而不触发 pause，
    //   所以不能只按 play / pause 两个事件名判断。
    const sounding = !target.paused && !target.ended && !target.muted && target.volume > 0;
    if (sounding) foreignPlaying.add(target);
    else foreignPlaying.delete(target);

    if (sweep()) duck(); else unduck();
  }

  // timeupdate 不冒泡，同样用捕获；只认我们自己的元素，装饰视频的 timeupdate 不必理会。
  function onTimeUpdate(event) {
    if (event.target instanceof HTMLMediaElement && OWNED.has(event.target)) tick();
  }

  /**
   * 轮询：只读元素事实，不改用户意图。
   * 开着音乐（want）期间一直在跑，所以外部的暂停 / 恢复都能被跟上。
   */
  function tick() {
    if (!state.want || state.starting || state.advanced) return;
    if (state.ducked) {
      // 让位期间只做一件事：外部音频可能随弹窗关闭被直接移除而不派发 pause，
      // 所以轮询发现没有外部音频在播了就把位置接回来。
      if (!sweep()) unduck();
      return;
    }
    const el = els[state.index];
    if (el.paused) {
      // 被外部暂停（系统媒体键、蓝牙耳机、标签页媒体控件）：状态跟着现实走，不跟用户抢。
      if (state.playing && !el.ended) { state.playing = false; emit(); }
      return;
    }
    // 被外部恢复播放：重新认领它，过渡计时接着走。
    if (!state.playing) { state.playing = true; emit(); }
    const total = Number.isFinite(el.duration) && el.duration > 0
      ? el.duration
      : tracks[state.index].duration;
    if (el.currentTime >= total - overlap) {
      state.advanced = true;
      next();
    }
  }

  // 兜底：定时器与 timeupdate 都没赶上时，播完立刻接下一首。
  const onEnded = (i) => () => {
    if (i === state.index && state.want && !state.ducked && !state.advanced) {
      state.advanced = true;
      next();
    }
    try { els[i].currentTime = 0; } catch { /* 元数据未就绪 */ }
  };
  els.forEach((el, i) => el.addEventListener('ended', onEnded(i)));

  // media 事件不冒泡，所以用捕获阶段在 document 上收。
  document.addEventListener('play', onMediaEvent, true);
  document.addEventListener('pause', onMediaEvent, true);
  document.addEventListener('ended', onMediaEvent, true);
  document.addEventListener('volumechange', onMediaEvent, true);
  document.addEventListener('timeupdate', onTimeUpdate, true);

  // 自动播放被拦截时，等第一次真实手势再启动。
  // 开关按钮自己除外：它的 click 会调用 toggle()，若这里先启动一次，
  // 紧接着的 click 就会把刚启动的音乐又关掉。
  function onFirstGesture(event) {
    if (!state.want || state.playing || state.starting) return;
    const target = event.target;
    if (target instanceof Element && target.closest('[data-mh-music-toggle]')) return;
    void start();
  }
  // pointerdown 只在鼠标时算「用户激活」；触屏要到 pointerup / touchend 才算，click 一定算。
  // 只听 pointerdown 的话手机上永远拿不到播放许可。
  const gestureEvents = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'];
  for (const type of gestureEvents) {
    window.addEventListener(type, onFirstGesture, { capture: true, passive: true });
  }

  return {
    /** 立刻尝试播放；被策略拦截则等首次手势。 */
    start,
    stop,
    /** 按「此刻有没有声音」切换，而不是按用户意图。
     *  这样自动播放被拦截时（图标显示关）点一下是启动，而不是反向关掉。 */
    toggle() {
      if (audible()) { stop(); return false; }
      if (state.ducked) { unduck(); return true; } // 只是让位给用户音频，续播不重置进度
      void start();
      return true;
    },
    get state() {
      return { on: audible(), want: state.want, index: state.index, track: tracks[state.index] };
    },
    onChange(fn) {
      listeners.add(fn);
      fn({ on: audible(), want: state.want, track: tracks[state.index] });
      return () => listeners.delete(fn);
    },
    destroy() {
      disarm();
      foreignPlaying.clear();
      for (const type of gestureEvents) {
        window.removeEventListener(type, onFirstGesture, { capture: true });
      }
      document.removeEventListener('play', onMediaEvent, true);
      document.removeEventListener('pause', onMediaEvent, true);
      document.removeEventListener('ended', onMediaEvent, true);
      document.removeEventListener('volumechange', onMediaEvent, true);
      document.removeEventListener('timeupdate', onTimeUpdate, true);
      els.forEach((el, i) => {
        el.removeEventListener('ended', onEnded(i));
        try { el.pause(); } catch { /* 已停 */ }
        el.removeAttribute('src');
        el.load();
      });
      listeners.clear();
    },
  };
}

/* ------------------------------ 点击音效 ------------------------------ */

export function createClickSound({
  volume = CLICK_VOLUME,
  poolSize = CLICK_POOL,
  base = DEFAULT_BASE,
} = {}) {
  // 池化：连点时不会因为上一个还没播完而被浏览器丢弃。
  const pool = [];
  for (let i = 0; i < poolSize; i += 1) {
    const el = new Audio();
    el.preload = 'auto';
    el.src = `${base}sounds/ui-click-66.mp3`;
    el.volume = volume;
    OWNED.add(el);
    pool.push(el);
  }
  let cursor = 0;
  let down = null;
  let played = 0;

  function play() {
    const el = pool[cursor];
    cursor = (cursor + 1) % pool.length;
    try { el.currentTime = 0; } catch { /* 元数据未就绪 */ }
    const p = el.play();
    if (p?.catch) p.catch(() => {}); // 被策略拦截时静默失败，不刷控制台
    played += 1;
  }

  function onPointerDown(event) {
    if (event.button !== 0) return;
    down = { x: event.clientX, y: event.clientY };
  }

  function onClick(event) {
    // detail === 0 表示键盘或脚本触发的点击，没有位移可判，一律放行。
    if (event.detail !== 0) {
      if (down) {
        const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
        if (moved > DRAG_THRESHOLD) { down = null; return; } // 拖动不是点击
      }
    }
    down = null;
    if (event.defaultPrevented) return;
    const el = event.target instanceof Element ? event.target : null;
    if (!el) return;
    if (el.closest('audio, video, input[type="range"], input[type="file"]')) return; // 用户自己的媒体控件
    const hit = el.closest(CLICKABLE);
    if (!hit || hit.hasAttribute('disabled')) return;
    if (hit.getAttribute('aria-disabled') === 'true') return;
    play();
  }

  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('click', onClick, true);

  return {
    get played() { return played; },
    destroy() {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('click', onClick, true);
      for (const el of pool) {
        try { el.pause(); } catch { /* 已停 */ }
        el.removeAttribute('src');
        el.load();
      }
    },
  };
}
