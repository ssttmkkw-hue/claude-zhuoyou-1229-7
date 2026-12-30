/* 无界面跑测试：node tools/run-tests.js [种子]。脚本清单直接取自 tests.html，保持单一来源。 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'tests.html'), 'utf8');
const files = [...html.matchAll(/<script defer src="([^"]+)"/g)].map((m) => m[1]).filter((f) => !/run-ui\.js$/.test(f));
const box = { console, Date, Math, JSON, Set, Map, Promise, setTimeout };
vm.createContext(box);
files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), box, { filename: f }));
const out = box.STD.Test.run(process.argv[2]);
console.log('种子 ' + out.seed + '｜通过 ' + out.passed + '/' + out.total + '｜失败 ' + out.failed.length + '｜' + out.ms + ' ms');
out.notes.forEach((n) => console.log('  · ' + n));
out.failed.forEach((f) => console.log('  ✕ ' + f.name + '\n    ' + f.reason));
process.exit(out.failed.length ? 1 : 0);
