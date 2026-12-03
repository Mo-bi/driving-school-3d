/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;

  DS3D.createHotspots = function (camera) {
    const container = document.getElementById('labels');
    const state = {
      items: [],
      onOpen: null,
      enabled: true
    };
    const wp = new T.Vector3();
    const dir = new T.Vector3();
    const fwd = new T.Vector3();
    const camPos = new T.Vector3();

    cfg.hotspots.forEach(function (h) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'hotspot-label hidden';
      el.dataset.id = h.id;
      const icon = document.createElement('i');
      icon.textContent = 'i';
      const text = document.createElement('span');
      text.textContent = h.label;
      el.appendChild(icon);
      el.appendChild(text);
      el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      el.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof state.onOpen === 'function') state.onOpen(h);
      });
      container.appendChild(el);
      state.items.push({ data: h, el: el, pos: new T.Vector3(h.pos[0], h.pos[1], h.pos[2]) });
    });

    function shouldShow(item, mode, playerPos) {
      if (!state.enabled) return false;
      if (mode === 'tour') return true;
      if (mode === 'drive') return false;
      const pz = playerPos ? playerPos.z : camera.position.z;
      const inside = pz < 3.7 && pz > -4.0 && Math.abs(playerPos ? playerPos.x : camera.position.x) < 2.8;
      const d = camera.position.distanceTo(item.pos);
      if (item.data.id === 'facade') return !inside && pz > 3.2 && d < 15;
      if (item.data.id === 'lot') return d < 16;
      return inside && d < 10.5;
    }

    state.update = function (mode, playerPos) {
      if (!container) return;
      camera.getWorldDirection(fwd);
      camPos.copy(camera.position);
      const w = window.innerWidth;
      const hgt = window.innerHeight;
      const vis = [];
      for (let i = 0; i < state.items.length; i++) {
        const item = state.items[i];
        const show = shouldShow(item, mode, playerPos);
        if (!show) {
          if (!item.el.classList.contains('hidden')) item.el.classList.add('hidden');
          continue;
        }
        wp.copy(item.pos);
        dir.copy(wp).sub(camPos);
        if (dir.dot(fwd) <= 0.05) {
          if (!item.el.classList.contains('hidden')) item.el.classList.add('hidden');
          continue;
        }
        wp.project(camera);
        if (wp.z > 1 || wp.z < -1) {
          if (!item.el.classList.contains('hidden')) item.el.classList.add('hidden');
          continue;
        }
        const x = (wp.x * 0.5 + 0.5) * w;
        const y = (-wp.y * 0.5 + 0.5) * hgt;
        if (x < -80 || x > w + 80 || y < -60 || y > hgt + 60) {
          if (!item.el.classList.contains('hidden')) item.el.classList.add('hidden');
          continue;
        }
        vis.push({ item: item, x: x, y: y, d: camPos.distanceTo(item.pos) });
      }
      vis.sort(function (a, b) { return a.d - b.d; });
      const cap = mode === 'tour' ? 4 : 5;
      for (let i = 0; i < vis.length; i++) {
        const v = vis[i];
        if (i >= cap) {
          v.item.el.classList.add('hidden');
          continue;
        }
        v.item.el.style.transform = 'translate(-50%,-100%) translate(' + v.x.toFixed(1) + 'px,' + v.y.toFixed(1) + 'px)';
        v.item.el.classList.remove('hidden');
      }
    };

    state.setEnabled = function (on) {
      state.enabled = !!on;
      if (!on) {
        state.items.forEach(function (it) { it.el.classList.add('hidden'); });
      }
    };

    return state;
  };
})();
