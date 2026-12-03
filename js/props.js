/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const C = DS3D.config.colors;
  const S = DS3D.config.store;

  function screen(scene, texture, w, h, x, y, z, ry) {
    const mat = new T.MeshBasicMaterial({ map: texture });
    const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry || 0;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    scene.add(m);
    return m;
  }

  DS3D.buildProps = function (scene, ctx) {
    const lit = DS3D.litMaterial();
    const b = new DS3D.Batch(lit);
    const SGN = DS3D.signage;
    const simTex = SGN.screenTexture('sim');
    const pcTex = SGN.screenTexture('pc');

    // ---------------- simulators ----------------
    const simX = [-1.35, -0.25, 0.85];
    for (let i = 0; i < simX.length; i++) {
      const x = simX[i];
      const z = -2.62;
      // base
      b.box(0.74, 0.16, 1.08, x, 0.08, z, '#2c3036');
      b.box(0.66, 0.06, 0.96, x, 0.19, z, '#3a3f46');
      // seat
      b.box(0.48, 0.12, 0.44, x, 0.47, z + 0.08, '#22262b');
      b.box(0.48, 0.58, 0.12, x, 0.76, z - 0.14, '#22262b', -0.12, 0, 0);
      b.box(0.44, 0.08, 0.4, x, 0.55, z + 0.08, '#b7372c');
      // side rails
      b.box(0.05, 0.34, 0.08, x - 0.37, 0.42, z + 0.32, '#3a3f46');
      b.box(0.05, 0.34, 0.08, x + 0.37, 0.42, z + 0.32, '#3a3f46');
      // steering column
      b.cylinder(0.035, 0.46, x, 0.62, z + 0.38, '#22262b', 0.42, 0, 0, 8);
      // wheel
      b.add('torus', { x: x, y: 0.8, z: z + 0.55, rx: 0.28, ry: 0, rz: 0, sx: 0.34, sy: 0.34, sz: 0.34, color: '#17191d' });
      // pedals
      b.box(0.12, 0.04, 0.16, x - 0.12, 0.26, z + 0.62, '#c9c9c9');
      b.box(0.12, 0.04, 0.16, x + 0.12, 0.26, z + 0.62, '#c9c9c9');
      // monitor post + monitor
      b.cylinder(0.03, 1.05, x, 0.68, z - 0.32, '#2c3036', 0, 0, 0, 8);
      b.box(0.6, 0.38, 0.05, x, 1.32, z - 0.38, '#1b1e23');
      b.box(0.54, 0.32, 0.02, x, 1.32, z - 0.355, '#0e2236');
      screen(scene, simTex, 0.5, 0.29, x, 1.32, z - 0.343, 0);
      // sign under monitor
      b.box(0.3, 0.06, 0.02, x, 1.06, z - 0.36, C.red);

      DS3D.addCollider(ctx, x - 0.42, x + 0.42, z - 0.55, z + 0.7, 'simulator');
    }

    // ---------------- registration desk ----------------
    const dx = 1.78, dz = 0.95;
    b.box(1.52, 0.06, 0.66, dx, 0.76, dz, C.wood);
    b.box(1.4, 0.05, 0.56, dx, 0.42, dz, C.woodDark);
    b.box(0.06, 0.74, 0.06, dx - 0.68, 0.37, dz - 0.26, C.woodDark);
    b.box(0.06, 0.74, 0.06, dx + 0.68, 0.37, dz - 0.26, C.woodDark);
    b.box(0.06, 0.74, 0.06, dx - 0.68, 0.37, dz + 0.26, C.woodDark);
    b.box(0.06, 0.74, 0.06, dx + 0.68, 0.37, dz + 0.26, C.woodDark);
    // modesty panel
    b.box(1.42, 0.5, 0.04, dx, 0.44, dz + 0.3, C.woodDark);
    // monitors
    b.box(0.52, 0.34, 0.05, dx - 0.3, 1.1, dz - 0.08, '#1c1f24');
    b.box(0.52, 0.34, 0.05, dx + 0.34, 1.1, dz - 0.08, '#1c1f24');
    b.cylinder(0.03, 0.22, dx - 0.3, 0.9, dz - 0.06, '#2a2e34', 0, 0, 0, 8);
    b.cylinder(0.03, 0.22, dx + 0.34, 0.9, dz - 0.06, '#2a2e34', 0, 0, 0, 8);
    screen(scene, pcTex, 0.46, 0.3, dx - 0.3, 1.1, dz - 0.112, Math.PI);
    screen(scene, pcTex, 0.46, 0.3, dx + 0.34, 1.1, dz - 0.112, Math.PI);
    // keyboard, mouse, tower
    b.box(0.5, 0.03, 0.16, dx - 0.08, 0.81, dz + 0.12, '#2c3036');
    b.box(0.1, 0.03, 0.14, dx + 0.3, 0.81, dz + 0.12, '#2c3036');
    b.box(0.22, 0.58, 0.48, dx + 0.56, 0.3, dz + 0.1, '#24282e');
    // papers / desk items
    b.box(0.2, 0.02, 0.28, dx - 0.48, 0.8, dz + 0.1, '#e8e2d4');
    b.cylinder(0.045, 0.16, dx + 0.5, 0.88, dz - 0.1, C.red, 0, 0, 0, 8);
    DS3D.addCollider(ctx, dx - 0.8, dx + 0.82, dz - 0.36, dz + 0.4, 'desk');

    // ---------------- wooden chairs ----------------
    const chair = (x, z, ry) => {
      const ch = new DS3D.Batch(lit);
      ch.box(0.42, 0.05, 0.42, 0, 0.45, 0, C.wood);
      ch.box(0.05, 0.45, 0.05, -0.18, 0.225, -0.18, C.woodDark);
      ch.box(0.05, 0.45, 0.05, 0.18, 0.225, -0.18, C.woodDark);
      ch.box(0.05, 0.45, 0.05, -0.18, 0.225, 0.18, C.woodDark);
      ch.box(0.05, 0.45, 0.05, 0.18, 0.225, 0.18, C.woodDark);
      ch.box(0.42, 0.5, 0.05, 0, 0.72, -0.19, C.wood);
      ch.box(0.34, 0.3, 0.03, 0, 0.68, -0.16, C.woodDark);
      const mesh = ch.build(null);
      mesh.position.set(x, 0, z);
      mesh.rotation.y = ry || 0;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      scene.add(mesh);
    };
    chair(dx - 0.35, dz - 0.62, 0);
    chair(dx + 0.4, dz - 0.62, -0.1);
    chair(1.0, 1.95, Math.PI * 0.9);
    chair(-0.4, 2.1, Math.PI);

    // ---------------- sofa (right front) ----------------
    const sx = 2.02, sz = 2.55;
    b.box(0.82, 0.32, 1.62, sx, 0.16, sz, C.sofa);
    b.box(0.2, 0.56, 1.62, sx + 0.31, 0.52, sz, C.sofa);
    b.box(0.72, 0.14, 0.14, sx, 0.36, sz - 0.78, C.sofa);
    b.box(0.72, 0.14, 0.14, sx, 0.36, sz + 0.78, C.sofa);
    b.box(0.66, 0.12, 0.72, sx - 0.02, 0.36, sz - 0.38, C.cushion);
    b.box(0.66, 0.12, 0.72, sx - 0.02, 0.36, sz + 0.38, C.cushion);
    b.box(0.3, 0.34, 0.24, sx - 0.2, 0.52, sz - 0.55, '#d7d2c4');
    DS3D.addCollider(ctx, sx - 0.48, sx + 0.45, sz - 0.9, sz + 0.9, 'sofa');

    // ---------------- coffee table ----------------
    const tx = -1.05, tz = 2.35;
    b.box(0.62, 0.05, 0.86, tx, 0.4, tz, C.woodDark);
    b.box(0.05, 0.4, 0.05, tx - 0.27, 0.2, tz - 0.38, C.woodDark);
    b.box(0.05, 0.4, 0.05, tx + 0.27, 0.2, tz - 0.38, C.woodDark);
    b.box(0.05, 0.4, 0.05, tx - 0.27, 0.2, tz + 0.38, C.woodDark);
    b.box(0.05, 0.4, 0.05, tx + 0.27, 0.2, tz + 0.38, C.woodDark);
    b.box(0.2, 0.02, 0.28, tx, 0.435, tz, '#d9d2c2');
    DS3D.addCollider(ctx, tx - 0.34, tx + 0.34, tz - 0.46, tz + 0.46, 'table');

    // ---------------- water dispenser ----------------
    const wx = 2.36, wz = 1.28;
    b.box(0.34, 0.94, 0.34, wx, 0.47, wz, '#e9e9e6');
    b.box(0.3, 0.1, 0.26, wx, 0.1, wz + 0.02, '#cfcfcb');
    b.cylinder(0.13, 0.42, wx, 1.16, wz, '#a9d8e8', 0, 0, 0, 14);
    b.cylinder(0.06, 0.06, wx, 0.99, wz, '#3d4750', 0, 0, 0, 8);
    DS3D.addCollider(ctx, wx - 0.24, wx + 0.24, wz - 0.24, wz + 0.24, 'dispenser');

    // ---------------- plants ----------------
    const plant = (x, z, scale) => {
      const s = scale || 1;
      b.cylinder(0.17 * s, 0.3 * s, x, 0.15 * s, z, '#8a5a3b', 0, 0, 0, 12);
      b.cylinder(0.15 * s, 0.04 * s, x, 0.29 * s, z, '#5f3d24', 0, 0, 0, 12);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        b.add('sphere', {
          x: x + Math.cos(a) * 0.16 * s, y: 0.55 * s + (i % 3) * 0.12 * s, z: z + Math.sin(a) * 0.16 * s,
          sx: 0.3 * s, sy: 0.18 * s, sz: 0.3 * s, color: i % 2 ? C.leaf : '#5f8d49'
        });
      }
    };
    plant(2.33, 3.28, 1);
    plant(-2.28, 3.2, 0.9);
    plant(-2.25, -1.0, 0.8);

    // ---------------- misc ----------------
    // wall clock
    b.cylinder(0.16, 0.04, 0.2, 2.45, S.backZ + 0.03, '#f4f1e8', Math.PI / 2, 0, 0, 14);
    b.cylinder(0.02, 0.02, 0.2, 2.45, S.backZ + 0.06, C.black, Math.PI / 2, 0, 0, 8);
    // trash bin
    b.cylinder(0.14, 0.34, -1.8, 0.17, 2.6, '#6d757c', 0, 0, 0, 12);
    // stack of course materials
    b.box(0.3, 0.12, 0.22, 2.1, 0.06, 1.0, '#d8d2c2');

    const mesh = b.build(scene);
    ctx.staticMeshes.push(mesh);
    return mesh;
  };
})();
