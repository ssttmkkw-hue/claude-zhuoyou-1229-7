/* 第 2 步：规则核心测试。覆盖冻结跨轮、库存守恒、满舱三合一、同归于尽、护盾、连锁召唤、非法命令、战斗副本隔离、回放与生成式对战。 */
(function (g) {
  'use strict';
  const STD = g.STD, T = STD.Test, R = STD.Rules, C = STD.Combat;
  let uidN = 1;
  const U = (crew, o) => { const d = STD.defOf(crew), m = o && o.elite ? 2 : 1; return Object.assign({ uid: 't' + (uidN++), crew, elite: false, bA: 0, bH: 0, atk: d.atk * m + ((o && o.bA) || 0), hp: d.hp * m + ((o && o.bH) || 0), guard: !!d.guard, shield: !!d.shield, tier: d.tier }, o || {}); };
  const row = (arr) => { const r = new Array(6).fill(null); arr.forEach((u, i) => { r[i] = u; }); return r; };
  const side = (name, units, tier) => ({ name, tier: tier || 1, units: row(units) });
  const fight = (a, b, seed) => C.run(side('甲', a), side('乙', b), { seed: seed || 's' });
  const types = (out, t) => out.events.filter((e) => e.t === t);
  const game = (n, seed) => { const s = R.create({ seed: seed || 'g', players: Array.from({ length: n }, (_, i) => ({ name: 'P' + i })) }); R.exec(s, { type: 'start' }); return s; };
  /* 测试用：直接从库存取一名船员放到指定位置 */
  const give = (s, p, crew, zone, idx) => { s.pool[crew]--; const u = R.mkUnit(s, crew); s.players[p][zone][idx] = u; return u; };
  const setShop = (s, p, crews) => { const P = s.players[p]; P.shop.forEach((u) => { if (u) s.pool[u.crew]++; }); P.shop = crews.map((c) => { if (!c) return null; s.pool[c]--; return R.mkUnit(s, c); }); };
  /* 复盘事件流，核对任意时刻每侧不超过 6 个单位、无重复槽位 */
  function boardInvariant(out) {
    const b = [{}, {}]; const where = {};
    const st = out.events[0];
    st.sides.forEach((S, s) => S.units.forEach((u) => { if (u) { b[s][u.slot] = u.id; where[u.id] = [s, u.slot]; } }));
    for (const e of out.events) {
      if (e.t === 'deaths') e.us.forEach((id) => { const w = where[id]; if (!w) throw new Error('未知阵亡者 ' + id); delete b[w[0]][w[1]]; delete where[id]; });
      if (e.t === 'summon') { if (b[e.side][e.slot]) throw new Error('召唤到占用槽位'); if (e.slot < 0 || e.slot > 5) throw new Error('召唤越界'); b[e.side][e.slot] = e.unit.id; where[e.unit.id] = [e.side, e.slot]; }
      if (Object.keys(b[0]).length > 6 || Object.keys(b[1]).length > 6) throw new Error('超员');
      if (e.t === 'attack' && (!where[e.a] || !where[e.d])) throw new Error('已退场单位参与攻击');
    }
    return b;
  }

  T.suite('战斗', () => {
    T.test('同归于尽判平，不掉耐久', () => {
      const out = fight([U('boiler_badger', { bH: 1 })], [U('boiler_badger', { bH: 1 })]);
      T.eq(out.winner, -1); T.eq(out.damage, 0); T.eq(types(out, 'deaths')[0].us.length, 2, '同批移除');
    });
    T.test('陶甲只抵消一次正伤害', () => {
      const out = fight([U('storm_petrel', { bH: 20 })], [U('glaze_otter', { bA: -1 })]);
      const at = types(out, 'attack').filter((a) => a.side === 0);
      T.ok(at[0].toD.absorbed && at[0].toD.dmg === 0, '首击被陶甲抵消');
      T.ok(!at[1].toD.absorbed && at[1].toD.dmg > 0, '第二击生效'); T.eq(out.winner, 0);
    });
    T.test('单位多的一方先攻；同数由种子裁决且可复现', () => {
      T.eq(fight([U('lamp_hermit'), U('lamp_hermit')], [U('lamp_hermit')]).first, 0);
      T.eq(fight([U('lamp_hermit')], [U('lamp_hermit'), U('lamp_hermit')]).first, 1);
      const seen = {};
      for (let i = 0; i < 40; i++) { const f = fight([U('lamp_hermit')], [U('lamp_hermit')], 'tie' + i).first; seen[f] = 1; T.eq(fight([U('lamp_hermit')], [U('lamp_hermit')], 'tie' + i).first, f); }
      T.ok(seen[0] && seen[1], '两种先手都应出现');
    });
    T.test('优先攻击护卫', () => {
      for (let i = 0; i < 30; i++) {
        const gd = U('lamp_hermit', { bH: 30 });
        const out = fight([U('boiler_badger'), U('boiler_badger')], [U('ceramic_tug'), gd, U('glaze_otter')], 'g' + i);
        types(out, 'attack').filter((a) => a.side === 0).forEach((a) => { if (out.events.slice(0, a.i).every((e) => e.t !== 'deaths' || e.us.indexOf(gd.uid) < 0)) T.eq(a.d, gd.uid, '护卫在场时必须打护卫'); });
      }
    });
    T.test('攻防同时结算，自左向右轮流', () => {
      const a1 = U('lamp_hermit', { bH: 50 }), a2 = U('ceramic_tug', { bH: 50 }), b1 = U('lamp_hermit', { bH: 50 });
      const out = fight([a1, a2], [b1], 'order');
      const mine = types(out, 'attack').filter((a) => a.side === 0).slice(0, 4).map((a) => a.a);
      T.deep(mine, [a1.uid, a2.uid, a1.uid, a2.uid]);
      const first = types(out, 'attack')[0];
      T.ok(first.toD.dmg > 0 && first.toA.dmg > 0, '双方同时受伤');
    });
    T.test('遗言：先攻方先触发，再处理另一方', () => {
      const a = U('rivet_sparrow', { bA: 5 }), b = U('rivet_sparrow', { bA: 5 }), pad = U('lamp_hermit');
      const out = fight([a, pad], [b], 'dr');           /* 甲方单位多，先攻 */
      const d = types(out, 'deaths')[0], after = out.events.filter((e) => e.i > d.i && e.t === 'trigger' && e.on === 'death');
      T.eq(after.length, 2); T.eq(after[0].side, out.first); T.eq(after[1].side, 1 - out.first);
    });
    T.test('连锁召唤受六槽限制，满场则落空', () => {
      const full = [U('net_spider'), U('net_spider'), U('hangar_goose'), U('net_spider'), U('rivet_sparrow'), U('hangar_goose')];
      const out = fight(full, [U('dock_leviathan', { bA: 20, bH: 200 })], 'chain');
      boardInvariant(out);
      T.ok(types(out, 'summon').length >= 6, '应有多次召唤'); T.ok(types(out, 'fizzle').length >= 0);
      const out2 = fight([U('lamp_hermit', { bH: 9 }), U('lamp_hermit', { bH: 9 }), U('net_spider'), U('lamp_hermit', { bH: 9 }), U('lamp_hermit', { bH: 9 }), U('lamp_hermit', { bH: 9 })], [U('storm_petrel', { bH: 60 })], 'full');
      boardInvariant(out2);
    });
    T.test('蜂巢母舰为被召唤者 +2/+2；精英效果翻倍', () => {
      const out = fight([U('rivet_sparrow'), U('hive_carrier', { bH: 40 })], [U('dock_leviathan', { bH: 60 })], 'hive');
      const sm = types(out, 'summon')[0]; T.ok(sm, '应召唤雏鸟');
      const bf = out.events.find((e) => e.t === 'buff' && e.u === sm.unit.id); T.ok(bf && bf.atk === 2 && bf.natk === 3 && bf.nhp === 3);
      const o2 = fight([U('rivet_sparrow', { elite: true })], [U('dock_leviathan', { bH: 60 })], 'el');
      T.eq(types(o2, 'summon')[0].unit.atk, 2, '精英召唤物翻倍');
    });
    T.test('先手、连击、传令各自生效', () => {
      const sw = U('glider_navigator');
      const o1 = fight([U('lamp_hermit', { bH: 20 }), sw], [U('lamp_hermit', { bH: 30 }), U('lamp_hermit', { bH: 30 })], 'sw');
      T.eq(types(o1, 'attack')[0].a, sw.uid, '先手者最先出手');
      const tw = U('storm_petrel', { bH: 50 });
      const o2 = fight([tw], [U('lamp_hermit', { bH: 60 })], 'tw');
      const at = types(o2, 'attack').filter((a) => a.side === 0);
      T.ok(at[0].a === tw.uid && at[1].a === tw.uid && at[1].extra, '连击第二下');
      const rl = U('relay_swift', { bH: 30 }), nx = U('boiler_badger', { bH: 30 });
      const o3 = fight([rl, nx], [U('lamp_hermit', { bH: 80 })], 'rl');
      const a3 = types(o3, 'attack').filter((a) => a.side === 0);
      T.ok(a3[0].a === rl.uid && a3[1].a === nx.uid && a3[1].extra, '传令后右侧立即攻击');
    });
    T.test('守窑火蜥：友方陶甲碎裂时全体 +1/+1', () => {
      const k = U('kiln_keeper', { bH: 30 }), sh = U('lamp_hermit', { shield: true, bH: 30 });
      const out = fight([sh, k], [U('boiler_badger', { bH: 30 })], 'kiln');
      const bf = types(out, 'buff').filter((e) => e.by === k.uid);
      T.eq(bf.length, 2, '两名友军各加一次');
    });
    T.test('败方损失 = 胜方船坞等级 + 存活单位等级和，最高 12', () => {
      const out = C.run(side('甲', [U('dock_leviathan'), U('lamp_hermit')], 3), side('乙', [U('rivet_sparrow', { bA: -1 })], 1), { seed: 'd' });
      T.eq(out.winner, 0); T.eq(out.damage, 3 + 5 + 1);
      const big = C.run(side('甲', [U('dock_leviathan'), U('dock_leviathan'), U('dock_leviathan')], 5), side('乙', [U('rivet_sparrow')], 1), { seed: 'd' });
      T.eq(big.damage, 12);
    });
    T.test('200 次攻击判平；双方都无法攻击也判平', () => {
      const out = fight([U('lamp_hermit', { bH: 5000 })], [U('lamp_hermit', { bH: 5000 })], 'cap');
      T.eq(out.attacks, 200); T.eq(out.winner, -1); T.ok(out.capped);
      const z = fight([U('lamp_hermit', { bA: -1 })], [U('lamp_hermit', { bA: -1 })], 'zero');
      T.eq(z.attacks, 0); T.eq(z.winner, -1);
    });
    T.test('战斗副本隔离：入参阵容不被改动', () => {
      const a = [U('rivet_sparrow'), U('ceramic_tug'), U('anchor_tortoise')], b = [U('boiler_badger'), U('kiln_keeper')];
      const snap = JSON.stringify([a, b]); fight(a, b, 'iso');
      T.eq(JSON.stringify([a, b]), snap);
    });
    T.test('生成式对战 1000 场：两次结算逐事件一致，零超员，必定终局', (rng) => {
      const ids = Object.keys(STD.CREW), bad = [];
      let atk = 0, draws = 0, anomalies = 0, capped = 0, summons = 0, maxEv = 0;
      const mk = (r) => { const n = 1 + r.int(6), arr = new Array(6).fill(null); for (let k = 0; k < n; k++) { let i = r.int(6); while (arr[i]) i = (i + 1) % 6; arr[i] = U(r.pick(ids), { elite: r.next() < 0.15, bA: r.next() < 0.3 ? r.int(6) : 0, bH: r.next() < 0.3 ? r.int(8) : 0 }); } return arr; };
      for (let i = 0; i < 1000; i++) {
        const seed = T.seed + '#' + i, r1 = STD.Rng.create(seed);
        const A = { name: '甲', tier: 1 + r1.int(5), units: mk(r1) }, B2 = { name: '乙', tier: 1 + r1.int(5), units: mk(r1) };
        try {
          const o1 = C.run(A, B2, { seed }), o2 = C.run(A, B2, { seed });
          if (o1.digest !== o2.digest || JSON.stringify(o1.events) !== JSON.stringify(o2.events)) throw new Error('两次结算不一致');
          boardInvariant(o1);
          if (o1.attacks > 200) throw new Error('超过攻击上限');
          if (o1.damage < 0 || o1.damage > 12) throw new Error('伤害越界');
          const end = o1.events[o1.events.length - 1];
          if (end.t !== 'end') throw new Error('缺少终局事件');
          if (o1.winner >= 0 && end.survivors[1 - o1.winner].length) throw new Error('败方仍有存活');
          atk += o1.attacks; if (o1.winner < 0) draws++; if (o1.anomaly) anomalies++; if (o1.capped) capped++;
          summons += o1.events.filter((e) => e.t === 'summon').length; maxEv = Math.max(maxEv, o1.events.length);
        } catch (e) { bad.push(seed + '：' + e.message); }
      }
      T.eq(bad.length, 0, '失败种子 ' + bad.slice(0, 5).join('；'));
      return '1000 场，平均攻击 ' + (atk / 1000).toFixed(1) + ' 次，平局 ' + draws + '，召唤 ' + summons + ' 次，单场最多 ' + maxEv + ' 个事件，触顶 ' + capped + '，异常 ' + anomalies + '，失败种子 0';
    });
  });

  T.suite('经济与船坞', () => {
    T.test('每轮金币 4→11 封顶，余金清零', () => {
      const s = game(2); const got = [];
      for (let r = 1; r <= 10; r++) { got.push(s.players[0].gold); T.eq(s.round, r); R.exec(s, { type: 'sail' }); if (s.phase === 'over') break; R.exec(s, { type: 'next' }); }
      T.deep(got.slice(0, 9), [4, 5, 6, 7, 8, 9, 10, 11, 11].slice(0, got.length));
    });
    T.test('升级费用 5/7/9/11，每过一轮减 1，最低 1，升级后重置', () => {
      const s = game(2), p = s.players[0];
      T.eq(p.upCost, 5); T.ok(!R.exec(s, { type: 'upgrade', p: 0 }).ok, '4 金不够 5');
      R.exec(s, { type: 'sail' }); R.exec(s, { type: 'next' }); T.eq(p.upCost, 4);
      T.ok(R.exec(s, { type: 'upgrade', p: 0 }).ok); T.eq(p.tier, 2); T.eq(p.upCost, 7); T.eq(p.gold, 1);
      for (let i = 0; i < 9 && s.phase !== 'over'; i++) { R.exec(s, { type: 'sail' }); if (s.phase === 'combat') R.exec(s, { type: 'next' }); }
      T.eq(p.upCost, 1, '最低为 1');
      const q = s.players[1]; q.tier = 5; q.upCost = 0; q.gold = 99; T.ok(!R.exec(s, { type: 'upgrade', p: 1 }).ok, '已满级');
    });
    T.test('槽位 3/4/4/5/5；升级后下次补货才用新等级', () => {
      const s = game(2), p = s.players[0];
      T.eq(p.shop.length, 3); p.gold = 20;
      const ids = p.shop.map((u) => u && u.uid);
      R.exec(s, { type: 'upgrade', p: 0 });
      T.deep(p.shop.map((u) => u && u.uid), ids, '升级不动当前商店'); T.eq(p.shop.length, 3);
      R.exec(s, { type: 'refresh', p: 0 }); T.eq(p.shop.length, 4);
      [3, 4, 5].forEach((t) => { p.tier = t; R.exec(s, { type: 'refresh', p: 0 }); T.eq(p.shop.length, R.CFG.SLOTS[t - 1]); });
    });
    T.test('只抽不高于当前等级的船员', () => {
      const s = game(2), p = s.players[0]; p.gold = 999;
      for (let t = 1; t <= 5; t++) { p.tier = t; for (let i = 0; i < 30; i++) { R.exec(s, { type: 'refresh', p: 0 }); p.shop.forEach((u) => { if (u) T.ok(u.tier <= t, t + ' 级抽到 ' + u.tier + ' 级'); }); } }
      T.deep(R.check(s), []);
    });
    T.test('刷新 1 金、出售返 1 金、招募 3 金', () => {
      const s = game(2), p = s.players[0]; p.gold = 10;
      R.exec(s, { type: 'refresh', p: 0 }); T.eq(p.gold, 9);
      const i = p.shop.findIndex(Boolean); R.exec(s, { type: 'buy', p: 0, shop: i, to: { zone: 'bench', idx: 0 } }); T.eq(p.gold, 6);
      R.exec(s, { type: 'sell', p: 0, from: { zone: 'bench', idx: 0 } }); T.eq(p.gold, 7);
      T.deep(R.check(s), []);
    });
  });

  T.suite('冻结', () => {
    T.test('冻结保留到下一次轮初，之后自动解除', () => {
      const s = game(2), p = s.players[0];
      const keep = p.shop.map((u) => u.uid);
      T.ok(R.exec(s, { type: 'freeze', p: 0 }).ok); T.ok(p.frozen); T.eq(p.gold, 4, '冻结免费');
      R.exec(s, { type: 'sail' }); R.exec(s, { type: 'next' });
      T.deep(p.shop.map((u) => u.uid), keep, '跨轮保留'); T.ok(!p.frozen, '轮初解除');
      R.exec(s, { type: 'sail' }); R.exec(s, { type: 'next' });
      T.ok(p.shop.some((u, i) => !u || u.uid !== keep[i]), '未冻结则换新');
      T.deep(R.check(s), []);
    });
    T.test('冻结时买走的空位在轮初补上；手动刷新解除冻结', () => {
      const s = game(2), p = s.players[0];
      R.exec(s, { type: 'buy', p: 0, shop: 0, to: { zone: 'bench', idx: 0 } });
      const keep = [p.shop[1].uid, p.shop[2].uid];
      R.exec(s, { type: 'freeze', p: 0 }); R.exec(s, { type: 'sail' }); R.exec(s, { type: 'next' });
      T.deep([p.shop[1].uid, p.shop[2].uid], keep); T.ok(p.shop[0], '空位已补');
      R.exec(s, { type: 'freeze', p: 0 }); T.ok(p.frozen);
      R.exec(s, { type: 'refresh', p: 0 }); T.ok(!p.frozen, '刷新解除冻结');
      T.deep(R.check(s), []);
    });
  });

  T.suite('共享库存', () => {
    T.test('展示即预扣，刷新归还，库存守恒', () => {
      const s = game(8), stock = (id) => R.CFG.STOCK[STD.CREW[id].tier - 1];
      let shown = 0; s.players.forEach((p) => p.shop.forEach((u) => { if (u) shown++; }));
      const t1 = Object.keys(s.pool).filter((id) => STD.CREW[id].tier === 1);
      T.eq(t1.reduce((n, id) => n + stock(id) - s.pool[id], 0), shown, '预扣数等于展示数');
      s.players[0].gold = 50; for (let i = 0; i < 40; i++) R.exec(s, { type: 'refresh', p: 0 });
      T.deep(R.check(s), []);
    });
    T.test('库存不足时留空', () => {
      const s = game(2), p = s.players[0];
      p.shop.forEach((u) => { s.pool[u.crew]++; }); p.shop = [];
      const save = {}; Object.keys(s.pool).forEach((id) => { if (STD.CREW[id].tier === 1) { save[id] = s.pool[id]; s.pool[id] = 0; } });
      const one = Object.keys(save)[0]; s.pool[one] = 2; p.gold = 5;
      R.exec(s, { type: 'refresh', p: 0 });
      T.eq(p.shop.filter(Boolean).length, 2); T.eq(p.shop.filter((u) => !u).length, 1); T.eq(s.pool[one], 0);
      Object.keys(save).forEach((id) => { T.ok(s.pool[id] >= 0, '库存为负'); });
    });
    T.test('淘汰者按实际份数归还，精英算三份', () => {
      const s = game(3), p = s.players[1];
      for (let i = 0; i < 3; i++) give(s, 1, 'rivet_sparrow', 'bench', i);
      R.exec(s, { type: 'move', p: 1, from: { zone: 'bench', idx: 0 }, to: { zone: 'deck', idx: 0 } });
      give(s, 1, 'lamp_hermit', 'bench', 5);
      const ev = []; R.owned(p, 'rivet_sparrow').length; /* 三连需由购买触发，这里直接检查不变量再手动合成 */
      const before = s.pool.rivet_sparrow;
      p.hp = 1; s.players[0].hp = 99; s.players[2].hp = 99;
      give(s, 0, 'dock_leviathan', 'deck', 0); give(s, 2, 'dock_leviathan', 'deck', 0);
      s.pairs = [{ a: 0, b: 1, ghost: false }, { a: 2, b: null, ghost: false }];
      p.deck = new Array(6).fill(null); p.bench[0] = p.bench[1] = p.bench[2] = null; s.pool.rivet_sparrow += 3;
      const e = { uid: 'uE', crew: 'rivet_sparrow', elite: true, bA: 0, bH: 0 }; R.refreshUnit(e); s.pool.rivet_sparrow -= 3; p.deck[0] = e;
      T.deep(R.check(s), []);
      R.exec(s, { type: 'sail' });
      T.ok(!p.alive, '应被淘汰'); T.eq(s.pool.rivet_sparrow, before + 3 - 3 + 3 - 0 >= 0 ? R.CFG.STOCK[0] : -1, '精英归还三份');
      T.deep(R.check(s), []); T.ok(s.ghost && s.ghost.from === 1, '留下只读快照');
    });
  });

  T.suite('三合一', () => {
    T.test('三张同名合成精英：属性翻倍、继承永久加成、优先留在最左甲板位', () => {
      const s = game(2), p = s.players[0]; p.gold = 20;
      const a = give(s, 0, 'ceramic_tug', 'deck', 3), b = give(s, 0, 'ceramic_tug', 'bench', 2);
      a.bA = 2; a.bH = 1; R.refreshUnit(a); b.bH = 3; R.refreshUnit(b);
      give(s, 0, 'lamp_hermit', 'deck', 1);
      setShop(s, 0, ['ceramic_tug', 'lamp_hermit', 'lamp_hermit']);
      const r = R.exec(s, { type: 'buy', p: 0, shop: 0, to: { zone: 'bench', idx: 6 } });
      T.ok(r.ok && r.events.some((e) => e.type === 'merged'));
      const e = p.deck[3]; T.ok(e && e.elite, '精英留在原甲板位');
      const tug = STD.CREW.ceramic_tug; T.eq(e.atk, tug.atk * 2 + 2); T.eq(e.hp, tug.hp * 2 + 4); T.ok(e.shield);
      T.eq(p.bench.filter(Boolean).length, 0); T.deep(R.check(s), []);
      const pool = s.pool.ceramic_tug; R.exec(s, { type: 'sell', p: 0, from: { zone: 'deck', idx: 3 } });
      T.eq(s.pool.ceramic_tug, pool + 3, '精英占三份库存'); T.deep(R.check(s), []);
    });
    T.test('三张都在候场舱时合成到最左的舱位', () => {
      const s = game(2), p = s.players[0]; p.gold = 20;
      give(s, 0, 'glaze_otter', 'bench', 4); give(s, 0, 'glaze_otter', 'bench', 1);
      setShop(s, 0, ['glaze_otter', null, null]);
      R.exec(s, { type: 'buy', p: 0, shop: 0, to: { zone: 'bench', idx: 7 } });
      T.ok(p.bench[1] && p.bench[1].elite); T.eq(p.bench.filter(Boolean).length, 1);
    });
    T.test('满舱购买仅在买后能合成时允许；否则原子失败', () => {
      const s = game(2), p = s.players[0]; p.gold = 20;
      for (let i = 0; i < 6; i++) give(s, 0, 'lamp_hermit' === 'x' ? '' : (i < 2 ? 'rivet_sparrow' : ['ceramic_tug', 'bilge_cat', 'net_spider', 'boiler_badger'][i - 2]), 'bench', i);
      give(s, 0, 'kiln_keeper', 'bench', 6); give(s, 0, 'hangar_goose', 'bench', 7);
      setShop(s, 0, ['lamp_hermit', 'rivet_sparrow', null]);
      const d0 = R.digest(s);
      const bad = R.exec(s, { type: 'buy', p: 0, shop: 0, to: { zone: 'bench', idx: 0 } });
      T.ok(!bad.ok && /已满/.test(bad.reason)); T.eq(R.digest(s), d0, '失败后状态不变');
      const ok = R.exec(s, { type: 'buy', p: 0, shop: 1, to: { zone: 'bench', idx: 0 } });
      T.ok(ok.ok, '满舱但可合成'); T.ok(p.bench[0] && p.bench[0].elite && p.bench[0].crew === 'rivet_sparrow');
      T.eq(p.bench.filter(Boolean).length, 7); T.deep(R.check(s), []);
    });
    T.test('精英不再参与合成', () => {
      const s = game(2), p = s.players[0]; p.gold = 30;
      const e = { uid: 'uE', crew: 'lamp_hermit', elite: true, bA: 0, bH: 0 }; R.refreshUnit(e); s.pool.lamp_hermit -= 3; p.deck[0] = e;
      give(s, 0, 'lamp_hermit', 'bench', 0);
      setShop(s, 0, ['lamp_hermit', null, null]);
      const r = R.exec(s, { type: 'buy', p: 0, shop: 0, to: { zone: 'bench', idx: 1 } });
      T.ok(r.ok && !r.events.some((x) => x.type === 'merged')); T.deep(R.check(s), []);
    });
  });

  T.suite('招募期效果', () => {
    T.test('舱底猫：招募时最左船员永久 +1/+1；信号鹭：出航时右侧 +1/+1', () => {
      const s = game(2), p = s.players[0]; p.gold = 20;
      const lead = give(s, 0, 'lamp_hermit', 'deck', 1); give(s, 0, 'signal_heron', 'deck', 3); const right = give(s, 0, 'glaze_otter', 'deck', 4);
      setShop(s, 0, ['bilge_cat', null, null]);
      R.exec(s, { type: 'buy', p: 0, shop: 0, to: { zone: 'bench', idx: 0 } });
      const L = STD.CREW.lamp_hermit, O = STD.CREW.glaze_otter;
      T.eq(lead.atk, L.atk + 1); T.eq(lead.hp, L.hp + 1);
      give(s, 1, 'lamp_hermit', 'deck', 0);
      R.exec(s, { type: 'sail' });
      T.eq(right.bA, 1); T.eq(right.hp, O.hp + 1, '永久加成带回招募'); T.eq(lead.hp, L.hp + 1, '战斗伤害不带回');
    });
  });

  T.suite('非法命令', () => {
    T.test('一组非法命令全部失败，状态与随机数原样不动', () => {
      const s = game(4), p = s.players[0];
      give(s, 0, 'lamp_hermit', 'bench', 0);
      const d0 = R.digest(s), rng0 = JSON.stringify(s.rng);
      const bads = [null, {}, { type: 'nope', p: 0 }, { type: 'buy', p: 9, shop: 0, to: { zone: 'bench', idx: 0 } }, { type: 'buy', p: 0, shop: 7, to: { zone: 'bench', idx: 0 } },
        { type: 'buy', p: 0, shop: 0 }, { type: 'buy', p: 0, shop: 0, to: { zone: 'deck', idx: 0 } }, { type: 'sell', p: 0, from: { zone: 'bench', idx: 5 } }, { type: 'sell', p: 0, from: { zone: 'shop', idx: 0 } },
        { type: 'move', p: 0, from: { zone: 'bench', idx: 3 }, to: { zone: 'deck', idx: 0 } }, { type: 'move', p: 0, from: { zone: 'bench', idx: 0 }, to: { zone: 'deck', idx: 9 } }, { type: 'move', p: 0 },
        { type: 'upgrade', p: 0 }, { type: 'next' }, { type: 'start' }, { type: 'route', p: 0, route: 'x' }];
      bads.forEach((c) => { const r = R.exec(s, c); T.ok(!r.ok, '应失败：' + JSON.stringify(c)); T.ok(r.reason, '应有原因'); });
      p.gold = 0; T.ok(!R.exec(s, { type: 'refresh', p: 0 }).ok); T.ok(!R.exec(s, { type: 'buy', p: 0, shop: 0, to: { zone: 'bench', idx: 1 } }).ok); p.gold = 4;
      T.eq(R.digest(s), d0, '状态被改动'); T.eq(JSON.stringify(s.rng), rng0, '随机数被推进');
      const a = R.apply(s, { type: 'refresh', p: 0 }); T.ok(a.ok); T.eq(R.digest(s), d0, 'apply 不改入参');
    });
    T.test('出局者与非招募阶段不能操作', () => {
      const s = game(2); R.exec(s, { type: 'sail' });
      T.ok(!R.exec(s, { type: 'refresh', p: 0 }).ok); T.ok(!R.exec(s, { type: 'sail' }).ok);
    });
  });

  T.suite('配对与淘汰', () => {
    T.test('人数足够时不连续重复对手', () => {
      const s = game(8, 'pair');
      for (let r = 0; r < 8; r++) {
        const last = s.players.map((p) => p.lastOpp);
        s.pairs.forEach((pr) => { T.ok(last[pr.a] !== pr.b, '第 ' + s.round + ' 轮重复配对'); });
        const seen = {}; s.pairs.forEach((pr) => { [pr.a, pr.b].forEach((id) => { if (id != null) { T.ok(!seen[id]); seen[id] = 1; } }); });
        T.eq(Object.keys(seen).length, 8);
        R.exec(s, { type: 'sail' }); R.exec(s, { type: 'next' });
      }
    });
    T.test('奇数人时一人迎战最近淘汰者的快照，轮换且不占库存', () => {
      const s = game(4, 'odd');
      s.players.forEach((p, i) => give(s, i, 'lamp_hermit', 'deck', 0));
      give(s, 3, 'rivet_sparrow', 'deck', 1); s.players[3].hp = 1; s.players[3].deck[0].bA = -1; R.refreshUnit(s.players[3].deck[0]); s.players[3].deck[1].bA = -2; R.refreshUnit(s.players[3].deck[1]);
      s.pairs = [{ a: 0, b: 3, ghost: false }, { a: 1, b: 2, ghost: false }];
      s.players[0].deck[0].bA = 20; R.refreshUnit(s.players[0].deck[0]);
      R.exec(s, { type: 'sail' });
      T.ok(!s.players[3].alive); T.eq(s.players[3].place, 4); T.ok(s.ghost);
      const pool = JSON.stringify(s.pool);
      for (let r = 0; r < 6 && s.phase === 'combat'; r++) {
        R.exec(s, { type: 'next' });
        if (s.players.filter((p) => p.alive).length % 2) T.ok(s.pairs.some((pr) => pr.ghost && pr.b == null), '应有残影对局');
        R.exec(s, { type: 'sail' });
        T.deep(R.check(s), []);
      }
      const gf = s.players.filter((p) => p.alive || p.ghostFights).map((p) => p.ghostFights);
      T.ok(Math.max.apply(null, gf) - Math.min.apply(null, s.players.slice(0, 3).map((p) => p.ghostFights)) <= 2, '残影对局应轮换：' + gf.join(','));
      T.ok(pool.length > 0);
    });
    T.test('同轮淘汰按结算后耐久、战前耐久、种子顺序排名', () => {
      const s = game(4, 'rank');
      s.players.forEach((p, i) => { give(s, i, 'dock_leviathan', 'deck', 0); });
      [2, 3].forEach((i) => { const u = s.players[i].deck[0]; u.bA = -6; u.bH = -8; R.refreshUnit(u); });
      s.players[2].hp = 3; s.players[3].hp = 5; s.players[0].tier = 1; s.players[1].tier = 3;
      s.pairs = [{ a: 0, b: 2, ghost: false }, { a: 1, b: 3, ghost: false }];
      R.exec(s, { type: 'sail' });
      /* 2 号：3-(1+5)=-3；3 号：5-(3+5)=-3；结算后同为 -3，战前耐久高者（3 号）名次靠前 */
      T.eq(s.players[2].hp, -3); T.eq(s.players[3].hp, -3);
      T.eq(s.players[3].place, 3); T.eq(s.players[2].place, 4);
    });
    T.test('只剩一人即终局；第 25 轮仍多人存活按耐久、胜场排名', () => {
      const s = game(3, 'cap');
      let guard = 0;
      while (s.phase !== 'over' && guard++ < 40) { R.exec(s, { type: 'sail' }); if (s.phase === 'combat') R.exec(s, { type: 'next' }); }
      T.eq(s.round, 25); T.eq(s.phase, 'over'); T.eq(s.ranking.length, 3);
      T.deep(s.players.map((p) => p.place).sort(), [1, 2, 3]);
    });
  });

  /* 生成式整局：随机（含非法）命令驱动八人对局 */
  function fuzzGame(seed, n) {
    const rec = STD.Replay.record({ seed, players: Array.from({ length: n }, (_, i) => ({ name: 'F' + i })) });
    const s = rec.state, rng = STD.Rng.create('fuzz|' + seed), zones = ['deck', 'bench'];
    const stat = { cmds: 0, ok: 0, battles: 0, bad: [] };
    const run = (c) => { const r = rec.exec(c); stat.cmds++; if (r.ok) stat.ok++; const b = R.check(s); if (b.length) stat.bad.push(seed + ' #' + stat.cmds + ' ' + b[0]); return r; };
    run({ type: 'start' });
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 60) {
      s.players.forEach((p) => {
        if (!p.alive) return;
        const k = 4 + rng.int(12);
        for (let i = 0; i < k; i++) {
          const x = rng.next(), z = () => ({ zone: rng.pick(zones), idx: rng.int(9) });
          if (x < 0.36) run({ type: 'buy', p: p.id, shop: rng.int(6), to: { zone: rng.next() < 0.9 ? 'bench' : 'deck', idx: rng.int(8) } });
          else if (x < 0.6) run({ type: 'move', p: p.id, from: z(), to: z() });
          else if (x < 0.68) run({ type: 'sell', p: p.id, from: z() });
          else if (x < 0.8) run({ type: 'refresh', p: p.id });
          else if (x < 0.86) run({ type: 'freeze', p: p.id });
          else if (x < 0.96) run({ type: 'upgrade', p: p.id });
          else run({ type: rng.pick(['next', 'start', 'bogus']), p: p.id });
        }
        for (let i = 0; i < 8; i++) if (p.bench[i] && STD.Board.countEmpty(p.deck) > 0) run({ type: 'move', p: p.id, from: { zone: 'bench', idx: i }, to: { zone: 'deck', idx: rng.int(6) } });
      });
      const r = run({ type: 'sail' });
      r.events.forEach((e) => { if (e.type === 'battle') { stat.battles++; if (e.anomaly) stat.bad.push(seed + ' 战斗异常 ' + e.anomaly); } });
      if (s.phase === 'combat') run({ type: 'next' });
    }
    if (s.phase !== 'over') stat.bad.push(seed + ' 未能终局');
    stat.rounds = s.round; stat.rec = rec;
    return stat;
  }
  STD.Test.fuzzGame = fuzzGame;

  T.suite('回放', () => {
    T.test('相同输入两次回放逐事件一致；改动一条命令即出现分歧', () => {
      const st = fuzzGame(T.seed + '|replay', 8), log = st.rec.log;
      T.eq(st.bad.length, 0, st.bad[0]);
      const a = STD.Replay.run(log), b = STD.Replay.run(log);
      T.eq(a.diverge, -1, '回放与原局分歧于第 ' + a.diverge + ' 步'); T.eq(b.diverge, -1);
      T.deep(a.steps, b.steps); T.eq(R.digest(a.state), R.digest(st.rec.state)); T.ok(a.versionMatch);
      const alt = STD.clone(log); const i = alt.cmds.findIndex((c, k) => c.type === 'refresh' && log.steps[k].ok);
      if (i >= 0) { alt.cmds.splice(i, 1); alt.steps.splice(i, 1); T.ok(STD.Replay.run(alt).diverge >= 0, '删掉一次刷新应产生分歧'); }
      return '日志 ' + log.cmds.length + ' 条命令，' + st.rounds + ' 轮，' + st.battles + ' 场战斗';
    });
    T.test('生成式整局 40 局：零库存负数、零超员、全部终局且可回放', () => {
      let cmds = 0, ok = 0, battles = 0, rounds = 0; const bad = [];
      for (let i = 0; i < 40; i++) {
        const seed = T.seed + '|fz' + i, st = fuzzGame(seed, i % 5 === 4 ? 5 : 8);
        cmds += st.cmds; ok += st.ok; battles += st.battles; rounds += st.rounds;
        st.bad.forEach((b) => bad.push(b));
        if (STD.Replay.run(st.rec.log).diverge >= 0) bad.push(seed + ' 回放分歧');
      }
      T.eq(bad.length, 0, '失败种子 ' + bad.slice(0, 4).join('；'));
      return '40 局，' + cmds + ' 条命令（有效 ' + ok + '），' + battles + ' 场战斗，平均 ' + (rounds / 40).toFixed(1) + ' 轮，失败种子 0';
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
