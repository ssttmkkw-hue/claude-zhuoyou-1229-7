/* 战斗结算：只处理数据。输入双方阵容副本与种子，输出逐事件战报；不读写招募状态，不依赖任何界面。
   规则：单位多的一方先攻（同数由种子裁决）；双方轮流，从左到右循环选存活攻击者；优先随机攻击护卫；
   攻防同时结算伤害；陶甲抵消一次正伤害；阵亡者双方同时移除，先攻方自左向右触发遗言，再处理另一方；
   召唤受六个槽位限制；双方全灭或达到 200 次攻击判平；事件链有上限并记录异常。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const CAP = { attacks: 200, chain: 600, batches: 80, extra: 8, slots: 6, damage: 12 };

  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return ('0000000' + (h >>> 0).toString(16)).slice(-8);
  }

  function snap(u) {
    return u ? { id: u.id, side: u.side, slot: u.slot, crew: u.crew, elite: u.elite, token: u.token, copy: !!u.copy, atk: u.atk, hp: u.hp, guard: u.guard, shield: u.shield, tier: u.tier } : null;
  }

  /* A、B：{ name, tier, units:[6 个招募单位或 null], sideFx?:[效果], route?:航线 }。opt：{ seed }。 */
  function run(A, B, opt) {
    const rng = STD.Rng.create('battle|' + opt.seed);
    const meta = [A, B], ev = [], queue = [], extra = [];
    const board = [new Array(CAP.slots).fill(null), new Array(CAP.slots).fill(null)];
    let seq = 0, sid = 0, attacks = 0, chain = 0, anomaly = null;
    const emit = (e) => { e.i = seq++; ev.push(e); return e; };
    const flags = [{}, {}];

    meta.forEach((S, side) => S.units.forEach((u, i) => {
      if (!u || i >= CAP.slots) return;
      const d = STD.defOf(u.crew);
      board[side][i] = { id: u.uid, side, slot: i, crew: u.crew, elite: !!u.elite, token: !!d.token, atk: u.atk, hp: u.hp, tier: d.tier, guard: !!u.guard, shield: !!u.shield, swift: !!d.swift, twin: !!d.twin, initial: true, gone: false };
    }));
    const alive = (s) => board[s].filter((u) => u && u.hp > 0);
    const find = (id) => { for (let s = 0; s < 2; s++) for (let i = 0; i < CAP.slots; i++) { const u = board[s][i]; if (u && u.id === id) return u; } return null; };
    const n0 = alive(0).length, n1 = alive(1).length;
    const first = n0 > n1 ? 0 : n1 > n0 ? 1 : rng.int(2);
    const R = opt.routes && STD.Routes ? STD.Routes.runtime({ meta, board, emit, first }) : null;

    emit({ t: 'start', first, sides: [0, 1].map((s) => ({ name: meta[s].name, tier: meta[s].tier, route: opt.routes ? (meta[s].route || null) : null, units: board[s].map(snap) })) });
    if (R) R.begin();

    function fire(on, u, ctx) {
      const d = STD.defOf(u.crew);
      if (!d || !d.fx) return;
      for (let i = 0; i < d.fx.length; i++) if (d.fx[i].on === on) queue.push({ u, fx: d.fx[i], ctx: ctx || null, k: on + i });
    }

    function pick(u, who, ctx) {
      const mine = board[u.side], ok = (v) => v && v.hp > 0;
      switch (who) {
        case 'self': return ok(u) && !u.gone ? [u] : [];
        case 'allies': return alive(u.side).filter((v) => v !== u);
        case 'team': return alive(u.side);
        case 'left': return ok(mine[u.slot - 1]) ? [mine[u.slot - 1]] : [];
        case 'right': return ok(mine[u.slot + 1]) ? [mine[u.slot + 1]] : [];
        case 'adjacent': return [mine[u.slot - 1], mine[u.slot + 1]].filter(ok);
        case 'leftmost': { const a = alive(u.side); return a.length ? [a[0]] : []; }
        case 'leftmostBare': { const a = alive(u.side).filter((x) => !x.shield); return a.length ? [a[0]] : []; }   /* 最左侧还没有陶甲的 */
        case 'rightmost': { const a = alive(u.side); return a.length ? [a[a.length - 1]] : []; }
        case 'randomAlly': { const a = alive(u.side).filter((v) => v !== u); return a.length ? [a[rng.int(a.length)]] : []; }
        case 'target': return ctx && ctx.target && ok(ctx.target) && !ctx.target.gone ? [ctx.target] : [];
        case 'tokens': return alive(u.side).filter((v) => v.token);
        case 'shielded': return alive(u.side).filter((v) => v.shield);
        case 'unshielded': { const a = alive(u.side).filter((v) => !v.shield); return a.length ? [a[0]] : []; }
        default: return [];
      }
    }
    function pickEnemy(u, who) {
      const foes = alive(1 - u.side);
      if (!foes.length) return [];
      switch (who) {
        case 'allEnemies': return foes;
        case 'leftEnemy': return [foes[0]];
        case 'rightEnemy': return [foes[foes.length - 1]];
        case 'weakEnemy': return [foes.reduce((a, b) => (b.hp < a.hp ? b : a))];
        case 'strongEnemy': return [foes.reduce((a, b) => (b.atk > a.atk ? b : a))];
        default: return [foes[rng.int(foes.length)]];
      }
    }

    /* 结算一次伤害。陶甲先消耗；被陶甲挡下时航线减免保留。 */
    function damage(v, n) {
      const r = { u: v.id, dmg: 0, absorbed: false, blocked: 0, reduced: 0, hp: v.hp, dead: false };
      if (n <= 0 || v.hp <= 0) return r;
      if (v.shield) {
        v.shield = false; r.absorbed = true; r.blocked = n;   /* 记下陶甲挡掉的点数，供战报统计 */
        fire('shieldBreak', v);
        alive(v.side).forEach((w) => fire('allyShieldBreak', w, { target: v }));
        return r;
      }
      if (R) { const cut = R.reduce(v, n); if (cut > 0) { r.reduced = cut; n -= cut; } }
      if (n <= 0) return r;
      v.hp -= n; r.dmg = n; r.hp = v.hp; r.dead = v.hp <= 0;
      if (!r.dead) fire('hurt', v);
      return r;
    }

    /* o：复制体用，覆盖身材与等级 { atk, hp, tier } */
    function summon(side, tokenId, near, by, elite, o) {
      const row = board[side];
      let slot = -1;
      if (near >= 0 && near < CAP.slots && !row[near]) slot = near;
      else for (let d = 1; d < CAP.slots && slot < 0; d++) {
        if (near + d < CAP.slots && near + d >= 0 && !row[near + d]) slot = near + d;
        else if (near - d >= 0 && near - d < CAP.slots && !row[near - d]) slot = near - d;
      }
      if (slot < 0) { emit({ t: 'fizzle', by: by ? by.id : null, side, why: 'full', token: tokenId }); return null; }
      const d = STD.defOf(tokenId), m = elite ? 2 : 1;
      const u = { id: 'x' + side + '_' + (sid++), side, slot, crew: tokenId, elite: !!elite, token: !!d.token, copy: !!o, atk: (o ? o.atk : d.atk) * m, hp: (o ? o.hp : d.hp) * m, tier: o ? o.tier : d.tier, guard: !!d.guard, shield: !!d.shield, swift: false, twin: !!d.twin, initial: false, gone: false };
      row[slot] = u;
      emit({ t: 'summon', side, slot, unit: snap(u), by: by ? by.id : null });
      alive(side).forEach((w) => { if (w !== u) fire('allySummon', w, { target: u }); });
      return u;
    }

    function exec(u, fx, ctx, k) {
      if (fx.on !== 'death' && (u.hp <= 0 || u.gone)) return;
      if (fx.do === 'attackNow' && ctx && ctx.extra) return;          /* 追加攻击不会再引出追加攻击 */
      if (fx.limit) { u.cnt = u.cnt || {}; if ((u.cnt[k] || 0) >= fx.limit) return; u.cnt[k] = (u.cnt[k] || 0) + 1; }   /* 每场次数上限 */
      const m = u.elite ? 2 : 1;
      emit({ t: 'trigger', u: u.id, side: u.side, on: fx.on, do: fx.do });
      if (fx.do === 'summon') { for (let k = 0; k < fx.n; k++) summon(u.side, fx.token, u.slot, u, u.elite); }
      else if (fx.do === 'buff') {
        pick(u, fx.who, ctx).forEach((v) => {
          v.atk += (fx.atk || 0) * m; v.hp += (fx.hp || 0) * m;
          emit({ t: 'buff', u: v.id, by: u.id, atk: (fx.atk || 0) * m, hp: (fx.hp || 0) * m, natk: v.atk, nhp: v.hp });
        });
      } else if (fx.do === 'shield') {
        pick(u, fx.who, ctx).forEach((v) => { if (!v.shield) { v.shield = true; emit({ t: 'shield', u: v.id, by: u.id }); } });
      } else if (fx.do === 'damage') {
        for (let k = 0; k < (fx.times || 1); k++) pickEnemy(u, fx.who).forEach((v) => {
          const r = damage(v, fx.n * m); r.t = 'hit'; r.by = u.id; emit(r);
        });
      } else if (fx.do === 'attackNow') {
        pick(u, fx.who, ctx).forEach((v) => { if (extra.length < CAP.extra) extra.push(v.id); });
      } else if (fx.do === 'grant') {
        /* 赋予关键词：swift 只在开战时赋予才来得及生效 */
        pick(u, fx.who, ctx).forEach((v) => { if (!v[fx.key]) { v[fx.key] = true; emit({ t: 'grant', u: v.id, by: u.id, key: fx.key }); } });
      } else if (fx.do === 'copy') {
        /* 复制体：同名船员、固定身材、按 1 级计；不是初始船员 */
        pick(u, fx.who, ctx).forEach((v) => summon(u.side, v.crew, u.slot, u, false, { atk: (fx.atk || 1) * m, hp: (fx.hp || 1) * m, tier: 1 }));
      }
    }
    function drain() {
      while (queue.length) {
        if (++chain > CAP.chain) { anomaly = anomaly || 'chain_limit'; queue.length = 0; break; }
        const q = queue.shift(); exec(q.u, q.fx, q.ctx, q.k);
      }
    }
    /* 分批处理阵亡：同批双方同时移除，再按先攻方、另一方的顺序触发遗言 */
    function resolve() {
      let batches = 0;
      for (;;) {
        drain();
        const dead = [];
        [first, 1 - first].forEach((s) => board[s].forEach((u) => { if (u && u.hp <= 0) dead.push(u); }));
        if (!dead.length) break;
        if (++batches > CAP.batches) { anomaly = anomaly || 'batch_limit'; dead.forEach((u) => { board[u.side][u.slot] = null; u.gone = true; }); emit({ t: 'deaths', us: dead.map((u) => u.id) }); break; }
        dead.forEach((u) => { board[u.side][u.slot] = null; u.gone = true; });
        emit({ t: 'deaths', us: dead.map((u) => u.id) });
        dead.forEach((u) => fire('death', u));
        dead.forEach((u) => alive(u.side).forEach((w) => fire('allyDeath', w, { target: u })));
        drain();
        if (R) R.afterDeaths(dead, summon);
      }
    }

    function attack(a, isExtra) {
      const foes = alive(1 - a.side);
      if (!foes.length || a.hp <= 0 || a.gone) return false;
      const guards = foes.filter((u) => u.guard), pool = guards.length ? guards : foes;
      const d = pool[rng.int(pool.length)];
      attacks++;
      let atk = a.atk, bonus = 0;
      if (R) { bonus = R.attackBonus(a); atk += bonus; }
      const toD = damage(d, atk), toA = damage(a, d.atk);
      emit({ t: 'attack', side: a.side, a: a.id, d: d.id, atk, bonus, toD, toA, extra: !!isExtra });
      if (a.hp > 0) { fire('afterAttack', a, { target: d, extra: !!isExtra }); if (toD.dead) fire('kill', a, { target: d, extra: !!isExtra }); }
      resolve();
      return true;
    }
    function turn(a) {
      attack(a, false);
      if (a.twin && a.hp > 0 && !a.gone && attacks < CAP.attacks) attack(a, true);
      let n = 0;
      while (extra.length && attacks < CAP.attacks && n++ < CAP.extra) { const v = find(extra.shift()); if (v && v.hp > 0) attack(v, true); }
      extra.length = 0;
    }
    const over = () => !alive(0).length || !alive(1).length;

    /* 开战效果：阵营效果（船长、航线）在前，然后先攻方自左向右、再另一方 */
    [first, 1 - first].forEach((s) => (meta[s].sideFx || []).forEach((fx) => queue.push({ u: { id: 'side' + s, side: s, slot: -1, crew: null, elite: false, hp: 1, gone: false }, fx, ctx: null })));
    [first, 1 - first].forEach((s) => alive(s).forEach((u) => fire('combatStart', u)));
    resolve();
    /* 先手：进入轮替之前各攻击一次 */
    [first, 1 - first].forEach((s) => alive(s).filter((u) => u.swift).forEach((u) => { if (!over() && u.hp > 0 && !u.gone) turn(u); }));

    const ptr = [0, 0];
    let side = first, stall = 0;
    while (!over() && attacks < CAP.attacks && stall < 2) {
      let a = null;
      for (let k = 0; k < CAP.slots; k++) {
        const i = (ptr[side] + k) % CAP.slots, u = board[side][i];
        if (u && u.hp > 0 && u.atk > 0) { a = u; ptr[side] = (i + 1) % CAP.slots; break; }
      }
      if (a) { turn(a); stall = 0; } else stall++;
      side = 1 - side;
    }
    const a0 = alive(0), a1 = alive(1);
    const winner = a0.length && !a1.length ? 0 : a1.length && !a0.length ? 1 : -1;
    const surv = winner < 0 ? [] : (winner === 0 ? a0 : a1);
    const dmg = winner < 0 ? 0 : Math.min(CAP.damage, meta[winner].tier + surv.reduce((s, u) => s + u.tier, 0));
    const capped = attacks >= CAP.attacks && a0.length > 0 && a1.length > 0;   /* 达到攻击上限判平 */
    emit({ t: 'end', winner, damage: dmg, dmgParts: winner < 0 ? null : { tier: meta[winner].tier, units: surv.map((u) => ({ id: u.id, crew: u.crew, tier: u.tier })) }, survivors: [a0.map((u) => u.id), a1.map((u) => u.id)], attacks, capped, anomaly });
    return { events: ev, winner, damage: dmg, attacks, capped, anomaly, first, digest: fnv(JSON.stringify(ev)) };
  }

  STD.Combat = { run, CAP, fnv };
})(typeof window !== 'undefined' ? window : globalThis);
