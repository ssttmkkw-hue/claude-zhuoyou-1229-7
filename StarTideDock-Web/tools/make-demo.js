/* 生成中盘演示存档：node tools/make-demo.js [种子] [轮次]
   产出 saves/demo-midgame.json（可在「导入存档」里选择）与 saves/demo.js（标题页「载入演示存档」直接使用）。
   玩家席位由「稳健」打法代管到指定轮次的招募阶段开头，之后交给真人。 */
const fs = require('fs'), path = require('path');
const H = require('./lib/headless');
const STD = H.load(), R = STD.Rules;
const seed = process.argv[2] || 'demo-c', stopAt = +(process.argv[3] || 8);
const hero = H.offersFor(STD, seed)[0], opt = H.fullOpt(STD, seed, hero);
const s = R.create(opt), log = [{ type: 'start' }];
const exec = (c) => { const r = R.exec(s, c); if (r.ok) log.push(c); return r; };
R.exec(s, { type: 'start' });
const seen = {}; let report = null, reportRound = 0, others = [];
const unitName = (u) => (u.elite ? '精英' : '') + STD.defOf(u.crew).name;
while (s.phase !== 'over' && s.round < stopAt) {
  STD.Bots.play(s, 0, exec, 'steady');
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
if (s.phase !== 'recruit' || !me.alive) { console.error('这个种子在第 ' + stopAt + ' 轮前玩家已出局或对局已结束，请换一个种子'); process.exit(1); }
const data = { rules: R.VERSION, mode: 'full', stage: 'recruit', me: 0, G: s, digest: R.digest(s), opt, log, meta: { seen, report, reportRound, others } };
const text = STD.Save.pack(data, 1, Date.UTC(2026, 11, 30));
const back = STD.Save.unpack(text);
if (!back.ok) { console.error('自检失败：' + back.reason); process.exit(1); }
fs.mkdirSync(path.join(H.root, 'saves'), { recursive: true });
fs.writeFileSync(path.join(H.root, 'saves', 'demo-midgame.json'), text);
fs.writeFileSync(path.join(H.root, 'saves', 'demo.js'), '/* 中盘演示存档（tools/make-demo.js 生成，勿手改）。与 saves/demo-midgame.json 内容相同。 */\n(function (g) { g.STD.DEMO_SAVE = ' + JSON.stringify(text) + '; })(window);\n');
console.log('已生成：种子 ' + seed + '，第 ' + s.round + ' 轮招募，船长 ' + STD.HEROES[hero].name + '，船体 ' + me.hp + '，' + me.tier + ' 级船坞，金币 ' + me.gold
  + '，甲板 ' + me.deck.filter(Boolean).map(unitName).join('、') + '；存活 ' + s.players.filter((p) => p.alive).length + ' 人；' + (text.length / 1024).toFixed(1) + ' KB，规则 ' + R.VERSION);
