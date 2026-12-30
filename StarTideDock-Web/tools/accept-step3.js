/* 第 3 步验收：node tools/accept-step3.js [部分…]
   部分：tests flow modes saves auto timer sizes（不写则全部）。产出写入 shots/step3/。
   全程 file:// 打开、真实指针事件；只有「代管 100 局」直接调用页面内的 STD.Game.autoRun。 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const D = require('./lib/drive');
const OUT = path.join(D.root, 'shots', 'step3');
const want = process.argv.slice(2), on = (k) => !want.length || want.includes(k);
const rep = fs.existsSync(path.join(OUT, 'report.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'report.json'), 'utf8')) : {};
const log = [];
const shot = async (o, name, dir) => { const d = path.join(OUT, dir || o.w + 'x' + o.h); fs.mkdirSync(d, { recursive: true }); await o.p.screenshot({ path: path.join(d, name + '.jpg'), type: 'jpeg', quality: 90 }); };
const G = (o) => o.p.evaluate(() => Object.assign(STD.debug.game(), { bad: STD.debug.check().length }));
const ok = (cond, msg, bag) => { (bag.checks = bag.checks || []).push({ pass: !!cond, what: msg }); if (!cond) console.log('  ✕ ' + msg); };

/* 从标题页开一局：点「新航程」→ 选第 n 位船长 →「启航」 */
async function newGame(o, n) {
  await o.p.click('[data-act="new"]'); await o.settle(8);
  await o.p.click('.cap:nth-child(' + (n || 1) + ')'); await o.settle(4);
  await o.p.click('[data-act="go"]'); await o.settle(30);
}
/* 出航并等演出结束；skipAt 为若干帧后点「跳过」 */
async function sail(o, skipAt) {
  await o.p.click('#btn-battle');
  let frames = 0;
  for (let g = 0; g < 9000; g++) {
    await o.step(4); frames += 4;
    if (skipAt != null && frames >= skipAt) { skipAt = null; await o.p.click('#btn-skip'); }
    const st = await o.p.evaluate(() => ({ stage: STD.Game.stage, busy: STD.Director.busy }));
    if (st.stage !== 'battle' && !st.busy) break;
  }
  await o.step(16);
  return frames;
}
async function next(o) {
  await o.p.click('#btn-battle');
  for (let g = 0; g < 400; g++) { await o.step(4); if (await o.p.evaluate(() => STD.Game.stage === 'recruit' && !STD.Director.busy)) break; }
  await o.step(24);
}

async function partTests(b) {
  const node = execFileSync('node', [path.join(D.root, 'tools', 'run-tests.js')], { encoding: 'utf8' }).split('\n')[0];
  const o = await D.open(b, 1280, 720, { page: 'tests.html', noReady: true, log });
  await o.p.waitForFunction(() => document.body.dataset.done === '1', null, { timeout: 120000 });
  const d = await o.p.evaluate(() => Object.assign({}, document.body.dataset, { summary: document.getElementById('summary').textContent }));
  await shot(o, 'tests-页面', '.');
  await o.ctx.close();
  rep.tests = { node, browser: d };
  console.log('测试', node, '｜浏览器', d.passed + '/' + d.total);
}

