/* 离线包验证：node tools/verify-dist.js [--keep]
   把 dist/StarTideDock-Web.zip 解压到一个名字里带中文和空格的新目录，核对校验值，
   然后断网（浏览器上下文离线，并拦截一切非 file:// 请求）用 file:// 打开包里的页面，以真实指针操作验证：
   测试页、新局、音效、存档续局、导出与导入、打到结算、随包存档、三种分辨率。
   结果写入 docs/dist-report.json，截图写入 shots/step5/dist/。只有 Chromium；Safari 不在这台机器的能力范围内。 */
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const src = path.resolve(__dirname, '..'), ZIP = path.join(src, 'dist', 'StarTideDock-Web.zip');
const SHOTS = path.join(src, 'shots', 'step5', 'dist'), FRAME = 1000 / 60;
const rep = { at: new Date().toISOString(), checks: [], console: [], external: [], failed: [] };
/* 文件选择框：把文件内容直接交给输入框（等同于用户在系统对话框里选中它）。
   这台机器上的无头浏览器不能按「带中文的路径」取文件，所以不走路径；系统的文件对话框本身不在自动验证范围内。 */
const asUpload = (f) => ({ name: path.basename(f), mimeType: 'application/json', buffer: fs.readFileSync(f) });
const ok = (pass, what) => { rep.checks.push({ pass: !!pass, what }); console.log((pass ? '  通过 ' : '  未过 ') + what); };

