/* 整局规则：经济、船坞等级、共享库存、商店、三合一、配对、结算与淘汰。只处理数据，无界面也能运行。
   Rules.exec(state, cmd) 先完成全部校验再改动数据，失败时状态与随机数原样不动（原子性）。
   Rules.apply(state, cmd) 在副本上执行，返回新状态，供界面试算与提交。 */
(function (g) {
  'use strict';
  const STD = g.STD, B = STD.Board;
  const VERSION = 'rules-0.4';
  const CFG = {
    HP: 28, DECK: 6, BENCH: 8,
    BUY: 3, SELL: 1, REFRESH: 1,
    GOLD_BASE: 3, GOLD_MAX: 11,            /* 第 r 轮金币 = min(11, 3 + r)，余金清零 */
    UP_BASE: [5, 7, 9, 11],                /* 1→2、2→3、3→4、4→5 的基础费用 */
    SLOTS: [3, 4, 4, 5, 5],
    STOCK: [18, 15, 12, 9, 6],
    MAX_TIER: 5, ROUND_CAP: 25
  };
  const STREAMS = ['shop', 'pair', 'battle', 'ai'];

  function withRng(s, key, fn) { const r = STD.Rng.from(s.rng[key]); const out = fn(r); s.rng[key] = r.save(); return out; }
  function refreshUnit(u) {
    const d = STD.CREW[u.crew], m = u.elite ? 2 : 1;
    u.atk = d.atk * m + u.bA; u.hp = d.hp * m + u.bH; u.guard = !!d.guard; u.shield = !!d.shield; u.tier = d.tier;
    return u;
  }
  function mkUnit(s, crew) { return refreshUnit({ uid: 'u' + (s.uid++), crew, elite: false, bA: 0, bH: 0 }); }
  const copies = (u) => (u.elite ? 3 : 1);
  const goldFor = (round) => Math.min(CFG.GOLD_MAX, CFG.GOLD_BASE + round);
  const slotsFor = (tier) => CFG.SLOTS[tier - 1];
  const hero = (p) => (STD.HEROES && p.hero ? STD.HEROES[p.hero] : null) || {};

  /* 换一个种子继续（平衡研究用）：之后的商店、配对、战斗与电脑决策都按新种子走 */
  function reseed(s, seed) { s.seed = String(seed); STREAMS.forEach((k) => { s.rng[k] = STD.Rng.create(s.seed + '|' + k).save(); }); return s; }

  function create(opt) {
    const seed = String(opt.seed);
    const s = { v: VERSION, seed, round: 0, phase: 'setup', cmdSeq: 0, evSeq: 0, uid: 1, pool: {}, rng: {}, players: [], pairs: [], ghost: null, results: [], order: [], ranking: null, routes: !!opt.routes, routeOffer: null };
    STREAMS.forEach((k) => { s.rng[k] = STD.Rng.create(seed + '|' + k).save(); });
    Object.keys(STD.CREW).forEach((id) => { s.pool[id] = CFG.STOCK[STD.CREW[id].tier - 1]; });
    (opt.players || []).forEach((po, i) => {
      const h = (STD.HEROES && po.hero && STD.HEROES[po.hero]) || {};
      s.players.push({ id: i, name: po.name || ('船长' + (i + 1)), human: !!po.human, ai: po.ai || null, hero: po.hero || null,
        hp: CFG.HP + (h.hp || 0), gold: 0, tier: 1, upCost: Math.max(1, CFG.UP_BASE[0] - (h.upDiscount || 0)), shop: [], frozen: false,
        bench: new Array(CFG.BENCH).fill(null), deck: new Array(CFG.DECK).fill(null),
        alive: true, place: null, wins: 0, losses: 0, draws: 0, lastOpp: null, ghostFights: 0, elimRound: null, used: {}, route: null, routeLeft: 0, hist: [] });
    });
    s.order = withRng(s, 'pair', (r) => r.shuffle(s.players.map((p) => p.id)));
    return s;
  }

  /* ---------- 库存与商店 ---------- */
  function giveBack(s, u) { if (u && s.pool[u.crew] != null) s.pool[u.crew] += copies(u); }
  function drawOne(s, p, rng) {
    let total = 0; const ids = [];
    for (const id in s.pool) if (STD.CREW[id].tier <= p.tier && s.pool[id] > 0) { ids.push(id); total += s.pool[id]; }
    if (!total) return null;                       /* 库存不足留空 */
    let r = rng.int(total);
    for (let i = 0; i < ids.length; i++) { r -= s.pool[ids[i]]; if (r < 0) { s.pool[ids[i]]--; return mkUnit(s, ids[i]); } }
    return null;
  }
  /* 补货：keep 为真时保留现有船员（冻结），只补空位 */
  function restock(s, p, keep) {
    const n = slotsFor(p.tier);
    if (!keep) { p.shop.forEach((u) => giveBack(s, u)); p.shop = []; }
    while (p.shop.length < n) p.shop.push(null);
    withRng(s, 'shop', (rng) => { for (let i = 0; i < n; i++) if (!p.shop[i]) p.shop[i] = drawOne(s, p, rng); });
  }

  /* ---------- 三合一 ---------- */
  function owned(p, crew) {
    const out = [];
    p.deck.forEach((u, i) => { if (u && u.crew === crew && !u.elite) out.push({ zone: 'deck', idx: i, u }); });
    p.bench.forEach((u, i) => { if (u && u.crew === crew && !u.elite) out.push({ zone: 'bench', idx: i, u }); });
    return out;
  }
  /* 三张同名普通船员合成精英：属性翻倍并继承永久加成；优先留在最左的原甲板位，否则入舱 */
  function merge(s, p, parts, ev) {
    const at = parts.find((x) => x.zone === 'deck') || parts.find((x) => x.zone === 'bench');
    const e = { uid: 'u' + (s.uid++), crew: parts[0].u.crew, elite: true, bA: 0, bH: 0 };
    parts.forEach((x) => { e.bA += x.u.bA; e.bH += x.u.bH; if (x.zone) p[x.zone][x.idx] = null; });
    refreshUnit(e);
    p[at.zone][at.idx] = e;
    ev.push({ type: 'merged', p: p.id, uid: e.uid, crew: e.crew, from: parts.map((x) => x.u.uid), at: { zone: at.zone, idx: at.idx } });
    return e;
  }
  function checkMerge(s, p, crew, ev) { const o = owned(p, crew); if (o.length >= 3) merge(s, p, o.slice(0, 3), ev); }

  /* ---------- 招募期效果 ---------- */
  function locate(p, uid) { return B.find({ deck: p.deck, bench: p.bench }, uid); }
  function pickDeck(p, u, who) {
    const loc = u ? locate(p, u.uid) : null, on = loc && loc.zone === 'deck' ? loc.idx : -1, d = p.deck;
    switch (who) {
      case 'self': return u && loc ? [u] : [];
      case 'leftmost': { const x = d.find(Boolean); return x ? [x] : []; }
      case 'rightmost': { for (let i = d.length - 1; i >= 0; i--) if (d[i]) return [d[i]]; return []; }
      case 'left': return on > 0 && d[on - 1] ? [d[on - 1]] : [];
      case 'right': return on >= 0 && d[on + 1] ? [d[on + 1]] : [];
      case 'adjacent': return on < 0 ? [] : [d[on - 1], d[on + 1]].filter(Boolean);
      case 'deckAll': return d.filter(Boolean);
      case 'deckOthers': return d.filter((x) => x && x !== u);
      default: return [];
    }
  }
  function recruitFx(s, p, u, on, ev) {
    const d = STD.CREW[u.crew], m = u.elite ? 2 : 1;
    (d.fx || []).forEach((fx) => {
      if (fx.on !== on) return;
      if (fx.do === 'buff') pickDeck(p, u, fx.who).forEach((v) => {
        v.bA += (fx.atk || 0) * m; v.bH += (fx.hp || 0) * m; refreshUnit(v);
        ev.push({ type: 'perm_buff', p: p.id, uid: v.uid, by: u.uid, atk: (fx.atk || 0) * m, hp: (fx.hp || 0) * m });
      });
      else if (fx.do === 'gold') { p.gold += fx.n * m; ev.push({ type: 'gold', p: p.id, n: fx.n * m, gold: p.gold, by: u.uid }); }
    });
  }

  /* ---------- 配对 ---------- */
  function pairUp(s) {
    const live = s.players.filter((p) => p.alive).map((p) => p.id);
    if (live.length < 2) return [];
    return withRng(s, 'pair', (rng) => {
      let best = null;
      for (let t = 0; t < 16; t++) {
        const order = rng.shuffle(live.slice()), pairs = [];
        let rot = 0;
        if (order.length % 2) {
          /* 奇数：一人迎战最近淘汰者的快照，尽量轮换。前半数尝试严格按轮换挑人；
             若那样总会造成连续重复，后半数尝试放宽轮换——「不连续重复」优先于「轮换」 */
          let min = Infinity; order.forEach((id) => { min = Math.min(min, s.players[id].ghostFights); });
          let cand = order.filter((id) => s.players[id].ghostFights === min);
          const fresh = cand.filter((id) => s.players[id].lastOpp !== 'ghost'); if (fresh.length) cand = fresh;
          if (t >= 8) cand = order;
          const gid = cand[rng.int(cand.length)], gp = s.players[gid];
          rot = (gp.ghostFights - min) * 2 + (gp.lastOpp === 'ghost' ? 1 : 0);
          order.splice(order.indexOf(gid), 1);
          pairs.push({ a: gid, b: null, ghost: !!s.ghost });
        }
        let rep = 0;
        for (let i = 0; i < order.length; i += 2) { pairs.push({ a: order[i], b: order[i + 1], ghost: false }); if (s.players[order[i]].lastOpp === order[i + 1]) rep++; }
        if (!best || rep < best.rep || (rep === best.rep && rot < best.rot)) best = { rep, rot, pairs };
        if (rep === 0 && (rot === 0 || t >= 15)) break;   /* 优先避免连续重复 */
      }
      return best.pairs;
    });
  }

  function startRound(s, ev) {
    s.round++; s.phase = 'recruit'; s.results = [];
    s.players.forEach((p) => {
      if (!p.alive) return;
      p.gold = goldFor(s.round) + (hero(p).gold || 0);
      if (s.round > 1 && p.tier < CFG.MAX_TIER) p.upCost = Math.max(1, p.upCost - 1);   /* 未升级每过一轮减 1 */
      restock(s, p, p.frozen);                       /* 未冻结：先归还再抽取 */
      p.frozen = false; p.used = {};
      if (p.routeLeft > 0) p.routeLeft--; if (p.routeLeft <= 0) p.route = null;
    });
    if (s.routes && STD.Routes) STD.Routes.offer(s);
    s.pairs = pairUp(s);
    ev.push({ type: 'round_start', round: s.round, pairs: STD.clone(s.pairs) });
    if (s.routeOffer) ev.push({ type: 'route_offer', round: s.round, routes: STD.Routes.IDS.slice() });
  }

  function sideOf(s, p) {
    const fx = (hero(p).sideFx || []).slice();
    return { name: p.name, tier: p.tier, units: p.deck, sideFx: fx, route: p.route || null, pid: p.id };
  }

  function eliminate(s, p) {
    p.alive = false; p.elimRound = s.round;
    p.shop.forEach((u) => giveBack(s, u)); p.bench.forEach((u) => giveBack(s, u)); p.deck.forEach((u) => giveBack(s, u));
    p.lastDeck = STD.clone(p.deck);              /* 只读快照，不占库存 */
    p.shop = []; p.frozen = false; p.deck = new Array(CFG.DECK).fill(null); p.bench = new Array(CFG.BENCH).fill(null);
  }
  const seedRank = (s, id) => s.order.indexOf(id);

  function resolveRound(s, ev) {
    /* 出航时效果：各自甲板自左向右 */
    s.players.forEach((p) => { if (p.alive) p.deck.slice().forEach((u) => { if (u) recruitFx(s, p, u, 'turnEnd', ev); }); });
    const before = s.players.map((p) => p.hp), hurt = s.players.map(() => 0);
    s.results = [];
    s.pairs.forEach((pr) => {
      const A = s.players[pr.a];
      if (pr.b == null && !pr.ghost) { A.lastOpp = null; s.results.push({ a: pr.a, b: null, bye: true }); ev.push({ type: 'bye', p: pr.a }); return; }
      const seed = s.seed + '|r' + s.round + '|' + withRng(s, 'battle', (r) => r.u32());
      const Bp = pr.b == null ? null : s.players[pr.b];
      const sideB = Bp ? sideOf(s, Bp) : { name: s.ghost.name + '（残影）', tier: s.ghost.tier, units: s.ghost.deck, sideFx: s.ghost.sideFx || [], route: s.ghost.route || null, pid: null };
      const out = STD.Combat.run(sideOf(s, A), sideB, { seed, routes: s.routes });
      const res = { a: pr.a, b: pr.b, ghost: !!pr.ghost, winner: out.winner, damage: out.damage, attacks: out.attacks, anomaly: out.anomaly, digest: out.digest, seed };
      s.results.push(res);
      const tag = (p, w, opp, oppId) => { if (w > 0) p.wins++; else if (w < 0) p.losses++; else p.draws++; p.hist.push({ round: s.round, opp, oppId, res: w > 0 ? 'W' : w < 0 ? 'L' : 'D', dmg: w < 0 ? out.damage : 0, dealt: w > 0 ? out.damage : 0 }); };
      tag(A, out.winner === 0 ? 1 : out.winner === 1 ? -1 : 0, sideB.name, pr.b);
      if (out.winner === 1) hurt[A.id] += out.damage;
      A.lastOpp = Bp ? Bp.id : 'ghost'; if (!Bp) A.ghostFights++;
      if (Bp) { tag(Bp, out.winner === 1 ? 1 : out.winner === 0 ? -1 : 0, A.name, pr.a); if (out.winner === 0) hurt[Bp.id] += out.damage; Bp.lastOpp = A.id; }
      ev.push({ type: 'battle', a: pr.a, b: pr.b, ghost: !!pr.ghost, names: [A.name, sideB.name], winner: out.winner, damage: out.damage, attacks: out.attacks, anomaly: out.anomaly, digest: out.digest, events: out.events });
    });
    /* 全轮伤害同步结算 */
    s.players.forEach((p) => { if (p.alive && hurt[p.id]) { p.hp -= hurt[p.id]; ev.push({ type: 'hull', p: p.id, dmg: hurt[p.id], hp: p.hp }); } });
    const out = s.players.filter((p) => p.alive && p.hp <= 0);
    if (out.length) {
      /* 同轮淘汰：结算后耐久高者名次靠前，其次战前耐久，再次种子顺序 */
      out.sort((x, y) => (y.hp - x.hp) || (before[y.id] - before[x.id]) || (seedRank(s, x.id) - seedRank(s, y.id)));
      const liveN = s.players.filter((p) => p.alive).length;
      const best = out[0];
      s.ghost = { name: best.name, tier: best.tier, deck: STD.clone(best.deck), sideFx: (hero(best).sideFx || []).slice(), route: null, from: best.id, round: s.round };
      out.forEach((p, i) => { p.place = liveN - out.length + 1 + i; });
      out.forEach((p) => { eliminate(s, p); ev.push({ type: 'eliminated', p: p.id, place: p.place, round: s.round }); });
    }
    const live = s.players.filter((p) => p.alive);
    if (live.length <= 1 || s.round >= CFG.ROUND_CAP) {
      /* 终局：按耐久、胜场、种子顺序 */
      live.sort((x, y) => (y.hp - x.hp) || (y.wins - x.wins) || (seedRank(s, x.id) - seedRank(s, y.id)));
      live.forEach((p, i) => { p.place = i + 1; });
      s.phase = 'over';
      s.ranking = s.players.slice().sort((x, y) => x.place - y.place).map((p) => p.id);
      ev.push({ type: 'game_over', ranking: s.ranking.slice(), round: s.round });
    } else s.phase = 'combat';
  }

  const fail = (reason) => ({ ok: false, reason, events: [] });

  /* 执行一条命令。所有校验都在改动之前完成。 */
  function exec(s, cmd) {
    const ev = [];
    const done = () => { s.cmdSeq++; ev.forEach((e) => { e.seq = s.evSeq++; }); return { ok: true, events: ev }; };
    if (!cmd || !cmd.type) return fail('未知命令');
    if (cmd.type === 'start') { if (s.phase !== 'setup') return fail('航程已经开始'); if (s.players.length < 2) return fail('至少需要两名船长'); startRound(s, ev); return done(); }
    if (cmd.type === 'sail') { if (s.phase !== 'recruit') return fail('现在不能出航'); resolveRound(s, ev); return done(); }
    if (cmd.type === 'next') { if (s.phase !== 'combat') return fail('现在不能进入下一轮'); startRound(s, ev); return done(); }

    const p = s.players[cmd.p];
    if (!p) return fail('没有这名船长');
    if (!p.alive) return fail('这名船长已经出局');
    if (s.phase !== 'recruit') return fail('只有招募阶段才能操作');
    const zones = { deck: p.deck, bench: p.bench };

    switch (cmd.type) {
      case 'buy': {
        const u = p.shop[cmd.shop];
        if (!u) return fail('这个升降位是空的');
        if (!cmd.to || cmd.to.zone !== 'bench') return fail('新船员要先进候场舱');
        const cost = CFG.BUY;
        if (p.gold < cost) return fail('金币不足，招募需要 ' + cost + ' 金');
        const same = owned(p, u.crew), full = B.countEmpty(p.bench) === 0;
        if (full && same.length < 2) return fail('候场舱已满');   /* 满舱只在买后能合成时允许 */
        p.gold -= cost; p.shop[cmd.shop] = null;
        ev.push({ type: 'bought', p: p.id, uid: u.uid, crew: u.crew, cost, gold: p.gold });
        if (full) merge(s, p, same.slice(0, 2).concat([{ zone: null, idx: -1, u }]), ev);
        else { B.insertAt(p.bench, STD.clamp(cmd.to.idx | 0, 0, CFG.BENCH - 1), u); checkMerge(s, p, u.crew, ev); }
        const cur = full ? null : (locate(p, u.uid) ? u : null);
        recruitFx(s, p, cur || u, 'buy', ev);
        return done();
      }
      case 'sell': {
        const f = cmd.from;
        if (!f || !zones[f.zone]) return fail('只能出售甲板或候场舱里的船员');
        const u = zones[f.zone][f.idx];
        if (!u) return fail('这个槽位是空的');
        zones[f.zone][f.idx] = null;
        recruitFx(s, p, u, 'sell', ev);
        const gain = CFG.SELL + (hero(p).sellBonus || 0);
        p.gold += gain; giveBack(s, u);
        ev.push({ type: 'sold', p: p.id, uid: u.uid, crew: u.crew, gain, gold: p.gold });
        return done();
      }
      case 'move': {
        if (!cmd.from || !cmd.to) return fail('缺少起点或落点');
        if (cmd.from.zone === 'shop') return exec(s, { type: 'buy', p: cmd.p, shop: cmd.from.idx, to: cmd.to });
        if (cmd.to.zone === 'shop') return exec(s, { type: 'sell', p: cmd.p, from: cmd.from });
        if (!zones[cmd.from.zone] || !zones[cmd.to.zone]) return fail('这里不能停靠');
        const r = B.move(zones, cmd.from, cmd.to);
        if (!r.ok) return fail(r.reason);
        if (!r.noop) ev.push({ type: 'moved', p: p.id, from: cmd.from, to: cmd.to, swapped: !!r.swapped });
        return done();
      }
      case 'refresh': {
        const free = hero(p).freeRefresh && !p.used.refresh, cost = free ? 0 : CFG.REFRESH;
        if (p.gold < cost) return fail('金币不足，刷新需要 ' + cost + ' 金');
        p.gold -= cost; p.used.refresh = true; p.frozen = false;     /* 手动刷新解除冻结 */
        restock(s, p, false);
        ev.push({ type: 'refreshed', p: p.id, cost, gold: p.gold });
        return done();
      }
      case 'freeze': {
        p.frozen = !p.frozen;
        ev.push({ type: 'frozen', p: p.id, on: p.frozen });
        return done();
      }
      case 'upgrade': {
        if (p.tier >= CFG.MAX_TIER) return fail('船坞已是最高等级');
        if (p.gold < p.upCost) return fail('金币不足，升级需要 ' + p.upCost + ' 金');
        const cost = p.upCost;
        p.gold -= cost; p.tier++;
        p.upCost = p.tier < CFG.MAX_TIER ? Math.max(1, CFG.UP_BASE[p.tier - 1] - (hero(p).upDiscount || 0)) : 0;   /* 升级后折扣重置；下次补货才用新等级 */
        ev.push({ type: 'upgraded', p: p.id, tier: p.tier, cost, gold: p.gold });
        return done();
      }
      case 'route': {
        if (!s.routes || !STD.Routes) return fail('本局未开启潮汐航线');
        const r = STD.Routes.choose(s, p, cmd.route); if (!r.ok) return fail(r.reason);
        ev.push({ type: 'route', p: p.id, route: cmd.route, left: p.routeLeft });
        return done();
      }
      default: return fail('未知命令');
    }
  }

  function apply(state, cmd) {
    const s = STD.clone(state), r = exec(s, cmd);
    return r.ok ? { ok: true, state: s, events: r.events } : { ok: false, reason: r.reason, state, events: [] };
  }

  /* 不变量检查：库存守恒、无负数、无超员 */
  function check(s) {
    const bad = [], held = {};
    Object.keys(s.pool).forEach((id) => { held[id] = 0; if (s.pool[id] < 0) bad.push('库存为负：' + id); });
    s.players.forEach((p) => {
      if (p.deck.length !== CFG.DECK || p.bench.length !== CFG.BENCH) bad.push('槽位数错误：' + p.name);
      if (p.alive && p.shop.length > slotsFor(p.tier)) bad.push('商店超员：' + p.name);
      if (p.gold < 0) bad.push('金币为负：' + p.name);
      const seen = {}, plain = {};
      [p.shop, p.deck, p.bench].forEach((arr, zi) => arr.forEach((u) => {
        if (!u) return;
        if (seen[u.uid]) bad.push('单位重复：' + u.uid); seen[u.uid] = 1;
        if (held[u.crew] == null) bad.push('未知船员：' + u.crew); else held[u.crew] += copies(u);
        if (zi > 0 && !u.elite) { plain[u.crew] = (plain[u.crew] || 0) + 1; if (plain[u.crew] === 3) bad.push('未合成的三连：' + p.name + ' ' + u.crew); }
      }));
    });
    Object.keys(s.pool).forEach((id) => { const want = CFG.STOCK[STD.CREW[id].tier - 1]; if (s.pool[id] + held[id] !== want) bad.push('库存不守恒：' + id + ' ' + s.pool[id] + '+' + held[id] + '≠' + want); });
    return bad;
  }
  const digest = (s) => STD.Combat.fnv(JSON.stringify(s));

  STD.Rules = { VERSION, CFG, create, reseed, exec, apply, check, digest, goldFor, slotsFor, refreshUnit, mkUnit, sideOf, owned, locate };
})(typeof window !== 'undefined' ? window : globalThis);