/* 亲手走通一局：真实指针，从标题页到最终排名，再来一局 */
async function partFlow(b) {
  const r = rep.flow = { rounds: [] };
  const o = await D.open(b, 1920, 1080, { log });
  await o.setManual(true); await o.step(30);
  const t = await o.p.evaluate(() => ({ screen: STD.Screens.current, cont: document.querySelector('[data-act="continue"]').disabled, demo: document.querySelector('[data-act="demo"]').disabled, foot: document.querySelector('.title .foot').textContent }));
  ok(t.screen === 'title' && t.cont === true && t.demo === false, '首次打开停在标题页，「继续航程」不可用，「载入演示存档」可用', r);
  await shot(o, '01-标题页');
  await o.p.click('[data-act="new"]'); await o.step(10);
  const caps = await o.p.evaluate(() => [...document.querySelectorAll('.cap')].map((c) => c.dataset.arg));
  ok(caps.length === 3 && new Set(caps).size === 3 && (await o.p.evaluate(() => document.querySelector('[data-act="go"]').disabled)), '三名不同的船长可选，未选时「启航」不可用', r);
  await o.p.click('.cap:nth-child(2)'); await o.step(6);
  await shot(o, '02-选择船长');
  await o.p.click('[data-act="go"]'); await o.step(40);
  let g = await G(o);
  ok(g.stage === 'recruit' && g.round === 1 && g.mode === 'full', '启航后进入第 1 轮招募', r);
  const players = await o.p.evaluate(() => STD.Session.G.players.map((p) => ({ name: p.name, hero: p.hero, ai: p.ai })));
  r.players = players; r.seed = g.seed;
  ok(players.length === 8 && players.slice(1).every((p) => p.ai && p.hero), '八个席位，七名电脑各有风格与船长', r);
  /* 三次教学提示 */
  const hint = () => o.p.evaluate(() => (document.getElementById('hint').hidden ? null : document.getElementById('hint-text').textContent.slice(0, 1)));
  ok((await hint()) === '①', '首次游玩出现第 ① 条提示（招募）', r);
  await shot(o, '03-第1轮-教学提示1');
  await o.buy(0, 0); await o.step(10);
  ok((await hint()) === '②', '招募后出现第 ② 条提示（部署）', r);
  await shot(o, '04-教学提示2');
  await o.dragDrop({ zone: 'bench', idx: 0 }, { zone: 'deck', idx: 0 }); await o.step(10);
  ok((await hint()) === '③', '上甲板后出现第 ③ 条提示（出航）', r);
  await shot(o, '05-教学提示3');
  /* 第 1 轮：1 倍速看完 */
  await o.p.click('#btn-battle'); await o.step(150);
  ok((await hint()) === null && !(await o.p.evaluate(() => document.getElementById('speedctl').hidden)), '出航后提示收起，出现 1×/2×/跳过', r);
  await shot(o, '06-交锋-速度控制');
  for (let k = 0; k < 3000; k++) { await o.step(6); if (await o.p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy)) break; }
  await o.step(20);
  await shot(o, '07-第1轮结算');
  await o.p.click('#btn-reset'); await o.step(8);
  ok((await o.p.evaluate(() => STD.Screens.current)) === 'report', '点「战报」打开完整战报', r);
  await shot(o, '08-战报');
  await o.p.keyboard.press('Escape'); await o.step(6);
  ok((await o.p.evaluate(() => STD.Screens.current)) === null, 'Esc 关闭战报', r);
  await next(o);
  ok((await o.p.evaluate(() => STD.Store.get('tutorialDone', false))) === true, '走完三步后记下「教学已完成」', r);
  /* 之后每轮：偶尔升级，招募上阵；第 2 轮起 2 倍速，第 4 轮起跳过 */
  let shotMid = false, shotRep = false;
  for (let guard = 0; guard < 40; guard++) {
    g = await G(o); if (g.stage !== 'recruit') break;
    const s = await o.state();
    if (s.round >= 3 && s.round % 2 === 1 && s.tier < 4 && s.gold >= s.upCost + 3) { await o.p.click('#btn-upgrade'); await o.step(10); }
    await o.autoRecruit(4);
    if (s.round === 2) { await o.p.click('#btn-freeze'); await o.step(6); }
    if (s.round === 5 && !shotMid) { shotMid = true; await o.step(30); await shot(o, '09-第5轮-排名与侦察'); }
    const before = await G(o);
    if (s.round === 2) { await o.p.click('#btn-battle'); await o.step(20); await o.p.click('#btn-speed2'); await o.step(4); for (let k = 0; k < 3000; k++) { await o.step(6); if (await o.p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy)) break; } await o.step(20); }
    else await sail(o, s.round >= 4 ? 40 + (s.round % 5) * 45 : null);
    g = await G(o);
    r.rounds.push({ round: s.round, hp: g.hp, stage: g.stage, bad: g.bad, saveSeq: g.save.seq });
    if (g.bad) ok(false, '第 ' + s.round + ' 轮不变量被破坏', r);
    if (s.round === 6 && !shotRep && g.stage === 'result') { shotRep = true; await o.p.click('#btn-reset'); await o.step(8); await shot(o, '10-第6轮战报'); await o.p.click('[data-act="close"]'); await o.step(6); }
    if (g.stage === 'result') await next(o); else break;
  }
  g = await G(o);
  r.endStage = g.stage; r.endRound = g.round;
  if (g.stage === 'out') {
    await o.step(80);
    await shot(o, '11-出局提示');
    await o.p.click('#btn-battle'); await o.step(20);
  } else if (g.stage === 'over') await o.step(90);
  g = await G(o);
  ok(g.stage === 'over' && g.screen === 'final' && g.place >= 1, '对局结束后显示最终排名（第 ' + g.place + ' 名）', r);
  r.place = g.place; r.finalRound = g.round;
  const fin = await o.p.evaluate(() => [...document.querySelectorAll('.final li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()));
  ok(fin.length === 8, '排名表列出 8 人', r); r.final = fin;
  await shot(o, '12-最终排名');
  const replay = await o.p.evaluate(() => { const R = STD.Rules, s = R.create(STD.Session.opt); let bad = 0; STD.Session.log.forEach((c) => { if (!R.exec(s, c).ok) bad++; }); return { same: R.digest(s) === R.digest(STD.Session.G), bad, cmds: STD.Session.log.length }; });
  ok(replay.same && replay.bad === 0, '整局命令日志回放后状态摘要一致（' + replay.cmds + ' 条命令）', r); r.replay = replay;
  /* 再来一局 */
  await o.p.click('[data-act="again"]'); await o.step(10);
  ok((await o.p.evaluate(() => STD.Screens.current)) === 'captain', '「再来一局」回到选船长', r);
  await o.p.click('.cap:nth-child(1)'); await o.step(4); await o.p.click('[data-act="go"]'); await o.step(40);
  g = await G(o);
  ok(g.stage === 'recruit' && g.round === 1 && g.seed !== r.seed && (await hint()) === null, '新的一局从第 1 轮开始、换了种子，且不再弹教学', r);
  const cnt = await o.p.evaluate(() => STD.debug.counts());
  r.countsAfterRestart = cnt;
  await shot(o, '13-再来一局');
  await o.ctx.close();
  console.log('走通一局：', r.rounds.length, '轮后', r.endStage, '，最终第', r.place, '名；检查', r.checks.filter((c) => c.pass).length + '/' + r.checks.length);
}

/* 同一局、同样的招募操作，四种看法：1 倍速、2 倍速、每场跳过、中途退出读档重播。比较每轮结算摘要 */
async function partModes(b) {
  const r = rep.modes = {};
  const SEED = 'modes-1', ROUNDS = 6;
  const run = async (mode) => {
    const ctx = { log };
    const o = await D.open(b, 1280, 720, Object.assign({ query: '?scene=full&seed=' + SEED + '&hero=gordon' }, ctx));
    await o.setManual(true); await o.step(20);
    const rows = []; let frames = 0, o2 = o, reloaded = false;
    for (let i = 0; i < ROUNDS; i++) {
      let g = await G(o2); if (g.stage !== 'recruit') break;
      await o2.p.evaluate(() => { STD.Game.tut = null; STD.Game.hideHint(); STD.Game.autoTurn('steady'); });
      await o2.step(10);
      if (mode === '2x') { await o2.p.click('#btn-battle'); await o2.step(2); await o2.p.click('#btn-speed2'); let f = 2; for (let k = 0; k < 3000; k++) { await o2.step(4); f += 4; if (await o2.p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy)) break; } frames += f; await o2.step(16); }
      else if (mode === 'skip') frames += await sail(o2, [0, 12, 60, 110, 170, 260][i % 6]);
      else if (mode === 'reload' && i === 3 && !reloaded) {
        /* 交锋演到一半直接关掉页面，再打开，点「继续航程」 */
        reloaded = true;
        await o2.p.click('#btn-battle'); await o2.step(120);
        const mid = await o2.p.evaluate(() => ({ stage: STD.Game.stage, slots: STD.Save.SLOTS.map((k) => { const u = STD.Save.unpack(localStorage.getItem(k) || ''); return u.ok ? { seq: u.seq, stage: u.data.stage, round: u.data.G.round } : null; }) }));
        r.midExit = mid;
        await o2.p.goto('about:blank'); await o2.p.goto('file://' + path.join(D.root, 'index.html')); await o2.p.waitForFunction(() => document.body.classList.contains('ready'));
        await o2.setManual(true); await o2.step(20);
        r.midExit.title = await o2.p.evaluate(() => document.querySelector('[data-act="continue"] small').textContent);
        await shot(o2, '读档-标题页-继续航程', '.');
        await o2.p.click('[data-act="continue"]');
        for (let k = 0; k < 3000; k++) { await o2.step(6); if (await o2.p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy)) break; }
        await o2.step(16);
      } else frames += await sail(o2);
      g = await G(o2);
      const hp = await o2.p.evaluate(() => STD.Session.G.players.map((p) => p.hp));
      rows.push({ round: i + 1, digest: g.digest, hp, stage: g.stage });
      if (g.stage === 'result') await next(o2); else break;
    }
    await o.ctx.close();
    return { rows, frames };
  };
  const a = await run('1x'), c = await run('2x'), d = await run('skip'), e = await run('reload');
  const key = (x) => JSON.stringify(x.rows);
  r.rows = a.rows.map((x) => ({ round: x.round, digest: x.digest, myHp: x.hp[0] }));
  r.frames = { '1x': a.frames, '2x': c.frames, skip: d.frames };
  r.same = { '2x': key(c) === key(a), skip: key(d) === key(a), reload: key(e) === key(a) };
  ok(r.same['2x'], '2 倍速与 1 倍速每轮结算摘要一致', r);
  ok(r.same.skip, '每场都跳过与 1 倍速每轮结算摘要一致', r);
  ok(r.same.reload, '交锋中途退出、读档重播后每轮结算摘要一致（耐久没有重复扣）', r);
  ok(r.midExit && r.midExit.stage === 'battle' && r.midExit.slots.some((s) => s && s.stage === 'pending-sail'), '交锋期间本机最新存档是出航前快照', r);
  ok(c.frames < a.frames * 0.62 && d.frames < c.frames, '演出时长：2 倍速约为一半，跳过更短（帧数 ' + a.frames + ' / ' + c.frames + ' / ' + d.frames + '）', r);
  console.log('四种看法：', JSON.stringify(r.same), JSON.stringify(r.frames));
}

