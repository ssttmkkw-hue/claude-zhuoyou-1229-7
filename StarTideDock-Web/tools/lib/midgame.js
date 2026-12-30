/* 把一局打到指定轮次的招募阶段开头，并打包成存档。玩家席位（0 号）由指定打法代管。
   make(STD, { seed, stopAt, routes, style, hero }) → { data, text, s, line } 或 null（玩家在那之前已出局）。 */
const H = require('./headless');
function make(STD, o) {
  const R = STD.Rules, seed = o.seed, stopAt = o.stopAt, style = o.style || 'steady';
  const hero = o.hero || H.offersFor(STD, seed)[0], opt = H.fullOpt(STD, seed, hero, !!o.routes);
  const s = R.create(opt), log = [{ type: 'start' }];
  const exec = (c) => { const r = R.exec(s, c); if (r.ok) log.push(c); return r; };
  R.exec(s, { type: 'start' });
  const seen = {}; let report = null, reportRound = 0, others = [];
  const unitName = (u) => (u.elite ? '精英' : '') + STD.defOf(u.crew).name;
  while (s.phase !== 'over' && s.round < stopAt) {
    STD.Bots.play(s, 0, exec, style);
    STD.Bots.playAll(s, exec, 0);
    const round = s.round, r = exec({ type: 'sail' });
    r.events.forEach((e) => {
      if (e.type !== 'battle') return;
      [e.a, e.b].forEach((pid, side) => { if (pid != null && pid !== 0) seen[pid] = { round, names: e.events[0].sides[side].units.filter(Boolean).map(unitName) }; });
    });
    const b = r.events.find((e) => e.type === 'battle' && (e.a === 0 || e.b === 0));
    if (b) { report = STD.Report.build(b, b.a === 0 ? 0 : 1); reportRound = round; }
    others = r.events.filter((e) => e.type === 'battle' && e !== b).map((e) => e.names[0] + (e.winner === 0 ? ' 胜 ' : e.winner === 1 ? ' 负 ' : ' 平 ') + e.names[1] + (e.damage ? '（−' + e.damage + '）' : ''));
    if (s.phase === 'combat') exec({ type: 'next' });
  }
  const me = s.players[0];
  if (s.phase !== 'recruit' || !me.alive || s.round !== stopAt) return null;
  const data = { rules: R.VERSION, mode: 'full', stage: 'recruit', me: 0, G: s, digest: R.digest(s), opt, log, meta: { seen, report, reportRound, others } };
  const text = STD.Save.pack(data, 1, Date.UTC(2026, 11, 30));
  const back = STD.Save.unpack(text);
  if (!back.ok) throw new Error('存档自检失败：' + back.reason);
  const line = '种子 ' + seed + '，第 ' + s.round + ' 轮招募，船长 ' + STD.HEROES[hero].name + '，船体 ' + me.hp + '，' + me.tier + ' 级船坞，金币 ' + me.gold
    + '，甲板 ' + me.deck.map((u, i) => (u ? (i + 1) + ' ' + unitName(u) : null)).filter(Boolean).join('、') + '；存活 ' + s.players.filter((p) => p.alive).length + ' 人'
    + (s.routes ? '；航线' + (s.routeOffer ? '本轮可选' : me.route ? '「' + STD.Routes.DEFS[me.route].name + '」还剩 ' + me.routeLeft + ' 场' : '未选') : '') + '；' + (text.length / 1024).toFixed(1) + ' KB，规则 ' + R.VERSION;
  return { data, text, s, line };
}
module.exports = { make };
