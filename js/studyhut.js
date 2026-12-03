/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;

  // A small timber study hut on the east side of the lot. Walking through the
  // open west door leads to the blackboard where the theory quiz starts.
  DS3D.buildStudyHut = function (scene, ctx) {
    const SGN = DS3D.signage;
    const cfg = DS3D.config.study;
    const cx = cfg.x;
    const cz = cfg.z;
    const halfX = 1.85;
    const halfZ = 1.85;
    const wallH = 2.5;
    const eave = wallH;
    const ridge = 3.4;

    const wood = SGN.woodTexture();
    const mat = new T.MeshLambertMaterial({ map: wood, vertexColors: true });
    const b = new DS3D.Batch(mat);

    // floor
    b.box(3.9, 0.12, 3.9, cx, 0.06, cz, '#dcc09a');
    // walls
    b.box(0.12, wallH, 3.7, cx + halfX, wallH / 2, cz, '#e6cdaa');       // east
    b.box(3.7, wallH, 0.12, cx, wallH / 2, cz - halfZ, '#e6cdaa');       // north
    b.box(3.7, wallH, 0.12, cx, wallH / 2, cz + halfZ, '#e6cdaa');       // south
    // west wall with a 1.2 m door opening
    for (const s of [-1, 1]) {
      b.box(0.12, wallH, 1.25, cx - halfX, wallH / 2, cz + s * 1.225, '#e6cdaa');
    }
    b.box(0.12, 0.4, 1.2, cx - halfX, 2.3, cz, '#e6cdaa');              // header
    // corner posts and door trim
    const post = '#c9a77f';
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.box(0.19, wallH, 0.19, cx + sx * halfX, wallH / 2, cz + sz * halfZ, post);
      }
    }
    for (const sz of [-1, 1]) {
      b.box(0.1, 2.1, 0.1, cx - halfX - 0.02, 1.05, cz + sz * 0.62, '#5f4228');
    }
    b.box(0.1, 0.1, 1.34, cx - halfX - 0.02, 2.12, cz, '#5f4228');

    // pitched roof, ridge running north-south
    const span = 2.25;
    const rise = ridge - eave;
    const slope = Math.sqrt(span * span + rise * rise);
    const angle = Math.atan2(rise, span);
    b.add('box', { x: cx + span / 2, y: (eave + ridge) / 2, z: cz, sx: slope, sy: 0.16, sz: 4.0, rz: -angle, color: '#9a6a45' });
    b.add('box', { x: cx - span / 2, y: (eave + ridge) / 2, z: cz, sx: slope, sy: 0.16, sz: 4.0, rz: angle, color: '#9a6a45' });
    b.box(0.24, 0.14, 4.0, cx, ridge + 0.03, cz, '#6f4a2f');
    for (const sx of [-1, 1]) {
      b.box(0.1, 0.2, 4.0, cx + sx * span, eave + 0.02, cz, '#c9a77f');
    }

    // stepping stones from the lot to the door
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      b.box(0.62, 0.03, 0.5, cx - 2.4 - t * 2.4, 0.015, cz - 0.2 + t * 0.5, '#b6aa98');
    }

    // ---- interior blackboard ----
    const bc = SGN.canvas(512, 256);
    const g = bc.x;
    g.fillStyle = '#1f4030';
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#d9c9a5';
    g.lineWidth = 10;
    g.strokeRect(10, 10, 492, 236);
    g.fillStyle = '#f2ecd8';
    g.textAlign = 'center';
    g.font = '900 58px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
    g.fillText('学习小屋', 256, 92);
    g.font = '700 34px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
    g.fillStyle = '#b9e3c4';
    g.fillText('科目一 · 科目四', 256, 150);
    g.font = '500 26px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
    g.fillStyle = '#d9e8d0';
    g.fillText('安全文明驾驶 · 刷题攒积分', 256, 196);
    const boardTex = SGN.tex(bc.c);
    b.box(0.06, 1.1, 2.02, cx + halfX - 0.05, 1.65, cz, '#5b3d24');
    const board = new T.Mesh(new T.PlaneGeometry(1.9, 0.98), new T.MeshBasicMaterial({ map: boardTex }));
    board.rotation.y = -Math.PI / 2;
    board.position.set(cx + halfX - 0.09, 1.65, cz);
    scene.add(board);

    // ---- points leaderboard on the north wall ----
    const lb = SGN.canvas(512, 300);
    const lbTex = SGN.tex(lb.c);
    const clipName = function (name, max) {
      const s = String(name || '学员');
      return s.length > max ? s.slice(0, max - 1) + '…' : s;
    };
    const paintBoard = function (rows) {
      const g = lb.x;
      g.clearRect(0, 0, 512, 300);
      g.fillStyle = '#14263d';
      g.fillRect(0, 0, 512, 300);
      g.strokeStyle = '#f7941e';
      g.lineWidth = 8;
      g.strokeRect(8, 8, 496, 284);
      g.textAlign = 'center';
      g.fillStyle = '#ffd08a';
      g.font = '900 42px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
      g.fillText('学习小屋 · 积分榜', 256, 58);
      g.strokeStyle = 'rgba(255,255,255,.16)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(34, 76);
      g.lineTo(478, 76);
      g.stroke();
      const list = Array.isArray(rows) ? rows : [];
      if (!list.length) {
        g.fillStyle = '#9fb4ca';
        g.font = '600 26px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
        g.fillText('还没有人上榜', 256, 158);
        g.fillStyle = '#ffd08a';
        g.font = '500 22px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
        g.fillText('刷题答对，积分就出现在这里', 256, 204);
      } else {
        const colors = ['#ffd76a', '#d7e1eb', '#e0a06a', '#b9c8d8', '#b9c8d8'];
        for (let i = 0; i < Math.min(5, list.length); i++) {
          const y = 118 + i * 38;
          g.textAlign = 'left';
          g.fillStyle = colors[i];
          g.font = '900 24px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
          g.fillText(String(i + 1), 44, y + 8);
          g.fillStyle = '#f2f7fc';
          g.font = '700 22px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
          g.fillText(clipName(list[i].name, 10), 92, y + 8);
          g.textAlign = 'right';
          g.fillStyle = colors[i];
          g.font = '900 24px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
          g.fillText(list[i].points + ' 分', 470, y + 8);
        }
      }
      lbTex.needsUpdate = true;
    };
    const lbZ = cz - halfZ + 0.075;
    b.box(1.98, 1.14, 0.05, cx, 1.68, lbZ + 0.015, '#3a2a1c');
    const lbMesh = new T.Mesh(new T.PlaneGeometry(1.84, 1.08), new T.MeshBasicMaterial({ map: lbTex }));
    lbMesh.position.set(cx, 1.68, lbZ + 0.05);
    scene.add(lbMesh);
    paintBoard(DS3D.study && DS3D.study.getLeaderboard ? DS3D.study.getLeaderboard(5) : []);
    if (DS3D.study) DS3D.study.onBoard = paintBoard;

    // ---- desk and study terminal ----
    const deskX = cx + 0.55;
    const deskZ = cz + 1.05;
    b.box(1.3, 0.08, 0.62, deskX, 0.8, deskZ, '#c99a63');
    for (const sx of [-0.55, 0.55]) {
      for (const sz of [-0.24, 0.24]) {
        b.box(0.07, 0.78, 0.07, deskX + sx, 0.39, deskZ + sz, '#8a6a48');
      }
    }
    b.box(0.14, 0.4, 0.42, cx + 0.05, 0.25, deskZ, '#8a6a48');
    const screen = new T.Mesh(new T.PlaneGeometry(0.52, 0.32), new T.MeshBasicMaterial({ color: '#9fe4ff' }));
    screen.rotation.y = -Math.PI / 2;
    screen.position.set(deskX - 0.24, 1.06, deskZ);
    scene.add(screen);
    b.box(0.05, 0.38, 0.58, deskX - 0.2, 1.06, deskZ, '#2b3038');

    // warm ceiling lamp
    b.box(0.16, 0.05, 0.16, cx, 2.36, cz, '#3b2b1c');
    b.cylinder(0.02, 0.22, cx, 2.47, cz, '#3b2b1c', 0, 0, 0, 8);

    const hut = b.build(scene);
    hut.matrixAutoUpdate = false;
    hut.updateMatrix();
    ctx.staticMeshes.push(hut);

    // gable triangles
    const gableTex = SGN.woodTexture();
    gableTex.repeat.set(0.3, 0.3);
    const gableMat = new T.MeshLambertMaterial({ map: gableTex, side: T.DoubleSide });
    const shape = new T.Shape();
    shape.moveTo(-2.3, eave);
    shape.lineTo(2.3, eave);
    shape.lineTo(0, ridge - 0.05);
    shape.closePath();
    const gableGeo = new T.ShapeGeometry(shape);
    for (const sz of [-1, 1]) {
      const gm = new T.Mesh(gableGeo, gableMat);
      gm.position.set(cx, 0, cz + sz * (halfZ + 0.06));
      gm.matrixAutoUpdate = false;
      gm.updateMatrix();
      scene.add(gm);
    }

    // glowing bulb + a small warm point light so the roofed interior is readable
    const bulb = new T.Mesh(new T.SphereGeometry(0.09, 10, 8), new T.MeshBasicMaterial({ color: '#ffd98a' }));
    bulb.position.set(cx, 2.3, cz);
    scene.add(bulb);
    const glow = new T.PointLight('#ffd9a0', 1.15, 9, 2);
    glow.position.set(cx, 2.2, cz);
    scene.add(glow);

    // sign over the door
    const sc = SGN.canvas(512, 160);
    const s = sc.x;
    s.fillStyle = '#13263d';
    s.fillRect(0, 0, 512, 160);
    s.strokeStyle = '#f7941e';
    s.lineWidth = 8;
    s.strokeRect(6, 6, 500, 148);
    s.fillStyle = '#ffd08a';
    s.textAlign = 'center';
    s.font = '900 62px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
    s.fillText('学习小屋', 256, 82);
    s.fillStyle = '#dbe7f2';
    s.font = '600 30px "Microsoft YaHei UI","Microsoft YaHei",SimHei,sans-serif';
    s.fillText('科一 · 科四 刷题闯关', 256, 128);
    const sign = new T.Mesh(
      new T.PlaneGeometry(1.55, 0.48),
      new T.MeshBasicMaterial({ map: SGN.tex(sc.c) })
    );
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(cx - halfX - 0.11, 2.3, cz);
    scene.add(sign);

    // colliders: walls, header posts and the desk
    const add = DS3D.addCollider;
    add(ctx, cx + halfX - 0.12, cx + halfX + 0.12, cz - halfZ, cz + halfZ, 'hut');
    add(ctx, cx - halfX, cx + halfX, cz - halfZ - 0.12, cz - halfZ + 0.12, 'hut');
    add(ctx, cx - halfX, cx + halfX, cz + halfZ - 0.12, cz + halfZ + 0.12, 'hut');
    add(ctx, cx - halfX - 0.12, cx - halfX + 0.12, cz - halfZ, cz - 0.6, 'hut');
    add(ctx, cx - halfX - 0.12, cx - halfX + 0.12, cz + 0.6, cz + halfZ, 'hut');
    add(ctx, deskX - 0.68, deskX + 0.68, deskZ - 0.35, deskZ + 0.35, 'desk');

    DS3D.studyHut = { x: cx, z: cz, radius: cfg.radius };
    return hut;
  };
})();
