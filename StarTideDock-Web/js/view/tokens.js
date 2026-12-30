/* 船员立牌：立绘剪影 + 黄铜底座 + 攻击尖旗 / 船体读数牌。读数字号不随立牌缩放，720p 下保持 ≥18px。 */
(function (g) {
  'use strict';
  const STD = g.STD, L = STD.Layout;
  const TAU = Math.PI * 2;
  const ZORDER = { enemy: 0, shop: 1, deck: 2, bench: 3 };
  const list = [];
  const map = {};

  function ell(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); }

  /* 屏幕位置：升降机上的随升降机移动，对方的随飞船靠近 */
  function place(t) {
    const S = STD.Scene.S;
    let x = t.x + t.ox, y = t.y + t.oy, a = t.alpha, s = t.s * t.sc * (1 + 0.05 * t.hv - 0.05 * t.pr);
    if (t.zone === 'shop' && !t.free) y += STD.Scene.elevY();
    if (t.zone === 'enemy') {
      const e = S.enemy;                                   /* 与 Scene.drawBack 里的对方飞船同步：只平移与淡入，不缩放 */
      y += (1 - e) * -330; a *= Math.min(1, e * 1.25);
    }
    return { x, y, s, a };
  }

  function drawBase(c, x, y, s, t) {
    const enemy = t.zone === 'enemy';
    if (t.d.elite) {
      /* 精英：轮廓上多一层黄铜台阶和两侧的翼形护耳（不只是换颜色），再配右上角的星徽 */
      const br = c.createLinearGradient(x - 76 * s, 0, x + 76 * s, 0);
      br.addColorStop(0, '#ffe7a6'); br.addColorStop(0.5, '#c8922e'); br.addColorStop(1, '#5e3c12');
      c.fillStyle = '#2a1608'; ell(c, x, y + 15 * s, 76 * s, 23 * s); c.fill();
      c.fillStyle = br; ell(c, x, y + 9 * s, 76 * s, 23 * s); c.fill();
      c.strokeStyle = '#3a1d0a'; c.lineWidth = 1.6; c.lineJoin = 'round';
      [-1, 1].forEach((d) => {
        c.fillStyle = d < 0 ? '#ffe09a' : '#b9842c';
        c.beginPath(); c.moveTo(x + d * 62 * s, y + 4 * s); c.quadraticCurveTo(x + d * 88 * s, y - 2 * s, x + d * 86 * s, y - 34 * s);
        c.quadraticCurveTo(x + d * 78 * s, y - 16 * s, x + d * 66 * s, y - 12 * s); c.closePath(); c.fill(); c.stroke();
      });
    }
    c.fillStyle = enemy ? '#141a33' : '#2e1a14'; ell(c, x, y + 7 * s, 62 * s, 19 * s); c.fill();
    const gr = c.createLinearGradient(x - 62 * s, 0, x + 62 * s, 0);
    if (enemy) { gr.addColorStop(0, '#b9c6e8'); gr.addColorStop(0.5, '#55628f'); gr.addColorStop(1, '#1e2648'); }
    else { gr.addColorStop(0, '#f6c588'); gr.addColorStop(0.5, '#a9652f'); gr.addColorStop(1, '#4a2c1c'); }
    c.fillStyle = gr; ell(c, x, y, 62 * s, 19 * s); c.fill();
    c.fillStyle = 'rgba(20,12,10,.5)'; ell(c, x, y, 50 * s, 14 * s); c.fill();
    c.strokeStyle = 'rgba(255,240,205,.65)'; c.lineWidth = 1.6;
    c.beginPath(); c.ellipse(x, y, 60 * s, 17.5 * s, 0, Math.PI * 1.05, Math.PI * 1.6); c.stroke();
    if (t.d.elite) {
      /* 精英：底座外加一圈金边 */
      c.strokeStyle = '#ffd766'; c.lineWidth = 3.5 * s + 1; ell(c, x, y, 64 * s, 20.5 * s); c.stroke();
      c.strokeStyle = 'rgba(255,240,190,.9)'; c.lineWidth = 1.4; ell(c, x, y, 68 * s, 22.5 * s); c.stroke();
    }
    if (t.d.guard) {
      /* 护卫：铆钉铁环 + 锚形记号（形状提示，不只靠颜色） */
      c.strokeStyle = '#27303f'; c.lineWidth = 7 * s; ell(c, x, y + 1, 66 * s, 21 * s); c.stroke();
      c.fillStyle = '#b9c6da';
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.3; c.beginPath(); c.arc(x + Math.cos(a) * 66 * s, y + 1 + Math.sin(a) * 21 * s, 2.4 * s + 0.6, 0, TAU); c.fill(); }
    }
  }

  function drawShield(c, s, a) {
    /* 陶甲：环绕立绘的釉面穹壳，下方开口，不遮读数 */
    const cy = -72 * s, rx = 82 * s, ry = 88 * s;
    c.save(); c.globalAlpha *= a;
    const gr = c.createRadialGradient(-22 * s, cy - 30 * s, 4, 0, cy, rx * 1.05);
    gr.addColorStop(0, 'rgba(236,252,246,.26)'); gr.addColorStop(0.7, 'rgba(170,226,214,.05)'); gr.addColorStop(1, 'rgba(206,242,232,.3)');
    c.fillStyle = gr; c.beginPath(); c.ellipse(0, cy, rx, ry, 0, Math.PI * 0.86, Math.PI * 0.14); c.closePath(); c.fill();
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(216,244,234,.95)'; c.lineWidth = 4.5 * s + 1; c.beginPath(); c.ellipse(0, cy, rx, ry, 0, Math.PI * 0.86, Math.PI * 0.14); c.stroke();
    c.strokeStyle = 'rgba(47,95,168,.9)'; c.lineWidth = 1.6; c.beginPath(); c.ellipse(0, cy, rx - 6 * s, ry - 6 * s, 0, Math.PI * 0.9, Math.PI * 0.1); c.stroke();
    c.strokeStyle = 'rgba(47,95,168,.55)'; c.lineWidth = 1.4;
    [-0.5, 0, 0.5].forEach((o) => { c.beginPath(); c.ellipse(o * rx * 1.1, cy, rx * 0.55, ry, 0, Math.PI * 1.22, Math.PI * 1.78); c.stroke(); });
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3.5 * s + 0.5; c.beginPath(); c.ellipse(0, cy, rx - 12 * s, ry - 12 * s, 0, Math.PI * 1.12, Math.PI * 1.36); c.stroke();
    c.restore();
  }

  function drawBody(c, t) {
    const p = place(t);
    if (p.a <= 0.01) return;
    const k = STD.Stage.k, s = p.s, x = p.x, y = p.y, lift = t.lift + 7 * t.hv;
    c.globalAlpha = p.a * Math.max(0.15, 0.5 - lift * 0.008);
    c.fillStyle = '#000'; ell(c, x + lift * 0.35, y + 8 + lift * 0.55, 64 * s * (1 + lift * 0.006), 18 * s); c.fill();
    c.globalAlpha = p.a;
    drawBase(c, x, y - lift, s, t);
    const px = 150 * s, spx = 150 * t.s * k * 1.12;
    c.save(); c.translate(x, y - lift - 6 * s); c.rotate(t.rot); c.scale(t.sx, t.sy);
    c.save(); if (t.flip) c.scale(-1, 1);
    c.drawImage(STD.Assets.sprite(t.crew, spx), -px / 2, -px, px, px);
    if (t.flash > 0.01) { c.globalAlpha = p.a * Math.min(1, t.flash); c.drawImage(STD.Assets.silhouette(t.crew, spx, '#ffffff'), -px / 2, -px, px, px); c.globalAlpha = p.a; }
    const gl = STD.defOf(t.crew).glow;
    if (gl) {
      const fl = STD.Scene.lampFlicker({ ph: t.seed }), r = gl.r * px * fl, gx = (gl.x - 0.5) * px, gy = -(1 - gl.y) * px;
      c.globalCompositeOperation = 'lighter';
      const gr = c.createRadialGradient(gx, gy, 0, gx, gy, r); gr.addColorStop(0, 'rgba(' + gl.color + ',' + (0.55 * fl).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + gl.color + ',0)');
      c.fillStyle = gr; c.fillRect(gx - r, gy - r, r * 2, r * 2); c.globalCompositeOperation = 'source-over';
    }
    c.restore();
    if (t.shieldA > 0.01) drawShield(c, s, t.shieldA);
    c.restore();
    c.globalAlpha = 1;
  }

  function badge(c, x, y, kind, val, scale, tone) {
    c.save(); c.translate(x, y); c.scale(scale, scale); c.lineJoin = 'round';
    c.beginPath();
    if (kind === 'atk') { c.moveTo(-27, -19); c.lineTo(17, -19); c.lineTo(29, 0); c.lineTo(17, 19); c.lineTo(-27, 19); c.lineTo(-17, 0); }
    else if (tone === 'hurt') { /* 受损：牌角缺一块（形状提示） */ c.moveTo(-25, -19); c.lineTo(13, -19); c.lineTo(17, -11); c.lineTo(25, -9); c.lineTo(25, 6); c.lineTo(0, 22); c.lineTo(-25, 6); }
    else { c.moveTo(-25, -19); c.lineTo(25, -19); c.lineTo(25, 6); c.lineTo(0, 22); c.lineTo(-25, 6); }
    c.closePath();
    const gr = c.createLinearGradient(0, -19, 0, 21);
    if (kind === 'atk') { gr.addColorStop(0, '#ffdc8f'); gr.addColorStop(1, '#ee8f2a'); } else { gr.addColorStop(0, '#effaf5'); gr.addColorStop(1, '#86cbbd'); }
    c.fillStyle = gr; c.fill();
    c.strokeStyle = kind === 'atk' ? '#3a1d0a' : '#10303a'; c.lineWidth = 3; c.stroke();
    c.font = '800 29px ' + STD.FONT_NUM; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = tone === 'hurt' ? '#b0180e' : tone === 'buff' ? '#0b6a3a' : (kind === 'atk' ? '#2a1608' : '#0d2a33');
    c.fillText(String(val), kind === 'atk' ? 2 : (tone === 'hurt' ? -2 : 0), kind === 'atk' ? 1 : -1);
    c.restore();
  }

  function drawBadges(c, t) {
    const p = place(t);
    if (p.a <= 0.01) return;
    const bx = 30 + 12 * t.s, y = p.y - t.lift - 7 * t.hv + 25;
    c.globalAlpha = p.a;
    if (t.d.guard) {
      c.fillStyle = '#1b2230'; c.beginPath(); c.arc(p.x, y - 3, 12, 0, TAU); c.fill();
      c.strokeStyle = '#ffc45a'; c.lineWidth = 2.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(p.x, y - 11); c.lineTo(p.x, y + 4); c.moveTo(p.x - 5, y - 7); c.lineTo(p.x + 5, y - 7); c.stroke();
      c.beginPath(); c.arc(p.x, y - 3, 7, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    }
    badge(c, p.x - bx, y, 'atk', t.d.atk, t.punchA, t.d.atk > t.d.baseAtk ? 'buff' : null);
    badge(c, p.x + bx, y, 'hp', Math.max(0, t.d.hp), t.punchH, t.d.hp < t.d.maxHp ? 'hurt' : (t.d.maxHp > t.d.baseHp ? 'buff' : null));
    c.globalAlpha = 1;
  }

  function star(c, x, y, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.46 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath();
  }
  /* 立牌上角的记号：升降机上标船员等级；精英标金星；冻结标冰锁。都有形状，不只靠颜色 */
  function drawCorner(c, t) {
    const p = place(t);
    if (p.a <= 0.01) return;
    const top = p.y - t.lift - 7 * t.hv - 146 * p.s;
    c.globalAlpha = p.a;
    if (t.zone === 'shop' && !t.free) {
      const x = p.x - 66 * p.s - 6, y = top + 18;
      c.fillStyle = '#141a33'; c.strokeStyle = '#f3bd7c'; c.lineWidth = 2.5; c.beginPath();
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; c.lineTo(x + Math.cos(a) * 21, y + Math.sin(a) * 21); }
      c.closePath(); c.fill(); c.stroke();
      c.font = '800 27px ' + STD.FONT_NUM; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe0a3'; c.fillText(String(t.d.tier), x, y + 1);
      if (Tokens.frozen) {
        const lx = p.x + 66 * p.s + 4, ly = top + 20;
        c.strokeStyle = '#bff4ff'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.arc(lx, ly - 7, 8, Math.PI, 0); c.stroke();
        c.fillStyle = '#58d6f0'; c.strokeStyle = '#06303c'; c.lineWidth = 2; c.beginPath(); c.rect(lx - 12, ly - 7, 24, 19); c.fill(); c.stroke();
        c.fillStyle = '#06303c'; c.beginPath(); c.arc(lx, ly + 1, 3.2, 0, TAU); c.fill(); c.fillRect(lx - 1.3, ly + 1, 2.6, 7);
      }
    }
    if (t.d.elite) {
      const x = p.x + 60 * p.s, y = top + 16;
      c.fillStyle = '#ffd766'; c.strokeStyle = '#5b3310'; c.lineWidth = 2.5; c.lineJoin = 'round'; star(c, x, y, 19); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.7)'; star(c, x - 2, y - 2, 7); c.fill();
    }
    c.globalAlpha = 1;
  }

  function drawMark(c, m, time) {
    const p = L.slot(m.zone, m.idx, STD.Scene.S.shopN), rx = (m.zone === 'bench' ? 54 : 74), ry = rx * 0.31, y = p.y + 4;
    const ok = m.kind !== 'bad', col = ok ? '88,214,240' : '255,90,60';
    c.save();
    if (m.kind !== 'hint') { c.fillStyle = 'rgba(' + col + ',.16)'; ell(c, p.x, y, rx, ry); c.fill(); }
    c.strokeStyle = 'rgba(' + col + ',' + (m.kind === 'hint' ? 0.55 : 0.95) + ')'; c.lineWidth = m.kind === 'hint' ? 2.5 : 4;
    c.setLineDash(ok ? [12, 8] : []); c.lineDashOffset = -time / 40;
    ell(c, p.x, y, rx, ry); c.stroke(); c.setLineDash([]);
    if (m.kind !== 'hint') {
      /* 形状提示：可落为加号，不可落为叉号 */
      c.lineWidth = 5; c.lineCap = 'round'; c.beginPath();
      if (ok) { c.moveTo(p.x - 11, y); c.lineTo(p.x + 11, y); c.moveTo(p.x, y - 8); c.lineTo(p.x, y + 8); }
      else { c.moveTo(p.x - 10, y - 7); c.lineTo(p.x + 10, y + 7); c.moveTo(p.x + 10, y - 7); c.lineTo(p.x - 10, y + 7); }
      c.stroke();
    }
    c.restore();
  }

  /* 潮汐航线的甲板投影：顺风为琥珀色风纹，雾港为淡蓝雾环，回流为青绿回卷。形状各不相同，不只靠颜色区分 */
  const PROJ = { tailwind: '255,196,90', fog: '170,210,255', backflow: '120,230,200' };
  function drawProj(c, m, time) {
    const p = L.slot(m.zone, m.idx, 3), col = PROJ[m.route] || '255,255,255', a = m.strong ? 1 : 0.62, rx = 80 * p.s, ry = 26 * p.s, y = p.y + 4;
    const still = STD.Fx.reduced, t = still ? 0 : time;
    c.save();
    c.fillStyle = 'rgba(' + col + ',' + (0.13 * a) + ')'; ell(c, p.x, y, rx, ry); c.fill();
    c.strokeStyle = 'rgba(' + col + ',' + (0.85 * a) + ')'; c.lineWidth = 3; c.lineCap = 'round';
    if (m.route === 'tailwind') {
      /* 三道朝敌方方向流动的风纹 */
      ell(c, p.x, y, rx, ry); c.stroke();
      const dir = m.zone === 'enemy' ? 1 : -1, ph = (t / 900) % 1;
      for (let i = 0; i < 3; i++) { const yy = y + dir * (ry + 8 + ((i + ph) % 3) * 9); c.globalAlpha = a * (1 - ((i + ph) % 3) / 3); c.beginPath(); c.moveTo(p.x - 26, yy + dir * -7); c.lineTo(p.x, yy + dir * 3); c.lineTo(p.x + 26, yy + dir * -7); c.stroke(); }
    } else if (m.route === 'fog') {
      /* 两圈虚线雾环 */
      c.setLineDash([4, 9]); c.lineDashOffset = -t / 70; ell(c, p.x, y, rx, ry); c.stroke();
      c.globalAlpha = 0.55 * a; c.lineDashOffset = t / 90; ell(c, p.x, y, rx + 12, ry + 6); c.stroke(); c.setLineDash([]);
    } else {
      /* 回卷的箭头环 */
      c.setLineDash([16, 10]); c.lineDashOffset = t / 40; ell(c, p.x, y, rx, ry); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.moveTo(p.x + rx - 4, y - 14); c.lineTo(p.x + rx + 2, y - 1); c.lineTo(p.x + rx + 15, y - 9); c.stroke();
    }
    c.restore();
  }
  /* 固定的物理槽位编号（1–6）：航线按号位照顾船员 */
  function drawSlotNums(c) {
    c.save(); c.font = '700 22px ' + (STD.FONT_NUM || 'sans-serif'); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 6; i++) {
      const p = L.deckSlot(i), x = p.x - 86, y = p.y + 30;
      c.fillStyle = 'rgba(10,14,30,.7)'; c.beginPath(); c.arc(x, y, 15, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,224,170,.55)'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = 'rgba(255,236,200,.95)'; c.fillText(String(i + 1), x, y + 1);
    }
    c.restore();
  }

  const Tokens = {
    list, map,
    ghost: null, marks: [], proj: [], slotNums: false, selected: null, dragged: null, frozen: false,
    get(uid) { return map[uid]; },
    ensure(unit, zone, pos) {
      let t = map[unit.uid];
      const def = STD.defOf(unit.crew), m = unit.elite ? 2 : 1;
      if (!t) {
        t = map[unit.uid] = { uid: unit.uid, crew: unit.crew, zone, x: pos.x, y: pos.y, s: pos.s, ox: 0, oy: 0, sc: 1, rot: 0, lift: 0, sx: 1, sy: 1, alpha: 1, flash: 0, shieldA: 0, punchA: 1, punchH: 1, flip: zone === 'enemy', z: 0, free: false, hv: 0, pr: 0, seed: Math.random() * 6, leaving: false, battle: false, d: {} };
        list.push(t);
      }
      t.zone = zone;
      t.flip = zone === 'enemy';
      t.d = { atk: unit.atk, hp: unit.hp, maxHp: unit.maxHp || unit.hp, baseAtk: def.atk * m, baseHp: def.hp * m, shield: !!unit.shield, guard: !!unit.guard, tier: def.tier, elite: !!unit.elite, token: !!def.token };
      t.shieldA = unit.shield ? 1 : 0;
      return t;
    },
    remove(uid) { const t = map[uid]; if (!t) return; delete map[uid]; list.splice(list.indexOf(t), 1); STD.Anim.killOf(t); },
    clear() { list.slice().forEach((t) => Tokens.remove(t.uid)); Tokens.ghost = null; Tokens.marks = []; Tokens.proj = []; Tokens.selected = null; Tokens.dragged = null; Tokens.frozen = false; },
    screenPos(uid) { const t = map[uid]; return t ? place(t) : null; },
    hitTest(x, y, zones) {
      let best = null;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (zones && zones.indexOf(t.zone) < 0) continue;
        const p = place(t);
        if (p.a < 0.5 || t.leaving) continue;
        if (Math.abs(x - p.x) < 64 * p.s + 4 && y > p.y - 152 * p.s && y < p.y + 46) best = t;
      }
      return best;
    },
    draw(c, time) {
      const order = list.slice().sort((a, b) => (a.z - b.z) || (ZORDER[a.zone] - ZORDER[b.zone]) || (a.y - b.y));
      if (Tokens.slotNums) drawSlotNums(c);
      for (let i = 0; i < Tokens.proj.length; i++) drawProj(c, Tokens.proj[i], time);
      for (let i = 0; i < Tokens.marks.length; i++) drawMark(c, Tokens.marks[i], time);
      if (Tokens.ghost) {
        const gh = Tokens.ghost, px = 150 * gh.s;
        c.globalAlpha = 0.3; c.drawImage(STD.Assets.silhouette(gh.crew, 150 * gh.s * STD.Stage.k * 1.12, '#58d6f0'), gh.x - px / 2, gh.y - 6 * gh.s - px, px, px);
        c.globalAlpha = 0.8; c.strokeStyle = '#58d6f0'; c.lineWidth = 2.5; c.setLineDash([8, 7]); ell(c, gh.x, gh.y, 62 * gh.s, 19 * gh.s); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      }
      const sel = Tokens.selected && map[Tokens.selected];
      if (sel && sel.uid !== Tokens.dragged) {
        const p = place(sel), pul = 1 + 0.05 * Math.sin(time / 180);
        c.strokeStyle = 'rgba(88,214,240,.95)'; c.lineWidth = 4; ell(c, p.x, p.y, 74 * p.s * pul, 25 * p.s * pul); c.stroke();
        c.fillStyle = '#58d6f0'; c.beginPath(); c.moveTo(p.x - 9, p.y - 172 * p.s); c.lineTo(p.x + 9, p.y - 172 * p.s); c.lineTo(p.x, p.y - 158 * p.s); c.closePath(); c.fill();
      }
      const top = Tokens.dragged && map[Tokens.dragged];
      for (let i = 0; i < order.length; i++) if (order[i] !== top) drawBody(c, order[i]);
      STD.Fx.drawParticles(c);
      for (let i = 0; i < order.length; i++) if (order[i] !== top) { drawBadges(c, order[i]); drawCorner(c, order[i]); }
      if (top) { drawBody(c, top); drawBadges(c, top); drawCorner(c, top); }
      STD.Fx.drawTexts(c);
    }
  };
  STD.Tokens = Tokens;
})(window);
