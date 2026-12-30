/* 整局模拟：八名电脑船长打完若干局，统计船员、体系、船长、打法与航线的数据。
   用法：node tools/sim.js [--games 1000] [--seed sim] [--routes] [--base] [--out docs/balance/xxx.json] [--quiet]
     --routes  打开潮汐航线      --base  忽略 js/data/balance.js 的覆盖（平衡前的初值）
   指标说明：
     在场胜率  这名船员开战时在甲板上的那些战斗里，所在一方的胜率（平局算半场）。同级之间比较才有意义。
     招募次数  被电脑买下的次数（电脑的估值带偏好，只能当参考）。
     终盘名次  终局或出局时甲板上有这名船员的席位的平均名次。 */
const fs = require('fs'), path = require('path');
const H = require('./lib/headless.js');
function arg(name, def) { const i = process.argv.indexOf('--' + name); return i < 0 ? def : (process.argv[i + 1] && process.argv[i + 1].indexOf('--') !== 0 ? process.argv[i + 1] : true); }

function run(o) {
  const STD = H.load({ base: !!o.base, balance: o.balance }), R = STD.Rules;
  const crew = {}, heroes = {}, styles = {}, kits = {}, routes = {}, matchup = {}, firstOut = {};
  Object.keys(STD.CREW).forEach((id) => { crew[id] = { bought: 0, fights: 0, wins: 0, finalN: 0, finalPlace: 0 }; });
  const acc = (m, k) => (m[k] = m[k] || { n: 0, place: 0, top4: 0, first: 0 });
  const g = { games: 0, rounds: 0, minR: 99, maxR: 0, battles: 0, draws: 0, capped: 0, anomalies: 0, attacks: 0, damage: 0, bad: 0, invariant: 0, capRounds: 0, routeFired: 0, ms: 0, byRound: {} };
  const kitOf = (deck) => { const c = {}; let n = 0; deck.forEach((u) => { if (u) { n++; const k = STD.CREW[u.crew] ? STD.CREW[u.crew].kit : 'summon'; c[k] = (c[k] || 0) + 1; } }); let best = 'mixed'; ['shield', 'summon', 'tempo'].forEach((k) => { if ((c[k] || 0) >= 3 && (best === 'mixed' || c[k] > c[best])) best = k; }); return n ? best : 'empty'; };
  const t0 = Date.now();
  for (let i = 0; i < o.games; i++) {
    const seed = o.seed + '-' + i, rng = STD.Rng.create(seed + '|sim');
    const players = Array.from({ length: 8 }, (_, k) => ({ name: 'P' + k, human: k === 0, ai: H.STYLES[(k + i) % 3], hero: STD.HERO_IDS[rng.int(STD.HERO_IDS.length)] }));
    const s = R.create({ seed, players, routes: !!o.routes }); R.exec(s, { type: 'start' });
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 60) {
      STD.Bots.playAll(s, (c) => { const r = R.exec(s, c); if (r.ok) { if (c.type === 'buy') { /* 见下方 bought 事件 */ } } else g.bad++; (r.events || []).forEach((e) => { if (e.type === 'bought' && crew[e.crew]) crew[e.crew].bought++; }); return r; }, -1);
      const decks = s.players.map((p) => p.deck.filter(Boolean).map((u) => u.crew)), kitsNow = s.players.map((p) => kitOf(p.deck)), rt = s.players.map((p) => p.route);
      const r = R.exec(s, { type: 'sail' });
      (r.events || []).forEach((e) => {
        if (e.type !== 'battle') return;
        g.battles++; g.attacks += e.attacks; if (e.winner < 0) g.draws++; else g.damage += e.damage; if (e.anomaly) g.anomalies++;
        const end = e.events[e.events.length - 1]; if (end.capped) g.capped++;
        const br = (g.byRound[s.round] = g.byRound[s.round] || { n: 0, dmg: 0, atk: 0 }); br.n++; br.dmg += e.winner < 0 ? 0 : e.damage; br.atk += e.attacks;
        [[e.a, 0], [e.b, 1]].forEach(([pid, sd]) => {
          if (pid == null) return;
          const w = e.winner === sd ? 1 : e.winner < 0 ? 0.5 : 0;
          decks[pid].forEach((id) => { if (crew[id]) { crew[id].fights++; crew[id].wins += w; } });
          const k = (kits[kitsNow[pid]] = kits[kitsNow[pid]] || { fights: 0, wins: 0 }); k.fights++; k.wins += w;
          if (o.routes && rt[pid]) {
            const q = (routes[rt[pid]] = routes[rt[pid]] || { fights: 0, wins: 0, fired: 0, picks: 0 }); q.fights++; q.wins += w;
            q.fired += e.events.filter((x) => x.t === 'route' && x.kind !== 'begin' && x.side === sd).length;
            const op = sd === 0 ? e.b : e.a, or = op == null ? 'ghost' : (rt[op] || 'none'), key = rt[pid] + ' vs ' + or;
            const m = (matchup[key] = matchup[key] || { fights: 0, wins: 0 }); m.fights++; m.wins += w;
          }
        });
        g.routeFired += e.events.filter((x) => x.t === 'route' && x.kind !== 'begin').length;
      });
      const inv = R.check(s); if (inv.length) g.invariant++;
      if (s.phase === 'combat') R.exec(s, { type: 'next' });
    }
    if (s.phase !== 'over') { g.bad++; continue; }
    g.games++; g.rounds += s.round; g.minR = Math.min(g.minR, s.round); g.maxR = Math.max(g.maxR, s.round); if (s.round >= R.CFG.ROUND_CAP) g.capRounds++;
    s.players.forEach((p) => {
      [acc(heroes, p.hero), acc(styles, p.ai)].forEach((a) => { a.n++; a.place += p.place; if (p.place <= 4) a.top4++; if (p.place === 1) a.first++; });
      p.deck.forEach((u) => { if (u && crew[u.crew]) { crew[u.crew].finalN++; crew[u.crew].finalPlace += p.place; } });
      const fk = acc(firstOut, kitOf(p.deck)); fk.n++; fk.place += p.place; if (p.place <= 4) fk.top4++; if (p.place === 1) fk.first++;
    });
  }
  g.ms = Date.now() - t0;
  const r2 = (x) => Math.round(x * 1000) / 1000;
  const fin = (m) => { const out = {}; Object.keys(m).sort().forEach((k) => { const a = m[k]; out[k] = { n: a.n, place: r2(a.place / a.n), top4: r2(a.top4 / a.n), first: r2(a.first / a.n) }; }); return out; };
  const crewOut = {};
  Object.keys(crew).forEach((id) => { const c = crew[id], d = STD.CREW[id]; crewOut[id] = { name: d.name, tier: d.tier, kit: d.kit, atk: d.atk, hp: d.hp, bought: c.bought, fights: c.fights, win: c.fights ? r2(c.wins / c.fights) : null, finalN: c.finalN, finalPlace: c.finalN ? r2(c.finalPlace / c.finalN) : null }; });
  const wr = (m) => { const out = {}; Object.keys(m).sort().forEach((k) => { out[k] = Object.assign({}, m[k], { win: r2(m[k].wins / m[k].fights) }); if (m[k].fired != null) out[k].firedPerFight = r2(m[k].fired / m[k].fights); delete out[k].wins; }); return out; };
  const byRound = {}; Object.keys(g.byRound).forEach((k) => { const b = g.byRound[k]; byRound[k] = { battles: b.n, dmg: r2(b.dmg / b.n), attacks: r2(b.atk / b.n) }; });
  return {
    label: o.label || '', rules: R.VERSION, seed: o.seed, games: g.games, asked: o.games, routes: !!o.routes, base: !!o.base, ms: g.ms,
    summary: { avgRounds: r2(g.rounds / g.games), minRounds: g.minR, maxRounds: g.maxR, reachedCap: g.capRounds, battles: g.battles, drawRate: r2(g.draws / g.battles), avgAttacks: r2(g.attacks / g.battles), avgDamage: r2(g.damage / Math.max(1, g.battles - g.draws)), capped: g.capped, anomalies: g.anomalies, rejectedCommands: g.bad, invariantBreaks: g.invariant, routeFired: g.routeFired },
    crew: crewOut, heroes: fin(heroes), styles: fin(styles), kitsInBattle: wr(kits), kitsFinal: fin(firstOut), routeStats: wr(routes), matchup: wr(matchup), byRound
  };
}