/* 存档：关闭重开、损坏回退、导出导入（换一个全新的浏览器环境）、坏文件、演示存档、禁用存储 */
async function partSaves(b) {
  const r = rep.saves = {};
  const tmp = path.join(OUT, 'tmp'); fs.mkdirSync(tmp, { recursive: true });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true });
  /* 直接用 drive 的工具：在指定 context 里开页 */
  const open = async (cx, query) => {
    const p = await cx.newPage();
    p.on('console', (m) => { if (m.type() === 'error') log.push('saves ' + m.text()); }); p.on('pageerror', (e) => log.push('saves pageerror ' + e.message));
    p.on('request', (q) => { const u = q.url(); if (!u.startsWith('file://') && !u.startsWith('blob:')) log.push('外部请求 ' + u); });
    await p.goto('file://' + path.join(D.root, 'index.html') + (query || '')); await p.waitForFunction(() => document.body.classList.contains('ready'));
    return D.attach({ ctx: cx, p, k: 1, log, w: 1920, h: 1080 });
  };
  let o = await open(ctx, '?scene=full&seed=save-1&hero=flo');
  await o.setManual(true); await o.step(20);
  await o.p.evaluate(() => { STD.Game.tut = null; STD.Game.hideHint(); });
  for (let i = 0; i < 3; i++) { await o.autoRecruit(3); await sail(o, 30); await next(o); }
  await o.buy(0, 3); await o.step(10);
  const before = await G(o), st0 = await o.state();
  ok(before.save.ok && before.save.seq > 10, '本机存储可用，自动存档在持续写入（第 ' + before.save.seq + ' 次）', r);
  /* 关闭重开 */
  await o.p.close();
  o = await open(ctx, ''); await o.setManual(true); await o.step(20);
  const label = await o.p.evaluate(() => document.querySelector('[data-act="continue"] small').textContent);
  await o.p.click('[data-act="continue"]'); await o.step(30);
  let g = await G(o);
  ok(g.digest === before.digest && g.round === before.round && g.stage === 'recruit', '关闭页面重开后「继续航程」回到同一状态（' + label + '）', r);
  r.reopen = { label, round: g.round };
  /* 导出 */
  await o.p.click('#btn-settings'); await o.step(4);
  await shot(o, '存档-设置面板', '.');
  const [dl] = await Promise.all([o.p.waitForEvent('download'), o.p.click('#btn-export')]);
  const file = path.join(tmp, 'export.json'); await dl.saveAs(file);
  r.exportName = dl.suggestedFilename(); r.exportBytes = fs.statSync(file).size;
  ok(r.exportBytes > 1000 && /^StarTideDock-R\d+-.*\.json$/.test(r.exportName), '「导出存档」下载了一个 JSON 文件（' + r.exportName + '，' + r.exportBytes + ' 字节）', r);
  await o.p.click('#btn-settings-close'); await o.step(4);
  /* 损坏较新的一份 → 退回另一份 */
  const fb = await o.p.evaluate(() => {
    const S = STD.Save, recs = S.SLOTS.map((k) => S.unpack(localStorage.getItem(k)));
    const newer = recs[0].seq > recs[1].seq ? 0 : 1, t = localStorage.getItem(S.SLOTS[newer]);
    localStorage.setItem(S.SLOTS[newer], t.slice(0, Math.floor(t.length * 0.6)));
    return { newerSeq: recs[newer].seq, olderSeq: recs[1 - newer].seq, olderDigest: recs[1 - newer].data.digest };
  });
  await o.p.reload(); await o.p.waitForFunction(() => document.body.classList.contains('ready')); await o.setManual(true); await o.step(20);
  const foot = await o.p.evaluate(() => document.querySelector('.title .foot').textContent);
  await shot(o, '存档-损坏回退-标题页', '.');
  await o.p.click('[data-act="continue"]'); await o.step(30);
  g = await G(o);
  ok(g.digest === fb.olderDigest && /退回/.test(foot), '较新的存档被截断后，自动退回上一份有效记录并提示（序号 ' + fb.newerSeq + ' → ' + fb.olderSeq + '）', r);
  r.fallback = { foot, from: fb.newerSeq, to: fb.olderSeq };
  /* 两份都坏 */
  await o.p.evaluate(() => STD.Save.SLOTS.forEach((k) => localStorage.setItem(k, '{"坏":1}')));
  await o.p.reload(); await o.p.waitForFunction(() => document.body.classList.contains('ready')); await o.setManual(true); await o.step(10);
  ok(await o.p.evaluate(() => document.querySelector('[data-act="continue"]').disabled), '两份都损坏时「继续航程」不可用，仍可开新局', r);
  /* 坏文件导入：状态不变并说明原因 */
  const badFile = path.join(tmp, 'bad.json'); const good = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(badFile, good.replace(/\\"gold\\":(\d+)/, '\\"gold\\":77'));
  await o.p.setInputFiles('#file-import', badFile); await o.step(10);
  const toast1 = await o.p.evaluate(() => ({ text: document.getElementById('toast').textContent, hidden: document.getElementById('toast').hidden, screen: STD.Screens.current }));
  ok(!toast1.hidden && /导入失败/.test(toast1.text) && toast1.screen === 'title', '导入被改动过的文件：拒绝并说明原因（' + toast1.text + '）', r);
  await shot(o, '存档-导入失败提示', '.');
  const notJson = path.join(tmp, 'note.json'); fs.writeFileSync(notJson, '这不是存档');
  await o.p.setInputFiles('#file-import', notJson); await o.step(10);
  ok(/导入失败/.test(await o.p.evaluate(() => document.getElementById('toast').textContent)), '导入非 JSON 文件：拒绝', r);
  await o.p.close();
  /* 换一个全新的浏览器环境（独立存储）导入刚才导出的文件 */
  const ctx2 = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  let o2 = await open(ctx2, ''); await o2.setManual(true); await o2.step(10);
  ok(await o2.p.evaluate(() => document.querySelector('[data-act="continue"]').disabled), '新环境里没有存档', r);
  await o2.p.setInputFiles('#file-import', file); await o2.step(30);
  g = await G(o2);
  ok(g.digest === before.digest && g.stage === 'recruit' && g.screen === null, '在另一个浏览器环境导入导出的文件，回到同一状态', r);
  const st1 = await o2.state();
  ok(JSON.stringify(st1) === JSON.stringify(st0), '导入后的金币、候选、甲板、候场舱与导出前逐项相同', r);
  await shot(o2, '存档-跨环境导入后', '.');
  /* 导入后还能继续玩，并且已落到这个环境的本机存档里 */
  await o2.autoRecruit(2); await sail(o2, 30);
  g = await G(o2); ok(g.bad === 0 && (g.stage === 'result' || g.stage === 'out' || g.stage === 'over') && g.save.ok, '导入后可以继续对局并自动存档', r);
  /* 演示存档：按钮与文件两条路 */
  await o2.p.reload(); await o2.p.waitForFunction(() => document.body.classList.contains('ready')); await o2.setManual(true); await o2.step(10);
  await o2.p.click('[data-act="demo"]'); await o2.step(40);
  const dg = await G(o2);
  ok(dg.stage === 'recruit' && dg.round === 8 && dg.bad === 0, '标题页「载入演示存档」直接进入第 8 轮招募', r);
  await shot(o2, '演示存档-载入后', '.');
  await o2.autoRecruit(2); await sail(o2); const dg2 = await G(o2);
  ok(dg2.bad === 0 && dg2.stage !== 'battle', '演示存档载入后能正常出航结算', r);
  await o2.p.close(); await ctx2.close();
  const ctx3 = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  let o3 = await open(ctx3, ''); await o3.setManual(true); await o3.step(10);
  await o3.p.setInputFiles('#file-import', path.join(D.root, 'saves', 'demo-midgame.json')); await o3.step(40);
  const dg3 = await G(o3);
  ok(dg3.digest === dg.digest, 'saves/demo-midgame.json 经「导入存档」得到与按钮相同的局面', r);
  r.demo = { round: dg.round, hp: dg.hp, digest: dg.digest };
  await o3.p.close(); await ctx3.close();
  /* 禁用存储：两种失败方式 */
  r.noStorage = {};
  for (const kind of ['拒绝访问', '写入即抛错']) {
    const cx = await b.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true });
    await cx.addInitScript((kind) => {
      if (kind === '拒绝访问') Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
      else Storage.prototype.setItem = function () { throw new DOMException('quota', 'QuotaExceededError'); };
    }, kind);
    const o4 = await open(cx, ''); await o4.setManual(true); await o4.step(10);
    const foot4 = await o4.p.evaluate(() => ({ text: document.querySelector('.title .foot').textContent, warn: document.querySelector('.title .foot').classList.contains('warn'), ok: STD.Save.available }));
    ok(!foot4.ok && foot4.warn && /导出存档/.test(foot4.text), '禁用存储（' + kind + '）：标题页明确提示手动保存', r);
    if (kind === '拒绝访问') await shot(o4, '禁用存储-标题页', '.');
    await newGame(o4, 1);
    await o4.p.evaluate(() => { STD.Game.tut = null; STD.Game.hideHint(); });
    await o4.buy(0, 0); await o4.step(6);
    const toast = await o4.p.evaluate(() => document.getElementById('toast').textContent);
    await o4.dragDrop({ zone: 'bench', idx: 0 }, { zone: 'deck', idx: 0 });
    await sail(o4, 40); await next(o4); await o4.autoRecruit(2); await sail(o4, 40);
    const g4 = await G(o4);
    ok(g4.bad === 0 && g4.round === 2 && !g4.save.ok, '禁用存储（' + kind + '）：照常打到第 2 轮结算', r);
    await o4.p.click('#btn-settings'); await o4.step(4);
    const note = await o4.p.evaluate(() => document.getElementById('save-note').textContent);
    const [dl4] = await Promise.all([o4.p.waitForEvent('download'), o4.p.click('#btn-export')]);
    const f4 = path.join(tmp, 'nostorage.json'); await dl4.saveAs(f4);
    const chk = await o4.p.evaluate((t) => { const u = STD.Save.unpack(t); return u.ok ? u.data.G.round : u.reason; }, fs.readFileSync(f4, 'utf8'));
    ok(chk === 2 && /导出/.test(note), '禁用存储（' + kind + '）：仍能导出有效存档；设置里说明「' + note + '」', r);
    if (kind === '拒绝访问') await shot(o4, '禁用存储-设置说明', '.');
    r.noStorage[kind] = { foot: foot4.text, toast, note };
    await cx.close();
  }
  await ctx.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('存档：检查', r.checks.filter((c) => c.pass).length + '/' + r.checks.length);
}

