/* global THREE */
(function () {
  'use strict';
  const DS3D = window.DS3D = window.DS3D || {};
  const T = THREE;
  const FONT = '"Microsoft YaHei UI","Microsoft YaHei","微软雅黑","PingFang SC",SimHei,sans-serif';

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return { c, x: c.getContext('2d') };
  }

  function tex(c, opts) {
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    if (opts && opts.repeat) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(opts.repeat[0], opts.repeat[1]);
    }
    t.needsUpdate = true;
    return t;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function storeSign() {
    const { c, x } = canvas(1024, 256);
    x.fillStyle = '#12294a';
    x.fillRect(0, 0, 1024, 256);
    x.fillStyle = '#0b1c34';
    x.fillRect(0, 196, 1024, 60);
    x.strokeStyle = 'rgba(255,255,255,.16)';
    x.lineWidth = 2;
    x.strokeRect(10, 10, 1004, 236);

    // logo mark
    x.fillStyle = '#f7941e';
    x.beginPath();
    x.arc(96, 96, 48, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#12294a';
    x.font = '900 62px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('周', 96, 100);

    x.textAlign = 'left';
    x.fillStyle = '#ffffff';
    x.font = '900 84px ' + FONT;
    x.fillText('周周·多多驾校', 172, 82);
    x.fillStyle = '#f7941e';
    x.font = '700 26px ' + FONT;
    x.fillText('ZHOUZHOU · DUODUO DRIVING SCHOOL', 176, 134);
    x.fillStyle = '#cfe0f4';
    x.font = '600 24px ' + FONT;
    x.fillText('学车报名 · 科目一至科目四 · 练车场就在门口', 176, 178);

    x.fillStyle = '#f7941e';
    x.font = '900 34px ' + FONT;
    x.textAlign = 'right';
    x.fillText('到店咨询', 960, 92);
    x.fillStyle = '#cfe0f4';
    x.font = '600 22px ' + FONT;
    x.fillText('46 号门店', 960, 132);
    return tex(c);
  }

  function blueBoard(kind) {
    const { c, x } = canvas(1024, 576);
    x.fillStyle = '#12346d';
    x.fillRect(0, 0, 1024, 576);
    x.strokeStyle = '#2d67b5';
    x.lineWidth = 6;
    x.strokeRect(8, 8, 1008, 560);

    if (kind === 'flow') {
      x.fillStyle = '#ffe08a';
      x.font = '900 46px ' + FONT;
      x.textAlign = 'left';
      x.fillText('学车报名流程', 40, 68);
      x.fillStyle = '#ffffff';
      x.font = '700 24px ' + FONT;
      const steps = ['咨询报名', '体检', '科目一', '科目二', '科目三', '科目四', '领取驾照'];
      let sx = 40;
      for (let i = 0; i < steps.length; i++) {
        x.fillStyle = i === 0 ? '#f7941e' : '#20539c';
        roundRect(x, sx, 104, 126, 66, 10);
        x.fill();
        x.fillStyle = i === 0 ? '#241503' : '#ffffff';
        x.font = '700 22px ' + FONT;
        x.textAlign = 'center';
        x.fillText(steps[i], sx + 63, 145);
        if (i < steps.length - 1) {
          x.fillStyle = '#ffd166';
          x.beginPath();
          x.moveTo(sx + 130, 128);
          x.lineTo(sx + 142, 137);
          x.lineTo(sx + 130, 146);
          x.fill();
        }
        sx += 140;
      }
      x.textAlign = 'left';
      x.fillStyle = '#ffe08a';
      x.font = '700 26px ' + FONT;
      x.fillText('报名资料', 40, 238);
      x.fillStyle = '#e8f0fb';
      x.font = '500 23px ' + FONT;
      const lines = [
        '1. 身份证原件及复印件',
        '2. 一寸白底彩色照片 4 张',
        '3. 体检表（门店可协助安排）',
        '4. 增驾学员需携带原驾驶证'
      ];
      lines.forEach((line, i) => x.fillText(line, 40, 282 + i * 38));
      x.fillStyle = '#ffd166';
      x.font = '700 26px ' + FONT;
      x.fillText('考试科目', 540, 238);
      x.fillStyle = '#e8f0fb';
      x.font = '500 23px ' + FONT;
      ['科目一：道路交通安全法规', '科目二：倒车入库 / 侧方停车', '科目三：道路驾驶技能', '科目四：安全文明驾驶常识'].forEach((line, i) => {
        x.fillText(line, 540, 282 + i * 38);
      });
      x.fillStyle = '#a9c8f0';
      x.font = '500 20px ' + FONT;
      x.fillText('具体班型、价格与练车安排以门店当天公示为准', 40, 536);
    } else if (kind === 'signs') {
      x.fillStyle = '#ffe08a';
      x.font = '900 40px ' + FONT;
      x.textAlign = 'left';
      x.fillText('交通标志 · 科目一', 36, 62);
      const colors = ['#d8412f', '#1f5fae', '#e4b52f', '#2c7a4b', '#d8412f', '#1f5fae'];
      for (let r = 0; r < 5; r++) {
        for (let col = 0; col < 8; col++) {
          const cx = 66 + col * 120;
          const cy = 120 + r * 88;
          x.fillStyle = colors[(r + col) % colors.length];
          if ((r + col) % 3 === 0) {
            x.beginPath();
            x.arc(cx, cy, 30, 0, Math.PI * 2);
            x.fill();
          } else if ((r + col) % 3 === 1) {
            x.beginPath();
            x.moveTo(cx, cy - 32);
            x.lineTo(cx + 32, cy + 24);
            x.lineTo(cx - 32, cy + 24);
            x.closePath();
            x.fill();
          } else {
            x.fillRect(cx - 32, cy - 26, 64, 52);
          }
          x.fillStyle = '#ffffff';
          x.font = '800 16px ' + FONT;
          x.textAlign = 'center';
          x.fillText(['停', '让', '慢', '转', '禁'][(r + col) % 5], cx, cy + 6);
        }
      }
      x.textAlign = 'left';
      x.fillStyle = '#a9c8f0';
      x.font = '500 20px ' + FONT;
      x.fillText('认识标志、标线，是科目一和日常驾驶的第一步', 36, 542);
    } else {
      // eye chart + notice
      x.fillStyle = '#ffe08a';
      x.font = '900 40px ' + FONT;
      x.textAlign = 'left';
      x.fillText('视力表', 42, 62);
      x.strokeStyle = '#ffffff';
      x.lineWidth = 3;
      x.strokeRect(36, 88, 420, 444);
      const rows = [8, 7, 6, 5, 4, 3, 2, 1];
      rows.forEach((n, row) => {
        const size = 46 - row * 4.4;
        x.fillStyle = '#ffffff';
        x.font = '900 ' + size + 'px ' + FONT;
        x.textAlign = 'center';
        for (let i = 0; i < n; i++) {
          const ch = 'E';
          x.save();
          x.translate(240 - (n - 1) * size * 0.58 + i * size * 1.16, 135 + row * 50);
          x.rotate([0, Math.PI / 2, Math.PI, -Math.PI / 2][(i + row) % 4]);
          x.fillText(ch, 0, 0);
          x.restore();
        }
      });
      x.fillStyle = '#ffe08a';
      x.font = '900 36px ' + FONT;
      x.textAlign = 'left';
      x.fillText('报名须知', 500, 92);
      x.fillStyle = '#e8f0fb';
      x.font = '500 22px ' + FONT;
      const notice = [
        '年满 18 周岁，身体健康；',
        '身份证原件及复印件；',
        '一寸白底照片 4 张；',
        '增驾请携带原驾驶证；',
        '报名后按门店安排体检、',
        '预约科目一考试。'
      ];
      notice.forEach((line, i) => x.fillText(line, 500, 140 + i * 40));
      x.fillStyle = '#ffe08a';
      x.font = '900 34px ' + FONT;
      x.fillText('安全第一 · 文明驾驶', 500, 460);
      x.fillStyle = '#a9c8f0';
      x.font = '500 20px ' + FONT;
      x.fillText('周周·多多驾校 · 门店报名处', 500, 510);
    }
    return tex(c);
  }

  function priceBoard() {
    const { c, x } = canvas(1024, 768);
    x.fillStyle = '#0e2347';
    x.fillRect(0, 0, 1024, 768);
    const grad = x.createLinearGradient(0, 0, 0, 260);
    grad.addColorStop(0, '#173f78');
    grad.addColorStop(1, '#0e2347');
    x.fillStyle = grad;
    x.fillRect(0, 0, 1024, 260);
    x.fillStyle = '#f7941e';
    x.font = '900 64px ' + FONT;
    x.textAlign = 'left';
    x.fillText('学车报名', 48, 112);
    x.fillStyle = '#ffffff';
    x.font = '700 26px ' + FONT;
    x.fillText('好教练 · 好服务 · 更快拿证', 50, 168);
    x.fillStyle = '#cfe0f4';
    x.font = '600 20px ' + FONT;
    x.fillText('C2 在 C1 价格基础上 +300 元 · 资料费 109 元', 50, 214);

    const plans = [
      { name: '经济班', price: '3880', tag: '价格低', color: '#20539c', rows: ['工作日白天练车', '科二 4 人一车', '夜间练车：无', '班车接送：无', '补考费：自理'] },
      { name: '普通班', price: '4280', tag: '性价比高', color: '#f7941e', rows: ['周一至周日可练车', '支持夜练', '科二 2 人一车', '班车接送：有', '补考费：自理'] },
      { name: '无忧班', price: '4680', tag: '补考无忧', color: '#12346d', rows: ['周一至周日可练车', '支持夜练', '科二 2 人一车', '班车接送：有', '含补考费、补考练车费'] }
    ];
    plans.forEach((p, i) => {
      const bx = 48 + i * 316;
      const by = 272;
      const bw = 292;
      const bh = 380;
      x.fillStyle = p.color;
      roundRect(x, bx, by, bw, bh, 16);
      x.fill();
      x.fillStyle = '#ffffff';
      x.font = '900 34px ' + FONT;
      x.textAlign = 'left';
      x.fillText(p.name, bx + 24, by + 52);
      x.fillStyle = 'rgba(255,255,255,.82)';
      x.font = '600 18px ' + FONT;
      x.fillText(p.tag, bx + 24, by + 82);
      x.fillStyle = '#ffffff';
      x.font = '900 66px ' + FONT;
      const priceW = x.measureText(p.price).width;
      x.fillText(p.price, bx + 22, by + 164);
      x.font = '700 24px ' + FONT;
      x.fillText('元', bx + 28 + priceW, by + 164);
      x.fillStyle = 'rgba(255,255,255,.9)';
      x.font = '500 17px ' + FONT;
      p.rows.forEach((row, r) => x.fillText(row, bx + 24, by + 214 + r * 30));
    });
    x.fillStyle = '#ffffff';
    roundRect(x, 48, 686, 928, 54, 27);
    x.fill();
    x.fillStyle = '#12346d';
    x.font = '700 24px ' + FONT;
    x.textAlign = 'center';
    x.fillText('资料费 109 元 · 模拟踩场、一对一文科培训为自愿可选 · 以门店最新公示为准', 512, 722);
    return tex(c);
  }

  function pennant(text, sub) {
    const { c, x } = canvas(256, 768);
    const g = x.createLinearGradient(0, 0, 0, 768);
    g.addColorStop(0, '#a9231c');
    g.addColorStop(.55, '#c8342a');
    g.addColorStop(1, '#8e1712');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 768);
    x.strokeStyle = '#e4b155';
    x.lineWidth = 8;
    x.strokeRect(12, 12, 232, 744);
    x.fillStyle = '#f3d48a';
    x.font = '900 66px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const chars = (text || '精心教学').split('');
    chars.forEach((ch, i) => x.fillText(ch, 128, 120 + i * 104));
    x.fillStyle = '#ffe8b0';
    x.font = '600 20px ' + FONT;
    x.fillText(sub || '学员赠', 128, 700);
    // tassel
    x.fillStyle = '#e4b155';
    for (let i = 0; i < 7; i++) {
      x.fillRect(24 + i * 32, 744, 12, 20 + (i % 3) * 5);
    }
    return tex(c);
  }

  function welcomeBanner() {
    const { c, x } = canvas(1024, 128);
    x.fillStyle = '#d8412f';
    x.fillRect(0, 0, 1024, 128);
    x.strokeStyle = '#ffe2a2';
    x.lineWidth = 5;
    x.strokeRect(8, 8, 1008, 112);
    x.fillStyle = '#ffe6a8';
    x.font = '900 62px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('华升学车欢迎你', 512, 68);
    return tex(c);
  }

  function doorDecal() {
    const { c, x } = canvas(512, 512);
    x.clearRect(0, 0, 512, 512);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = 'rgba(255,255,255,.94)';
    x.font = '900 150px ' + FONT;
    x.fillText('亲', 256, 120);
    x.fillStyle = '#2a9fd6';
    roundRect(x, 66, 196, 380, 74, 12);
    x.fill();
    x.fillStyle = '#ffffff';
    x.font = '900 48px ' + FONT;
    x.fillText('老板喊你进来', 256, 234);
    x.fillStyle = 'rgba(255,255,255,.94)';
    x.font = '900 120px ' + FONT;
    x.fillText('蹭空调', 256, 380);
    // simple cat
    x.fillStyle = '#fff7ea';
    x.beginPath();
    x.arc(430, 78, 28, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#f7941e';
    x.beginPath();
    x.moveTo(412, 58); x.lineTo(404, 26); x.lineTo(428, 44); x.fill();
    x.beginPath();
    x.moveTo(448, 58); x.lineTo(456, 26); x.lineTo(432, 44); x.fill();
    x.fillStyle = '#2b1a0c';
    x.beginPath(); x.arc(420, 76, 3, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(440, 76, 3, 0, Math.PI * 2); x.fill();
    return tex(c);
  }

  function coachSign() {
    const { c, x } = canvas(512, 160);
    x.fillStyle = '#f4f1e8';
    x.fillRect(0, 0, 512, 160);
    x.strokeStyle = '#c8342a';
    x.lineWidth = 10;
    x.strokeRect(5, 5, 502, 150);
    x.fillStyle = '#c8342a';
    x.font = '900 78px ' + FONT;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('周丽丹教练', 256, 84);
    return tex(c);
  }

  function screenTexture(kind) {
    const { c, x } = canvas(512, 320);
    x.fillStyle = kind === 'sim' ? '#122a44' : '#f2f4f7';
    x.fillRect(0, 0, 512, 320);
    if (kind === 'sim') {
      x.fillStyle = '#2c6da3';
      x.fillRect(0, 0, 512, 48);
      x.fillStyle = '#eaf4ff';
      x.font = '700 22px ' + FONT;
      x.textAlign = 'left';
      x.fillText('科目二 · 倒车入库', 18, 32);
      x.strokeStyle = '#86c7f0';
      x.lineWidth = 4;
      x.strokeRect(50, 90, 412, 190);
      x.setLineDash([12, 8]);
      x.strokeStyle = '#ffd166';
      x.strokeRect(110, 130, 292, 110);
      x.setLineDash([]);
      x.fillStyle = '#f7941e';
      x.fillRect(220, 250, 72, 34);
    } else {
      x.fillStyle = '#20539c';
      x.fillRect(0, 0, 512, 44);
      x.fillStyle = '#ffffff';
      x.font = '700 20px ' + FONT;
      x.textAlign = 'left';
      x.fillText('周周·多多驾校 · 学员报名系统', 16, 29);
      x.fillStyle = '#333';
      x.font = '600 16px ' + FONT;
      ['姓名：______', '班型：普通班', '电话：______', '状态：待体检'].forEach((t, i) => x.fillText(t, 24, 86 + i * 40));
      x.fillStyle = '#e8eef6';
      x.fillRect(250, 66, 238, 200);
      x.fillStyle = '#8a97a8';
      x.font = '500 14px ' + FONT;
      x.fillText('报名流程', 268, 94);
      x.fillStyle = '#20539c';
      x.fillRect(268, 110, 88, 26);
      x.fillStyle = '#ffffff';
      x.fillText('1 咨询', 278, 129);
    }
    return tex(c);
  }

  function terrazzo() {
    const { c, x } = canvas(512, 512);
    x.fillStyle = '#c8c5bd';
    x.fillRect(0, 0, 512, 512);
    const rnd = (n) => {
      let s = n;
      return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    };
    const r = rnd(20261203);
    const colors = ['#8f8c85', '#a5a29a', '#6e6b66', '#d8d5cc', '#b7b3aa', '#7d7a74'];
    for (let i = 0; i < 2600; i++) {
      x.fillStyle = colors[Math.floor(r() * colors.length)];
      const s = 1 + r() * 4.2;
      x.beginPath();
      x.ellipse(r() * 512, r() * 512, s, s * (0.6 + r() * 0.6), r() * Math.PI, 0, Math.PI * 2);
      x.fill();
    }
    x.globalAlpha = .18;
    for (let i = 0; i < 90; i++) {
      x.strokeStyle = '#6c6964';
      x.lineWidth = .8;
      x.beginPath();
      const px = r() * 512, py = r() * 512;
      x.moveTo(px, py);
      x.lineTo(px + (r() - .5) * 90, py + (r() - .5) * 90);
      x.stroke();
    }
    x.globalAlpha = 1;
    return tex(c, { repeat: [3, 4] });
  }

  function ceilingTexture() {
    const { c, x } = canvas(512, 512);
    x.fillStyle = '#f1f0eb';
    x.fillRect(0, 0, 512, 512);
    x.strokeStyle = '#d9d7d1';
    x.lineWidth = 4;
    for (let i = 0; i <= 2; i++) {
      x.beginPath();
      x.moveTo(i * 256, 0);
      x.lineTo(i * 256, 512);
      x.stroke();
      x.beginPath();
      x.moveTo(0, i * 256);
      x.lineTo(512, i * 256);
      x.stroke();
    }
    x.fillStyle = 'rgba(0,0,0,.03)';
    for (let i = 0; i < 30; i++) {
      x.beginPath();
      x.arc((i * 97) % 512, (i * 53) % 512, 2, 0, Math.PI * 2);
      x.fill();
    }
    return tex(c, { repeat: [3, 4] });
  }

  function concreteTexture() {
    const { c, x } = canvas(512, 512);
    x.fillStyle = '#a9a6a0';
    x.fillRect(0, 0, 512, 512);
    const rnd = (n) => {
      let s = n;
      return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
    };
    const r = rnd(77219);
    for (let i = 0; i < 7000; i++) {
      const g = 130 + Math.floor(r() * 60);
      x.fillStyle = 'rgba(' + g + ',' + g + ',' + (g - 4) + ',.22)';
      x.fillRect(r() * 512, r() * 512, 1 + r() * 2.4, 1 + r() * 2.4);
    }
    x.strokeStyle = 'rgba(70,70,68,.28)';
    x.lineWidth = 1.5;
    for (let i = 0; i < 14; i++) {
      x.beginPath();
      let px = r() * 512, py = r() * 512;
      x.moveTo(px, py);
      for (let k = 0; k < 4; k++) {
        px += (r() - .5) * 120;
        py += (r() - .5) * 120;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    return tex(c, { repeat: [5, 5] });
  }

  function brickTexture() {
    const { c, x } = canvas(512, 256);
    x.fillStyle = '#8f5a45';
    x.fillRect(0, 0, 512, 256);
    x.strokeStyle = '#6f4132';
    x.lineWidth = 3;
    const bw = 64, bh = 32;
    for (let row = 0; row < 8; row++) {
      const offset = (row % 2) * bw / 2;
      for (let col = -1; col < 9; col++) {
        x.strokeRect(col * bw + offset, row * bh, bw, bh);
        x.fillStyle = 'rgba(255,255,255,' + (0.02 + ((row * 7 + col * 3) % 5) * 0.008) + ')';
        x.fillRect(col * bw + offset + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    return tex(c, { repeat: [4, 3] });
  }

  function rodTexture() {
    const { c, x } = canvas(512, 128);
    x.fillStyle = '#9aa0a5';
    x.fillRect(0, 0, 512, 128);
    x.strokeStyle = 'rgba(60,65,70,.35)';
    x.lineWidth = 3;
    for (let i = 0; i < 64; i++) {
      x.beginPath();
      x.moveTo(i * 8, 0);
      x.lineTo(i * 8, 128);
      x.stroke();
    }
    return tex(c, { repeat: [3, 1] });
  }

  function contactSticker() {
    const { c, x } = canvas(768, 960);
    x.clearRect(0, 0, 768, 960);

    // white card with a soft edge
    x.save();
    x.shadowColor = 'rgba(0,0,0,.26)';
    x.shadowBlur = 18;
    x.shadowOffsetY = 6;
    x.fillStyle = '#fbfaf6';
    roundRect(x, 14, 14, 740, 932, 34);
    x.fill();
    x.restore();

    // orange header
    x.save();
    roundRect(x, 14, 14, 740, 152, 34);
    x.clip();
    x.fillStyle = '#f7941e';
    x.fillRect(14, 14, 740, 152);
    x.restore();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#ffffff';
    x.font = '900 54px ' + FONT;
    x.fillText('扫码加微信', 384, 76);
    x.fillStyle = 'rgba(255,255,255,.88)';
    x.font = '600 23px ' + FONT;
    x.fillText('周周·多多驾校', 384, 128);

    // QR placeholder, replaced when the image loads
    x.fillStyle = '#eef1f4';
    x.fillRect(104, 196, 560, 560);
    x.strokeStyle = '#e6e1d6';
    x.lineWidth = 2;
    x.strokeRect(104, 196, 560, 560);

    x.fillStyle = '#17324f';
    x.font = '700 38px ' + FONT;
    x.fillText('周教练', 384, 822);
    x.font = '900 52px ' + FONT;
    x.fillText('186-8929-0845', 384, 880);
    x.fillStyle = '#6c7d90';
    x.font = '500 26px ' + FONT;
    x.fillText('报名 · 约车 · 练车咨询', 384, 930);

    const t = tex(c);
    const img = new Image();
    img.onload = function () {
      x.drawImage(img, 104, 196, 560, 560);
      t.needsUpdate = true;
    };
    img.src = 'assets/photos/wechat-qr.webp';
    return t;
  }


  function gravelTexture() {
    const { c, x } = canvas(512, 512);
    x.fillStyle = '#c9b79b';
    x.fillRect(0, 0, 512, 512);
    const rnd = (n) => {
      let s = n;
      return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
    };
    const r = rnd(90417);
    const cols = ['#b7a489', '#a89478', '#d8c9ae', '#8e7c64', '#c1ae91'];
    for (let i = 0; i < 9000; i++) {
      x.fillStyle = cols[Math.floor(r() * cols.length)];
      x.globalAlpha = 0.25 + r() * 0.5;
      x.fillRect(r() * 512, r() * 512, 1 + r() * 2.6, 1 + r() * 2.6);
    }
    x.globalAlpha = 1;
    x.strokeStyle = 'rgba(120,102,80,.16)';
    x.lineWidth = 1.2;
    for (let i = 0; i < 10; i++) {
      x.beginPath();
      let px = r() * 512, py = r() * 512;
      x.moveTo(px, py);
      for (let k = 0; k < 3; k++) {
        px += (r() - .5) * 90;
        py += (r() - .5) * 90;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    return tex(c, { repeat: [8, 5] });
  }

  function woodTexture() {
    const { c, x } = canvas(256, 256);
    const rnd = (n) => {
      let s = n;
      return () => (s = (s * 1103515245 + 12345) >>> 0) / 4294967296;
    };
    const r = rnd(51237);
    x.fillStyle = '#7a5334';
    x.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      const shade = 92 + Math.floor(r() * 30);
      x.fillStyle = 'rgb(' + (shade + 18) + ',' + (shade - 8) + ',' + (shade - 34) + ')';
      x.fillRect(0, y + 1, 256, 30);
      x.strokeStyle = 'rgba(56,36,22,.55)';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(0, y + 31);
      x.lineTo(256, y + 31);
      x.stroke();
      for (let i = 0; i < 8; i++) {
        x.strokeStyle = 'rgba(60,40,24,.16)';
        x.lineWidth = 1;
        x.beginPath();
        const gy = y + 4 + r() * 24;
        x.moveTo(0, gy);
        x.bezierCurveTo(80, gy + (r() - .5) * 8, 170, gy + (r() - .5) * 8, 256, gy);
        x.stroke();
      }
    }
    return tex(c, { repeat: [3, 2] });
  }

  DS3D.signage = {
    storeSign, blueBoard, priceBoard, pennant, welcomeBanner, doorDecal, coachSign,
    contactSticker, gravelTexture, woodTexture, screenTexture, terrazzo, ceilingTexture, concreteTexture, brickTexture, rodTexture,
    tex, canvas
  };
})();
