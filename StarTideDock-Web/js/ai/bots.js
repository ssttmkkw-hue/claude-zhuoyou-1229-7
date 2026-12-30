/* 电脑船长：只通过与玩家相同的命令操作，不读对手隐藏信息，不改规则数据。
   决策所需的随机数由「种子 + 轮次 + 席位」派生，同一局面必然给出同一串命令。 */
(function (g) {
  'use strict';
  const STD = g.STD;

  /* 三种风格：稳健升坞、抢攻节奏、专精体系 */
  const PROFILES = {
    steady: { name: '稳健', upBy: [0, 3, 5, 7, 9], refresh: 1, kit: 0.5, pair: 2.2, atk: 1.0, hp: 1.1, tierW: 1.5, order: 'guard' },
    rush: { name: '抢攻', upBy: [0, 4, 7, 10, 13], refresh: 2, kit: 0.4, pair: 1.6, atk: 1.35, hp: 0.9, tierW: 1.0, order: 'atk' },
    focus: { name: '专精', upBy: [0, 3, 6, 8, 10], refresh: 2, kit: 2.4, pair: 3.2, atk: 1.0, hp: 1.0, tierW: 1.3, order: 'guard' }
  };

  const MAX_ACTIONS = 40;

  function kitCount(p) {
    const c = {};
    p.deck.concat(p.bench).forEach((u) => { if (u) { const k = STD.CREW[u.crew].kit; c[k] = (c[k] || 0) + 1; } });
    return c;
  }
  function mainKit(p) { const c = kitCount(p); let best = null; for (const k in c) if (k !== 'common' && (!best || c[k] > c[best])) best = k; return best; }

  /* 单位估值：身材 + 关键词 + 效果 + 等级 */
  function worth(u, pf, kit) {
    const d = STD.CREW[u.crew];
    let v = u.atk * pf.atk + u.hp * pf.hp + d.tier * pf.tierW;
    if (u.guard) v += 1.2; if (u.shield) v += 1.5 + u.atk * 0.3; if (d.swift) v += 1; if (d.twin) v += u.atk * 0.6;
    if (d.fx && d.fx.length) v += 1.5 + d.tier * 0.4;
    if (kit && d.kit === kit) v += pf.kit;
    if (u.elite) v += 3;
    return v;
  }
  function countOf(p, crew) { let n = 0; p.deck.concat(p.bench).forEach((u) => { if (u && u.crew === crew && !u.elite) n++; }); return n; }

  /* 让某位电脑船长把本轮招募做完。exec(cmd) 由调用方提供，返回 { ok }。 */
  function play(s, pid, exec, profile) {
    const pf = PROFILES[profile] || PROFILES[s.players[pid].ai] || PROFILES.steady;
    const rng = STD.Rng.create(s.seed + '|ai|' + s.round + '|' + pid);
    const P = () => s.players[pid];
    const B = STD.Rules.CFG;
    /* 每轮动作次数有上限，超过后不再发命令 */
    /* 潮汐航线：按排好的甲板估一个分，加一点打法偏好，同分由种子裁决 */
    function pickRoute() {
      const offer = s.routeOffer && s.routeOffer[pid]; if (!offer || !offer.length || !STD.Routes) return;
      const d = P().deck, has = (i) => (d[i] ? 1 : 0), power = (i) => (d[i] ? d[i].atk : 0);
      const score = { tailwind: (has(0) + has(1)) * 3 + (power(0) + power(1) >= 6 ? 1 : 0), fog: (has(4) + has(5)) * 3, backflow: 4 + (d.filter(Boolean).length <= 4 ? 1 : 0) };
      const bias = { rush: 'tailwind', steady: 'fog', focus: 'backflow' }[profile || s.players[pid].ai] || null;
      let best = null, bs = -1;
      offer.forEach((id) => { const v = (score[id] || 0) + (id === bias ? 1 : 0) + rng.next() * 0.9; if (v > bs) { bs = v; best = id; } });
      if (best && (best !== P().route || P().routeLeft < STD.Routes.LAST)) run({ type: 'route', route: best });
    }
    const run = (cmd) => { if (acts >= MAX_ACTIONS) return false; acts++; return exec(Object.assign({ p: pid }, cmd)).ok; };
    let guard = 0, refreshed = 0, acts = 0;
    if (!P().alive || s.phase !== 'recruit') return 0;
    const hero = (STD.HEROES && STD.HEROES[P().hero]) || {};

    /* 航线：有候选就选第一条顺手的 */
/* 航线在排好阵之后再选，见 pickRoute */

    /* 升级：到了计划轮次，或费用已经很便宜；前期保证升完还能买一人 */
    const wantUp = () => { const p = P(); return p.tier < B.MAX_TIER && p.gold >= p.upCost && (s.round >= pf.upBy[p.tier] || p.upCost <= 2) && (p.gold - p.upCost >= B.BUY || s.round >= 6 || p.deck.filter(Boolean).length >= 4); };
    if (wantUp()) run({ type: 'upgrade' });

    const deckN = () => P().deck.filter(Boolean).length;
    const weakest = (kit) => {
      let w = null;
      const p = P();
      ['bench', 'deck'].forEach((z) => p[z].forEach((u, i) => {
        if (!u) return;
        const v = worth(u, pf, kit) + (countOf(p, u.crew) >= 2 && !u.elite ? pf.pair + 2 : 0) + (z === 'deck' ? 0.01 : 0);
        if (!w || v < w.v) w = { zone: z, idx: i, u, v };
      }));
      return w;
    };

    /* 有免费刷新的船长：开局没有成对候选时先换一批 */
    if (hero.freeRefresh && !P().used.refresh && !P().frozen && !P().shop.some((u) => u && countOf(P(), u.crew) >= 1)) run({ type: 'refresh' });
    while (guard++ < 40) {
      const p = P(), kit = mainKit(p);
      if (p.gold < B.BUY) break;
      /* 给升降机上的每名候选打分 */
      let best = null;
      p.shop.forEach((u, i) => {
        if (!u) return;
        const have = countOf(p, u.crew);
        let v = worth(u, pf, kit) + (have === 2 ? pf.pair * 3 : have === 1 ? pf.pair : 0) + rng.next() * 0.6;
        if (!best || v > best.v) best = { i, u, v, have };
      });
      const space = STD.Board.countEmpty(p.bench) + (B.DECK - deckN());
      if (best) {
        const full = deckN() >= B.DECK;
        const benchFree = STD.Board.countEmpty(p.bench);
        /* 落点：新船员只能先进候场舱；舱满时先把舱里的人补上甲板腾出位置 */
        const dest = () => { let b = STD.Board.firstEmpty(P().bench); if (b < 0) { settle(); b = STD.Board.firstEmpty(P().bench); } return b >= 0 ? { zone: 'bench', idx: b } : null; };
        if (!full && dest()) { if (!run({ type: 'buy', shop: best.i, to: dest() })) break; settle(); continue; }
        /* 甲板已满：成对的先留在舱里；明显更强就换掉最弱的 */
        const w = weakest(kit);
        if (best.have >= 1 && benchFree > 1) { if (!run({ type: 'buy', shop: best.i, to: { zone: 'bench', idx: STD.Board.firstEmpty(p.bench) } })) break; settle(); continue; }
        if (w && best.v > w.v + 2.5 && space >= 0) {
          if (benchFree === 0 && !run({ type: 'sell', from: { zone: w.zone, idx: w.idx } })) break;
          if (!dest() || !run({ type: 'buy', shop: best.i, to: dest() })) break;
          settle(); continue;
        }
      }
      /* 没有想要的：还有余钱就刷新 */
      if (refreshed < pf.refresh + (s.round > 6 ? 1 : 0) && p.gold >= B.REFRESH + B.BUY) { refreshed++; if (!run({ type: 'refresh' })) break; continue; }
      break;
    }
    if (wantUp()) run({ type: 'upgrade' });
    settle();
    arrange();
    /* 钱不够了但升降机上有凑对的船员：冻结到下一轮 */
    const p2 = P();
    if (!p2.frozen && p2.gold < B.BUY && p2.shop.some((u) => u && countOf(p2, u.crew) >= 1)) run({ type: 'freeze' });
    pickRoute();
    return acts;

    /* 把候场舱里最强的补上甲板，必要时替换甲板上更弱的 */
    function settle() {
      let n = 0;
      while (n++ < 12) {
        const p = P(), kit = mainKit(p);
        let bb = null; p.bench.forEach((u, i) => { if (u) { const v = worth(u, pf, kit); if (!bb || v > bb.v) bb = { i, v }; } });
        if (!bb) return;
        const empty = STD.Board.firstEmpty(p.deck);
        if (empty >= 0) { if (!run({ type: 'move', from: { zone: 'bench', idx: bb.i }, to: { zone: 'deck', idx: empty } })) return; continue; }
        let dw = null; p.deck.forEach((u, i) => { const v = worth(u, pf, kit); if (!dw || v < dw.v) dw = { i, v }; });
        if (dw && bb.v > dw.v + 0.5) { if (!run({ type: 'move', from: { zone: 'bench', idx: bb.i }, to: { zone: 'deck', idx: dw.i } })) return; continue; }
        return;
      }
    }
    /* 排阵：护卫与厚实的在前（或攻击高的在前），需要右邻的站到最强者左边 */
    function arrange() {
      const p = P(), units = p.deck.filter(Boolean);
      if (units.length < 2) return;
      const key = (u) => {
        const d = STD.CREW[u.crew];
        if (pf.order === 'atk') return -(u.atk * 2 + (d.swift ? 3 : 0));
        return -((u.guard ? 20 : 0) + (u.shield ? 4 : 0) + u.hp);
      };
      const want = units.slice().sort((a, b) => key(a) - key(b));
      /* 有「右侧相邻」效果的，排到攻击最高者的左边 */
      const helpers = want.filter((u) => (STD.CREW[u.crew].fx || []).some((f) => f.who === 'right'));
      helpers.forEach((h) => {
        const others = want.filter((u) => u !== h && helpers.indexOf(u) < 0); if (!others.length) return;
        const star = others.reduce((a, b) => (b.atk > a.atk ? b : a));
        want.splice(want.indexOf(h), 1); want.splice(want.indexOf(star), 0, h);
      });
      for (let i = 0; i < want.length; i++) {
        const cur = P().deck.findIndex((u) => u && u.uid === want[i].uid);
        if (cur !== i && cur >= 0) run({ type: 'move', from: { zone: 'deck', idx: cur }, to: { zone: 'deck', idx: i } });
      }
    }
  }

  /* 电脑只拿到自己的席位数据与公开信息（轮次、阶段、航线候选）。别人的金币、候选与候场舱根本不在这份视图里 */
  function scoped(s, pid) {
    const players = []; players[pid] = s.players[pid];
    return { seed: s.seed, round: s.round, phase: s.phase, routes: s.routes, routeOffer: s.routeOffer, players,
      pub: s.players.map((p) => ({ id: p.id, name: p.name, hp: p.hp, tier: p.tier, alive: p.alive, wins: p.wins, losses: p.losses })) };
  }

  /* 让全部电脑船长行动（跳过 skip 指定的席位）。行动顺序由「种子 + 轮次」固定洗出 */
  function playAll(s, exec, skip) {
    const ids = s.players.filter((p) => p.alive && p.id !== skip && (!p.human || skip === -1)).map((p) => p.id);
    STD.Rng.create(s.seed + '|ai-order|' + s.round).shuffle(ids);
    ids.forEach((id) => play(scoped(s, id), id, exec, s.players[id].ai));
    return ids;
  }

  STD.Bots = { PROFILES, MAX_ACTIONS, play, playAll, scoped, worth };
})(typeof window !== 'undefined' ? window : globalThis);