/* 电脑代管玩家席位跑 100 局，另加「什么都不做」的 6 局用来覆盖玩家首个出局 */
async function partAuto(b) {
  const r = rep.auto = {};
  const o = await D.open(b, 1280, 720, { log });
  await o.wait(300);
  const t0 = Date.now();
  const res = await o.p.evaluate(() => STD.Game.autoRun(100, { seed: 'acc' }));
  r.ms = Date.now() - t0;
  const places = [0, 0, 0, 0, 0, 0, 0, 0]; res.forEach((x) => places[x.place - 1]++);
  r.games = res.length; r.places = places; r.rounds = { avg: +(res.reduce((a, x) => a + x.rounds, 0) / res.length).toFixed(1), min: Math.min(...res.map((x) => x.rounds)), max: Math.max(...res.map((x) => x.rounds)) };
  r.champion = places[0]; r.firstOut = res.filter((x) => x.firstOut).length; r.withGhost = res.filter((x) => x.anyGhost).length; r.myGhostFights = res.reduce((a, x) => a + x.ghostFights, 0);
  r.cmds = res.reduce((a, x) => a + x.cmds, 0);
  r.byStyle = {}; res.forEach((x) => { const s = r.byStyle[x.style] = r.byStyle[x.style] || { n: 0, sum: 0, win: 0 }; s.n++; s.sum += x.place; if (x.place === 1) s.win++; });
  Object.keys(r.byStyle).forEach((k) => { r.byStyle[k].avgPlace = +(r.byStyle[k].sum / r.byStyle[k].n).toFixed(2); delete r.byStyle[k].sum; });
  r.byHero = {}; res.forEach((x) => { const s = r.byHero[x.hero] = r.byHero[x.hero] || { n: 0, sum: 0 }; s.n++; s.sum += x.place; });
  Object.keys(r.byHero).forEach((k) => { r.byHero[k].avgPlace = +(r.byHero[k].sum / r.byHero[k].n).toFixed(2); delete r.byHero[k].sum; });
  ok(res.every((x) => x.over && x.stage === 'over' && x.bad === 0 && x.replay), '100 局全部终局，不变量无破坏，命令日志回放一致', r);
  ok(r.champion > 0, '其中玩家席位夺冠 ' + r.champion + ' 局', r);
  ok(r.withGhost > 50, '出现过奇数人配对（残影对局）的有 ' + r.withGhost + ' 局；其余对局的存活人数始终是偶数', r);
  const idle = await o.p.evaluate(() => STD.Game.autoRun(6, { seed: 'idle', style: 'idle' }));
  r.idle = idle.map((x) => ({ place: x.place, rounds: x.rounds, firstOut: x.firstOut }));
  ok(idle.every((x) => x.over && x.bad === 0 && x.replay) && idle.some((x) => x.firstOut), '玩家什么都不做的 6 局：全部正常终局，其中 ' + idle.filter((x) => x.firstOut).length + ' 局玩家第一个出局', r);
  r.firstOutTotal = r.firstOut + idle.filter((x) => x.firstOut).length;
  await o.wait(200);
  const c = await o.p.evaluate(() => ({ counts: STD.debug.counts(), screen: STD.Screens.current, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }));
  r.after = c;
  ok(c.screen === 'final' && c.counts.fx === 0, '连续 106 局后停在最终排名，粒子清零（立牌 ' + c.counts.tokens + '，JS 堆约 ' + c.heap + ' MB）', r);
  await shot(o, '代管100局后-最终排名', '.');
  /* 可见的代管：?auto=1 让电脑替玩家操作，看得见演出 */
  const o2 = await D.open(b, 1280, 720, { query: '?scene=full&seed=watch-1&auto=1', log });
  await o2.p.evaluate(() => STD.Game.setSpeed(2));
  await o2.p.waitForFunction(() => STD.Session.state.round >= 3 || STD.Game.stage === 'over', null, { timeout: 120000 });
  const g2 = await G(o2);
  ok(g2.round >= 3 && g2.bad === 0, '?auto=1 可见代管：实时走到第 3 轮', r);
  await o2.ctx.close(); await o.ctx.close();
  console.log('代管 100 局：', r.ms, 'ms，名次分布', JSON.stringify(places), '，首个出局合计', r.firstOutTotal);
}

