/* 第 4 步验收：node tools/accept-step4.js [部分…]
   部分：tests toggle flow hints modes saves auto sizes（不写则全部）。产出写入 shots/step4/。
   全程 file:// 打开、真实指针事件；「代管若干局」直接调用页面内的 STD.Game.autoRun，逐轮对比里的招募由页面内的电脑打法代管。 */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const D = require('./lib/drive');
const OUT = path.join(D.root, 'shots', 'step4');
const want = process.argv.slice(2), on = (k) => !want.length || want.includes(k);
const rep = fs.existsSync(path.join(OUT, 'report.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'report.json'), 'utf8')) : {};
const log = [];
const shot = async (o, name, dir) => { const d = path.join(OUT, dir || o.w + 'x' + o.h); fs.mkdirSync(d, { recursive: true }); await o.p.screenshot({ path: path.join(d, name + '.jpg'), type: 'jpeg', quality: 90 }); };
const G = (o) => o.p.evaluate(() => Object.assign(STD.debug.game(), { bad: STD.debug.check().length }));
const ok = (cond, msg, bag) => { (bag.checks = bag.checks || []).push({ pass: !!cond, what: msg }); if (!cond) console.log('  ✕ ' + msg); };
const tide = (o) => o.p.evaluate(() => {
  const el = document.getElementById('tide'), me = STD.Session.G ? STD.Session.G.players[STD.Session.me] : null;
  return { hidden: el.hidden, cls: el.className, cards: [...el.querySelectorAll('.tide-card')].map((c) => ({ id: c.dataset.route, pressed: c.getAttribute('aria-pressed'), who: c.querySelector('small').textContent, name: c.querySelector('b').textContent })),
    chip: el.querySelector('.tide-chip') ? el.querySelector('.tide-chip').textContent : null, vs: [...el.querySelectorAll('.tide-vs .tide-chip')].map((c) => c.textContent),
    route: me && me.route, left: me && me.routeLeft, proj: STD.Tokens.proj.map((p) => p.zone + p.idx + ':' + p.route), nums: STD.Tokens.slotNums, round: STD.Session.G ? STD.Session.G.round : 0, on: STD.Session.G ? STD.Session.G.routes : null };
});
async function sail(o, skipAt, onRoute) {
  await o.p.click('#btn-battle');
  let frames = 0; const seen = {};
  for (let g = 0; g < 9000; g++) {
    await o.step(onRoute ? 2 : 4); frames += onRoute ? 2 : 4;
    if (skipAt != null && frames >= skipAt) { skipAt = null; await o.p.click('#btn-skip'); }
    const st = await o.p.evaluate(() => ({ stage: STD.Game.stage, busy: STD.Director.busy, last: STD.Director.log.slice(-2).map((x) => x.tag + (x.kind ? ':' + x.kind : '')) }));
    if (onRoute) { const t = st.last.find((x) => /^route:/.test(x)); if (t && !seen[t]) { seen[t] = 1; await o.step(5); frames += 5; await onRoute(t.slice(6)); } }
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
const quiet = (o) => o.p.evaluate(() => { STD.Game.tut = null; STD.Store.set('tutorialDone', true); STD.Game.hideHint(); });

async function partTests(b) {
  const node = execFileSync('node', [path.join(D.root, 'tools', 'run-tests.js')], { encoding: 'utf8' }).split('\n')[0];
  const o = await D.open(b, 1280, 720, { page: 'tests.html', noReady: true, log });
  await o.p.waitForFunction(() => document.body.dataset.done === '1', null, { timeout: 120000 });
  const d = await o.p.evaluate(() => Object.assign({}, document.body.dataset, { summary: document.getElementById('summary').textContent }));
  await shot(o, 'tests', '.');
  const r = rep.tests = { node, browser: d.summary, total: +d.total, passed: +d.passed, failed: +d.failed };
  ok(r.failed === 0 && r.total >= 94 && r.passed === r.total, 'tests.html 双击打开全部通过（' + r.passed + '/' + r.total + '）', r);
  ok(/失败 0/.test(node), 'Node 下同一套测试全部通过：' + node, r);
  console.log('测试：', node, '｜浏览器', d.summary);
  await o.ctx.close();
}

/* 开关：选船长页上用真实点击打开、关闭；选择会记住；关闭时整局没有任何航线界面 */
async function partToggle(b) {
  const r = rep.toggle = {};
  const o = await D.open(b, 1920, 1080, { log });
  await o.setManual(true); await o.step(10);
  await o.p.click('[data-act="new"]'); await o.step(8);
  const t0 = await o.p.evaluate(() => document.querySelector('[data-act="routes"]').getAttribute('aria-checked'));
  ok(t0 === 'false', '开关默认关闭', r);
  await shot(o, '01-选船长-航线开关-关');
  await o.p.click('[data-act="routes"]'); await o.step(4);
  const t1 = await o.p.evaluate(() => ({ checked: document.querySelector('[data-act="routes"]').getAttribute('aria-checked'), text: document.querySelector('[data-act="routes"] b').textContent, stored: STD.Store.get('routes', null) }));
  ok(t1.checked === 'true' && /开/.test(t1.text) && t1.stored === true, '点一下打开，文字变为「开」，并记到本机设置', r);
  await o.p.click('.cap:nth-child(1)'); await o.step(4);
  await shot(o, '02-选船长-航线开关-开');
  await o.p.click('[data-act="go"]'); await o.step(30); await quiet(o);
  const s1 = await tide(o);
  ok(s1.on === true && !s1.hidden && /第 3 轮公开/.test(s1.chip || ''), '开启后第 1 轮显示「第 3 轮公开」的提示，甲板出现 1–6 号位编号', r);
  ok(s1.nums === true, '甲板号位编号已画出', r);
  await shot(o, '03-第1轮-航线提示与号位');
  /* 回标题再开一局：开关保持上次的选择；关掉后开局 */
  await o.p.click('#btn-settings'); await o.step(4); await o.p.click('#btn-title'); await o.step(10);
  await o.p.click('[data-act="new"]'); await o.step(8);
  const t2 = await o.p.evaluate(() => document.querySelector('[data-act="routes"]').getAttribute('aria-checked'));
  ok(t2 === 'true', '再开一局时开关保持上次的「开」', r);
  await o.p.focus('[data-act="routes"]'); await o.p.keyboard.press('Space'); await o.step(4);
  const t3 = await o.p.evaluate(() => document.querySelector('[data-act="routes"]').getAttribute('aria-checked'));
  ok(t3 === 'false', '键盘空格也能切换（关）', r);
  await o.p.click('.cap:nth-child(2)'); await o.step(4); await o.p.click('[data-act="go"]'); await o.step(30); await quiet(o);
  const rows = [];
  for (let i = 0; i < 4; i++) {
    const s = await tide(o); rows.push({ round: s.round, hidden: s.hidden, proj: s.proj.length, nums: s.nums, on: s.on });
    await o.p.evaluate(() => STD.Game.autoTurn('steady')); await o.step(8);
    await sail(o, 6);
    const ev = await o.p.evaluate(() => (STD.Game.report ? STD.Game.report.routes : 'none'));
    rows[rows.length - 1].report = ev;
    if ((await G(o)).stage !== 'result') break;
    await next(o);
  }
  r.offRows = rows;
  ok(rows.length === 4 && rows.every((x) => x.on === false && x.hidden && x.proj === 0 && !x.nums), '关闭时打到第 4 轮：没有航线面板、没有投影、没有号位编号', r);
  ok(rows.every((x) => !x.report || (x.report.mine === null && x.report.foe === null)), '关闭时战报里没有航线条目', r);
  await shot(o, '04-开关关闭-第5轮');
  console.log('开关：', JSON.stringify({ t0, t1, t2, t3 }), '关闭局', JSON.stringify(rows.map((x) => x.round)));
  await o.ctx.close();
}

/* 流程：真实指针打到第 3 轮 → 三选一 → 悬停预览 → 未选出航的提醒 → 选定 → 改选 → 交锋触发 → 战报 → 剩余场数 → 第 6 轮再公开 */
async function partFlow(b) {
  const r = rep.flow = { rounds: [] };
  const o = await D.open(b, 1920, 1080, { query: '?scene=full&seed=tide-flow-2&hero=gordon&routes=1', log });
  await o.setManual(true); await o.step(20); await quiet(o);
  for (let i = 0; i < 2; i++) { await o.autoRecruit(4); await sail(o, 40); await next(o); }
  await o.autoRecruit(4);
  const s3 = await tide(o);
  r.round3 = s3;
  ok(s3.round === 3 && s3.cls === 'cards' && s3.cards.length === 3 && s3.cards.map((c) => c.id).join() === 'tailwind,fog,backflow', '第 3 轮招募开始：甲板上方摊开三张航线卡（顺风 / 雾港 / 回流）', r);
  ok(s3.cards.every((c) => c.who.length > 0), '每张卡都写了按当前甲板谁会受益（或号位没人）：' + s3.cards.map((c) => c.name + '→' + c.who).join('；'), r);
  await shot(o, '05-第3轮-三选一');
  /* 悬停预览投影 */
  const pv = {};
  for (const id of ['tailwind', 'fog', 'backflow']) { await o.p.hover('.tide-card.r-' + id); await o.step(8); pv[id] = (await tide(o)).proj; if (id === 'fog') await shot(o, '06-悬停雾港线-甲板投影5-6号位'); if (id === 'tailwind') await shot(o, '06-悬停顺风线-甲板投影1-2号位'); if (id === 'backflow') await shot(o, '06-悬停回流线-投影最左空位'); }
  r.preview = pv;
  ok(pv.tailwind.join() === 'deck0:tailwind,deck1:tailwind', '悬停顺风线：投影落在 1、2 号位', r);
  ok(pv.fog.join() === 'deck4:fog,deck5:fog', '悬停雾港线：投影落在 5、6 号位', r);
  ok(pv.backflow.length === 1 && /^deck\d:backflow$/.test(pv.backflow[0]), '悬停回流线：投影落在最左侧空位（' + pv.backflow.join() + '）', r);
  await o.move(960, 900); await o.step(8);
  ok((await tide(o)).proj.length === 0, '移开后投影消失（还没选）', r);
  /* 没选就点出航：提醒一次，不出航 */
  await o.p.click('#btn-battle'); await o.step(6);
  const warn = await o.p.evaluate(() => ({ stage: STD.Game.stage, toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').textContent }));
  ok(warn.stage === 'recruit' && /航线/.test(warn.toast), '公开轮没选就点出航：提醒一次、不出航（' + warn.toast + '）', r);
  await shot(o, '07-未选航线-出航提醒');
  /* 选顺风，再改选雾港，再改回顺风 */
  await o.p.click('.tide-card.r-tailwind'); await o.step(8);
  const c1 = await tide(o);
  ok(c1.route === 'tailwind' && c1.left === 3 && c1.cls === 'chip' && /顺风线/.test(c1.chip) && /改选/.test(c1.chip), '点选顺风线：收成标签「顺风线 · 本轮起管 3 场 · 改选」', r);
  ok(c1.proj.join() === 'deck0:tailwind,deck1:tailwind', '选定后 1、2 号位保留常驻投影', r);
  await shot(o, '08-已选顺风线-标签与常驻投影');
  await o.p.click('.tide-chip[data-open]'); await o.step(8);
  const c2 = await tide(o);
  ok(c2.cls === 'cards' && c2.cards.find((c) => c.id === 'tailwind').pressed === 'true', '点标签重新摊开，已选的那张带「已选」标记', r);
  await shot(o, '09-改选-已选标记');
  await o.p.click('.tide-card.r-fog'); await o.step(8);
  const c3 = await tide(o);
  ok(c3.route === 'fog' && c3.left === 3, '出航前改选雾港线成功，仍是 3 场', r);
  await o.p.click('.tide-chip[data-open]'); await o.step(6); await o.p.click('.tide-card.r-tailwind'); await o.step(8);
  const cmds = await o.p.evaluate(() => STD.Session.log.filter((c) => c.type === 'route').map((c) => c.route));
  ok(cmds.join() === 'tailwind,fog,tailwind', '三次选择都记进了命令日志（' + cmds.join('→') + '）', r);
  /* 第 3 轮：1 倍速看完，抓航线触发的那一帧 */
  const marks = [];
  await sail(o, null, async (kind) => { marks.push(kind); await shot(o, '10-交锋-' + ({ tailwind: '顺风触发', fog: '雾港触发', backflow: '回流触发' }[kind] || kind)); });
  const bt = await o.p.evaluate(() => { const rp = STD.Game.report, t = document.getElementById('tide'); return { routes: rp.routes, lines: rp.lines.filter((l) => l.kind === 'route').map((l) => l.text), vs: [...t.querySelectorAll('.tide-vs .tide-chip')].map((c) => c.textContent), stage: STD.Game.stage }; });
  r.battle3 = { marks, routes: bt.routes, lines: bt.lines.slice(0, 6), vs: bt.vs };
  ok(bt.vs.length === 2 && /我方：顺风线/.test(bt.vs[0]) && /对方：/.test(bt.vs[1]), '交锋时公开双方的航线：' + bt.vs.join(' / '), r);
  ok(bt.routes.mine && bt.routes.mine.id === 'tailwind' && bt.routes.mine.fired >= 1 && marks.indexOf('tailwind') >= 0, '顺风线在交锋里触发并有演出提示（' + bt.routes.mine.text + '）', r);
  ok(bt.lines.some((l) => /我方航线「顺风线」/.test(l)) && bt.lines.some((l) => /乘顺风线/.test(l)), '战报逐条记录了航线的照顾对象与每次触发', r);
  await shot(o, '11-第3轮结算-双方航线');
  await o.p.click('#btn-reset'); await o.step(10);
  const fact = await o.p.evaluate(() => [...document.querySelectorAll('.report .facts div')].map((d) => d.textContent).find((t) => /^潮汐航线/.test(t)) || '');
  ok(/我方 顺风线/.test(fact), '战报摘要里有「潮汐航线」一栏：' + fact, r);
  await shot(o, '12-战报-航线条目');
  await o.p.keyboard.press('Escape'); await o.step(6);
  /* 第 4、5 轮：标签显示剩余场数，不能改选；第 6 轮再次公开 */
  const chips = [];
  for (let i = 0; i < 3; i++) {
    await next(o); await quiet(o);
    const s = await tide(o); chips.push({ round: s.round, cls: s.cls, chip: s.chip, route: s.route, left: s.left, cards: s.cards.length });
    if (s.round === 4) await shot(o, '13-第4轮-还剩2场');
    if (s.round === 6) { await shot(o, '14-第6轮-再次公开'); break; }
    await o.p.evaluate(() => STD.Game.autoTurn('steady')); await o.step(8);
    await sail(o, 30);
    if ((await G(o)).stage !== 'result') break;
  }
  r.chips = chips;
  ok(chips[0] && chips[0].round === 4 && chips[0].route === 'tailwind' && chips[0].left === 2 && /还剩 2 场/.test(chips[0].chip) && !/改选/.test(chips[0].chip), '第 4 轮：标签显示「还剩 2 场」，不能改选', r);
  ok(chips[1] && chips[1].round === 5 && chips[1].left === 1, '第 5 轮：还剩 1 场', r);
  ok(chips[2] && chips[2].round === 6 && chips[2].cls === 'cards' && chips[2].route === null && chips[2].cards === 3, '第 6 轮：上一条到期，再次摊开三选一', r);
  const replay = await o.p.evaluate(() => { const R = STD.Rules, s = R.create(STD.Session.opt); let bad = 0; STD.Session.log.forEach((c) => { if (!R.exec(s, c).ok) bad++; }); return { same: R.digest(s) === R.digest(STD.Session.G), bad, n: STD.Session.log.length, check: R.check(STD.Session.G).length }; });
  r.replay = replay;
  ok(replay.same && replay.bad === 0 && replay.check === 0, '按命令日志回放（含航线命令）得到同一份状态摘要（' + replay.n + ' 条命令）', r);
  /* 减少动态效果下投影仍然显示 */
  await o.p.click('.tide-card.r-fog'); await o.step(6);
  await o.p.click('#btn-settings'); await o.step(4); await o.p.click('#opt-reduced'); await o.step(4); await o.p.click('#btn-settings-close'); await o.step(10);
  const red = await o.p.evaluate(() => ({ reduced: STD.Fx.reduced, proj: STD.Tokens.proj.length }));
  ok(red.reduced && red.proj === 2, '打开「减少动态效果」后投影照常显示（静止）', r);
  await shot(o, '15-减少动态-雾港投影');
  console.log('流程：第 3 轮触发', marks.join(','), '｜标签', JSON.stringify(chips.map((c) => c.round + ':' + (c.chip || c.cls))), '｜回放', JSON.stringify(replay));
  await o.ctx.close();
}

/* 四种看法（航线开）：1 倍速 / 2 倍速 / 每场跳过 / 交锋中途退出再继续，每轮结算摘要逐轮一致 */
async function partModes(b) {
  const r = rep.modes = {};
  const SEED = 'tide-modes-1', ROUNDS = 7;
  const run = async (mode) => {
    const o = await D.open(b, 1280, 720, { query: '?scene=full&seed=' + SEED + '&hero=vane&routes=1', log });
    await o.setManual(true); await o.step(20);
    const rows = []; let frames = 0, reloaded = false, fired = 0;
    for (let i = 0; i < ROUNDS; i++) {
      let g = await G(o); if (g.stage !== 'recruit') break;
      await o.p.evaluate(() => { STD.Game.tut = null; STD.Game.hideHint(); STD.Game.autoTurn('steady'); });
      await o.step(10);
      const myRoute = await o.p.evaluate(() => STD.Session.state.me.route);
      if (mode === '2x') { await o.p.click('#btn-battle'); await o.step(2); await o.p.click('#btn-speed2'); let f = 2; for (let k = 0; k < 3000; k++) { await o.step(4); f += 4; if (await o.p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy)) break; } frames += f; await o.step(16); }
      else if (mode === 'skip') frames += await sail(o, [0, 12, 60, 110, 170, 260, 90][i % 7]);
      else if (mode === 'reload' && i === 3 && !reloaded) {
        reloaded = true;
        await o.p.click('#btn-battle'); await o.step(150);
        r.midExit = await o.p.evaluate(() => ({ stage: STD.Game.stage, route: STD.Session.state.me.route }));
        await o.p.goto('about:blank'); await o.p.goto('file://' + path.join(D.root, 'index.html')); await o.p.waitForFunction(() => document.body.classList.contains('ready'));
        await o.setManual(true); await o.step(20);
        await o.p.click('[data-act="continue"]');
        for (let k = 0; k < 3000; k++) { await o.step(6); if (await o.p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy)) break; }
        await o.step(16);
      } else frames += await sail(o);
      g = await G(o);
      const x = await o.p.evaluate(() => ({ hp: STD.Session.G.players.map((p) => p.hp), routes: STD.Session.G.players.map((p) => p.route), rp: STD.Game.report ? STD.Game.report.routes : null }));
      if (x.rp && x.rp.mine) fired += x.rp.mine.fired;
      rows.push({ round: i + 1, digest: g.digest, hp: x.hp, routes: x.routes, my: myRoute, stage: g.stage });
      if (g.stage === 'result') await next(o); else break;
    }
    await o.ctx.close();
    return { rows, frames, fired };
  };
  const a = await run('1x'), c = await run('2x'), d = await run('skip'), e = await run('reload');
  const key = (x) => JSON.stringify(x.rows);
  r.rows = a.rows.map((x) => ({ round: x.round, digest: x.digest, myHp: x.hp[0], myRoute: x.my }));
  r.frames = { '1x': a.frames, '2x': c.frames, skip: d.frames }; r.fired = a.fired;
  r.same = { '2x': key(c) === key(a), skip: key(d) === key(a), reload: key(e) === key(a) };
  ok(a.rows.length === ROUNDS && a.rows.some((x) => x.my) && a.fired > 0, '对比局打满 ' + ROUNDS + ' 轮，其中带着航线出战并触发（我方共触发 ' + a.fired + ' 次）', r);
  ok(r.same['2x'], '航线开：2 倍速与 1 倍速每轮结算摘要、八人耐久、各自航线一致', r);
  ok(r.same.skip, '航线开：每场都在不同时刻跳过，逐轮结果与 1 倍速一致', r);
  ok(r.same.reload, '航线开：交锋中途退出、读档重播后逐轮结果一致', r);
  ok(d.fired === a.fired, '跳过演出时战报里的航线触发次数与看完时相同（' + d.fired + '）', r);
  console.log('四种看法（航线开）：', JSON.stringify(r.same), JSON.stringify(r.frames), '触发', a.fired);
}

/* 存档：选了航线再关页面；导出导入；三份选择存档 */
async function partSaves(b) {
  const r = rep.saves = {};
  const o = await D.open(b, 1920, 1080, { query: '?scene=full&seed=tide-save-1&hero=flo&routes=1', log });
  await o.setManual(true); await o.step(20); await quiet(o);
  for (let i = 0; i < 2; i++) { await o.p.evaluate(() => STD.Game.autoTurn('steady')); await o.step(6); await sail(o, 10); await next(o); }
  await o.autoRecruit(2);
  await o.p.click('.tide-card.r-backflow'); await o.step(8);
  const before = await G(o), tb = await tide(o);
  const text = await o.p.evaluate(() => STD.Save.exportText(STD.Game.snapshot('recruit')));
  await o.p.goto('about:blank'); await o.p.goto('file://' + path.join(D.root, 'index.html')); await o.p.waitForFunction(() => document.body.classList.contains('ready'));
  await o.setManual(true); await o.step(20);
  await o.p.click('[data-act="continue"]'); await o.step(30);
  const after = await G(o), ta = await tide(o);
  ok(after.digest === before.digest && ta.route === 'backflow' && ta.left === 3 && /回流线/.test(ta.chip || '') && /改选/.test(ta.chip || ''), '选好航线后关掉页面再继续：摘要一致，标签仍是「回流线 · 改选」', r);
  await shot(o, '16-读档后-航线标签还在');
  /* 全新浏览器环境里导入 */
  const ctx2 = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  const p2 = await ctx2.newPage(); await p2.goto('file://' + path.join(D.root, 'index.html')); await p2.waitForFunction(() => document.body.classList.contains('ready'));
  const o2 = D.attach({ ctx: ctx2, p: p2, k: 1, log, w: 1920, h: 1080 }); await o2.setManual(true); await o2.step(10);
  const imp = await p2.evaluate((t) => { const x = STD.Game.importText(t); return { ok: x.ok, reason: x.reason || '' }; }, text); await o2.step(30);
  const g2 = await G(o2), t2 = await tide(o2);
  ok(imp.ok && g2.digest === before.digest && t2.route === 'backflow' && t2.on === true, '导出的存档在全新浏览器环境里导入：航线开关与已选航线都带过来了', r);
  /* 被改坏的航线字段 */
  const bad = await p2.evaluate((t) => { const u = STD.Save.unpack(t); const d = u.data; d.G.players[0].route = 'storm'; d.digest = STD.Rules.digest(d.G); const x = STD.Save.unpack(STD.Save.pack(d, 9, 1)); return { ok: x.ok, reason: x.reason || '' }; }, text);
  ok(!bad.ok && /航线/.test(bad.reason), '存档里航线被改成不存在的值：拒绝载入（' + bad.reason + '）', r);
  /* 三份选择存档 */
  r.choice = [];
  for (const id of ['r3', 'r6', 'r9']) {
    const t = fs.readFileSync(path.join(D.root, 'saves', 'route-choice-' + id + '.json'), 'utf8');
    const x = await p2.evaluate((tt) => { const y = STD.Game.importText(tt); return { ok: y.ok, reason: y.reason || '' }; }, t); await o2.step(30);
    const s = await tide(o2);
    r.choice.push({ id, ok: x.ok, round: s.round, cards: s.cards.length, who: s.cards.map((c) => c.who) });
    await shot(o2, '17-选择存档-' + id);
  }
  ok(r.choice.every((c, i) => c.ok && c.round === [3, 6, 9][i] && c.cards === 3), '三份选择存档（第 3 / 6 / 9 轮）都能导入并停在三选一', r);
  const demo = await p2.evaluate(() => { const u = STD.Save.unpack(STD.DEMO_SAVE); return { ok: u.ok, reason: u.reason || '', rules: u.ok ? u.data.rules : '', routes: u.ok ? u.data.G.routes : null }; });
  ok(demo.ok && demo.rules === 'rules-0.4' && demo.routes === false, '内置演示存档已按新规则版本重新生成（' + demo.rules + '，航线关）', r);
  console.log('存档：', JSON.stringify({ same: after.digest === before.digest, imp, bad, choice: r.choice.map((c) => c.id + ':' + c.round + ':' + c.cards) }));
  await o.ctx.close(); await ctx2.close();
}

async function partAuto(b) {
  const r = rep.auto = {};
  const o = await D.open(b, 1280, 720, { log });
  await o.setManual(true);
  const run = async (routes, n, seed) => {
    const t0 = Date.now();
    const res = await o.p.evaluate(([routes, n, seed]) => { STD.Game.routes = routes; return STD.Game.autoRun(n, { seed }).then((out) => out.map((x) => Object.assign(x, { routes: STD.Session.G.routes }))); }, [routes, n, seed]);
    const places = [0, 0, 0, 0, 0, 0, 0, 0]; res.forEach((x) => places[x.place - 1]++);
    return { n: res.length, over: res.filter((x) => x.over).length, bad: res.filter((x) => x.bad).length, replay: res.filter((x) => x.replay).length, places, rounds: +(res.reduce((a, x) => a + x.rounds, 0) / res.length).toFixed(2), secs: +((Date.now() - t0) / 1000).toFixed(1), last: res[res.length - 1].routes };
  };
  r.on = await run(true, 100, 'acc4-on'); r.off = await run(false, 100, 'acc4-off');
  ok(r.on.over === 100 && r.on.bad === 0 && r.on.replay === 100 && r.on.last === true, '页面内代管 100 局（航线开）：全部打完、不变量完好、回放一致', r);
  ok(r.off.over === 100 && r.off.bad === 0 && r.off.replay === 100 && r.off.last === false, '页面内代管 100 局（航线关）：全部打完、不变量完好、回放一致', r);
  const c = await o.p.evaluate(() => ({ counts: STD.debug.counts(), screen: STD.Screens.current }));
  r.after = c;
  console.log('代管：开', JSON.stringify(r.on), '关', JSON.stringify(r.off));
  await o.ctx.close();
}

async function partSizes(b) {
  const r = rep.sizes = {};
  const text = fs.readFileSync(path.join(D.root, 'saves', 'route-choice-r9.json'), 'utf8');
  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440]]) {
    const o = await D.open(b, w, h, { log });
    await o.setManual(true); await o.step(10);
    await o.p.evaluate((t) => STD.Game.importText(t), text); await o.step(40);
    await shot(o, 'A-三选一');
    const q = await o.pos('deck', 3); await o.move(q.x, q.y); await o.step(40);
    await shot(o, 'B-提示卡-定位与克制');
    const m = await o.p.evaluate(() => {
      const k = STD.Stage.scale, out = [];
      document.querySelectorAll('#tide *, #tip *').forEach((e) => { if (e.children.length === 0 && e.textContent.trim() && e.offsetParent) out.push(+(parseFloat(getComputedStyle(e).fontSize) * k).toFixed(1)); });
      const t = document.getElementById('tide').getBoundingClientRect(), cards = [...document.querySelectorAll('.tide-card')].map((c) => { const b = c.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), over: c.scrollHeight > c.clientHeight + 1 }; });
      return { min: Math.min.apply(null, out), n: out.length, cards, tip: /定位/.test(document.getElementById('tip').textContent) && /克制/.test(document.getElementById('tip').textContent) };
    });
    await o.move(w * 0.5 / o.k, 900); await o.step(6);
    await o.p.click('.tide-card.r-fog'); await o.step(8);
    await o.p.evaluate(() => STD.Game.autoTurn('steady')); await o.step(6);
    let got = false;
    await sail(o, null, async (kind) => { if (!got) { got = true; await shot(o, 'C-交锋-航线触发-' + kind); } });
    await o.p.click('#btn-reset'); await o.step(10);
    await shot(o, 'D-战报');
    r[w + 'x' + h] = m;
    if (w === 1280) { ok(m.min >= 14, '1280×720 下航线面板与提示卡的最小字号 ≥14px（实测 ' + m.min + 'px，' + m.n + ' 处文字）', r); }
    ok(m.cards.length === 3 && m.cards.every((c) => !c.over), w + '×' + h + '：三张航线卡文字没有溢出', r);
    ok(m.tip, w + '×' + h + '：船员提示卡里有「定位」「克制」两行', r);
    await o.ctx.close();
  }
  console.log('尺寸：', JSON.stringify(r['1280x720']));
}

