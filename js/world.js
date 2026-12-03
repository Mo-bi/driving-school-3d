/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const S = DS3D.config.store;
  const C = DS3D.config.colors;

  function addCollider(ctx, minX, maxX, minZ, maxZ, tag) {
    const c = { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ, tag: tag || 'solid', enabled: true };
    ctx.colliders.push(c);
    return c;
  }

  function planeMesh(ctx, texture, w, h, x, y, z, rx, ry, rz, opts) {
    const o = opts || {};
    const mat = o.lit
      ? new T.MeshLambertMaterial({ map: texture, side: o.side || T.FrontSide })
      : new T.MeshBasicMaterial({ map: texture, transparent: !!o.transparent, opacity: o.opacity === undefined ? 1 : o.opacity, depthWrite: o.depthWrite !== false, side: o.side || T.FrontSide });
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx || 0, ry || 0, rz || 0);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    if (o.renderOrder) mesh.renderOrder = o.renderOrder;
    ctx.scene.add(mesh);
    if (o.collider) {
      addCollider(ctx, x - w / 2, x + w / 2, z - 0.06, z + 0.06, 'glass');
    }
    return mesh;
  }

  DS3D.buildWorld = function (scene, ctx) {
    const litMat = DS3D.litMaterial();
    const batch = new DS3D.Batch(litMat);
    const SGN = DS3D.signage;

    // ---------------- floor ----------------
    const floorTex = SGN.terrazzo();
    const floor = new T.Mesh(new T.PlaneGeometry(S.w, S.d), new T.MeshLambertMaterial({ map: floorTex }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.005, 0);
    floor.matrixAutoUpdate = false;
    floor.updateMatrix();
    scene.add(floor);

    // outside apron (concrete) is built in exterior.js

    // ---------------- shell walls ----------------
    const t = S.wallT;
    // back wall
    batch.box(S.w + t * 2, S.h, t, 0, S.h / 2, S.backZ - t / 2, C.wall);
    addCollider(ctx, S.leftX - t, S.rightX + t, S.backZ - t, S.backZ, 'wall');

    // left wall
    batch.box(t, S.h, S.d, S.leftX - t / 2, S.h / 2, 0, C.wall);
    addCollider(ctx, S.leftX - t, S.leftX, S.backZ, S.frontZ, 'wall');

    // right wall with a window opening (z -1.55 .. 0.95, y 1.02 .. 2.42)
    const winZ0 = -1.55, winZ1 = 0.95, winY0 = 1.02, winY1 = 2.42;
    const rw = S.rightX + t / 2;
    batch.box(t, S.h, winZ0 - S.backZ, rw, S.h / 2, (winZ0 + S.backZ) / 2, C.wall);
    batch.box(t, S.h, S.frontZ - winZ1, rw, S.h / 2, (winZ1 + S.frontZ) / 2, C.wall);
    batch.box(t, winY0, winZ1 - winZ0, rw, winY0 / 2, (winZ0 + winZ1) / 2, C.wall);
    batch.box(t, S.h - winY1, winZ1 - winZ0, rw, (S.h + winY1) / 2, (winZ0 + winZ1) / 2, C.wall);
    addCollider(ctx, S.rightX, S.rightX + t, S.backZ, S.frontZ, 'wall');

    // window frame + glass. The frame ring straddles the wall cut edges by a
    // few centimetres: if it ends exactly on them, its faces are coplanar with
    // the wall reveal and flicker (z-fighting) along all four sides.
    batch.box(t + 0.06, 0.08, winZ1 - winZ0 + 0.16, rw, winY1 + 0.04, (winZ0 + winZ1) / 2, C.frame);
    batch.box(t + 0.06, 0.08, winZ1 - winZ0 + 0.16, rw, winY0 - 0.04, (winZ0 + winZ1) / 2, C.frame);
    batch.box(t + 0.045, winY1 - winY0 + 0.16, 0.08, rw, (winY0 + winY1) / 2, winZ0 - 0.02, C.frame);
    batch.box(t + 0.045, winY1 - winY0 + 0.16, 0.08, rw, (winY0 + winY1) / 2, winZ1 + 0.02, C.frame);
    batch.box(t + 0.03, winY1 - winY0, 0.05, rw, (winY0 + winY1) / 2, (winZ0 + winZ1) / 2, C.frame);
    const winMat = new T.MeshBasicMaterial({ color: '#cfe6ef', transparent: true, opacity: 0.2, depthWrite: false, side: T.DoubleSide });
    const win = new T.Mesh(new T.PlaneGeometry(winZ1 - winZ0 - 0.08, winY1 - winY0 - 0.08), winMat);
    win.rotation.y = -Math.PI / 2;
    win.position.set(S.rightX + t / 2, (winY0 + winY1) / 2, (winZ0 + winZ1) / 2);
    win.renderOrder = 2;
    scene.add(win);

    // front glass partitions and header
    const frontZ = S.frontZ;
    const glassTop = S.glassTop;
    const leftGlassW = S.doorX1 - S.leftX;
    const rightGlassW = S.rightX - S.doorX2;
    // bottom sill and top beam
    batch.box(S.w, 0.07, 0.1, 0, 0.035, frontZ, C.frame);
    batch.box(S.w, 0.07, 0.1, 0, glassTop, frontZ, C.frame);
    // vertical mullions
    batch.box(0.08, glassTop, 0.1, S.leftX, glassTop / 2, frontZ, C.frame);
    batch.box(0.08, glassTop, 0.1, S.doorX1, glassTop / 2, frontZ, C.frame);
    batch.box(0.08, glassTop, 0.1, S.doorX2, glassTop / 2, frontZ, C.frame);
    batch.box(0.08, glassTop, 0.1, S.rightX, glassTop / 2, frontZ, C.frame);
    // header above glass
    batch.box(S.w, S.h - glassTop, 0.14, 0, (S.h + glassTop) / 2, frontZ, C.wall);
    // sign lightbox
    batch.box(4.9, 0.78, 0.16, 0, glassTop + 0.48, frontZ + 0.10, '#12294a');
    batch.box(5.02, 0.06, 0.22, 0, glassTop + 0.9, frontZ + 0.10, C.orange || '#f7941e');
    // side pillars
    batch.box(0.1, S.h, 0.14, S.leftX - 0.02, S.h / 2, frontZ, C.wall);
    batch.box(0.1, S.h, 0.14, S.rightX + 0.02, S.h / 2, frontZ, C.wall);

    addCollider(ctx, S.leftX, S.doorX1, frontZ - 0.06, frontZ + 0.06, 'glass');
    addCollider(ctx, S.doorX2, S.rightX, frontZ - 0.06, frontZ + 0.06, 'glass');

    const glassMat = new T.MeshBasicMaterial({ color: '#d9eef4', transparent: true, opacity: 0.14, depthWrite: false, side: T.DoubleSide });
    const leftGlass = new T.Mesh(new T.PlaneGeometry(leftGlassW, glassTop - 0.12), glassMat);
    leftGlass.position.set((S.leftX + S.doorX1) / 2, glassTop / 2, frontZ);
    leftGlass.renderOrder = 2;
    scene.add(leftGlass);
    const rightGlass = new T.Mesh(new T.PlaneGeometry(rightGlassW, glassTop - 0.12), glassMat);
    rightGlass.position.set((S.doorX2 + S.rightX) / 2, glassTop / 2, frontZ);
    rightGlass.renderOrder = 2;
    scene.add(rightGlass);

    // contact sticker with WeChat QR + phone, on the fixed glass beside the door
    planeMesh(ctx, SGN.contactSticker(), 0.48, 0.6, -0.55, 1.55, frontZ + 0.012, 0, 0, 0, {
      transparent: true, depthWrite: false, renderOrder: 3
    });

    // ---------------- door ----------------
    const door = buildDoor(scene, ctx, batch);
    ctx.door = door;

    // ---------------- ceiling ----------------
    const ceilTex = SGN.ceilingTexture();
    const ceil = new T.Mesh(new T.PlaneGeometry(S.w, S.d), new T.MeshLambertMaterial({ map: ceilTex, side: T.FrontSide }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, S.h - 0.01, 0);
    ceil.matrixAutoUpdate = false;
    ceil.updateMatrix();
    scene.add(ceil);
    // light panels
    const panelMat = new T.MeshBasicMaterial({ color: '#fff6df' });
    for (let i = 0; i < 3; i++) {
      const p = new T.Mesh(new T.PlaneGeometry(1.35, 0.32), panelMat);
      p.rotation.x = Math.PI / 2;
      p.position.set(0, S.h - 0.03, -2.1 + i * 2.1);
      scene.add(p);
    }

    // ---------------- skirting ----------------
    batch.box(S.w, 0.09, 0.03, 0, 0.045, S.backZ + 0.015, '#d8d4cb');
    batch.box(0.03, 0.09, S.d, S.leftX + 0.015, 0.045, 0, '#d8d4cb');
    batch.box(0.03, 0.09, S.d, S.rightX - 0.015, 0.045, 0, '#d8d4cb');

    // ---------------- signage / boards ----------------
    planeMesh(ctx, SGN.storeSign(), 4.82, 0.72, 0, glassTop + 0.48, frontZ + 0.19, 0, 0, 0);

    const flow = SGN.blueBoard('flow');
    planeMesh(ctx, flow, 2.42, 1.36, -1.28, 1.86, S.backZ + 0.012, 0, 0, 0);
    const eye = SGN.blueBoard('eye');
    planeMesh(ctx, eye, 0.98, 1.36, 0.34, 1.98, S.backZ + 0.012, 0, 0, 0);
    const signs = SGN.blueBoard('signs');
    planeMesh(ctx, signs, 1.54, 0.92, 1.66, 1.72, S.backZ + 0.012, 0, 0, 0);

    const price = SGN.priceBoard();
    planeMesh(ctx, price, 1.5, 1.13, S.rightX - 0.012, 1.78, 2.28, 0, -Math.PI / 2, 0);

    // welcome banners on fixed glass
    const banner = SGN.welcomeBanner();
    planeMesh(ctx, banner, 2.1, 0.26, (S.leftX + S.doorX1) / 2, 0.44, frontZ - 0.02, 0, 0, 0);
    planeMesh(ctx, banner, 0.78, 0.26, (S.doorX2 + S.rightX) / 2, 0.44, frontZ - 0.02, 0, 0, 0);

    // pennants on the left wall
    const pennantTexts = [['精心教学', '学员赠'], ['耐心指导', '学员赠'], ['学员至上', '学员赠'], ['技术过硬', '学员赠'], ['服务热情', '学员赠']];
    const pennantTex = pennantTexts.map(p => SGN.pennant(p[0], p[1]));
    for (let i = 0; i < pennantTex.length; i++) {
      planeMesh(ctx, pennantTex[i], 0.42, 1.28, S.leftX + 0.02, 1.9, -2.0 + i * 0.92, 0, Math.PI / 2, 0);
    }
    // Right wall kept clear so the registration boards stay readable.

    // curtain / red hanging decoration near the door
    batch.cylinder(0.05, 0.5, -0.4, 2.46, frontZ - 0.15, C.red, 0, 0, 0, 8);
    batch.box(0.22, 0.3, 0.02, -0.4, 2.2, frontZ - 0.15, C.red);

    // ---------------- build shell mesh ----------------
    const shell = batch.build(scene);
    ctx.wallMesh = shell;
    ctx.staticMeshes.push(shell);

    // Timber campground shell (roof, porch, cladding) in js/shell.js.
    if (DS3D.buildShell) DS3D.buildShell(scene, ctx);

    // Neighbour shopfronts are replaced by the campground island in js/camp.js.
    return { door: door, floor: floor };
  };

  function buildDoor(scene, ctx, shellBatch) {
    const frontZ = S.frontZ;
    const w = (S.doorX2 - S.doorX1) / 2;
    const h = S.doorH;
    const door = { open: false, t: 0, group: null, leaves: [], collider: null, center: new T.Vector3((S.doorX1 + S.doorX2) / 2, 1.35, frontZ) };
    door.collider = addCollider(ctx, S.doorX1, S.doorX2, frontZ - 0.07, frontZ + 0.07, 'door');

    const glassMat = new T.MeshBasicMaterial({ color: '#d9eef4', transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide });
    const frameMat = DS3D.litMaterial();
    const SGN = DS3D.signage;

    function leaf(hingeX, dir) {
      const g = new T.Group();
      g.position.set(hingeX, 0, frontZ);
      scene.add(g);
      const b = new DS3D.Batch(frameMat);
      const cx = dir * w / 2;
      // frame
      b.box(w, 0.06, 0.05, cx, 0.03, 0, C.frame);
      b.box(w, 0.06, 0.05, cx, h - 0.03, 0, C.frame);
      b.box(0.045, h, 0.05, dir * 0.022, h / 2, 0, C.frame);
      b.box(0.045, h, 0.05, dir * (w - 0.022), h / 2, 0, C.frame);
      // middle rail
      b.box(w, 0.035, 0.045, cx, 0.88, 0, C.frame);
      // handle
      b.cylinder(0.018, 0.5, dir * (w - 0.12), 1.05, 0.06, '#d8dde1', 0, 0, 0, 8);
      b.build(g);
      const glass = new T.Mesh(new T.PlaneGeometry(w - 0.1, h - 0.12), glassMat);
      glass.position.set(cx, h / 2, 0);
      glass.renderOrder = 2;
      g.add(glass);
      return g;
    }

    const left = leaf(S.doorX1, 1);
    const right = leaf(S.doorX2, -1);
    door.leaves = [left, right];
    door.group = new T.Group();
    // decal on the right leaf (near the handle)
    const decal = new T.Mesh(new T.PlaneGeometry(w - 0.12, w - 0.12), new T.MeshBasicMaterial({
      map: SGN.doorDecal(), transparent: true, depthWrite: false, side: T.DoubleSide
    }));
    decal.position.set(-w / 2, 1.25, 0.04);
    decal.renderOrder = 3;
    right.add(decal);

    return door;
  }

  function buildNeighbors(scene, ctx, litMat) {
    const b = new DS3D.Batch(litMat);
    const frontZ = S.frontZ;
    // left neighbor
    b.box(2.9, 3.25, 0.3, -4.15, 1.62, frontZ - 0.16, '#ded9cf');
    b.box(2.5, 2.95, 0.08, -4.15, 1.47, frontZ + 0.02, '#8d8780');
    b.box(2.9, 0.5, 0.22, -4.15, 3.05, frontZ + 0.02, '#3d4650');
    b.box(0.9, 0.36, 0.06, -4.55, 2.6, frontZ + 0.09, '#d8d4cc');
    // right neighbor
    b.box(2.9, 3.25, 0.3, 4.15, 1.62, frontZ - 0.16, '#ded9cf');
    b.box(2.5, 2.95, 0.08, 4.15, 1.47, frontZ + 0.02, '#9aa0a3');
    b.box(2.9, 0.5, 0.22, 4.15, 3.05, frontZ + 0.02, '#3d4650');
    // store front step
    b.box(5.3, 0.12, 0.7, 0, 0.06, frontZ + 0.34, '#9b978f');
    b.build(scene);

    addCollider(ctx, -5.6, -2.7, frontZ - 0.32, frontZ + 0.04, 'neighbor');
    addCollider(ctx, 2.7, 5.6, frontZ - 0.32, frontZ + 0.04, 'neighbor');
    // side building walls (so you cannot walk behind the shop through the sides)
    addCollider(ctx, -5.6, -2.7, -4.2, frontZ, 'neighbor');
    addCollider(ctx, 2.7, 5.6, -4.2, frontZ, 'neighbor');
  }

  DS3D.updateDoor = function (door, dt) {
    if (!door) return;
    const target = door.open ? 1 : 0;
    const speed = 5.2;
    if (door.t < target) door.t = Math.min(target, door.t + dt * speed);
    else if (door.t > target) door.t = Math.max(target, door.t - dt * speed);
    const e = door.t * door.t * (3 - 2 * door.t);
    door.leaves[0].rotation.y = -e * 1.92;
    door.leaves[1].rotation.y = e * 1.92;
    if (door.collider) door.collider.enabled = door.t < 0.18;
  };

  DS3D.addCollider = addCollider;
  DS3D.planeMesh = planeMesh;
})();
