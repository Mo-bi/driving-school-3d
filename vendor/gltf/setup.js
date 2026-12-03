/* ES module: load GLB assets with the official three.js GLTFLoader. */
import { GLTFLoader } from './GLTFLoader.js';

const DS3D = window.DS3D;
const loader = new GLTFLoader();

function load(url) {
  return new Promise(function (resolve, reject) {
    loader.load(url, resolve, undefined, reject);
  });
}

DS3D.modelsReady = Promise.all([
  load('assets/models/sports-car.glb?v=1'),
  load('assets/models/child.glb?v=5'),
  // 猫咪模型已停用（老电脑性能），保留占位以维持数组下标。
  Promise.resolve(null),
  load('assets/models/camp/terrain.glb'),
  load('assets/models/camp/pine.glb'),
  load('assets/models/camp/dock.glb'),
  load('assets/models/camp/cabin-a.glb'),
  load('assets/models/camp/cabin-log.glb'),
  load('assets/models/camp/skiff.glb'),
  load('assets/models/camp/string-lights.glb'),
  load('assets/models/camp/campfire.glb'),
  load('assets/models/camp/picnic-table.glb'),
  load('assets/models/camp/tent-ridge.glb'),
  load('assets/models/camp/tent-wall.glb'),
  load('assets/models/camp/woodpile.glb'),
  load('assets/models/camp/camp-chair.glb'),
  // 雪鸮模型已停用（老电脑性能），保留占位。
  Promise.resolve(null)
]).then(function (results) {
  return {
    car: results[0],
    person: results[1],
    cat: results[2],
    owl: results[16],
    camp: {
      terrain: results[3],
      pine: results[4],
      dock: results[5],
      cabinA: results[6],
      cabinLog: results[7],
      skiff: results[8],
      stringLights: results[9],
      campfire: results[10],
      picnicTable: results[11],
      tentRidge: results[12],
      tentWall: results[13],
      woodpile: results[14],
      campChair: results[15]
    }
  };
});
