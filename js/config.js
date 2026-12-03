/* global THREE */
(function () {
  'use strict';

  const DS3D = window.DS3D = window.DS3D || {};

  // All dimensions are metres. Store front faces +Z; the practice lot is +Z.
  const store = {
    w: 5.2,
    d: 7.5,
    h: 3.0,
    frontZ: 3.75,
    backZ: -3.75,
    leftX: -2.6,
    rightX: 2.6,
    wallT: 0.14,
    doorX1: 0.24,
    doorX2: 1.68,
    doorH: 2.28,
    glassTop: 2.62
  };

  const lot = { x0: -14, x1: 14, z0: 3.75, z1: 20.5 };
  // The whole flat campground apron is walkable, not just the practice lot.
  const walk = { x0: -25.2, x1: 25.2, z0: -13.2, z1: 20.0 };
  // Study hut east of the ring track, on the grass between the track and the
  // camp boundary. Its west door faces the track.
  const study = { x: 21.0, z: 11.6, radius: 2.05 };
  // A wide ring road around the store and practice pad. Coins float over the
  // centre line; the study hut sits just outside the outer rail.
  const track = {
    x: 0, z: 2.5,
    inner: 10.8, outer: 16.8,
    coinRadius: 13.8, coinCount: 18
  };

  DS3D.config = {
    store: store,
    lot: lot,
    walk: walk,
    study: study,
    track: track,

    spawn: { x: 1.0, z: 7.2, yaw: Math.PI },
    carStart: { x: 6.6, z: 10.6, yaw: -2.05 },

    colors: {
      wall: '#f2efe8',
      wallCool: '#e7e3da',
      floor: '#b9b6ae',
      floorDark: '#8e8b84',
      ceiling: '#f4f2ec',
      frame: '#6c7278',
      glass: '#cfe4ea',
      wood: '#8a5a34',
      woodDark: '#5f3d24',
      sofa: '#9b5a3c',
      cushion: '#d9833c',
      blueBoard: '#173b74',
      red: '#c8342a',
      gold: '#d8a44a',
      black: '#20242a',
      tire: '#17191d',
      carRed: '#c93a2c',
      carOrange: '#f08a24',
      concrete: '#a9a6a0',
      brick: '#8f5a45',
      leaf: '#4f7c3e',
      metal: '#7b858c'
    },

    player: {
      radius: 0.38,
      eye: 1.45,
      walk: 2.45,
      run: 4.35,
      turn: 12
    },

    car: {
      accel: 7.4,
      reverseAccel: 4.2,
      topSpeed: 12.5,
      reverseTop: 4.5,
      brake: 14,
      drag: 0.72,
      steerResponse: 15,
      steerRate: 1.42,
      grip: 6.4,
      radius: 1.05,
      enterDistance: 3.2
    },

    camera: {
      walkDistance: 4.2,
      walkHeight: 1.62,
      walkPitch: -0.13,
      driveNear: { back: 7.2, height: 3.0, lead: 8.0, fov: 58 },
      driveFar: { back: 9.2, height: 4.0, lead: 9.0, fov: 60 },
      hood: { back: 0, height: 1.42, lead: 22, fov: 66 }
    },

    quality: {
      // Low tier is tuned for the Intel HD Win7 shop PC: ~800x450 internal
      // buffer, which holds ~40 fps there without the resolution pumping.
      low: { pixels: 400000, ratio: 1.0, label: '低' },
      balanced: { pixels: 970000, ratio: 1.5, label: '均衡' },
      high: { pixels: 1700000, ratio: 2.0, label: '高' }
    },

    hotspots: [
      {
        id: 'facade',
        label: '门头',
        pos: [0.4, 2.86, 3.98],
        title: '周周·多多驾校 · 门店',
        kicker: '门头 / 招牌',
        text: '沿街的玻璃门面，门口就是练车场。招牌上写着「周周·多多驾校」，白天来报名、练车都方便。',
        note: '以门店现场为准。'
      },
      {
        id: 'counter',
        label: '报名咨询台',
        pos: [1.55, 1.32, 1.15],
        title: '报名咨询台',
        kicker: '报名 / 咨询',
        text: '前台可以咨询班型、报名资料和练车安排。电脑里是报名流程和学员档案，墙上贴着报名所需材料。',
        note: '具体材料与价格以门店当天公示为准。'
      },
      {
        id: 'simulator',
        label: '模拟驾驶区',
        pos: [0.95, 1.28, -1.55],
        title: '模拟驾驶区',
        kicker: '模拟器 / 科目二',
        text: '三台模拟驾驶器，方向盘、油门、刹车和显示器都齐。第一次上车前可以先在这里熟悉操作。',
        note: '模拟器可用于熟悉方向盘、离合与科目二点位。'
      },
      {
        id: 'boards',
        label: '课程与流程',
        pos: [-1.45, 2.0, -3.52],
        title: '学车报名流程',
        kicker: '课程 / 流程 / 价格',
        text: '后墙的蓝色展板写着报名流程、所需资料和考试科目。旁边是交通标志和视力表，报名前可以先看一遍。',
        note: '经济班 3880、普通班 4280、无忧班 4680；C2 在 C1 基础上 +300，资料费 109。以门店最新公示为准。'
      },
      {
        id: 'pennants',
        label: '教练团队',
        pos: [-2.42, 2.05, 0.1],
        title: '教练团队',
        kicker: '锦旗 / 教练',
        text: '墙上挂满了学员送来的锦旗。门店教练周丽丹，会按学员时间安排练车和车辆，练车可以提前预约。',
        note: '教练：周丽丹 · 车辆与排班以门店实际安排为准。'
      },
      {
        id: 'lot',
        label: '练车场',
        pos: [6.4, 1.35, 9.8],
        title: '练车场',
        kicker: '练车 / 科目二',
        text: '出门就是水泥练车场，画了倒车入库和侧方停车的线。红色教练车就停在场上，可以按 E 上车开一圈。',
        note: '开车时 W 油门、S 刹车/倒车、A/D 转向、空格手刹。'
      }
    ],

    tour: {
      duration: 72,
      points: [
        [0.0, 1.95, 12.8], [0.9, 1.85, 7.0], [1.0, 1.72, 4.35],
        [1.0, 1.66, 3.1], [0.8, 1.62, 1.2], [-0.6, 1.6, -1.1],
        [-1.15, 1.58, -1.5], [0.2, 1.55, -0.7], [1.15, 1.55, 0.6],
        [0.2, 1.65, 2.6], [0.95, 1.7, 4.25], [1.5, 1.8, 6.4],
        [3.6, 1.85, 7.6], [6.8, 1.95, 9.0], [9.0, 2.0, 12.0],
        [5.0, 2.0, 14.0], [1.2, 2.0, 14.2]
      ],
      targets: [
        [0.0, 1.9, 3.8], [1.0, 1.75, 3.7], [1.0, 1.7, 2.0],
        [0.8, 1.6, -1.0], [0.0, 1.6, -2.8], [-1.4, 1.7, -3.7],
        [-1.2, 1.7, -3.7], [0.6, 1.5, -2.6], [1.9, 1.3, 1.4],
        [2.2, 1.5, 3.4], [2.0, 1.6, 5.5], [3.0, 1.4, 8.0],
        [6.0, 1.1, 9.6], [6.6, 1.0, 10.4], [6.4, 1.0, 10.2],
        [5.6, 1.0, 10.0], [1.0, 1.7, 4.0]
      ]
    },

    // Tiny UI/audio constants.
    audio: { master: 0.32, engine: 0.22 }
  };
})();
