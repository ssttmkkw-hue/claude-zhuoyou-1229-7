/* 第 3 步测试：船长被动、八人整局、电脑行动约束、战报、存档。 */
(function (g) {
  'use strict';
  const STD = g.STD, T = STD.Test, R = STD.Rules, Save = STD.Save;
  const STY = ['steady', 'rush', 'focus'];

  /* 八人整局：0 号席位也由电脑代管。each(s, events) 在每轮出航后回调 */
  function fullGame(seed, each) {
    const players = [];
    for (let i = 0; i < 8; i++) players.push({ name: i ? '电脑' + i : '你', human: i === 0, ai: STY[i % 3], hero: STD.HERO_IDS[(i * 3 + seed.length) % STD.HERO_IDS.length] });
    const opt = { seed, players }, s = R.create(opt), log = [{ type: 'start' }], perBot = {};
    let bad = 0, maxActs = 0;
    R.exec(s, { type: 'start' });
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 60) {
      for (const k in perBot) perBot[k] = 0;
      STD.Bots.playAll(s, (c) => { const r = R.exec(s, c); perBot[c.p] = (perBot[c.p] || 0) + 1; if (r.ok) log.push(c); else bad++; return r; }, -1);
      for (const k in perBot) maxActs = Math.max(maxActs, perBot[k]);
      const r = R.exec(s, { type: 'sail' }); log.push({ type: 'sail' });
      const inv = R.check(s); if (inv.length) throw new Error('种子 ' + seed + ' 第 ' + s.round + ' 轮：' + inv[0]);
      if (each) each(s, r.events);
      if (s.phase === 'combat') { R.exec(s, { type: 'next' }); log.push({ type: 'next' }); }
    }
    return { s, opt, log, bad, maxActs };
  }
  T.fullGame = fullGame;
  const two = (hero) => { const s = R.create({ seed: 'hero-' + hero, players: [{ name: 'A', hero }, { name: 'B' }] }); R.exec(s, { type: 'start' }); return s; };
  const give = (s, p, zone, idx, crew) => { s.pool[crew]--; const u = R.mkUnit(s, crew); s.players[p][zone][idx] = u; return u; };

  T.suite('船长', () => {
    T.test('四名船长各有一条被动，数据完整', () => {
      T.eq(STD.HERO_IDS.length >= 4, true);
      STD.HERO_IDS.forEach((id) => { const h = STD.HEROES[id]; T.ok(h.name && h.title && h.text && h.short && h.why && h.art, id + ' 缺字段'); });
    });
    T.test('老锚戈登：开局耐久 34', () => { T.eq(two('gordon').players[0].hp, R.CFG.HP + 6); T.eq(two('gordon').players[1].hp, R.CFG.HP); });
    T.test('灯匠芙洛：每轮第一次刷新免费，第二次 1 金', () => {
      const s = two('flo'), p = s.players[0], g0 = p.gold;
      T.ok(R.exec(s, { type: 'refresh', p: 0 }).ok); T.eq(p.gold, g0, '第一次免费');
      T.ok(R.exec(s, { type: 'refresh', p: 0 }).ok); T.eq(p.gold, g0 - 1, '第二次收费');
      R.exec(s, { type: 'sail' }); R.exec(s, { type: 'next' });
      const g1 = p.gold; R.exec(s, { type: 'refresh', p: 0 }); T.eq(p.gold, g1, '新一轮重新免费');
    });
    T.test('账房算盘鸦：出售返 2 金', () => {
      const s = two('abacus'), p = s.players[0]; give(s, 0, 'bench', 0, 'lamp_hermit');
      const g0 = p.gold, r = R.exec(s, { type: 'sell', p: 0, from: { zone: 'bench', idx: 0 } });
      T.ok(r.ok); T.eq(p.gold, g0 + 2); T.eq(R.check(s).length, 0);
    });
    T.test('釉师青岚：开战时最左侧没有陶甲的船员获得陶甲，只作用于本场', () => {
      const s = two('qinglan'); give(s, 0, 'deck', 2, 'lamp_hermit'); give(s, 0, 'deck', 4, 'glider_navigator'); give(s, 1, 'deck', 0, 'lamp_hermit');
      const r = R.exec(s, { type: 'sail' }), b = r.events.find((e) => e.type === 'battle'), side = b.a === 0 ? 0 : 1;
      const left = b.events[0].sides[side].units[2].id, sh = b.events.filter((e) => e.t === 'shield');
      T.eq(sh.length, 1); T.eq(sh[0].u, left, '应当是最左的船员');
      T.eq(s.players[0].deck[2].shield, false, '战后阵容不带陶甲');
      /* 最左的已有陶甲时，顺延给下一个没有的 */
      const s2 = two('qinglan'); give(s2, 0, 'deck', 0, 'glaze_otter'); give(s2, 0, 'deck', 3, 'lamp_hermit'); give(s2, 1, 'deck', 0, 'lamp_hermit');
      const b2 = R.exec(s2, { type: 'sail' }).events.find((e) => e.type === 'battle'), sd = b2.a === 0 ? 0 : 1, sh2 = b2.events.filter((e) => e.t === 'shield');
      T.eq(sh2.length, 1); T.eq(sh2[0].u, b2.events[0].sides[sd].units[3].id, '应当顺延到 4 号位');
    });
  });

  T.suite('八人整局', () => {
    T.test('12 局全部打完：名次齐全、库存守恒、可回放', () => {
      let rounds = 0, ghosts = 0, capped = 0;
      for (let i = 0; i < 12; i++) {
        const out = fullGame('full-' + i);
        T.eq(out.s.phase, 'over'); T.eq(out.bad, 0, '电脑不应发出被拒绝的命令');
        T.deep(out.s.players.map((p) => p.place).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
        T.eq(out.s.ranking.length, 8); T.eq(out.s.players[out.s.ranking[0]].place, 1);
        const rep = R.create(out.opt); out.log.forEach((c) => R.exec(rep, c)); T.eq(R.digest(rep), R.digest(out.s), '回放应当一致');
        rounds += out.s.round; ghosts += out.s.players.reduce((a, p) => a + p.ghostFights, 0); if (out.s.round >= R.CFG.ROUND_CAP) capped++;
      }
      T.ok(ghosts > 0, '奇数人时应当出现残影对局');
      return '平均 ' + (rounds / 12).toFixed(1) + ' 轮，残影对局 ' + ghosts + ' 场，打满 25 轮 ' + capped + ' 局';
    });
    T.test('每轮所有人都有且只有一场对局或轮空；人数够时不连续重复', () => {
      let rep = 0, total = 0, ghostRep = 0;
      for (let k = 0; k < 6; k++) fullGame('pair-' + k, (s, evs) => {
        const seen = {}, before = s.players.filter((p) => p.alive || p.elimRound === s.round).length;
        evs.filter((e) => e.type === 'battle').forEach((b) => { [b.a, b.b].forEach((id) => { if (id != null) { T.ok(!seen[id], '同一轮出现两次'); seen[id] = 1; } }); });
        T.eq(Object.keys(seen).length + evs.filter((e) => e.type === 'bye').length, before, '开战时存活的人都应当有安排');
        s.players.forEach((p) => {
          const h = p.hist; if (h.length < 2 || h[h.length - 1].round !== s.round) return;
          total++; const a = h[h.length - 1], b = h[h.length - 2];
          if (a.oppId != null && a.oppId === b.oppId && before > 2) rep++;
          if (a.oppId == null && b.oppId == null && before > 1) ghostRep++;
        });
      });
      T.eq(rep, 0, '存活多于两人时不应连续遇到同一对手');
      return '6 局共检查 ' + total + ' 次相邻对局，连续重复 0 次，连续迎战残影 ' + ghostRep + ' 次';
    });
    T.test('电脑行动顺序由种子与轮次固定，每轮每人动作不超过上限', () => {
      const mk = () => { const o = { seed: 'order', players: STY.concat(STY, ['steady', 'rush']).map((ai, i) => ({ name: 'P' + i, ai })) }; const s = R.create(o); R.exec(s, { type: 'start' }); return s; };
      const a = mk(), b = mk();
      const oa = STD.Bots.playAll(a, (c) => R.exec(a, c), -1), ob = STD.Bots.playAll(b, (c) => R.exec(b, c), -1);
      T.deep(oa, ob, '同种子同轮应当同序');
      R.exec(a, { type: 'sail' }); R.exec(a, { type: 'next' });
      const o2 = STD.Bots.playAll(a, (c) => R.exec(a, c), -1);
      let max = 0; for (let i = 0; i < 4; i++) max = Math.max(max, fullGame('cap-' + i).maxActs);
      T.ok(max <= STD.Bots.MAX_ACTIONS, '动作数 ' + max + ' 超过上限');
      return '单轮单人最多 ' + max + ' 条命令（上限 ' + STD.Bots.MAX_ACTIONS + '），第 1 轮顺序 ' + oa.join('') + '，第 2 轮 ' + o2.join('');
    });
    T.test('电脑只读自己的席位：改动别人的私有数据不影响它的决策', () => {
      const out = fullGame('scope'), base = R.create(out.opt); let i = 0;
      /* 回放到第 5 轮开头 */
      for (; i < out.log.length && base.round < 5; i++) R.exec(base, out.log[i]);
      const cmdsOf = (st) => { const cmds = []; STD.Bots.play(STD.Bots.scoped(st, 3), 3, (c) => { const r = R.exec(st, c); cmds.push(JSON.stringify(c)); return r; }, st.players[3].ai); return cmds; };
      const a = STD.clone(base), b = STD.clone(base);
      b.players.forEach((p) => { if (p.id !== 3) { p.gold = 0; p.hp = 1; p.bench = p.bench.map(() => null); p.deck = p.deck.map(() => null); } });
      const view = STD.Bots.scoped(base, 3);
      T.eq(view.players.filter(Boolean).length, 1, '视图里只应有自己的席位');
      T.deep(cmdsOf(a), cmdsOf(b));
    });
  });

  T.suite('战报', () => {
    T.test('耐久损失构成相加等于实际损失（或被 12 封顶），陶甲吸收量与事件一致', () => {
      let n = 0, withShield = 0, keyed = 0;
      for (let i = 0; i < 3; i++) fullGame('rep-' + i, (s, evs) => {
        evs.filter((e) => e.type === 'battle').forEach((b) => {
          n++;
          const r0 = STD.Report.build(b, 0), r1 = STD.Report.build(b, 1), end = b.events[b.events.length - 1];
          T.eq(r0.result === 'win', r1.result === 'loss'); T.eq(r0.damage, end.damage);
          if (r0.parts) { T.eq(Math.min(12, r0.partsSum), end.damage, '构成之和'); T.ok(r0.keyKill || r0.kills === 0, '有击倒就应当给出关键击倒'); } else T.eq(end.damage, 0);
          let blk = 0, cnt = 0; b.events.forEach((e) => { const hs = e.t === 'attack' ? [e.toD, e.toA] : e.t === 'hit' ? [e] : []; hs.forEach((h) => { if (h.absorbed) { blk += h.blocked; cnt++; T.ok(h.blocked > 0, '被挡下的应当是正伤害'); } }); });
          T.eq(r0.blocked.mine + r0.blocked.foe, blk); T.eq(r0.shields.mine + r0.shields.foe, cnt); T.eq(r0.blocked.mine, r1.blocked.foe);
          if (cnt) withShield++; if (r0.keyKill) keyed++;
          T.eq(r0.lines.filter((l) => l.n).length, end.attacks, '每次冲撞一行');
          /* 还原出的终局场面应当与规则给出的幸存者一致 */
          const fold = STD.Report.fold(b.events);
          [0, 1].forEach((sd) => T.deep(fold.board[sd].filter(Boolean).map((u) => u.id), end.survivors[sd]));
        });
      });
      return n + ' 场战斗，其中 ' + withShield + ' 场有陶甲吸收，' + keyed + ' 场有关键击倒';
    });
  });

  T.suite('存档', () => {
    /* 推进到第 n 轮招募阶段，返回一份存档数据 */
    const snap = (seed, round, stage) => {
      const out = fullGame(seed), s = R.create(out.opt), log = [];
      for (let i = 0; i < out.log.length; i++) { if (s.round >= round && s.phase === 'recruit' && out.log[i].type === 'sail') break; R.exec(s, out.log[i]); log.push(out.log[i]); }
      return { rules: R.VERSION, mode: 'full', stage: stage || 'recruit', me: 0, G: s, digest: R.digest(s), opt: out.opt, log, meta: {} };
    };
    const reset = () => { Save.mem = [null, null]; Save.seq = 0; };
    T.test('打包再解包，内容逐字节一致；格式带版本、序号与校验', () => {
      const d = snap('sv-1', 4), text = Save.pack(d, 7, 123), env = JSON.parse(text), u = Save.unpack(text);
      T.eq(env.v, Save.VERSION); T.eq(env.seq, 7); T.ok(/^[0-9a-f]+-/.test(env.sum)); T.ok(u.ok, u.reason); T.eq(u.seq, 7);
      T.eq(R.digest(u.data.G), d.digest); T.eq(JSON.stringify(u.data), JSON.stringify(JSON.parse(JSON.stringify(d))));
    });
    T.test('被改动、截断、乱码或别的版本都会被拒绝', () => {
      const d = snap('sv-2', 3), text = Save.pack(d, 1, 1);
      T.eq(Save.unpack(text.slice(0, text.length - 40)).ok, false, '截断');
      T.eq(Save.unpack('不是存档').ok, false); T.eq(Save.unpack('{"a":1}').ok, false);
      T.eq(Save.unpack(text.replace('\\"gold\\":', '\\"gold\\": ')).ok, false, '改动正文但没改校验');
      const env = JSON.parse(text); env.v = 99; T.eq(Save.unpack(JSON.stringify(env)).ok, false, '格式版本');
      const d2 = JSON.parse(JSON.stringify(d)); d2.rules = 'rules-0.0'; T.eq(Save.unpack(Save.pack(d2, 1, 1)).ok, false, '规则版本');
    });
    T.test('校验对得上但数值不合理的存档也会被拒绝', () => {
      const bad = (mut, why) => { const d = JSON.parse(JSON.stringify(snap('sv-3', 3))); mut(d); const u = Save.unpack(Save.pack(d, 1, 1)); T.eq(u.ok, false, why); return u.reason; };
      bad((d) => { d.G.players[0].gold = 9999; }, '金币越界');
      bad((d) => { d.G.players[0].gold = 50; }, '摘要不符');
      bad((d) => { d.G.players[0].gold = 50; d.digest = null; d.G.players[0].tier = 9; }, '等级越界');
      bad((d) => { d.digest = null; d.G.players[0].bench[0] = { uid: 'zz', crew: 'nobody', atk: 1, hp: 1 }; }, '未知船员');
      bad((d) => { d.digest = null; d.G.pool.lamp_hermit += 5; }, '库存不守恒');
      bad((d) => { d.stage = 'over'; }, '阶段不一致');
      bad((d) => { d.me = 12; }, '席位越界');
      return bad((d) => { d.digest = null; d.G.players[1].hero = 'someone'; }, '未知船长');
    });
    T.test('双槽轮换：恢复序号最新的有效记录；较新的坏了就退回另一份', () => {
      reset();
      const a = snap('sv-4', 2), b = snap('sv-4', 3), c = snap('sv-4', 4);
      Save.write(a); Save.write(b); T.ok(Save.mem[0] && Save.mem[1], '两个槽都应有内容');
      T.eq(Save.latest().rec.data.G.round, b.G.round);
      Save.write(c); T.eq(Save.latest().rec.data.G.round, c.G.round); T.eq(Save.latest().rec.seq, 3);
      Save.mem[3 % 2] = Save.mem[3 % 2].slice(0, 900);
      const r = Save.latest(); T.ok(r.rec, '应当退回上一份'); T.eq(r.rec.data.G.round, b.G.round); T.eq(r.fellBack, true);
      Save.write(c); T.eq(Save.latest().rec.seq, 4, '序号继续递增，不回退');
      Save.mem = ['{}', 'x']; T.eq(Save.latest().rec, null, '两份都坏则没有可恢复的记录');
      reset();
    });
    T.test('存储不可用时写入返回 false，但本页内仍能取回最新进度', () => {
      reset(); const was = Save.available; Save.available = false;
      T.eq(Save.write(snap('sv-5', 2)), false); T.ok(Save.latest().rec, '内存里应当有');
      Save.available = was; reset();
    });
    T.test('出航前快照读回后重新出航，战果与不中断时相同，不会重复扣耐久', () => {
      const d = snap('sv-6', 5, 'pending-sail'), u = Save.unpack(Save.pack(d, 1, 1)); T.ok(u.ok, u.reason);
      const sail = (st) => { STD.Bots.playAll(st, (c) => R.exec(st, c), 0); return R.exec(st, { type: 'sail' }); };
      const live = STD.clone(d.G), hp0 = live.players.map((p) => p.hp); sail(live);
      const again = u.data.G; sail(again);
      T.eq(R.digest(again), R.digest(live)); T.deep(again.players.map((p) => p.hp), live.players.map((p) => p.hp));
      /* 结算后的存档再读回：不重跑出航，耐久与读档前一致 */
      const d2 = { rules: R.VERSION, mode: 'full', stage: live.phase === 'over' ? 'over' : 'result', me: 0, G: live, digest: R.digest(live), opt: d.opt, log: [], meta: {} };
      const u2 = Save.unpack(Save.pack(d2, 2, 2)); T.ok(u2.ok, u2.reason);
      T.deep(u2.data.G.players.map((p) => p.hp), live.players.map((p) => p.hp));
      T.ok(hp0.some((h, i) => h !== live.players[i].hp), '这一轮应当有人掉耐久');
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
