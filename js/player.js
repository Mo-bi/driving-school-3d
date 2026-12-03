/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;
  const P = cfg.player;

  function shadowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,.42)');
    grad.addColorStop(0.55, 'rgba(0,0,0,.22)');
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

  DS3D.resolveCircle = function (ctx, pos, radius) {
    const cols = ctx.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.enabled) continue;
      const nx = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      let dx = pos.x - nx;
      let dz = pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 > radius * radius) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      } else {
        // centre is inside the box: push out along the shortest axis
        const l = Math.abs(pos.x - c.minX), r = Math.abs(c.maxX - pos.x);
        const b = Math.abs(pos.z - c.minZ), f = Math.abs(c.maxZ - pos.z);
        const m = Math.min(l, r, b, f);
        if (m === l) pos.x = c.minX - radius;
        else if (m === r) pos.x = c.maxX + radius;
        else if (m === b) pos.z = c.minZ - radius;
        else pos.z = c.maxZ + radius;
      }
    }
    const W = cfg.walk;
    pos.x = Math.max(W.x0 + 0.4, Math.min(W.x1 - 0.4, pos.x));
    pos.z = Math.max(W.z0 + 0.3, Math.min(W.z1 - 0.45, pos.z));
  };

  function buildCharacter() {
    const group = new T.Group();
    const skin = '#e6b48c';
    const jacket = '#1f3c5e';
    const jacket2 = '#2c5078';
    const pants = '#2b3038';
    const shoe = '#202329';

    function boxMat(color) {
      return new T.MeshLambertMaterial({ color: color });
    }

    const legGeo = new T.BoxGeometry(0.17, 0.84, 0.2);
    const armGeo = new T.BoxGeometry(0.13, 0.55, 0.16);

    const legL = new T.Group();
    legL.position.set(-0.13, 0.86, 0);
    const legLm = new T.Mesh(legGeo, boxMat(pants));
    legLm.position.y = -0.42;
    legL.add(legLm);
    const shoeL = new T.Mesh(new T.BoxGeometry(0.18, 0.1, 0.28), boxMat(shoe));
    shoeL.position.set(0, -0.84, 0.04);
    legL.add(shoeL);
    group.add(legL);

    const legR = new T.Group();
    legR.position.set(0.13, 0.86, 0);
    const legRm = new T.Mesh(legGeo, boxMat(pants));
    legRm.position.y = -0.42;
    legR.add(legRm);
    const shoeR = new T.Mesh(new T.BoxGeometry(0.18, 0.1, 0.28), boxMat(shoe));
    shoeR.position.set(0, -0.84, 0.04);
    legR.add(shoeR);
    group.add(legR);

    const torso = new T.Mesh(new T.BoxGeometry(0.46, 0.62, 0.27), boxMat(jacket));
    torso.position.y = 1.22;
    group.add(torso);
    const stripe = new T.Mesh(new T.BoxGeometry(0.47, 0.07, 0.28), boxMat('#f08a24'));
    stripe.position.y = 1.16;
    group.add(stripe);
    // lanyard
    const lanyard = new T.Mesh(new T.BoxGeometry(0.16, 0.24, 0.02), boxMat('#d8a44a'));
    lanyard.position.set(0, 1.26, 0.145);
    group.add(lanyard);

    const armL = new T.Group();
    armL.position.set(-0.3, 1.45, 0);
    const armLm = new T.Mesh(armGeo, boxMat(jacket2));
    armLm.position.y = -0.27;
    armL.add(armLm);
    const handL = new T.Mesh(new T.BoxGeometry(0.11, 0.11, 0.12), boxMat(skin));
    handL.position.y = -0.58;
    armL.add(handL);
    group.add(armL);

    const armR = new T.Group();
    armR.position.set(0.3, 1.45, 0);
    const armRm = new T.Mesh(armGeo, boxMat(jacket2));
    armRm.position.y = -0.27;
    armR.add(armRm);
    const handR = new T.Mesh(new T.BoxGeometry(0.11, 0.11, 0.12), boxMat(skin));
    handR.position.y = -0.58;
    armR.add(handR);
    group.add(armR);

    const neck = new T.Mesh(new T.BoxGeometry(0.12, 0.08, 0.12), boxMat(skin));
    neck.position.y = 1.56;
    group.add(neck);
    const head = new T.Mesh(new T.BoxGeometry(0.26, 0.28, 0.26), boxMat(skin));
    head.position.y = 1.72;
    group.add(head);
    const hair = new T.Mesh(new T.BoxGeometry(0.28, 0.1, 0.28), boxMat('#1b1e22'));
    hair.position.y = 1.86;
    group.add(hair);
    const hairBack = new T.Mesh(new T.BoxGeometry(0.27, 0.12, 0.05), boxMat('#1b1e22'));
    hairBack.position.set(0, 1.82, -0.12);
    group.add(hairBack);
    // eyes
    for (const s of [-1, 1]) {
      const eye = new T.Mesh(new T.BoxGeometry(0.035, 0.04, 0.02), boxMat('#1b1e22'));
      eye.position.set(s * 0.06, 1.74, 0.135);
      group.add(eye);
    }

    const shadow = new T.Mesh(
      new T.PlaneGeometry(0.9, 0.9),
      new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    group.add(shadow);

    return { group: group, legL: legL, legR: legR, armL: armL, armR: armR, torso: torso, head: head, shadow: shadow };
  }

  function buildModelCharacter(gltf) {
    const group = new T.Group();
    const model = gltf.scene;
    group.add(model);

    // Normalise any authoring scale to a ~1.4 m child avatar with feet on y = 0.
    model.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(model);
    const rawH = Math.max(0.001, box.max.y - box.min.y);
    const k = 1.4 / rawH;
    model.scale.multiplyScalar(k);
    model.position.y -= box.min.y * k; // Box3 was measured before scaling
    model.traverse(function (o) {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      // The imported child model uses a full PBR material; the scene is lit with
      // Lambert materials, so swap to Lambert + the base colour map. This
      // keeps the old Intel GPU from paying for normal / metal-rough maps.
      const src = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!src) return;
      if (src.map) src.map.anisotropy = 1;
      const lam = new T.MeshLambertMaterial({ map: src.map || null, color: src.color ? src.color.clone() : 0xffffff });
      o.material = lam;
      src.dispose();
    });

    const shadow = new T.Mesh(
      new T.PlaneGeometry(0.9, 0.9),
      new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    group.add(shadow);

    let mixer = null;
    const actions = {};
    let current = null;
    let currentName = '';
    const clips = gltf.animations || [];
    function find(re) {
      for (const clip of clips) if (re.test(clip.name)) return clip;
      return null;
    }
    if (clips.length) {
      mixer = new T.AnimationMixer(model);
      const idleClip = find(/idle|breath|stand/i);
      const walkClip = find(/walk|jog|move/i);
      const runClip = find(/run|sprint|sprint/i) || (walkClip && walkClip !== idleClip ? null : null);
      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (walkClip) actions.walk = mixer.clipAction(walkClip);
      if (runClip) actions.run = mixer.clipAction(runClip);
      current = actions.idle || actions.walk || actions.run || null;
      if (current) {
        currentName = actions.idle ? 'idle' : (actions.walk ? 'walk' : 'run');
        current.play();
      }
    }

    function play(name, fade) {
      const next = actions[name];
      if (!next || next === current) return;
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.play();
      if (current) current.crossFadeTo(next, fade || 0.2, false);
      current = next;
      currentName = name;
    }

    return {
      group: group,
      model: model,
      shadow: shadow,
      mixer: mixer,
      actions: actions,
      play: play,
      isModel: true,
      get currentName() { return currentName; }
    };
  }

  DS3D.createPlayer = function (scene, ctx, camera) {
    const char = (DS3D.models && DS3D.models.person)
      ? buildModelCharacter(DS3D.models.person)
      : buildCharacter();
    const group = char.group;
    scene.add(group);

    const pos = new T.Vector3(cfg.spawn.x, 0, cfg.spawn.z);
    const state = {
      pos: pos,
      group: group,
      yaw: cfg.spawn.yaw,
      camYaw: cfg.spawn.yaw,
      camPitch: 0.28,
      speed: 0,
      walkPhase: 0,
      firstPerson: false,
      height: 0,
      bob: 0,
      radius: P.radius,
      visible: true,
      lastLook: -10
    };

    const camPos = new T.Vector3();
    const camTarget = new T.Vector3();
    const desired = new T.Vector3();
    const tmpTarget = new T.Vector3();
    const raycaster = new T.Raycaster();
    const dirVec = new T.Vector3();
    let camInit = false;
    let collideTimer = 0;
    let collided = new T.Vector3();

    function computeDesired() {
      const dist = cfg.camera.walkDistance;
      const pitch = state.camPitch;
      const horiz = Math.cos(pitch) * dist;
      tmpTarget.set(pos.x, P.eye * 0.9 + state.height, pos.z);
      desired.set(
        tmpTarget.x - Math.sin(state.camYaw) * horiz,
        tmpTarget.y + Math.sin(pitch) * dist + 0.1,
        tmpTarget.z - Math.cos(state.camYaw) * horiz
      );
      if (desired.y < 0.36) desired.y = 0.36;
    }

    function cameraCollide() {
      const list = ctx.staticMeshes;
      collided.copy(desired);
      if (!list || !list.length) return collided;
      dirVec.copy(desired).sub(tmpTarget);
      const dist = dirVec.length();
      if (dist < 0.05) return collided;
      dirVec.multiplyScalar(1 / dist);
      raycaster.set(tmpTarget, dirVec);
      raycaster.far = dist;
      raycaster.near = 0.05;
      const hits = raycaster.intersectObjects(list, false);
      if (hits.length) {
        const d = Math.max(0.42, hits[0].distance - 0.22);
        collided.copy(tmpTarget).addScaledVector(dirVec, d);
      }
      if (collided.y < 0.34) collided.y = 0.34;
      return collided;
    }

    state.look = function (dx, dy) {
      state.camYaw -= dx * 0.0031;
      state.camPitch += dy * 0.0026;
      state.camPitch = Math.max(-0.28, Math.min(1.1, state.camPitch));
      state.lastLook = performance.now() / 1000;
    };

    state.update = function (dt, move) {
      const f = move.f || 0;
      const s = move.s || 0;
      let mag = Math.sqrt(f * f + s * s);
      if (mag > 1) { mag = 1; }
      const speedMax = (move.run ? P.run : P.walk) * (state.firstPerson ? 1.05 : 1);
      const targetSpeed = mag * speedMax;
      const accel = targetSpeed > state.speed ? 14 : 18;
      state.speed += (targetSpeed - state.speed) * Math.min(1, dt * accel);
      if (state.speed < 0.01) state.speed = 0;

      if (mag > 0.02) {
        const fx = Math.sin(state.camYaw), fz = Math.cos(state.camYaw);
        const rx = -fz, rz = fx;
        let dx = fx * f + rx * s;
        let dz = fz * f + rz * s;
        const dl = Math.sqrt(dx * dx + dz * dz) || 1;
        dx /= dl; dz /= dl;
        const step = state.speed * dt;
        pos.x += dx * step;
        pos.z += dz * step;
        DS3D.resolveCircle(ctx, pos, state.radius);
        const wantedYaw = state.firstPerson ? state.camYaw : Math.atan2(dx, dz);
        const diff = limitAngle(wantedYaw - state.yaw);
        state.yaw += diff * Math.min(1, dt * P.turn * (state.firstPerson ? 2 : 1));
      }

      // walk cycle
      const moving = state.speed > 0.12;
      const running = state.speed > P.walk + 0.35;
      if (char.isModel) {
        if (char.mixer) {
          const want = !moving ? (char.actions.idle ? 'idle' : 'walk') : (running && char.actions.run ? 'run' : 'walk');
          char.play(want, 0.18);
          if (char.actions.walk) {
            char.actions.walk.setEffectiveTimeScale(moving ? Math.max(0.85, Math.min(1.6, state.speed / 1.9)) : 0.001);
          }
          if (char.actions.run) {
            char.actions.run.setEffectiveTimeScale(Math.max(0.9, Math.min(1.6, state.speed / 3.4)));
          }
          if (!moving && !char.actions.idle && char.actions.walk) {
            char.actions.walk.time = 0;
            char.actions.walk.paused = true;
          } else if (char.actions.walk) {
            char.actions.walk.paused = false;
          }
          char.mixer.update(dt);
        } else {
          // Static chibi avatar: a light hop + side-to-side waddle.
          const rate = moving ? 7.5 + state.speed * 1.7 : 2.0;
          state.walkPhase += dt * rate;
          const amp = moving ? Math.min(1, state.speed / P.walk) * (running ? 1 : 0.62) : 0;
          const targetY = moving ? Math.abs(Math.sin(state.walkPhase)) * 0.04 * amp : Math.sin(performance.now() / 1000 * 1.7) * 0.006;
          const targetRoll = Math.sin(state.walkPhase) * 0.055 * amp;
          const targetLean = -0.035 * Math.min(1, state.speed / P.run);
          char.model.position.y += (targetY - char.model.position.y) * Math.min(1, dt * 16);
          char.model.rotation.z += (targetRoll - char.model.rotation.z) * Math.min(1, dt * 12);
          char.model.rotation.x += (targetLean - char.model.rotation.x) * Math.min(1, dt * 8);
        }
        state.bob = 0;
      } else {
        const rate = moving ? 4.2 + state.speed * 0.9 : 6;
        state.walkPhase += dt * rate;
        const amp = moving ? Math.min(1, state.speed / P.walk) * (state.speed > P.walk + 0.4 ? 0.9 : 0.68) : 0;
        const targetAmp = amp;
        char.legL.rotation.x += (Math.sin(state.walkPhase) * targetAmp - char.legL.rotation.x) * Math.min(1, dt * 14);
        char.legR.rotation.x += (-Math.sin(state.walkPhase) * targetAmp - char.legR.rotation.x) * Math.min(1, dt * 14);
        char.armL.rotation.x += (-Math.sin(state.walkPhase) * targetAmp * 0.8 - char.armL.rotation.x) * Math.min(1, dt * 14);
        char.armR.rotation.x += (Math.sin(state.walkPhase) * targetAmp * 0.8 - char.armR.rotation.x) * Math.min(1, dt * 14);
        state.bob = Math.abs(Math.sin(state.walkPhase)) * 0.035 * targetAmp;
      }
      group.position.set(pos.x, state.height + state.bob, pos.z);
      group.rotation.y = state.yaw;
      char.shadow.material.opacity = 1;
      group.visible = state.visible && !state.firstPerson;

      if (state.firstPerson) {
        camera.position.set(pos.x, P.eye + state.height + state.bob * 0.4, pos.z);
        const cp = Math.cos(state.camPitch), sp = Math.sin(state.camPitch);
        camera.lookAt(
          pos.x + Math.sin(state.camYaw) * cp * 4,
          P.eye + state.height - sp * 4,
          pos.z + Math.cos(state.camYaw) * cp * 4
        );
        return;
      }

      computeDesired();
      collideTimer -= dt;
      if (!camInit) {
        collided.copy(desired);
        camPos.copy(desired);
        camInit = true;
      } else if (collideTimer <= 0) {
        cameraCollide();
        collideTimer = 0.09;
      }
      const k = 1 - Math.exp(-dt * 9);
      camPos.lerp(collided, k);
      camera.position.copy(camPos);
      camTarget.set(pos.x, P.eye * 0.9 + state.height + 0.06, pos.z);
      camera.lookAt(camTarget);
    };

    state.teleport = function (x, z, yaw) {
      pos.set(x, 0, z);
      state.height = 0;
      state.speed = 0;
      if (yaw !== undefined && yaw !== null) {
        state.yaw = yaw;
        state.camYaw = yaw;
      }
      state.update(0.016, { f: 0, s: 0 });
      camInit = false;
    };

    state.setFirstPerson = function (on) {
      state.firstPerson = !!on;
      camInit = false;
    };

    state.snapCamera = function () {
      camInit = false;
    };

    state.distanceTo = function (x, z) {
      const dx = pos.x - x, dz = pos.z - z;
      return Math.sqrt(dx * dx + dz * dz);
    };

    group.position.set(pos.x, 0, pos.z);
    group.rotation.y = state.yaw;
    return state;
  };
})();
