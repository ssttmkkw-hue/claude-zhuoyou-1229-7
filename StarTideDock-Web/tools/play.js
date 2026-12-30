/* 开发用：按脚本操作并在关键时刻截图。node tools/play.js <输出目录> [宽] [高] */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const dir = process.argv[2] || 'shots/dev', w = +process.argv[3] || 1920, h = +process.argv[4] || 1080;
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w, height: h } });
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '?scene=sample');
  await p.waitForTimeout(700);
  const k = w / 1920;
  const at = (x, y) => [x * k, y * k];
  const shot = (n) => p.screenshot({ path: path.join(dir, n + '.png') });
  await shot('01-open');
  await p.mouse.move(...at(200, 500)); await p.waitForTimeout(400); await shot('02-hover');
  await p.mouse.down(); await p.mouse.move(...at(420, 700), { steps: 6 }); await p.mouse.move(...at(760, 960), { steps: 8 }); await p.waitForTimeout(250); await shot('03-drag-buy');
  await p.mouse.up(); await p.waitForTimeout(300); await shot('04-bought');
  await p.mouse.move(...at(200, 500)); await p.mouse.move(...at(200, 300)); await p.mouse.down(); await p.mouse.move(...at(900, 650), { steps: 8 }); await p.waitForTimeout(250); await shot('05-drag-invalid');
  await p.mouse.up(); await p.waitForTimeout(120); await shot('06-bounce');
  await p.waitForTimeout(500);
  await p.mouse.move(...at(200, 300)); await p.mouse.down(); await p.mouse.move(...at(500, 960), { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(250);
  await p.mouse.move(...at(760, 940)); await p.mouse.down(); await p.mouse.move(...at(880, 650), { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(250);
  await p.mouse.move(...at(490, 940)); await p.mouse.down(); await p.mouse.move(...at(860, 660), { steps: 10 }); await p.waitForTimeout(260); await shot('07-drag-push');
  await p.mouse.up(); await p.waitForTimeout(300); await shot('08-deck');
  await p.mouse.move(...at(1730, 850)); await p.mouse.down(); await p.mouse.up();
  await p.waitForTimeout(1100); await shot('09-approach');
  await p.waitForTimeout(900); await shot('10-battle');
  for (let i = 0; i < 12; i++) { await p.waitForTimeout(70); await shot('11-hit-' + String(i).padStart(2, '0')); }
  await p.waitForTimeout(2500); await shot('12-end');
  console.log(JSON.stringify(await p.evaluate(() => ({ s: STD.debug.state().gold, c: STD.debug.counts() }))));
  console.log(errs.length ? errs.join('\n') : 'console clean');
  await b.close();
})();
