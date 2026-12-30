/* 在 Node 里加载规则层（脚本清单取自 tests.html，去掉测试文件），返回 STD 命名空间。 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..', '..');
/* opt.base：忽略 js/data/balance.js 里的覆盖，按初值加载（平衡前的数据）；opt.balance：用给定的平衡表代替文件里的 */
function load(opt) {
  opt = opt || {};
  const html = fs.readFileSync(path.join(root, 'tests.html'), 'utf8');
  const files = [...html.matchAll(/<script defer src="([^"]+)"/g)].map((m) => m[1]).filter((f) => !/js\/test\//.test(f));
  const box = { console, Date, Math, JSON, Set, Map, Promise, setTimeout };
  vm.createContext(box);
  files.forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), box, { filename: f });
    if (/data\/balance\.js$/.test(f)) {
      if (opt.base) box.STD.BALANCE = { crew: {}, tokens: {}, heroes: {}, routes: {} };
      else if (opt.balance) box.STD.BALANCE = JSON.parse(JSON.stringify(opt.balance));
    }
  });
  return box.STD;
}
const STYLES = ['steady', 'rush', 'focus'];
const AI_NAMES = ['雾港三号', '铜钟号', '白鲸快递', '夜航邮船', '锈锚商会', '风筝舰队', '琥珀灯塔', '钴蓝信使', '半月拖网'];
/* 与 js/app/game.js 的 buildFull 相同的开局方式 */
function fullOpt(STD, seed, hero, routes) {
  const rng = STD.Rng.create(seed + '|setup');
  const names = rng.shuffle(AI_NAMES.slice()).slice(0, 7);
  const players = [{ name: '你', human: true, hero }];
  names.forEach((n, i) => players.push({ name: n, ai: STYLES[i % 3], hero: STD.HERO_IDS[rng.int(STD.HERO_IDS.length)] }));
  return { seed, players, routes: !!routes };
}
const offersFor = (STD, seed) => STD.Rng.create(seed + '|offer').shuffle(STD.HERO_IDS.slice()).slice(0, 3);
module.exports = { load, root, fullOpt, offersFor, STYLES, AI_NAMES };