/* 可选倒计时 */
async function partTimer(b) {
  const r = rep.timer = {};
  const o = await D.open(b, 1920, 1080, { query: '?scene=full&seed=timer-1&hero=gordon', log });
  await o.setManual(true); await o.step(20);
  let g = await G(o);
  ok(g.timer === null && !/剩/.test(await o.p.evaluate(() => document.getElementById('phase-text').textContent)), '默认不限时', r);
  await o.p.evaluate(() => { STD.Game.tut = null; STD.Game.hideHint(); });
  await o.p.click('#btn-settings'); await o.step(4); await o.p.click('#opt-timer'); await o.step(4); await o.p.click('#btn-settings-close'); await o.step(4);
  g = await G(o); ok(g.timer > 59500 && g.timer <= 60000, '在设置里打开倒计时后，本轮从 60 秒开始（关闭面板 4 帧后剩 ' + Math.round(g.timer) + ' ms）', r);
  await o.buy(0, 0); await o.dragDrop({ zone: 'bench', idx: 0 }, { zone: 'deck', idx: 0 });
  await o.step(60 * 51);
  const txt = await o.p.evaluate(() => document.getElementById('phase-text').textContent);
  ok(/⚠ 剩 \d 秒/.test(txt), '最后 10 秒带警示符号与变色：' + txt, r);
  await shot(o, '倒计时-最后10秒', '.');
  /* 打开设置时倒计时暂停 */
  await o.p.click('#btn-settings'); await o.step(4); const t1 = (await G(o)).timer; await o.step(120); const t2 = (await G(o)).timer; await o.p.click('#btn-settings-close'); await o.step(4);
  ok(t1 === t2, '打开设置面板时倒计时暂停', r);
  await o.step(60 * 9);
  g = await G(o);
  ok(g.stage === 'battle' || g.stage === 'result', '时间到自动出航（当前 ' + g.stage + '）', r);
  for (let k = 0; k < 3000; k++) { await o.step(6); if (await o.p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy)) break; }
  await next(o); g = await G(o);
  ok(g.timer > 58000 && g.round === 2, '下一轮重新计时', r);
  await o.ctx.close();
  console.log('倒计时：检查', r.checks.filter((c) => c.pass).length + '/' + r.checks.length);
}

