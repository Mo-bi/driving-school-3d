/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;
  const V = cfg.car;

  // ------------------------------------------------------------------
  // Web Audio: engine, skid, door chime, horn. Created on first gesture.
  // ------------------------------------------------------------------
  function createAudio() {
    let ctx = null;
    let master = null;
    let engine = null;
    let skid = null;
    let muted = false;
    let meows = [];
    let meowLoading = false;
    let lastMeow = -1;

    function loadMeows() {
      if (meowLoading || meows.length || !ctx) return;
      meowLoading = true;
      ['assets/audio/meow1.mp3', 'assets/audio/meow2.mp3', 'assets/audio/meow3.mp3'].forEach(function (url) {
        fetch(url, { cache: 'force-cache' }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.arrayBuffer();
        }).then(function (buf) {
          return new Promise(function (resolve, reject) {
            ctx.decodeAudioData(buf, resolve, reject);
          });
        }).then(function (decoded) {
          meows.push(decoded);
        }).catch(function () {});
      });
    }

    function ensure() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : cfg.audio.master;
      master.connect(ctx.destination);

      // engine: sawtooth + triangle sub through a lowpass
      const g = ctx.createGain();
      g.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 480;
      filter.Q.value = 3.5;
      const saw = ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.value = 54;
      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.frequency.value = 27;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.55;
      saw.connect(filter);
      sub.connect(subGain);
      subGain.connect(filter);
      filter.connect(g);
      g.connect(master);
      saw.start();
      sub.start();
      engine = { gain: g, filter: filter, saw: saw, sub: sub, on: false };

      // skid noise
      const len = Math.floor(ctx.sampleRate * 1.0);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + (Math.random() * 2 - 1)) * 0.5;
        data[i] = last * 2.4;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1050;
      bp.Q.value = 0.9;
      const sg = ctx.createGain();
      sg.gain.value = 0;
      src.connect(bp);
      bp.connect(sg);
      sg.connect(master);
      src.start();
      skid = { gain: sg };
      // 猫咪已停用：不再预载喵叫音频。恢复猫咪时会由 meow() 按需加载。
      // loadMeows();
      return ctx;
    }

    function setEngine(speedNorm, throttle, on) {
      if (!ctx || !engine) return;
      const now = ctx.currentTime;
      const target = on ? 0.05 + speedNorm * 0.1 + Math.max(0, throttle) * 0.035 : 0;
      engine.gain.gain.setTargetAtTime(target, now, 0.09);
      const f = 50 + speedNorm * 118 + Math.max(0, throttle) * 14 + (throttle < 0 ? 16 : 0);
      engine.saw.frequency.setTargetAtTime(f, now, 0.07);
      engine.sub.frequency.setTargetAtTime(f * 0.5, now, 0.07);
      engine.filter.frequency.setTargetAtTime(420 + speedNorm * 980 + Math.max(0, throttle) * 180, now, 0.12);
    }

    function setSkid(amount) {
      if (!ctx || !skid) return;
      skid.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, amount)) * 0.085, ctx.currentTime, 0.06);
    }

    function chime(up) {
      if (!ensure() || muted) return;
      const now = ctx.currentTime;
      const notes = up ? [784, 1046] : [1046, 784];
      notes.forEach(function (f, i) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0, now + i * 0.09);
        g.gain.linearRampToValueAtTime(0.16, now + i * 0.09 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.24);
        o.connect(g);
        g.connect(master);
        o.start(now + i * 0.09);
        o.stop(now + i * 0.09 + 0.28);
      });
    }

    function coin() {
      if (!ensure() || muted) return;
      const now = ctx.currentTime;
      const notes = [1046, 1318, 1568, 2093];
      notes.forEach(function (f, i) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = i === 3 ? 'sine' : 'triangle';
        o.frequency.value = f;
        const t = now + i * 0.055;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(i === 3 ? 0.055 : 0.1, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.connect(g);
        g.connect(master);
        o.start(t);
        o.stop(t + 0.32);
      });
    }

    // Real recorded meows (Wikimedia Commons, see assets/models/CREDITS.md).
    // Fall back to a synthesized chirp only until the clips are decoded.
    function synthMeow() {
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 950;
      f.Q.value = 2.4;
      const g = ctx.createGain();
      const up = 0.9 + Math.random() * 0.25;
      o.frequency.setValueAtTime(470 * up, now);
      o.frequency.linearRampToValueAtTime(780 * up, now + 0.13);
      o.frequency.linearRampToValueAtTime(690 * up, now + 0.3);
      o.frequency.linearRampToValueAtTime(380 * up, now + 0.52);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.055);
      g.gain.setValueAtTime(0.075, now + 0.26);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      o.connect(f);
      f.connect(g);
      g.connect(master);
      o.start(now);
      o.stop(now + 0.58);
    }

    function meow() {
      if (!ensure() || muted) return;
      loadMeows();
      if (!meows.length) {
        synthMeow();
        return;
      }
      let pick = Math.floor(Math.random() * meows.length);
      if (meows.length > 1 && pick === lastMeow) pick = (pick + 1) % meows.length;
      lastMeow = pick;
      const src = ctx.createBufferSource();
      src.buffer = meows[pick];
      src.playbackRate.value = 0.94 + Math.random() * 0.14;
      const g = ctx.createGain();
      g.gain.value = 0.4 + Math.random() * 0.12;
      src.connect(g);
      g.connect(master);
      src.start();
    }

    function horn() {
      if (!ensure() || muted) return;
      const now = ctx.currentTime;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.02);
      g.gain.setTargetAtTime(0.0001, now + 0.34, 0.04);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1800;
      [392, 494].forEach(function (hz) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = hz;
        o.connect(f);
        o.start(now);
        o.stop(now + 0.5);
      });
      f.connect(g);
      g.connect(master);
    }

    function setMuted(m) {
      muted = !!m;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : cfg.audio.master, ctx.currentTime, 0.05);
    }

    return {
      ensure: ensure,
      setEngine: setEngine,
      setSkid: setSkid,
      chime: chime,
      coin: coin,
      meow: meow,
      horn: horn,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      get ready() { return !!ctx; },
      get catSounds() { return meows.length; }
    };
  }

  DS3D.audio = createAudio();

  // ------------------------------------------------------------------
  // Vehicle
  // ------------------------------------------------------------------
  DS3D.createVehicle = function (scene, ctx, camera, car, carCollider, player) {
    const group = car.group;
    group.rotation.order = 'YXZ';

    const pos = new T.Vector3().copy(group.position);
    const state = {
      active: false,
      pos: pos,
      yaw: cfg.carStart.yaw,
      vx: 0, vz: 0, vLong: 0, vLat: 0,
      steer: 0,
      speedKmh: 0,
      wheelsAngle: 0,
      handbrake: false,
      cameraIndex: 0,
      modeLabel: '近景追尾',
      car: car,
      carCollider: carCollider
    };
    state.yaw = group.rotation.y;

    const modes = [
      { key: 'near', label: '近景追尾', data: cfg.camera.driveNear },
      { key: 'far', label: '远景追尾', data: cfg.camera.driveFar },
      { key: 'hood', label: '车头视角', data: cfg.camera.hood }
    ];

    const camPos = new T.Vector3();
    const desired = new T.Vector3();
    const lookAt = new T.Vector3();
    const lookSmooth = new T.Vector3(pos.x, 1.2, pos.z);
    const ray = new T.Raycaster();
    const rayDir = new T.Vector3();
    const from = new T.Vector3();
    let camSnap = true;
    let collideTimer = 0;
    let collideResult = new T.Vector3();
    let lastLong = 0;

    state.modeLabel = modes[0].label;

    function baseFov(mode) {
      return mode.data.fov;
    }

    function cycleCamera() {
      state.cameraIndex = (state.cameraIndex + 1) % modes.length;
      state.modeLabel = modes[state.cameraIndex].label;
      camSnap = true;
      return state.modeLabel;
    }

    state.cycleCamera = cycleCamera;

    function updateCollider() {
      carCollider.minX = pos.x - 1.25;
      carCollider.maxX = pos.x + 1.25;
      carCollider.minZ = pos.z - 2.3;
      carCollider.maxZ = pos.z + 2.3;
    }

    function placeCamera(dt, speedNorm) {
      const mode = modes[state.cameraIndex];
      const d = mode.data;
      const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);

      if (mode.key === 'hood') {
        desired.set(pos.x + fx * 1.08, 1.4, pos.z + fz * 1.08);
        lookAt.set(pos.x + fx * d.lead, 1.15, pos.z + fz * d.lead);
        camera.position.lerp(desired, 1 - Math.exp(-dt * 18));
        lookSmooth.lerp(lookAt, 1 - Math.exp(-dt * 14));
        camera.lookAt(lookSmooth);
        camera.fov += (d.fov + speedNorm * 9 - camera.fov) * Math.min(1, dt * 5);
        camera.updateProjectionMatrix();
        return;
      }

      desired.set(pos.x - fx * d.back, d.height + speedNorm * 0.2, pos.z - fz * d.back);
      const ahead = d.lead * (0.82 + speedNorm * 0.2);
      lookAt.set(pos.x + fx * ahead, 1.15, pos.z + fz * ahead);

      if (desired.y < 0.5) desired.y = 0.5;
      if (!camSnap && ctx.staticMeshes && ctx.staticMeshes.length) {
        collideTimer -= dt;
        if (collideTimer <= 0) {
          from.set(pos.x, 1.25, pos.z);
          rayDir.copy(desired).sub(from);
          const dist = rayDir.length();
          if (dist > 0.1) {
            rayDir.multiplyScalar(1 / dist);
            ray.set(from, rayDir);
            ray.near = 0.05;
            ray.far = dist;
            const hits = ray.intersectObjects(ctx.staticMeshes, false);
            if (hits.length) {
              const dd = Math.max(1.4, hits[0].distance - 0.3);
              desired.copy(from).addScaledVector(rayDir, dd);
              if (desired.y < 0.5) desired.y = 0.5;
            }
          }
          collideResult.copy(desired);
          collideTimer = 0.1;
        } else {
          desired.copy(collideResult);
        }
      } else {
        collideResult.copy(desired);
      }

      if (camSnap) {
        camPos.copy(desired);
        lookSmooth.copy(lookAt);
        camSnap = false;
      } else {
        camPos.lerp(desired, 1 - Math.exp(-dt * 7));
        lookSmooth.lerp(lookAt, 1 - Math.exp(-dt * 9));
      }
      camera.position.copy(camPos);
      camera.lookAt(lookSmooth);
      const targetFov = baseFov(mode) + speedNorm * 8;
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
    }

    state.enter = function () {
      if (state.active) return;
      state.active = true;
      state.vx = 0; state.vz = 0; state.vLong = 0; state.vLat = 0;
      state.steer = 0;
      carCollider.enabled = false;
      player.group.visible = false;
      camSnap = true;
      DS3D.audio.ensure();
      DS3D.audio.chime(true);
    };

    state.exit = function () {
      if (!state.active) return;
      state.active = false;
      DS3D.audio.setEngine(0, 0, false);
      DS3D.audio.setSkid(0);
      DS3D.audio.chime(false);
      updateCollider();
      carCollider.enabled = false;
      // stand on whichever side is free
      const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
      const rx = -Math.cos(state.yaw), rz = Math.sin(state.yaw);
      const spots = [
        [pos.x + rx * 2.05, pos.z + rz * 2.05],
        [pos.x - rx * 2.05, pos.z - rz * 2.05],
        [pos.x - fx * 3.2, pos.z - fz * 3.2],
        [pos.x + fx * 3.2, pos.z + fz * 3.2]
      ];
      let best = null;
      for (let i = 0; i < spots.length; i++) {
        const p = new T.Vector3(spots[i][0], 0, spots[i][1]);
        DS3D.resolveCircle(ctx, p, cfg.player.radius);
        const moved = Math.hypot(p.x - spots[i][0], p.z - spots[i][1]);
        if (!best || moved < best.moved) best = { x: p.x, z: p.z, moved: moved };
        if (moved < 0.05) break;
      }
      const faceYaw = Math.atan2(pos.x - best.x, pos.z - best.z);
      player.teleport(best.x, best.z, faceYaw);
      player.group.visible = true;
      updateCollider();
      carCollider.enabled = true;
    };

    state.update = function (dt, input) {
      if (!state.active) return;
      const throttle = input.throttle || 0;
      const steerIn = input.steer || 0;
      const handbrake = !!input.handbrake;

      state.steer += (steerIn - state.steer) * Math.min(1, dt * V.steerResponse);

      // decompose velocity on the *new* heading
      const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
      const rx = -fz, rz = fx;
      state.vLong = state.vx * fx + state.vz * fz;
      state.vLat = state.vx * rx + state.vz * rz;

      // longitudinal forces
      if (throttle > 0.01) {
        if (state.vLong < -0.3) {
          state.vLong = Math.min(0, state.vLong + V.brake * dt);
        } else {
          const fade = 1 - Math.max(0, state.vLong) / V.topSpeed * 0.82;
          state.vLong += V.accel * throttle * Math.max(0.18, fade) * dt;
        }
      } else if (throttle < -0.01) {
        if (state.vLong > 0.35) {
          state.vLong = Math.max(0, state.vLong - V.brake * dt);
        } else {
          const fade = 1 - Math.max(0, -state.vLong) / V.reverseTop * 0.85;
          state.vLong -= V.reverseAccel * Math.max(0.2, fade) * dt;
        }
      }

      if (handbrake) {
        state.vLong *= Math.exp(-2.7 * dt);
      }
      // rolling resistance + aero drag
      state.vLong *= Math.exp(-V.drag * 0.42 * dt);
      if (Math.abs(state.vLong) < 0.05) state.vLong = 0;
      state.vLong = Math.max(-V.reverseTop, Math.min(V.topSpeed, state.vLong));

      // steering: turn rate falls with speed, inverts in reverse
      const absV = Math.abs(state.vLong);
      const speedFactor = Math.min(1, absV / 2.0) * (1 - Math.min(0.52, (absV / V.topSpeed) * 0.5));
      const dir = state.vLong >= 0 ? 1 : -1;
      state.yaw += state.steer * V.steerRate * speedFactor * dir * dt;
      // keep yaw bounded
      if (state.yaw > Math.PI * 4 || state.yaw < -Math.PI * 4) {
        state.yaw = state.yaw % (Math.PI * 2);
      }

      // lateral grip (drops on handbrake for a little drift)
      const grip = V.grip * (handbrake ? 0.16 : 1);
      state.vLat *= Math.exp(-grip * dt);

      // recompose using the updated heading
      const fx2 = Math.sin(state.yaw), fz2 = Math.cos(state.yaw);
      const rx2 = -fz2, rz2 = fx2;
      state.vx = fx2 * state.vLong + rx2 * state.vLat;
      state.vz = fz2 * state.vLong + rz2 * state.vLat;

      const expX = pos.x + state.vx * dt;
      const expZ = pos.z + state.vz * dt;
      pos.x = expX;
      pos.z = expZ;
      DS3D.resolveCircle(ctx, pos, V.radius);
      // Keep the car inside the ring-track apron. The old rectangular lot
      // bounds cut through the track (x ±12.9, z ≥ 4.85), which felt like an
      // invisible wall while still on the asphalt, so follow the ring instead.
      const TRK = cfg.track;
      const limitX = TRK.outer + 1.3;
      const limitZ0 = Math.max(cfg.walk.z0 - 0.2, TRK.z - TRK.outer + 1.3);
      const limitZ1 = Math.min(cfg.walk.z1 - 0.3, TRK.z + TRK.outer + 0.9);
      pos.x = Math.max(-limitX, Math.min(limitX, pos.x));
      pos.z = Math.max(limitZ0, Math.min(limitZ1, pos.z));
      if (Math.abs(pos.x - expX) > 0.0008 || Math.abs(pos.z - expZ) > 0.0008) {
        state.vLong *= 0.18;
        state.vLat *= 0.18;
        state.vx *= 0.18;
        state.vz *= 0.18;
      }

      // visual body
      group.position.set(pos.x, 0, pos.z);
      group.rotation.y = state.yaw;
      const longAccel = (state.vLong - lastLong) / Math.max(0.001, dt);
      lastLong = state.vLong;
      const targetPitch = Math.max(-0.05, Math.min(0.05, -longAccel * 0.005));
      const targetRoll = Math.max(-0.075, Math.min(0.075, -state.steer * Math.min(1, absV / 7) * 0.07));
      group.rotation.x += (targetPitch - group.rotation.x) * Math.min(1, dt * 8);
      group.rotation.z += (targetRoll - group.rotation.z) * Math.min(1, dt * 8);

      // wheels
      state.wheelsAngle += state.vLong * dt / 0.32;
      for (let i = 0; i < car.wheels.length; i++) {
        car.wheels[i].spin.rotation.x = state.wheelsAngle;
      }
      const steerVisual = state.steer * 0.42;
      for (let i = 0; i < car.steerGroups.length; i++) {
        car.steerGroups[i].rotation.y = steerVisual;
      }

      state.speedKmh = Math.abs(state.vLong) * 3.6;
      const speedNorm = Math.min(1, absV / V.topSpeed);

      // audio
      DS3D.audio.setEngine(speedNorm, throttle, true);
      const slip = Math.abs(state.vLat);
      const skidAmt = handbrake && absV > 2.4 ? Math.min(1, absV / 7) : Math.max(0, Math.min(1, (slip - 1.6) / 2.6));
      DS3D.audio.setSkid(skidAmt);

      placeCamera(dt, speedNorm);
    };

    state.snapCamera = function () { camSnap = true; };

    state.reset = function (x, z, yaw) {
      pos.set(x, 0, z);
      state.yaw = yaw;
      state.vx = 0; state.vz = 0; state.vLong = 0; state.vLat = 0;
      state.steer = 0;
      group.position.set(x, 0, z);
      group.rotation.set(0, yaw, 0);
      updateCollider();
    };

    state.updateCollider = updateCollider;
    state.modes = modes;

    updateCollider();
    return state;
  };
})();
