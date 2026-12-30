/* 第 2 步验收：真实规则对局（默认入口）+ 浏览器内 tests.html + 表现测试场景回归。
   用法：node tools/accept-step2.js   产物在 shots/step2/。全部通过 file:// 打开。 */
const path = require('path'), fs = require('fs'), cp = require('child_process');
const D = require('./lib/drive');
const out = path.join(D.root, 'shots', 'step2');
const report = { date: new Date().toISOString(), browser: '', tests: {}, play: {}, stills: {}, sample: {}, console: [] };

/* tests.html：在真实浏览器里双击等效打开，读取结果 */
async function testsPage(b) {
  const o = await D.open(b, 1280, 900, { page: 'tests.html', noReady: true, log: report.console });
  await o.p.waitForFunction(() => document.body.dataset.done === '1', null, { timeout: 180000 });
  report.tests = await o.p.evaluate(() => ({ summary: document.getElementById('summary').textContent.trim(), passed: +document.body.dataset.passed, total: +document.body.dataset.total, failed: +document.body.dataset.failed, seed: document.body.dataset.seed }));
  await o.p.screenshot({ path: path.join(out, 'tests-页面.jpg'), type: 'jpeg', quality: 85 });
  await o.ctx.close();
}

/* 1920 下逐步截图：招募各操作与一场带触发/召唤的交锋 */
async function stills(b) {
  const o = await D.open(b, 1920, 1080, { query: '?scene=practice&seed=step2-a', log: report.console }), dir = path.join(out, '1920x1080');
  fs.mkdirSync(dir, { recursive: true });
  const shot = (n) => o.p.screenshot({ path: path.join(dir, n + '.jpg'), type: 'jpeg', quality: 88 });
  const notes = [];
  await o.setManual(true); await o.step(30); await shot('01-第1轮招募');
  const hov = await o.pos('shop', 1); await o.move(hov.x, hov.y); await o.wait(170); await o.step(10); await shot('02-悬停详情含等级与体系');
  await o.buy(0, 0);
  await o.dragDrop({ zone: 'bench', idx: 0 }, { zone: 'deck', idx: 0 });
  /* 金币不足时再买：错误原因 */
  const a = await o.pos('shop', 1), bb = await o.pos('bench', 2);
  await o.drag(a.x, a.y, bb.x, bb.y); await o.step(8); await shot('03-金币不足的落点预览');
  await o.up(); await o.step(6); await shot('04-回弹与原因'); await o.step(30);
  await o.click('#btn-freeze'); await o.step(10); await shot('05-冻结升降机');
  const g1 = await o.sail(); await shot('06-第1轮战果');
  notes.push({ round: 1, stage: g1.stage });
  await o.next();
  const s2 = await o.state();
  report.stills.freezeKept = s2.frozen === false && s2.shop.filter(Boolean).length >= 2;
  await shot('07-第2轮冻结保留的候选');
  await o.autoRecruit();
  await o.sail(); await o.next();
  /* 第 3 轮：升级说明、升级、刷新、出售预览 */
  await o.move(200, 1040); await o.wait(60); await o.step(6); await shot('08-升级费用说明');
  const before = await o.state();
  await o.click('#btn-upgrade'); await o.step(16); await shot('09-升级船坞');
  const mid = await o.state();
  await o.click('#btn-refresh'); await o.step(20); await shot('10-刷新后的升降机');
  const aft = await o.state();
  report.stills.upgrade = { tier: [before.tier, mid.tier], gold: [before.gold, mid.gold, aft.gold], slots: [before.shop.length, aft.shop.length] };
  const di = aft.deck.findIndex(Boolean), dp = await o.pos('deck', di);
  await o.drag(dp.x, dp.y, 200, 520); await o.step(10); await shot('11-拖回升降机出售预览');
  await o.p.keyboard.press('Escape'); await o.up(); await o.step(16);
  await o.autoRecruit();
  let want = { summon: false, fxhit: false }, round = 3;
  for (; round <= 12; round++) {
    const seen = {};
    const g = await o.sail(async (tags) => {
      for (const t of ['summon', 'fxhit']) if (!seen[t] && tags.includes(t)) { seen[t] = 1; await o.step(3); if (!want[t]) { want[t] = true; await shot(t === 'summon' ? '12-遗言召唤' : '13-遗言伤害'); } }
    });
    notes.push({ round, stage: g.stage });
    if (round === 3) await shot('14-第3轮战果');
    if (g.stage === 'over') { await o.step(90); await shot('16-航程结束'); break; }
    await o.next();
    if (round === 3) await shot('15-下一轮开始');
    await o.autoRecruit();
  }
  report.stills.rounds = notes; report.stills.captured = want;
  report.stills.check = await o.p.evaluate(() => STD.debug.check());
  await o.ctx.close();
}

