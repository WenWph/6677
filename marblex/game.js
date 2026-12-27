(function () {
  'use strict';

  /* ================= 常量 ================= */
  const W = 960;
  const H = 600;
  const TAU = Math.PI * 2;
  const WALL_A_X = 278;     // 左房间与大厅之间的隔墙
  const WALL_B_X = 668;     // 大厅与右房间之间的隔墙
  const WALL_W = 14;
  const DOOR_Y0 = 252;      // 门洞上沿
  const DOOR_Y1 = 348;      // 门洞下沿
  const HALL_X0 = WALL_A_X + WALL_W;
  const HALL_X1 = WALL_B_X;
  const GOAL_X = 700;       // 弹珠中心越过此线即在目标房间

  // 大厅分三层，每层三道交错隔板（每层留出两道 96px 的间断通道）
  const BARS = [
    { x: 376, y: 12, w: WALL_W, h: 138, bar: true },
    { x: 376, y: 246, w: WALL_W, h: 108, bar: true },
    { x: 376, y: 450, w: WALL_W, h: 138, bar: true },

    { x: 474, y: 12, w: WALL_W, h: 78, bar: true },
    { x: 474, y: 186, w: WALL_W, h: 114, bar: true },
    { x: 474, y: 396, w: WALL_W, h: 192, bar: true },

    { x: 572, y: 12, w: WALL_W, h: 228, bar: true },
    { x: 572, y: 336, w: WALL_W, h: 96, bar: true },
    { x: 572, y: 528, w: WALL_W, h: 60, bar: true }
  ];

  const C = {
    1: { main: '#3fe0ff', light: '#e6fdff', dim: '#0a5468' },
    2: { main: '#ff9440', light: '#fff0e0', dim: '#7a3a08' }
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  };

  /* ================= 难度：弹珠大小与弹性 ================= */
  const LEVELS = [
    { name: '入门', tag: '大弹珠 · 低弹跳 · 时间宽松', r: 28, e: 0.42, time: 120, fan: 0.7, hold: 2.0, accel: 1450 },
    { name: '轻巧', tag: '弹珠稍小 · 温和弹性', r: 25, e: 0.55, time: 100, fan: 0.85, hold: 1.8, accel: 1500 },
    { name: '标准', tag: '经典手感 · 标准挑战', r: 22, e: 0.68, time: 85, fan: 1.0, hold: 1.6, accel: 1550 },
    { name: '挑战', tag: '小弹珠 · 弹性偏高', r: 19, e: 0.8, time: 70, fan: 1.15, hold: 1.5, accel: 1600 },
    { name: '极限', tag: '迷你弹珠 · 高弹跳 · 时间紧迫', r: 16, e: 0.92, time: 55, fan: 1.3, hold: 1.4, accel: 1650 }
  ];

  /* ================= 房间家具 ================= */
  // room 0 = 左侧起始房间，room 1 = 右侧目标房间；每个房间都有书桌/椅子/柜子/床/风扇
  const FURN = [
    { kind: 'desk', room: 0, shape: 'rect', x: 28, y: 40, w: 100, h: 52, e: 0.55 },
    { kind: 'chair', room: 0, shape: 'circle', x: 78, y: 122, r: 18, e: 0.45 },
    { kind: 'bed', room: 0, shape: 'rect', x: 20, y: 452, w: 102, h: 136, e: 0.22 },
    { kind: 'cabinet', room: 0, shape: 'rect', x: 136, y: 534, w: 110, h: 54, e: 0.5 },
    { kind: 'fan', room: 0, shape: 'circle', x: 34, y: 300, r: 22, e: 0.4, dir: 1, force: 140, period: 5, on: 2.2, phase: 0 },

    { kind: 'desk', room: 1, shape: 'rect', x: 830, y: 40, w: 100, h: 52, e: 0.55 },
    { kind: 'chair', room: 1, shape: 'circle', x: 880, y: 122, r: 18, e: 0.45 },
    { kind: 'bed', room: 1, shape: 'rect', x: 826, y: 452, w: 102, h: 136, e: 0.22 },
    { kind: 'cabinet', room: 1, shape: 'rect', x: 702, y: 534, w: 110, h: 54, e: 0.5 },
    { kind: 'fan', room: 1, shape: 'circle', x: 924, y: 300, r: 22, e: 0.4, dir: -1, force: 240, period: 4.2, on: 1.6, phase: 0.6 }
  ];

  const WALLS = [
    { x: 0, y: 0, w: W, h: 12 },
    { x: 0, y: H - 12, w: W, h: 12 },
    { x: 0, y: 0, w: 12, h: H },
    { x: W - 12, y: 0, w: 12, h: H },
    { x: WALL_A_X, y: 12, w: WALL_W, h: DOOR_Y0 - 12 },
    { x: WALL_A_X, y: DOOR_Y1, w: WALL_W, h: H - 12 - DOOR_Y1 },
    { x: WALL_B_X, y: 12, w: WALL_W, h: DOOR_Y0 - 12 },
    { x: WALL_B_X, y: DOOR_Y1, w: WALL_W, h: H - 12 - DOOR_Y1 }
  ];
  for (const b of BARS) WALLS.push(b);

  /* ================= DOM ================= */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const panel = document.getElementById('panel');
  const pauseBtn = document.getElementById('pauseBtn');

  /* ================= 视口适配 ================= */
  const view = { dpr: 1, cw: 1, ch: 1, s: 1, ox: 0, oy: 0, rot: false };

  function resize() {
    const rect = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));
    view.dpr = dpr;
    view.cw = cw;
    view.ch = ch;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';

    // 竖屏时把房间旋转 90°，最大化利用纵向空间
    const rot = ch > cw * 1.08;
    const pw = rot ? H : W;
    const ph = rot ? W : H;
    const s = Math.min(cw / pw, ch / ph);
    view.rot = rot;
    view.s = s;
    view.ox = (cw - pw * s) / 2;
    view.oy = (ch - ph * s) / 2;
  }

  if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  /* ================= 状态 ================= */
  const G = {
    state: 'menu',       // menu | countdown | playing | paused | win | fail
    prevState: 'playing',
    level: 2,
    cfg: LEVELS[2],
    marbles: [],
    particles: [],
    timeLeft: LEVELS[2].time,
    elapsed: 0,
    hold: 0,
    t: 0,
    countdown: 0,
    lastCount: 0,
    endT: 0,
    shake: 0,
    flash: 0
  };

  function resetMarbles() {
    const r = G.cfg.r;
    const m1 = {
      id: 1, x: 90, y: 240, vx: 0, vy: 0, r: r,
      trail: [], soundCd: 0, inGoal: false,
      ready: true, aim: 0, power: 0.6, restT: 0
    };
    const m2 = {
      id: 2, x: 175, y: 350, vx: 0, vy: 0, r: r,
      trail: [], soundCd: 0, inGoal: false,
      ready: true, aim: 0, power: 0.6, restT: 0
    };
    G.marbles = [m1, m2];
    G.timeLeft = G.cfg.time;
    G.elapsed = 0;
    G.hold = 0;
    G.flash = 0;
  }

  /* ================= 音效与音乐 ================= */
  let actx = null;

  function ensureAudio() {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        actx = new AC();
      } catch (e) {
        return;
      }
    }
    if (actx.state === 'suspended') actx.resume();
  }

  function tone(freq, dur, type, vol, slide, delay) {
    if (!actx) return;
    const t0 = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol || 0.1), t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(actx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  const NOTE = {
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880,
    C6: 1046.5, E6: 1318.5, G6: 1568
  };

  const sfx = {
    count: () => tone(560, 0.08, 'square', 0.05, 0),
    go: () => tone(880, 0.16, 'square', 0.07, 1400),
    bounce: (v) => {
      const p = clamp(v, 0.2, 1);
      tone(170 + 300 * p, 0.05, 'triangle', 0.04 + 0.045 * p, 90);
    },
    clack: (v) => {
      const p = clamp(v, 0.2, 1);
      tone(680 + 260 * p, 0.055, 'square', 0.035 + 0.03 * p, 300);
      tone(1200, 0.03, 'triangle', 0.03, 0);
    },
    enter: () => {
      tone(880, 0.1, 'sine', 0.05, 0);
      tone(1318.5, 0.16, 'sine', 0.04, 0, 0.06);
    },
    leave: () => tone(300, 0.12, 'sine', 0.04, 180),
    shoot: () => {
      tone(620, 0.06, 'square', 0.08, 190);
      tone(130, 0.12, 'sine', 0.1, 70, 0.01);
    },
    whoosh: () => tone(240, 0.4, 'sawtooth', 0.015, 520)
  };

  // 通关庆祝音乐：上行琶音 + 大三和弦 + 星光点缀
  function playWinMusic() {
    ensureAudio();
    if (!actx) return;
    const seq = [
      [NOTE.C5, 0.13], [NOTE.E5, 0.13], [NOTE.G5, 0.13], [NOTE.C6, 0.26],
      [NOTE.G5, 0.12], [NOTE.A5, 0.12], [NOTE.C6, 0.12], [NOTE.E6, 0.42]
    ];
    let t = 0;
    for (let i = 0; i < seq.length; i++) {
      tone(seq[i][0], seq[i][1], 'triangle', 0.13, 0, t);
      t += seq[i][1] * 0.86;
    }
    [NOTE.C6, NOTE.E6, NOTE.G6].forEach((f) => tone(f, 1.2, 'sine', 0.065, 0, t));
    tone(NOTE.C4, 1.3, 'sine', 0.05, 0, t);
    for (let i = 0; i < 7; i++) tone(1250 + i * 190, 0.22, 'sine', 0.035, 0, t + 0.15 + i * 0.11);
  }

  // 失败鼓励音乐：柔和上行，温暖收尾
  function playFailMusic() {
    ensureAudio();
    if (!actx) return;
    const seq = [[NOTE.G4, 0.3], [NOTE.A4, 0.3], [NOTE.C5, 0.34], [NOTE.E5, 0.55]];
    let t = 0;
    for (let i = 0; i < seq.length; i++) {
      tone(seq[i][0], seq[i][1], 'sine', 0.12, 0, t);
      tone(seq[i][0] * 2, seq[i][1] * 0.8, 'triangle', 0.03, 0, t);
      t += seq[i][1] * 0.92;
    }
    [NOTE.C5, NOTE.E5, NOTE.G5].forEach((f) => tone(f, 1.1, 'sine', 0.05, 0, t));
    tone(1200, 0.4, 'sine', 0.03, 0, t + 0.1);
  }

  /* ================= 输入：键盘 ================= */
  const keys = Object.create(null);
  const BLOCK = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (BLOCK.indexOf(code) >= 0) e.preventDefault();
    if (keys[code]) return;
    keys[code] = true;
    ensureAudio();

    if (code === 'Escape' || code === 'KeyP') togglePause();
    if (code === 'KeyR' && G.state !== 'menu') startLevel(G.level);
    if (G.state === 'menu' && code.indexOf('Digit') === 0) {
      const n = parseInt(code.slice(5), 10);
      if (n >= 1 && n <= LEVELS.length) startLevel(n - 1);
    }
    if (code === 'Space' && G.state === 'playing') fireShot(G.marbles[0]);
    if (code === 'Enter') {
      if (G.state === 'playing') fireShot(G.marbles[1]);
      else if (G.state === 'menu') startLevel(2);
      else if (G.state === 'paused') togglePause();
      else if (G.state === 'result') startLevel(G.level);
      else if (G.state === 'win' || G.state === 'fail') startLevel(G.level);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
  });

  /* ================= 输入：触屏 / 鼠标拖拽瞄准 ================= */
  // 左半屏拖动 = P1，右半屏拖动 = P2；拖动方向即击球方向，拖得越远力度越大，松手发射
  const pointers = { 1: null, 2: null };

  function localPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function applyPointerAim(m, p) {
    let dx = p.x - p.ox;
    let dy = p.y - p.oy;
    const d = Math.hypot(dx, dy);
    if (d < 8) return;
    let ax = dx;
    let ay = dy;
    if (view.rot) {
      const tmp = ax;
      ax = ay;
      ay = -tmp;
    }
    m.aim = Math.atan2(ay, ax);
    m.power = clamp(d / 160, 0.15, 1);
  }

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    if (G.state !== 'playing') return;
    const p = localPoint(e);
    const side = p.x < view.cw / 2 ? 1 : 2;
    const m = G.marbles[side - 1];
    if (!m || !m.ready || pointers[side]) return;
    pointers[side] = { pid: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* 忽略 */
    }
    e.preventDefault();
  });

  canvas.addEventListener('pointermove', (e) => {
    for (const s of [1, 2]) {
      const p = pointers[s];
      if (p && p.pid === e.pointerId) {
        const q = localPoint(e);
        p.x = q.x;
        p.y = q.y;
        const m = G.marbles[s - 1];
        if (m && m.ready) applyPointerAim(m, p);
      }
    }
  });

  function endPointer(e) {
    for (const s of [1, 2]) {
      const p = pointers[s];
      if (!p || p.pid !== e.pointerId) continue;
      const m = G.marbles[s - 1];
      const d = Math.hypot(p.x - p.ox, p.y - p.oy);
      if (e.type === 'pointerup' && m && m.ready && G.state === 'playing' && d >= 14) {
        applyPointerAim(m, p);
        fireShot(m);
      }
      pointers[s] = null;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);

  const hasTouch =
    navigator.maxTouchPoints > 0 &&
    (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);

  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  function fmt(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + (r < 10 ? '0' + r : r);
  }

  /* ================= 界面 ================= */
  function showOverlay(html) {
    panel.innerHTML = html;
    overlay.classList.remove('hidden');
  }

  function hideOverlay() {
    overlay.classList.add('hidden');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function showMenu() {
    G.state = 'menu';
    pauseBtn.classList.add('hidden');
    let list = '';
    for (let i = 0; i < LEVELS.length; i++) {
      const L = LEVELS[i];
      let pips = '';
      for (let k = 0; k < LEVELS.length; k++) pips += '<i class="' + (k <= i ? 'on' : '') + '"></i>';
      list +=
        '<button class="level" data-action="start" data-level="' + i + '" type="button">' +
        '<span class="lv-left"><b>' + L.name + '</b><span>' + L.tag + '</span></span>' +
        '<span class="lv-right"><span class="pips">' + pips + '</span>' +
        '<span class="lv-stats">半径 ' + L.r + ' · 弹性 ' + Math.round(L.e * 100) + '% · ' + L.time + '秒</span></span>' +
        '</button>';
    }
    showOverlay(
      '<h1>崩珠挑战</h1>' +
        '<p class="sub">击球式双人协作 · 把两颗弹珠都送进右侧房间</p>' +
        '<div class="keys">' +
        '<div class="keycol p1"><b>P1 蓝珠</b>A/D 转向 · W/S 力度<br>空格 击球</div>' +
        '<div class="keycol p2"><b>P2 橙珠</b>←/→ 转向 · ↑/↓ 力度<br>回车 击球</div>' +
        '</div>' +
        '<div class="levels">' + list + '</div>' +
        '<p class="hint">大厅分三层，每层都有三道交错隔板，需要借助反弹一层层穿过。' +
        '弹珠击出后不能中途操控，停稳后才能再次击球；两颗弹珠都停在目标房间并保持片刻即通关。<br>' +
        '手机 / 平板：在自己的半屏拖拽瞄准，拖得越远力度越大，松手击球，可两人同时操作；Esc 暂停，R 重开。</p>'
    );
  }

  function showPause() {
    showOverlay(
      '<h1>暂停</h1><p class="sub">' + G.cfg.name + ' · 剩余 ' + fmt(G.timeLeft) + '</p>' +
        '<div class="btns"><button class="btn" data-action="resume" type="button">继续挑战</button>' +
        '<button class="btn ghost" data-action="restart" type="button">重新开始</button>' +
        '<button class="btn ghost" data-action="menu" type="button">选择难度</button></div>'
    );
  }

  function showWin() {
    G.state = 'result';
    pauseBtn.classList.add('hidden');
    const next = G.level < LEVELS.length - 1;
    showOverlay(
      '<h1 class="win">挑战成功！</h1>' +
        '<p class="sub">' + G.cfg.name + ' · 用时 ' + fmt(G.elapsed) + ' · 两颗弹珠都进房间啦</p>' +
        '<div class="btns">' +
        (next
          ? '<button class="btn gold" data-action="next" type="button">挑战下一关</button>' +
            '<button class="btn ghost" data-action="restart" type="button">再玩一次</button>'
          : '<button class="btn gold" data-action="restart" type="button">再玩一次</button>') +
        '<button class="btn ghost" data-action="menu" type="button">选择难度</button></div>'
    );
  }

  function showFail() {
    G.state = 'result';
    pauseBtn.classList.add('hidden');
    showOverlay(
      '<h1 class="fail">时间到</h1>' +
        '<p class="sub">别灰心，再试一次就成功了！</p>' +
        '<div class="btns"><button class="btn" data-action="restart" type="button">再试一次</button>' +
        '<button class="btn ghost" data-action="menu" type="button">选择难度</button></div>'
    );
  }

  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    ensureAudio();
    const action = btn.getAttribute('data-action');
    if (action === 'start') startLevel(parseInt(btn.getAttribute('data-level'), 10) || 0);
    else if (action === 'resume') togglePause();
    else if (action === 'restart') startLevel(G.level);
    else if (action === 'next') startLevel(Math.min(LEVELS.length - 1, G.level + 1));
    else if (action === 'menu') showMenu();
  });

  pauseBtn.addEventListener('click', () => {
    ensureAudio();
    togglePause();
    pauseBtn.blur();
  });

  /* ================= 流程 ================= */
  function startLevel(idx) {
    G.level = clamp(idx, 0, LEVELS.length - 1);
    G.cfg = LEVELS[G.level];
    G.state = 'countdown';
    G.countdown = 2.6;
    G.lastCount = 3;
    G.endT = 0;
    G.shake = 0;
    G.particles.length = 0;
    pointers[1] = null;
    pointers[2] = null;
    resetMarbles();
    hideOverlay();
    pauseBtn.classList.remove('hidden');
    ensureAudio();
    sfx.count();
  }

  function togglePause() {
    if (G.state === 'playing' || G.state === 'countdown') {
      G.prevState = G.state;
      G.state = 'paused';
      showPause();
    } else if (G.state === 'paused') {
      G.state = G.prevState;
      hideOverlay();
    }
  }

  function doWin() {
    if (G.state !== 'playing') return;
    G.state = 'win';
    G.endT = 1.35;
    G.flash = 1;
    G.shake = 9;
    pauseBtn.classList.add('hidden');
    playWinMusic();
    for (const m of G.marbles) {
      ringFx(m.x, m.y, '#ffd76a', 70);
      burstConfetti(m.x, m.y, 34);
    }
    burstConfetti(W * 0.74, H * 0.45, 40);
  }

  function doFail() {
    if (G.state !== 'playing') return;
    G.state = 'fail';
    G.endT = 1.1;
    pauseBtn.classList.add('hidden');
    playFailMusic();
    for (const m of G.marbles) ringFx(m.x, m.y, '#ffb27a', 52);
  }

  /* ================= 物理：击球式 ================= */
  const FRICTION = 250;   // 滚动摩擦（px/s²）
  const MAX_SHOT = 920;   // 满力初速度
  const STOP_V = 16;      // 低于此速度视为停下

  function updateAimInput(m, dt) {
    if (!m.ready) return;
    const k = m.id === 1
      ? { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS' }
      : { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };
    if (keys[k.left]) m.aim -= 2.4 * dt;
    if (keys[k.right]) m.aim += 2.4 * dt;
    if (keys[k.up]) m.power = clamp(m.power + 0.75 * dt, 0.12, 1);
    if (keys[k.down]) m.power = clamp(m.power - 0.75 * dt, 0.12, 1);
  }

  function fireShot(m) {
    if (!m || !m.ready || G.state !== 'playing') return;
    m.ready = false;
    m.restT = 0;
    const sp = 260 + m.power * (MAX_SHOT - 260);
    m.vx = Math.cos(m.aim) * sp;
    m.vy = Math.sin(m.aim) * sp;
    m.trail.length = 0;
    sfx.shoot();
    G.shake = Math.max(G.shake, 4);
    ringFx(m.x, m.y, C[m.id].main, m.r + 20);
    spark(
      m.x - Math.cos(m.aim) * m.r,
      m.y - Math.sin(m.aim) * m.r,
      C[m.id].light, 5, 110, 2.4
    );
  }

  function hitFx(m, imp, color) {
    if (imp > 45 && m.soundCd <= 0) {
      sfx.bounce(clamp(imp / 480, 0.15, 1));
      m.soundCd = 0.055;
    }
    if (imp > 75) {
      spark(m.x, m.y, color, 2 + Math.min(6, Math.round(imp / 100)), 90 + imp * 0.5, 2.2);
      G.shake = Math.max(G.shake, Math.min(7, imp * 0.018));
    }
  }

  function collideRect(m, r, e, color) {
    const nx = clamp(m.x, r.x, r.x + r.w);
    const ny = clamp(m.y, r.y, r.y + r.h);
    const dx = m.x - nx;
    const dy = m.y - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 > m.r * m.r) return false;

    let ux;
    let uy;
    let pen;
    if (d2 > 0.0001) {
      const d = Math.sqrt(d2);
      ux = dx / d;
      uy = dy / d;
      pen = m.r - d;
    } else {
      const l = m.x - r.x;
      const rr = r.x + r.w - m.x;
      const t = m.y - r.y;
      const b = r.y + r.h - m.y;
      const min = Math.min(l, rr, t, b);
      if (min === l) {
        ux = -1; uy = 0; pen = m.r + l;
      } else if (min === rr) {
        ux = 1; uy = 0; pen = m.r + rr;
      } else if (min === t) {
        ux = 0; uy = -1; pen = m.r + t;
      } else {
        ux = 0; uy = 1; pen = m.r + b;
      }
    }

    m.x += ux * pen;
    m.y += uy * pen;
    const vn = m.vx * ux + m.vy * uy;
    if (vn < 0) {
      const imp = -vn;
      m.vx -= (1 + e) * vn * ux;
      m.vy -= (1 + e) * vn * uy;
      hitFx(m, imp, color || '#cbb8ff');
    }
    return true;
  }

  function collideStaticCircle(m, c, e, color) {
    const dx = m.x - c.x;
    const dy = m.y - c.y;
    const min = m.r + c.r;
    const d2 = dx * dx + dy * dy;
    if (d2 > min * min) return false;

    let ux;
    let uy;
    if (d2 > 0.0001) {
      const d = Math.sqrt(d2);
      ux = dx / d;
      uy = dy / d;
    } else {
      ux = 1;
      uy = 0;
    }
    const d = Math.max(0.001, Math.sqrt(d2));
    m.x = c.x + ux * min;
    m.y = c.y + uy * min;

    const vn = m.vx * ux + m.vy * uy;
    if (vn < 0) {
      const imp = -vn;
      m.vx -= (1 + e) * vn * ux;
      m.vy -= (1 + e) * vn * uy;
      hitFx(m, imp, color || '#cbb8ff');
    }
    return true;
  }

  function collideMarbles(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const min = a.r + b.r;
    const d = Math.hypot(dx, dy);
    if (d < 0.001 || d >= min) return;

    const ux = dx / d;
    const uy = dy / d;
    const overlap = min - d;
    a.x -= ux * overlap * 0.5;
    a.y -= uy * overlap * 0.5;
    b.x += ux * overlap * 0.5;
    b.y += uy * overlap * 0.5;

    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * ux + rvy * uy;
    if (vn < 0) {
      const e = clamp(0.85 + G.cfg.e * 0.12, 0.85, 0.97);
      const j = (-(1 + e) * vn) / 2;
      a.vx -= j * ux;
      a.vy -= j * uy;
      b.vx += j * ux;
      b.vy += j * uy;
      const imp = -vn;
      if (imp > 45) {
        sfx.clack(clamp(imp / 520, 0.15, 1));
        G.shake = Math.max(G.shake, Math.min(6, imp * 0.015));
        spark((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffe9c0', 3 + Math.min(7, Math.round(imp / 90)), 100 + imp * 0.45, 2.4);
      }
    }
  }

  function fanState(f) {
    const phase = (G.t + f.phase) % f.period;
    if (phase >= f.on) return 0;
    return Math.sin((phase / f.on) * Math.PI);
  }

  function applyWind(h) {
    for (let i = 0; i < FURN.length; i++) {
      const f = FURN[i];
      if (f.kind !== 'fan') continue;
      const env = fanState(f);
      if (env <= 0) continue;
      const force = f.force * G.cfg.fan * env;
      for (const m of G.marbles) {
        if (m.ready) continue; // 停下的弹珠不会被风推动
        if (Math.hypot(m.vx, m.vy) < 40) continue; // 接近停下时不再受风，保证能停稳
        const inRoom = f.room === 0 ? m.x < WALL_A_X : m.x > WALL_B_X + WALL_W;
        if (inRoom) m.vx += f.dir * force * h;
      }
    }
  }

  function updatePlay(dt) {
    G.elapsed += dt;
    G.timeLeft -= dt;
    if (G.timeLeft <= 0) {
      G.timeLeft = 0;
      doFail();
      return;
    }

    // 风扇起风的瞬间播放风声
    for (const f of FURN) {
      if (f.kind !== 'fan') continue;
      const on = fanState(f) > 0.01;
      if (on && !f.wasOn) sfx.whoosh();
      f.wasOn = on;
    }

    for (const m of G.marbles) {
      m.soundCd = Math.max(0, m.soundCd - dt);
      updateAimInput(m, dt);
    }

    const steps = 3;
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      applyWind(h);
      for (const m of G.marbles) {
        // 滚动摩擦：弹珠靠惯性滑行，逐渐停下
        const sp0 = Math.hypot(m.vx, m.vy);
        if (sp0 > 0) {
          const ns = Math.max(0, sp0 - FRICTION * h);
          if (ns === 0) {
            m.vx = 0;
            m.vy = 0;
          } else {
            m.vx = (m.vx / sp0) * ns;
            m.vy = (m.vy / sp0) * ns;
          }
        }

        m.x += m.vx * h;
        m.y += m.vy * h;

        for (let i = 0; i < WALLS.length; i++) collideRect(m, WALLS[i], G.cfg.e, '#cbb8ff');
        for (let i = 0; i < FURN.length; i++) {
          const f = FURN[i];
          const e = clamp(G.cfg.e * (f.e || 0.5), 0.12, 0.95);
          if (f.shape === 'circle') collideStaticCircle(m, f, e, '#f3d7ff');
          else collideRect(m, f, e, '#f3d7ff');
        }

        // 兜底：不允许离开房间边界
        m.x = clamp(m.x, 12 + m.r, W - 12 - m.r);
        m.y = clamp(m.y, 12 + m.r, H - 12 - m.r);
      }
      collideMarbles(G.marbles[0], G.marbles[1]);
    }

    for (const m of G.marbles) {
      const sp = Math.hypot(m.vx, m.vy);
      if (sp < STOP_V) {
        m.vx = 0;
        m.vy = 0;
        m.restT += dt;
        if (m.restT >= 0.28) m.ready = true;
      } else {
        m.restT = 0;
        m.ready = false;
      }

      if (sp > 12) {
        m.trail.push({ x: m.x, y: m.y });
        if (m.trail.length > 10) m.trail.shift();
      } else if (m.trail.length) {
        m.trail.shift();
      }

      const was = m.inGoal;
      m.inGoal = m.x > GOAL_X && m.y > 24 && m.y < H - 24;
      if (!was && m.inGoal) {
        sfx.enter();
        ringFx(m.x, m.y, C[m.id].main, 42);
      } else if (was && !m.inGoal) {
        sfx.leave();
      }
    }

    // 两颗弹珠都停在目标房间，保持片刻即通关
    const both =
      G.marbles[0].inGoal && G.marbles[1].inGoal &&
      G.marbles[0].ready && G.marbles[1].ready;
    if (both) {
      G.hold += dt;
      if (Math.random() < 0.35) {
        const m = G.marbles[Math.random() < 0.5 ? 0 : 1];
        spark(m.x + rand(-20, 20), m.y + rand(-20, 20), '#ffe6a3', 1, 40, 2);
      }
      if (G.hold >= G.cfg.hold) doWin();
    } else {
      G.hold = Math.max(0, G.hold - dt * 1.5);
    }
  }

  function update(dt) {
    G.t += dt;
    G.shake = Math.max(0, G.shake - 46 * dt);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.6);
    updateParticles(dt);

    if (G.state === 'countdown') {
      G.countdown -= dt;
      const n = Math.ceil(G.countdown);
      if (n > 0 && n < G.lastCount) {
        G.lastCount = n;
        sfx.count();
      }
      if (G.countdown <= 0) {
        G.countdown = 0;
        G.state = 'playing';
        G.flash = 0.9;
        sfx.go();
      }
      return;
    }

    if (G.state === 'playing') {
      updatePlay(dt);
      return;
    }

    if (G.state === 'win' || G.state === 'fail') {
      G.endT -= dt;
      if (G.endT <= 0) {
        G.endT = 0;
        if (G.state === 'win') showWin();
        else showFail();
      }
    }
  }

  /* ================= 粒子 ================= */
  function addParticle(p) {
    if (G.particles.length > 520) G.particles.shift();
    G.particles.push(p);
  }

  function spark(x, y, color, n, speed, size) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = rand(speed * 0.25, speed);
      addParticle({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.22, 0.5), max: 0.5,
        size: rand(size * 0.5, size),
        color: color, drag: 2.6
      });
    }
  }

  function ringFx(x, y, color, size) {
    addParticle({ x: x, y: y, vx: 0, vy: 0, life: 0.5, max: 0.5, size: size, color: color, ring: true });
  }

  function burstConfetti(x, y, n) {
    const cols = ['#ffd76a', '#ff9440', '#3fe0ff', '#a4ffcf', '#ff8fb8', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const sp = rand(120, 460);
      addParticle({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        life: rand(0.9, 1.7), max: 1.7,
        size: rand(3, 6),
        color: cols[(Math.random() * cols.length) | 0],
        conf: true, rot: rand(0, TAU), vr: rand(-8, 8),
        gravity: 300, drag: 0.7
      });
    }
  }

  function updateParticles(dt) {
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        G.particles.splice(i, 1);
        continue;
      }
      if (p.ring) continue;
      const drag = 1 - Math.min(1, (p.drag || 3) * dt);
      p.vx *= drag;
      p.vy *= drag;
      if (p.gravity) p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.vr) p.rot += p.vr * dt;
    }
  }

  /* ================= 绘制工具 ================= */
  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /* ================= 场景绘制 ================= */
  function drawRug(x, y, w, h, tint) {
    ctx.save();
    roundRect(x, y, w, h, 16);
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 225, 180, 0.13)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 225, 180, 0.07)';
    roundRect(x + 10, y + 10, w - 20, h - 20, 12);
    ctx.stroke();
    ctx.restore();
  }

  function drawFloor() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#251c30');
    g.addColorStop(0.5, '#1b1426');
    g.addColorStop(1, '#120e1b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    const rooms = [
      { x0: 12, x1: WALL_A_X },
      { x0: WALL_B_X + WALL_W, x1: W - 12 }
    ];
    for (const r of rooms) {
      let i = 0;
      for (let y = 12; y < H - 12; y += 44, i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255, 196, 130, 0.035)' : 'rgba(255, 196, 130, 0.014)';
        ctx.fillRect(r.x0, y, r.x1 - r.x0, 44);
        ctx.strokeStyle = 'rgba(255, 210, 160, 0.05)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(r.x0, y + 0.5);
        ctx.lineTo(r.x1, y + 0.5);
        ctx.stroke();

        const off = (i % 3) * 80 + 40;
        ctx.beginPath();
        ctx.moveTo(r.x0 + off, y);
        ctx.lineTo(r.x0 + off, y + 44);
        ctx.stroke();
      }
    }

    // 大厅分三层：三段深浅不同的方砖区域
    const bands = [
      { x0: HALL_X0, x1: 417 },
      { x0: 417, x1: 542 },
      { x0: 542, x1: HALL_X1 }
    ];
    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      ctx.fillStyle = b % 2
        ? 'rgba(44, 34, 56, 0.96)'
        : 'rgba(30, 23, 41, 0.96)';
      ctx.fillRect(band.x0, 12, band.x1 - band.x0, H - 24);

      const tile = 44;
      for (let y = 12; y < H - 12; y += tile) {
        for (let x = band.x0; x < band.x1; x += tile) {
          if ((((x / tile) | 0) + ((y / tile) | 0)) % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 220, 170, 0.022)';
            ctx.fillRect(x, y, Math.min(tile, band.x1 - x), Math.min(tile, H - 12 - y));
          }
        }
      }
      ctx.strokeStyle = 'rgba(255, 220, 170, 0.04)';
      ctx.lineWidth = 1;
      for (let x = band.x0 + tile; x < band.x1; x += tile) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 12);
        ctx.lineTo(x + 0.5, H - 12);
        ctx.stroke();
      }
      for (let y = 12 + tile; y < H - 12; y += tile) {
        ctx.beginPath();
        ctx.moveTo(band.x0, y + 0.5);
        ctx.lineTo(band.x1, y + 0.5);
        ctx.stroke();
      }
    }

    // 三层之间的金色分隔线
    ctx.strokeStyle = 'rgba(255, 215, 140, 0.22)';
    ctx.lineWidth = 2;
    for (const lx of [417, 542]) {
      ctx.beginPath();
      ctx.moveTo(lx, 12);
      ctx.lineTo(lx, H - 12);
      ctx.stroke();
    }

    // 两侧房间地毯 + 大厅长毯
    drawRug(40, 196, 196, 220, 'rgba(63, 224, 255, 0.05)');
    drawRug(716, 196, 200, 220, 'rgba(255, 215, 106, 0.06)');
    drawRug(318, 104, 330, 392, 'rgba(255, 215, 106, 0.03)');

    // 大厅顶灯氛围
    const lg = ctx.createRadialGradient(480, 300, 20, 480, 300, 240);
    lg.addColorStop(0, 'rgba(255, 226, 170, 0.06)');
    lg.addColorStop(1, 'rgba(255, 226, 170, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(HALL_X0, 12, HALL_X1 - HALL_X0, H - 24);
  }

  function drawDoorway() {
    const t = G.t;
    const cy = (DOOR_Y0 + DOOR_Y1) / 2;

    for (const wx of [WALL_A_X, WALL_B_X]) {
      const g = ctx.createLinearGradient(wx - 40, 0, wx + WALL_W + 60, 0);
      g.addColorStop(0, 'rgba(255, 215, 106, 0)');
      g.addColorStop(0.5, 'rgba(255, 215, 106,' + (0.1 + 0.05 * Math.sin(t * 3)).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255, 215, 106, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(wx - 40, DOOR_Y0 - 20, WALL_W + 100, DOOR_Y1 - DOOR_Y0 + 40);

      ctx.strokeStyle = 'rgba(255, 225, 160, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx - 6, DOOR_Y0);
      ctx.lineTo(wx + WALL_W + 6, DOOR_Y0);
      ctx.moveTo(wx - 6, DOOR_Y1);
      ctx.lineTo(wx + WALL_W + 6, DOOR_Y1);
      ctx.stroke();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.8 + i / 3) % 1;
        const x = wx + 10 + p * 100;
        const a = Math.sin(Math.PI * p) * 0.55;
        ctx.strokeStyle = 'rgba(255, 220, 140,' + a.toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 7, cy - 9);
        ctx.lineTo(x + 3, cy);
        ctx.lineTo(x - 7, cy + 9);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 右侧目标房间的暖色氛围
    const rg = ctx.createLinearGradient(WALL_B_X + WALL_W, 0, W, 0);
    rg.addColorStop(0, 'rgba(255, 215, 106, 0.07)');
    rg.addColorStop(1, 'rgba(255, 215, 106, 0.012)');
    ctx.fillStyle = rg;
    ctx.fillRect(WALL_B_X + WALL_W, 12, W - 12 - WALL_B_X - WALL_W, H - 24);
  }

  function drawWalls() {
    for (const w of WALLS) {
      if (w.bar) {
        const g = ctx.createLinearGradient(w.x, 0, w.x + w.w, 0);
        g.addColorStop(0, '#6a5364');
        g.addColorStop(0.45, '#453444');
        g.addColorStop(1, '#2a1f2e');
        ctx.fillStyle = g;
        roundRect(w.x, w.y, w.w, w.h, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 205, 150, 0.35)';
        ctx.lineWidth = 1.5;
        roundRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1, 4);
        ctx.stroke();

        // 隔板端头灯点与横向压条
        ctx.fillStyle = 'rgba(255, 215, 140, 0.75)';
        ctx.beginPath();
        ctx.arc(w.x + w.w / 2, w.y + 8, 3, 0, TAU);
        ctx.arc(w.x + w.w / 2, w.y + w.h - 8, 3, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20, 12, 20, 0.35)';
        ctx.lineWidth = 1;
        for (let y = w.y + 40; y < w.y + w.h - 20; y += 50) {
          ctx.beginPath();
          ctx.moveTo(w.x + 3, y);
          ctx.lineTo(w.x + w.w - 3, y);
          ctx.stroke();
        }
        continue;
      }

      const g = ctx.createLinearGradient(0, w.y, 0, w.y + w.h);
      g.addColorStop(0, '#4a3a58');
      g.addColorStop(0.4, '#332740');
      g.addColorStop(1, '#1e1728');
      ctx.fillStyle = g;
      roundRect(w.x, w.y, w.w, w.h, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 213, 160, 0.16)';
      ctx.lineWidth = 1;
      roundRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1, 3);
      ctx.stroke();
    }

    // 门洞上下沿高光
    for (const wx of [WALL_A_X, WALL_B_X]) {
      ctx.fillStyle = 'rgba(255, 226, 170, 0.22)';
      ctx.fillRect(wx, DOOR_Y0 - 4, WALL_W, 4);
      ctx.fillRect(wx, DOOR_Y1, WALL_W, 4);
    }
  }

  function furnitureShadow(f) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    if (f.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(f.x + 5, f.y + 7, f.r, 0, TAU);
      ctx.fill();
    } else {
      roundRect(f.x + 5, f.y + 7, f.w, f.h, 10);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDesk(f) {
    const g = ctx.createLinearGradient(f.x, f.y, f.x, f.y + f.h);
    g.addColorStop(0, '#9a6a45');
    g.addColorStop(0.55, '#7a4f33');
    g.addColorStop(1, '#5a3824');
    ctx.fillStyle = g;
    roundRect(f.x, f.y, f.w, f.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 220, 180, 0.28)';
    ctx.lineWidth = 1.5;
    roundRect(f.x + 1, f.y + 1, f.w - 2, f.h - 2, 8);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(60, 32, 18, 0.32)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(f.x + 8, f.y + (f.h / 4) * i);
      ctx.lineTo(f.x + f.w - 8, f.y + (f.h / 4) * i + 3);
      ctx.stroke();
    }

    const lx = f.x + f.w - 24;
    const ly = f.y + 18;
    ctx.fillStyle = 'rgba(255, 214, 120, 0.16)';
    ctx.beginPath();
    ctx.arc(lx, ly, 20, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#d9b46a';
    ctx.beginPath();
    ctx.arc(lx, ly, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.5, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#3f6f8f';
    roundRect(f.x + 12, f.y + 12, 38, 15, 3);
    ctx.fill();
    ctx.fillStyle = '#e8e0cc';
    roundRect(f.x + 15, f.y + 14, 32, 10, 2);
    ctx.fill();
    ctx.fillStyle = '#8f5a7a';
    roundRect(f.x + 12, f.y + 32, 32, 12, 3);
    ctx.fill();
  }

  function drawChair(f) {
    ctx.fillStyle = '#2f3a4a';
    roundRect(f.x - 20, f.y - 30, 40, 12, 6);
    ctx.fill();
    const g = ctx.createRadialGradient(f.x - 6, f.y - 8, 4, f.x, f.y, f.r);
    g.addColorStop(0, '#6d7f96');
    g.addColorStop(1, '#35404f');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r - 2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 230, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r - 7, 0, TAU);
    ctx.stroke();
  }

  function drawCabinet(f) {
    const g = ctx.createLinearGradient(f.x, f.y, f.x, f.y + f.h);
    g.addColorStop(0, '#6a5470');
    g.addColorStop(0.5, '#4c3a54');
    g.addColorStop(1, '#32243a');
    ctx.fillStyle = g;
    roundRect(f.x, f.y, f.w, f.h, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 215, 180, 0.22)';
    ctx.lineWidth = 1.5;
    roundRect(f.x + 1, f.y + 1, f.w - 2, f.h - 2, 6);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(20, 12, 24, 0.5)';
    ctx.beginPath();
    ctx.moveTo(f.x + f.w / 2, f.y + 4);
    ctx.lineTo(f.x + f.w / 2, f.y + f.h - 4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 220, 160, 0.7)';
    ctx.beginPath();
    ctx.arc(f.x + f.w / 2 - 10, f.y + f.h / 2, 2.5, 0, TAU);
    ctx.arc(f.x + f.w / 2 + 10, f.y + f.h / 2, 2.5, 0, TAU);
    ctx.fill();
  }

  function drawBed(f) {
    ctx.fillStyle = '#3c2c46';
    roundRect(f.x, f.y, f.w, f.h, 10);
    ctx.fill();

    const g = ctx.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
    g.addColorStop(0, '#e9e2ee');
    g.addColorStop(1, '#c9bed4');
    ctx.fillStyle = g;
    roundRect(f.x + 8, f.y + 8, f.w - 16, f.h - 16, 8);
    ctx.fill();

    ctx.fillStyle = '#fbf8ff';
    const pw = Math.min(36, f.w * 0.35);
    roundRect(f.x + 10, f.y + 14, pw, f.h - 28, 7);
    ctx.fill();

    const bwid = Math.min(44, f.w * 0.42);
    const bxx = f.x + f.w - 8 - bwid;
    ctx.fillStyle = '#5d6f9e';
    roundRect(bxx, f.y + 8, bwid, f.h - 16, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(bxx + (bwid / 4) * i, f.y + 12);
      ctx.lineTo(bxx + (bwid / 4) * i, f.y + f.h - 12);
      ctx.stroke();
    }
  }

  function drawFan(f) {
    const active = fanState(f);
    const ang = G.t * (6 + active * 16) * f.dir;

    ctx.save();
    ctx.translate(f.x, f.y);

    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, f.r);
    g.addColorStop(0, '#46536a');
    g.addColorStop(1, '#222a38');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, f.r, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = 'rgba(200, 225, 255, 0.18)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, (f.r - 5) * (i / 3), 0, TAU);
      ctx.stroke();
    }

    ctx.rotate(ang);
    for (let i = 0; i < 3; i++) {
      ctx.rotate(TAU / 3);
      ctx.fillStyle = active > 0.02 ? 'rgba(170, 230, 255, 0.5)' : 'rgba(170, 200, 235, 0.28)';
      ctx.beginPath();
      ctx.ellipse(f.r * 0.46, 0, f.r * 0.4, f.r * 0.17, 0.35, 0, TAU);
      ctx.fill();
    }

    ctx.fillStyle = '#c9d6ea';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, TAU);
    ctx.fill();

    if (active > 0.02) {
      ctx.strokeStyle = 'rgba(150, 225, 255,' + (0.35 * active).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, f.r + 5, 0, TAU);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawFurniture() {
    for (const f of FURN) {
      furnitureShadow(f);
      if (f.kind === 'desk') drawDesk(f);
      else if (f.kind === 'chair') drawChair(f);
      else if (f.kind === 'cabinet') drawCabinet(f);
      else if (f.kind === 'bed') drawBed(f);
      else if (f.kind === 'fan') drawFan(f);
    }
  }

  function drawWind() {
    for (const f of FURN) {
      if (f.kind !== 'fan') continue;
      const env = fanState(f);
      if (env <= 0) continue;
      const x0 = f.room === 0 ? 12 : WALL_B_X + WALL_W;
      const x1 = f.room === 0 ? WALL_A_X : W - 12;
      const roomW = x1 - x0;

      ctx.save();
      ctx.strokeStyle = 'rgba(165, 230, 255,' + (0.2 * env).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const yy = 54 + i * ((H - 108) / 6) + Math.sin(G.t * 1.7 + i) * 6;
        let x;
        if (f.dir > 0) x = x0 + (((G.t * 250 + i * 131) % (roomW + 100)) - 50);
        else x = x1 - (((G.t * 250 + i * 131) % (roomW + 100)) - 50);
        ctx.beginPath();
        ctx.moveTo(x, yy);
        ctx.lineTo(x + 52 * f.dir, yy + Math.sin(G.t * 3 + i) * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawMarble(m) {
    const col = C[m.id];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < m.trail.length; i++) {
      const t = (i + 1) / m.trail.length;
      ctx.fillStyle = rgba(col.main, 0.05 * t);
      ctx.beginPath();
      ctx.arc(m.trail[i].x, m.trail[i].y, m.r * 0.85 * t, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(m.x + 4, m.y + 6, m.r * 0.95, m.r * 0.8, 0, 0, TAU);
    ctx.fill();

    const g = ctx.createRadialGradient(
      m.x - m.r * 0.35, m.y - m.r * 0.38, m.r * 0.12,
      m.x, m.y, m.r
    );
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.22, col.light);
    g.addColorStop(0.62, col.main);
    g.addColorStop(1, col.dim);
    ctx.save();
    ctx.shadowColor = rgba(col.main, 0.75);
    ctx.shadowBlur = 18;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r * 0.82, Math.PI * 1.05, Math.PI * 1.55);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.ellipse(m.x - m.r * 0.32, m.y - m.r * 0.38, m.r * 0.24, m.r * 0.16, -0.6, 0, TAU);
    ctx.fill();

    if (m.inGoal) {
      const a = 0.5 + 0.3 * Math.sin(G.t * 6);
      ctx.strokeStyle = 'rgba(255, 216, 120,' + a.toFixed(2) + ')';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + 7, G.t * 1.5, G.t * 1.5 + TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawAim(m) {
    if (!m.ready || G.state !== 'playing') return;
    const col = C[m.id];
    const ca = Math.cos(m.aim);
    const sa = Math.sin(m.aim);
    const len = m.r + 26 + m.power * 120;
    const ex = m.x + ca * len;
    const ey = m.y + sa * len;

    ctx.save();
    ctx.strokeStyle = rgba(col.main, 0.8);
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(m.x + ca * (m.r + 4), m.y + sa * (m.r + 4));
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(ex, ey);
    ctx.rotate(m.aim);
    ctx.fillStyle = col.light;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-4, 6);
    ctx.lineTo(-4, -6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 力度环
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r + 8, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = col.main;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r + 8, -Math.PI / 2, -Math.PI / 2 + TAU * m.power);
    ctx.stroke();

    // 待击球脉动
    const a = 0.22 + 0.14 * Math.sin(G.t * 4);
    ctx.strokeStyle = rgba(col.light, a);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r + 14, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawMarbles() {
    for (const m of G.marbles) drawMarble(m);
  }

  function drawParticles() {
    ctx.save();
    for (const p of G.particles) {
      const t = clamp(p.life / p.max, 0, 1);
      if (p.ring) {
        ctx.globalAlpha = t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * t + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t) + 10, 0, TAU);
        ctx.stroke();
        continue;
      }
      ctx.globalAlpha = Math.min(1, t * 1.6);
      if (p.conf) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.4, p.size * t), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawVignette() {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.8);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  /* ================= 屏幕空间界面 ================= */
  function drawHUD() {
    const s = clamp(view.cw / 760, 0.72, 1);
    ctx.save();
    ctx.scale(s, s);
    const cw = view.cw / s;
    const pad = 12;
    const cfg = G.cfg;

    roundRect(pad, pad, 158, 54, 13);
    ctx.fillStyle = 'rgba(10, 8, 18, 0.66)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 150, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 23px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = G.timeLeft <= 10 ? '#ff6b6b' : '#f6f1ff';
    ctx.fillText(fmt(G.timeLeft), pad + 14, pad + 21);
    ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = '#a99cbd';
    ctx.fillText('难度 · ' + cfg.name, pad + 14, pad + 41);

    const bw = 176;
    const bx = cw - pad - bw;
    roundRect(bx, pad, bw, 54, 13);
    ctx.fillStyle = 'rgba(10, 8, 18, 0.66)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 150, 0.18)';
    ctx.stroke();

    const ratio = clamp(G.hold / cfg.hold, 0, 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cfc2e0';
    ctx.font = '600 11px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('双珠就位', bx + 12, pad + 15);
    ctx.textAlign = 'right';
    ctx.fillStyle = ratio > 0 ? '#ffd76a' : '#8f83a4';
    ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(Math.round(ratio * 100) + '%', bx + bw - 12, pad + 15);

    roundRect(bx + 12, pad + 24, bw - 24, 8, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    if (ratio > 0) {
      roundRect(bx + 12, pad + 24, (bw - 24) * ratio, 8, 4);
      ctx.fillStyle = '#ffd76a';
      ctx.fill();
    }

    for (let i = 0; i < 2; i++) {
      const m = G.marbles[i];
      if (!m) continue;
      const cx = bx + 16 + i * 84;
      const cy = pad + 44;
      const st = m.inGoal
        ? (m.ready ? '已就位' : '进房中')
        : (m.ready ? '可击球' : '运动中');
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, TAU);
      ctx.fillStyle = m.inGoal || m.ready ? C[m.id].main : 'rgba(255, 255, 255, 0.18)';
      ctx.fill();
      if (m.inGoal || m.ready) {
        ctx.strokeStyle = rgba(C[m.id].main, 0.5);
        ctx.beginPath();
        ctx.arc(cx, cy, 7.5, 0, TAU);
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = m.inGoal || m.ready ? C[m.id].light : '#8f83a4';
      ctx.font = '600 10px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('P' + m.id + ' ' + st, cx + 9, cy);
    }
    ctx.restore();
  }

  function drawCenterText() {
    const cx = view.cw / 2;
    const cy = view.ch / 2;
    const base = Math.min(view.cw, view.ch);
    const big = Math.round(base * 0.18);
    const mid = Math.round(base * 0.1);
    const small = Math.max(11, Math.round(base * 0.03));

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (G.state === 'countdown') {
      const n = Math.ceil(G.countdown);
      const frac = G.countdown - Math.floor(G.countdown);
      const scale = 1 + (1 - frac) * 0.16;
      const txt = n > 0 ? String(Math.min(3, n)) : '开始';
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.font = '800 ' + big + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(255, 248, 235,' + (0.4 + 0.55 * frac).toFixed(2) + ')';
      ctx.shadowColor = '#ffd76a';
      ctx.shadowBlur = 42;
      ctx.fillText(txt, 0, 0);
      ctx.shadowBlur = 0;
      ctx.font = '600 ' + small + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(210, 198, 230, 0.8)';
      ctx.fillText(G.cfg.name + ' · ' + G.cfg.time + ' 秒', 0, big * 0.72);
    } else if (G.state === 'playing' && G.flash > 0) {
      ctx.globalAlpha = Math.min(1, G.flash * 1.4);
      ctx.font = '800 ' + mid + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#fff8ea';
      ctx.shadowColor = '#ffd76a';
      ctx.shadowBlur = 36;
      ctx.fillText('开始！', cx, cy);
    } else if (G.state === 'win') {
      ctx.font = '800 ' + mid + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#ffd76a';
      ctx.shadowColor = '#ffd76a';
      ctx.shadowBlur = 40;
      ctx.fillText('挑战成功！', cx, cy);
    } else if (G.state === 'fail') {
      ctx.font = '800 ' + Math.round(mid * 0.9) + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = '#ffb27a';
      ctx.shadowColor = '#ff9440';
      ctx.shadowBlur = 34;
      ctx.fillText('时间到', cx, cy);
      ctx.shadowBlur = 0;
      ctx.font = '600 ' + small + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(220, 205, 235, 0.82)';
      ctx.fillText('没关系，再来一次！', cx, cy + mid * 0.7);
    }
    ctx.restore();
  }

  function drawAimStick(id, dx, dy) {
    const p = pointers[id];
    const active = !!p;
    const m = G.marbles[id - 1];
    if (!m) return;
    const bx = active ? p.ox : dx;
    const by = active ? p.oy : dy;
    const R = active ? 60 : 36;
    const col = C[id].main;
    const ready = m.ready;

    ctx.save();
    ctx.globalAlpha = active ? 0.65 : ready ? 0.24 : 0.1;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, R, 0, TAU);
    ctx.stroke();

    ctx.globalAlpha = active ? 0.1 : 0.05;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, by, R, 0, TAU);
    ctx.fill();

    let kx = bx;
    let ky = by;
    if (active) {
      let ox = p.x - p.ox;
      let oy = p.y - p.oy;
      const d = Math.hypot(ox, oy);
      if (d > R) {
        ox = (ox / d) * R;
        oy = (oy / d) * R;
      }
      kx = p.ox + ox;
      ky = p.oy + oy;

      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by, R + 6, -Math.PI / 2, -Math.PI / 2 + TAU * m.power);
      ctx.stroke();
    }

    ctx.globalAlpha = active ? 0.95 : ready ? 0.5 : 0.22;
    const g = ctx.createRadialGradient(kx - 5, ky - 6, 3, kx, ky, 20);
    g.addColorStop(0, C[id].light);
    g.addColorStop(1, col);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(kx, ky, active ? 18 : 13, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = active ? 0.85 : 0.5;
    ctx.fillStyle = '#f4ecff';
    ctx.font = '700 11px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = active
      ? 'P' + id + ' ' + Math.round(m.power * 100) + '%'
      : 'P' + id + ' ' + (ready ? '拖拽瞄准' : '运动中');
    ctx.fillText(label, bx, by + R + 14);
    ctx.restore();
  }

  function drawTouchUI() {
    if (!hasTouch) return;
    if (G.state !== 'playing') return;
    const cy = view.ch - 78;
    drawAimStick(1, 76, cy);
    drawAimStick(2, view.cw - 76, cy);
  }

  /* ================= 主绘制 ================= */
  function draw() {
    const dpr = view.dpr;
    const s = view.s;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#08060f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const sh = G.shake;
    const shx = sh > 0.2 ? rand(-sh, sh) : 0;
    const shy = sh > 0.2 ? rand(-sh, sh) : 0;

    if (view.rot) {
      ctx.setTransform(
        0, s * dpr, -s * dpr, 0,
        (view.ox + shx + H * s) * dpr,
        (view.oy + shy) * dpr
      );
    } else {
      ctx.setTransform(s * dpr, 0, 0, s * dpr, (view.ox + shx) * dpr, (view.oy + shy) * dpr);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    drawFloor();
    drawDoorway();
    drawWalls();
    drawFurniture();
    drawWind();
    for (const m of G.marbles) drawAim(m);
    drawMarbles();
    drawParticles();
    drawVignette();

    ctx.restore();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHUD();
    drawCenterText();
    drawTouchUI();
  }

  /* ================= 主循环 ================= */
  let lastT = 0;

  function frame(t) {
    if (!lastT) lastT = t;
    let dt = (t - lastT) / 1000;
    lastT = t;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  resetMarbles();
  resize();
  showMenu();
  requestAnimationFrame(frame);
})();
