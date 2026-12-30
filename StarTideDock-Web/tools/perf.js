/* 开发用：样片场景的快速帧耗时抽查。node tools/perf.js [秒] [宽] [高]。正式的三场景 60 秒测量用 tools/measure.js */
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const sec = +process.argv[2] || 6, w = +process.argv[3] || 1920, h = +process.argv[4] || 1080;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '?scene=sample'); await p.waitForTimeout(800);
  await p.evaluate(() => STD.Stage.perfReset()); await p.waitForTimeout(sec * 1000);
  console.log(JSON.stringify(await p.evaluate(() => STD.debug.perf())));
  console.log(JSON.stringify(await p.evaluate(() => { const t0 = performance.now(); for (let i = 0; i < 60; i++) STD.Stage.draw(); return { drawMs: +((performance.now() - t0) / 60).toFixed(2) }; })));
  await b.close();
})();
