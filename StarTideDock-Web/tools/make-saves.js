/* 生成随包的三份中盘存档：node tools/make-saves.js
   产出 saves/midgame-1-round5.json、midgame-2-round9.json、midgame-3-round12.json（在「导入存档」里选择）。
   三份分别来自不同的种子与打法：前两份是基础规则，第三份开着潮汐航线。规则版本变化后需要重新生成。 */
const fs = require('fs'), path = require('path');
const H = require('./lib/headless'), M = require('./lib/midgame');
const STD = H.load();
const PLAN = [
  { file: 'midgame-1-round5.json', stopAt: 5, routes: false, style: 'steady', seeds: ['mid-a', 'mid-a2', 'mid-a3', 'mid-a4'] },
  { file: 'midgame-2-round9.json', stopAt: 9, routes: false, style: 'focus', seeds: ['mid-b', 'mid-b2', 'mid-b3', 'mid-b4', 'mid-b5'] },
  { file: 'midgame-3-round12.json', stopAt: 12, routes: true, style: 'steady', seeds: ['mid-c', 'mid-c2', 'mid-c3', 'mid-c4', 'mid-c5', 'mid-c6', 'mid-c7', 'mid-c8'] }
];
const lines = [];
PLAN.forEach((p) => {
  let out = null, seed = null;
  for (const s of p.seeds) { out = M.make(STD, { seed: s, stopAt: p.stopAt, routes: p.routes, style: p.style }); if (out && out.s.players[0].hp >= 8) { seed = s; break; } out = null; }
  if (!out) { console.error(p.file + '：给定的种子都没能打到第 ' + p.stopAt + ' 轮，请补充种子'); process.exit(1); }
  fs.writeFileSync(path.join(H.root, 'saves', p.file), out.text);
  lines.push(p.file + '｜' + out.line); console.log('已生成 ' + p.file + '：' + out.line);
});
fs.writeFileSync(path.join(H.root, 'saves', 'README.txt'), '随包存档（在标题页或设置里「导入存档」打开）\n\n' + lines.join('\n') + '\n\ndemo-midgame.json｜标题页「载入演示存档」用的同一份（第 8 轮）\nroute-choice-r3.json / r6 / r9｜开着潮汐航线、正停在三选一的时刻\n\n这些存档与规则版本 ' + STD.Rules.VERSION + ' 对应；规则版本不同的存档会被拒绝并说明原因。\n');
