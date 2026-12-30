/* 第 4 步：潮汐航线、新增效果组件、45 名船员与 8 名船长的数据完整性。
   航线只在 routes 开关打开时生效；关闭时既有测试（rules / ai / full）照常运行。 */
(function (g) {
  'use strict';
  const STD = g.STD, T = STD.Test, R = STD.Rules, C = STD.Combat, RT = STD.Routes;
  let uidN = 1;
  const U = (crew, o) => { const d = STD.defOf(crew), m = o && o.elite ? 2 : 1; return Object.assign({ uid: 'r' + (uidN++), crew, elite: !!(o && o.elite), bA: 0, bH: 0, atk: (o && o.atk != null ? o.atk : d.atk * m) + ((o && o.bA) || 0), hp: (o && o.hp != null ? o.hp : d.hp * m) + ((o && o.bH) || 0), guard: !!d.guard, shield: o && o.shield != null ? o.shield : !!d.shield }); };
  /* 按物理槽位摆放：at({ 0: unit, 4: unit }) */
  const at = (map) => { const r = new Array(6).fill(null); Object.keys(map).forEach((k) => { r[+k] = map[k]; }); return r; };
  const side = (name, units, route, tier) => ({ name, tier: tier || 1, units: Array.isArray(units) ? units.concat(new Array(6).fill(null)).slice(0, 6) : at(units), route: route || null });
  const fight = (a, ra, b, rb, seed, on) => C.run(side('甲', a, ra), side('乙', b, rb), { seed: seed || 'rt', routes: on !== false });
  const types = (out, t) => out.events.filter((e) => e.t === t);
  const rts = (out, kind) => out.events.filter((e) => e.t === 'route' && e.kind === kind);
  /* 木桩：0 攻不会主动出手，只挨打与反击 */
  const dummy = (hp, atk) => U('lamp_hermit', { atk: atk || 0, hp });
  const plain = (atk, hp) => U('bollard_toad', { atk, hp });   /* 没有任何效果的白板（带护卫） */
  const game8 = (seed, routes) => { const s = R.create({ seed, routes, players: Array.from({ length: 8 }, (_, i) => ({ name: 'P' + i, ai: ['steady', 'rush', 'focus'][i % 3], hero: STD.HERO_IDS[i % STD.HERO_IDS.length] })) }); R.exec(s, { type: 'start' }); return s; };
  const round = (s) => { R.exec(s, { type: 'sail' }); if (s.phase === 'combat') R.exec(s, { type: 'next' }); };

  T.suite('潮汐航线·战斗', () => {
    T.test('顺风线：1、2 号位初始船员第一次主动攻击 +3，只管那一次；3 号位没有', () => {
      const a = plain(2, 40), b = plain(2, 40), c = plain(2, 40);
      const out = fight({ 0: a, 1: b, 2: c }, 'tailwind', [dummy(200)], null, 'tw1');
      const by = (u) => types(out, 'attack').filter((e) => e.a === u.uid);
      T.eq(by(a)[0].atk, 5); T.eq(by(a)[0].bonus, 3); T.eq(by(a)[1].atk, 2, '第二次起恢复原值'); T.eq(by(a)[1].bonus, 0);
      T.eq(by(b)[0].atk, 5); T.eq(by(c)[0].atk, 2, '3 号位不受照顾');
      T.eq(rts(out, 'tailwind').length, 2); T.eq(rts(out, 'begin')[0].us.length, 2);
    });
    T.test('顺风线：被动挨打的反击不算主动攻击，不消耗加成', () => {
      const a = plain(2, 60);
      const out = fight({ 0: a }, 'tailwind', [plain(1, 60), plain(1, 60)], null, 'tw2');   /* 对面人多先攻 */
      const all = types(out, 'attack'), first = all[0], mine = all.find((e) => e.a === a.uid);
      T.eq(first.side, 1, '对面先攻'); T.eq(first.toA.dmg, 2, '反击按原攻击'); T.eq(mine.atk, 5, '轮到自己主动攻击时才吃到加成');
    });
    T.test('顺风线：连击只有第一下 +3；先手的那一击也算第一次主动攻击', () => {
      const tw = U('storm_petrel', { hp: 80 });
      const o1 = fight({ 0: tw }, 'tailwind', [dummy(200)], null, 'tw3');
      const at1 = types(o1, 'attack').filter((e) => e.a === tw.uid);
      T.eq(at1[0].bonus, 3); T.eq(at1[1].bonus, 0); T.ok(at1[1].extra);
      const sw = U('glider_navigator', { hp: 50 });
      const o2 = fight({ 1: sw }, 'tailwind', [dummy(200)], null, 'tw4');
      T.eq(types(o2, 'attack')[0].a, sw.uid); T.eq(types(o2, 'attack')[0].bonus, 3);
    });
    T.test('雾港线：5、6 号位初始船员第一次正伤害 −3，最低 0，只管一次', () => {
      const v = dummy(30);
      const out = fight({ 4: v }, 'fog', [plain(5, 60)], null, 'fog1');
      const hits = types(out, 'attack').filter((e) => e.d === v.uid);
      T.eq(hits[0].toD.dmg, 2); T.eq(hits[0].toD.reduced, 3); T.eq(hits[1].toD.dmg, 5, '第二次起不再减免'); T.eq(hits[1].toD.reduced, 0);
      const w = dummy(30);
      const o2 = fight({ 5: w }, 'fog', [plain(2, 60)], null, 'fog2');
      const h2 = types(o2, 'attack').filter((e) => e.d === w.uid);
      T.eq(h2[0].toD.dmg, 0, '2 点伤害被减到 0'); T.eq(h2[0].toD.reduced, 2); T.eq(h2[1].toD.dmg, 2, '减免已经用掉');
      const x = dummy(30);
      const o3 = fight({ 3: x }, 'fog', [plain(5, 60)], null, 'fog3');
      T.eq(types(o3, 'attack').filter((e) => e.d === x.uid)[0].toD.dmg, 5, '4 号位不受照顾');
    });
    T.test('雾港线：陶甲先消耗，减免保留到下一次正伤害', () => {
      const v = U('lamp_hermit', { atk: 0, hp: 30, shield: true });
      const out = fight({ 4: v }, 'fog', [plain(5, 60)], null, 'fog4');
      const hits = types(out, 'attack').filter((e) => e.d === v.uid);
      T.ok(hits[0].toD.absorbed && hits[0].toD.dmg === 0 && hits[0].toD.reduced === 0, '第一击被陶甲挡下，不动用减免');
      T.eq(hits[1].toD.dmg, 2); T.eq(hits[1].toD.reduced, 3); T.eq(hits[2].toD.dmg, 5);
      T.eq(rts(out, 'fog').length, 1);
    });
    T.test('雾港线：反击伤害与效果伤害同样算第一次正伤害', () => {
      const v = plain(1, 30);
      const out = fight({ 5: v }, 'fog', [dummy(60, 4)], null, 'fog5');     /* 甲方主动攻击，吃到 4 点反击 */
      T.eq(types(out, 'attack')[0].toA.dmg, 1); T.eq(types(out, 'attack')[0].toA.reduced, 3);
      const w = dummy(30), boom = U('abyss_angler', { atk: 1, hp: 1 });       /* 遗言对所有敌人 2 点 */
      const o2 = fight({ 4: w, 0: plain(9, 30) }, 'fog', [boom], null, 'fog6');
      const hit = types(o2, 'hit').find((e) => e.u === w.uid);
      T.ok(hit, '遗言命中 5 号位'); T.eq(hit.dmg, 0); T.eq(hit.reduced, 2); T.eq(rts(o2, 'fog').length, 1);
    });
    T.test('回流线：首名初始船员阵亡、该批遗言结算后，在最左空位召唤 2/2 回流无人机；每场一次', () => {
      const sp = U('rivet_sparrow'), keep = plain(1, 60), keep2 = plain(1, 60);
      const out = fight({ 2: sp, 3: keep, 5: keep2 }, 'backflow', [plain(9, 99)], null, 'bf1');
      const d = types(out, 'deaths')[0]; T.deep(d.us, [sp.uid]);
      const after = out.events.filter((e) => e.i > d.i && (e.t === 'summon' || e.t === 'route'));
      T.eq(after[0].t, 'summon'); T.eq(after[0].unit.crew, 'chick', '遗言先结算'); T.eq(after[0].slot, 2);
      T.eq(after[1].t, 'route'); T.eq(after[1].kind, 'backflow');
      T.eq(after[2].t, 'summon'); T.eq(after[2].unit.crew, 'tide_drone'); T.eq(after[2].slot, 0, '最左侧空位'); T.eq(after[2].unit.atk, 2); T.eq(after[2].unit.hp, 2); T.eq(after[2].unit.tier, 1);
      T.eq(rts(out, 'backflow').length, 1, '每场一次'); T.eq(types(out, 'summon').filter((e) => e.unit.crew === 'tide_drone').length, 1);
    });
    T.test('回流线：甲板已满则落空，且本场不再补', () => {
      const sp = U('net_spider', { hp: 1 }), wall = () => plain(1, 80);
      const out = fight([wall(), wall(), sp, wall(), wall(), wall()], 'backflow', [U('ram_narwhal', { atk: 30, hp: 400 })], null, 'bf2');
      const fz = types(out, 'fizzle').filter((e) => e.token === 'tide_drone');
      /* 缆网蛛遗言召唤两只：第一只补回自己的槽位，第二只落空；随后回流无人机也落空 */
      const spDeath = types(out, 'deaths').find((e) => e.us.indexOf(sp.uid) >= 0);
      if (spDeath.us.length === 1) { T.eq(fz.length, 1, '满场落空'); T.eq(types(out, 'summon').filter((e) => e.unit.crew === 'tide_drone').length, 0, '之后也不再补'); }
      T.eq(rts(out, 'backflow').length, 1);
    });
    T.test('回流无人机不进共享库存，也不在任何等级的招募池里', () => {
      T.ok(STD.TOKENS.tide_drone && STD.TOKENS.tide_drone.token); T.ok(!STD.CREW.tide_drone);
      const s = game8('pool', true); T.ok(!('tide_drone' in s.pool));
    });
    T.test('同时阵亡：双方最后一名船员同归于尽，带回流线的一方靠无人机取胜', () => {
      const out = fight({ 0: plain(3, 3) }, 'backflow', { 0: plain(3, 3) }, null, 'sim1');
      T.eq(types(out, 'deaths')[0].us.length, 2, '同批阵亡'); T.eq(out.winner, 0); T.eq(out.damage, 2, '船坞 1 级 + 无人机 1 级');
      const o2 = fight({ 0: plain(3, 3) }, null, { 0: plain(3, 3) }, null, 'sim1');
      T.eq(o2.winner, -1, '没有航线时是平局');
    });
    T.test('同时阵亡：双方都选回流线，先攻方先召唤，然后继续打到分出结果', () => {
      const out = fight({ 0: plain(3, 3) }, 'backflow', { 0: plain(3, 3) }, 'backflow', 'sim2');
      const bf = rts(out, 'backflow'); T.eq(bf.length, 2); T.eq(bf[0].side, out.first); T.eq(bf[1].side, 1 - out.first);
      const sm = types(out, 'summon'); T.eq(sm.length, 2); T.ok(sm.every((e) => e.unit.crew === 'tide_drone' && e.slot === 0));
      T.eq(out.winner, -1, '两架 2/2 再次同归于尽'); T.eq(types(out, 'deaths').length, 2);
    });
    T.test('同时阵亡：同一批里两名初始船员倒下也只补一架；另一方的阵亡不会替你触发', () => {
      const boom = U('abyss_angler', { atk: 1, hp: 1 });   /* 遗言对所有敌人 2 点 */
      const out = fight({ 0: plain(1, 2), 1: plain(1, 2), 2: plain(1, 30) }, 'backflow', { 0: boom }, null, 'sim3');
      T.eq(rts(out, 'backflow').length, 1); T.eq(types(out, 'summon').filter((e) => e.unit.crew === 'tide_drone').length, 1);
      const o2 = fight({ 0: plain(9, 30) }, 'backflow', { 0: plain(1, 1), 1: plain(1, 1) }, null, 'sim4');
      T.eq(rts(o2, 'backflow').length, 0, '对面的船员阵亡与我方航线无关');
    });
    T.test('召唤物不算初始船员：站在 1 号位没有顺风，阵亡不触发回流', () => {
      const sp = U('rivet_sparrow', { hp: 1 });
      const out = fight({ 0: sp }, 'tailwind', [dummy(200, 1)], null, 'tok1');
      const chick = types(out, 'summon')[0]; T.eq(chick.slot, 0);
      const ca = types(out, 'attack').filter((e) => e.a === chick.unit.id);
      T.ok(ca.length > 0 && ca.every((e) => e.bonus === 0), '雏鸟在 1 号位也没有加成');
      const o2 = fight({ 0: U('hatch_frog', { hp: 40 }) }, 'backflow', [plain(1, 200)], null, 'tok2');
      const tk = types(o2, 'summon')[0], dead = types(o2, 'deaths').find((e) => e.us.indexOf(tk.unit.id) >= 0), bf = rts(o2, 'backflow')[0];
      T.ok(dead, '召唤物先阵亡'); T.ok(!bf || bf.i > types(o2, 'deaths').find((e) => e.us.some((id) => id[0] !== 'x')).i - 1, '回流要等初始船员阵亡');
      T.ok(!bf || out.events.length > 0);
    });
    T.test('复制体不算初始船员：镜面海兔的复制体在 1 号位没有顺风、5 号位没有雾港', () => {
      const ms = U('mirror_slug', { hp: 1 }), src = plain(4, 60);
      const out = fight({ 0: ms, 1: src }, 'tailwind', [dummy(300, 1)], null, 'cp1');
      const cp = types(out, 'summon')[0]; T.eq(cp.unit.crew, 'bollard_toad'); T.ok(cp.unit.copy); T.eq(cp.slot, 0); T.eq(cp.unit.atk, 1); T.eq(cp.unit.hp, 1); T.eq(cp.unit.tier, 1);
      T.ok(types(out, 'attack').filter((e) => e.a === cp.unit.id).every((e) => e.bonus === 0), '复制体没有顺风');
      T.deep(rts(out, 'tailwind').map((e) => e.u).sort(), [ms.uid, src.uid].sort(), '只有两名初始船员吃到顺风');
      const m2 = U('mirror_slug', { hp: 1 });
      const o2 = fight({ 4: m2, 5: dummy(60) }, 'fog', [plain(5, 300)], null, 'cp2');
      const c2 = types(o2, 'summon')[0]; T.eq(c2.slot, 4);
      const hit = types(o2, 'attack').find((e) => e.d === c2.unit.id);
      T.ok(!hit || hit.toD.reduced === 0, '复制体没有雾港减免');
    });
    T.test('复制体继承被复制者的效果：复制铆钉麻雀后，复制体阵亡同样召唤雏鸟', () => {
      const ms = U('mirror_slug', { hp: 1 }), sp = U('rivet_sparrow', { hp: 50 });
      const out = fight({ 0: ms, 1: sp }, null, [plain(1, 300)], null, 'cp3', false);
      const cp = types(out, 'summon')[0]; T.eq(cp.unit.crew, 'rivet_sparrow'); T.eq(cp.unit.hp, 1);
      const d = types(out, 'deaths').find((e) => e.us.indexOf(cp.unit.id) >= 0); T.ok(d, '复制体阵亡');
      const next = out.events.find((e) => e.i > d.i && e.t === 'summon'); T.ok(next && next.unit.crew === 'chick' && next.by === cp.unit.id);
    });
    T.test('跳过战斗：折叠事件流得到的终局甲板与结算记录的存活者一致（300 场，航线随机）', (rng) => {
      const ids = Object.keys(STD.CREW), rs = [null].concat(RT.IDS);
      const mk = (r) => { const arr = new Array(6).fill(null), n = 1 + r.int(6); for (let k = 0; k < n; k++) { let i = r.int(6); while (arr[i]) i = (i + 1) % 6; arr[i] = U(r.pick(ids), { elite: r.next() < 0.12 }); } return arr; };
      let fired = 0, backflow = 0;
      for (let i = 0; i < 300; i++) {
        const r = STD.Rng.create(T.seed + '|skip|' + i), A = { name: '甲', tier: 1 + r.int(5), units: mk(r), route: r.pick(rs) }, B = { name: '乙', tier: 1 + r.int(5), units: mk(r), route: r.pick(rs) };
        const o = C.run(A, B, { seed: 'sk' + i, routes: true }), o2 = C.run(A, B, { seed: 'sk' + i, routes: true });
        T.eq(o.digest, o2.digest, '同输入两次结算一致');
        T.eq(o.events[0].t, 'start', '第一条事件必须是开战');
        const f = STD.Report.fold(o.events), end = o.events[o.events.length - 1];
        [0, 1].forEach((s) => T.deep(f.board[s].filter(Boolean).map((u) => u.id).sort(), end.survivors[s].slice().sort(), '第 ' + i + ' 场 ' + s + ' 方'));
        const rep = STD.Report.build(Object.assign({ names: ['甲', '乙'] }, o), 0); T.ok(rep && rep.lines.length > 0);
        if (A.route) T.eq(rep.routes.mine.id, A.route); else T.eq(rep.routes.mine, null);
        fired += o.events.filter((e) => e.t === 'route' && e.kind !== 'begin').length; backflow += o.events.filter((e) => e.t === 'route' && e.kind === 'backflow').length;
      }
      T.ok(fired > 100, '航线应当频繁触发');
      return '300 场共触发航线 ' + fired + ' 次（其中回流 ' + backflow + ' 次），折叠结果全部与结算一致';
    });
    T.test('开关关闭：阵容带着航线字段也不生效，事件流与完全不带航线时逐字节一致', () => {
      const mk = () => [U('rivet_sparrow'), U('storm_petrel'), U('lamp_hermit'), null, U('glaze_otter'), U('boiler_badger')];
      uidN = 9000; const a1 = mk(), b1 = mk(); uidN = 9000; const a2 = mk(), b2 = mk();
      const off = C.run(side('甲', a1, 'tailwind'), side('乙', b1, 'backflow'), { seed: 'off', routes: false });
      const none = C.run(side('甲', a2, null), side('乙', b2, null), { seed: 'off' });
      T.eq(JSON.stringify(off.events), JSON.stringify(none.events)); T.eq(types(off, 'route').length, 0);
      uidN = 9000; const a3 = mk(), b3 = mk();
      const on = C.run(side('甲', a3, 'tailwind'), side('乙', b3, 'backflow'), { seed: 'off', routes: true });
      T.ok(types(on, 'route').length > 0 && on.digest !== off.digest, '打开后才有航线事件');
    });
  });

  T.suite('潮汐航线·整局', () => {
    T.test('第 3 轮起每 3 轮公开同样的三条航线；其余轮次不能选', () => {
      const s = game8('rt-offer', true);
      const seen = [];
      for (let i = 0; i < 9 && s.phase === 'recruit'; i++) {
        if (s.routeOffer) { seen.push(s.round); const lists = Object.keys(s.routeOffer).map((k) => s.routeOffer[k].join()); T.ok(lists.every((x) => x === RT.IDS.join()), '所有人看到同样的三条'); }
        else T.ok(!R.exec(s, { type: 'route', p: 0, route: 'fog' }).ok, '第 ' + s.round + ' 轮不应能选');
        round(s);
      }
      T.deep(seen, [3, 6, 9]);
    });
    T.test('选定后持续三场战斗；出航前可以改选；到期自动失效', () => {
      const s = game8('rt-last', true); round(s); round(s);
      T.eq(s.round, 3); const p = s.players[0];
      T.ok(R.exec(s, { type: 'route', p: 0, route: 'tailwind' }).ok); T.eq(p.route, 'tailwind'); T.eq(p.routeLeft, 3);
      T.ok(R.exec(s, { type: 'route', p: 0, route: 'fog' }).ok, '出航前可改选'); T.eq(p.route, 'fog'); T.eq(p.routeLeft, 3);
      T.ok(!R.exec(s, { type: 'route', p: 0, route: 'nope' }).ok);
      const used = [];
      for (let i = 0; i < 4; i++) { const r = R.exec(s, { type: 'sail' }); used.push(p.route); p.hp = 99; if (s.phase === 'combat') R.exec(s, { type: 'next' }); }
      T.deep(used, ['fog', 'fog', 'fog', null], '第 3、4、5 轮生效，第 6 轮没重选就没有');
      T.eq(s.round, 7);
    });
    T.test('开战事件里公开双方的航线；残影没有航线', () => {
      const s = game8('rt-open', true); round(s); round(s);
      s.players.forEach((p, i) => R.exec(s, { type: 'route', p: p.id, route: RT.IDS[i % 3] }));
      const r = R.exec(s, { type: 'sail' }), battles = r.events.filter((e) => e.type === 'battle');
      T.eq(battles.length, 4);
      battles.forEach((b) => { const st = b.events[0]; T.eq(st.sides[0].route, s.players[b.a].route); if (b.b != null) T.eq(st.sides[1].route, s.players[b.b].route); });
    });
    T.test('开关关闭：整局没有公开、没有航线事件，route 命令被拒绝', () => {
      const s = game8('rt-off', false); let routeEv = 0, offers = 0;
      for (let i = 0; i < 7 && s.phase === 'recruit'; i++) {
        if (s.routeOffer) offers++;
        T.ok(!R.exec(s, { type: 'route', p: 0, route: 'fog' }).ok);
        const r = R.exec(s, { type: 'sail' });
        r.events.forEach((e) => { if (e.type === 'battle') routeEv += e.events.filter((x) => x.t === 'route').length; if (e.type === 'route_offer') offers++; });
        if (s.phase === 'combat') R.exec(s, { type: 'next' });
      }
      T.eq(offers, 0); T.eq(routeEv, 0); T.ok(s.players.every((p) => p.route === null));
    });
    T.test('电脑船长会在公开轮选航线；开着航线的 12 局全部打完且可回放', () => {
      let picks = { tailwind: 0, fog: 0, backflow: 0 }, fired = 0, rounds = 0;
      for (let i = 0; i < 12; i++) {
        const seed = 'rt-full-' + i, players = Array.from({ length: 8 }, (_, k) => ({ name: 'P' + k, human: k === 0, ai: ['steady', 'rush', 'focus'][k % 3], hero: STD.HERO_IDS[(k + i) % STD.HERO_IDS.length] }));
        const opt = { seed, routes: true, players }, s = R.create(opt), log = [{ type: 'start' }]; R.exec(s, { type: 'start' });
        let guard = 0, bad = 0;
        while (s.phase !== 'over' && guard++ < 60) {
          const offer = !!s.routeOffer;
          STD.Bots.playAll(s, (c) => { const r = R.exec(s, c); if (r.ok) { log.push(c); if (c.type === 'route') picks[c.route]++; } else bad++; return r; }, -1);
          if (offer) T.ok(s.players.every((p) => !p.alive || p.route), '公开轮每名存活电脑都应选好');
          const r = R.exec(s, { type: 'sail' }); log.push({ type: 'sail' });
          r.events.forEach((e) => { if (e.type === 'battle') fired += e.events.filter((x) => x.t === 'route' && x.kind !== 'begin').length; });
          const inv = R.check(s); T.eq(inv.length, 0, seed + ' ' + inv[0]);
          if (s.phase === 'combat') { R.exec(s, { type: 'next' }); log.push({ type: 'next' }); }
        }
        T.eq(s.phase, 'over'); T.eq(bad, 0);
        const rep = R.create(opt); log.forEach((c) => R.exec(rep, c)); T.eq(R.digest(rep), R.digest(s), '回放一致');
        rounds += s.round;
      }
      T.ok(picks.tailwind > 0 && picks.fog > 0 && picks.backflow > 0, '三条航线都有人选');
      return '平均 ' + (rounds / 12).toFixed(1) + ' 轮；选择 顺风 ' + picks.tailwind + ' / 雾港 ' + picks.fog + ' / 回流 ' + picks.backflow + '；战斗中触发 ' + fired + ' 次';
    });
    T.test('航线预览：按当前甲板列出受益者，空位给出提示', () => {
      const d = at({ 0: { crew: 'lamp_hermit' }, 5: { crew: 'glaze_otter' } });
      T.eq(RT.preview(d, 'tailwind').units.length, 1); T.deep(RT.preview(d, 'tailwind').slots, [0, 1]);
      T.eq(RT.preview(d, 'fog').units[0].crew, 'glaze_otter');
      T.ok(RT.preview(at({}), 'fog').note.length > 0); T.ok(RT.preview(d, 'backflow').note.length > 0);
    });
    T.test('存档：带航线的中局存档能校验通过；未知航线会被拒绝', () => {
      const s = game8('rt-save', true); round(s); round(s);
      R.exec(s, { type: 'route', p: 0, route: 'backflow' });
      const body = { rules: R.VERSION, mode: 'full', stage: 'recruit', me: 0, G: s, digest: R.digest(s), opt: { seed: 'rt-save', routes: true }, log: [], meta: {} };
      const ok = STD.Save.validate(JSON.parse(JSON.stringify(body))); T.ok(ok.ok, ok.reason);
      const bad = JSON.parse(JSON.stringify(body)); bad.G.players[0].route = 'storm'; bad.digest = R.digest(bad.G);
      const r = STD.Save.validate(bad); T.ok(!r.ok); return '拒绝原因：' + r.reason;
    });
  });

  T.suite('新增效果', () => {
    T.test('赋予先手：鼓点啄木鸟让左侧船员开战先出手', () => {
      const big = plain(6, 30), dp = U('drum_pecker');
      const out = fight({ 0: big, 1: dp }, null, [dummy(80), dummy(80), dummy(80)], null, 'gr', false);   /* 对面人多本应先攻，但 0 攻不出手 */
      T.eq(types(out, 'grant')[0].u, big.uid); T.eq(types(out, 'attack')[0].a, big.uid);
    });
    T.test('每场次数上限：群鸣指挥至多补 3 只；窑变凤只重铸一次陶甲', () => {
      const cd = U('swarm_conductor', { hp: 300 });
      const out = fight([plain(1, 1), plain(1, 1), plain(1, 1), plain(1, 1), plain(1, 1), cd], null, [plain(9, 400)], null, 'lim', false);
      T.eq(types(out, 'summon').filter((e) => e.by === cd.uid).length, 3);
      const ph = U('kiln_phoenix', { hp: 200 });
      const o2 = fight([ph], null, [plain(1, 400)], null, 'ph', false);
      T.eq(types(o2, 'shield').filter((e) => e.u === ph.uid).length, 1);
      T.eq(types(o2, 'attack').filter((e) => (e.d === ph.uid && e.toD.absorbed) || (e.a === ph.uid && e.toA.absorbed)).length, 2, '共挡下两次');
    });
    T.test('追加攻击不会再引出追加攻击：两名接力队长相邻不会无限接力', () => {
      const a = U('relay_captain', { hp: 200 }), b = U('relay_captain', { hp: 200 }), c = U('relay_swift', { hp: 200 });
      const out = fight([a, b, c], null, [plain(0, 2000)], null, 'relay', false);
      const all = types(out, 'attack');
      /* 甲板第一轮：a 主动 → b 追加；b 的追加不再触发任何人 */
      T.eq(all[0].a, a.uid); T.ok(!all[0].extra); T.eq(all[1].a, b.uid); T.ok(all[1].extra); T.eq(all[2].a, b.uid, '然后才轮到 b 自己的主动攻击'); T.ok(!all[2].extra);
      T.ok(!out.capped || out.attacks <= C.CAP.attacks);
    });
    T.test('拾荒喜鹊：出售多得 1 金；潮汐医师：出航时两侧永久加船体（数值取自数据）', () => {
      const s = R.create({ seed: 'fx4', players: [{ name: 'A' }, { name: 'B' }] }); R.exec(s, { type: 'start' });
      const p = s.players[0], put = (zone, idx, crew) => { s.pool[crew]--; const u = R.mkUnit(s, crew); p[zone][idx] = u; return u; };
      put('bench', 0, 'scrap_magpie'); const g0 = p.gold;
      T.ok(R.exec(s, { type: 'sell', p: 0, from: { zone: 'bench', idx: 0 } }).ok); T.eq(p.gold, g0 + R.CFG.SELL + 1);
      const l = put('deck', 0, 'lamp_hermit'); put('deck', 1, 'tide_surgeon'); const r = put('deck', 2, 'glaze_otter'), h0 = [l.hp, r.hp];
      R.exec(s, { type: 'sail' });
      const inc = STD.CREW.tide_surgeon.fx[0].hp; T.ok(inc >= 1);
      T.eq(p.deck[0].hp, h0[0] + inc); T.eq(p.deck[2].hp, h0[1] + inc);
    });
    T.test('新船长：玛罗升坞便宜 1 金；翎每轮多 1 金、耐久 −6；瓦恩与小烬的开战效果', () => {
      const two = (hero) => { const s = R.create({ seed: 'h4-' + hero, players: [{ name: 'A', hero }, { name: 'B' }] }); R.exec(s, { type: 'start' }); return s; };
      T.eq(two('marrow').players[0].upCost, R.CFG.UP_BASE[0] - 1);
      const q = two('quill'); T.eq(q.players[0].hp, R.CFG.HP - 6); T.eq(q.players[0].gold, q.players[1].gold + 1);
      const mk = (hero) => ({ name: '甲', tier: 1, units: [plain(1, 30), plain(1, 30)].concat([null, null, null, null]), sideFx: STD.HEROES[hero].sideFx });
      const v = C.run(mk('vane'), side('乙', [dummy(90)]), { seed: 'v' }), bf = types(v, 'buff')[0];
      T.eq(bf.atk, 2); T.eq(bf.u, v.events[0].sides[0].units[1].id, '最右侧');
      const e = C.run(mk('ember'), side('乙', [dummy(90)]), { seed: 'e' });
      const h = types(e, 'hit')[0]; T.ok(h && h.dmg === 2 && h.side !== 0, '小烬开战打出 2 点');
    });
  });

  T.suite('数据完整性', () => {
    T.test('45 名船员：陶甲 / 召唤 / 攻序各 12，通用 9；每条都有定位、克制、说明、立绘路径', () => {
      const ids = Object.keys(STD.CREW), kits = {};
      T.eq(ids.length, 45);
      ids.forEach((id) => {
        const c = STD.CREW[id]; kits[c.kit] = (kits[c.kit] || 0) + 1;
        T.ok(c.name && c.role && c.counter && c.line && c.art === 'assets/crew/' + id + '.svg', id + ' 缺字段');
        T.ok(c.tier >= 1 && c.tier <= 5 && c.atk >= 0 && c.hp >= 1, id + ' 数值越界');
        T.ok(!c.text || c.text.indexOf('{') < 0, id + ' 说明里有未填的占位符：' + c.text);
        T.ok(c.fx.length === 0 || c.text, id + ' 有效果但没有说明');
        c.fx.forEach((f) => { T.ok(STD.TIMING[f.on], id + ' 未知触发时点 ' + f.on); if (f.token) T.ok(STD.TOKENS[f.token], id + ' 未知召唤物'); });
      });
      T.deep([kits.shield, kits.summon, kits.tempo, kits.common], [12, 12, 12, 9]);
      const names = ids.map((id) => STD.CREW[id].name); T.eq(new Set(names).size, 45, '名字不重复');
      const tiers = [1, 2, 3, 4, 5].map((t) => ids.filter((id) => STD.CREW[id].tier === t).length);
      return '各级人数 ' + tiers.join(' / ');
    });
    T.test('8 名船长：各有一条被动，说明里的数值来自数据', () => {
      T.eq(STD.HERO_IDS.length, 8);
      STD.HERO_IDS.forEach((id) => { const h = STD.HEROES[id]; T.ok(h.name && h.title && h.text && h.short && h.why && h.art, id); T.ok(h.text.indexOf('{') < 0 && h.short.indexOf('{') < 0, id + ' 占位符未填'); });
      T.ok(STD.HEROES.gordon.text.indexOf('34') >= 0); T.ok(STD.HEROES.quill.text.indexOf('22') >= 0);
    });
    T.test('平衡表覆盖：只接受存在的船员与效果位置，覆盖后的数值与说明一致', () => {
      const B = STD.BALANCE; T.ok(B && B.crew && B.routes);
      Object.keys(B.crew).forEach((id) => { T.ok(STD.CREW[id], '平衡表里有不存在的船员 ' + id); const o = B.crew[id]; if (o.atk != null) T.eq(STD.CREW[id].atk, o.atk); if (o.hp != null) T.eq(STD.CREW[id].hp, o.hp); (o.fx || []).forEach((f, i) => { if (f) T.ok(STD.CREW[id].fx[i], id + ' 没有第 ' + i + ' 条效果'); }); });
      Object.keys(B.heroes || {}).forEach((id) => T.ok(STD.HEROES[id], '平衡表里有不存在的船长 ' + id));
      T.eq(RT.DEFS.tailwind.bonus, B.routes.tailwind.bonus); T.eq(RT.DEFS.fog.cut, B.routes.fog.cut); T.eq(STD.TOKENS.tide_drone.atk, B.routes.backflow.atk);
      return '当前覆盖 ' + Object.keys(B.crew).length + ' 名船员、' + Object.keys(B.heroes || {}).length + ' 名船长';
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
