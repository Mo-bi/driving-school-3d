/* global THREE, DS3D */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;
  const W = cfg.walk;

  function shadowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,.34)');
    grad.addColorStop(0.6, 'rgba(0,0,0,.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }

  function limitAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // The downloaded cat is a single static mesh: no bones, no walk clip.
  // Split the paw/leg triangles into four pivoting groups so it visibly steps,
  // while the rest of the body keeps the original scanned look.
  function buildLegRig(mesh) {
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uv = geo.attributes.uv;
    if (!pos || !geo.index) return null;

    const index = geo.index;
    const triCount = index.count / 3;
    const vertexCount = pos.count;

    // ---- 1. paws = low vertices, split front/back then left/right ----
    const low = [];
    for (let i = 0; i < vertexCount; i++) {
      const y = pos.getY(i);
      if (y < 0.14) low.push([pos.getX(i), pos.getZ(i)]);
    }
    if (low.length < 80) return null;

    let mx = 0;
    let mz = 0;
    for (let i = 0; i < low.length; i++) { mx += low[i][0]; mz += low[i][1]; }
    mx /= low.length; mz /= low.length;

    // principal axis of the paw cloud (cat's forward/back axis)
    let xx = 0, xz = 0, zz = 0;
    for (let i = 0; i < low.length; i++) {
      const dx = low[i][0] - mx;
      const dz = low[i][1] - mz;
      xx += dx * dx; xz += dx * dz; zz += dz * dz;
    }
    const theta = 0.5 * Math.atan2(2 * xz, xx - zz);
    const ax = Math.cos(theta);
    const az = Math.sin(theta);
    const px = -az;
    const pz = ax;

    function avg(list) {
      let x = 0, z = 0;
      for (let i = 0; i < list.length; i++) { x += list[i][0]; z += list[i][1]; }
      return [x / list.length, z / list.length];
    }

    function splitBy(list, f) {
      const a = list.slice().sort(function (p, q) { return f(p) - f(q); });
      const mid = a.length >> 1;
      return [a.slice(0, mid), a.slice(mid)];
    }

    const halves = [[], []];
    for (let i = 0; i < low.length; i++) {
      const t = (low[i][0] - mx) * ax + (low[i][1] - mz) * az;
      halves[t >= 0 ? 0 : 1].push(low[i]);
    }
    if (halves[0].length < 30 || halves[1].length < 30) return null;
    const sideways = function (p) {
      return (p[0] - mx) * px + (p[1] - mz) * pz;
    };
    const frontHalf = splitBy(halves[0], sideways);
    const backHalf = splitBy(halves[1], sideways);
    const clusters = [];
    [frontHalf, backHalf].forEach(function (pair) {
      pair.forEach(function (list) {
        if (list.length >= 12) clusters.push(list);
      });
    });
    if (clusters.length !== 4) return null;

    const legCenters = clusters.map(avg);
    const centre = [0, 0];
    legCenters.forEach(function (c) { centre[0] += c[0] / 4; centre[1] += c[1] / 4; });

    // front = the two paws whose centre is furthest along the principal axis
    const front = legCenters.filter(function (c) {
      return (c[0] - centre[0]) * ax + (c[1] - centre[1]) * az >= 0;
    });
    const back = legCenters.filter(function (c) {
      return (c[0] - centre[0]) * ax + (c[1] - centre[1]) * az < 0;
    });
    if (front.length !== 2 || back.length !== 2) return null;
    const fc = [front[0][0] + front[1][0], front[0][1] + front[1][1]];
    const bc = [back[0][0] + back[1][0], back[0][1] + back[1][1]];
    let fx = fc[0] - bc[0];
    let fz = fc[1] - bc[1];
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl; fz /= fl;
    // right-hand vector in the ground plane (the leg swing axis)
    const rx = fz;
    const rz = -fx;

    // ---- 2. classify triangles into four legs / body ----
    const HIP = 0.19;
    const legTris = [[], [], [], []];
    const bodyTris = [];
    const legCounts = [0, 0, 0, 0];
    for (let t = 0; t < triCount; t++) {
      const a = index.getX(t * 3);
      const b = index.getX(t * 3 + 1);
      const c = index.getX(t * 3 + 2);
      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      let hit = -1;
      if (cy < 0.23) {
        const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
        const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
        let best = 0.09;
        for (let i = 0; i < 4; i++) {
          const d = Math.hypot(cx - legCenters[i][0], cz - legCenters[i][1]);
          if (d < best) { best = d; hit = i; }
        }
      }
      if (hit >= 0) {
        legTris[hit].push(a, b, c);
        legCounts[hit]++;
      } else {
        bodyTris.push(a, b, c);
      }
    }
    if (bodyTris.length < 300 || legCounts.some(function (n) { return n < 40; })) return null;

    function makeGeometry(tris) {
      const out = new T.BufferGeometry();
      const p = new Float32Array(tris.length * 3);
      const n = nor ? new Float32Array(tris.length * 3) : null;
      const u = uv ? new Float32Array(tris.length * 2) : null;
      for (let i = 0; i < tris.length; i++) {
        const v = tris[i];
        p[i * 3] = pos.getX(v);
        p[i * 3 + 1] = pos.getY(v);
        p[i * 3 + 2] = pos.getZ(v);
        if (n) {
          n[i * 3] = nor.getX(v);
          n[i * 3 + 1] = nor.getY(v);
          n[i * 3 + 2] = nor.getZ(v);
        }
        if (u) {
          u[i * 2] = uv.getX(v);
          u[i * 2 + 1] = uv.getY(v);
        }
      }
      out.setAttribute('position', new T.BufferAttribute(p, 3));
      if (n) out.setAttribute('normal', new T.BufferAttribute(n, 3));
      if (u) out.setAttribute('uv', new T.BufferAttribute(u, 2));
      out.computeBoundingSphere();
      return out;
    }

    const parent = mesh.parent;
    const bodyMesh = new T.Mesh(makeGeometry(bodyTris), mesh.material);
    bodyMesh.frustumCulled = false;
    bodyMesh.name = 'cat-body';

    const legs = [];
    for (let i = 0; i < 4; i++) {
      const c = legCenters[i];
      const pivot = new T.Vector3(c[0], HIP, c[1]);
      const lg = makeGeometry(legTris[i]);
      lg.translate(-pivot.x, -pivot.y, -pivot.z);
      const group = new T.Group();
      group.position.copy(pivot);
      const lm = new T.Mesh(lg, mesh.material);
      lm.frustumCulled = false;
      group.add(lm);
      parent.add(group);
      const relx = c[0] - centre[0];
      const relz = c[1] - centre[1];
      const isFront = relx * fx + relz * fz >= 0;
      const isRight = relx * rx + relz * rz >= 0;
      legs.push({
        group: group,
        phase: (isFront === isRight) ? 0 : Math.PI,
        angle: 0
      });
    }
    parent.remove(mesh);
    parent.add(bodyMesh);
    mesh.geometry.dispose();

    return {
      legs: legs,
      body: bodyMesh,
      axis: new T.Vector3(rx, 0, rz).normalize(),
      // The scanned cat's head is at the low-cluster end opposite to the
      // computed front, so flip the model heading to keep it facing forward.
      forwardAngle: Math.atan2(-fx, -fz)
    };
  }

  DS3D.createCat = function (scene) {
    const gltf = DS3D.models && DS3D.models.cat;
    const root = gltf ? gltf.scene : null;
    if (!root) return { update: function () {}, group: null };

    root.name = 'camp-cat';
    scene.add(root);
    root.traverse(function (o) {
      if (!o.isMesh) return;
      const src = Array.isArray(o.material) ? o.material : [o.material];
      const next = src.map(function (m) {
        if (!m) return m;
        const map = m.map || null;
        const lam = new T.MeshLambertMaterial({
          map: map,
          color: map ? '#ffffff' : (m.color ? m.color.clone() : '#ffffff'),
          transparent: m.transparent === true,
          opacity: m.opacity === undefined ? 1 : m.opacity,
          side: m.side
        });
        m.dispose();
        return lam;
      });
      o.material = Array.isArray(o.material) ? next : next[0];
      o.frustumCulled = false;
    });

    // Normalise to a small house cat (~0.42 m at the head).
    const box = new T.Box3().setFromObject(root);
    const size = box.getSize(new T.Vector3());
    const h = Math.max(0.05, size.y);
    const s = 0.42 / h;
    root.scale.setScalar(s);

    let original = null;
    root.traverse(function (o) { if (!original && o.isMesh) original = o; });
    let rig = null;
    try {
      rig = original ? buildLegRig(original) : null;
    } catch (err) {
      console.warn('cat rig fallback', err);
      rig = null;
    }

    const shadow = new T.Mesh(
      new T.PlaneGeometry(0.46, 0.7),
      new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    shadow.renderOrder = 1;
    scene.add(shadow);

    const forwardAngle = rig ? rig.forwardAngle : 0;
    const swingAxis = rig ? rig.axis : new T.Vector3(1, 0, 0);

    const state = {
      pos: new T.Vector3(cfg.spawn.x + 1.6, 0, cfg.spawn.z + 1.2),
      target: new T.Vector3(cfg.spawn.x + 1.6, 0, cfg.spawn.z + 1.2),
      yaw: Math.PI,
      speed: 0,
      pause: 1.2,
      meowTimer: 4 + Math.random() * 6,
      clock: 0,
      gait: 0,
      anchor: new T.Vector3(cfg.spawn.x + 1.6, 0, cfg.spawn.z + 1.2),
      moving: false
    };

    function pickTarget(center, radius, minR) {
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = minR + Math.random() * (radius - minR);
        const x = center.x + Math.cos(a) * r;
        const z = center.z + Math.sin(a) * r;
        if (x < W.x0 + 1.5 || x > W.x1 - 1.5 || z < W.z0 + 1.2 || z > W.z1 - 1.2) continue;
        if (x > -3.6 && x < 3.6 && z > -4.9 && z < 4.9) continue;
        if (x > 18.8 && x < 23.2 && z > 9.4 && z < 13.8) continue;
        state.target.set(x, 0, z);
        return;
      }
      state.target.copy(center);
    }

    function keepOutOfBuildings() {
      // store
      if (state.pos.x > -3.5 && state.pos.x < 3.5 && state.pos.z > -4.8 && state.pos.z < 4.8) {
        const l = state.pos.x + 3.5;
        const r = 3.5 - state.pos.x;
        const b = state.pos.z + 4.8;
        const f = 4.8 - state.pos.z;
        const m = Math.min(l, r, b, f);
        if (m === l) state.pos.x = -3.7;
        else if (m === r) state.pos.x = 3.7;
        else if (m === b) state.pos.z = -5.0;
        else state.pos.z = 5.0;
        state.target.copy(state.pos);
        state.pause = 0.5;
      }
      // study hut
      if (state.pos.x > 18.9 && state.pos.x < 23.1 && state.pos.z > 9.5 && state.pos.z < 13.7) {
        const l = state.pos.x - 18.9;
        const r = 23.1 - state.pos.x;
        const b = state.pos.z - 9.5;
        const f = 13.7 - state.pos.z;
        const m = Math.min(l, r, b, f);
        if (m === l) state.pos.x = 18.7;
        else if (m === r) state.pos.x = 23.3;
        else if (m === b) state.pos.z = 9.3;
        else state.pos.z = 13.9;
        state.target.copy(state.pos);
        state.pause = 0.5;
      }
    }

    function meow() {
      if (!DS3D.audio || !DS3D.audio.meow) return;
      DS3D.audio.meow();
    }

    const api = {
      group: root,
      rig: rig,
      update: function (dt, owner, walking) {
        state.clock += dt;
        let center;
        let maxR;
        let minR;
        if (walking && owner) {
          state.anchor.set(owner.x, 0, owner.z);
          center = owner;
          maxR = 4.6;
          minR = 1.8;
        } else {
          center = state.anchor;
          maxR = 3.4;
          minR = 1.0;
        }

        // keep the cat near the walker: if left far behind, pick a fresh spot
        const ox = state.pos.x - center.x;
        const oz = state.pos.z - center.z;
        if (walking && ox * ox + oz * oz > 14 * 14) {
          state.pos.set(center.x + 1.8, 0, center.z + 1.4);
          state.target.copy(state.pos);
          state.pause = 0.4;
        }

        const dx = state.target.x - state.pos.x;
        const dz = state.target.z - state.pos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (state.pause > 0) {
          state.pause -= dt;
          state.speed += (0 - state.speed) * Math.min(1, dt * 6);
          state.moving = false;
        } else if (dist < 0.28) {
          state.pause = 1.1 + Math.random() * 3.6;
          state.moving = false;
          if (Math.random() < 0.18) meow();
        } else {
          const sp = dist > 8 ? 3.0 : (dist > 4 ? 2.0 : 1.35);
          state.speed += (sp - state.speed) * Math.min(1, dt * 4.5);
          const step = Math.min(dist, state.speed * dt);
          state.pos.x += (dx / dist) * step;
          state.pos.z += (dz / dist) * step;
          state.pos.x = Math.max(W.x0 + 0.5, Math.min(W.x1 - 0.5, state.pos.x));
          state.pos.z = Math.max(W.z0 + 0.5, Math.min(W.z1 - 0.5, state.pos.z));
          const want = Math.atan2(dx, dz);
          state.yaw += limitAngle(want - state.yaw) * Math.min(1, dt * 8);
          state.moving = true;
          keepOutOfBuildings();
          if (dist < 0.9 && Math.random() < dt * 0.5) {
            state.pause = 0.6 + Math.random() * 1.8;
          }
        }

        if (state.pause <= 0 && dist < 0.28) {
          pickTarget(center, maxR, minR);
        } else if (state.moving && Math.random() < dt * 0.12) {
          pickTarget(center, maxR, minR);
        }

        // ---- walk cycle: diagonal leg pairs swing, body bobs ----
        const moveAmt = Math.max(0, Math.min(1, state.speed / 1.25));
        state.gait += dt * (4.2 + state.speed * 3.4);
        if (rig) {
          const amp = moveAmt * 0.5;
          for (let i = 0; i < rig.legs.length; i++) {
            const leg = rig.legs[i];
            const targetAngle = Math.sin(state.gait + leg.phase) * amp;
            leg.angle += (targetAngle - leg.angle) * Math.min(1, dt * 14);
            leg.group.quaternion.setFromAxisAngle(swingAxis, leg.angle);
            leg.group.position.y = 0.19 + Math.max(0, Math.cos(state.gait + leg.phase)) * 0.008 * moveAmt;
          }
        }
        const bob = Math.abs(Math.sin(state.gait)) * 0.016 * moveAmt + (1 - moveAmt) * Math.sin(state.clock * 1.8) * 0.003;
        root.position.set(state.pos.x, 0.05 + bob, state.pos.z);
        root.rotation.y = state.yaw - forwardAngle + Math.sin(state.gait) * 0.02 * moveAmt;
        shadow.position.set(state.pos.x, 0.045, state.pos.z);
        shadow.scale.setScalar(1 + Math.sin(state.gait) * 0.03 * moveAmt);

        // random meow when close to the player
        state.meowTimer -= dt;
        if (state.meowTimer <= 0) {
          state.meowTimer = 8 + Math.random() * 16;
          const ddx = state.pos.x - center.x;
          const ddz = state.pos.z - center.z;
          if (ddx * ddx + ddz * ddz < 12 * 12 && DS3D.audio && !DS3D.audio.isMuted()) meow();
        }
      }
    };

    root.position.set(state.pos.x, 0.05, state.pos.z);
    root.rotation.y = state.yaw - forwardAngle;
    shadow.position.set(state.pos.x, 0.012, state.pos.z);
    return api;
  };
})();
