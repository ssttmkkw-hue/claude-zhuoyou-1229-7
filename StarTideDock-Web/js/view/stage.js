/* 舞台：画布尺寸、坐标换算、requestAnimationFrame 主循环、失焦暂停。 */
(function (g) {
  'use strict';
  const STD = g.STD, L = STD.Layout;
  const MAX_BACKING_W = 2560;         /* 限制高像素密度下的画布开销 */
  let stageEl, bgEl, fgEl, bg, fg, last = 0, raf = 0, started = false;
  const perf = { buf: new Float32Array(600), n: 0, i: 0 };

  /* 背景层的重绘节流：画面静止时隔帧重绘（灯光闪烁、雾、蒸汽以 30 次每秒更新足够），
     视差、升降机、对方飞船、压暗、震屏有变化时每帧重绘；手动步进（截图与验收）时每帧重绘。 */
  let bgTick = 0, bgKey = '', bgShaken = false, vigEl = null;
  function bgDue(sh) {
    const S = STD.Scene.S, key = S.elev.toFixed(3) + '|' + S.enemy.toFixed(3) + '|' + S.dim.toFixed(3) + '|' + Math.round(S.px * 16 * Stage.k) + '|' + Math.round(S.py * 9 * Stage.k) + '|' + S.shopN + '|' + Stage.k;
    const shaking = sh.x !== 0 || sh.y !== 0, moved = key !== bgKey || shaking || bgShaken;
    bgKey = key; bgShaken = shaking; bgTick++;
    return moved || Stage.manual || !Stage.bgThrottle || (bgTick & 1) === 0;
  }

  const Stage = {
    bgThrottle: true, bgDraws: 0,
    k: 1, scale: 1, paused: false, manual: false, time: 0,
    rec: null,                           /* 性能测量用：设为 { dt: [], work: [] } 后逐帧记录帧间隔与本帧计算加绘制的耗时 */
    init() {
      stageEl = document.getElementById('stage'); bgEl = document.getElementById('cv-bg'); fgEl = document.getElementById('cv-fg'); vigEl = document.getElementById('cv-vig');
      bg = bgEl.getContext('2d', { alpha: false }); fg = fgEl.getContext('2d');
      Stage.resize(true);
      let rt = 0;
      g.addEventListener('resize', () => { Stage.fit(); clearTimeout(rt); rt = setTimeout(() => Stage.resize(false), 120); });
      document.addEventListener('visibilitychange', () => Stage.setPaused(document.hidden));
      g.addEventListener('blur', () => Stage.setPaused(true));
      g.addEventListener('focus', () => Stage.setPaused(false));
    },
    fit() {
      const vw = g.innerWidth, vh = g.innerHeight, s = Math.min(vw / L.W, vh / L.H);
      Stage.scale = s;
      stageEl.style.transform = 'translate(' + Math.round((vw - L.W * s) / 2) + 'px,' + Math.round((vh - L.H * s) / 2) + 'px) scale(' + s + ')';
      return s;
    },
    resize(force) {
      const s = Stage.fit();
      const dpr = Math.min(g.devicePixelRatio || 1, 2);
      const w = Math.round(STD.clamp(L.W * s * dpr, 960, MAX_BACKING_W)), k = w / L.W;
      if (!force && Math.abs(k - Stage.k) < 0.001) return;
      Stage.k = k;
      [bgEl, fgEl].forEach((c) => { c.width = w; c.height = Math.round(L.H * k); });
      STD.Assets.flush();
      STD.Scene.build(k);
      /* 暗角是一张不变的图：单独放一层静态画布，交给浏览器合成，不必每帧重画 */
      if (vigEl) { vigEl.width = w; vigEl.height = Math.round(L.H * k); const vc = vigEl.getContext('2d'); vc.setTransform(k, 0, 0, k, 0, 0); STD.Scene.drawFront(vc); }
      bgKey = '';
      if (started) Stage.draw();
    },
    toDesign(cx, cy) {
      const r = fgEl.getBoundingClientRect();
      return { x: ((cx - r.left) / r.width) * L.W, y: ((cy - r.top) / r.height) * L.H };
    },
    setPaused(p) {
      if (Stage.manual) return;
      p = !!p;
      if (Stage.paused === p) return;
      Stage.paused = p;
      last = 0;                         /* 恢复时丢弃离开期间的时间差，避免跳帧 */
      STD.Audio.pause(p);
      STD.bus.emit('pause', p);
    },
    start() { started = true; if (!raf) raf = g.requestAnimationFrame(Stage.frame); },
    frame(now) {
      raf = g.requestAnimationFrame(Stage.frame);
      if (Stage.paused || Stage.manual) { last = 0; return; }
      let dt = last ? now - last : 16.7;
      last = now;
      perf.buf[perf.i] = dt; perf.i = (perf.i + 1) % perf.buf.length; if (perf.n < perf.buf.length) perf.n++;
      const rec = Stage.rec, t0 = rec ? g.performance.now() : 0, raw = dt;
      if (dt > 100) dt = 16.7;
      Stage.advance(dt);
      if (rec) { rec.dt.push(raw); rec.work.push(g.performance.now() - t0); }
    },
    advance(dt) {
      Stage.time += dt;
      STD.Anim.update(dt); STD.Scene.update(dt); STD.Fx.update(dt);
      STD.Assets.pump(1);
      STD.bus.emit('tick', dt);
      Stage.draw();
    },
    draw() {
      const k = Stage.k, sh = STD.Fx.shakeOffset();
      if (bgDue(sh)) { bg.setTransform(k, 0, 0, k, Math.round(sh.x * k), Math.round(sh.y * k)); STD.Scene.drawBack(bg); Stage.bgDraws++; }
      fg.setTransform(1, 0, 0, 1, 0, 0); fg.clearRect(0, 0, fgEl.width, fgEl.height);
      fg.setTransform(k, 0, 0, k, sh.x * k, sh.y * k);
      STD.Tokens.draw(fg, Stage.time);
      if (!vigEl) { fg.setTransform(k, 0, 0, k, 0, 0); STD.Scene.drawFront(fg); }
    },
    /* 逐帧检查用：停掉实时循环，由外部按固定步长推进 */
    setManual(m) { Stage.manual = !!m; last = 0; },
    step(ms) { Stage.advance(ms); },
    perfReport() {
      const a = Array.prototype.slice.call(perf.buf, 0, perf.n).sort((x, y) => x - y);
      if (!a.length) return null;
      const avg = a.reduce((s, v) => s + v, 0) / a.length;
      return { frames: a.length, avgMs: +avg.toFixed(2), fps: +(1000 / avg).toFixed(1), p95: +a[Math.floor(a.length * 0.95)].toFixed(2), p99: +a[Math.floor(a.length * 0.99)].toFixed(2), max: +a[a.length - 1].toFixed(2) };
    },
    perfReset() { perf.n = 0; perf.i = 0; }
  };
  STD.Stage = Stage;
})(window);