(async () => {
  /* —— 解压到带中文与空格的新目录 —— */
  const base = fs.mkdtempSync(path.join(os.tmpdir(), '星潮 船坞 离线验证 ')), dir = path.join(base, '解压 目录（含 空格）');
  fs.mkdirSync(dir); execFileSync('unzip', ['-q', ZIP, '-d', dir]);
  const root = path.join(dir, 'StarTideDock-Web');
  const sum = crypto.createHash('sha256').update(fs.readFileSync(ZIP)).digest('hex'), want = fs.readFileSync(ZIP + '.sha256', 'utf8').split(/\s+/)[0];
  rep.zip = { bytes: fs.statSync(ZIP).size, sha256: sum, dir: root };
  console.log('解压到：' + root);
  ok(sum === want, '压缩包的 SHA-256 与 dist/StarTideDock-Web.zip.sha256 一致（' + sum.slice(0, 16) + '…）');
  const list = []; (function walk(d) { fs.readdirSync(d).forEach((n) => { const f = path.join(d, n); if (fs.statSync(f).isDirectory()) walk(f); else list.push(path.relative(root, f)); }); })(root);
  rep.zip.files = list.length;
  ok(list.indexOf('index.html') >= 0 && list.indexOf('tests.html') >= 0 && !list.some((f) => /^(tools|shots|dist)\//.test(f)), '包内有 index.html 与 tests.html，没有开发脚本与截图（共 ' + list.length + ' 个文件）');
  ok(!fs.existsSync(path.join(root, 'node_modules')) && !list.some((f) => /\.(map|ts)$/.test(f)), '包内没有依赖目录与构建产物：解压即用');

  const b = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  rep.browser = 'Chromium ' + b.version() + '（Playwright 无头，' + os.type() + ' ' + os.arch() + '）';
  fs.mkdirSync(SHOTS, { recursive: true });
  const seenFiles = new Set();
  async function open(w, h, page, q) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, offline: true, acceptDownloads: true });
    await ctx.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith('file://')) return r.continue(); rep.external.push(u); return r.abort(); });
    const p = await ctx.newPage();
    p.on('console', (m) => { if (m.type() === 'error') rep.console.push(m.text()); });
    p.on('pageerror', (e) => rep.console.push('pageerror ' + e.message));
    p.on('requestfailed', (r) => rep.failed.push(r.url()));
    p.on('request', (r) => { if (r.url().startsWith('file://')) seenFiles.add(decodeURIComponent(r.url().replace('file://', '').split('?')[0])); });
    const o = { ctx, p, k: w / 1920 };
    o.go = async (pg, qq) => { await p.goto('file://' + path.join(root, pg || 'index.html') + (qq || '')); };
    o.ready = () => p.waitForFunction(() => document.body.classList.contains('ready'));
    o.step = (n) => p.evaluate(async ([n, f]) => { for (let i = 0; i < n; i++) { STD.Stage.step(f); for (let k = 0; k < 12; k++) await null; } }, [n, FRAME]);
    o.manual = () => p.evaluate(() => STD.Stage.setManual(true));
    o.shot = (name) => p.screenshot({ path: path.join(SHOTS, name + '.jpg'), type: 'jpeg', quality: 86 });
    o.pos = (zone, idx) => p.evaluate(([z, i]) => { const n = STD.debug.state().shop.length, q = STD.Layout.slot(z, i, n); return { x: q.x, y: q.y - 70 * q.s }; }, [zone, idx]);
    o.drag = async (a, c) => { const A = await o.pos(a[0], a[1]), C = await o.pos(c[0], c[1]); await p.mouse.move(A.x * o.k, A.y * o.k); await p.mouse.down(); await p.mouse.move(((A.x + C.x) / 2) * o.k, ((A.y + C.y) / 2) * o.k, { steps: 5 }); await p.mouse.move(C.x * o.k, C.y * o.k, { steps: 5 }); await o.step(4); await p.mouse.up(); await o.step(16); };
    o.game = () => p.evaluate(() => STD.debug.game());
    await o.go(page, q);
    return o;
  }

  /* —— 1. 测试页 —— */
  console.log('—— 测试页 ——');
  let o = await open(1280, 800, 'tests.html');
  await o.p.waitForFunction(() => /通过 \d+ \/ \d+/.test(document.body.textContent), null, { timeout: 120000 });
  const sumText = await o.p.evaluate(() => (document.body.textContent.match(/通过 \d+ \/ \d+[^\n]*?种子 \S+/) || [''])[0]);
  const m = sumText.match(/通过 (\d+) \/ (\d+)\s+失败 (\d+)/);
  rep.tests = sumText; ok(m && m[1] === m[2] && m[3] === '0' && +m[2] >= 94, 'tests.html 双击可用：' + sumText);
  await o.shot('01-tests页'); await o.ctx.close();

  /* —— 2. 新局、音效、结算 —— */
  console.log('—— 新局与音效 ——');
  o = await open(1920, 1080); await o.ready(); await o.manual(); await o.step(20);
  ok((await o.game()).screen === 'title', '双击 index.html 进入标题页'); await o.shot('02-标题页');
  ok(await o.p.evaluate(() => !STD.Audio.ready), '第一次点击之前不发声（音频尚未启用）');
  await o.p.click('[data-act="new"]'); await o.step(10);
  const audio1 = await o.p.evaluate(() => ({ ready: STD.Audio.ready, vol: Object.assign({}, STD.Audio.vol) }));
  ok(audio1.ready, '第一次点击之后音频启用（AudioContext 运行中）');
  await o.p.click('[data-act="routes"]'); await o.step(4);
  await o.p.click('.cap:nth-child(2)'); await o.step(4); await o.shot('03-选船长-航线开');
  await o.p.click('[data-act="go"]'); await o.step(40);
  let g = await o.game(); ok(g.mode === 'full' && g.stage === 'recruit' && g.round === 1, '选好船长后进入第 1 轮招募');
  for (let i = 0; i < 3; i++) { const n = await o.p.evaluate(() => document.getElementById('btn-hint-ok') && !document.getElementById('hint').hidden); if (n) { await o.p.click('#btn-hint-ok'); await o.step(6); } }
  /* 真实指针：买一名船员进候场舱，再拖上甲板 */
  const before = await o.p.evaluate(() => STD.debug.state().gold);
  await o.drag(['shop', 0], ['bench', 0]);
  const played = await o.p.evaluate(() => { let n = 0; ['coin', 'drop', 'select'].forEach((k) => { if (STD.Audio.play(k)) n++; }); return { n, voices: STD.Audio.voices() }; });
  await o.drag(['bench', 0], ['deck', 0]);
  const st = await o.p.evaluate(() => { const s = STD.debug.state(); return { gold: s.gold, deck: s.deck.filter(Boolean).length }; });
  ok(st.gold === before - 3 && st.deck === 1, '真实拖动：招募扣 3 金，船员登上甲板');
  ok(played.n >= 2 && played.voices > 0, '音效可以播放（合成器接受了 ' + played.n + ' 个音效，在响的声音 ' + played.voices + ' 路）；是否好听需要人来听');
  await o.shot('04-第1轮-已登舰');
  await o.p.click('#btn-battle');
  for (let k = 0; k < 2000; k++) { await o.step(6); if (await o.p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy)) break; }
  await o.step(20); g = await o.game();
  ok(g.stage === 'result' || g.stage === 'out', '第 1 轮出航、交锋、结算完成'); await o.shot('05-第1轮结算');
  await o.p.click('#btn-reset'); await o.step(8);
  ok(await o.p.evaluate(() => STD.Screens.current === 'report'), '战报可以打开'); await o.shot('06-战报');
  await o.p.click('[data-act="close"]'); await o.step(6);
  await o.p.click('#btn-battle'); await o.step(60);
  g = await o.game(); ok(g.round === 2 && g.stage === 'recruit', '进入第 2 轮');
  await o.drag(['shop', 0], ['bench', 0]); await o.drag(['bench', 0], ['deck', 1]);
  const dig = (await o.game()).digest, cmds = (await o.game()).cmds;

  /* —— 3. 续局 —— */
  console.log('—— 续局、导出、导入 ——');
  await o.go(); await o.ready(); await o.manual(); await o.step(20);
  const cont = await o.p.evaluate(() => { const c = document.querySelector('[data-act="continue"]'); return { off: c.disabled, text: c.textContent }; });
  ok(!cont.off, '重新打开页面后「继续航程」可用（' + cont.text.replace(/\s+/g, ' ').trim() + '）');
  await o.p.click('[data-act="continue"]'); await o.step(40);
  g = await o.game(); ok(g.digest === dig && g.round === 2 && g.cmds === cmds, '续局后的对局与离开时逐位一致（摘要 ' + dig + '，' + cmds + ' 条命令）');
  ok(await o.p.evaluate(() => STD.Session.G.routes === true), '续局后潮汐航线开关仍然是开');
  /* 导出 */
  await o.p.click('#btn-settings'); await o.step(4); await o.shot('07-设置面板');
  const [dl] = await Promise.all([o.p.waitForEvent('download'), o.p.click('#btn-export')]);
  const file = path.join(base, '导出 的存档.json'); await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8'); let env = null; try { env = JSON.parse(text); } catch (e) { /* 留空 */ }
  ok(env && env.app && env.body && env.sum, '导出存档：下载到一个 JSON 文件（' + dl.suggestedFilename() + '，' + (text.length / 1024).toFixed(1) + ' KB）');
  await o.p.click('#btn-settings-close'); await o.step(4); await o.ctx.close();
  /* 导入：全新的浏览器环境 */
  o = await open(1920, 1080); await o.ready(); await o.manual(); await o.step(20);
  ok(await o.p.evaluate(() => document.querySelector('[data-act="continue"]').disabled), '全新环境里没有自动存档');
  await o.p.setInputFiles('#file-import', asUpload(file)); await o.p.waitForFunction(() => STD.Session.G && STD.Game.mode === 'full', null, { timeout: 10000 }); await o.step(40);
  g = await o.game(); ok(g.digest === dig && g.round === 2, '导入刚才导出的文件：回到同一局（摘要一致）');

  /* —— 4. 打到最终结算 —— */
  console.log('—— 打到最终结算 ——');
  await o.p.evaluate(() => { STD.Director.speed = 2; });
  const end = await o.p.evaluate(async () => {
    const G = STD.Game, Dir = STD.Director, F = 1000 / 60;
    const step = async (n) => { for (let i = 0; i < n; i++) { STD.Stage.step(F); for (let k = 0; k < 12; k++) await null; } };
    let guard = 0, skipped = 0;
    while (G.stage !== 'over' && guard++ < 400) {
      if (G.stage === 'recruit') { G.autoTurn('steady'); await step(12); document.getElementById('btn-battle').click(); await step(30); if (G.stage === 'battle' && guard % 2) { document.getElementById('btn-skip').click(); skipped++; } }
      else if (G.stage === 'battle') { let n = 0; while ((G.stage === 'battle' || Dir.busy) && n++ < 4000) await step(6); }
      else { document.getElementById('btn-battle').click(); await step(14); }
    }
    /* 打完最后一场（夺冠或最后一战落败）时，排名页在战果之后约 1.1 秒出现；中途出局则立即出现 */
    let waited = 0; while (STD.Screens.current !== 'final' && waited++ < 40) await step(6);
    await step(30);
    return { stage: G.stage, screen: STD.Screens.current, round: STD.Session.state.round, place: STD.Session.G.players[STD.Session.me].place, check: STD.debug.check().length, skipped, rows: document.querySelectorAll('.final li, .final tr, .rank-row').length };
  });
  rep.end = end;
  ok(end.stage === 'over' && end.check === 0, '一局打到终局：第 ' + end.round + ' 轮结束，我方第 ' + end.place + ' 名，不变量完好（其中 ' + end.skipped + ' 场用了跳过）');
  ok(end.screen === 'final' || end.screen === 'over' || end.screen === 'rank', '最终排名页出现（' + end.screen + '）'); await o.shot('08-最终排名');
  const again = await o.p.evaluate(() => !!document.querySelector('[data-act="again"]'));
  if (again) { await o.p.click('[data-act="again"]'); await o.step(10); }
  ok(again && (await o.game()).screen === 'captain', '「再来一局」回到选船长页');
  await o.ctx.close();

  /* —— 5. 随包存档 —— */
  console.log('—— 随包存档 ——');
  o = await open(1920, 1080); await o.ready(); await o.manual(); await o.step(20);
  await o.p.click('[data-act="demo"]'); await o.step(40);
  g = await o.game(); ok(g.mode === 'full' && g.round === 8, '标题页「载入演示存档」进入第 8 轮'); await o.shot('09-演示存档');
  for (const [f, round] of [['midgame-1-round5.json', 5], ['midgame-2-round9.json', 9], ['midgame-3-round12.json', 12], ['route-choice-r3.json', 3], ['route-choice-r6.json', 6], ['route-choice-r9.json', 9]]) {
    await o.p.evaluate(() => STD.Game.toTitle && STD.Game.toTitle()); await o.step(10);
    await o.p.setInputFiles('#file-import', asUpload(path.join(root, 'saves', f))); await o.p.waitForFunction((r) => STD.Session.G && STD.Session.state.round === r && STD.Game.stage === 'recruit', round, { timeout: 10000 }); await o.step(40);
    g = await o.game(); ok(g.round === round && g.stage === 'recruit' && (await o.p.evaluate(() => STD.debug.check().length)) === 0, '随包存档 ' + f + ' 可以导入（第 ' + round + ' 轮招募）');
    if (/midgame/.test(f)) await o.shot('10-' + f.replace('.json', ''));
  }
  await o.ctx.close();

  /* —— 6. 三种分辨率 —— */
  console.log('—— 三种分辨率 ——');
  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440]]) {
    o = await open(w, h, 'index.html', '?scene=full&seed=dist-' + w + '&hero=vane&routes=1'); await o.ready(); await o.manual(); await o.step(30);
    const fit = await o.p.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(), fonts = Array.from(document.querySelectorAll('#ui *')).filter((e) => e.children.length === 0 && e.textContent.trim() && e.offsetParent).map((e) => parseFloat(getComputedStyle(e).fontSize) * STD.Stage.scale); return { w: Math.round(r.width), h: Math.round(r.height), minFont: +Math.min.apply(null, fonts).toFixed(1), k: STD.Stage.k }; });
    ok(fit.w <= w && fit.h <= h && fit.minFont >= 14, w + '×' + h + '：舞台完整显示（' + fit.w + '×' + fit.h + '），界面最小字号 ' + fit.minFont + 'px');
    await o.shot('11-' + w + 'x' + h + '-招募'); await o.ctx.close();
  }

  /* —— 汇总 —— */
  const outside = Array.from(seenFiles).filter((f) => !f.startsWith(root));
  ok(outside.length === 0, '页面读取的 ' + seenFiles.size + ' 个本地文件全部在解压目录内');
  ok(rep.failed.length === 0, '没有加载失败的文件' + (rep.failed.length ? '：' + rep.failed.slice(0, 3).join(', ') : ''));
  ok(rep.external.length === 0, '全程断网，没有任何外部请求' + (rep.external.length ? '：' + rep.external.slice(0, 3).join(', ') : ''));
  ok(rep.console.length === 0, '控制台没有错误' + (rep.console.length ? '：' + rep.console.slice(0, 3).join(' | ') : ''));
  rep.filesRead = seenFiles.size;
  rep.passed = rep.checks.filter((c) => c.pass).length; rep.total = rep.checks.length;
  fs.writeFileSync(path.join(src, 'docs', 'dist-report.json'), JSON.stringify(rep, null, 1));
  console.log('\n合计 ' + rep.passed + '/' + rep.total + ' 项通过；控制台错误 ' + rep.console.length + '；外部请求 ' + rep.external.length);
  await b.close();
  if (process.argv.indexOf('--keep') < 0) fs.rmSync(base, { recursive: true, force: true }); else console.log('保留解压目录：' + base);
  process.exit(rep.passed === rep.total ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
