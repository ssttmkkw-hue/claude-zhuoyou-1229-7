/* 夜航浮空修船厂：远（云海）/ 中（铜骨架）/ 近（甲板、候场舱）三层静态缓存 + 局部动态（缆绳、蒸汽、灯芯）。
   全部程序化自绘，无外部素材。读数与槽位不随视差移动。 */
(function (g) {
  'use strict';
  const STD = g.STD, L = STD.Layout;
  const FAR_M = 12, MID_M = 24;
  const TAU = Math.PI * 2;
  let k = 1, far = null, mid = null, near = null, enemyC = null, vig = null, puff = null, fogC = null;
  let elevC = {};
  /* 底图缓存：指针不动（视差不变）时，把远景、雾、中景合成一张不透明的整屏图，每帧只贴这一张；
     雾每漂过 FOG_Q 个设备像素才重新合成一次（每秒约 6 次）。指针在动时照旧逐层绘制。 */
  const FOG_Q = 3;
  let backC = null, backCtx = null, backKey = '', lastPar = '';
  let fogS = [], enemyFog = null, glowS = [], poolS = [], elevGlow = null;   /* 按显示尺寸预渲染的雾团与灯光贴图：每帧只做 1:1 贴图，不放大、不新建渐变 */
  const S = { elev: 0, enemy: 0, dim: 0, px: 0, py: 0, tpx: 0, tpy: 0, shopN: 3, t: 0, reduced: false };

  const LAMPS = [
    { x: 650, y: 172, r: 150, pool: { x: 650, y: 704, rx: 250, ry: 62 }, ph: 0.3 },
    { x: 1262, y: 154, r: 150, pool: { x: 1262, y: 704, rx: 250, ry: 62 }, ph: 2.1 },
    { x: 964, y: 122, r: 120, pool: { x: 964, y: 690, rx: 210, ry: 50 }, ph: 4.4 }
  ];
  const ROPES = [
    { a: [392, 772], b: [-30, 934], sag: 46, amp: 9, sp: 0.9, ph: 0, w: 5 },
    { a: [1542, 772], b: [1960, 912], sag: 52, amp: 10, sp: 0.8, ph: 1.7, w: 5 },
    { a: [432, 98], b: [1506, 106], sag: 50, amp: 6, sp: 0.6, ph: 0.6, w: 3, flags: 8 }
  ];
  const VENTS = [{ x: 905, y: 96, vx: 0.016, vy: -0.03 }, { x: 1550, y: 548, vx: 0.022, vy: -0.022 }, { x: 34, y: 640, vx: 0.02, vy: -0.026 }];
  const puffs = [];
  let ventClock = 0;
  const fogs = [{ x: 200, y: 470, w: 980, h: 260, v: 0.006, a: 0.13 }, { x: 1100, y: 330, w: 1200, h: 300, v: 0.004, a: 0.1 }, { x: 700, y: 610, w: 900, h: 200, v: 0.009, a: 0.09 }];

  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function lin(c, x0, y0, x1, y1, stops) { const gr = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s) => gr.addColorStop(s[0], s[1])); return gr; }
  function rad(c, x, y, r, stops) { const gr = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach((s) => gr.addColorStop(s[0], s[1])); return gr; }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }

  function layer(m, paint, w, h, opaque) {
    const W = (w || L.W) + m * 2, H = (h || L.H) + m * 2;
    const cv = STD.Assets.makeCanvas(W * k, H * k), c = cv.getContext('2d', opaque ? { alpha: false } : undefined);
    c.scale(k, k); c.translate(m, m);
    paint(c);
    return cv;
  }

  /* ---------- 远景：夜空、月雾、云海 ---------- */
  function cloudBand(c, rng, y, amp, step, top, bot) {
    c.beginPath(); c.moveTo(-60, L.H + 40); c.lineTo(-60, y);
    let x = -60;
    while (x < L.W + 60) {
      const r = step * (0.55 + rng.next() * 0.9);
      c.arc(x + r, y + (rng.next() - 0.5) * amp, r, Math.PI, 0);
      x += r * 1.55;
    }
    c.lineTo(L.W + 60, L.H + 40); c.closePath();
    c.fillStyle = lin(c, 0, y - step, 0, y + 230, [[0, top], [1, bot]]);
    c.fill();
  }
  function paintFar(c) {
    const rng = STD.Rng.create('far-sky');
    c.fillStyle = lin(c, 0, -FAR_M, 0, L.H + FAR_M, [[0, '#050818'], [0.2, '#0b1233'], [0.34, '#18245a'], [0.41, '#33458a'], [0.45, '#4558a4'], [0.5, '#27346f'], [1, '#0a0f2a']]);
    c.fillRect(-FAR_M, -FAR_M, L.W + FAR_M * 2, L.H + FAR_M * 2);
    c.fillStyle = rad(c, 1370, 236, 700, [[0, 'rgba(160,188,255,.36)'], [0.4, 'rgba(110,140,230,.15)'], [1, 'rgba(90,120,220,0)']]);
    c.fillRect(-FAR_M, -FAR_M, L.W + FAR_M * 2, L.H + FAR_M * 2);
    for (let i = 0; i < 150; i++) {
      const x = rng.next() * L.W, y = rng.next() * 430, r = 0.6 + rng.next() * 1.5;
      c.fillStyle = 'rgba(' + (200 + rng.int(55)) + ',' + (210 + rng.int(45)) + ',255,' + (0.18 + rng.next() * 0.6).toFixed(2) + ')';
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    /* 雾中的月 */
    c.fillStyle = rad(c, 1356, 222, 54, [[0, '#f4f7ff'], [0.75, '#dfe8ff'], [1, '#b9c8f2']]); c.beginPath(); c.arc(1370, 236, 52, 0, TAU); c.fill();
    c.fillStyle = 'rgba(150,170,225,.28)';
    [[1392, 220, 12], [1350, 258, 8], [1376, 262, 5]].forEach((m) => { c.beginPath(); c.arc(m[0], m[1], m[2], 0, TAU); c.fill(); });
    c.fillStyle = lin(c, 1260, 0, 1480, 0, [[0, 'rgba(60,80,150,0)'], [0.5, 'rgba(60,80,150,.5)'], [1, 'rgba(60,80,150,0)']]);
    c.fillRect(1260, 248, 220, 10); c.fillRect(1290, 266, 170, 7);
    /* 远处泊着的飞艇与浮空小坞 */
    c.fillStyle = '#25336f';
    c.beginPath(); c.ellipse(1010, 352, 118, 30, -0.04, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(900, 352); c.lineTo(868, 330); c.lineTo(872, 372); c.closePath(); c.fill();
    c.fillRect(972, 384, 84, 13); c.fillRect(990, 378, 3, 8); c.fillRect(1036, 378, 3, 8);
    [[430, 452, 150], [1730, 440, 120]].forEach((d) => {
      c.beginPath(); c.ellipse(d[0], d[1], d[2], d[2] * 0.14, 0, 0, TAU); c.fill();
      c.fillRect(d[0] - d[2] * 0.3, d[1] - d[2] * 0.5, d[2] * 0.1, d[2] * 0.5);
      c.fillRect(d[0] + d[2] * 0.1, d[1] - d[2] * 0.3, d[2] * 0.3, d[2] * 0.3);
      c.beginPath(); c.moveTo(d[0] - d[2] * 0.7, d[1]); c.lineTo(d[0], d[1] + d[2] * 0.5); c.lineTo(d[0] + d[2] * 0.7, d[1]); c.fill();
    });
    c.fillStyle = 'rgba(255,196,110,.9)';
    [[402, 418], [470, 432], [1700, 424], [1764, 430], [986, 388], [1010, 388], [1034, 388]].forEach((p) => c.fillRect(p[0], p[1], 5, 4));
    /* 云海由远及近 */
    cloudBand(c, rng, 474, 10, 24, '#6f86cf', '#33427f');
    cloudBand(c, rng, 506, 14, 38, '#5a70b8', '#2b3873');
    cloudBand(c, rng, 552, 18, 58, '#475b9f', '#232e66');
    cloudBand(c, rng, 622, 22, 86, '#364682', '#1b2555');
    cloudBand(c, rng, 724, 26, 120, '#283368', '#131b45');
    cloudBand(c, rng, 860, 30, 160, '#1c2550', '#0c1230');
    cloudBand(c, rng, 1010, 30, 200, '#141b3e', '#080c20');
    c.fillStyle = lin(c, 0, 400, 0, 620, [[0, 'rgba(130,155,235,0)'], [0.4, 'rgba(130,155,235,.2)'], [1, 'rgba(130,155,235,0)']]);
    c.fillRect(-FAR_M, 400, L.W + FAR_M * 2, 220);
  }

  /* ---------- 中景：氧化铜骨架 ---------- */
  function truss(c, x1, y1, x2, y2, w, alpha) {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), nx = (-dy / len) * w / 2, ny = (dx / len) * w / 2;
    c.save(); c.globalAlpha = alpha == null ? 1 : alpha; c.lineCap = 'round';
    c.strokeStyle = '#16262f'; c.lineWidth = Math.max(3, w * 0.09);
    const n = Math.max(2, Math.round(len / (w * 1.15)));
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n, sx = x1 + dx * t, sy = y1 + dy * t, sgn = i % 2 ? 1 : -1;
      if (i === 0) c.moveTo(sx + nx * sgn, sy + ny * sgn); else c.lineTo(sx + nx * sgn, sy + ny * sgn);
    }
    c.stroke();
    c.strokeStyle = '#1d3138'; c.lineWidth = Math.max(4, w * 0.16);
    line(c, x1 + nx, y1 + ny, x2 + nx, y2 + ny); line(c, x1 - nx, y1 - ny, x2 - nx, y2 - ny);
    c.strokeStyle = 'rgba(86,176,160,.5)'; c.lineWidth = Math.max(1.5, w * 0.045);
    line(c, x1 - nx - 1, y1 - ny - 1, x2 - nx - 1, y2 - ny - 1);
    c.strokeStyle = 'rgba(176,104,58,.45)'; c.lineWidth = Math.max(1.5, w * 0.04);
    line(c, x1 + nx + 1, y1 + ny + 1, x2 + nx + 1, y2 + ny + 1);
    c.restore();
  }
  function lampBody(c, x, y, top) {
    c.strokeStyle = '#0f1a22'; c.lineWidth = 3; line(c, x, top, x, y - 30);
    c.fillStyle = lin(c, x - 26, 0, x + 26, 0, [[0, '#d39a5e'], [0.5, '#8a5530'], [1, '#3c241a']]);
    c.beginPath(); c.moveTo(x - 12, y - 32); c.lineTo(x + 12, y - 32); c.lineTo(x + 28, y - 6); c.lineTo(x - 28, y - 6); c.closePath(); c.fill();
    c.fillStyle = '#ffe1a0'; c.beginPath(); c.ellipse(x, y - 2, 15, 9, 0, 0, TAU); c.fill();
  }
  function paintMid(c) {
    truss(c, 812, -40, 796, 600, 30, 0.3); truss(c, 1120, -40, 1132, 520, 24, 0.24); truss(c, 796, 250, 1132, 236, 18, 0.22);
    truss(c, 20, -40, 30, 1120, 56); truss(c, 1548, -40, 1542, 1120, 50);
    truss(c, -40, 60, 1960, 68, 46);
    truss(c, 34, 340, 330, 70, 26); truss(c, 1540, 310, 1268, 72, 26); truss(c, 1552, 430, 1900, 74, 26);
    /* 吊机横梁与滑车 */
    c.fillStyle = lin(c, 0, 92, 0, 112, [[0, '#35545a'], [1, '#14232b']]); c.fillRect(28, 92, 372, 18);
    c.fillStyle = '#8a5530'; rr(c, 150, 104, 100, 20, 6); c.fill();
    /* 铜绿管线与阀门 */
    c.strokeStyle = '#2f6660'; c.lineWidth = 9; line(c, 690, 98, 1510, 106);
    c.strokeStyle = 'rgba(140,220,200,.4)'; c.lineWidth = 2; line(c, 690, 95, 1510, 103);
    c.fillStyle = '#b3682f'; for (let x = 740; x < 1500; x += 152) c.fillRect(x, 92, 8, 18);
    c.strokeStyle = '#b3682f'; c.lineWidth = 4; c.beginPath(); c.arc(905, 100, 13, 0, TAU); c.stroke(); line(c, 892, 100, 918, 100); line(c, 905, 87, 905, 113);
    LAMPS.forEach((l) => lampBody(c, l.x, l.y, 86));
  }

  /* ---------- 近景：己方甲板、候场舱、航线图底板 ---------- */
  function paintNear(c) {
    const rng = STD.Rng.create('near-deck');
    /* 甲板后栏杆 */
    c.strokeStyle = 'rgba(176,112,60,.85)'; c.lineWidth = 3;
    for (let x = 420; x <= 1512; x += 91) line(c, x, 560, x, 594);
    c.lineWidth = 4; line(c, 412, 560, 1520, 560);
    c.strokeStyle = 'rgba(255,214,150,.45)'; c.lineWidth = 1.5; line(c, 412, 558, 1520, 558);
    /* 甲板面 */
    c.beginPath(); c.moveTo(410, 594); c.lineTo(1522, 594); c.lineTo(1562, 772); c.lineTo(370, 772); c.closePath();
    c.fillStyle = lin(c, 0, 594, 0, 772, [[0, '#33241f'], [0.5, '#4a3327'], [1, '#5c3f2d']]); c.fill();
    c.save(); c.clip();
    for (let i = 0; i <= 26; i++) {
      const t = i / 26, xt = 410 + 1112 * t, xb = 370 + 1192 * t;
      c.strokeStyle = 'rgba(18,9,8,.5)'; c.lineWidth = 2; line(c, xt, 594, xb, 772);
      c.strokeStyle = 'rgba(255,200,150,.06)'; c.lineWidth = 1; line(c, xt + 2, 594, xb + 3, 772);
    }
    for (let i = 0; i < 90; i++) {
      const x = 380 + rng.next() * 1170, y = 600 + rng.next() * 165, w = 14 + rng.next() * 44;
      c.strokeStyle = 'rgba(20,10,8,' + (0.12 + rng.next() * 0.2).toFixed(2) + ')'; c.lineWidth = 1.5; line(c, x, y, x + w * 0.05, y + w * 0.5);
    }
    c.restore();
    /* 六个固定槽位的黄铜嵌环 */
    for (let i = 0; i < 6; i++) {
      const p = L.deckSlot(i);
      c.fillStyle = 'rgba(8,6,10,.26)'; c.beginPath(); c.ellipse(p.x, p.y + 4, 72, 23, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(214,150,86,.6)'; c.lineWidth = 3; c.beginPath(); c.ellipse(p.x, p.y + 4, 72, 23, 0, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,226,170,.22)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(p.x, p.y + 3, 66, 20, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    }
    /* 铜包边与立面 */
    c.strokeStyle = '#b87340'; c.lineWidth = 6; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(410, 594); c.lineTo(1522, 594); c.lineTo(1562, 772); c.lineTo(370, 772); c.closePath(); c.stroke();
    c.strokeStyle = 'rgba(255,214,150,.7)'; c.lineWidth = 2; line(c, 412, 592, 1520, 592);
    c.beginPath(); c.moveTo(370, 772); c.lineTo(1562, 772); c.lineTo(1552, 816); c.lineTo(380, 816); c.closePath();
    c.fillStyle = lin(c, 0, 772, 0, 816, [[0, '#2c1d18'], [1, '#110b0b']]); c.fill();
    c.strokeStyle = '#8a5530'; c.lineWidth = 3; c.stroke();
    for (let x = 400; x < 1540; x += 57) { c.fillStyle = '#c98a4e'; c.beginPath(); c.arc(x, 786, 3.4, 0, TAU); c.fill(); }
    for (let i = 0; i < 9; i++) {
      const x = 420 + rng.next() * 1100;
      c.fillStyle = lin(c, 0, 776, 0, 816, [[0, 'rgba(80,170,150,.42)'], [1, 'rgba(80,170,150,0)']]); c.fillRect(x, 776, 6 + rng.next() * 12, 40);
    }
    /* 系缆桩 */
    [[392, 770], [1542, 770]].forEach((p) => {
      c.fillStyle = lin(c, p[0] - 12, 0, p[0] + 12, 0, [[0, '#e0a364'], [0.5, '#9a5f33'], [1, '#3c241a']]);
      rr(c, p[0] - 11, p[1] - 30, 22, 34, 6); c.fill();
      c.beginPath(); c.ellipse(p[0], p[1] - 30, 16, 6, 0, 0, TAU); c.fill();
    });
    /* 吊链：甲板到候场舱 */
    c.strokeStyle = '#6d4a30'; c.lineWidth = 4; c.setLineDash([7, 5]);
    [430, 780, 1150, 1500].forEach((x) => line(c, x, 816, x, 846)); c.setLineDash([]);
    /* 候场舱 */
    rr(c, 404, 844, 1124, 208, 20); c.fillStyle = lin(c, 0, 844, 0, 1052, [[0, '#090d1e'], [1, '#161f40']]); c.fill();
    c.save(); c.clip();
    c.fillStyle = lin(c, 0, 844, 0, 904, [[0, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]); c.fillRect(404, 844, 1124, 60);
    c.strokeStyle = 'rgba(120,150,210,.09)'; c.lineWidth = 2;
    for (let x = 404; x < 1528; x += 22) line(c, x, 962, x - 16, 1052);
    c.strokeStyle = 'rgba(176,112,60,.35)'; c.lineWidth = 2;
    for (let i = 1; i < 8; i++) { const x = L.BENCH_X0 + (i - 0.5) * L.BENCH_PITCH; line(c, x, 858, x, 1040); }
    c.restore();
    for (let i = 0; i < 8; i++) {
      const p = L.benchSlot(i);
      c.fillStyle = 'rgba(88,214,240,.05)'; c.beginPath(); c.ellipse(p.x, p.y + 3, 52, 16, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(150,190,230,.3)'; c.lineWidth = 2; c.beginPath(); c.ellipse(p.x, p.y + 3, 52, 16, 0, 0, TAU); c.stroke();
    }
    c.strokeStyle = '#9a5f33'; c.lineWidth = 6; rr(c, 404, 844, 1124, 208, 20); c.stroke();
    c.strokeStyle = 'rgba(255,214,150,.5)'; c.lineWidth = 1.5; rr(c, 407, 847, 1118, 202, 18); c.stroke();
    /* 航线图底板 */
    rr(c, 1578, 122, 306, 660, 18); c.fillStyle = 'rgba(8,12,30,.8)'; c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(88,214,240,.07)'; c.lineWidth = 1;
    for (let x = 1578; x < 1890; x += 34) line(c, x, 122, x, 782);
    for (let y = 122; y < 790; y += 34) line(c, 1578, y, 1884, y);
    c.strokeStyle = 'rgba(88,214,240,.16)'; c.lineWidth = 2;
    c.beginPath(); c.arc(1838, 742, 70, 0, TAU); c.stroke(); c.beginPath(); c.arc(1838, 742, 44, 0, TAU); c.stroke();
    line(c, 1838, 660, 1838, 824); line(c, 1756, 742, 1920, 742);
    c.restore();
    c.strokeStyle = '#9a5f33'; c.lineWidth = 5; rr(c, 1578, 122, 306, 660, 18); c.stroke();
    c.strokeStyle = 'rgba(255,214,150,.4)'; c.lineWidth = 1.5; rr(c, 1581, 125, 300, 654, 16); c.stroke();
  }

  /* ---------- 黄铜升降机（随槽位数缓存） ---------- */
  const EL = { x: 44, y: 84, w: 312, h: 860 };
  function paintElevator(c, n) {
    const brass = lin(c, 0, 0, 22, 0, [[0, '#f3bd7c'], [0.45, '#a9652f'], [1, '#42261a']]);
    rr(c, 20, 52, EL.w - 40, 780, 10); c.fillStyle = 'rgba(7,10,26,.66)'; c.fill();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(190,120,66,.13)'; c.lineWidth = 2;
    for (let d = -800; d < 400; d += 44) { line(c, d, 52, d + 780, 832); line(c, d + 780, 52, d, 832); }
    c.restore();
    for (let i = 0; i < n; i++) {
      const p = L.shopSlot(i, n), y = p.y - EL.y, cx = p.x - EL.x;
      c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(cx, y + 22, 118, 12, 0, 0, TAU); c.fill();
      c.fillStyle = lin(c, 0, y + 8, 0, y + 26, [[0, '#d39a5e'], [0.3, '#8a5530'], [1, '#2e1a14']]);
      rr(c, 28, y + 8, EL.w - 56, 18, 5); c.fill();
      c.strokeStyle = 'rgba(255,226,170,.6)'; c.lineWidth = 1.5; line(c, 34, y + 10, EL.w - 34, y + 10);
      c.fillStyle = 'rgba(214,150,86,.32)'; c.beginPath(); c.ellipse(cx, y + 2, 70 * p.s, 20 * p.s, 0, 0, TAU); c.fill();
    }
    [[6, 0], [EL.w - 28, 1]].forEach((r) => {
      c.save(); c.translate(r[0], 0); c.fillStyle = brass; rr(c, 0, 30, 22, 812, 6); c.fill();
      c.fillStyle = 'rgba(255,236,190,.55)'; c.fillRect(3, 36, 2.5, 800);
      c.fillStyle = '#3c241a'; for (let y = 60; y < 830; y += 64) { c.beginPath(); c.arc(11, y, 3.2, 0, TAU); c.fill(); }
      c.restore();
    });
    c.fillStyle = lin(c, 0, 18, 0, 60, [[0, '#f3bd7c'], [0.5, '#a9652f'], [1, '#4a2c1c']]); rr(c, 0, 18, EL.w, 44, 12); c.fill();
    c.strokeStyle = 'rgba(255,236,190,.7)'; c.lineWidth = 2; line(c, 12, 22, EL.w - 12, 22);
    c.fillStyle = lin(c, 0, 826, 0, 852, [[0, '#a9652f'], [1, '#2e1a14']]); rr(c, 0, 826, EL.w, 26, 10); c.fill();
    [26, EL.w - 26].forEach((x) => {
      c.fillStyle = '#5b3320'; c.beginPath(); c.arc(x, 22, 20, 0, TAU); c.fill();
      c.strokeStyle = '#f3bd7c'; c.lineWidth = 4; c.beginPath(); c.arc(x, 22, 15, 0, TAU); c.stroke();
      c.lineWidth = 2; for (let a = 0; a < 3; a++) line(c, x + Math.cos(a * 1.05) * 14, 22 + Math.sin(a * 1.05) * 14, x - Math.cos(a * 1.05) * 14, 22 - Math.sin(a * 1.05) * 14);
    });
  }

  /* ---------- 对方飞船甲板 ---------- */
  const EN = { x: 350, y: 150, w: 1230, h: 420 };
  function paintEnemy(c) {
    const rng = STD.Rng.create('enemy-ship');
    /* 船腹 */
    c.beginPath(); c.moveTo(36, 322); c.quadraticCurveTo(140, 404, 330, 408); c.lineTo(900, 408); c.quadraticCurveTo(1090, 404, 1194, 322); c.closePath();
    c.fillStyle = lin(c, 0, 322, 0, 410, [[0, '#1a2244'], [1, '#0a0e22']]); c.fill();
    c.strokeStyle = '#b3261a'; c.lineWidth = 5; c.beginPath(); c.moveTo(70, 346); c.quadraticCurveTo(160, 388, 330, 390); c.lineTo(900, 390); c.quadraticCurveTo(1070, 388, 1160, 346); c.stroke();
    c.fillStyle = 'rgba(255,190,100,.8)'; for (let x = 260; x < 1000; x += 92) { c.beginPath(); c.arc(x, 366, 7, 0, TAU); c.fill(); }
    /* 甲板面 */
    c.beginPath(); c.moveTo(74, 150); c.lineTo(1156, 150); c.lineTo(1196, 322); c.lineTo(34, 322); c.closePath();
    c.fillStyle = lin(c, 0, 150, 0, 322, [[0, '#1f2747'], [1, '#39456f']]); c.fill();
    c.save(); c.clip();
    for (let i = 0; i <= 26; i++) { const t = i / 26; c.strokeStyle = 'rgba(8,10,26,.5)'; c.lineWidth = 2; line(c, 74 + 1082 * t, 150, 34 + 1162 * t, 322); }
    for (let i = 0; i < 60; i++) { const x = 50 + rng.next() * 1130, y = 156 + rng.next() * 160; c.strokeStyle = 'rgba(200,215,255,.06)'; c.lineWidth = 1.5; line(c, x, y, x + 2, y + 10 + rng.next() * 20); }
    c.restore();
    for (let i = 0; i < 6; i++) {
      const p = L.enemySlot(i), x = p.x - EN.x, y = p.y - EN.y + 4;
      c.fillStyle = 'rgba(4,6,16,.3)'; c.beginPath(); c.ellipse(x, y, 68, 21, 0, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(170,190,235,.42)'; c.lineWidth = 2.5; c.beginPath(); c.ellipse(x, y, 68, 21, 0, 0, TAU); c.stroke();
    }
    c.strokeStyle = '#59658f'; c.lineWidth = 6; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(74, 150); c.lineTo(1156, 150); c.lineTo(1196, 322); c.lineTo(34, 322); c.closePath(); c.stroke();
    c.strokeStyle = 'rgba(210,225,255,.5)'; c.lineWidth = 2; line(c, 36, 320, 1194, 320);
    /* 桅灯与朱红信号旗 */
    [[96, 150], [1134, 150]].forEach((p, i) => {
      c.strokeStyle = '#59658f'; c.lineWidth = 5; line(c, p[0], p[1], p[0], p[1] - 96);
      c.fillStyle = '#d6402c'; c.beginPath(); c.moveTo(p[0], p[1] - 96); c.lineTo(p[0] + (i ? -54 : 54), p[1] - 82); c.lineTo(p[0], p[1] - 66); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,170,120,.9)'; c.beginPath(); c.arc(p[0], p[1] - 104, 6, 0, TAU); c.fill();
    });
  }

  function paintVignette(c) {
    c.fillStyle = rad(c, L.W / 2, L.H * 0.56, L.W * 0.72, [[0, 'rgba(4,6,18,0)'], [0.62, 'rgba(4,6,18,0)'], [1, 'rgba(4,6,18,.62)']]);
    c.fillRect(0, 0, L.W, L.H);
  }
  function softSprite(size, rgb) {
    const cv = STD.Assets.makeCanvas(size, size), c = cv.getContext('2d');
    c.fillStyle = rad(c, size / 2, size / 2, size / 2, [[0, 'rgba(' + rgb + ',.9)'], [0.4, 'rgba(' + rgb + ',.42)'], [1, 'rgba(' + rgb + ',0)']]);
    c.fillRect(0, 0, size, size);
    return cv;
  }

  function quad(a, b, cx, cy, t) {
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]];
  }
  function drawRope(c, r, ox, oy) {
    const m = S.reduced ? 0.25 : 1, t = S.t / 1000;
    const cx = (r.a[0] + r.b[0]) / 2 + Math.sin(t * r.sp + r.ph) * r.amp * m;
    const cy = (r.a[1] + r.b[1]) / 2 + r.sag + Math.cos(t * r.sp * 0.7 + r.ph) * r.amp * 0.4 * m;
    c.strokeStyle = '#0b0f1e'; c.lineWidth = r.w + 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(r.a[0] + ox, r.a[1] + oy); c.quadraticCurveTo(cx + ox, cy + oy, r.b[0] + ox, r.b[1] + oy); c.stroke();
    c.strokeStyle = '#bfa678'; c.lineWidth = r.w;
    c.beginPath(); c.moveTo(r.a[0] + ox, r.a[1] + oy); c.quadraticCurveTo(cx + ox, cy + oy, r.b[0] + ox, r.b[1] + oy); c.stroke();
    if (r.flags) {
      const cols = ['#c9853f', '#3f8f86', '#d9cfae', '#a8432f'];
      for (let i = 1; i <= r.flags; i++) {
        const p = quad(r.a, r.b, cx, cy, i / (r.flags + 1));
        const f = Math.sin(t * 2.3 + i * 1.3) * 5 * m;
        c.fillStyle = cols[i % cols.length]; c.globalAlpha = 0.85;
        c.beginPath(); c.moveTo(p[0] + ox - 9, p[1] + oy); c.lineTo(p[0] + ox + 9, p[1] + oy); c.lineTo(p[0] + ox + f, p[1] + oy + 24); c.closePath(); c.fill();
        c.globalAlpha = 1;
      }
    }
  }

  const Scene = {
    S, LAMPS, EL, EN,
    build(scale) {
      k = scale;
      far = layer(FAR_M, paintFar, 0, 0, true); mid = layer(MID_M, paintMid); near = layer(0, paintNear);
      backC = STD.Assets.makeCanvas(L.W * k, L.H * k); backCtx = backC.getContext('2d', { alpha: false }); backKey = ''; lastPar = '';
      enemyC = layer(0, paintEnemy, EN.w, EN.h);
      vig = layer(0, paintVignette);
      elevC = {};
      if (!puff) { puff = softSprite(96, '214,226,255'); fogC = softSprite(256, '150,170,235'); }
      const scaled = (w, h) => layer(0, (c) => c.drawImage(fogC, 0, 0, w, h), w, h);
      fogS = fogs.map((f) => scaled(f.w, f.h)); enemyFog = scaled(1420, 520);
      glowS = LAMPS.map((l) => { const r = Math.ceil(l.r * 1.1); return layer(0, (c) => { c.fillStyle = rad(c, r, r, r, [[0, 'rgba(255,196,110,.55)'], [0.3, 'rgba(255,160,70,.16)'], [1, 'rgba(255,140,60,0)']]); c.fillRect(0, 0, r * 2, r * 2); }, r * 2, r * 2); });
      poolS = LAMPS.map((l) => { const p = l.pool; return layer(0, (c) => { c.translate(p.rx, p.ry); c.scale(1, p.ry / p.rx); c.fillStyle = rad(c, 0, 0, p.rx, [[0, 'rgba(255,186,96,.44)'], [0.55, 'rgba(255,150,70,.12)'], [1, 'rgba(255,140,60,0)']]); c.fillRect(-p.rx, -p.rx, p.rx * 2, p.rx * 2); }, p.rx * 2, p.ry * 2); });
      elevGlow = layer(0, (c) => { c.fillStyle = rad(c, EL.w / 2 + 20, 120, 120, [[0, 'rgba(255,200,120,.46)'], [1, 'rgba(255,150,70,0)']]); c.fillRect(0, 0, EL.w + 40, 240); }, EL.w + 40, 240);
    },
    setParallax(nx, ny) { S.tpx = nx; S.tpy = ny; },
    update(dt) {
      S.t += dt;
      const f = 1 - Math.pow(0.001, dt / 1000);
      const tx = S.reduced ? 0 : S.tpx, ty = S.reduced ? 0 : S.tpy;
      S.px += (tx - S.px) * f; S.py += (ty - S.py) * f;
      ventClock += dt;
      if (ventClock > 210) {
        ventClock = 0;
        VENTS.forEach((v) => {
          if (puffs.length < 42) puffs.push({ x: v.x + (Math.random() - 0.5) * 8, y: v.y, vx: v.vx * (0.6 + Math.random() * 0.8), vy: v.vy * (0.7 + Math.random() * 0.6), r: 12 + Math.random() * 8, life: 0, max: 2200 + Math.random() * 900 });
        });
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.life += dt;
        if (p.life >= p.max) { puffs.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 0.02;
      }
      fogs.forEach((fg) => { fg.x += fg.v * dt; if (fg.x > L.W + 100) fg.x = -fg.w - 100; });
    },
    lampFlicker(l) { const t = S.t / 1000; return 1 + 0.05 * Math.sin(t * 11.3 + l.ph) + 0.035 * Math.sin(t * 6.1 + l.ph * 2.3) + 0.02 * Math.sin(t * 23 + l.ph); },
    elevY() { return -S.elev * 980; },
    /* 背景画布：三层 + 动态局部 */
    drawBack(c) {
      /* 视差偏移对齐到整个设备像素：整幅图层按 1:1 贴图，不触发逐像素滤波 */
      const sn = (v) => Math.round(v * k) / k, fq = (v) => Math.round((v * k) / FOG_Q) * FOG_Q / k;
      const fx = S.px * 12, mx = sn(S.px * 16), my = sn(S.py * 9), fxs = sn(-FAR_M + S.px * 8), fys = sn(-FAR_M + S.py * 5);
      const base = (cc) => {
        cc.drawImage(far, fxs, fys, L.W + FAR_M * 2, L.H + FAR_M * 2);
        for (let i = 0; i < fogs.length; i++) { const fg = fogs[i]; cc.globalAlpha = fg.a; cc.drawImage(fogS[i], fq(fg.x + fx), fg.y, fg.w, fg.h); }
        cc.globalAlpha = 1;
        cc.drawImage(mid, -MID_M + mx, -MID_M + my, L.W + MID_M * 2, L.H + MID_M * 2);
      };
      const par = fxs + '|' + fys + '|' + mx + '|' + my + '|' + k;
      if (Scene.backCache && par === lastPar) {
        let key = par; for (let i = 0; i < fogs.length; i++) key += '|' + fq(fogs[i].x + fx);
        if (key !== backKey) { backCtx.setTransform(k, 0, 0, k, 0, 0); base(backCtx); backKey = key; Scene.backBuilds++; }
        c.drawImage(backC, 0, 0, L.W, L.H);
      } else base(c);
      lastPar = par;
      /* 灯芯辉光（随中景）：预渲染贴图，闪烁只调透明度 */
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < LAMPS.length; i++) {
        const l = LAMPS[i], r = Math.ceil(l.r * 1.1);
        c.globalAlpha = Math.min(1, Scene.lampFlicker(l) * 0.9); c.drawImage(glowS[i], l.x + mx - r, l.y + my - r, r * 2, r * 2);
      }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i], a = Math.sin(Math.PI * Math.min(1, p.life / p.max));
        c.globalAlpha = 0.34 * a; c.drawImage(puff, p.x - p.r + mx, p.y - p.r + my, p.r * 2, p.r * 2);
      }
      c.globalAlpha = 1;
      drawRope(c, ROPES[2], mx, my);
      /* 对方飞船自雾中靠近 */
      if (S.enemy > 0.001) {
        /* 自雾中滑入并淡入。整艘船始终按 1:1、整像素位置贴图：带缩放的整船绘制在没有显卡加速时每帧要花近 10 毫秒 */
        const e = S.enemy, oy = (1 - e) * -330;
        c.globalAlpha = Math.min(1, e * 1.25);
        c.drawImage(enemyC, EN.x, sn(EN.y + oy), EN.w, EN.h);
        const fa = 0.5 * Math.sin(Math.PI * Math.min(1, e));
        if (fa > 0.004) { c.globalAlpha = fa; c.drawImage(enemyFog, 250, sn(120 + oy), 1420, 520); }
        c.globalAlpha = 1;
      }
      c.drawImage(near, 0, 0, L.W, L.H);
      /* 甲板上的灯光投影 */
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < LAMPS.length; i++) {
        const p = LAMPS[i].pool;
        c.globalAlpha = Math.min(1, Scene.lampFlicker(LAMPS[i]) * 0.9); c.drawImage(poolS[i], p.x - p.rx, p.y - p.ry, p.rx * 2, p.ry * 2);
      }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      drawRope(c, ROPES[0], 0, 0); drawRope(c, ROPES[1], 0, 0);
      /* 升降机：交战时整体上升退场 */
      if (S.elev < 0.999) {
        const n = Math.max(3, S.shopN), ey = Scene.elevY();
        if (!elevC[n]) elevC[n] = layer(0, (cc) => paintElevator(cc, n), EL.w, EL.h);
        const t = S.t / 1000, sw = (S.reduced ? 0.3 : 1) * Math.sin(t * 0.8) * 3;
        c.strokeStyle = '#0b0f1e'; c.lineWidth = 5; c.lineCap = 'round';
        [EL.x + 26, EL.x + EL.w - 26].forEach((x, i) => {
          c.beginPath(); c.moveTo(x, EL.y + 12 + ey); c.quadraticCurveTo(x + sw * (i ? 1 : -1), (EL.y + ey) / 2 + 40, x + (i ? -30 : 30), -30); c.stroke();
        });
        c.strokeStyle = '#8e7a58'; c.lineWidth = 2.5;
        [EL.x + 26, EL.x + EL.w - 26].forEach((x, i) => {
          c.beginPath(); c.moveTo(x, EL.y + 12 + ey); c.quadraticCurveTo(x + sw * (i ? 1 : -1), (EL.y + ey) / 2 + 40, x + (i ? -30 : 30), -30); c.stroke();
        });
        const eyS = S.elev < 0.001 ? 0 : ey;
        c.drawImage(elevC[n], EL.x, EL.y + eyS, EL.w, EL.h);
        /* 升降机顶的灯芯 */
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = Math.min(1, Scene.lampFlicker({ ph: 5.2 }) * 0.9); c.drawImage(elevGlow, EL.x - 20, EL.y - 80 + eyS, EL.w + 40, 240);
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
      if (S.dim > 0.001) { c.fillStyle = 'rgba(5,7,20,' + (0.5 * S.dim).toFixed(3) + ')'; rr(c, 400, 840, 1132, 216, 20); c.fill(); }
    },
    drawFront(c) { c.drawImage(vig, 0, 0, L.W, L.H); },
    backCache: true, backBuilds: 0,
    puffCount() { return puffs.length; }
  };
  STD.Scene = Scene;
  STD.Draw = { rr, lin, rad, line };
})(window);
