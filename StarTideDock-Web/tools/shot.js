/* 开发用：node tools/shot.js <输出.png> [宽] [高] [等待毫秒] —— 以 file:// 打开 index.html 截一张图并打印控制台错误 */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || 'shots/dev.png', w = +process.argv[3] || 1920, h = +process.argv[4] || 1080, wait = +process.argv[5] || 900;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  p.on('requestfailed', (r) => errs.push('requestfailed: ' + r.url()));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '?scene=sample');
  await p.waitForTimeout(wait);
  await p.screenshot({ path: out });
  console.log(errs.length ? errs.join('\n') : 'console clean');
  console.log(JSON.stringify(await p.evaluate(() => window.STD && STD.debug && STD.debug.counts())));
  await b.close();
})();
