/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;

  // The Polyfork terrain already ships with a flat 12 x 12 m pad at the
  // origin (world y = 0). We flatten a larger apron under the store and lot
  // so the driving area stays perfectly level, then let the island fall away
  // outside it.
  const FLAT = { x0: -26, x1: 26, z0: -14, z1: 20.5, blend: 2.6, y: -0.06 };
  // The south bank drops into the lake right behind the lot fence, so the
  // water and the dock are part of the view instead of a distant backdrop.
  const SHORE = { x0: -28, x1: 30, z0: 20.5, run: 4.2, bed: -5.4 };

  function smooth(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
  }

  function bake(mesh) {
    const g = mesh.geometry.clone();
    mesh.updateWorldMatrix(true, false);
    g.applyMatrix4(mesh.matrixWorld);
    return g;
  }

  function flatten(g) {
    const p = g.attributes.position;
    const blend = FLAT.blend;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const dx = Math.max(FLAT.x0 - x, 0, x - FLAT.x1);
      const dz = Math.max(FLAT.z0 - z, 0, z - FLAT.z1);
      if (dx <= 0 && dz <= 0) {
        p.setY(i, 0);
        continue;
      }
      // South of the lot, plane a clean bank down into the lake bed. The
      // island's own south lobe is already below water, so this only removes
      // the bumps that used to break the shoreline.
      if (z > FLAT.z1 && x > SHORE.x0 && x < SHORE.x1) {
        const t = (z - SHORE.z0) / SHORE.run;
        p.setY(i, SHORE.bed * smooth(t));
        continue;
      }
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < blend) {
        const s = smooth(d / blend);
        p.setY(i, p.getY(i) * s);
      }
    }
    p.needsUpdate = true;
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }

  function collect(list, root, x, y, z, ry, s) {
    root.position.set(x, y, z);
    root.rotation.set(0, ry || 0, 0);
    root.scale.setScalar(s || 1);
    root.updateMatrixWorld(true);
    root.traverse(function (o) {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      list.push(g);
    });
  }

  function merge(list) {
    let vCount = 0;
    let iCount = 0;
    for (const g of list) {
      const n = g.attributes.position.count;
      vCount += n;
      iCount += g.index ? g.index.count : n;
    }
    const pos = new Float32Array(vCount * 3);
    const nor = new Float32Array(vCount * 3);
    const col = new Float32Array(vCount * 3);
    const idx = new Uint32Array(iCount);
    let vo = 0;
    let io = 0;
    for (const g of list) {
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const c = g.attributes.color;
      pos.set(p.array, vo * 3);
      if (n) nor.set(n.array, vo * 3);
      if (c) {
        if (c.itemSize === 3) {
          col.set(c.array, vo * 3);
        } else {
          for (let k = 0; k < p.count; k++) {
            col[(vo + k) * 3] = c.array[k * c.itemSize];
            col[(vo + k) * 3 + 1] = c.array[k * c.itemSize + 1];
            col[(vo + k) * 3 + 2] = c.array[k * c.itemSize + 2];
          }
        }
      } else {
        col.fill(1, vo * 3, (vo + p.count) * 3);
      }
      if (g.index) {
        const src = g.index.array;
        for (let k = 0; k < src.length; k++) idx[io++] = src[k] + vo;
      } else {
        for (let k = 0; k < p.count; k++) idx[io++] = vo + k;
      }
      vo += p.count;
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('color', new T.BufferAttribute(col, 3));
    out.setIndex(new T.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    return out;
  }

  DS3D.buildCamp = function (scene, ctx) {
    const models = (DS3D.models && DS3D.models.camp) || null;
    if (!models) return null;

    const groundMesh = new T.Mesh(
      (function () {
        const src = models.terrain.scene;
        src.updateMatrixWorld(true);
        let land = null;
        src.traverse(function (o) {
          if (!o.isMesh) return;
          const transparent = o.material && o.material.transparent;
          const g = bake(o);
          if (transparent) {
            // water is added separately below
            o.userData.__bakedWater = g;
          } else if (!land) {
            flatten(g);
            land = g;
          }
        });
        return land;
      })(),
      new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
    );
    groundMesh.position.y = FLAT.y;
    groundMesh.matrixAutoUpdate = false;
    groundMesh.updateMatrix();
    scene.add(groundMesh);
    groundMesh.updateMatrixWorld(true);

    // water surface, kept as its own transparent mesh
    let water = null;
    models.terrain.scene.traverse(function (o) {
      if (!o.isMesh || !o.userData.__bakedWater) return;
      const g = o.userData.__bakedWater;
      delete o.userData.__bakedWater;
      water = new T.Mesh(g, new T.MeshLambertMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.84,
        flatShading: true,
        depthWrite: false
      }));
      water.position.y = FLAT.y;
      water.renderOrder = 1;
      water.matrixAutoUpdate = false;
      water.updateMatrix();
      scene.add(water);
    });

    const ray = new T.Raycaster();
    const down = new T.Vector3(0, -1, 0);
    function heightAt(x, z) {
      ray.set(new T.Vector3(x, 40, z), down);
      const hit = ray.intersectObject(groundMesh, false);
      return hit.length ? hit[0].point.y : FLAT.y;
    }

    const parts = [];
    const C = models;
    const pine = C.pine.scene;
    const cabinLog = C.cabinLog.scene;
    const cabinA = C.cabinA.scene;
    const campfire = C.campfire.scene;
    const picnic = C.picnicTable.scene;
    const stringLights = C.stringLights.scene;
    const dock = C.dock.scene;
    const skiff = C.skiff.scene;
    const tentRidge = C.tentRidge.scene;
    const tentWall = C.tentWall.scene;
    const woodpile = C.woodpile.scene;
    const chair = C.campChair.scene;

    // Pines ring the clearing. Those on the flattened apron stand at y = 0;
    // the outer ones settle onto the natural terrain.
    const pines = [
      [-17.2, -6.5, 1.15, 0.2], [-24.5, 0.5, 1.3, 1.2], [-28.5, 12.5, 1.2, 2.2],
      [17.4, 16.5, 1.1, 0.7], [24.8, 9.5, 1.05, 1.8], [28.6, 1.5, 1.15, 2.6],
      [-18.5, -16.5, 1.0, 0.9], [21.5, -17.5, 1.1, 1.7], [-30.5, -3.5, 1.15, 2.3],
      [31.5, 18.5, 1.25, 1.1], [-31.5, 19.5, 1.2, 0.35], [3.5, -17.5, 1.0, 2.7]
    ];
    for (const p of pines) {
      collect(parts, pine, p[0], heightAt(p[0], p[1]) + 0.02, p[1], p[3], p[2]);
    }

    // Cabins: the A-frame on the west lawn, the log cabin behind the school.
    collect(parts, cabinA, -21.5, heightAt(-21.5, 7.5) + 0.02, 7.5, 0.75, 1);
    collect(parts, cabinLog, 20.5, heightAt(20.5, -7) + 0.02, -7, -0.45, 1);

    // Campfire + picnic table on the west lawn, inside the treeline.
    collect(parts, campfire, -18.6, heightAt(-18.6, 13.4) + 0.02, 13.4, 0.4, 1);
    collect(parts, picnic, -22.4, heightAt(-22.4, 11.2) + 0.02, 11.2, 0.45, 1);

    // Tents, firewood and camp chairs on the west lawn.
    collect(parts, tentRidge, -19.5, heightAt(-19.5, 16.2) + 0.02, 16.2, 2.86, 1.05);
    collect(parts, tentWall, -23.4, heightAt(-23.4, 4.4) + 0.02, 4.4, 1.25, 0.95);
    collect(parts, woodpile, -19.9, heightAt(-19.9, 11.0) + 0.02, 11.0, 0.9, 1);
    collect(parts, chair, -17.0, heightAt(-17.0, 12.4) + 0.02, 12.4, 2.9, 1);
    collect(parts, chair, -20.3, heightAt(-20.3, 15.0) + 0.02, 15.0, 0.4, 1);

    // String lights across the storefront and along the west lawn.
    collect(parts, stringLights, -17.6, 0.02, 9.5, Math.PI / 2, 1.0);

    // Dock run from the south bank into the lake. Deck top sits at y = 0.6
    // in the model, so the root is dropped to just above the water surface.
    for (let i = 0; i < 5; i++) {
      collect(parts, dock, 8, -4.56, 23.6 + i * 2.0, 0, 1);
    }
    // Rowboat beside the end of the dock.
    collect(parts, skiff, 11.4, -4.32, 31.2, 0.5, 1);

    const mesh = new T.Mesh(merge(parts), new T.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true
    }));
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    scene.add(mesh);

    // A wide calm-water plane fills the lake out to the horizon; the
    // detailed shoreline mesh sits just above it.
    const sea = new T.Mesh(
      new T.PlaneGeometry(400, 400),
      new T.MeshLambertMaterial({ color: '#3d6b86', transparent: true, opacity: 0.92, depthWrite: false })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, -4.02, 30);
    sea.renderOrder = 0;
    sea.matrixAutoUpdate = false;
    sea.updateMatrix();
    scene.add(sea);

    // Distant tree-covered hills give the lake a far shore instead of an
    // empty horizon. They sit beyond the lake mesh, so no shadows or
    // colliders are needed.
    const far = new DS3D.Batch(new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    const hills = [
      [-52, 92, 9, 9, '#5d7a5e'], [-30, 96, 10, 11, '#5a775b'],
      [-8, 98, 10, 12, '#57735a'], [14, 97, 9, 10, '#5d7a5e'],
      [36, 94, 9, 9, '#5a775b'], [54, 88, 8, 8, '#5d7a5e'],
      [68, 78, 8, 8, '#57735a'], [72, 62, 8, 7, '#5a775b'],
      [72, 44, 8, 7, '#5d7a5e'], [70, 26, 8, 6, '#5a775b'],
      [-62, 86, 8, 7, '#5a775b']
    ];
    for (const h of hills) {
      far.add('cone', {
        x: h[0], y: -4.4 + h[3] / 2, z: h[1],
        sx: h[2] * 2, sy: h[3], sz: h[2] * 2, color: h[4]
      });
    }
    const farMesh = far.build(scene);
    farMesh.matrixAutoUpdate = false;
    farMesh.updateMatrix();

    // Soft aerial haze so the far shore melts into the sky.
    if (!scene.fog) scene.fog = new T.Fog('#dfe9ee', 45, 150);

    // Invisible boundary around the level apron so the walker cannot leave
    // the flat area and float over the island.
    const add = DS3D.addCollider;
    add(ctx, FLAT.x0 - 0.2, FLAT.x0 + 0.2, FLAT.z0, FLAT.z1, 'camp-edge');
    add(ctx, FLAT.x1 - 0.2, FLAT.x1 + 0.2, FLAT.z0, FLAT.z1, 'camp-edge');
    add(ctx, FLAT.x0, FLAT.x1, FLAT.z0 - 0.2, FLAT.z0 + 0.2, 'camp-edge');

    // Solid footprints for the campground so the walker and the car cannot
    // pass through cabins, tents, the fire pit or the big pines.
    const solids = [
      [-23.6, -19.4, 5.4, 9.6, 'cabin'],
      [18.3, 22.7, -9.2, -4.8, 'cabin'],
      [-21.2, -17.8, 14.6, 17.8, 'tent'],
      [-25.0, -21.8, 2.8, 6.0, 'tent'],
      [-19.7, -17.5, 12.3, 14.5, 'fire'],
      [-23.7, -21.1, 10.3, 12.1, 'picnic'],
      [-20.6, -19.2, 10.6, 11.4, 'wood'],
      [-17.4, -16.6, 12.0, 12.8, 'chair'],
      [-20.7, -19.9, 14.6, 15.4, 'chair'],
      [-24.95, -24.05, 0.05, 0.95, 'pine'],
      [-17.65, -16.75, -6.95, -6.05, 'pine'],
      [16.95, 17.85, 16.05, 16.95, 'pine'],
      [24.35, 25.25, 9.05, 9.95, 'pine']
    ];
    for (const s of solids) add(ctx, s[0], s[1], s[2], s[3], s[4]);

    return { ground: groundMesh, water: water, props: mesh, heightAt: heightAt };
  };
})();
