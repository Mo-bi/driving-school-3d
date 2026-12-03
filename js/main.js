/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D;
  const cfg = DS3D.config;
  const canvas = document.getElementById('scene');
  const core = DS3D.createCore(canvas);
  const scene = core.scene;
  const camera = core.camera;
  const ui = DS3D.createUI();

  const url = new URLSearchParams(location.search);
  const showHud = url.get('hud') === '1';
  const forceMobile = url.get('mobile') === '1';
  const autoStudy = url.get('study') === '1';
  const isTouch = forceMobile ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    (navigator.maxTouchPoints > 0 && Math.min(window.innerWidth, window.innerHeight) < 820);
  if (isTouch) {
    const tip = document.querySelector('.title-tip');
    if (tip) tip.textContent = '左下摇杆移动 · 右侧拖动转视角 · 靠近按 E';
    const helpTip = document.querySelector('.help-tip');
    if (helpTip) helpTip.textContent = '触屏：左下摇杆移动，右侧拖动转视角；靠近门口或教练车时按 E。';
  }
  const debugEl = document.getElementById('debug');
  let debugVisible = showHud;

  const ctx = {
    scene: scene,
    colliders: [],
    staticMeshes: [],
    door: null
  };

  let player = null;
  let vehicle = null;
  let tour = null;
  let hotspots = null;
  let car = null;
  let carCollider = null;
  let track = null;
  let coins = null;
  let cat = null;
  let birds = null;
  let sky = null;

  let state = 'loading';
  let prevState = 'walk';
  let studyReturn = 'walk';
  let ready = false;
  let currentAction = null;
  let lastPrompt = '';
  let lookId = null;
  let lastPX = 0, lastPY = 0;
  const keys = Object.create(null);
  const errors = [];

  // Portrait phones: ask for landscape before entering, since the 3D scene and
  // touch controls are designed for a wide view. Skippable for one session.
  const rotateGate = document.getElementById('rotate-gate');
  const rotateForce = document.getElementById('rotate-force');
  const rotateSkip = document.getElementById('rotate-skip');
  let rotateDismissed = false;
  let gateArmed = false;

  function portraitViewport() {
    return window.innerHeight > window.innerWidth;
  }
  function inPortrait() {
    return isTouch && portraitViewport();
  }
  function forcedLandscape() {
    return document.documentElement.classList.contains('force-landscape');
  }
  function syncSize() {
    window.dispatchEvent(new Event('resize'));
  }
  function setForcedLandscape(on) {
    const root = document.documentElement;
    if (root.classList.contains('force-landscape') === on) return;
    root.classList.toggle('force-landscape', on);
    setTimeout(syncSize, 30);
    setTimeout(syncSize, 260);
  }
  function orientDelta(dx, dy) {
    // The forced view rotates #app 90deg clockwise, so element-local axes are
    // the viewport axes swapped. Input handlers use this to stay intuitive.
    return forcedLandscape() ? { x: dy, y: -dx } : { x: dx, y: dy };
  }
  DS3D.orientDelta = orientDelta;

  function forceLandscapeMode() {
    rotateDismissed = true;
    hideRotateGate();
    setForcedLandscape(true);
    updateRotateGate();
  }

  function updateRotateGate() {
    if (!rotateGate) return;
    const show = gateArmed && !rotateDismissed && !forcedLandscape() &&
      state === 'title' && inPortrait();
    rotateGate.hidden = !show;
  }
  function hideRotateGate() {
    if (rotateGate) rotateGate.hidden = true;
  }
  let orientTimer = null;
  function handleOrientation() {
    // Keep the forced-rotation class until the user explicitly leaves it; a
    // resize can fire with transient zero/landscape dimensions right after
    // the CSS rotation is applied.
    clearTimeout(orientTimer);
    orientTimer = setTimeout(updateRotateGate, 120);
  }
  if (rotateForce) rotateForce.addEventListener('click', forceLandscapeMode);
  const btnPortrait = document.getElementById('btn-portrait');
  if (btnPortrait) {
    btnPortrait.addEventListener('click', function () {
      rotateDismissed = true;
      setForcedLandscape(false);
      updateRotateGate();
      toast('已切回竖屏');
    });
  }
  if (rotateSkip) {
    rotateSkip.addEventListener('click', function () {
      rotateDismissed = true;
      hideRotateGate();
    });
  }
  const rotateQuiz = document.getElementById('rotate-quiz');
  if (rotateQuiz) {
    rotateQuiz.addEventListener('click', function () {
      rotateDismissed = true;
      hideRotateGate();
      openStudyDirect();
    });
  }

  // Mouse-only controls: on desktop, a clickable D-pad drives the same key
  // state as WASD so the game is playable without a keyboard.
  const mousePad = document.getElementById('mouse-pad');
  const mouseAction = document.getElementById('mouse-action');
  const padHeld = Object.create(null);
  const padDownAt = Object.create(null);
  const padTimers = Object.create(null);
  function padRelease(code) {
    if (!padHeld[code]) return;
    const elapsed = performance.now() - (padDownAt[code] || 0);
    padHeld[code] = false;
    clearTimeout(padTimers[code]);
    const remain = 180 - elapsed;
    if (remain > 0) {
      // A quick click still gives a small step / a short throttle burst.
      padTimers[code] = setTimeout(function () {
        if (!padHeld[code]) keys[code] = false;
      }, remain);
    } else {
      keys[code] = false;
    }
  }
  function clearPad() {
    for (const code in padHeld) {
      if (padHeld[code]) keys[code] = false;
      padHeld[code] = false;
      clearTimeout(padTimers[code]);
    }
  }
  function syncMousePad() {
    if (!mousePad) return;
    const show = !isTouch && ready && (state === 'walk' || state === 'drive');
    if (show === !mousePad.hidden) return;
    mousePad.hidden = !show;
    if (!show) clearPad();
  }
  if (mousePad) {
    const padButtons = mousePad.querySelectorAll('[data-code]');
    for (let i = 0; i < padButtons.length; i++) {
      (function (btn) {
        const code = btn.getAttribute('data-code');
        const release = function () { padRelease(code); };
        btn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          e.stopPropagation();
          try { btn.setPointerCapture(e.pointerId); } catch (err) {}
          clearTimeout(padTimers[code]);
          padDownAt[code] = performance.now();
          keys[code] = true;
          padHeld[code] = true;
          DS3D.audio.ensure();
        });
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('pointerleave', release);
        btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      })(padButtons[i]);
    }
    if (mouseAction) {
      mouseAction.addEventListener('click', function (e) {
        e.preventDefault();
        interact();
      });
    }
    window.addEventListener('pointerup', function () {
      for (const code in padHeld) {
        if (padHeld[code]) padRelease(code);
      }
    });
    const promptEl = document.getElementById('prompt');
    if (promptEl) {
      promptEl.addEventListener('click', function (e) {
        e.preventDefault();
        interact();
      });
    }
  }
  window.addEventListener('resize', handleOrientation);
  window.addEventListener('orientationchange', handleOrientation);
  const rawShowTitle = ui.showTitle;
  ui.showTitle = function () {
    rawShowTitle();
    gateArmed = true;
    updateRotateGate();
  };

  // High aerial overview camera (V key / 俯瞰 button).
  const aerial = {
    on: false,
    prev: 'walk',
    yaw: 0.85,
    dist: 50,
    height: 40,
    lastDrag: 0,
    fogNear: 45,
    fogFar: 150
  };
  let aerialId = null;
  let aerialPX = 0, aerialPY = 0;

  const order = ['low', 'balanced', 'high'];

  function toast(t, ms) { ui.toast(t, ms); }

  function showQualityLabel(name) {
    const tier = name || core.quality.tier;
    ui.setQualityLabel(cfg.quality[tier] ? cfg.quality[tier].label : tier);
  }
  showQualityLabel();

  // ---------------- build ----------------
  function waitForModels() {
    return new Promise(function (resolve) {
      const start = performance.now();
      (function poll() {
        if (DS3D.modelsReady) {
          DS3D.modelsReady.then(function (models) {
            DS3D.models = models;
            resolve();
          }, function (err) {
            errors.push('models: ' + (err && err.message ? err.message : err));
            console.error('model load failed', err);
            resolve();
          });
          return;
        }
        if (performance.now() - start > 20000) {
          errors.push('models: timeout');
          resolve();
          return;
        }
        setTimeout(poll, 40);
      })();
    });
  }

  const steps = [
    { p: 0.06, text: '准备渲染器…', fn: function () {} },
    { p: 0.24, text: '搭建门店主体…', fn: function () { DS3D.buildWorld(scene, ctx); } },
    { p: 0.44, text: '摆放模拟器与前台…', fn: function () { DS3D.buildProps(scene, ctx); } },
    { p: 0.58, text: '载入人物、教练车与营地…', fn: waitForModels },
    {
      p: 0.74, text: '铺开练车场…', fn: function () {
        const ex = DS3D.buildExterior(scene, ctx);
        car = ex.car;
        carCollider = ex.carCollider;
        sky = ex.sky || null;
      }
    },
    {
      p: 0.78, text: '铺设知识跑道…', fn: function () {
        track = DS3D.buildTrack(scene, ctx);
        coins = DS3D.createCoins(scene, camera);
      }
    },
    {
      p: 0.82, text: '搭建学习小屋…', fn: function () {
        if (DS3D.buildStudyHut) DS3D.buildStudyHut(scene, ctx);
      }
    },
    {
      p: 0.87, text: '生成角色、教练车与鸽子…', fn: function () {
        player = DS3D.createPlayer(scene, ctx, camera);
        vehicle = DS3D.createVehicle(scene, ctx, camera, car, carCollider, player);
        // 猫咪已停用：老电脑（Intel HD）上掉帧明显，需要时取消下一行注释即可恢复。
        // cat = DS3D.createCat(scene);
        if (DS3D.createBirds) birds = DS3D.createBirds(scene);
      }
    },
    {
      p: 0.94, text: '设置导览与讲解点…', fn: function () {
        tour = DS3D.createTour(camera);
        hotspots = DS3D.createHotspots(camera);
        hotspots.onOpen = function (h) { ui.openCard(h); };
      }
    },
    {
      p: 1, text: '准备就绪', fn: function () {
        ready = true;
        state = 'title';
        hotspots.setEnabled(false);
        player.group.visible = false;
        if (ctx.door) ctx.door.open = true;
        tour.start(0);
        ui.setMobile(false);
        ui.setTourLabel('自动导览');
        DS3D.app = {
          scene: scene, camera: camera, core: core, ctx: ctx,
          get player() { return player; },
          get vehicle() { return vehicle; },
          get state() { return state; },
          get coins() { return coins; },
          get cat() { return cat; },
          get birds() { return birds; }
        };
        ui.finishLoading();
        if (showHud && debugEl) debugEl.hidden = false;
        if (autoStudy) setTimeout(openStudyDirect, 650);
      }
    }
  ];

  let stepIndex = 0;
  function buildNext() {
    if (stepIndex >= steps.length) return;
    const step = steps[stepIndex++];
    ui.setLoading(step.p, step.text);
    let result;
    try {
      result = step.fn();
    } catch (err) {
      errors.push(String(err && err.stack || err));
      console.error(err);
      const lt = document.getElementById('loading-text');
      if (lt) lt.textContent = '加载出错：' + (err && err.message ? err.message : err);
      return;
    }
    function advance() {
      if (stepIndex < steps.length) setTimeout(buildNext, 26);
    }
    if (result && typeof result.then === 'function') {
      result.then(advance, function (err) {
        errors.push(String(err && err.stack || err));
        console.error(err);
        advance();
      });
    } else {
      advance();
    }
  }

  // ---------------- transitions ----------------
  function enterWalk(x, z, yaw) {
    if (!ready || !player) return;
    hideRotateGate();
    cancelAerial();
    if (vehicle && vehicle.active) vehicle.exit();
    tour.stop();
    ui.hideTitle();
    ui.closeCard();
    ui.openPause(false);
    ui.setMobile(isTouch);
    state = 'walk';
    hotspots.setEnabled(true);
    if (DS3D.study) DS3D.study.ensureName();
    if (ctx.door) ctx.door.open = false;
    player.setFirstPerson(false);
    player.teleport(x === undefined ? cfg.spawn.x : x, z === undefined ? cfg.spawn.z : z, yaw === undefined ? cfg.spawn.yaw : yaw);
    player.group.visible = true;
    ui.setTourLabel('自动导览');
    ui.setPrompt(null);
    lastPrompt = '';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function enterDrive() {
    if (!ready || !vehicle) return;
    hideRotateGate();
    cancelAerial();
    tour.stop();
    ui.hideTitle();
    ui.closeCard();
    ui.openPause(false);
    ui.setMobile(isTouch);
    state = 'drive';
    hotspots.setEnabled(true);
    if (DS3D.study) DS3D.study.ensureName();
    if (!vehicle.active) vehicle.enter();
    ui.setTourLabel('自动导览');
    ui.setPrompt(null);
    lastPrompt = '';
    toast(isTouch
      ? '左下摇杆：上下油门/刹车，左右转向 · 「视角」换镜头 · E 下车'
      : 'W 油门 · S 刹车/倒车 · A/D 转向 · 空格手刹 · C 换视角 · H 鸣笛');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function startTour() {
    if (!ready) return;
    hideRotateGate();
    cancelAerial();
    if (vehicle && vehicle.active) vehicle.exit();
    ui.hideTitle();
    ui.closeCard();
    ui.openPause(false);
    ui.setMobile(false);
    state = 'tour';
    hotspots.setEnabled(true);
    if (ctx.door) ctx.door.open = true;
    tour.start(0);
    player.group.visible = false;
    ui.setTourLabel('结束导览');
    ui.setPrompt(null);
    lastPrompt = '';
    toast('自动导览中 · 拖动画面可随时自己走走');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function backToTitle() {
    if (!ready) return;
    cancelAerial();
    if (vehicle && vehicle.active) vehicle.exit();
    ui.closeCard();
    ui.openPause(false);
    ui.setMobile(false);
    ui.setPrompt(null);
    ui.setTourLabel('自动导览');
    state = 'title';
    hotspots.setEnabled(false);
    player.group.visible = false;
    tour.start(0);
    ui.showTitle();
  }

  function pauseGame() {
    if (state === 'paused' || state === 'title' || state === 'loading') return;
    prevState = state;
    state = 'paused';
    ui.openPause(true);
    ui.setPrompt(null);
    lastPrompt = '';
    ui.setDriveHud(null);
    if (prevState === 'drive') {
      DS3D.audio.setEngine(0, 0, false);
      DS3D.audio.setSkid(0);
    }
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = prevState;
    ui.openPause(false);
    if (state === 'drive' && vehicle) vehicle.snapCamera();
  }

  function toggleTour() {
    if (state === 'tour') enterWalk(cfg.spawn.x, cfg.spawn.z, cfg.spawn.yaw);
    else startTour();
  }

  // ---------------- aerial overview ----------------
  function updateAerial(dt) {
    const now = performance.now() / 1000;
    if (now - aerial.lastDrag > 1.6) aerial.yaw += dt * 0.045;
    camera.position.set(
      Math.sin(aerial.yaw) * aerial.dist,
      aerial.height,
      Math.cos(aerial.yaw) * aerial.dist + 3
    );
    if (Math.abs(camera.fov - 56) > 0.05) {
      camera.fov = 56;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(0, 1.2, 3.5);
    if (scene.fog) {
      scene.fog.near = 95;
      scene.fog.far = 285;
    }
  }

  function enterAerial() {
    if (!ready) return;
    if (state === 'title' || state === 'paused' || state === 'study' || state === 'loading') return;
    if (state === 'aerial') return;
    aerial.prev = state;
    aerial.on = true;
    state = 'aerial';
    aerial.yaw = 0.85;
    aerial.dist = 50;
    aerial.height = 40;
    aerial.lastDrag = 0;
    if (scene.fog) {
      aerial.fogNear = scene.fog.near;
      aerial.fogFar = scene.fog.far;
    }
    ui.setPrompt(null);
    lastPrompt = '';
    ui.setDriveHud(null);
    ui.openPause(false);
    hotspots.setEnabled(false);
    if (vehicle && vehicle.active) DS3D.audio.setEngine(0, 0, false);
    const ab = document.getElementById('btn-aerial');
    if (ab) ab.textContent = '返回视角';
    toast('高空俯瞰 · 拖动旋转 · 滚轮缩放 · 按 V 返回');
  }

  function exitAerial() {
    if (state !== 'aerial') return;
    aerial.on = false;
    state = aerial.prev || 'walk';
    if (scene.fog) {
      scene.fog.near = aerial.fogNear;
      scene.fog.far = aerial.fogFar;
    }
    hotspots.setEnabled(true);
    ui.setPrompt(null);
    lastPrompt = '';
    if (state === 'walk' && player) player.snapCamera();
    else if (state === 'drive' && vehicle) vehicle.snapCamera();
    camera.fov = 58;
    camera.updateProjectionMatrix();
    const ab = document.getElementById('btn-aerial');
    if (ab) ab.textContent = '俯瞰';
    toast(state === 'drive' ? '回到驾驶视角' : (state === 'tour' ? '继续自动导览' : '回到步行视角'));
  }

  function cancelAerial() {
    if (!aerial.on) return;
    aerial.on = false;
    const ab = document.getElementById('btn-aerial');
    if (ab) ab.textContent = '俯瞰';
    if (scene.fog) {
      scene.fog.near = aerial.fogNear;
      scene.fog.far = aerial.fogFar;
    }
    camera.fov = 58;
    camera.updateProjectionMatrix();
  }

  function toggleAerial() {
    if (state === 'aerial') exitAerial();
    else enterAerial();
  }

  function openStudy() {
    if (state !== 'walk' || !DS3D.study) return;
    studyReturn = 'walk';
    DS3D.audio.ensure();
    state = 'study';
    ui.setPrompt(null);
    lastPrompt = '';
    hotspots.setEnabled(false);
    if (vehicle && vehicle.active) vehicle.exit();
    DS3D.study.open(1);
  }

  // One-click quiz straight from the title screen, without walking to the hut.
  function openStudyDirect() {
    if (!ready || !DS3D.study) return;
    DS3D.audio.ensure();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    studyReturn = state === 'title' ? 'title' : 'walk';
    hideRotateGate();
    ui.hideTitle();
    ui.setPrompt(null);
    lastPrompt = '';
    hotspots.setEnabled(false);
    if (vehicle && vehicle.active) vehicle.exit();
    state = 'study';
    DS3D.study.open(1);
    DS3D.study.ensureName();
  }

  // ---------------- interactions ----------------
  function nearestAction() {
    if (state === 'drive') return { type: 'exit', label: '下车', d: 0 };
    if (state !== 'walk' || !player) return null;
    let best = null;
    if (ctx.door) {
      const dd = player.distanceTo(ctx.door.center.x, ctx.door.center.z);
      if (dd < 2.15) best = { type: 'door', label: ctx.door.open ? '关上玻璃门' : '推开玻璃门', d: dd };
    }
    if (vehicle) {
      const cd = player.distanceTo(vehicle.pos.x, vehicle.pos.z);
      if (cd < cfg.car.enterDistance && (!best || cd < best.d)) {
        best = { type: 'car', label: '上车 · 教练车', d: cd };
      }
    }
    if (DS3D.studyHut) {
      const sd = player.distanceTo(DS3D.studyHut.x, DS3D.studyHut.z);
      if (sd < DS3D.studyHut.radius && (!best || sd < best.d)) {
        best = { type: 'study', label: '学习小屋 · 开始刷题', d: sd };
      }
    }
    return best;
  }

  function interact() {
    if (!ready) return;
    DS3D.audio.ensure();
    if (state === 'drive') {
      vehicle.exit();
      state = 'walk';
      ui.setMobile(isTouch);
      ui.setPrompt(null);
      lastPrompt = '';
      toast('已下车，按 E 可以再上车');
      return;
    }
    if (state !== 'walk') return;
    const act = nearestAction();
    if (!act) return;
    if (act.type === 'door') {
      ctx.door.open = !ctx.door.open;
      DS3D.audio.chime(ctx.door.open);
    } else if (act.type === 'car') {
      enterDrive();
    } else if (act.type === 'study') {
      openStudy();
    }
  }

  function updatePrompt() {
    if (!ready) return;
    const act = nearestAction();
    currentAction = act ? act.type : null;
    const label = act ? act.label : '';
    if (label !== lastPrompt) {
      lastPrompt = label;
      ui.setPrompt(label || null, 'E');
    }
  }

  // ---------------- input ----------------
  function walkMove() {
    let f = 0, s = 0;
    if (keys.KeyW || keys.ArrowUp) f += 1;
    if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyD || keys.ArrowRight) s += 1;
    if (keys.KeyA || keys.ArrowLeft) s -= 1;
    if (isTouch && ui.mobileMove.active) {
      f = ui.mobileMove.f;
      s = ui.mobileMove.s;
    }
    const run = !!(keys.ShiftLeft || keys.ShiftRight);
    return { f: f, s: s, run: run };
  }

  function driveInput() {
    let throttle = 0;
    let steer = 0;
    if (keys.KeyW || keys.ArrowUp) throttle = 1;
    if (keys.KeyS || keys.ArrowDown) throttle = -1;
    if (keys.KeyA || keys.ArrowLeft) steer = 1;
    if (keys.KeyD || keys.ArrowRight) steer = -1;
    if (isTouch && ui.mobileMove.active) {
      throttle = Math.max(-1, Math.min(1, ui.mobileMove.f * 1.4));
      steer = -ui.mobileMove.s;
    }
    return { throttle: throttle, steer: steer, handbrake: !!keys.Space };
  }

  window.addEventListener('keydown', function (e) {
    if (DS3D.study && DS3D.study.isOpen()) return;
    if (DS3D.knowledge && DS3D.knowledge.isOpen()) return;
    if (e.code === 'Escape') {
      if (state === 'aerial') {
        exitAerial();
        return;
      }
      const card = document.getElementById('card');
      const help = document.getElementById('help');
      if (card && !card.hidden) return;
      if (help && !help.hidden) return;
      if (state === 'paused') resumeGame();
      else pauseGame();
      return;
    }
    keys[e.code] = true;
    DS3D.audio.ensure();

    if (!ready) return;

    if (e.code === 'Backquote' && !e.repeat) {
      debugVisible = !debugVisible;
      if (debugEl) debugEl.hidden = !debugVisible;
    }
    if (e.repeat) return;

    if (e.code === 'KeyV') {
      toggleAerial();
      e.preventDefault();
      return;
    }

    const moveKey = /^(KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/.test(e.code);
    if (state === 'aerial') {
      if (moveKey || e.code === 'KeyE') exitAerial();
      if (moveKey) e.preventDefault();
      return;
    }
    if (state === 'tour' && moveKey) {
      enterWalk(cfg.spawn.x, cfg.spawn.z, cfg.spawn.yaw);
    }

    if (e.code === 'KeyE') {
      interact();
    } else if (e.code === 'KeyC') {
      if (state === 'drive') {
        toast('视角：' + vehicle.cycleCamera());
      } else if (state === 'walk') {
        player.setFirstPerson(!player.firstPerson);
        toast(player.firstPerson ? '第一人称' : '第三人称');
      }
    } else if (e.code === 'KeyH') {
      if (state === 'drive') DS3D.audio.horn();
    } else if (e.code === 'KeyM') {
      const muted = !DS3D.audio.isMuted();
      DS3D.audio.setMuted(muted);
      toast(muted ? '已静音' : '声音已打开');
    }

    if (state === 'drive' && (e.code === 'Space' || moveKey)) e.preventDefault();
    if (state === 'walk' && moveKey) e.preventDefault();
  });

  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  window.addEventListener('blur', function () {
    for (const k in keys) keys[k] = false;
  });

  // pointer look on the canvas
  canvas.addEventListener('pointerdown', function (e) {
    DS3D.audio.ensure();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state === 'aerial') {
      aerialId = e.pointerId;
      aerialPX = e.clientX;
      aerialPY = e.clientY;
      aerial.lastDrag = performance.now() / 1000;
      try { canvas.setPointerCapture(aerialId); } catch (err) {}
      return;
    }
    if (state === 'tour') enterWalk(cfg.spawn.x, cfg.spawn.z, cfg.spawn.yaw);
    if (state !== 'walk') return;
    lookId = e.pointerId;
    lastPX = e.clientX;
    lastPY = e.clientY;
    try { canvas.setPointerCapture(lookId); } catch (err) {}
  });
  canvas.addEventListener('pointermove', function (e) {
    if (e.pointerId === aerialId) {
      const d = orientDelta(e.clientX - aerialPX, e.clientY - aerialPY);
      aerialPX = e.clientX;
      aerialPY = e.clientY;
      aerial.yaw -= d.x * 0.004;
      aerial.height = Math.max(22, Math.min(72, aerial.height + d.y * 0.09));
      aerial.lastDrag = performance.now() / 1000;
      return;
    }
    if (e.pointerId !== lookId || !player) return;
    const d = orientDelta(e.clientX - lastPX, e.clientY - lastPY);
    lastPX = e.clientX;
    lastPY = e.clientY;
    player.look(d.x, d.y);
  });
  function endLook(e) {
    if (e.pointerId === lookId) lookId = null;
    if (e.pointerId === aerialId) aerialId = null;
  }
  canvas.addEventListener('pointerup', endLook);
  canvas.addEventListener('pointercancel', endLook);
  canvas.addEventListener('wheel', function (e) {
    if (state !== 'aerial') return;
    e.preventDefault();
    aerial.dist = Math.max(24, Math.min(86, aerial.dist + e.deltaY * 0.035));
  }, { passive: false });

  ui.on.look = function (dx, dy) {
    if (state === 'aerial') {
      aerial.yaw -= dx * 0.004;
      aerial.height = Math.max(22, Math.min(72, aerial.height + dy * 0.09));
      aerial.lastDrag = performance.now() / 1000;
      return;
    }
    if (state === 'tour') return;
    if (player) player.look(dx * 1.35, dy * 1.35);
  };

  // ---------------- UI hooks ----------------
  ui.on.walk = function () {
    enterWalk(cfg.spawn.x, cfg.spawn.z, cfg.spawn.yaw);
    toast(isTouch
      ? '左下摇杆移动 · 右侧拖动转视角 · 靠近门口或教练车按 E'
      : 'WASD 走进门店 · E 推门 · 到练车场按 E 上车');
  };
  ui.on.driveNow = function () {
    enterDrive();
  };
  ui.on.attract = function () {
    startTour();
  };
  ui.on.tour = toggleTour;
  ui.on.action = interact;
  ui.on.view = function () {
    if (state === 'drive') {
      toast('视角：' + vehicle.cycleCamera());
    } else if (state === 'walk' && player) {
      player.setFirstPerson(!player.firstPerson);
      toast(player.firstPerson ? '第一人称' : '第三人称');
    }
  };
  ui.on.quality = function () {
    const i = order.indexOf(core.quality.tier);
    const next = order[(i + 1) % order.length];
    core.setTier(next, true);
    showQualityLabel(next);
    toast('画质：' + cfg.quality[next].label);
  };
  ui.on.help = function () {
    const help = document.getElementById('help');
    ui.openHelp(help ? help.hidden : true);
  };
  ui.on.resume = resumeGame;
  ui.on.backTitle = backToTitle;
  ui.on.aerial = toggleAerial;
  ui.on.studyNow = openStudyDirect;
  if (DS3D.study) {
    DS3D.study.onClose = function () {
      if (state !== 'study') return;
      ui.setPrompt(null);
      lastPrompt = '';
      if (studyReturn === 'title') {
        state = 'title';
        hotspots.setEnabled(false);
        player.group.visible = false;
        ui.setMobile(false);
        ui.showTitle();
      } else {
        state = 'walk';
        hotspots.setEnabled(true);
      }
    };
  }

  window.addEventListener('ds3d-quality', function (e) {
    showQualityLabel(e.detail);
  });
  window.addEventListener('ds3d-toast', function (e) {
    toast(e.detail);
  });
  window.addEventListener('ds3d-context-lost', function () {
    toast('显卡上下文丢失，正在恢复…', 4000);
  });
  window.addEventListener('ds3d-context-restored', function () {
    toast('画面已恢复');
  });
  window.addEventListener('error', function (e) {
    errors.push(String(e.message || e.error || e));
    if (errors.length > 40) errors.shift();
  });

  // ---------------- debug ----------------
  let debugTimer = 0;
  function updateDebug(dt) {
    if (!debugVisible || !debugEl) return;
    debugTimer -= dt;
    if (debugTimer > 0) return;
    debugTimer = 0.25;
    const q = core.quality;
    const info = core.renderer.info.render;
    const p = state === 'drive' && vehicle ? vehicle.pos : (player ? player.pos : camera.position);
    const lines = [
      state + '  ' + q.fps.toFixed(0) + 'fps  ' + q.ms.toFixed(0) + 'ms  ' + q.tier + ' x' + q.ratio.toFixed(2),
      'draw ' + info.calls + '  tri ' + (info.triangles / 1000).toFixed(1) + 'k  px ' + q.width + '×' + q.height,
      'WebGL' + (core.webgl2 ? 2 : 1) + '  ' + core.gpu,
      'pos ' + p.x.toFixed(1) + ', ' + p.z.toFixed(1)
    ];
    if (state === 'drive' && vehicle) lines[0] += '  ' + vehicle.speedKmh.toFixed(0) + 'km/h';
    if (errors.length) lines.push('errors: ' + errors[errors.length - 1].slice(0, 80));
    debugEl.textContent = lines.join('\n');
  }

  // ---------------- loop ----------------
  let last = performance.now();
  let elapsed = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.1) dt = 0.1;
    elapsed += dt;

    if (ready) {
      if (ctx.door) DS3D.updateDoor(ctx.door, dt);
      if (state === 'title' || state === 'tour') {
        tour.update(dt);
        hotspots.update('tour', null);
      } else if (state === 'aerial') {
        updateAerial(dt);
      } else if (state === 'walk') {
        player.update(dt, walkMove());
        hotspots.update('walk', player.pos);
        updatePrompt();
      } else if (state === 'drive') {
        vehicle.update(dt, driveInput());
        hotspots.update('drive', vehicle.pos);
        updatePrompt();
        ui.setDriveHud(vehicle.speedKmh.toFixed(0) + ' km/h  ·  ' + vehicle.modeLabel);
      } else if (state === 'study') {
        // quiz overlay is open; keep the scene frozen behind it
      }
      const kbOpen = DS3D.knowledge && DS3D.knowledge.isOpen();
      if (coins) {
        if (state === 'walk') coins.update(dt, player.pos, 2.0, !kbOpen);
        else if (state === 'drive') coins.update(dt, vehicle.pos, 2.9, !kbOpen);
        else coins.update(dt, null, 0, false);
      }
      // 猫咪已停用（性能原因），恢复时取消整段注释。
      // if (cat) {
      //   if (state === 'walk') cat.update(dt, player.pos, true);
      //   else if (state === 'drive') cat.update(dt, vehicle.pos, false);
      //   else cat.update(dt, null, false);
      // }
      if (birds) birds.update(dt);
      if (sky) sky.update(dt);
      if (state !== 'drive') ui.setDriveHud(null);
      syncMousePad();
      updateDebug(dt);
    }

    core.render();
    core.sample(dt, core.renderer.info.render);
  }

  buildNext();
  requestAnimationFrame(frame);
})();
