/* global THREE, DS3D */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;

  function wingGeometry() {
    // A tapered swept wing, flat in the local XZ plane, inner edge at x = 0.
    const g = new T.BufferGeometry();
    const v = new Float32Array([
      0, 0, 0.13,
      0, 0, -0.13,
      0.62, 0.02, -0.19,
      0, 0, 0.13,
      0.62, 0.02, -0.19,
      0.56, 0.02, 0.1
    ]);
    g.setAttribute('position', new T.BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  }

  function buildPigeon() {
    const bird = new T.Group();
    bird.rotation.order = 'YXZ';

    const bodyMat = new T.MeshLambertMaterial({ color: '#e4eaf1' });
    const wingMat = new T.MeshLambertMaterial({ color: '#b9c7d6', side: T.DoubleSide });
    const tipMat = new T.MeshLambertMaterial({ color: '#94a5b8', side: T.DoubleSide });
    const beakMat = new T.MeshLambertMaterial({ color: '#d99a45' });

    const body = new T.Mesh(new T.SphereGeometry(0.22, 10, 8), bodyMat);
    body.scale.set(0.72, 0.66, 1.12);
    bird.add(body);

    const head = new T.Mesh(new T.SphereGeometry(0.125, 10, 8), bodyMat);
    head.position.set(0, 0.13, 0.24);
    bird.add(head);

    const neck = new T.Mesh(new T.SphereGeometry(0.15, 8, 6), bodyMat);
    neck.scale.set(0.85, 0.9, 0.8);
    neck.position.set(0, 0.06, 0.17);
    bird.add(neck);

    const beak = new T.Mesh(new T.ConeGeometry(0.045, 0.13, 6), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.12, 0.38);
    bird.add(beak);

    const tail = new T.Mesh(new T.BoxGeometry(0.19, 0.022, 0.3), tipMat);
    tail.position.set(0, 0.02, -0.34);
    tail.rotation.x = 0.16;
    bird.add(tail);

    const wings = [];
    [-1, 1].forEach(function (side) {
      const pivot = new T.Group();
      pivot.position.set(side * 0.075, 0.055, 0.03);
      const w = new T.Mesh(wingGeometry(), wingMat);
      if (side < 0) w.scale.x = -1;
      pivot.add(w);
      bird.add(pivot);
      wings.push({ pivot: pivot, side: side });
    });

    return { group: bird, wings: wings };
  }

  function buildPerchedOwl(scene) {
    const gltf = DS3D.models && DS3D.models.owl;
    if (!gltf) return null;
    const root = gltf.scene;
    root.traverse(function (o) {
      if (!o.isMesh) return;
      const src = Array.isArray(o.material) ? o.material : [o.material];
      const next = src.map(function (m) {
        if (!m) return m;
        const map = m.map || null;
        const lam = new T.MeshLambertMaterial({
          map: map,
          color: map ? '#ffffff' : (m.color ? m.color.clone() : '#ffffff'),
          side: m.side
        });
        m.dispose();
        return lam;
      });
      o.material = Array.isArray(o.material) ? next : next[0];
    });
    const box = new T.Box3().setFromObject(root);
    const size = box.getSize(new T.Vector3());
    root.scale.setScalar(0.52 / Math.max(0.05, size.y));
    root.position.set(21.0, 3.44, 10.15);
    root.rotation.y = -Math.PI / 2;
    root.name = 'perched-snowy-owl';
    scene.add(root);
    return root;
  }

  DS3D.createBirds = function (scene) {
    const pigeon = buildPigeon();
    const group = new T.Group();
    group.name = 'sky-pigeon';
    group.add(pigeon.group);
    group.scale.setScalar(1.15);
    scene.add(group);
    // 屋顶雪鸮已停用：老电脑性能不足，白色鸽子保留。
    // const owl = buildPerchedOwl(scene);
    const owl = null;

    const shadow = new T.Mesh(
      new T.CircleGeometry(0.42, 18),
      new T.MeshBasicMaterial({ color: '#1a2430', transparent: true, opacity: 0.16, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.055;
    scene.add(shadow);

    let a = Math.random() * Math.PI * 2;
    let flap = Math.random() * Math.PI * 2;
    let gliding = 0;

    return {
      group: group,
      owl: owl,
      update: function (dt) {
        a += dt * 0.33;
        const radius = 14.0 + Math.sin(a * 0.63) * 1.4;
        const cx = 0;
        const cz = 2.5;
        const x = cx + Math.cos(a) * radius;
        const z = cz + Math.sin(a) * radius;
        const y = 7.4 + Math.sin(a * 1.7) * 0.7;

        group.position.set(x, y, z);
        // The circular path runs counter-clockwise; face along the tangent.
        group.rotation.y = -a;
        group.rotation.x = -0.08 + Math.sin(a * 1.7) * 0.05;
        group.rotation.z = -0.24 + Math.sin(a * 2.1) * 0.05;

        // Flap most of the time; glide briefly so it reads as a real bird.
        gliding -= dt;
        if (gliding < 0) {
          if (Math.random() < dt * 0.35) gliding = 1.2 + Math.random() * 1.6;
        }
        const glidingNow = gliding > 0;
        flap += dt * (glidingNow ? 1.8 : 11.5);
        const wingAngle = glidingNow ? 0.16 : Math.sin(flap) * 0.8;
        for (let i = 0; i < pigeon.wings.length; i++) {
          const w = pigeon.wings[i];
          w.pivot.rotation.z = w.side > 0 ? wingAngle : -wingAngle;
          w.pivot.rotation.x = Math.sin(flap * 0.5) * 0.04;
        }
        pigeon.group.position.y = Math.sin(flap * 0.5) * 0.015;

        shadow.position.set(x, 0.055, z);
        shadow.material.opacity = 0.13 + Math.sin(a * 1.7) * 0.03;
      }
    };
  };
})();