/* 同级内的在场胜率离散度：越小越平 */
function spread(res) {
  const out = {};
  [1, 2, 3, 4, 5].forEach((t) => { const ws = Object.values(res.crew).filter((c) => c.tier === t && c.fights > 200).map((c) => c.win); if (!ws.length) return; out[t] = { min: Math.min(...ws), max: Math.max(...ws), gap: Math.round((Math.max(...ws) - Math.min(...ws)) * 1000) / 1000 }; });
  return out;
}

if (require.main === module) {
  const o = { games: +arg('games', 1000), seed: String(arg('seed', 'sim')), routes: !!arg('routes', false), base: !!arg('base', false), label: String(arg('label', '')) };
  const res = run(o); res.tierSpread = spread(res);
  const out = arg('out', null);
  if (out && out !== true) { const f = path.resolve(H.root, out); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(res, null, 1)); }
  const S = res.summary, pc = (x) => (x * 100).toFixed(1) + '%';
  console.log(`${res.games}/${res.asked} 局打完｜规则 ${res.rules}｜航线 ${res.routes ? '开' : '关'}｜${res.base ? '初值' : '平衡表'}｜${(res.ms / 1000).toFixed(1)} s`);
  console.log(`平均 ${S.avgRounds} 轮（${S.minRounds}–${S.maxRounds}），打满上限 ${S.reachedCap} 局；${S.battles} 场战斗，平局 ${pc(S.drawRate)}，平均 ${S.avgAttacks} 次攻击，胜方平均造成 ${S.avgDamage}；触顶 ${S.capped}，异常 ${S.anomalies}，被拒命令 ${S.rejectedCommands}，不变量破坏 ${S.invariantBreaks}`);
  if (!arg('quiet', false)) {
    console.log('船长：' + Object.keys(res.heroes).map((k) => `${k} ${res.heroes[k].place}`).join('  '));
    console.log('打法：' + Object.keys(res.styles).map((k) => `${k} ${res.styles[k].place}`).join('  '));
    console.log('体系在场胜率：' + Object.keys(res.kitsInBattle).map((k) => `${k} ${pc(res.kitsInBattle[k].win)}(${res.kitsInBattle[k].fights})`).join('  '));
    if (res.routes) console.log('航线：' + Object.keys(res.routeStats).map((k) => `${k} 胜率 ${pc(res.routeStats[k].win)} 场均触发 ${res.routeStats[k].firedPerFight}（${res.routeStats[k].fights} 场）`).join('  '));
    [1, 2, 3, 4, 5].forEach((t) => console.log(`${t} 级：` + Object.keys(res.crew).filter((id) => res.crew[id].tier === t).sort((a, b) => res.crew[b].win - res.crew[a].win).map((id) => `${res.crew[id].name} ${pc(res.crew[id].win || 0)}/${res.crew[id].bought}`).join('  ')));
    console.log('同级胜率差：' + JSON.stringify(res.tierSpread));
  }
}
module.exports = { run, spread };
