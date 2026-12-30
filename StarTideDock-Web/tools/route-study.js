/* 航线选择对比：三份「选择存档」（第 3、6、9 轮公开航线的时刻）× 三种选择 × 500 个种子。
   用法：node tools/route-study.js [--seeds 500] [--base] [--out docs/balance/route-study.json] [--write-saves]
   做法：读入同一份存档，换一个种子（之后的商店、配对、战斗、电脑决策都跟着变），让玩家席位选定某条航线，
        其余操作由「稳健」打法代管，一直打到终局。同一个种子下三种选择面对的是同一条时间线，只差航线本身。
   指标：选定后三场战斗的胜场数与耐久损失、最终名次、前四率。 */
const fs = require('fs'), path = require('path');
const H = require('./lib/headless'), M = require('./lib/midgame');
function arg(name, def) { const i = process.argv.indexOf('--' + name); return i < 0 ? def : (process.argv[i + 1] && process.argv[i + 1].indexOf('--') !== 0 ? process.argv[i + 1] : true); }
const SAVES = [{ id: 'r3', seed: 'choice-a', round: 3 }, { id: 'r6', seed: 'choice-b', round: 6 }, { id: 'r9', seed: 'choice-c', round: 9 }];

function study(o) {
  const STD = H.load({ base: !!o.base }), R = STD.Rules, IDS = STD.Routes.IDS, out = { rules: R.VERSION, seeds: o.seeds, base: !!o.base, saves: [] };
  SAVES.forEach((sv) => {
    /* 找到玩家在该轮仍存活的种子 */
    let made = null, seed = sv.seed;
    for (let k = 0; k < 20 && !made; k++) { seed = sv.seed + (k ? '-' + k : ''); made = M.make(STD, { seed, stopAt: sv.round, routes: true }); }
    if (!made) throw new Error('找不到可用的选择存档 ' + sv.id);
    if (o.writeSaves) fs.writeFileSync(path.join(H.root, 'saves', 'route-choice-' + sv.id + '.json'), made.text);
    const base = JSON.stringify(made.s), rec = { id: sv.id, seed, round: sv.round, line: made.line, deck: made.s.players[0].deck.map((u) => (u ? STD.defOf(u.crew).name + ' ' + u.atk + '/' + u.hp : null)), choices: {} };
    IDS.forEach((rid) => { rec.choices[rid] = { n: 0, wins3: 0, lost3: 0, place: 0, top4: 0, first: 0, fired: 0, w: [], l: [], p: [] }; });
    for (let i = 0; i < o.seeds; i++) {
      IDS.forEach((rid) => {
        const s = R.reseed(JSON.parse(base), 'study|' + sv.id + '|' + i), c = rec.choices[rid];
        let fights = 0, wins = 0, hp0 = s.players[0].hp, lost = 0, guard = 0, first = true;
        while (s.phase !== 'over' && guard++ < 60) {
          const me = s.players[0];
          if (me.alive) {
            /* 玩家席位：稳健打法代管，但航线由研究指定（第一次选 rid，之后的公开轮沿用同一条） */
            STD.Bots.play(s, 0, (cmd) => (cmd.type === 'route' ? { ok: true } : R.exec(s, cmd)), 'steady');
            if (s.routeOffer && s.routeOffer[0]) R.exec(s, { type: 'route', p: 0, route: rid });
          }
          STD.Bots.playAll(s, (cmd) => R.exec(s, cmd), 0);
          const r = R.exec(s, { type: 'sail' });
          if (fights < 3) {
            const b = r.events.find((e) => e.type === 'battle' && (e.a === 0 || e.b === 0));
            if (b) { const sd = b.a === 0 ? 0 : 1; fights++; if (b.winner === sd) wins++; else if (b.winner >= 0) lost += b.damage; c.fired += b.events.filter((x) => x.t === 'route' && x.kind !== 'begin' && x.side === sd).length; }
            else if (!me.alive) fights = 3;
          }
          if (s.phase === 'combat') R.exec(s, { type: 'next' });
          first = false;
        }
        const p = s.players[0];
        c.n++; c.wins3 += wins; c.lost3 += lost; c.place += p.place; if (p.place <= 4) c.top4++; if (p.place === 1) c.first++;
        c.w.push(wins); c.l.push(lost); c.p.push(p.place);
      });
    }
    /* 汇总与成对差值（同一种子下相减），附标准误 */
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, r3 = (x) => Math.round(x * 1000) / 1000;
    const se = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / (a.length - 1) / a.length); };
    const sum = {};
    IDS.forEach((rid) => { const c = rec.choices[rid]; sum[rid] = { n: c.n, wins3: r3(c.wins3 / c.n), lost3: r3(c.lost3 / c.n), place: r3(c.place / c.n), top4: r3(c.top4 / c.n), first: r3(c.first / c.n), firedPerGame3: r3(c.fired / c.n) }; });
    const pairs = {};
    for (let a = 0; a < IDS.length; a++) for (let b = a + 1; b < IDS.length; b++) {
      const A = rec.choices[IDS[a]], B = rec.choices[IDS[b]], dw = A.w.map((x, i) => x - B.w[i]), dl = A.l.map((x, i) => x - B.l[i]), dp = A.p.map((x, i) => x - B.p[i]);
      pairs[IDS[a] + ' − ' + IDS[b]] = { wins3: r3(mean(dw)), wins3Se: r3(se(dw)), lost3: r3(mean(dl)), lost3Se: r3(se(dl)), place: r3(mean(dp)), placeSe: r3(se(dp)) };
    }
    rec.choices = sum; rec.pairs = pairs; out.saves.push(rec);
  });
  return out;
}

if (require.main === module) {
  const o = { seeds: +arg('seeds', 500), base: !!arg('base', false), writeSaves: !!arg('write-saves', false) };
  const t0 = Date.now(), res = study(o); res.ms = Date.now() - t0;
  const f = arg('out', null); if (f && f !== true) { fs.mkdirSync(path.dirname(path.resolve(H.root, f)), { recursive: true }); fs.writeFileSync(path.resolve(H.root, f), JSON.stringify(res, null, 1)); }
  console.log(`航线选择对比｜规则 ${res.rules}｜${res.base ? '初值' : '平衡表'}｜每份存档 ${res.seeds} 个种子 × 3 种选择｜${(res.ms / 1000).toFixed(1)} s`);
  res.saves.forEach((sv) => {
    console.log(`\n[${sv.id}] ${sv.line}`);
    Object.keys(sv.choices).forEach((k) => { const c = sv.choices[k]; console.log(`  ${k.padEnd(9)} 三场胜 ${c.wins3}  三场掉耐久 ${c.lost3}  最终名次 ${c.place}  前四 ${(c.top4 * 100).toFixed(1)}%  夺冠 ${(c.first * 100).toFixed(1)}%  三场触发 ${c.firedPerGame3}`); });
    Object.keys(sv.pairs).forEach((k) => { const p = sv.pairs[k]; console.log(`  差值 ${k}：胜场 ${p.wins3}±${p.wins3Se}  掉耐久 ${p.lost3}±${p.lost3Se}  名次 ${p.place}±${p.placeSe}`); });
  });
}
module.exports = { study, SAVES };
