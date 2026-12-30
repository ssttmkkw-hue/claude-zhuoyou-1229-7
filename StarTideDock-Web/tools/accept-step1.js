/* 表现测试场景（第 1 步样片）验收：三种分辨率截图、逐帧时序检查、整段录像、连续重置 20 次。
   用法：node tools/accept-step1.js [输出目录名] [--lite]   产物在 shots/<目录名>/，默认 step1。
   第 2 步起样片改用真实规则，入口是 index.html?scene=sample；--lite 只做时序与连续重置。 */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), cp = require('child_process');
const args = process.argv.slice(2), lite = args.includes('--lite');
const root = path.resolve(__dirname, '..'), out = path.join(root, 'shots', args.find((a) => !a.startsWith('--')) || 'step1');
const url = 'file://' + path.join(root, 'index.html') + '?scene=sample';
const report = { date: new Date().toISOString(), browser: '', resolutions: {}, timing: {}, soak: {}, console: [], video: '' };
const FRAME = 1000 / 60;

async function open(b, w, h, extra) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h } }, extra || {}));
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') report.console.push(w + 'x' + h + ' ' + m.text()); });
  p.on('pageerror', (e) => report.console.push(w + 'x' + h + ' pageerror ' + e.message));
  p.on('request', (r) => { if (!r.url().startsWith('file://')) report.console.push('外部请求 ' + r.url()); });
  await p.goto(url);
  await p.waitForFunction(() => document.body.classList.contains('ready'));
  return { ctx, p, k: w / 1920 };
}
const mk = (o) => ({
  move: (x, y, steps) => o.p.mouse.move(x * o.k, y * o.k, { steps: steps || 1 }),
  down: () => o.p.mouse.down(), up: () => o.p.mouse.up(),
  drag: async (x1, y1, x2, y2) => { await o.p.mouse.move(x1 * o.k, y1 * o.k); await o.p.mouse.down(); await o.p.mouse.move((x1 + x2) / 2 * o.k, (y1 + y2) / 2 * o.k, { steps: 5 }); await o.p.mouse.move(x2 * o.k, y2 * o.k, { steps: 5 }); },
  step: (n) => o.p.evaluate(([n, f]) => { for (let i = 0; i < n; i++) STD.Stage.step(f); }, [n, FRAME]),
  wait: (ms) => o.p.waitForTimeout(ms)
});

async function stills(b, w, h) {
  const o = await open(b, w, h), m = mk(o), dir = path.join(out, w + 'x' + h);
  fs.mkdirSync(dir, { recursive: true });
  const shot = (n) => o.p.screenshot({ path: path.join(dir, n + '.jpg'), type: 'jpeg', quality: 90 });
  await o.p.evaluate(() => STD.Stage.setManual(true));
  await m.step(30); await shot('1-开场静帧');
  await m.move(200, 520); await m.wait(160); await m.step(12); await shot('2-悬停详情');
  await m.drag(200, 520, 770, 950); await m.step(12); await shot('3-拖拽中途');
  await m.up(); await m.step(14);
  await m.drag(200, 300, 880, 650); await m.step(10); await shot('4-错误落点');
  await m.up(); await m.step(6); await shot('5-回弹与原因'); await m.step(20);
  await m.drag(200, 300, 500, 950); await m.up(); await m.step(14);
  await m.drag(200, 780, 620, 950); await m.up(); await m.step(14);
  await m.drag(490, 950, 700, 660); await m.up(); await m.step(12);
  await m.drag(760, 950, 880, 660); await m.up(); await m.step(12);
  await m.drag(625, 950, 780, 660); await m.step(12); await shot('6-落点预览挤开');
  await m.up(); await m.step(14); await shot('7-排阵完成');
  await o.p.click('#btn-battle'); await m.step(50); await shot('8-对方靠近');
  /* 逐帧推进到第一次命中、第一次退场 */
  let hit = false, exit = false, guard = 0, endShot = false;
  while (guard++ < 1500 && !endShot) {
    await m.step(1);
    const tags = await o.p.evaluate(() => STD.Director.log.map((l) => l.tag));
    if (!hit && tags.includes('hit')) { hit = true; await m.step(1); await shot('9-命中瞬间'); }
    if (!exit && tags.includes('exit')) { exit = true; await m.step(26); await shot('10-退场后的空位'); }
    if (tags.includes('end')) { await m.step(20); await shot('11-战果'); endShot = true; }
  }
  await o.p.click('#btn-reset'); await m.step(4); await shot('12-重置后');
  report.resolutions[w + 'x' + h] = await o.p.evaluate(() => {
    const s = STD.Stage, px = (d) => +(d * s.scale).toFixed(1);
    const fs = (sel) => { const el = document.querySelector(sel); return el ? px(parseFloat(getComputedStyle(el).fontSize)) : null; };
    return { scale: +s.scale.toFixed(4), backingScale: +s.k.toFixed(4), canvas: document.getElementById('cv-fg').width + 'x' + document.getElementById('cv-fg').height,
      px: { 立牌读数: px(29), 金币数字: fs('#gold-num'), 阶段说明: fs('#phase'), 区域标签: fs('.zone-label'), 航线正文: fs('.route-node'), 主按钮: fs('#btn-battle'), 浮动伤害数字: px(34) },
      fresh: { gold: STD.debug.state().gold, counts: STD.debug.counts() } };
  });
  await o.ctx.close();
}

