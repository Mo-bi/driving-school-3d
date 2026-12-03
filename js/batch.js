/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;

  const templates = {
    box: new T.BoxGeometry(1, 1, 1),
    plane: new T.PlaneGeometry(1, 1),
    cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 14),
    cylinder8: new T.CylinderGeometry(0.5, 0.5, 1, 8),
    cone: new T.ConeGeometry(0.5, 1, 12),
    sphere: new T.SphereGeometry(0.5, 14, 10),
    torus: new T.TorusGeometry(0.5, 0.14, 8, 18),
    circle: new T.CircleGeometry(0.5, 20)
  };

  function colored(geometry, color) {
    const count = geometry.attributes.position.count;
    const c = new T.Color(color);
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    geometry.setAttribute('color', new T.BufferAttribute(arr, 3));
    return geometry;
  }

  function ensure(geometry) {
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    if (!geometry.attributes.uv) {
      const count = geometry.attributes.position.count;
      geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return geometry;
  }

  function makeMatrix(x, y, z, rx, ry, rz, sx, sy, sz) {
    const m = new T.Matrix4();
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
    const p = new T.Vector3(x || 0, y || 0, z || 0);
    const s = new T.Vector3(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
    m.compose(p, q, s);
    return m;
  }

  class Batch {
    constructor(material) {
      this.material = material;
      this.parts = [];
      this.vertices = 0;
    }

    add(template, opts) {
      const o = opts || {};
      const src = templates[template] || template;
      let geo = src.index ? src.toNonIndexed() : src.clone();
      const m = makeMatrix(o.x, o.y, o.z, o.rx, o.ry, o.rz, o.sx, o.sy, o.sz);
      geo.applyMatrix4(m);
      ensure(geo);
      colored(geo, o.color === undefined ? '#ffffff' : o.color);
      this.parts.push(geo);
      this.vertices += geo.attributes.position.count;
      return this;
    }

    box(w, h, d, x, y, z, color, rx, ry, rz) {
      return this.add('box', { x, y, z, rx, ry, rz, sx: w, sy: h, sz: d, color });
    }

    plane(w, h, x, y, z, color, rx, ry, rz) {
      return this.add('plane', { x, y, z, rx, ry, rz, sx: w, sy: h, sz: 1, color });
    }

    cylinder(r, h, x, y, z, color, rx, ry, rz, segments) {
      return this.add(segments === 8 ? 'cylinder8' : 'cylinder', {
        x, y, z, rx, ry, rz, sx: r * 2, sy: h, sz: r * 2, color
      });
    }

    sphere(r, x, y, z, color, sx, sy, sz) {
      return this.add('sphere', {
        x, y, z, sx: (sx === undefined ? 1 : sx) * r * 2,
        sy: (sy === undefined ? 1 : sy) * r * 2, sz: (sz === undefined ? 1 : sz) * r * 2, color
      });
    }

    build(scene) {
      if (!this.parts.length) return null;
      let total = 0;
      for (const g of this.parts) total += g.attributes.position.count;

      const pos = new Float32Array(total * 3);
      const nor = new Float32Array(total * 3);
      const uv = new Float32Array(total * 2);
      const col = new Float32Array(total * 3);

      let p = 0, u = 0;
      for (const g of this.parts) {
        const n = g.attributes.position.count;
        pos.set(g.attributes.position.array, p);
        nor.set(g.attributes.normal.array, p);
        col.set(g.attributes.color.array, p);
        uv.set(g.attributes.uv.array, u);
        p += n * 3;
        u += n * 2;
        g.dispose();
      }

      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.BufferAttribute(pos, 3));
      geometry.setAttribute('normal', new T.BufferAttribute(nor, 3));
      geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geometry.setAttribute('color', new T.BufferAttribute(col, 3));
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();

      const mesh = new T.Mesh(geometry, this.material);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      if (scene) scene.add(mesh);
      this.parts.length = 0;
      return mesh;
    }
  }

  DS3D.Batch = Batch;
  DS3D.templates = templates;
  DS3D.makeMatrix = makeMatrix;
  DS3D.litMaterial = function (opts) {
    return new T.MeshLambertMaterial(Object.assign({ vertexColors: true }, opts || {}));
  };
  DS3D.flatMaterial = function (opts) {
    return new T.MeshBasicMaterial(Object.assign({ vertexColors: true }, opts || {}));
  };
})();
