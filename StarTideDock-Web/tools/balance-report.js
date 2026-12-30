/* 由模拟数据生成 docs/balance.md 里的表格部分：node tools/balance-report.js
   读取 docs/balance/{before,after}-routes-{off,on}.json 与 route-study.json（先跑 tools/sim.js 与 tools/route-study.js）。
   文档开头的说明与结论写在 docs/balance-notes.md，由本脚本原样拼到表格之前。 */
const fs = require('fs'), path = require('path');
const H = require('./lib/headless.js');
const dir = path.join(H.root, 'docs', 'balance'), rd = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const B = { off: rd('before-routes-off.json'), on: rd('before-routes-on.json') }, A = { off: rd('after-routes-off.json'), on: rd('after-routes-on.json') }, RS = rd('route-study.json');
const base = H.load({ base: true }), now = H.load();
const pc = (x) => (x == null ? '—' : (x * 100).toFixed(1) + '%'), sg = (x) => (x > 0 ? '+' : '') + x.toFixed(1);
const KIT = { shield: '陶甲', summon: '召唤', tempo: '攻序', common: '通用', mixed: '混编', empty: '空甲板' };
const HERO = (id) => now.HEROES[id].name, ST = { steady: '稳健', rush: '抢攻', focus: '专精' }, RN = (id) => (now.Routes.DEFS[id] ? now.Routes.DEFS[id].name : id === 'ghost' ? '残影' : id === 'none' ? '没有航线' : id);
let md = '';
const tbl = (head, rows) => { md += '| ' + head.join(' | ') + ' |\n|' + head.map(() => ' --- ').join('|') + '|\n' + rows.map((r) => '| ' + r.join(' | ') + ' |').join('\n') + '\n\n'; };
const fxText = (STD, c) => (c.fx || []).map((f) => STD.TIMING[f.on] + '：' + [f.do, f.who, f.token, f.n != null ? 'n=' + f.n : null, f.atk != null ? '+' + f.atk + '/+' + (f.hp || 0) : null, f.key, f.limit ? '上限 ' + f.limit : null].filter(Boolean).join(' ')).join('；') || '—';

md += '## 一、整体数据（各 1000 局八人整局，种子前缀 bal）\n\n';
tbl(['指标', '平衡前·航线关', '平衡后·航线关', '平衡前·航线开', '平衡后·航线开'], [
  ['打完的局数', B.off.games, A.off.games, B.on.games, A.on.games],
  ['平均轮数（最短–最长）', ...[B.off, A.off, B.on, A.on].map((r) => r.summary.avgRounds.toFixed(2) + '（' + r.summary.minRounds + '–' + r.summary.maxRounds + '）')],
  ['战斗场数', ...[B.off, A.off, B.on, A.on].map((r) => r.summary.battles)],
  ['平局率', ...[B.off, A.off, B.on, A.on].map((r) => pc(r.summary.drawRate))],
  ['场均攻击次数', ...[B.off, A.off, B.on, A.on].map((r) => r.summary.avgAttacks.toFixed(2))],
  ['胜方场均造成耐久损失', ...[B.off, A.off, B.on, A.on].map((r) => r.summary.avgDamage.toFixed(2))],
  ['触顶判平 / 异常 / 被拒命令 / 不变量破坏', ...[B.off, A.off, B.on, A.on].map((r) => [r.summary.capped, r.summary.anomalies, r.summary.rejectedCommands, r.summary.invariantBreaks].join(' / '))],
  ['航线触发总次数', '—', '—', B.on.summary.routeFired, A.on.summary.routeFired]
]);

md += '## 二、同级船员的在场胜率差（最高 − 最低，越小越平）\n\n';
tbl(['等级', '平衡前·航线关', '平衡后·航线关', '平衡前·航线开', '平衡后·航线开'], [1, 2, 3, 4, 5].map((t) => [t + ' 级', ...[B.off, A.off, B.on, A.on].map((r) => { const s = r.tierSpread[t]; return pc(s.gap) + '（' + pc(s.min) + '–' + pc(s.max) + '）'; })]));

md += '## 三、体系（开战时甲板上同体系 ≥3 人即归入该体系，否则算混编）\n\n';
tbl(['体系', '在场胜率 前→后（航线关）', '出场次数 前→后', '在场胜率 前→后（航线开）'], ['shield', 'summon', 'tempo', 'mixed'].map((k) => [KIT[k], pc(B.off.kitsInBattle[k].win) + ' → ' + pc(A.off.kitsInBattle[k].win), B.off.kitsInBattle[k].fights + ' → ' + A.off.kitsInBattle[k].fights, pc(B.on.kitsInBattle[k].win) + ' → ' + pc(A.on.kitsInBattle[k].win)]));

md += '## 四、船长（平均名次，4.5 为中位；航线关）\n\n';
tbl(['船长', '被动', '平衡前', '平衡后', '前四率（后）', '夺冠率（后）', '样本（后）'], now.HERO_IDS.map((id) => [HERO(id), now.HEROES[id].text, B.off.heroes[id].place.toFixed(2), A.off.heroes[id].place.toFixed(2), pc(A.off.heroes[id].top4), pc(A.off.heroes[id].first), A.off.heroes[id].n]));
md += '## 五、电脑打法（平均名次；航线关）\n\n';
tbl(['打法', '平衡前', '平衡后', '前四率（后）'], Object.keys(ST).map((k) => [ST[k], B.off.styles[k].place.toFixed(2), A.off.styles[k].place.toFixed(2), pc(A.off.styles[k].top4)]));