async function frames(b) {
  const o = await open(b, 1920, 1080), m = mk(o), dir = path.join(out, 'frames');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  await o.p.evaluate(() => STD.Stage.setManual(true));
  await m.step(10);
  for (const [i, x] of [[0, 300], [1, 520], [2, 780]]) { await m.drag(200, x, 500 + i * 137, 950); await m.up(); await m.step(12); }
  for (const i of [0, 1, 2]) { await m.drag(490 + i * 137, 950, 700 + i * 176, 660); await m.up(); await m.step(12); }
  await o.p.click('#btn-battle');
  let n = 0, rec = false, done = false, guard = 0;
  while (guard++ < 1500 && !done) {
    await m.step(1);
    const log = await o.p.evaluate(() => STD.Director.log.slice());
    if (!rec && log.some((l) => l.tag === 'windup')) rec = true;
    if (rec) { await o.p.screenshot({ path: path.join(dir, 'f' + String(n++).padStart(3, '0') + '.png'), clip: { x: 396, y: 170, width: 1140, height: 640 } }); }
    if (log.filter((l) => l.tag === 'home').length >= 1 && rec && n >= 32) done = true;
    if (log.some((l) => l.tag === 'end')) done = true;
  }
  /* 跑完整场，取全部打点核对时序 */
  guard = 0; let log = [];
  while (guard++ < 3000) { await m.step(1); log = await o.p.evaluate(() => STD.Director.log.slice()); if (log.some((l) => l.tag === 'end')) break; }
  const attacks = []; let cur = null;
  log.forEach((l) => {
    if (l.tag === 'windup') { cur = { windup: l.t }; attacks.push(cur); }
    else if (cur && l.tag === 'lunge') cur.lunge = l.t; else if (cur && l.tag === 'hit') { cur.hit = l.t; cur.absorbed = l.absorbed; cur.dmg = l.dmg; }
    else if (cur && l.tag === 'recover') cur.recover = l.t; else if (cur && l.tag === 'home') cur.home = l.t;
  });
  const T = await o.p.evaluate(() => STD.Director.T);
  report.timing = { target: T, frameMs: +FRAME.toFixed(2), attacks: attacks.map((a) => ({ 预备: +(a.lunge - a.windup).toFixed(1), 突进: +(a.hit - a.lunge).toFixed(1), 停顿: +(a.recover - a.hit).toFixed(1), 回位: +(a.home - a.recover).toFixed(1), 破甲: !!a.absorbed, 伤害: a.dmg })), framesSaved: n, log };
  const tol = FRAME + 0.5;
  report.timing.pass = attacks.length > 0 && report.timing.attacks.every((a) => Math.abs(a.预备 - T.windup) <= tol && Math.abs(a.突进 - T.lunge) <= tol && Math.abs(a.停顿 - T.hitstop) <= tol && Math.abs(a.回位 - T.recover) <= tol);
  await o.ctx.close();
  try { cp.execSync('ffmpeg -loglevel error -y -i "' + path.join(dir, 'f%03d.png') + '" -frames:v 1 -q:v 3 -vf "scale=380:-1,tile=8x4" "' + path.join(out, '逐帧-首次冲撞.jpg') + '"'); } catch (e) { report.console.push('ffmpeg 拼图失败 ' + e.message); }
}

