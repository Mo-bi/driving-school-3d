/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const cfg = DS3D.config;
  const TR = cfg.track;

  function asphaltTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#3a3f45';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3600; i++) {
      const v = 40 + Math.floor(Math.random() * 46);
      g.fillStyle = 'rgba(' + v + ',' + (v + 2) + ',' + (v + 5) + ',' + (0.12 + Math.random() * 0.3) + ')';
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const s = Math.random() > 0.9 ? 2 : 1;
      g.fillRect(x, y, s, s);
    }
    g.strokeStyle = 'rgba(20,23,26,.22)';
    g.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      g.beginPath();
      g.moveTo(Math.random() * 256, 0);
      g.lineTo(Math.random() * 256, 256);
      g.stroke();
    }
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(14, 3);
    t.needsUpdate = true;
    return t;
  }

  function ringMesh(inner, outer, y, color, map) {
    const geo = new T.RingGeometry(inner, outer, 180, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = map
      ? new T.MeshLambertMaterial({ map: map })
      : new T.MeshLambertMaterial({ color: color });
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(TR.x, y, TR.z);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = 1;
    return mesh;
  }

  function groundLabel(scene, text, w, h, x, z, rot) {
    const { c, x: g } = DS3D.signage.canvas(512, 128);
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = 'rgba(255,255,255,.88)';
    g.font = '900 62px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 66);
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: DS3D.signage.tex(c), transparent: true, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rot === undefined ? Math.PI : rot;
    m.position.set(x, 0.062, z);
    m.renderOrder = 3;
    scene.add(m);
  }

  DS3D.buildTrack = function (scene, ctx) {
    const group = new T.Group();
    group.name = 'knowledge-ring-track';
    scene.add(group);

    const asphalt = asphaltTexture();
    const road = ringMesh(TR.inner, TR.outer, 0.04, null, asphalt);
    group.add(road);

    const curbIn = ringMesh(TR.inner - 0.16, TR.inner, 0.035, '#d7cdb9');
    const curbOut = ringMesh(TR.outer, TR.outer + 0.18, 0.035, '#d7cdb9');
    group.add(curbIn);
    group.add(curbOut);

    // Painted lines, all merged into one unlit mesh.
    const paint = new DS3D.Batch(DS3D.flatMaterial());
    const lineSegments = 96;
    const midR = (TR.inner + TR.outer) / 2;
    for (let i = 0; i < lineSegments; i++) {
      const a = (i / lineSegments) * Math.PI * 2;
      const seg = (Math.PI * 2 * midR) / lineSegments;
      for (const r of [TR.inner + 0.36, TR.outer - 0.36]) {
        paint.box(0.14, 0.012, seg * 1.03, TR.x + Math.cos(a) * r, 0.052,
          TR.z + Math.sin(a) * r, '#f2ead8', 0, -a, 0);
      }
    }
    // dashed centre line
    const dashes = 30;
    for (let i = 0; i < dashes; i++) {
      const a = (i / dashes) * Math.PI * 2;
      paint.box(0.18, 0.012, 1.5, TR.x + Math.cos(a) * midR, 0.053,
        TR.z + Math.sin(a) * midR, '#e8c45a', 0, -a, 0);
    }
    // start / finish checker band across the road at the south point
    const startA = Math.PI / 2;
    const startTiles = 12;
    for (let i = 0; i < startTiles; i++) {
      const rr = TR.inner + 0.28 + (i + 0.5) * ((TR.outer - TR.inner - 0.56) / startTiles);
      const px = TR.x + Math.cos(startA) * rr;
      const pz = TR.z + Math.sin(startA) * rr;
      paint.box(0.62, 0.012, 0.54, px, 0.055, pz, i % 2 ? '#1e2328' : '#f4efe3', 0, -startA, 0);
    }
    const paintMesh = paint.build(group);
    paintMesh.renderOrder = 2;

    // ---- street lights, banners and guard rail ----
    const lit = new DS3D.Batch(DS3D.litMaterial());
    const glow = new DS3D.Batch(DS3D.flatMaterial());
    const lampCount = 12;
    for (let i = 0; i < lampCount; i++) {
      const a = (i / lampCount) * Math.PI * 2 + 0.26;
      const lr = TR.outer + 0.72;
      const px = TR.x + Math.cos(a) * lr;
      const pz = TR.z + Math.sin(a) * lr;
      // pole
      lit.cylinder(0.085, 4.9, px, 2.45, pz, '#26323c', 0, 0, 0, 8);
      lit.box(0.34, 0.24, 0.34, px, 0.12, pz, '#1b242c');
      // arm reaching over the road
      const ar = lr - 1.05;
      lit.box(1.34, 0.075, 0.09,
        TR.x + Math.cos(a) * ar, 4.78, TR.z + Math.sin(a) * ar,
        '#33414c', 0, Math.PI - a, 0);
      // lamp head + warm bulb
      const hx = TR.x + Math.cos(a) * (lr - 1.55);
      const hz = TR.z + Math.sin(a) * (lr - 1.55);
      lit.box(0.46, 0.13, 0.3, hx, 4.7, hz, '#2b3742', 0, -a, 0);
      glow.add('sphere', { x: hx, y: 4.6, z: hz, sx: 0.34, sy: 0.2, sz: 0.34, color: '#ffd79a' });
      // small banner on the pole
      if (i % 2 === 0) {
        const bx = TR.x + Math.cos(a) * (lr + 0.02);
        const bz = TR.z + Math.sin(a) * (lr + 0.02);
        lit.box(0.035, 1.1, 0.5, bx, 3.62, bz, i % 4 === 0 ? '#f7941e' : '#2b5f96', 0, -a, 0);
        lit.box(0.045, 0.16, 0.5, bx + Math.cos(a) * 0.004, 3.2, bz + Math.sin(a) * 0.004, '#ffffff', 0, -a, 0);
      }
      // red-white marker post on the inner edge
      const ix = TR.x + Math.cos(a + 0.13) * (TR.inner - 0.42);
      const iz = TR.z + Math.sin(a + 0.13) * (TR.inner - 0.42);
      lit.box(0.1, 0.52, 0.1, ix, 0.26, iz, '#f4efe3');
      lit.box(0.11, 0.14, 0.11, ix, 0.36, iz, '#e05a45');
    }
    const litMesh = lit.build(group);
    const glowMesh = glow.build(group);
    if (litMesh) litMesh.matrixAutoUpdate = false;
    if (glowMesh) glowMesh.matrixAutoUpdate = false;

    // Continuous-looking guard rail on the outside, with an opening at the
    // study-hut path so visitors can walk off the track to the hut.
    const railBatch = new DS3D.Batch(DS3D.litMaterial());
    const railR = TR.outer + 0.55;
    const railSegments = 108;
    const railStep = (Math.PI * 2) / railSegments;
    const hutAngle = Math.atan2(cfg.study.z - TR.z, cfg.study.x - TR.x);
    for (let i = 0; i < railSegments; i++) {
      const a = i * railStep;
      let diff = Math.abs(((a - hutAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff < 0.3) continue; // opening to the study hut
      const chord = 2 * railR * Math.sin(railStep / 2) * 1.04;
      const px = TR.x + Math.cos(a) * railR;
      const pz = TR.z + Math.sin(a) * railR;
      for (const y of [0.62, 0.94]) {
        railBatch.box(0.055, 0.055, chord, px, y, pz, '#aab2b8', 0, -a, 0);
      }
      if (i % 4 === 0) {
        railBatch.box(0.08, 0.98, 0.08, px, 0.49, pz, '#6c767d');
      }
    }
    const rails = railBatch.build(group);
    if (rails) rails.matrixAutoUpdate = false;

    // painted track name on the start straight
    groundLabel(scene, '知 识 跑 道', 3.4, 0.85, TR.x + 0.2, TR.z + TR.outer - 1.4, Math.PI);

    const all = [road, curbIn, curbOut, paintMesh, litMesh, glowMesh, rails];
    ctx.trackMeshes = all;
    return {
      group: group,
      x: TR.x,
      z: TR.z,
      inner: TR.inner,
      outer: TR.outer,
      coinRadius: TR.coinRadius,
      coinCount: TR.coinCount
    };
  };
})();