/* 另外两种分辨率各取两帧，并量字号 */
async function sizes(b, w, h) {
  const o = await D.open(b, w, h, { query: '?scene=practice&seed=step2-a', log: report.console }), dir = path.join(out, w + 'x' + h);
  fs.mkdirSync(dir, { recursive: true });
  await o.setManual(true); await o.step(30);
  await o.autoRecruit(); await o.sail(); await o.next(); await o.autoRecruit(); await o.sail(); await o.next();
  await o.click('#btn-upgrade'); await o.click('#btn-refresh'); await o.step(20);
  await o.p.screenshot({ path: path.join(dir, '招募-4升降位.jpg'), type: 'jpeg', quality: 88 });
  await o.autoRecruit();
  await o.p.click('#btn-battle'); await o.step(170);
  await o.p.screenshot({ path: path.join(dir, '交锋.jpg'), type: 'jpeg', quality: 88 });
  report.stills[w + 'x' + h] = await o.p.evaluate(() => {
    const s = STD.Stage, px = (d) => +(d * s.scale).toFixed(1);
    const fs = (sel) => { const el = document.querySelector(sel); return el ? px(parseFloat(getComputedStyle(el).fontSize)) : null; };
    return { 立牌读数: px(29), 等级角标: px(27), 金币数字: fs('#gold-num'), 船体数字: fs('#hull-num'), 刷新冻结升级按钮: fs('#btn-refresh'), 升级按钮数字: fs('#btn-upgrade b'), 航线正文: fs('.route-node'), 阶段说明: fs('#phase') };
  });
  await o.ctx.close();
}

/* 实时连续游玩：打到航程结束，核对每一步的不变量、提交的命令能否原样回放 */
async function play(b, seed) {
  const o = await D.open(b, 1920, 1080, { query: '?scene=practice&seed=' + seed, log: report.console }), rows = [];
  await o.p.evaluate(() => { STD.Director.speed = 4; });      /* 只加快演出，不影响结果 */
  for (let r = 1; r <= 30; r++) {
    await o.autoRecruit();
    if (r % 3 === 0) { const s = await o.state(); if (s.gold >= s.upCost && s.tier < 5) await o.click('#btn-upgrade'); }
    const g = await o.sail();
    const st = await o.state(), chk = await o.p.evaluate(() => ({ bad: STD.debug.check(), c: STD.debug.counts() }));
    rows.push({ round: st.round, hp: st.hp, tier: st.tier, stage: g.stage, bad: chk.bad.length });
    if (g.stage === 'over') break;
    await o.next();
  }
  /* 回放：同一种子 + 记录下来的命令，必须得到同一份状态摘要 */
  const rep = await o.p.evaluate(() => {
    const S = STD.Session, s = STD.Rules.create(S.opt); let fail = 0;
    S.log.forEach((c) => { if (!STD.Rules.exec(s, c).ok) fail++; });
    return { cmds: S.log.length, fail, same: STD.Rules.digest(s) === STD.Rules.digest(S.G), place: S.state.me.place, over: S.G.phase === 'over' };
  });
  await o.ctx.close();
  return { seed, rounds: rows.length, last: rows[rows.length - 1], anyBad: rows.some((r) => r.bad), replay: rep };
}

async function video(b) {
  const vdir = path.join(out, 'video-raw'); fs.rmSync(vdir, { recursive: true, force: true });
  const o = await D.open(b, 1920, 1080, { query: '?scene=practice&seed=step2-a', log: report.console, context: { recordVideo: { dir: vdir, size: { width: 1920, height: 1080 } } } });
  await o.wait(1200);
  for (let r = 1; r <= 3; r++) {
    if (r === 1) { const h = await o.pos('shop', 1); await o.move(h.x, h.y, 8); await o.wait(900); }
    if (r === 3) { await o.move(200, 1040, 8); await o.wait(900); await o.click('#btn-upgrade'); await o.wait(500); await o.click('#btn-refresh'); await o.wait(600); }
    await o.autoRecruit(); await o.wait(400);
    if (r === 1) { await o.click('#btn-freeze'); await o.wait(500); }
    await o.sail(); await o.wait(1500);
    if (r < 3) { await o.next(); await o.wait(500); }
  }
  const v = o.p.video(); await o.ctx.close();
  const raw = await v.path(), mp4 = path.join(out, '真实规则-三轮.mp4');
  try { cp.execSync('ffmpeg -loglevel error -y -i "' + raw + '" -c:v libx264 -pix_fmt yuv420p -crf 26 -r 30 -movflags +faststart "' + mp4 + '"'); report.video = path.relative(D.root, mp4); fs.rmSync(vdir, { recursive: true, force: true }); }
  catch (e) { report.video = path.relative(D.root, raw); report.console.push('mp4 转码失败，保留 webm'); }
}

(async () => {
  /* 可只跑其中几段：node tools/accept-step2.js stills play …；不带参数则全跑 */
  const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
  fs.mkdirSync(out, { recursive: true });
  if (only.length) { try { Object.assign(report, JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8')), { date: new Date().toISOString(), console: [] }); } catch (e) { /* 没有旧报告 */ } }
  const b = await D.launch();
  report.browser = 'Chromium ' + b.version() + '（Playwright 无头，Linux）';
  if (want('tests')) await testsPage(b);
  if (want('stills')) { report.stills = {}; await stills(b); for (const [w, h] of [[1280, 720], [2560, 1440]]) await sizes(b, w, h); }
  if (want('play')) { report.play = []; for (const seed of ['step2-a', 'step2-b', 'step2-c']) report.play.push(await play(b, seed)); }
  if (want('video')) await video(b);
  await b.close();
  /* 表现测试场景回归：时序 + 连续重置 20 次 */
  if (want('sample')) try {
    cp.execSync('node "' + path.join(__dirname, 'accept-step1.js') + '" step2/sample --lite', { stdio: 'ignore' });
    const r = JSON.parse(fs.readFileSync(path.join(out, 'sample', 'report.json'), 'utf8'));
    report.sample = { timingPass: r.timing.pass, attacks: r.timing.attacks.length, soakPass: r.soak.pass, console: r.console };
    fs.rmSync(path.join(out, 'sample', 'frames'), { recursive: true, force: true });
  } catch (e) { report.sample = { error: String(e.message).slice(0, 200) }; }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 1));
})();
