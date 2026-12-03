/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;

  DS3D.createCore = function (canvas) {
    const renderer = new T.WebGLRenderer({
      canvas: canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false
    });
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.NoToneMapping;
    renderer.shadowMap.enabled = false;
    renderer.debug.checkShaderErrors = false;

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    const isWebGL2 = renderer.capabilities.isWebGL2;
    const software = /swiftshader|llvmpipe|software|microsoft basic|basic render/i.test(gpu);
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const small = Math.min(window.innerWidth, window.innerHeight) < 720;

    const scene = new T.Scene();
    scene.background = new T.Color('#e8b394');
    scene.fog = new T.Fog('#dfae94', 34, 105);

    const camera = new T.PerspectiveCamera(58, 1, 0.08, 180);
    camera.position.set(6, 3.2, 13);

    // Late-afternoon sunset palette: warm low sun, cool blue-violet sky bounce.
    const hemi = new T.HemisphereLight('#ffd2b8', '#7d6a63', 1.02);
    scene.add(hemi);
    const ambient = new T.AmbientLight('#ffd9c0', 0.2);
    scene.add(ambient);
    const sun = new T.DirectionalLight('#ffb26b', 1.45);
    sun.position.set(-26, 9, -34);
    scene.add(sun);
    const fill = new T.DirectionalLight('#8ea8e0', 0.5);
    fill.position.set(18, 10, 20);
    scene.add(fill);

    const url = new URLSearchParams(location.search);
    const forced = url.get('quality');
    const tierName0 = forced && cfg.quality[forced] ? forced : null;
    const intelLike = /intel|hd graphics|mesa|adreno|mali|powervr|iris/i.test(gpu);
    let tierName = 'balanced';
    if (tierName0) tierName = tierName0;
    else if (software) tierName = 'low';
    else if (intelLike) tierName = 'low';
    else if (coarse || small) tierName = 'balanced';
    else tierName = 'high';
    // Intel HD / old integrated GPUs stay on the low tier: auto-promoting them
    // to 'balanced' keeps swapping resolution and reads as screen flicker.
    // The quality button can still pick a higher tier manually.
    const maxTier = software ? 'low' : (intelLike ? 'low' : 'high');

    const quality = {
      tier: tierName,
      profile: cfg.quality[tierName],
      resolution: 1,
      width: 2,
      height: 2,
      ratio: 1,
      fps: 0,
      ms: 0,
      frames: 0,
      elapsed: 0,
      warmup: 1.2,
      slow: 0,
      fast: 0,
      tierOrder: ['low', 'balanced', 'high'],
      maxTier: maxTier,
      dirty: true,
      lastChange: 0,
      software: software,
      gpu: gpu,
      webgl2: isWebGL2
    };

    function applyResolution() {
      const w = Math.max(2, Math.round(canvas.clientWidth || window.innerWidth));
      const h = Math.max(2, Math.round(canvas.clientHeight || window.innerHeight));
      const p = cfg.quality[quality.tier];
      const budget = Math.sqrt(p.pixels / Math.max(1, w * h));
      const dpr = Math.min(window.devicePixelRatio || 1, p.ratio, budget * Math.min(1, quality.resolution));
      const ratio = Math.max(0.42, Math.min(2.2, dpr));
      quality.width = w;
      quality.height = h;
      quality.ratio = ratio;
      quality.profile = p;
      renderer.setDrawingBufferSize(w, h, ratio);
      quality.dirty = false;
      window.dispatchEvent(new CustomEvent('ds3d-resize', { detail: { w: w, h: h } }));
    }

    function setTier(next, manual) {
      if (!cfg.quality[next] || next === quality.tier) return;
      const from = quality.tierOrder.indexOf(quality.tier);
      const to = quality.tierOrder.indexOf(next);
      if (!manual && Math.abs(to - from) > 1) return;
      if (!manual && to > quality.tierOrder.indexOf(quality.maxTier)) return;
      quality.tier = next;
      quality.profile = cfg.quality[next];
      quality.resolution = 1;
      quality.slow = 0;
      quality.fast = 0;
      quality.warmup = 0.9;
      quality.lastChange = performance.now();
      applyResolution();
      window.dispatchEvent(new CustomEvent('ds3d-quality', { detail: quality.tier }));
    }

    function lowerTier() {
      const i = quality.tierOrder.indexOf(quality.tier);
      if (i <= 0) return false;
      setTier(quality.tierOrder[i - 1]);
      return true;
    }

    function raiseTier() {
      const i = quality.tierOrder.indexOf(quality.tier);
      if (i >= quality.tierOrder.length - 1) return false;
      if (i + 1 > quality.tierOrder.indexOf(quality.maxTier)) return false;
      setTier(quality.tierOrder[i + 1]);
      return true;
    }

    function sample(dt, stats) {
      if (!(dt > 0)) return;
      quality.frames++;
      quality.elapsed += Math.min(dt, 0.5);
      if (quality.warmup > 0) {
        quality.warmup -= dt;
        return;
      }
      if (quality.elapsed < 1.4) return;
      const fps = quality.frames / quality.elapsed;
      quality.fps = fps;
      quality.ms = 1000 / Math.max(0.001, fps);
      quality.frames = 0;
      quality.elapsed = 0;
      const now = performance.now();
      if (now - quality.lastChange < 4000) return;

      if (stats) {
        quality.calls = stats.calls;
        quality.tris = stats.triangles;
      }

      if (fps < 24) {
        quality.slow++;
        quality.fast = 0;
        if (quality.slow >= 2 && lowerTier()) {
          quality.slow = 0;
          window.dispatchEvent(new CustomEvent('ds3d-toast', { detail: '帧率偏低，已降低画质' }));
          return;
        }
        if (quality.resolution > 0.72) {
          quality.resolution = Math.max(0.72, quality.resolution - 0.1);
          applyResolution();
        }
      } else if (fps > 52) {
        quality.fast++;
        quality.slow = 0;
        if (quality.tier === 'low') {
          // Keep the low tier's render resolution fixed: repeatedly sharpening
          // and softening the picture every few seconds looks like flicker.
          quality.fast = 0;
          return;
        }
        if (quality.fast >= 4) {
          quality.fast = 0;
          if (quality.resolution < 0.99) {
            quality.resolution = Math.min(1, quality.resolution + 0.08);
            applyResolution();
          } else if (raiseTier()) {
            window.dispatchEvent(new CustomEvent('ds3d-toast', { detail: '性能良好，已提升画质' }));
          }
        }
      } else {
        quality.slow = 0;
        quality.fast = 0;
      }
    }

    let resizeTimer = 0;
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(applyResolution, 80);
    }
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(onResize);
      ro.observe(canvas);
    }

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('ds3d-context-lost'));
    });
    canvas.addEventListener('webglcontextrestored', function () {
      applyResolution();
      window.dispatchEvent(new CustomEvent('ds3d-context-restored'));
    });

    applyResolution();

    return {
      renderer: renderer,
      scene: scene,
      camera: camera,
      lights: { hemi: hemi, sun: sun, fill: fill },
      quality: quality,
      gpu: gpu,
      webgl2: isWebGL2,
      software: software,
      applyResolution: applyResolution,
      setTier: setTier,
      sample: sample,
      render: function () {
        renderer.render(scene, camera);
      },
      info: function () {
        return renderer.info.render;
      }
    };
  };
})();
