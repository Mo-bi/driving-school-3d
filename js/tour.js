/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;
  const tourCfg = cfg.tour;

  DS3D.createTour = function (camera) {
    const posCurve = new T.CatmullRomCurve3(
      tourCfg.points.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }),
      true,
      'centripetal',
      0.5
    );
    const lookCurve = new T.CatmullRomCurve3(
      tourCfg.targets.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }),
      true,
      'centripetal',
      0.5
    );

    const state = {
      active: false,
      phase: 0,
      paused: false,
      speed: 1
    };

    const pos = new T.Vector3();
    const look = new T.Vector3();

    state.start = function (fromPhase) {
      state.active = true;
      state.paused = false;
      if (typeof fromPhase === 'number') state.phase = fromPhase % 1;
      camera.fov = 56;
      camera.updateProjectionMatrix();
    };

    state.stop = function () {
      state.active = false;
      state.paused = false;
    };

    state.togglePause = function (on) {
      state.paused = on === undefined ? !state.paused : !!on;
      return state.paused;
    };

    state.update = function (dt) {
      if (!state.active) return false;
      if (!state.paused) {
        state.phase += (dt / tourCfg.duration) * state.speed;
        if (state.phase >= 1) state.phase -= 1;
      }
      const t = state.phase;
      posCurve.getPointAt(t, pos);
      lookCurve.getPointAt(t, look);
      camera.position.copy(pos);
      camera.lookAt(look);
      if (Math.abs(camera.fov - 56) > 0.05) {
        camera.fov += (56 - camera.fov) * Math.min(1, dt * 4);
        camera.updateProjectionMatrix();
      }
      return true;
    };

    return state;
  };
})();