/* 三档分辨率下的新页面与字号 */
async function partSizes(b) {
  const r = rep.sizes = {};
  for (const [w, h] of [[1280, 720], [2560, 1440]]) {
    const o = await D.open(b, w, h, { log }); await o.setManual(true); await o.step(20);
    await shot(o, '01-标题页');
    await o.p.click('[data-act="new"]'); await o.step(8); await o.p.click('.cap:nth-child(1)'); await o.step(4);
    await shot(o, '02-选择船长');
    const px = (sel) => o.p.evaluate(([sel, k]) => { const el = document.querySelector(sel); return el ? +(parseFloat(getComputedStyle(el).fontSize) * k).toFixed(1) : null; }, [sel, o.k]);
    const sz = { 船长名: await px('.cap b'), 船长能力: await px('.cap p'), 能力说明: await px('.cap p.why') };
    await o.p.click('[data-act="go"]'); await o.step(40);
    await o.p.evaluate(() => { STD.Game.tut = null; STD.Game.hideHint(); });
    for (let i = 0; i < 2; i++) { await o.autoRecruit(3); await sail(o, 40); await next(o); }
    await o.autoRecruit(2);
    await shot(o, '03-第3轮招募');
    Object.assign(sz, { 排名耐久: await px('.rank li .hp'), 排名名字: await px('.rank li'), 对手说明: await px('.route-opp small'), 经济提示: await px('.route-eco'), 经济数字: await px('.route-eco b') });
    await o.p.click('#btn-battle'); await o.step(200);
    sz.速度按钮 = await px('#btn-speed1');
    await shot(o, '04-交锋');
    await o.p.click('#btn-skip'); await o.step(30);
    await o.p.click('#btn-reset'); await o.step(8);
    Object.assign(sz, { 战报标题: await px('.report .head b'), 战报要点: await px('.report .facts'), 战报明细: await px('.report .log') });
    await shot(o, '05-战报');
    await o.p.click('[data-act="close"]'); await o.step(4);
    await o.p.evaluate(() => STD.Game.autoRun(1, { seed: 'size' })); await o.step(10);
    Object.assign(sz, { 排名页名次: await px('.final li .pl'), 排名页正文: await px('.final li'), 排名页战绩: await px('.final li .rec') });
    await shot(o, '06-最终排名');
    r[w + 'x' + h] = sz;
    if (w === 1280) { const small = Object.entries(sz).filter(([k, v]) => v != null && v < 14); ok(small.length === 0, '720p 下新界面的文字都不小于 14px' + (small.length ? '：' + JSON.stringify(small) : ''), r); ok(sz.排名耐久 >= 18 && sz.经济数字 >= 14, '720p 下排名耐久数字 ' + sz.排名耐久 + 'px', r); }
    await o.ctx.close();
  }
  console.log('字号：', JSON.stringify(r['1280x720']));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await D.launch();
  try {
    if (on('tests')) await partTests(b);
    if (on('flow')) await partFlow(b);
    if (on('modes')) await partModes(b);
    if (on('saves')) await partSaves(b);
    if (on('auto')) await partAuto(b);
    if (on('timer')) await partTimer(b);
    if (on('sizes')) await partSizes(b);
  } finally { await b.close(); }
  rep.consoleErrors = (rep.consoleErrors || []).concat(log.filter((l) => !/^外部请求/.test(l))).slice(-50);
  rep.externalRequests = (rep.externalRequests || []).concat(log.filter((l) => /^外部请求/.test(l))).slice(-50);
  if (!want.length) { rep.consoleErrors = log.filter((l) => !/^外部请求/.test(l)); rep.externalRequests = log.filter((l) => /^外部请求/.test(l)); }
  const all = []; Object.keys(rep).forEach((k) => { if (rep[k] && Array.isArray(rep[k].checks)) rep[k].checks.forEach((c) => all.push(Object.assign({ part: k }, c))); });
  rep.summary = { checks: all.length, passed: all.filter((c) => c.pass).length, failed: all.filter((c) => !c.pass).map((c) => c.part + '：' + c.what), consoleErrors: rep.consoleErrors.length, externalRequests: rep.externalRequests.length };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(rep, null, 1));
  console.log('合计检查 ' + rep.summary.passed + '/' + rep.summary.checks + '，控制台错误 ' + rep.summary.consoleErrors + '，外部请求 ' + rep.summary.externalRequests);
  if (rep.summary.failed.length) console.log('未通过：\n  ' + rep.summary.failed.join('\n  '));
})().catch((e) => { console.error(e); process.exit(1); });
