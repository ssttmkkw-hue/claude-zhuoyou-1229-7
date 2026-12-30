/* 生成中盘演示存档：node tools/make-demo.js [种子] [轮次]
   产出 saves/demo-midgame.json（可在「导入存档」里选择）与 saves/demo.js（标题页「载入演示存档」直接使用）。
   玩家席位由「稳健」打法代管到指定轮次的招募阶段开头，之后交给真人。规则版本变化后需要重新生成。 */
const fs = require('fs'), path = require('path');
const H = require('./lib/headless'), M = require('./lib/midgame');
const STD = H.load();
const seed = process.argv[2] || 'demo-c', stopAt = +(process.argv[3] || 8);
const out = M.make(STD, { seed, stopAt, routes: false });
if (!out) { console.error('这个种子在第 ' + stopAt + ' 轮前玩家已出局或对局已结束，请换一个种子'); process.exit(1); }
fs.mkdirSync(path.join(H.root, 'saves'), { recursive: true });
fs.writeFileSync(path.join(H.root, 'saves', 'demo-midgame.json'), out.text);
fs.writeFileSync(path.join(H.root, 'saves', 'demo.js'), '/* 中盘演示存档（tools/make-demo.js 生成，勿手改）。与 saves/demo-midgame.json 内容相同。 */\n(function (g) { g.STD.DEMO_SAVE = ' + JSON.stringify(out.text) + '; })(window);\n');
console.log('已生成：' + out.line);
