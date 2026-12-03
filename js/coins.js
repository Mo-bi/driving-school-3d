/* global THREE, DS3D */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;
  const TR = cfg.track;

  DS3D.createCoins = function (scene, camera) {
    const knowledge = DS3D.knowledge;
    const count = TR.coinCount;
    const group = new T.Group();
    group.name = 'knowledge-coins';
    scene.add(group);

    const coinGeo = new T.CylinderGeometry(0.42, 0.42, 0.09, 18);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new T.MeshLambertMaterial({ color: '#f4ba42', emissive: '#6b3d00' });

    const rimGeo = new T.TorusGeometry(0.42, 0.055, 4, 18);
    const rimMat = new T.MeshLambertMaterial({ color: '#ffe29a', emissive: '#7a4b06' });

    const mesh = new T.InstancedMesh(coinGeo, coinMat, count);
    const rim = new T.InstancedMesh(rimGeo, rimMat, count);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    rim.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // Let three.js skip the whole coin batch when the ring is outside the view
    // (e.g. while walking around inside the store). InstancedMesh computes its
    // bounding sphere from the instance matrices on the first cull check.
    mesh.frustumCulled = true;
    rim.frustumCulled = true;
    group.add(mesh);
    group.add(rim);

    const container = document.getElementById('coin-labels');
    const app = document.getElementById('app');
    const tmp = new T.Object3D();
    const wp = new T.Vector3();
    const fwd = new T.Vector3();
    const camPos = new T.Vector3();

    let coins = [];
    let clock = 0;
    let refillTimer = 0;
    let labelsTimer = 0;
    let collectedTotal = 0;

    function makeLabels(n) {
      if (!container) return [];
      container.textContent = '';
      const els = [];
      for (let i = 0; i < n; i++) {
        const el = document.createElement('div');
        el.className = 'coin-label hidden';
        const dot = document.createElement('i');
        const text = document.createElement('span');
        const title = document.createElement('b');
        const detail = document.createElement('em');
        text.appendChild(title);
        text.appendChild(detail);
        el.appendChild(dot);
        el.appendChild(text);
        container.appendChild(el);
        els.push(el);
      }
      return els;
    }
    let labels = makeLabels(count);

    function layout() {
      const rows = knowledge ? knowledge.pickCoins(count) : [];
      const used = rows.length;
      const offset = Math.random() * Math.PI * 2;
      coins = [];
      labels = makeLabels(count);
      for (let i = 0; i < count; i++) {
        const point = rows[i] || null;
        const angle = offset + (i / count) * Math.PI * 2;
        coins.push({
          point: point,
          angle: angle,
          phase: Math.random() * Math.PI * 2,
          active: !!point,
          taken: false,
          scale: 0
        });
        if (point) {
          labels[i].querySelector('b').textContent =
            (point.s === 4 ? '科四 · ' : '科一 · ') + point.t;
          labels[i].querySelector('em').textContent = point.d || '';
        }
      }
      usedCount = used;
      updateMatrices(1);
    }
    let usedCount = 0;

    function updateMatrices(dt) {
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        const x = TR.x + Math.cos(c.angle) * TR.coinRadius;
        const z = TR.z + Math.sin(c.angle) * TR.coinRadius;
        c.x = x;
        c.z = z;
        if (!c.active) {
          tmp.position.set(x, -8, z);
          tmp.scale.setScalar(0.001);
          tmp.updateMatrix();
          mesh.setMatrixAt(i, tmp.matrix);
          rim.setMatrixAt(i, tmp.matrix);
          continue;
        }
        const y = 1.38 + Math.sin(clock * 1.7 + c.phase) * 0.1;
        c.y = y;
        tmp.position.set(x, y, z);
        tmp.rotation.set(0, clock * 1.9 + c.phase, 0);
        const pop = Math.min(1, c.scale);
        tmp.scale.setScalar(pop);
        tmp.updateMatrix();
        mesh.setMatrixAt(i, tmp.matrix);
        rim.setMatrixAt(i, tmp.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      rim.instanceMatrix.needsUpdate = true;
    }

    function collect(i) {
      const c = coins[i];
      if (!c.active || !c.point) return;
      c.active = false;
      c.taken = true;
      collectedTotal++;
      const ok = knowledge ? knowledge.collect(c.point) : false;
      updateMatrices();
      if (DS3D.audio && DS3D.audio.coin) DS3D.audio.coin();
      if (ok) {
        window.dispatchEvent(new CustomEvent('ds3d-toast', {
          detail: '吃到知识点：' + c.point.t + '  ·  已收进金币知识本'
        }));
      }
      const left = coins.filter(function (k) { return k.active; }).length;
      if (left === 0) {
        if (knowledge) knowledge.maybeFetchAI(true);
        refillTimer = 7;
        window.dispatchEvent(new CustomEvent('ds3d-toast', {
          detail: '本圈金币吃完了，7 秒后换一批知识点'
        }));
      }
    }

    function setLabelsVisible(show) {
      if (!show) {
        for (let i = 0; i < labels.length; i++) labels[i].classList.add('hidden');
      }
    }

    function updateLabels(target) {
      if (!container || !camera) return;
      const w = (app && app.clientWidth) || window.innerWidth;
      const h = (app && app.clientHeight) || window.innerHeight;
      const vis = [];
      camera.getWorldDirection(fwd);
      camPos.copy(camera.position);
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i];
        if (!c.active || !c.point) {
          labels[i].classList.add('hidden');
          continue;
        }
        const d2 = target ? ((target.x - c.x) * (target.x - c.x) + (target.z - c.z) * (target.z - c.z)) : 0;
        if (d2 > 18 * 18) {
          labels[i].classList.add('hidden');
          continue;
        }
        wp.set(c.x, c.y + 0.62, c.z);
        const dx = wp.x - camPos.x, dy = wp.y - camPos.y, dz = wp.z - camPos.z;
        if (dx * fwd.x + dy * fwd.y + dz * fwd.z <= 0.1) {
          labels[i].classList.add('hidden');
          continue;
        }
        wp.project(camera);
        if (wp.z > 1 || wp.z < -1) {
          labels[i].classList.add('hidden');
          continue;
        }
        const x = (wp.x * 0.5 + 0.5) * w;
        const y = (-wp.y * 0.5 + 0.5) * h;
        if (x < -40 || x > w + 40 || y < -140 || y > h + 60) {
          labels[i].classList.add('hidden');
          continue;
        }
        vis.push({ i: i, x: x, y: y, d: Math.sqrt(d2) });
      }
      vis.sort(function (a, b) { return a.d - b.d; });
      const half = 132;
      const placed = [];
      for (let k = 0; k < vis.length; k++) {
        const v = vis[k];
        const el = labels[v.i];
        if (k >= 3) {
          el.classList.add('hidden');
          continue;
        }
        el.classList.remove('hidden');
        const lw = el.offsetWidth || 260;
        const lh = el.offsetHeight || 48;
        let vx = Math.max(half, Math.min(w - half, v.x));
        let vy = Math.max(120, Math.min(h - 12, v.y));
        let top = vy - lh;
        let left = vx - lw / 2;
        let tries = 0;
        while (tries < 3 && placed.some(function (r) {
          return left < r.right + 6 && left + lw > r.left - 6 &&
            top < r.bottom + 6 && top + lh > r.top - 6;
        })) {
          vy -= lh + 8;
          top -= lh + 8;
          tries++;
        }
        if (top < 8) {
          el.classList.add('hidden');
          continue;
        }
        el.style.transform = 'translate(-50%,-100%) translate(' + vx.toFixed(1) + 'px,' + vy.toFixed(1) + 'px)';
        placed.push({ left: left, right: left + lw, top: top, bottom: top + lh });
      }
    }

    const api = {
      group: group,
      update: function (dt, target, radius, allowLabels) {
        clock += dt;
        for (let i = 0; i < coins.length; i++) {
          if (coins[i].active && coins[i].scale < 1) {
            coins[i].scale = Math.min(1, coins[i].scale + dt * 3.4);
          }
        }
        updateMatrices(dt);

        if (target && radius > 0) {
          for (let i = 0; i < coins.length; i++) {
            const c = coins[i];
            if (!c.active) continue;
            const dx = target.x - c.x;
            const dz = target.z - c.z;
            if (dx * dx + dz * dz < radius * radius) collect(i);
          }
        }

        if (refillTimer > 0) {
          refillTimer -= dt;
          if (refillTimer <= 0) {
            refillTimer = 0;
            layout();
          }
        }

        labelsTimer -= dt;
        if (labelsTimer <= 0) {
          labelsTimer = 0.11;
          if (allowLabels) updateLabels(target);
          else setLabelsVisible(false);
        }
      },
      stats: function () {
        return {
          total: usedCount,
          left: coins.filter(function (c) { return c.active; }).length,
          collected: collectedTotal
        };
      },
      positions: function () {
        return coins.filter(function (c) { return c.active; }).map(function (c) {
          return { x: c.x, z: c.z, title: c.point ? c.point.t : '' };
        });
      },
      refill: layout
    };

    layout();
    if (knowledge) {
      // Pull a small AI batch in the background so the next lap has new cards.
      setTimeout(function () { knowledge.maybeFetchAI(false); }, 2500);
      window.addEventListener('ds3d-knowledge-new', function () {
        // New cards become part of the pool for the next refill automatically.
      });
    }
    return api;
  };
})();
