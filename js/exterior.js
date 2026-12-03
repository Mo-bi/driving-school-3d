/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;
  const C = cfg.colors;
  const lot = cfg.lot;

  function groundLabel(scene, text, w, h, x, z) {
    const { c, x: g } = DS3D.signage.canvas(512, 128);
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.font = '900 64px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 66);
    const t = DS3D.signage.tex(c);
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.PI;
    m.position.set(x, 0.024, z);
    m.renderOrder = 1;
    scene.add(m);
  }

  function buildCar(scene, color, dark) {
    const group = new T.Group();
    scene.add(group);
    const paint = DS3D.litMaterial();
    const b = new DS3D.Batch(paint);
    const bodyColor = color || C.carOrange;
    const shadeColor = dark || '#c3841f';

    // body (forward = +Z)
    b.box(1.78, 0.46, 4.15, 0, 0.62, 0, bodyColor);
    b.box(1.7, 0.26, 3.85, 0, 0.28, -0.02, '#a86f1b');
    b.box(1.7, 0.18, 1.2, 0, 0.94, 1.32, shadeColor);
    b.box(1.7, 0.16, 0.95, 0, 0.93, -1.46, shadeColor);
    // cabin
    b.box(1.58, 0.56, 1.95, 0, 1.2, -0.12, '#2c3a46');
    b.box(1.62, 0.08, 1.72, 0, 1.5, -0.18, bodyColor);
    b.box(1.52, 0.06, 1.5, 0, 1.54, -0.18, shadeColor);
    // pillars
    b.box(0.07, 0.56, 0.07, -0.76, 1.2, 0.82, shadeColor);
    b.box(0.07, 0.56, 0.07, 0.76, 1.2, 0.82, shadeColor);
    b.box(0.07, 0.56, 0.07, -0.76, 1.2, -1.06, shadeColor);
    b.box(0.07, 0.56, 0.07, 0.76, 1.2, -1.06, shadeColor);
    // livery stripe
    b.box(1.81, 0.14, 2.6, 0, 0.62, -0.1, C.carRed);
    b.box(1.82, 0.05, 2.6, 0, 0.47, -0.1, '#f6c14b');
    // bumpers
    b.box(1.84, 0.18, 0.18, 0, 0.45, 2.1, '#2b2f34');
    b.box(1.84, 0.18, 0.18, 0, 0.45, -2.1, '#2b2f34');
    // lights
    b.box(0.34, 0.14, 0.06, -0.58, 0.83, 2.11, '#fff4cf');
    b.box(0.34, 0.14, 0.06, 0.58, 0.83, 2.11, '#fff4cf');
    b.box(0.3, 0.12, 0.06, -0.6, 0.8, -2.11, '#e04a36');
    b.box(0.3, 0.12, 0.06, 0.6, 0.8, -2.11, '#e04a36');
    // mirrors
    b.box(0.16, 0.1, 0.1, -0.95, 1.18, 0.72, '#2c3a46');
    b.box(0.16, 0.1, 0.1, 0.95, 1.18, 0.72, '#2c3a46');
    // roof sign base
    b.box(0.94, 0.05, 0.32, 0, 1.57, -0.2, '#e9e5d8');
    b.box(0.9, 0.22, 0.06, 0, 1.7, -0.36, '#f4f1e8');
    b.box(0.9, 0.22, 0.06, 0, 1.7, -0.04, '#f4f1e8');
    // wheels arches
    b.box(0.12, 0.16, 0.78, -0.9, 0.52, 1.32, '#24282d');
    b.box(0.12, 0.16, 0.78, 0.9, 0.52, 1.32, '#24282d');
    b.box(0.12, 0.16, 0.78, -0.9, 0.52, -1.32, '#24282d');
    b.box(0.12, 0.16, 0.78, 0.9, 0.52, -1.32, '#24282d');

    const body = b.build(group);
    body.matrixAutoUpdate = false;
    body.updateMatrix();

    // windows (slightly inset, dark glass)
    const glassMat = new T.MeshBasicMaterial({ color: '#23394a', transparent: true, opacity: 0.86, depthWrite: false });
    const wf = new T.Mesh(new T.PlaneGeometry(1.42, 0.44), glassMat);
    wf.position.set(0, 1.22, 0.85);
    wf.rotation.x = -0.18;
    group.add(wf);
    const wb = new T.Mesh(new T.PlaneGeometry(1.36, 0.42), glassMat);
    wb.position.set(0, 1.22, -1.08);
    wb.rotation.y = Math.PI;
    wb.rotation.x = 0.16;
    group.add(wb);
    for (const side of [-1, 1]) {
      const ws = new T.Mesh(new T.PlaneGeometry(1.42, 0.44), glassMat);
      ws.position.set(side * 0.795, 1.22, -0.1);
      ws.rotation.y = side * Math.PI / 2;
      group.add(ws);
    }

    // roof coach signs
    const coachTex = DS3D.signage.coachSign();
    const signMat = new T.MeshBasicMaterial({ map: coachTex });
    const sf = new T.Mesh(new T.PlaneGeometry(0.84, 0.22), signMat);
    sf.position.set(0, 1.7, -0.395);
    sf.rotation.y = Math.PI;
    group.add(sf);
    const sb = new T.Mesh(new T.PlaneGeometry(0.84, 0.22), signMat);
    sb.position.set(0, 1.7, -0.005);
    group.add(sb);

    // wheels
    const wheels = [];
    const steerGroups = [];
    const tireMat = new T.MeshLambertMaterial({ color: C.tire });
    const hubMat = new T.MeshLambertMaterial({ color: '#9aa0a6' });
    const tireGeo = new T.CylinderGeometry(0.32, 0.32, 0.22, 16);
    const hubGeo = new T.CylinderGeometry(0.17, 0.17, 0.23, 12);
    for (const z of [1.35, -1.35]) {
      for (const x of [-0.82, 0.82]) {
        const steer = new T.Group();
        steer.position.set(x, 0.32, z);
        group.add(steer);
        const spin = new T.Group();
        steer.add(spin);
        const tire = new T.Mesh(tireGeo, tireMat);
        tire.rotation.z = Math.PI / 2;
        spin.add(tire);
        const hub = new T.Mesh(hubGeo, hubMat);
        hub.rotation.z = Math.PI / 2;
        spin.add(hub);
        wheels.push({ steer: steer, spin: spin, front: z > 0 });
        if (z > 0) steerGroups.push(steer);
      }
    }

    return { group: group, body: body, wheels: wheels, steerGroups: steerGroups };
  }

  DS3D.buildCar = buildCar;

  function blobShadowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,.36)');
    grad.addColorStop(0.6, 'rgba(0,0,0,.2)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }

  DS3D.buildCarModel = function (scene, gltf) {
    const root = gltf.scene;
    root.name = 'training-sports-car';
    scene.add(root);

    // The 1980s sports car ships with PBR materials and 2k maps. Swap to
    // Lambert with the base colour map only, far cheaper on the Intel GPU.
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
          depthWrite: m.transparent === true ? false : true,
          side: m.side
        });
        m.dispose();
        return lam;
      });
      o.material = Array.isArray(o.material) ? next : next[0];
      o.frustumCulled = false;
    });

    // Blob shadow so the car sits on the gravel.
    const shadow = new T.Mesh(
      new T.PlaneGeometry(2.1, 4.5),
      new T.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.026;
    shadow.renderOrder = 1;
    root.add(shadow);

    // Wheel rigs: four separate wheel nodes. Front wheels get a steering
    // pivot; all four spin on their local X axis.
    const wheels = [];
    const steerGroups = [];
    const wheelNames = [
      ['1980s-sports-car_wheel_fl', true],
      ['1980s-sports-car_wheel_fr', true],
      ['1980s-sports-car_wheel_rl', false],
      ['1980s-sports-car_wheel_rr', false]
    ];
    for (const pair of wheelNames) {
      const node = root.getObjectByName(pair[0]);
      if (!node) continue;
      if (pair[1]) {
        const pivot = new T.Group();
        pivot.name = pair[0] + '_steer';
        pivot.position.copy(node.position);
        node.parent.add(pivot);
        node.position.set(0, 0, 0);
        pivot.add(node);
        wheels.push({ spin: node, steer: pivot, front: true });
        steerGroups.push(pivot);
      } else {
        wheels.push({ spin: node, steer: null, front: false });
      }
    }

    return { group: root, body: null, wheels: wheels, steerGroups: steerGroups, model: true };
  };

  DS3D.buildExterior = function (scene, ctx) {
    const lit = DS3D.litMaterial();
    const b = new DS3D.Batch(lit);
    const SGN = DS3D.signage;
    const camp = DS3D.buildCamp(scene, ctx);

    // ---------------- ground ----------------
    // One gravel clearing under the store, lot and camp lawns, with a hole cut
    // for the shop so the terrazzo floor stays visible inside.
    const gravel = SGN.gravelTexture();
    gravel.repeat.set(0.16, 0.16);
    const outer = { x0: -26, x1: 26, z0: -14, z1: 20.6 };
    const shape = new T.Shape();
    shape.moveTo(outer.x0, -outer.z1);
    shape.lineTo(outer.x1, -outer.z1);
    shape.lineTo(outer.x1, -outer.z0);
    shape.lineTo(outer.x0, -outer.z0);
    shape.closePath();
    const hole = new T.Path();
    hole.moveTo(-2.8, -3.9);
    hole.lineTo(-2.8, 3.9);
    hole.lineTo(2.8, 3.9);
    hole.lineTo(2.8, -3.9);
    hole.closePath();
    shape.holes.push(hole);
    const ground = new T.Mesh(new T.ShapeGeometry(shape, 1), new T.MeshLambertMaterial({ map: gravel }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.006;
    ground.matrixAutoUpdate = false;
    ground.updateMatrix();
    scene.add(ground);

    // ---------------- markings (merged into one draw call) ----------------
    // The ring road now runs around the outside of the lot, so the painted
    // training pad stays compact in the infield north of the store.
    const mark = new DS3D.Batch(DS3D.flatMaterial());
    const line = (w, d, x, z, color) => mark.plane(w, d, x, 0.02, z, color, -Math.PI / 2, 0, 0);
    // short centre dashed line
    for (let z = 4.8; z < 9.1; z += 1.4) line(0.14, 0.75, 0, z, '#d9b63c');
    // parking bays on the left
    for (let i = 0; i < 2; i++) {
      const x = -6.85 + i * 2.55;
      line(0.1, 3.4, x - 1.15, 6.9, '#e9e6dc');
      line(0.1, 3.4, x + 1.15, 6.9, '#e9e6dc');
      line(2.3, 0.1, x, 5.2, '#e9e6dc');
      line(2.3, 0.1, x, 8.6, '#e9e6dc');
    }
    // side parking on the right
    line(0.1, 3.4, 3.3, 6.9, '#e9e6dc');
    line(0.1, 3.4, 5.5, 6.9, '#e9e6dc');
    line(2.2, 0.1, 4.4, 5.2, '#e9e6dc');
    line(2.2, 0.1, 4.4, 8.6, '#e9e6dc');
    mark.build(scene);
    groundLabel(scene, '倒车入库', 2.2, 0.55, -5.6, 7.1);
    groundLabel(scene, '侧方停车', 2.2, 0.55, 4.4, 7.1);
    groundLabel(scene, '练 车 场', 2.6, 0.65, 0, 9.6);

    // ---------------- cones ----------------
    const conePoints = [
      [-8.0, 5.2], [-5.65, 5.2], [-3.3, 5.2],
      [-8.0, 8.6], [-5.65, 8.6], [-3.3, 8.6],
      [3.15, 5.2], [5.65, 5.2], [3.15, 8.6], [5.65, 8.6]
    ];
    for (const p of conePoints) {
      b.add('cone', { x: p[0], y: 0.24, z: p[1], sx: 0.34, sy: 0.48, sz: 0.34, color: '#e8642a' });
      b.box(0.42, 0.04, 0.42, p[0], 0.02, p[1], '#d24d1e');
      b.cylinder(0.115, 0.06, p[0], 0.3, p[1], '#f5f1e8', 0, 0, 0, 8);
    }

    // ---------------- fence ----------------
    // The old east fence is gone: that side is now the ring road, bounded by
    // its own guard rail. Only two corner posts frame the lake overlook.
    b.box(0.14, 0.9, 0.14, lot.x0 + 0.4, 0.45, lot.z1 - 0.2, '#6f4d33');
    b.box(0.14, 0.9, 0.14, lot.x1 - 0.4, 0.45, lot.z1 - 0.2, '#6f4d33');

    // ---------------- brick buildings behind ----------------
    // Replaced by the campground island and cabins in js/camp.js.

    const fenceMesh = b.build(scene);
    ctx.staticMeshes.push(fenceMesh);

    // ---------------- sunset sky dome ----------------
    // Low sun in the west; the dome runs from deep dusk blue overhead through
    // rose and gold at the horizon, with the strongest afterglow on the sun side.
    const SUN_DIR = new T.Vector3(-0.45, 0.12, -0.88).normalize();
    const SUN_AZ = new T.Vector2(SUN_DIR.x, SUN_DIR.z).normalize();

    const skyGeo = new T.SphereGeometry(120, 40, 24);
    const pos = skyGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const zen = new T.Color('#2f3d78');
    const upper = new T.Color('#5d5f9d');
    const hor = new T.Color('#e6a184');
    const goldNear = new T.Color('#ffc07d');
    const goldHot = new T.Color('#ffdca4');
    const below = new T.Color('#a97e78');
    const tmp = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) / 120;
      const nx = pos.getX(i) / 120;
      const nz = pos.getZ(i) / 120;
      const flat = Math.sqrt(nx * nx + nz * nz) || 1;
      const sd = (nx / flat) * SUN_AZ.x + (nz / flat) * SUN_AZ.y;
      if (ny >= 0) {
        const h = Math.min(1, Math.pow(ny, 0.62));
        tmp.copy(hor)
          .lerp(upper, Math.min(1, h * 1.9))
          .lerp(zen, Math.max(0, (h - 0.35) / 0.65));
        const band = Math.max(0, 1 - ny * 4.5);
        const face = Math.max(0, sd);
        const glow = band * (0.16 + 0.84 * face * face * face);
        tmp.lerp(goldNear, Math.min(0.85, glow));
        if (ny < 0.1 && face > 0.55) {
          tmp.lerp(goldHot, (face - 0.55) * band * 0.9);
        }
      } else {
        tmp.copy(hor).lerp(below, Math.min(1, -ny * 2.2));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
    const sky = new T.Mesh(skyGeo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false }));
    sky.position.set(0, 0, 6);
    scene.add(sky);

    // Sun disc + soft halo (two sprites, additive; cheap on Intel HD).
    function sunTexture() {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grd.addColorStop(0, 'rgba(255,247,224,1)');
      grd.addColorStop(0.16, 'rgba(255,231,170,0.96)');
      grd.addColorStop(0.34, 'rgba(255,190,116,0.52)');
      grd.addColorStop(0.66, 'rgba(255,152,104,0.16)');
      grd.addColorStop(1, 'rgba(255,140,100,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 256, 256);
      const t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      return t;
    }
    const sunTex = sunTexture();
    const sunSpot = new T.Vector3().copy(SUN_DIR).multiplyScalar(112);
    sunSpot.z += 6;
    // One modest glow sprite only. A large additive halo was the single most
    // expensive fill-rate item on the Intel HD shop PC (~half the frame rate),
    // so the wide glow is baked into the sky dome gradient instead.
    const sunDisc = new T.Sprite(new T.SpriteMaterial({
      map: sunTex, transparent: true, depthWrite: false, fog: false,
      opacity: 0.96, blending: T.AdditiveBlending
    }));
    sunDisc.scale.set(40, 40, 1);
    sunDisc.position.copy(sunSpot);
    scene.add(sunDisc);

    // ---------------- sunset clouds ----------------
    // Merged low-poly puffs: one draw call, lit by baked warm/cool tints.
    function buildCloudLayer() {
      let seed = 20261203;
      const rnd = function () {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      const tops = ['#f7d5c2', '#f3cdbd', '#f9dac9'];
      const mids = ['#e0aca8', '#d9a3a6', '#e6b3ae'];
      const lows = ['#ad88a2', '#9e7e9c', '#b78fa6'];
      const hotEdge = '#ffc19a';
      const coolEdge = '#c7a6bd';
      const sphere = new T.SphereGeometry(0.5, 8, 5);
      const batch = new DS3D.Batch(new T.MeshBasicMaterial({ vertexColors: true, fog: false }));

      function puff(x, y, z, r, color) {
        batch.add(sphere, {
          x: x, y: y, z: z,
          sx: r * 2 * 1.7, sy: r * 2 * 0.62, sz: r * 2 * 1.02,
          color: color
        });
      }

      for (let n = 0; n < 18; n++) {
        const az = rnd() * Math.PI * 2;
        const dist = 60 + rnd() * 38;
        const cy = 15 + rnd() * 22;
        const cx = Math.cos(az) * dist;
        const cz = Math.sin(az) * dist + 6;
        const scale = 5.5 + rnd() * 8;
        const sunSide = Math.cos(az) * SUN_AZ.x + Math.sin(az) * SUN_AZ.y;
        const sunFacing = Math.max(0, sunSide);
        const puffs = 6 + Math.floor(rnd() * 3);
        for (let p = 0; p < puffs; p++) {
          const t = puffs > 1 ? p / (puffs - 1) : 0.5;
          const ox = (t - 0.5) * scale * 2.0 + (rnd() - 0.5) * scale * 0.4;
          const oz = (rnd() - 0.5) * scale * 0.55;
          const oy = Math.sin(t * Math.PI) * scale * 0.26 + (rnd() - 0.5) * 0.9;
          const r = scale * (0.3 + 0.32 * Math.sin(t * Math.PI + 0.35)) * (0.82 + rnd() * 0.3);
          // Darker mauve underside, warm cream top; sun-side edges pick up gold.
          const shade = Math.max(0, Math.min(1, 0.5 - oy / (scale * 1.1)));
          let base;
          if (oy > 0.4) base = new T.Color(tops[Math.floor(rnd() * tops.length)]);
          else if (oy < -0.6) base = new T.Color(lows[Math.floor(rnd() * lows.length)]);
          else base = new T.Color(mids[Math.floor(rnd() * mids.length)]);
          base.lerp(new T.Color('#8f6f92'), shade * 0.45);
          base.lerp(new T.Color(hotEdge), sunFacing * (0.14 + 0.2 * (1 - shade)));
          if (sunFacing < 0.2) base.lerp(new T.Color(coolEdge), 0.18);
          puff(cx + ox, cy + oy, cz + oz, r, '#' + base.getHexString());
        }
      }

      // High wispy clouds catch the last warm light above the main band.
      for (let n = 0; n < 6; n++) {
        const az = rnd() * Math.PI * 2;
        const dist = 52 + rnd() * 46;
        const cy = 46 + rnd() * 26;
        const cx = Math.cos(az) * dist;
        const cz = Math.sin(az) * dist + 6;
        const sunSide = Math.cos(az) * SUN_AZ.x + Math.sin(az) * SUN_AZ.y;
        const sunFacing = Math.max(0, sunSide);
        const base = new T.Color('#e9b9bc')
          .lerp(new T.Color('#ffd0ae'), sunFacing * 0.55)
          .lerp(new T.Color('#ab97b8'), (1 - sunFacing) * 0.35);
        const col = '#' + base.getHexString();
        const len = 22 + rnd() * 24;
        for (let p = 0; p < 5; p++) {
          const t = p / 4;
          const r = (3.4 + rnd() * 2.2) * (0.6 + 0.4 * Math.sin(t * Math.PI));
          puff(cx + (t - 0.5) * len, cy + (rnd() - 0.5) * 2.4, cz + (rnd() - 0.5) * 9, r, col);
        }
      }

      // Thin high streaks near the horizon.
      for (let n = 0; n < 4; n++) {
        const az = rnd() * Math.PI * 2;
        const dist = 98 + rnd() * 10;
        const cy = 9 + rnd() * 6;
        const cx = Math.cos(az) * dist;
        const cz = Math.sin(az) * dist + 6;
        for (let p = 0; p < 8; p++) {
          const t = p / 7;
          const r = (4 + rnd() * 3) * (0.55 + 0.45 * Math.sin(t * Math.PI));
          puff(cx + (t - 0.5) * 34, cy + (rnd() - 0.5) * 1.4, cz + (rnd() - 0.5) * 6, r,
            n === 0 ? '#ffcfae' : (rnd() < 0.5 ? '#e8b6ac' : '#cfa1ab'));
        }
      }

      const mesh = batch.build(null);
      mesh.frustumCulled = false;
      const layer = new T.Group();
      layer.name = 'sunset-clouds';
      layer.add(mesh);
      scene.add(layer);
      return layer;
    }
    const cloudLayer = buildCloudLayer();

    // ---------------- training car ----------------
    const car = (DS3D.models && DS3D.models.car)
      ? DS3D.buildCarModel(scene, DS3D.models.car)
      : buildCar(scene, '#e6a52c', '#c3841f');
    car.group.position.set(cfg.carStart.x, 0, cfg.carStart.z);
    car.group.rotation.y = cfg.carStart.yaw;
    const carCollider = DS3D.addCollider(ctx, cfg.carStart.x - 1.2, cfg.carStart.x + 1.2, cfg.carStart.z - 2.2, cfg.carStart.z + 2.2, 'car');

    return {
      car: car,
      carGroup: car.group,
      carCollider: carCollider,
      ground: ground,
      sky: {
        update: function (dt) {
          cloudLayer.rotation.y += dt * 0.0016;
        }
      }
    };
  };
})();