/* 三条航线各自的触发提示：同一份第 9 轮存档，分别选三条线，1 倍速看完并抓触发那一帧 */
async function partHints(b) {
  const r = rep.hints = {};
  const text = fs.readFileSync(path.join(D.root, 'saves', 'route-choice-r9.json'), 'utf8');
  for (const id of ['tailwind', 'fog', 'backflow']) {
    const o = await D.open(b, 1920, 1080, { log });
    await o.setManual(true); await o.step(10);
    await o.p.evaluate((t) => STD.Game.importText(t), text); await o.step(40);
    await o.p.click('.tide-card.r-' + id); await o.step(8);
    const marks = [], name = { tailwind: '顺风线-出手前加攻', fog: '雾港线-减免数字', backflow: '回流线-补位无人机' }[id];
    await sail(o, null, async (kind) => { marks.push(kind); if (kind === id && marks.filter((k) => k === id).length === 1) { if (id === 'backflow') await o.step(14); await shot(o, '18-触发提示-' + name); } });
    const x = await o.p.evaluate(() => ({ rp: STD.Game.report.routes.mine, drone: STD.Game.report.lines.some((l) => /回流无人机/.test(l.text)), spoke: STD.Director.log.filter((l) => l.tag === 'route').length }));
    r[id] = { marks, mine: x.rp };
    ok(x.rp && x.rp.id === id && x.rp.fired >= 1 && marks.indexOf(id) >= 0, { tailwind: '顺风线', fog: '雾港线', backflow: '回流线' }[id] + '：交锋中触发并出现提示（' + x.rp.text + '；演出标记 ' + x.spoke + ' 次）', r);
    await o.ctx.close();
  }
  console.log('触发提示：', JSON.stringify(Object.keys(r).filter((k) => k !== 'checks').map((k) => k + ':' + r[k].mine.text)));
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await D.launch();
  const parts = { tests: partTests, toggle: partToggle, flow: partFlow, hints: partHints, modes: partModes, saves: partSaves, auto: partAuto, sizes: partSizes };
  for (const k of Object.keys(parts)) { if (!on(k)) continue; console.log('—— ' + k + ' ——'); try { await parts[k](b); } catch (e) { console.log('  ✕ ' + k + ' 中断：' + e.message.split('\n')[0]); (rep[k] = rep[k] || {}).crash = e.message.split('\n')[0]; } }
  await b.close();
  const all = []; Object.keys(rep).forEach((k) => { if (rep[k] && Array.isArray(rep[k].checks)) rep[k].checks.forEach((c) => all.push(Object.assign({ part: k }, c))); });
  const crashed = Object.keys(rep).filter((k) => rep[k] && rep[k].crash);
  rep.summary = { checks: all.length, passed: all.filter((c) => c.pass).length, failed: all.filter((c) => !c.pass).map((c) => c.part + '：' + c.what), crashed, consoleErrors: log.filter((l) => !/^外部请求/.test(l)), external: log.filter((l) => /^外部请求/.test(l)), ran: want.length ? want : 'all', at: new Date().toISOString() };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(rep, null, 1));
  console.log('\n合计 ' + rep.summary.passed + '/' + rep.summary.checks + ' 项通过；中断 ' + crashed.length + '；控制台错误 ' + rep.summary.consoleErrors.length + '；外部请求 ' + rep.summary.external.length);
  if (rep.summary.consoleErrors.length) console.log(rep.summary.consoleErrors.slice(0, 5).join('\n'));
})();