async function soak(b) {
  const o = await open(b, 1920, 1080), m = mk(o), rows = [];
  for (let i = 0; i < 20; i++) {
    await m.drag(200, 520, 500, 950); await m.up(); await m.wait(200);
    await m.drag(200, 300, 640, 950); await m.up(); await m.wait(200);
    await m.drag(490, 950, 700, 660); await m.up(); await m.wait(200);
    const gold = await o.p.evaluate(() => STD.debug.state().gold);
    await o.p.click('#btn-battle');
    await m.wait(i % 2 ? 2600 + (i % 5) * 300 : 5200);      /* 奇数轮在交战途中打断 */
    const mid = await o.p.evaluate(() => STD.debug.counts());
    await o.p.click('#btn-reset'); await m.wait(120);
    await o.p.waitForTimeout(260);                          /* 重置自带一声 130 毫秒的提示音，按真实时间播完再读「同时发声数」；它不算残留（第 5 步核实：静掉它后立即为 0） */
    const after = await o.p.evaluate(() => ({ gold: STD.debug.state().gold, c: STD.debug.counts(), puffs: STD.Scene.puffCount(), banner: !document.getElementById('banner').hidden, battle: document.body.classList.contains('battle') }));
    rows.push({ i: i + 1, goldAfterBuy: gold, midFx: mid.fx, midVoices: mid.voices, after });
  }
  const bad = rows.filter((r) => r.goldAfterBuy !== 4 || r.after.gold !== 10 || r.after.c.fx !== 0 || r.after.c.voices !== 0 || r.after.c.tokens !== 3 || r.after.c.anim.tweens !== 0 || r.after.c.anim.waits !== 0 || r.after.c.busy || r.after.banner || r.after.battle);
  report.soak = { rounds: rows.length, pass: bad.length === 0, bad, audioRunning: await o.p.evaluate(() => STD.Audio.ready), maxMidVoices: Math.max(...rows.map((r) => r.midVoices)), maxMidFx: Math.max(...rows.map((r) => r.midFx)) };
  await o.ctx.close();
}

async function video(b) {
  const vdir = path.join(out, 'video-raw'); fs.rmSync(vdir, { recursive: true, force: true });
  const o = await open(b, 1920, 1080, { recordVideo: { dir: vdir, size: { width: 1920, height: 1080 } } }), m = mk(o);
  await m.wait(1500);
  await m.move(200, 300, 8); await m.wait(900); await m.move(200, 520, 8); await m.wait(900); await m.move(200, 790, 8); await m.wait(900);
  await m.drag(200, 520, 770, 950); await m.wait(500); await m.up(); await m.wait(600);
  await m.drag(200, 300, 880, 650); await m.wait(600); await m.up(); await m.wait(1300);
  await m.drag(200, 300, 500, 950); await m.up(); await m.wait(500);
  await m.drag(200, 780, 630, 950); await m.up(); await m.wait(500);
  await m.drag(490, 950, 700, 660); await m.up(); await m.wait(450);
  await m.drag(760, 950, 880, 660); await m.up(); await m.wait(450);
  await m.drag(625, 950, 790, 660); await m.wait(600); await m.up(); await m.wait(700);
  await m.move(1730, 850, 10); await m.wait(300); await o.p.mouse.down(); await m.wait(80); await o.p.mouse.up();
  await o.p.waitForFunction(() => STD.Director.log.some((l) => l.tag === 'end'), null, { timeout: 30000 });
  await m.wait(1800);
  await m.move(1730, 960, 8); await m.wait(200); await o.p.mouse.down(); await m.wait(80); await o.p.mouse.up(); await m.wait(1500);
  report.videoPerf = await o.p.evaluate(() => STD.debug.perf());
  const v = o.p.video(); await o.ctx.close();
  const raw = await v.path(), mp4 = path.join(out, '样片-完整操作.mp4');
  try { cp.execSync('ffmpeg -loglevel error -y -i "' + raw + '" -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart "' + mp4 + '"'); report.video = path.relative(root, mp4); fs.rmSync(vdir, { recursive: true, force: true }); }
  catch (e) { report.video = path.relative(root, raw); report.console.push('mp4 转码失败，保留 webm'); }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  report.browser = 'Chromium ' + b.version() + '（Playwright 无头，Linux）';
  if (!lite) for (const [w, h] of [[1920, 1080], [1280, 720], [2560, 1440]]) await stills(b, w, h);
  await frames(b); await soak(b); if (!lite) await video(b);
  await b.close();
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ resolutions: report.resolutions, timing: { pass: report.timing.pass, attacks: report.timing.attacks }, soak: report.soak, video: report.video, videoPerf: report.videoPerf, console: report.console }, null, 1));
})();
