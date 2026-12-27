(function () {
  'use strict';

  /* ================= 常量 ================= */
  const W = 960;            // 逻辑战场宽
  const H = 600;            // 逻辑战场高
  const TANK_R = 17;
  const TANK_SPEED = 172;
  const BULLET_SPEED = 470;
  const FIRE_CD = 0.34;
  const MAX_BULLETS = 3;
  const MAX_HP = 3;
  const WIN_ROUNDS = 3;
  const TAU = Math.PI * 2;

  const C = {
    1: { main: '#3fe0ff', dim: '#0a4b5c', light: '#ddfbff' },
    2: { main: '#ff9440', dim: '#5a2c0a', light: '#ffe6cc' }
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ================= DOM ================= */
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('overlay');
  const panel = document.getElementById('panel');
  const pauseBtn = document.getElementById('pauseBtn');
  const debugBtn = document.getElementById('debugBtn');
  const debugPanel = document.getElementById('debugPanel');

  /* ================= 调试信息层 ================= */
  const dbg = {
    on: false,
    frames: 0,
    cost: 0,
    peak: 0,
    resizes: 0,
    error: '',
    note: '',
    lastPaint: 0
  };

  function setDebug(on) {
    dbg.on = on;
    debugPanel.classList.toggle('hidden', !on);
    debugBtn.classList.toggle('active', on);
    dbg.lastPaint = 0;
    if (on) paintDebug(true);
  }

  function paintDebug(force) {
    if (!dbg.on) return;
    const now = performance.now();
    if (!force && now - dbg.lastPaint < 250) return;
    const span = Math.max(1, now - dbg.lastPaint);
    const fps = Math.round((dbg.frames * 1000) / span);
    dbg.lastPaint = now;
    dbg.frames = 0;
    const vv = window.visualViewport;
    const vvText = vv
      ? Math.round(vv.width) + '×' + Math.round(vv.height) + ' scale ' + vv.scale.toFixed(2)
      : 'n/a';
    let text;
    try {
      text = [
        '坦克大战 · 调试信息层 (build v4)',
        'fps ' + fps + ' | 本帧耗时 ' + dbg.cost.toFixed(1) + 'ms | 峰值间隔 ' + dbg.peak.toFixed(0) + 'ms',
        '状态 ' + G.state + ' | 第 ' + G.round + ' 局 | 比分 ' + G.wins[1] + ':' + G.wins[2] +
          ' | 血量 ' + players[0].hp + '/' + players[1].hp,
        '画布 ' + canvas.width + '×' + canvas.height + ' @' + view.dpr.toFixed(2) +
          ' | CSS ' + view.cw + '×' + view.ch + ' | 竖屏旋转 ' + (view.rot ? '是' : '否'),
        'visualViewport ' + vvText + ' | 画布重建 ' + dbg.resizes + ' 次',
        '粒子 ' + G.particles.length + ' | 子弹 ' + G.bullets.length + ' | 音色 ' + voices.active,
        '最近错误: ' + (dbg.error || '无') + (dbg.note ? ' | ' + dbg.note : '')
      ].join('\n');
    } catch (e) {
      text = '调试层初始化中…';
    }
    debugPanel.textContent = text;
    dbg.peak = 0;
  }

  function recordError(where, err) {
    const msg = err && err.message ? err.message : String(err);
    dbg.error = where + ': ' + msg;
    if (dbg.on) paintDebug(true);
  }

  window.addEventListener('error', (e) => recordError('window.error', e.error || e.message));
  window.addEventListener('unhandledrejection', (e) => recordError('promise', e.reason));

  debugBtn.addEventListener('click', () => {
    setDebug(!dbg.on);
    debugBtn.blur();
  });

  if (/[?&]debug=1/.test(location.search)) {
    setTimeout(function () {
      setDebug(true);
    }, 0);
  }

  /* ================= 视口适配 ================= */
  const view = { dpr: 1, cw: 1, ch: 1, s: 1, ox: 0, oy: 0, rot: false };

  // iPad Safari 上每次改 canvas.width/height 都要重新分配整块 backing store，
  // 连续触发（工具栏收放、页码缩放、visualViewport 抖动）会把内存和主线程拖死。
  // 这里：尺寸没变就不重建、事件合并到一帧、连续变化做 140ms 防抖，并给像素总量设上限。
  const MAX_CANVAS_PX = 2200000;
  let baseDpr = Math.min(window.devicePixelRatio || 1, 2);
  let resizeTimer = 0;
  let resizeFirstAt = 0;

  function computeLayout() {
    const rect = stage.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width));
    const ch = Math.max(1, Math.round(rect.height));
    let dpr = Math.min(baseDpr, 2);
    const budget = Math.sqrt(MAX_CANVAS_PX / (cw * ch));
    if (dpr > budget) dpr = Math.max(1, budget);
    const rot = ch > cw * 1.08;
    const pw = rot ? H : W;
    const ph = rot ? W : H;
    const s = Math.min(cw / pw, ch / ph);
    return { cw: cw, ch: ch, dpr: dpr, rot: rot, s: s, ox: (cw - pw * s) / 2, oy: (ch - ph * s) / 2 };
  }

  function resize() {
    const L = computeLayout();
    const pxW = Math.round(L.cw * L.dpr);
    const pxH = Math.round(L.ch * L.dpr);
    if (pxW === canvas.width && pxH === canvas.height && L.cw === view.cw && L.ch === view.ch) {
      return; // 尺寸没变，绝不重建画布
    }
    try {
      canvas.width = pxW;
      canvas.height = pxH;
    } catch (e) {
      // 内存不足时降级像素密度，而不是让页面崩掉
      recordError('canvas', e);
      baseDpr = Math.max(1, baseDpr * 0.75);
      return;
    }
    canvas.style.width = L.cw + 'px';
    canvas.style.height = L.ch + 'px';
    view.dpr = L.dpr;
    view.cw = L.cw;
    view.ch = L.ch;
    view.rot = L.rot;
    view.s = L.s;
    view.ox = L.ox;
    view.oy = L.oy;
    dbg.resizes++;
  }

  function scheduleResize() {
    // 只在尺寸“稳定后”重建一次画布：iOS 工具栏收放 / 地址栏伸缩会连续触发几十次尺寸变化，
    // 每次都重建 backing store 会造成内存抖动 + 主线程长时间占用。
    const now = Date.now();
    if (!resizeFirstAt) resizeFirstAt = now;
    clearTimeout(resizeTimer);
    const wait = now - resizeFirstAt > 400 ? 0 : 120;
    resizeTimer = setTimeout(function () {
      resizeTimer = 0;
      resizeFirstAt = 0;
      resize();
    }, wait);
  }

  if (window.ResizeObserver) {
    new ResizeObserver(scheduleResize).observe(stage);
  }
  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', () => {
    baseDpr = Math.min(window.devicePixelRatio || 1, 2);
    setTimeout(resize, 220);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleResize);
  }
  // iPadOS 会忽略 user-scalable=no，双指仍然能缩放页面；缩放会改 devicePixelRatio 并触发重排，
  // 这里直接拦掉双指手势，避免误触缩放把画布尺寸算乱。
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('gesturechange', (e) => e.preventDefault());
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    },
    { passive: false }
  );

  /* ================= 地图 ================= */
  // 仅描述左半边 / 上半边，右侧与下方由中心对称自动生成（中心块单独去重）
  const LAYOUT = [
    { type: 'brick', x: 56, y: 56, w: 104, h: 24 },
    { type: 'brick', x: 56, y: 520, w: 104, h: 24 },
    { type: 'steel', x: 116, y: 150, w: 20, h: 96 },
    { type: 'steel', x: 116, y: 354, w: 20, h: 96 },
    { type: 'brick', x: 196, y: 196, w: 24, h: 64 },
    { type: 'brick', x: 196, y: 340, w: 24, h: 64 },
    { type: 'brick', x: 196, y: 196, w: 64, h: 24 },
    { type: 'brick', x: 196, y: 380, w: 64, h: 24 },
    { type: 'steel', x: 300, y: 96, w: 24, h: 24 },
    { type: 'steel', x: 300, y: 480, w: 24, h: 24 },
    { type: 'brick', x: 300, y: 140, w: 20, h: 76 },
    { type: 'brick', x: 300, y: 384, w: 20, h: 76 },
    { type: 'brick', x: 312, y: 240, w: 76, h: 24 },
    { type: 'brick', x: 312, y: 336, w: 76, h: 24 },
    { type: 'steel', x: 392, y: 232, w: 18, h: 60 },
    { type: 'steel', x: 392, y: 308, w: 18, h: 60 },
    { type: 'steel', x: 456, y: 276, w: 48, h: 48 }
  ];

  function buildWalls() {
    const out = [];
    const add = (p) => {
      const w = {
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        type: p.type,
        hp: p.type === 'brick' ? 2 : Infinity,
        maxHp: 2,
        dead: false,
        grad: null
      };
      if (p.type === 'steel') {
        // 渐变对象缓存起来复用，避免每帧重建几十个 CanvasGradient 造成 GC 抖动
        const g = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
        g.addColorStop(0, '#a9bdd6');
        g.addColorStop(0.45, '#6b7e95');
        g.addColorStop(1, '#3a4658');
        w.grad = g;
      }
      out.push(w);
    };
    for (const p of LAYOUT) {
      add(p);
      const m = { x: W - p.x - p.w, y: H - p.y - p.h, w: p.w, h: p.h, type: p.type };
      if (m.x === p.x && m.y === p.y) continue;
      if (out.some((o) => o.x === m.x && o.y === m.y && o.w === m.w && o.h === m.h)) continue;
      add(m);
    }
    return out;
  }

  /* ================= 状态 ================= */
  const G = {
    state: 'menu', // menu | countdown | playing | paused | roundEnd | matchEnd
    prevState: 'playing',
    players: [],
    bullets: [],
    walls: [],
    particles: [],
    wins: { 1: 0, 2: 0 },
    round: 1,
    countdown: 0,
    roundEndT: 0,
    lastWinner: 0,
    shake: 0,
    flash: 0,
    time: 0
  };

  function makePlayer(id, sx, sy, angle, keymap) {
    return {
      id: id,
      spawnX: sx,
      spawnY: sy,
      spawnAngle: angle,
      x: sx,
      y: sy,
      angle: angle,
      hp: MAX_HP,
      alive: true,
      cool: 0,
      invuln: 0,
      tread: 0,
      touch: { x: 0, y: 0, fire: false },
      keymap: keymap
    };
  }

  const players = [
    makePlayer(1, 86, 300, 0, { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'Space' }),
    makePlayer(2, W - 86, 300, Math.PI, {
      up: 'ArrowUp',
      down: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
      fire: 'Enter'
    })
  ];
  G.players = players;
  G.walls = buildWalls();

  /* ================= 音效 ================= */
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

  // iOS 的 WebAudio 对同时存在的节点数很敏感，这里限制并发音色数量与触发频率
  const voices = { active: 0, last: 0 };

  function tone(freq, dur, type, vol, slide) {
    if (!actx || actx.state !== 'running') return;
    const t0 = actx.currentTime;
    if (voices.active >= 8) return;
    if (t0 - voices.last < 0.012) return;
    voices.last = t0;

    let osc;
    let gain;
    try {
      osc = actx.createOscillator();
      gain = actx.createGain();
    } catch (e) {
      return;
    }
    voices.active++;
    let released = false;
    const release = function () {
      if (released) return;
      released = true;
      voices.active = Math.max(0, voices.active - 1);
      try {
        osc.disconnect();
        gain.disconnect();
      } catch (e) {
        /* 忽略 */
      }
    };

    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.14, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(actx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
    // 及时断开节点，避免长时间连续射击后音频节点堆积
    osc.onended = release;
    setTimeout(release, Math.round((dur + 0.2) * 1000));
  }

  const sfx = {
    shoot: () => tone(520, 0.09, 'square', 0.07, 170),
    hit: () => tone(190, 0.08, 'sawtooth', 0.1, 90),
    wall: () => tone(300, 0.05, 'square', 0.04, 160),
    boom: () => tone(120, 0.45, 'triangle', 0.22, 38),
    ping: () => tone(700, 0.1, 'square', 0.1, 980)
  };

  /* ================= 输入：键盘 ================= */
  const keys = Object.create(null);

  function normCode(code) {
    return code === 'NumpadEnter' ? 'Enter' : code;
  }

  const BLOCK = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'];

  window.addEventListener('keydown', (e) => {
    const code = normCode(e.code);
    if (BLOCK.indexOf(code) >= 0) e.preventDefault();
    if (keys[code]) return;
    keys[code] = true;
    ensureAudio();
    if (code === 'Escape') togglePause();
    if (code === 'Enter' && G.state === 'menu') startMatch();
    if (code === 'Enter' && G.state === 'matchEnd') startMatch();
  });

  window.addEventListener('keyup', (e) => {
    keys[normCode(e.code)] = false;
  });

  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
  });

  /* ================= 输入：触屏 ================= */
  function bindStick(el, player) {
    const knob = el.querySelector('.knob');
    let activeId = null;
    let cx = 0;
    let cy = 0;
    let radius = 40;

    const reset = () => {
      knob.style.transform = 'translate(-50%, -50%)';
      player.touch.x = 0;
      player.touch.y = 0;
    };

    const move = (e) => {
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > radius) {
        dx = (dx / d) * radius;
        dy = (dy / d) * radius;
      }
      knob.style.transform =
        'translate(calc(-50% + ' + dx.toFixed(1) + 'px), calc(-50% + ' + dy.toFixed(1) + 'px))';
      player.touch.x = dx / radius;
      player.touch.y = dy / radius;
    };

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      ensureAudio();
      if (activeId !== null) return;
      activeId = e.pointerId;
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) {
        /* 忽略 */
      }
      const r = el.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      radius = r.width * 0.32;
      move(e);
    });

    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === activeId) move(e);
    });

    const end = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      reset();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  function bindFire(el, player) {
    const release = () => {
      el.classList.remove('active');
      player.touch.fire = false;
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      ensureAudio();
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) {
        /* 忽略 */
      }
      el.classList.add('active');
      player.touch.fire = true;
      el.__pid = e.pointerId;
    });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
  }

  bindStick(document.getElementById('stick1'), players[0]);
  bindFire(document.getElementById('fire1'), players[0]);
  bindStick(document.getElementById('stick2'), players[1]);
  bindFire(document.getElementById('fire2'), players[1]);

  const hasTouch =
    navigator.maxTouchPoints > 0 &&
    (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  if (hasTouch) document.body.classList.add('touch');

  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  /* ================= 界面 ================= */
  function showOverlay(html) {
    panel.innerHTML = html;
    overlay.classList.remove('hidden');
  }

  function hideOverlay() {
    overlay.classList.add('hidden');
    // 防止隐藏后的按钮仍持有焦点，导致空格/回车误触
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function showMenu() {
    G.state = 'menu';
    pauseBtn.classList.add('hidden');
    showOverlay(
      '<h1>坦克大战</h1>' +
        '<p class="sub">双人同屏对战 · 先赢 ' + WIN_ROUNDS + ' 局者获胜</p>' +
        '<div class="keys">' +
        '<div class="keycol p1"><b>P1 蓝色</b>W A S D 移动<br>空格 开火</div>' +
        '<div class="keycol p2"><b>P2 橙色</b>方向键 移动<br>回车 开火</div>' +
        '</div>' +
        '<p class="hint">手机 / 平板：左右各一套摇杆 + 开火键，支持双人同时触摸；竖屏自动旋转战场，横屏视野更宽</p>' +
        '<button class="btn" data-action="start" type="button">开始对战</button>'
    );
  }

  function showPause() {
    showOverlay(
      '<h1>暂停</h1><p class="sub">当前比分 ' + G.wins[1] + ' : ' + G.wins[2] + '</p>' +
        '<div class="btns"><button class="btn" data-action="resume" type="button">继续对战</button>' +
        '<button class="btn ghost" data-action="start" type="button">重新开始</button></div>'
    );
  }

  function showMatchEnd() {
    pauseBtn.classList.add('hidden');
    const w = G.wins[1] > G.wins[2] ? 1 : 2;
    showOverlay(
      '<h1 class="win' + w + '">P' + w + ' 获胜</h1>' +
        '<p class="sub">最终比分 ' + G.wins[1] + ' : ' + G.wins[2] + '</p>' +
        '<div class="btns"><button class="btn" data-action="start" type="button">再来一局</button>' +
        '<button class="btn ghost" data-action="menu" type="button">返回首页</button></div>'
    );
  }

  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    ensureAudio();
    const action = btn.getAttribute('data-action');
    if (action === 'start') startMatch();
    else if (action === 'resume') togglePause();
    else if (action === 'menu') showMenu();
  });

  pauseBtn.addEventListener('click', () => {
    ensureAudio();
    togglePause();
    pauseBtn.blur();
  });

  /* ================= 流程控制 ================= */
  function beginRound() {
    G.walls = buildWalls();
    G.bullets.length = 0;
    for (const p of players) {
      p.x = p.spawnX;
      p.y = p.spawnY;
      p.angle = p.spawnAngle;
      p.hp = MAX_HP;
      p.alive = true;
      p.cool = 0.5;
      p.invuln = 0.5;
      p.touch.x = 0;
      p.touch.y = 0;
      p.touch.fire = false;
    }
    G.countdown = 2.4;
    G.state = 'countdown';
    G.shake = 0;
    pauseBtn.classList.remove('hidden');
  }

  function startMatch() {
    ensureAudio();
    G.wins = { 1: 0, 2: 0 };
    G.round = 1;
    G.particles.length = 0;
    hideOverlay();
    beginRound();
  }

  function togglePause() {
    if (G.state === 'playing' || G.state === 'countdown' || G.state === 'roundEnd') {
      G.prevState = G.state;
      G.state = 'paused';
      showPause();
    } else if (G.state === 'paused') {
      G.state = G.prevState;
      hideOverlay();
    }
  }

  function endRound(winner) {
    G.wins[winner]++;
    G.lastWinner = winner;
    G.state = 'roundEnd';
    G.roundEndT = 1.9;
    // 注意：这里不能清空 G.bullets，本函数可能在遍历子弹的循环内部被调用，
    // 清空数组会让外层循环继续访问越界下标而抛异常，导致整个渲染循环停摆。
    // 余下的子弹会在 beginRound() 里统一清理。
    sfx.ping();
  }

  /* ================= 碰撞工具 ================= */
  function circleRect(cx, cy, r, w) {
    const nx = clamp(cx, w.x, w.x + w.w);
    const ny = clamp(cy, w.y, w.y + w.h);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function hitsWall(x, y) {
    if (x - TANK_R < 0 || x + TANK_R > W || y - TANK_R < 0 || y + TANK_R > H) return true;
    for (let i = 0; i < G.walls.length; i++) {
      if (circleRect(x, y, TANK_R, G.walls[i])) return true;
    }
    return false;
  }

  function pointInWalls(x, y) {
    for (let i = 0; i < G.walls.length; i++) {
      const w = G.walls[i];
      if (x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h) return true;
    }
    return false;
  }

  function moveTank(p, dx, dy) {
    if (dx && !hitsWall(p.x + dx, p.y)) p.x += dx;
    if (dy && !hitsWall(p.x, p.y + dy)) p.y += dy;

    for (let i = 0; i < players.length; i++) {
      const q = players[i];
      if (q === p || !q.alive) continue;
      const ddx = p.x - q.x;
      const ddy = p.y - q.y;
      const d = Math.hypot(ddx, ddy);
      const min = TANK_R * 2;
      if (d < min) {
        let nx;
        let ny;
        if (d > 0.001) {
          nx = ddx / d;
          ny = ddy / d;
        } else {
          // 完全重叠时给一个固定分离方向，避免两车焊死在一起
          nx = 1;
          ny = 0;
        }
        const push = (min - d) / 2;
        pushOut(p, nx, ny, push);
        pushOut(q, -nx, -ny, push);
      }
    }
  }

  // 沿分离方向挤出；若被边界/家具挡住，则改用单一轴向滑动，避免在角落互相卡住
  function pushOut(t, nx, ny, push) {
    if (!hitsWall(t.x + nx * push, t.y + ny * push)) {
      t.x += nx * push;
      t.y += ny * push;
      return;
    }
    if (Math.abs(nx) > 0.01 && !hitsWall(t.x + nx * push, t.y)) {
      t.x += nx * push;
      return;
    }
    if (Math.abs(ny) > 0.01 && !hitsWall(t.x, t.y + ny * push)) {
      t.y += ny * push;
    }
  }

  /* ================= 特效 ================= */
  // 粒子总量硬上限：iOS 上粒子过多会直接拖垮主线程/内存，统一从这里收口
  const MAX_PARTICLES = 260;

  function addParticle(p) {
    if (fxLow) return; // 已进入降级模式，不再生成新粒子
    if (G.particles.length >= MAX_PARTICLES) G.particles.shift();
    G.particles.push(p);
  }

  function spawnParticles(x, y, color, count, speed, size) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const sp = rand(speed * 0.25, speed);
      addParticle({
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: rand(0.25, 0.6),
        max: 0.6,
        size: rand(size * 0.5, size),
        color: color,
        drag: 2.6
      });
    }
  }

  function explode(x, y, color) {
    spawnParticles(x, y, color, 26, 320, 5);
    spawnParticles(x, y, '#fff1c9', 12, 200, 3);
    addParticle({
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      life: 0.45,
      max: 0.45,
      size: 46,
      color: color,
      ring: true
    });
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
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  /* ================= 射击与伤害 ================= */
  function shoot(p) {
    if (p.cool > 0 || !p.alive) return;
    let n = 0;
    for (let i = 0; i < G.bullets.length; i++) if (G.bullets[i].owner === p.id) n++;
    if (n >= MAX_BULLETS) {
      p.cool = 0.1;
      return;
    }
    const ca = Math.cos(p.angle);
    const sa = Math.sin(p.angle);
    let bx = p.x + ca * 26;
    let by = p.y + sa * 26;
    // 贴墙/角落开火时，不要把子弹生成到场地之外，否则每一发都会立即“撞边”
    if (bx < 4 || bx > W - 4 || by < 4 || by > H - 4 || pointInWalls(bx, by)) {
      bx = p.x + ca * 12;
      by = p.y + sa * 12;
    }
    bx = clamp(bx, 3, W - 3);
    by = clamp(by, 3, H - 3);
    G.bullets.push({
      x: bx,
      y: by,
      vx: ca * BULLET_SPEED,
      vy: sa * BULLET_SPEED,
      owner: p.id,
      life: 2.4
    });
    p.cool = FIRE_CD;
    G.shake = Math.max(G.shake, 2.5);
    for (let i = 0; i < 5; i++) {
      const a = p.angle + rand(-0.45, 0.45);
      addParticle({
        x: bx,
        y: by,
        vx: Math.cos(a) * rand(50, 150),
        vy: Math.sin(a) * rand(50, 150),
        life: rand(0.08, 0.2),
        max: 0.2,
        size: rand(1.5, 3),
        color: C[p.id].light,
        drag: 6
      });
    }
    sfx.shoot();
  }

  function damage(p, b) {
    // 本局已经分出胜负（同帧内可能有多发子弹命中），不再结算，避免重复加分
    if (G.state !== 'playing' || !p.alive) return;
    if (p.invuln > 0) {
      spawnParticles(b.x, b.y, '#ffffff', 8, 150, 2.5);
      G.shake = Math.max(G.shake, 2);
      return;
    }
    p.hp--;
    p.invuln = 0.45;
    G.shake = Math.max(G.shake, 6);
    const m = Math.hypot(b.vx, b.vy) || 1;
    moveTank(p, (b.vx / m) * 7, (b.vy / m) * 7);
    spawnParticles(p.x, p.y, C[p.id].main, 12, 220, 3.4);
    sfx.hit();

    if (p.hp <= 0) {
      p.alive = false;
      explode(p.x, p.y, C[p.id].main);
      G.shake = 20;
      sfx.boom();
      endRound(3 - p.id);
    }
  }

  function updateBullets(dt) {
    const bullets = G.bullets;
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (!b || b.dead) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.dead = true;
        continue;
      }
      let dead = false;
      const steps = 4;

      for (let s = 0; s < steps && !dead; s++) {
        b.x += (b.vx * dt) / steps;
        b.y += (b.vy * dt) / steps;

        // 边界
        if (b.x < 2 || b.x > W - 2 || b.y < 2 || b.y > H - 2) {
          spawnParticles(clamp(b.x, 2, W - 2), clamp(b.y, 2, H - 2), '#9fc7ff', 6, 130, 2.2);
          sfx.wall();
          dead = true;
          break;
        }

        // 墙体
        for (let k = 0; k < G.walls.length; k++) {
          const w = G.walls[k];
          if (w.dead) continue;
          if (b.x > w.x && b.x < w.x + w.w && b.y > w.y && b.y < w.y + w.h) {
            if (w.type === 'brick') {
              w.hp--;
              spawnParticles(b.x, b.y, '#d98a63', 9, 160, 2.6);
              if (w.hp <= 0) {
                w.dead = true;
                spawnParticles(w.x + w.w / 2, w.y + w.h / 2, '#c9714c', 14, 200, 3);
              }
            } else {
              spawnParticles(b.x, b.y, '#cfe4ff', 8, 170, 2.2);
            }
            sfx.wall();
            dead = true;
            break;
          }
        }
        if (dead) break;

        // 坦克
        for (let k = 0; k < players.length; k++) {
          const p = players[k];
          if (p.id === b.owner || !p.alive) continue;
          const dx = p.x - b.x;
          const dy = p.y - b.y;
          if (dx * dx + dy * dy < (TANK_R + 3) * (TANK_R + 3)) {
            damage(p, b);
            dead = true;
            break;
          }
        }
      }

      if (dead) b.dead = true;
    }

    let hasDead = false;
    for (let i = 0; i < G.bullets.length; i++) {
      if (G.bullets[i].dead) {
        hasDead = true;
        break;
      }
    }
    if (hasDead) G.bullets = G.bullets.filter((b) => !b.dead);

    let wallDead = false;
    for (let i = 0; i < G.walls.length; i++) {
      if (G.walls[i].dead) {
        wallDead = true;
        break;
      }
    }
    if (wallDead) G.walls = G.walls.filter((w) => !w.dead);
  }

  /* ================= 更新 ================= */
  function updatePlayer(p, dt) {
    if (!p.alive) return;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    p.cool = Math.max(0, p.cool - dt);

    const k = p.keymap;
    let vx = (keys[k.right] ? 1 : 0) - (keys[k.left] ? 1 : 0);
    let vy = (keys[k.down] ? 1 : 0) - (keys[k.up] ? 1 : 0);
    vx += p.touch.x;
    vy += p.touch.y;

    // 竖屏旋转时，屏幕方向换算出世界方向
    if (view.rot) {
      const t = vx;
      vx = vy;
      vy = -t;
    }

    const m = Math.hypot(vx, vy);
    if (m > 0.22) {
      const nx = vx / m;
      const ny = vy / m;
      p.angle = Math.atan2(ny, nx);
      const spd = TANK_SPEED * Math.min(1, m);
      moveTank(p, nx * spd * dt, ny * spd * dt);
      if (Math.random() < 0.35) {
        addParticle({
          x: p.x - nx * 18 + rand(-4, 4),
          y: p.y - ny * 18 + rand(-4, 4),
          vx: -nx * rand(10, 40),
          vy: -ny * rand(10, 40),
          life: rand(0.15, 0.32),
          max: 0.32,
          size: rand(2, 4),
          color: 'rgba(140,170,210,0.5)',
          drag: 2
        });
      }
    }

    if (keys[k.fire] || p.touch.fire) shoot(p);
  }

  function update(dt) {
    G.time += dt;
    G.shake = Math.max(0, G.shake - 55 * dt);
    if (G.flash > 0) G.flash -= dt;
    updateParticles(dt);

    if (G.state === 'countdown') {
      G.countdown -= dt;
      if (G.countdown <= 0) {
        G.countdown = 0;
        G.state = 'playing';
        G.flash = 0.7;
        sfx.ping();
      }
      return;
    }

    if (G.state === 'playing') {
      for (let i = 0; i < players.length; i++) updatePlayer(players[i], dt);
      updateBullets(dt);
      return;
    }

    if (G.state === 'roundEnd') {
      G.roundEndT -= dt;
      if (G.roundEndT <= 0) {
        if (G.wins[1] >= WIN_ROUNDS || G.wins[2] >= WIN_ROUNDS) {
          G.state = 'matchEnd';
          showMatchEnd();
        } else {
          G.round++;
          beginRound();
        }
      }
    }
  }

  /* ================= 绘制 ================= */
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

  function drawArena() {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0a1224');
    g.addColorStop(0.5, '#060c18');
    g.addColorStop(1, '#0a1224');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(80, 140, 220, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 40) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
    }
    for (let y = 0; y <= H; y += 40) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(90, 160, 255, 0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();

    // 出生点标记
    const pulse = 0.16 + 0.08 * Math.sin(G.time * 2.4);
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      ctx.strokeStyle = 'rgba(' + (i === 0 ? '63,224,255' : '255,148,64') + ',' + pulse + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.spawnX, p.spawnY, 30, 0, TAU);
      ctx.stroke();
    }

    // 用两层描边模拟外发光：iPad Safari 上 canvas 的 shadowBlur 是软件路径，每帧开阴影非常危险
    ctx.strokeStyle = 'rgba(64, 180, 255, 0.16)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
    ctx.strokeStyle = 'rgba(120, 205, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  }

  function drawWalls() {
    for (let i = 0; i < G.walls.length; i++) {
      const w = G.walls[i];
      if (w.type === 'steel') {
        ctx.fillStyle = w.grad || '#6b7e95';
        roundRect(w.x, w.y, w.w, w.h, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(215, 235, 255, 0.35)';
        ctx.lineWidth = 1;
        roundRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1, 4);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
        const pts = [
          [5, 5],
          [w.w - 5, 5],
          [5, w.h - 5],
          [w.w - 5, w.h - 5]
        ];
        for (let k = 0; k < pts.length; k++) {
          ctx.beginPath();
          ctx.arc(w.x + pts[k][0], w.y + pts[k][1], 1.5, 0, TAU);
          ctx.fill();
        }
      } else {
        const damaged = w.hp < w.maxHp;
        ctx.fillStyle = damaged ? '#7d4433' : '#b3553a';
        roundRect(w.x, w.y, w.w, w.h, 3);
        ctx.fill();
        // 砖缝
        ctx.strokeStyle = 'rgba(30, 12, 8, 0.45)';
        ctx.lineWidth = 1;
        const cell = 12;
        for (let x = w.x + cell; x < w.x + w.w; x += cell) {
          ctx.beginPath();
          ctx.moveTo(x, w.y + 1);
          ctx.lineTo(x, w.y + w.h - 1);
          ctx.stroke();
        }
        for (let y = w.y + cell; y < w.y + w.h; y += cell) {
          ctx.beginPath();
          ctx.moveTo(w.x + 1, y);
          ctx.lineTo(w.x + w.w - 1, y);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255, 190, 150, 0.18)';
        roundRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1, 3);
        ctx.stroke();
      }
    }
  }

  function drawTank(p) {
    const c = C[p.id];

    // 地面阴影
    ctx.save();
    ctx.translate(p.x + 3, p.y + 5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 17, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    // 履带
    ctx.fillStyle = '#131a26';
    roundRect(-17, -17, 34, 8, 3);
    ctx.fill();
    roundRect(-17, 9, 34, 8, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(150, 180, 220, 0.18)';
    for (let i = -14; i < 16; i += 6) {
      ctx.fillRect(i, -17, 2, 8);
      ctx.fillRect(i, 9, 2, 8);
    }

    // 车身（渐变缓存在配色表里复用，避免每帧新建）
    if (!c.grad) {
      const g = ctx.createLinearGradient(0, -13, 0, 13);
      g.addColorStop(0, c.light);
      g.addColorStop(0.45, c.main);
      g.addColorStop(1, c.dim);
      c.grad = g;
    }
    ctx.fillStyle = c.grad;
    roundRect(-15, -12, 30, 24, 6);
    ctx.fill();

    // 炮管
    ctx.fillStyle = c.light;
    roundRect(6, -3.5, 20, 7, 3);
    ctx.fill();

    // 炮塔
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, TAU);
    ctx.fillStyle = '#0b111c';
    ctx.fill();
    ctx.strokeStyle = c.main;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, TAU);
    ctx.fillStyle = c.main;
    ctx.fill();

    ctx.restore();

    // 护盾
    if (p.invuln > 0.06) {
      const a = 0.35 + 0.3 * Math.sin(G.time * 16);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + a.toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, TANK_R + 9, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // 头顶血条
    const bw = 30;
    const bh = 4;
    const by = p.y - TANK_R - 14;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    roundRect(p.x - bw / 2, by, bw, bh, 2);
    ctx.fill();
    if (p.hp > 0) {
      ctx.fillStyle = c.main;
      roundRect(p.x - bw / 2, by, (bw * p.hp) / MAX_HP, bh, 2);
      ctx.fill();
    }
  }

  function drawBullets() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < G.bullets.length; i++) {
      const b = G.bullets[i];
      const col = C[b.owner].main;
      ctx.lineCap = 'round';
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < G.particles.length; i++) {
      const p = G.particles[i];
      const t = p.life / p.max;
      ctx.globalAlpha = Math.max(0, Math.min(1, t));
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * t;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t) + 8, 0, TAU);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.4, p.size * t), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 居中提示文字绘制在屏幕坐标系，避免竖屏旋转后文字倒置
  function drawCenterText() {
    const cx = view.cw / 2;
    const cy = view.ch / 2;
    const base = Math.min(view.cw, view.ch);
    const big = Math.round(base * 0.19);
    const mid = Math.round(base * 0.11);
    const small = Math.max(12, Math.round(base * 0.033));

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (G.state === 'countdown') {
      const n = Math.ceil(G.countdown);
      const frac = G.countdown - Math.floor(G.countdown);
      const scale = 1 + (1 - frac) * 0.15;
      const txt = n > 0 ? String(Math.min(3, n)) : '开战';
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.font = '800 ' + big + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.35 + 0.6 * frac).toFixed(2) + ')';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(63, 224, 255, 0.4)';
      ctx.lineWidth = 10;
      ctx.strokeText(txt, 0, 0);
      ctx.fillText(txt, 0, 0);
      ctx.font = '600 ' + small + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(180, 210, 240, 0.75)';
      ctx.fillText('第 ' + G.round + ' 局', 0, big * 0.72);
    } else if (G.state === 'playing' && G.flash > 0) {
      ctx.globalAlpha = Math.min(1, G.flash * 1.6);
      ctx.font = '800 ' + mid + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(63, 224, 255, 0.45)';
      ctx.lineWidth = 8;
      ctx.strokeText('开战！', cx, cy);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('开战！', cx, cy);
    } else if (G.state === 'roundEnd') {
      const col = C[G.lastWinner] ? C[G.lastWinner].main : '#ffffff';
      ctx.font = '800 ' + Math.round(mid * 0.82) + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 7;
      ctx.strokeText('P' + G.lastWinner + ' 得分', cx, cy - mid * 0.3);
      ctx.fillStyle = col;
      ctx.fillText('P' + G.lastWinner + ' 得分', cx, cy - mid * 0.3);
      ctx.font = '600 ' + small + 'px -apple-system, "PingFang SC", sans-serif';
      ctx.fillStyle = 'rgba(190, 215, 245, 0.8)';
      ctx.fillText(
        G.wins[1] + ' : ' + G.wins[2] + '　·　' +
          (G.wins[1] >= WIN_ROUNDS || G.wins[2] >= WIN_ROUNDS ? '比赛结束' : '准备下一局'),
        cx,
        cy + mid * 0.72
      );
    }
    ctx.restore();
  }

  function drawHUD() {
    const s = Math.max(0.72, Math.min(1, view.cw / 820));
    ctx.save();
    ctx.scale(s, s);
    const cw = view.cw / s;
    drawPlayerHUD(1, 16, 14, false, cw);
    drawPlayerHUD(2, cw - 16, 14, true, cw);
    ctx.restore();
  }

  function drawPlayerHUD(id, x, y, right, cw) {
    const col = C[id];
    const p = players[id - 1];
    ctx.save();
    ctx.textAlign = right ? 'right' : 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
    ctx.fillStyle = col.main;
    ctx.fillText('P' + id, x, y);

    const bw = 28;
    const bh = 7;
    const gap = 4;
    const totalW = MAX_HP * bw + (MAX_HP - 1) * gap;
    const bx = right ? x - totalW : x;
    for (let i = 0; i < MAX_HP; i++) {
      ctx.fillStyle = i < p.hp ? col.main : 'rgba(255, 255, 255, 0.13)';
      roundRect(bx + i * (bw + gap), y + 21, bw, bh, 3);
      ctx.fill();
    }

    for (let i = 0; i < WIN_ROUNDS; i++) {
      const cx = right ? x - 4 - i * 14 : x + 4 + i * 14;
      ctx.beginPath();
      ctx.arc(cx, y + 38, 4, 0, TAU);
      ctx.fillStyle = i < G.wins[id] ? col.main : 'rgba(255, 255, 255, 0.16)';
      ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    const dpr = view.dpr;
    const s = view.s;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const sh = G.shake;
    const shx = sh > 0.2 ? rand(-sh, sh) : 0;
    const shy = sh > 0.2 ? rand(-sh, sh) : 0;

    if (view.rot) {
      // 竖屏：世界坐标旋转 90°，屏幕 X = ox + s*(H - y)，屏幕 Y = oy + s*x
      ctx.setTransform(
        0,
        s * dpr,
        -s * dpr,
        0,
        (view.ox + shx + H * view.s) * dpr,
        (view.oy + shy) * dpr
      );
    } else {
      ctx.setTransform(s * dpr, 0, 0, s * dpr, (view.ox + shx) * dpr, (view.oy + shy) * dpr);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    drawArena();
    drawWalls();
    drawParticles();
    for (let i = 0; i < players.length; i++) {
      if (players[i].alive) drawTank(players[i]);
    }
    drawBullets();

    ctx.restore();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHUD();
    drawCenterText();
  }

  /* ================= 主循环 ================= */
  let lastT = 0;
  let slowStreak = 0;
  let fxLow = false;

  function frame(t) {
    if (!lastT) lastT = t;
    let delta = (t - lastT) / 1000;
    lastT = t;
    if (delta > 0.05) delta = 0.05;

    const t0 = performance.now();
    const interval = frame.lastStart ? t0 - frame.lastStart : 0;
    frame.lastStart = t0;

    try {
      update(delta);
      draw();
    } catch (err) {
      // 单帧异常不能让 requestAnimationFrame 链条中断，否则画面会永久卡死
      if (!frame.__warned) {
        frame.__warned = true;
        recordError('frame', err);
        if (window.console && console.error) console.error('frame error', err);
      }
    }

    dbg.cost = performance.now() - t0;
    if (interval > dbg.peak) dbg.peak = interval;

    // 卡顿看门狗：连续多帧间隔异常时自动降级特效，先把主线程救回来
    if (interval > 90) {
      slowStreak++;
      if (slowStreak > 20 && !fxLow) {
        fxLow = true;
        G.particles.length = 0;
        dbg.note = '已降级特效';
      }
    } else if (slowStreak > 0) {
      slowStreak--;
    }

    dbg.frames++;
    paintDebug(false);
    requestAnimationFrame(frame);
  }
  frame.lastStart = 0;

  document.addEventListener('visibilitychange', () => {
    // 切到后台时 rAF 会被暂停，回来后 dt 很大 + 音频节点容易被系统回收，直接自动暂停
    if (document.hidden && (G.state === 'playing' || G.state === 'countdown')) {
      togglePause();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F2') setDebug(!dbg.on);
  });

  resize();
  showMenu();
  requestAnimationFrame(frame);
})();
