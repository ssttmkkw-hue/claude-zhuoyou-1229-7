/* 粒子、冲击闪光、浮动数字与震屏。纯表现，可随时清空。
   预算：粒子 180、同时闪光 3、浮字 16；同一处的相同说明字合并成「×N」，位置相撞的浮字向上让开。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const TAU = Math.PI * 2;
  const MAX = 180, MAX_FLASH = 3, MERGE_MS = 520;
  const parts = [];
  const texts = [];
  const shake = { mag: 0, x: 0, y: 0 };
  let puff = null;
  const CERAMIC = ['#f6f3e6', '#d5eadf', '#a6cbc5', '#2f5fa8', '#e0b050', '#ffffff'];
  const COPPER = ['#f3bd7c', '#c9853f', '#8a5530', '#5fb3a4'];

  function add(p) { if (parts.length >= MAX) parts.shift(); parts.push(p); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  const Fx = {
    reduced: false,
    CERAMIC, COPPER,
    /* 材质碎片：沿 dir 方向扇形迸出，整体偏向上方，避开下方读数 */
    shards(x, y, dir, n, palette) {
      for (let i = 0; i < n; i++) {
        const a = dir + rnd(-1.25, 1.25), sp = rnd(0.16, 0.62), sz = rnd(5, 15);
        const pts = []; const m = 3 + (Math.random() < 0.4 ? 1 : 0);
        for (let j = 0; j < m; j++) { const aa = (j / m) * TAU + rnd(-0.4, 0.4); pts.push([Math.cos(aa) * sz * rnd(0.5, 1), Math.sin(aa) * sz * rnd(0.5, 1)]); }
        add({ type: 'shard', x: x + rnd(-22, 22), y: y + rnd(-30, 14), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.22, g: 0.0017, rot: rnd(0, TAU), vr: rnd(-0.012, 0.012), life: 0, max: rnd(480, 820), color: palette[Math.floor(Math.random() * palette.length)], pts });
      }
    },
    sparks(x, y, dir, n, rgb) {
      for (let i = 0; i < n; i++) {
        const a = dir + rnd(-1.1, 1.1), sp = rnd(0.25, 0.9);
        add({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.1, g: 0.0012, life: 0, max: rnd(170, 330), rgb: rgb || '255,206,130', w: rnd(1.6, 3.4) });
      }
    },
    smoke(x, y, n, spread) {
      for (let i = 0; i < n; i++) add({ type: 'smoke', x: x + rnd(-spread, spread), y: y + rnd(-spread * 0.5, spread * 0.3), vx: rnd(-0.03, 0.03), vy: rnd(-0.07, -0.02), r: rnd(18, 34), life: 0, max: rnd(460, 760) });
    },
    ring(x, y, rgb, r0, r1) { add({ type: 'ring', x, y, rgb: rgb || '255,255,255', r0: r0 || 20, r1: r1 || 96, life: 0, max: 260 }); },
    /* 远程效果的一道光迹 */
    bolt(x1, y1, x2, y2, rgb) { add({ type: 'bolt', x: x1, y: y1, x2, y2, rgb: rgb || '255,190,110', life: 0, max: 200 }); },
    flash(x, y, r, rgb) {
      let n = 0; for (let i = 0; i < parts.length; i++) if (parts[i].type === 'flash') n++;
      if (n >= MAX_FLASH) return;                          /* 连锁时不让闪光叠成一片白 */
      add({ type: 'flash', x, y, r, rgb: rgb || '255,240,210', life: 0, max: 120 });
    },
    /* 浮动文字。kind: 'dmg' 带朱红爆裂底形；'label' 为说明字 */
    text(str, x, y, o) {
      o = o || {};
      const kind = o.kind || 'label', size = o.size || 30;
      if (kind === 'label') {
        /* 合并：同一处刚出现过一模一样的说明字，就在原来那条上记「×N」并重新计时 */
        for (let i = texts.length - 1; i >= 0; i--) {
          const t = texts[i];
          if (t.kind === 'label' && t.base === str && t.life < MERGE_MS && Math.abs(t.x - x) < 70 && Math.abs(t.y0 - y) < 46) { t.n++; t.str = str + ' ×' + t.n; t.life = Math.min(t.life, 130); return; }
        }
      }
      /* 避让：与还没淡出的浮字相撞就让到它上方，最多让三次。
         浮字边显示边上升，先出现的那条已经升到半路，所以既比较「此刻」的位置，也比较两条各自升到头时的位置；
         伤害数字带一圈星芒底，占位按底图的半径算，不按字号算 */
      const y0 = y, rise = o.rise == null ? 34 : o.rise, w = Math.max(60, str.length * size * 0.9), hh = kind === 'dmg' ? 36 : size / 2;
      for (let tries = 0; tries < 3; tries++) {
        let hit = null, top = 0;
        for (let i = 0; i < texts.length; i++) {
          const t = texts[i];
          if (t.life >= t.max * 0.75 || Math.abs(t.x - x) >= (t.w + w) / 2) continue;
          const now = t.y - t.rise * STD.Ease.outCubic(t.life / t.max), end = t.y - t.rise + rise, gap = t.hh + hh + 2;
          if (Math.abs(now - y) < gap || Math.abs(end - y) < gap) { hit = t; top = Math.min(now, end); break; }
        }
        if (!hit) break;
        y = top - hit.hh - hh - 4;
      }
      texts.push({ str, base: str, n: 1, x, y, y0, w, hh, kind, color: o.color || '#fff', stroke: o.stroke || '#0b0f22', size, life: 0, max: o.max || 900, rise });
      if (texts.length > 16) texts.shift();
    },
    shakeBy(m) { if (!Fx.reduced) shake.mag = Math.max(shake.mag, m); },
    shakeOffset() { return shake; },
    update(dt) {
      if (shake.mag > 0.05) {
        shake.x = (Math.random() - 0.5) * 2 * shake.mag; shake.y = (Math.random() - 0.5) * 2 * shake.mag;
        shake.mag *= Math.exp(-dt / 70);
      } else { shake.mag = 0; shake.x = 0; shake.y = 0; }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life += dt;
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        if (p.vx !== undefined) { p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
        if (p.vr) p.rot += p.vr * dt;
        if (p.type === 'smoke') p.r += dt * 0.035;
      }
      for (let i = texts.length - 1; i >= 0; i--) { texts[i].life += dt; if (texts[i].life >= texts[i].max) texts.splice(i, 1); }
    },
    drawParticles(c) {
      if (!puff) {
        puff = STD.Assets.makeCanvas(96, 96); const pc = puff.getContext('2d');
        const gr = pc.createRadialGradient(48, 48, 0, 48, 48, 48); gr.addColorStop(0, 'rgba(220,228,250,.85)'); gr.addColorStop(1, 'rgba(220,228,250,0)');
        pc.fillStyle = gr; pc.fillRect(0, 0, 96, 96);
      }
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], k = p.life / p.max;
        if (p.type === 'shard') {
          c.save(); c.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4; c.translate(p.x, p.y); c.rotate(p.rot);
          c.fillStyle = p.color; c.beginPath(); c.moveTo(p.pts[0][0], p.pts[0][1]);
          for (let j = 1; j < p.pts.length; j++) c.lineTo(p.pts[j][0], p.pts[j][1]);
          c.closePath(); c.fill(); c.strokeStyle = 'rgba(20,30,60,.55)'; c.lineWidth = 1; c.stroke(); c.restore();
        } else if (p.type === 'spark') {
          c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(' + p.rgb + ',' + (1 - k).toFixed(3) + ')'; c.lineWidth = p.w; c.lineCap = 'round';
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 34, p.y - p.vy * 34); c.stroke(); c.globalCompositeOperation = 'source-over';
        } else if (p.type === 'smoke') {
          c.globalAlpha = 0.5 * Math.sin(Math.PI * k); c.drawImage(puff, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); c.globalAlpha = 1;
        } else if (p.type === 'ring') {
          const r = p.r0 + (p.r1 - p.r0) * STD.Ease.outCubic(k);
          c.strokeStyle = 'rgba(' + p.rgb + ',' + ((1 - k) * 0.85).toFixed(3) + ')'; c.lineWidth = 6 * (1 - k) + 1;
          c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.8, 0, 0, TAU); c.stroke();
        } else if (p.type === 'bolt') {
          const h = Math.min(1, k * 2.2), tl = Math.max(0, h - 0.45);
          c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(' + p.rgb + ',' + (1 - k * 0.6).toFixed(3) + ')'; c.lineWidth = 7 * (1 - k) + 2; c.lineCap = 'round';
          c.beginPath(); c.moveTo(p.x + (p.x2 - p.x) * tl, p.y + (p.y2 - p.y) * tl); c.lineTo(p.x + (p.x2 - p.x) * h, p.y + (p.y2 - p.y) * h); c.stroke(); c.globalCompositeOperation = 'source-over';
        } else if (p.type === 'flash') {
          const a = (1 - k) * (Fx.reduced ? 0.3 : 0.85), r = p.r * (0.6 + 0.4 * k);
          c.globalCompositeOperation = 'lighter';
          const gr = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); gr.addColorStop(0, 'rgba(' + p.rgb + ',' + a.toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + p.rgb + ',0)');
          c.fillStyle = gr; c.fillRect(p.x - r, p.y - r, r * 2, r * 2); c.globalCompositeOperation = 'source-over';
        }
      }
      c.globalAlpha = 1;
    },
    drawTexts(c) {
      for (let i = 0; i < texts.length; i++) {
        const t = texts[i], k = t.life / t.max;
        const pop = t.life < 130 ? 0.6 + 0.6 * STD.Ease.outBack(t.life / 130) : 1.2 - 0.2 * Math.min(1, (t.life - 130) / 90);
        const y = t.y - t.rise * STD.Ease.outCubic(k);
        c.save(); c.translate(t.x, y); c.scale(pop, pop); c.globalAlpha = k < 0.72 ? 1 : 1 - (k - 0.72) / 0.28;
        if (t.kind === 'dmg') {
          c.fillStyle = '#d6402c'; c.strokeStyle = '#3a0c08'; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath();
          for (let j = 0; j < 16; j++) { const a = (j / 16) * TAU - Math.PI / 2, r = j % 2 ? 24 : 38; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
          c.closePath(); c.fill(); c.stroke();
        }
        c.font = '800 ' + t.size + 'px ' + STD.FONT_NUM; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        c.lineWidth = 6; c.strokeStyle = t.stroke; c.strokeText(t.str, 0, 1); c.fillStyle = t.color; c.fillText(t.str, 0, 1);
        c.restore();
      }
    },
    clear() { parts.length = 0; texts.length = 0; shake.mag = 0; shake.x = 0; shake.y = 0; },
    count() { return parts.length + texts.length; },
    stats() { let f = 0; for (let i = 0; i < parts.length; i++) if (parts[i].type === 'flash') f++; return { parts: parts.length, texts: texts.length, flashes: f, shake: +shake.mag.toFixed(2) }; },
    peek() { return texts.map((t) => ({ str: t.str, x: Math.round(t.x), y: Math.round(t.y), kind: t.kind, life: Math.round(t.life) })); }
  };
  STD.FONT_NUM = '"Avenir Next Condensed","DIN Alternate","Arial Narrow","PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif';
  STD.FONT_CN = '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","Source Han Sans SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif';
  STD.Fx = Fx;
})(window);