md += '## 六、潮汐航线\n\n### 6.1 整局模拟里的表现（航线开，1000 局）\n\n电脑选哪条带有打法偏好（稳健偏雾港、抢攻偏顺风、专精偏回流），所以这里的胜率混进了打法强弱，只能看个大概；干净的对比见 6.2。\n\n';
tbl(['航线', '带着它打的场数（后）', '胜率 前→后', '场均触发 前→后'], now.Routes.IDS.map((id) => [RN(id), A.on.routeStats[id].fights, pc(B.on.routeStats[id].win) + ' → ' + pc(A.on.routeStats[id].win), B.on.routeStats[id].firedPerFight.toFixed(2) + ' → ' + A.on.routeStats[id].firedPerFight.toFixed(2)]));
tbl(['对阵（我方 vs 对方）', '场数', '我方胜率（平衡后）'], Object.keys(A.on.matchup).filter((k) => A.on.matchup[k].fights >= 200).map((k) => [k.split(' vs ').map(RN).join(' vs '), A.on.matchup[k].fights, pc(A.on.matchup[k].win)]));
md += '### 6.2 三份选择存档 × 三种选择 × ' + RS.seeds + ' 个种子（平衡后）\n\n同一份存档、同一个种子，只改玩家席位选的航线，其余操作都由「稳健」打法代管到终局。「三场」指选定后生效的那三场战斗。\n\n';
RS.saves.forEach((sv) => {
  md += '**存档 `saves/route-choice-' + sv.id + '.json`**：' + sv.line.replace(/；[\d.]+ KB.*$/, '') + '\n\n';
  tbl(['选择', '三场胜场', '三场掉耐久', '三场触发次数', '最终名次', '前四率', '夺冠率'], Object.keys(sv.choices).map((k) => { const c = sv.choices[k]; return [RN(k), c.wins3.toFixed(2), c.lost3.toFixed(2), c.firedPerGame3.toFixed(2), c.place.toFixed(2), pc(c.top4), pc(c.first)]; }));
  tbl(['成对差值（同种子相减）', '三场胜场', '三场掉耐久', '最终名次'], Object.keys(sv.pairs).map((k) => { const p = sv.pairs[k]; return [k.split(' − ').map(RN).join(' − '), p.wins3.toFixed(2) + ' ± ' + p.wins3Se.toFixed(2), p.lost3.toFixed(2) + ' ± ' + p.lost3Se.toFixed(2), p.place.toFixed(2) + ' ± ' + p.placeSe.toFixed(2)]; }));
});

md += '## 七、平衡表改动一览（`js/data/balance.js`）\n\n只列出被改过的条目。「在场胜率」取航线关的 1000 局。\n\n';
const changed = Object.keys(now.BALANCE.crew);
tbl(['船员', '等级·体系', '身材 前→后', '效果数值 前→后', '在场胜率 前→后', '招募次数 前→后'], changed.sort((a, b) => now.CREW[a].tier - now.CREW[b].tier).map((id) => {
  const b = base.CREW[id], a = now.CREW[id], fb = fxText(base, b), fa = fxText(now, a);
  return [a.name, a.tier + ' 级·' + KIT[a.kit], b.atk + '/' + b.hp + (b.atk !== a.atk || b.hp !== a.hp ? ' → ' + a.atk + '/' + a.hp : '（不变）'), fb === fa ? '（不变）' : fb + ' → ' + fa, pc(B.off.crew[id].win) + ' → ' + pc(A.off.crew[id].win), B.off.crew[id].bought + ' → ' + A.off.crew[id].bought];
}));
Object.keys(now.BALANCE.heroes || {}).forEach((id) => { md += '- 船长「' + HERO(id) + '」：' + base.HEROES[id].text + ' → ' + now.HEROES[id].text + '（平均名次 ' + B.off.heroes[id].place.toFixed(2) + ' → ' + A.off.heroes[id].place.toFixed(2) + '）\n'; });
md += '\n';

md += '## 八、45 名船员一览（平衡后的数值）\n\n每条记录：定位、克制关系、触发时点、数值、美术路径。数据源是 `js/data/crew.js` + `js/data/balance.js`。\n\n';
[1, 2, 3, 4, 5].forEach((t) => {
  md += '### ' + t + ' 级\n\n';
  tbl(['船员', '体系', '攻/体', '关键词', '触发时点与数值', '定位', '克制关系', '在场胜率', '美术'], Object.values(now.CREW).filter((c) => c.tier === t).map((c) => [
    c.name + '<br>`' + c.id + '`', KIT[c.kit], c.atk + '/' + c.hp, ['guard', 'shield', 'swift', 'twin'].filter((k) => c[k]).map((k) => now.KEYWORDS[k].name).join('、') || '—', c.text || '—', c.role, c.counter, pc(A.off.crew[c.id].win), '`' + c.art + '`']));
});
md += '### 召唤物（不进共享库存）\n\n';
tbl(['召唤物', '攻/体', '来源', '美术'], Object.values(now.TOKENS).map((k) => [k.name + '<br>`' + k.id + '`', k.atk + '/' + k.hp, k.id === 'tide_drone' ? '回流线' : Object.values(now.CREW).filter((c) => c.fx.some((f) => f.token === k.id)).map((c) => c.name).join('、'), '`' + k.art + '`']));

const notes = fs.existsSync(path.join(H.root, 'docs', 'balance-notes.md')) ? fs.readFileSync(path.join(H.root, 'docs', 'balance-notes.md'), 'utf8') : '';
fs.writeFileSync(path.join(H.root, 'docs', 'balance.md'), notes + '\n' + md);
console.log('已写入 docs/balance.md（' + md.split('\n').length + ' 行表格）');
