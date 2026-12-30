/* 素材与许可核对：node tools/check-assets.js
   1. assets/ 与 saves/ 下的每个文件都要在 assets/credits.csv 里有一行；清单里的每个路径都要真实存在
   2. 45 名船员、召唤物、8 名船长各有一张立绘，路径存在、互不相同，内容也不重复（防止误用同一张图）
   3. 素材文件里没有网络地址、没有内嵌位图、没有脚本
   4. 运行时不会落到「占位剪影」：页面要加载的立绘全部存在
   5. 界面文字用到的汉字清单（供目标机核对缺字）写入 docs/glyphs.txt */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const H = require('./lib/headless'), STD = H.load(), root = H.root;
const problems = [], note = (s) => { problems.push(s); console.log('  问题 ' + s); };
const walk = (d) => fs.readdirSync(path.join(root, d)).flatMap((n) => { const r = d + '/' + n; return fs.statSync(path.join(root, r)).isDirectory() ? walk(r) : [r]; });

const rows = fs.readFileSync(path.join(root, 'assets/credits.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
const listed = new Set(rows.map((r) => r[0]));
const files = walk('assets').concat(walk('saves')).filter((f) => f !== 'assets/credits.csv');
files.forEach((f) => { if (!listed.has(f)) note('许可清单缺少：' + f); });
rows.forEach((r) => { if (/^(assets|saves)\//.test(r[0]) && !fs.existsSync(path.join(root, r[0]))) note('许可清单里的文件不存在：' + r[0]); if (r.length !== 7) note('许可清单这一行列数不是 7：' + r[0]); if (!r[4]) note('许可清单这一行没有写许可：' + r[0]); });

const arts = [];
Object.values(STD.CREW).concat(Object.values(STD.TOKENS)).forEach((c) => arts.push({ who: c.name, art: c.art }));
Object.values(STD.HEROES).forEach((h) => arts.push({ who: h.name, art: h.art }));
const seenPath = {}, seenHash = {};
arts.forEach((a) => {
  const f = path.join(root, a.art);
  if (!fs.existsSync(f)) { note(a.who + ' 的立绘不存在：' + a.art); return; }
  if (seenPath[a.art]) note(a.who + ' 与 ' + seenPath[a.art] + ' 用了同一个文件：' + a.art); seenPath[a.art] = a.who;
  const h = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  if (seenHash[h]) note(a.who + ' 与 ' + seenHash[h] + ' 的立绘内容完全相同'); seenHash[h] = a.who;
});
const unused = files.filter((f) => /\.svg$/.test(f) && !seenPath[f]);
unused.forEach((f) => note('没有被任何船员或船长使用的立绘：' + f));
files.filter((f) => /\.svg$/.test(f)).forEach((f) => {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  if (/https?:\/\/(?!www\.w3\.org\/)/.test(s)) note(f + ' 里有网络地址');
  if (/<image\b|data:image/.test(s)) note(f + ' 内嵌了位图');
  if (/<script\b|on\w+=/.test(s)) note(f + ' 内含脚本');
  if (!/viewBox=/.test(s)) note(f + ' 没有 viewBox');
});

/* 文字清单：数据与界面脚本里出现过的全部汉字 */
const srcs = walk('js').filter((f) => !/\/test\//.test(f)).concat(['index.html']).map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('');
const han = Array.from(new Set(srcs.match(/[\u3400-\u9fff]/g) || [])).sort();
const rare = han.filter((ch) => { const c = ch.charCodeAt(0); return c < 0x4e00; });
fs.writeFileSync(path.join(root, 'docs/glyphs.txt'), '界面与数据里出现的全部汉字（' + han.length + ' 个），用于在目标电脑上核对系统字体是否缺字。\n游戏不自带字体，依次使用 PingFang SC、Hiragino Sans GB、Noto Sans CJK SC、Source Han Sans SC、Microsoft YaHei、WenQuanYi Zen Hei、系统默认无衬线字体。\n其中属于扩展区的字：' + (rare.length ? rare.join('') : '无') + '\n\n' + han.join('').replace(/(.{40})/g, '$1\n') + '\n');

console.log('素材 ' + files.length + ' 个文件；许可清单 ' + rows.length + ' 行；立绘 ' + arts.length + ' 张（船员 ' + Object.keys(STD.CREW).length + '、召唤物 ' + Object.keys(STD.TOKENS).length + '、船长 ' + Object.keys(STD.HEROES).length + '）；汉字 ' + han.length + ' 个（扩展区 ' + rare.length + ' 个）');
console.log(problems.length ? '发现 ' + problems.length + ' 个问题' : '核对通过：没有缺失、重复、占位或许可缺口');
process.exit(problems.length ? 1 : 0);
