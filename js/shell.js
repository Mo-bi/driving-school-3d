/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;

  // Timber shell wrapped around the original glass storefront: posts, plank
  // cladding, a gabled roof with a porch, and a couple of warm lanterns.
  DS3D.buildShell = function (scene, ctx) {
    const S = DS3D.config.store;
    const SGN = DS3D.signage;
    const C = DS3D.config.colors;

    // Dimensions (metres). The eave clears the blue sign lightbox.
    const eaveY = 4.15;
    const ridgeY = 5.55;
    const halfW = 3.1;
    const roofZ0 = -4.6;
    const roofZ1 = 6.25;
    const roofLen = roofZ1 - roofZ0;
    const roofZC = (roofZ0 + roofZ1) / 2;
    const rise = ridgeY - eaveY;
    const angle = Math.atan2(rise, halfW);
    const slope = Math.sqrt(halfW * halfW + rise * rise);

    const wood = SGN.woodTexture();
    const mat = new T.MeshLambertMaterial({ map: wood, vertexColors: true });
    const b = new DS3D.Batch(mat);

    // ---------------- plank cladding ----------------
    const cladH = eaveY;
    // left flank
    b.box(0.07, cladH, 7.9, S.leftX - 0.11, cladH / 2, 0, '#ffffff');
    // back wall
    b.box(5.5, cladH, 0.07, 0, cladH / 2, S.backZ - 0.05, '#ffffff');
    // right flank, framed around the window. The cladding opening is inset
    // 2 cm from the wall opening so their cut faces never share a plane
    // (shared planes caused z-fighting flicker around the window).
    const winZ0 = -1.55;
    const winZ1 = 0.95;
    const winY0 = 1.02;
    const winY1 = 2.42;
    const cWinZ0 = winZ0 + 0.02;
    const cWinZ1 = winZ1 - 0.02;
    const cWinY0 = winY0 + 0.02;
    const cWinY1 = winY1 - 0.02;
    const rx = S.rightX + 0.11;
    b.box(0.07, cladH, cWinZ0 + 3.85, rx, cladH / 2, (-3.85 + cWinZ0) / 2, '#ffffff');
    b.box(0.07, cladH, 3.85 - cWinZ1, rx, cladH / 2, (cWinZ1 + 3.85) / 2, '#ffffff');
    b.box(0.07, cWinY0, cWinZ1 - cWinZ0, rx, cWinY0 / 2, (cWinZ0 + cWinZ1) / 2, '#ffffff');
    b.box(0.07, cladH - cWinY1, cWinZ1 - cWinZ0, rx, (cladH + cWinY1) / 2, (cWinZ0 + cWinZ1) / 2, '#ffffff');
    // front band behind the sign / above the glass
    b.box(5.5, cladH - S.glassTop, 0.08, 0, (cladH + S.glassTop) / 2, S.frontZ - 0.07, '#ffffff');

    // window trim sits proud of the cladding and overlaps the opening edges
    // by 5 mm instead of ending flush on them.
    const trim = '#4f3521';
    const trimX = rx + 0.03;
    b.box(0.1, 0.09, winZ1 - winZ0 + 0.24, trimX, winY1 + 0.02, (winZ0 + winZ1) / 2, trim);
    b.box(0.1, 0.09, winZ1 - winZ0 + 0.24, trimX, winY0 - 0.02, (winZ0 + winZ1) / 2, trim);
    b.box(0.09, winY1 - winY0 + 0.18, 0.09, trimX, (winY0 + winY1) / 2, winZ0 - 0.02, trim);
    b.box(0.09, winY1 - winY0 + 0.18, 0.09, trimX, (winY0 + winY1) / 2, winZ1 + 0.02, trim);

    // ---------------- posts and porch frame ----------------
    const post = '#c9a77f';
    const px = 2.78;
    const porchZ = 5.5;
    const postH = eaveY;
    for (const sx of [-px, px]) {
      b.box(0.17, postH, 0.17, sx, postH / 2, S.frontZ + 0.14, post);
      b.box(0.17, postH, 0.17, sx, postH / 2, S.backZ - 0.14, post);
      b.box(0.17, postH, 0.17, sx, postH / 2, porchZ, post);
      // side beam from the front wall to the porch post
      b.box(0.14, 0.18, porchZ - S.frontZ, sx, postH - 0.24, (S.frontZ + porchZ) / 2, post);
    }
    // beam across the porch
    b.box(px * 2 + 0.2, 0.18, 0.14, 0, postH - 0.24, porchZ, post);
    // base plates
    for (const sx of [-px, px]) {
      b.box(0.26, 0.12, 0.26, sx, 0.06, S.frontZ + 0.14, '#8a6a48');
      b.box(0.26, 0.12, 0.26, sx, 0.06, porchZ, '#8a6a48');
    }

    // ---------------- porch deck and railing ----------------
    b.box(6.04, 0.09, 1.95, 0, 0.045, 4.72, '#e6d3b6');
    b.box(6.04, 0.2, 0.09, 0, 0.1, 5.68, '#b08a63');
    for (const sx of [-2.96, 2.96]) {
      b.box(0.09, 0.09, 1.55, sx, 0.95, 4.7, post);
      b.box(0.07, 0.07, 1.55, sx, 0.6, 4.7, post);
      for (let i = 0; i < 3; i++) {
        b.box(0.08, 0.95, 0.08, sx, 0.475, 4.05 + i * 0.65, post);
      }
    }

    // ---------------- roof ----------------
    const roofCol = '#d8c3a2';
    b.add('box', {
      x: halfW / 2, y: (eaveY + ridgeY) / 2, z: roofZC,
      sx: slope, sy: 0.18, sz: roofLen, rz: -angle, color: roofCol
    });
    b.add('box', {
      x: -halfW / 2, y: (eaveY + ridgeY) / 2, z: roofZC,
      sx: slope, sy: 0.18, sz: roofLen, rz: angle, color: roofCol
    });
    // ridge cap
    b.box(0.26, 0.16, roofLen, 0, ridgeY + 0.04, roofZC, '#8a6a48');
    // eave fascia
    for (const sx of [-halfW, halfW]) {
      b.box(0.1, 0.22, roofLen, sx, eaveY + 0.02, roofZC, post);
    }
    // bargeboards along the gable edges
    for (const z of [roofZ1 - 0.04, roofZ0 + 0.04]) {
      b.add('box', { x: halfW / 2, y: (eaveY + ridgeY) / 2, z: z, sx: slope, sy: 0.2, sz: 0.1, rz: -angle, color: post });
      b.add('box', { x: -halfW / 2, y: (eaveY + ridgeY) / 2, z: z, sx: slope, sy: 0.2, sz: 0.1, rz: angle, color: post });
    }

    // round gable vent with a timber ring
    b.add('torus', { x: 0, y: 4.74, z: S.frontZ - 0.02, sx: 0.82, sy: 0.82, sz: 0.5, color: '#5f4228' });

    const shellMesh = b.build(scene);
    shellMesh.matrixAutoUpdate = false;
    shellMesh.updateMatrix();
    ctx.staticMeshes.push(shellMesh);

    // ---------------- gable ends ----------------
    const gableTex = SGN.woodTexture();
    gableTex.repeat.set(0.32, 0.32);
    const gableMat = new T.MeshLambertMaterial({ map: gableTex, side: T.DoubleSide });
    const shape = new T.Shape();
    shape.moveTo(-2.66, eaveY);
    shape.lineTo(2.66, eaveY);
    shape.lineTo(0, ridgeY - 0.06);
    shape.closePath();
    const gableGeo = new T.ShapeGeometry(shape);
    for (const z of [S.frontZ - 0.06, S.backZ + 0.06]) {
      const gable = new T.Mesh(gableGeo, gableMat);
      gable.position.z = z;
      gable.matrixAutoUpdate = false;
      gable.updateMatrix();
      scene.add(gable);
    }

    // ---------------- lanterns beside the door ----------------
    const lampMat = new T.MeshBasicMaterial({ color: '#ffd98a' });
    const lampParts = new DS3D.Batch(lampMat);
    for (const sx of [-2.5, 2.5]) {
      lampParts.box(0.13, 0.22, 0.1, sx, 2.28, S.frontZ + 0.05, '#ffd98a');
      lampParts.box(0.17, 0.04, 0.13, sx, 2.41, S.frontZ + 0.05, '#4a3018');
    }
    // string of warm bulbs under the porch eave
    const wireZ = 5.32;
    const anchors = [[-2.7, 3.88], [-1.35, 3.72], [0, 3.68], [1.35, 3.72], [2.7, 3.88]];
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i];
      const b2 = anchors[i + 1];
      const dx = b2[0] - a[0];
      const dy = b2[1] - a[1];
      const len = Math.sqrt(dx * dx + dy * dy);
      lampParts.add('box', {
        x: (a[0] + b2[0]) / 2, y: (a[1] + b2[1]) / 2, z: wireZ,
        sx: len, sy: 0.018, sz: 0.018, rz: Math.atan2(dy, dx), color: '#3b2b1c'
      });
      const mx = (a[0] + b2[0]) / 2;
      const my = (a[1] + b2[1]) / 2;
      lampParts.add('sphere', {
        x: mx, y: my - 0.12, z: wireZ, sx: 0.1, sy: 0.13, sz: 0.1, color: '#ffd98a'
      });
    }
    const lamps = lampParts.build(scene);
    lamps.matrixAutoUpdate = false;
    lamps.updateMatrix();

    const vent = new T.Mesh(new T.CircleGeometry(0.34, 18), new T.MeshBasicMaterial({ color: '#33454f' }));
    vent.position.set(0, 4.74, S.frontZ - 0.005);
    vent.matrixAutoUpdate = false;
    vent.updateMatrix();
    scene.add(vent);

    // porch posts are solid
    DS3D.addCollider(ctx, -px - 0.12, -px + 0.12, porchZ - 0.12, porchZ + 0.12, 'post');
    DS3D.addCollider(ctx, px - 0.12, px + 0.12, porchZ - 0.12, porchZ + 0.12, 'post');

    return shellMesh;
  };
})();
