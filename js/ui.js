/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};

  DS3D.createUI = function () {
    const $ = function (id) { return document.getElementById(id); };
    const ui = {
      on: {
        walk: null,
        driveNow: null,
        attract: null,
        tour: null,
        quality: null,
        help: null,
        resume: null,
        backTitle: null,
        action: null,
        view: null,
        aerial: null,
        look: null,
        cardClose: null
      },
      mobileMove: { f: 0, s: 0, active: false },
      muted: false
    };

    const loading = $('loading');
    const loadingFill = $('loading-fill');
    const loadingText = $('loading-text');
    const title = $('title');
    const prompt = $('prompt');
    const promptText = $('prompt-text');
    const toast = $('toast');
    const card = $('card');
    const cardKicker = $('card-kicker');
    const cardTitle = $('card-title');
    const cardText = $('card-text');
    const cardNote = $('card-note');
    const mobile = $('mobile');
    const help = $('help');
    const paused = $('paused');
    const debug = $('debug');
    const btnQuality = $('btn-quality');
    const btnTour = $('btn-tour');
    const actionBtn = $('btn-action');
    const stickBase = $('stick-base');
    const stickKnob = $('stick-knob');
    const lookPad = $('look-pad');
    let toastTimer = 0;
    let cardReturnFocus = null;
    let lastDriveHud = '';

    const driveHud = document.createElement('div');
    driveHud.id = 'drive-hud';
    driveHud.hidden = true;
    const app = document.getElementById('app');
    if (app) app.appendChild(driveHud);

    ui.setDriveHud = function (text) {
      if (!driveHud) return;
      if (!text) {
        if (!driveHud.hidden) driveHud.hidden = true;
        lastDriveHud = '';
        return;
      }
      if (text === lastDriveHud) return;
      lastDriveHud = text;
      driveHud.textContent = text;
      driveHud.hidden = false;
    };

    ui.setLoading = function (p, text) {
      if (loadingFill) loadingFill.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%';
      if (text && loadingText) loadingText.textContent = text;
    };

    ui.finishLoading = function () {
      if (!loading) return;
      ui.setLoading(1, '准备就绪');
      setTimeout(function () {
        loading.classList.add('done');
        loading.classList.add('gone');
        setTimeout(function () { loading.hidden = true; }, 420);
        ui.showTitle();
      }, 220);
    };

    ui.showTitle = function () {
      if (title) title.hidden = false;
    };

    ui.hideTitle = function () {
      if (title) title.hidden = true;
    };

    ui.setPrompt = function (text, key) {
      if (!prompt) return;
      if (!text) {
        prompt.hidden = true;
        if (actionBtn) {
          actionBtn.classList.remove('active');
          actionBtn.classList.add('hidden');
        }
        return;
      }
      prompt.hidden = false;
      if (promptText) promptText.textContent = text;
      const kbd = prompt.querySelector('kbd');
      if (kbd) kbd.textContent = key || 'E';
      if (actionBtn) {
        actionBtn.classList.add('active');
        actionBtn.classList.remove('hidden');
      }
    };

    ui.toast = function (text, ms) {
      if (!toast) return;
      toast.textContent = text;
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toast.hidden = true; }, ms || 2400);
    };

    ui.openCard = function (h) {
      if (!card) return;
      cardReturnFocus = document.activeElement;
      if (cardKicker) cardKicker.textContent = h.kicker || '';
      if (cardTitle) cardTitle.textContent = h.title || '';
      if (cardText) cardText.textContent = h.text || '';
      if (cardNote) cardNote.textContent = h.note || '';
      card.hidden = false;
      if (typeof ui.on.cardOpen === 'function') ui.on.cardOpen(h);
    };

    ui.closeCard = function () {
      if (!card) return;
      card.hidden = true;
      if (typeof ui.on.cardClose === 'function') ui.on.cardClose();
      if (cardReturnFocus && cardReturnFocus.focus) cardReturnFocus.focus();
    };

    ui.openHelp = function (on) {
      if (!help) return;
      help.hidden = on === false;
    };

    ui.openPause = function (on) {
      if (!paused) return;
      paused.hidden = on === false;
    };

    ui.setMobile = function (on) {
      if (mobile) mobile.hidden = !on;
    };

    ui.setQualityLabel = function (text) {
      if (btnQuality) btnQuality.textContent = '画质：' + text;
    };

    ui.setTourLabel = function (text) {
      if (btnTour) btnTour.textContent = text;
    };

    ui.updateDebug = function (text) {
      if (!debug) return;
      debug.textContent = text;
    };

    // ---------------- buttons ----------------
    const bind = function (id, handler) {
      const el = $(id);
      if (!el) return;
      el.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof handler === 'function') handler(e);
      });
    };
    bind('btn-walk', function () { if (ui.on.walk) ui.on.walk(); });
    bind('btn-drive-now', function () { if (ui.on.driveNow) ui.on.driveNow(); });
    bind('btn-attract', function () { if (ui.on.attract) ui.on.attract(); });
    bind('btn-study-now', function () { if (ui.on.studyNow) ui.on.studyNow(); });
    bind('btn-tour', function () { if (ui.on.tour) ui.on.tour(); });
    bind('btn-aerial', function () { if (ui.on.aerial) ui.on.aerial(); });
    bind('btn-quality', function () { if (ui.on.quality) ui.on.quality(); });
    bind('btn-help', function () { if (ui.on.help) ui.on.help(); });
    bind('help-close', function () { ui.openHelp(false); });
    bind('btn-resume', function () { if (ui.on.resume) ui.on.resume(); });
    bind('btn-back-title', function () { if (ui.on.backTitle) ui.on.backTitle(); });
    bind('card-close', function () { ui.closeCard(); });
    bind('btn-action', function () { if (ui.on.action) ui.on.action(); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (card && !card.hidden) { ui.closeCard(); }
        else if (help && !help.hidden) { ui.openHelp(false); }
      }
    });

    // Remap viewport deltas when the app is CSS-rotated for forced landscape.
    // Shared by the joystick and the look pad, so it lives at function scope.
    function viewDelta(dx, dy) {
      return DS3D.orientDelta ? DS3D.orientDelta(dx, dy) : { x: dx, y: dy };
    }

    // ---------------- mobile joystick ----------------
    if (stickBase) {
      let stickId = null;
      let cx = 0, cy = 0;
      const R = 42;
      function setKnob(dx, dy) {
        const d = Math.hypot(dx, dy);
        if (d > R) { dx = dx / d * R; dy = dy / d * R; }
        if (stickKnob) stickKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
        ui.mobileMove.s = dx / R;
        ui.mobileMove.f = -dy / R;
      }
      stickBase.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        stickId = e.pointerId;
        stickBase.setPointerCapture(stickId);
        ui.mobileMove.active = true;
        const r = stickBase.getBoundingClientRect();
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
        const m = viewDelta(e.clientX - cx, e.clientY - cy);
        setKnob(m.x, m.y);
      });
      stickBase.addEventListener('pointermove', function (e) {
        if (e.pointerId !== stickId) return;
        e.preventDefault();
        const m = viewDelta(e.clientX - cx, e.clientY - cy);
        setKnob(m.x, m.y);
      });
      const endStick = function (e) {
        if (e.pointerId !== stickId) return;
        stickId = null;
        ui.mobileMove.active = false;
        ui.mobileMove.f = 0;
        ui.mobileMove.s = 0;
        if (stickKnob) stickKnob.style.transform = 'translate(0,0)';
      };
      stickBase.addEventListener('pointerup', endStick);
      stickBase.addEventListener('pointercancel', endStick);
    }

    // ---------------- mobile look pad ----------------
    if (lookPad) {
      let lookId = null;
      let lastX = 0, lastY = 0;
      lookPad.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        lookId = e.pointerId;
        lookPad.setPointerCapture(lookId);
        lastX = e.clientX;
        lastY = e.clientY;
      });
      lookPad.addEventListener('pointermove', function (e) {
        if (e.pointerId !== lookId) return;
        e.preventDefault();
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        const m = viewDelta(dx, dy);
        if (typeof ui.on.look === 'function') ui.on.look(m.x, m.y);
      });
      const endLook = function (e) {
        if (e.pointerId === lookId) lookId = null;
      };
      lookPad.addEventListener('pointerup', endLook);
      lookPad.addEventListener('pointercancel', endLook);
    }

    // ---------------- mobile view button ----------------
    let viewBtn = null;
    if (mobile) {
      viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.id = 'btn-view';
      viewBtn.className = 'view-btn';
      viewBtn.textContent = '视角';
      viewBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      viewBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof ui.on.view === 'function') ui.on.view();
      });
      mobile.appendChild(viewBtn);
    }

    return ui;
  };
})();
