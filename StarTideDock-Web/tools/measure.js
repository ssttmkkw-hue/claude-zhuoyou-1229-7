/* 第 5 步性能测量：node tools/measure.js [recruit summon fast games] [--secs 60] [--games 10] [--root 目录]
   通过 file:// 打开 index.html，1920×1080，实时主循环（不是手动步进），逐帧记录帧间隔与本帧耗时。
   三种场景各持续 --secs 秒：
     recruit  满场招募：升降机、甲板、候场舱全满，开着潮汐航线投影；指针持续悬停、拖动、刷新
     summon   双方满编连锁召唤：两边各 6 名召唤体系船员，1 倍速连续对战
     fast     2 倍速战斗：两边各 6 名混编船员（陶甲、攻序、召唤），2 倍速连续对战
   games：同一页面连续打 --games 局（带完整演出，2 倍速，手动步进以节省时间），每局结束强制回收后记堆内存。
   结果写入 docs/perf.json。 */
const path = require('path'), fs = require('fs'), os = require('os');
const D = require('./lib/drive');
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const SECS = +flag('secs', 60), GAMES = +flag('games', 10), ROOT = path.resolve(flag('root', D.root));
const OUT = path.resolve(flag('out', path.join(D.root, 'docs', 'perf.json')));
const want = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const parts = want.length ? want : ['recruit', 'summon', 'fast', 'games'];
const url = (q) => 'file://' + path.join(ROOT, 'index.html') + (q || '');

function stats(a) {
  const s = a.slice().sort((x, y) => x - y), n = s.length, avg = s.reduce((t, v) => t + v, 0) / n, q = (p) => +s[Math.min(n - 1, Math.floor(n * p))].toFixed(2);
  return { n, avg: +avg.toFixed(2), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +s[n - 1].toFixed(2) };
}
async function heap(cdp) {
  await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage');
  const h = await cdp.send('Runtime.getHeapUsage'), m = (await cdp.send('Performance.getMetrics')).metrics, pick = (k) => (m.find((x) => x.name === k) || {}).value;
  return { usedMB: +(h.usedSize / 1048576).toFixed(2), nodes: pick('Nodes'), listeners: pick('JSEventListeners') };
}
async function page(b, q, log) {
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } }), p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') log.push(m.text()); });
  p.on('pageerror', (e) => log.push('pageerror ' + e.message));
  p.on('request', (r) => { if (!r.url().startsWith('file://')) log.push('外部请求 ' + r.url()); });
  await p.goto(url(q)); await p.waitForFunction(() => document.body.classList.contains('ready'));
  await p.mouse.click(960, 60);                            /* 一次真实点击：启用音频，测量时音效照常合成 */
  if (flag('eval')) await p.evaluate(flag('eval'));        /* 对照实验用：--eval "STD.Scene.backCache = false" */
  const cdp = await ctx.newCDPSession(p); await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable');
  return { ctx, p, cdp };
}
const begin = (p) => p.evaluate(() => { STD.Stage.rec = { dt: [], work: [] }; });
async function finish(o, extra) {
  const r = await o.p.evaluate(() => { const r = STD.Stage.rec; STD.Stage.rec = null; return { dt: r.dt.slice(1), work: r.work.slice(1), counts: STD.debug.counts(), fx: STD.Fx.stats(), audio: STD.Audio.ready }; });
  const dt = stats(r.dt), work = stats(r.work), secs = r.dt.reduce((t, v) => t + v, 0) / 1000;
  return Object.assign({ secs: +secs.toFixed(1), frames: dt.n, fps: +(dt.n / secs).toFixed(1), frameMs: dt, workMs: work, over18: +((r.dt.filter((v) => v > 18).length / dt.n) * 100).toFixed(2), over33: r.dt.filter((v) => v > 33.4).length, audio: r.audio, heap: await heap(o.cdp) }, extra || {});
}

/* —— 满场招募 —— */
async function recruit(b, log) {
  const o = await page(b, '?scene=full&seed=perf-recruit&hero=flo&routes=1', log), p = o.p;
  /* 铺满场面：电脑代管打到第 9 轮，再用调试手段补金币，把候场舱与甲板买满（只为测绘制负载，不是合法对局） */
  const info = await p.evaluate(async () => {
    const G = STD.Game, Dir = STD.Director, S = STD.Session;
    Dir.fast = true;
    for (let g = 0; g < 200 && S.state.round < 9 && G.stage !== 'over' && G.stage !== 'out'; g++) { if (G.stage === 'recruit') { G.autoTurn('steady'); G.primary(true); } else G.primary(true); await null; }
    Dir.fast = false; Dir.reset(S.state); G.sync();
    const me = S.G.players[S.me];
    for (let g = 0; g < 40; g++) {
      const s = S.state, free = s.bench.indexOf(null), i = s.shop.findIndex(Boolean);
      if (free < 0) break;
      me.gold = 30;
      if (i < 0) { S.dispatch({ type: 'refresh' }); continue; }
      S.dispatch({ type: 'buy', shop: i, to: { zone: 'bench', idx: free } });
    }
    me.gold = 30; S.dispatch({ type: 'refresh' });
    if (!me.route && STD.Routes) { me.gold = 30; }
    G.sync();
    const s = S.state;
    return { round: s.round, stage: G.stage, shop: s.shop.filter(Boolean).length, deck: s.deck.filter(Boolean).length, bench: s.bench.filter(Boolean).length, tokens: STD.Tokens.list.length, route: s.route || null, k: STD.Stage.k, dpr: devicePixelRatio };
  });
  await p.waitForTimeout(800);
  const pos = (z, i) => p.evaluate(([z, i]) => { const n = STD.debug.state().shop.length, q = STD.Layout.slot(z, i, n); return { x: q.x, y: q.y - 70 * q.s }; }, [z, i]);
  const spots = [];
  for (let i = 0; i < info.shop; i++) spots.push(await pos('shop', i));
  for (let i = 0; i < 6; i++) spots.push(await pos('deck', i));
  for (let i = 0; i < info.bench; i++) spots.push(await pos('bench', i));
  const d5 = await pos('deck', 5), d0 = await pos('deck', 0), b0 = await pos('bench', 0);
  await begin(p);
  const t0 = Date.now(); let n = 0, drags = 0, refreshes = 0;
  while (Date.now() - t0 < SECS * 1000) {
    const s = spots[n % spots.length]; n++;
    await p.mouse.move(s.x, s.y, { steps: 6 }); await p.waitForTimeout(260);
    if (n % 5 === 0) {                                     /* 拖一名甲板船员横穿甲板再放回原位：全程有落点预览与挤位 */
      await p.mouse.move(d0.x, d0.y); await p.mouse.down(); await p.mouse.move(d5.x, d5.y, { steps: 24 }); await p.mouse.move(b0.x, b0.y - 160, { steps: 16 }); await p.mouse.move(d0.x, d0.y, { steps: 16 }); await p.mouse.up(); drags++;
    }
    if (n % 9 === 0) { await p.evaluate(() => { STD.Session.G.players[STD.Session.me].gold = 30; STD.Session.dispatch({ type: 'refresh' }); }); refreshes++; }
  }
  const r = await finish(o, { scene: info, hovers: n, drags, refreshes });
  await o.ctx.close(); return r;
}

/* —— 连续对战（召唤连锁 / 2 倍速混编） —— */
const BOARDS = {
  summon: [['hatch_frog', 'nest_barge', 'hangar_goose', 'swarm_conductor', 'ark_tortoise', 'hive_carrier'], ['launch_ramp', 'net_spider', 'tin_shepherd', 'hangar_goose', 'mirror_slug', 'ark_tortoise']],
  fast: [['lamp_hermit', 'ceramic_tug', 'glider_navigator', 'hangar_goose', 'kiln_phoenix', 'tempest_roc'], ['anchor_tortoise', 'relay_captain', 'net_spider', 'glaze_master', 'ram_narwhal', 'abyss_angler']]
};
async function battles(b, log, kind, speed) {
  const o = await page(b, '?scene=full&seed=perf-' + kind + '&hero=gordon&routes=1', log), p = o.p;
  await p.evaluate(([boards, speed, ms]) => {
    const Dir = STD.Director, me = STD.Session.me, R = STD.Routes.IDS;
    const mk = (ids, side) => ids.map((id, i) => { const d = STD.CREW[id]; return { uid: 'p' + side + i, crew: id, atk: d.atk, hp: d.hp, shield: !!d.shield, guard: !!d.guard, elite: i === 2 }; });
    window.g_perf = { n: 0, attacks: 0, summons: 0, done: false, peakFx: 0, peakVoices: 0, peakTokens: 0 };
    STD.bus.on('tick', () => { const c = STD.debug.counts(); if (c.fx > g_perf.peakFx) g_perf.peakFx = c.fx; if (c.voices > g_perf.peakVoices) g_perf.peakVoices = c.voices; if (c.tokens > g_perf.peakTokens) g_perf.peakTokens = c.tokens; });
    Dir.speed = speed;
    (async () => {
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        const n = g_perf.n++;
        const A = { name: '我方', tier: 5, units: mk(boards[n % 2], 0), sideFx: [], route: R[n % 3], pid: me };
        const B = { name: '压力靶船', tier: 5, units: mk(boards[(n + 1) % 2], 1), sideFx: [], route: R[(n + 1) % 3], pid: null };
        const out = STD.Combat.run(A, B, { seed: 'perf-' + n, routes: true });
        g_perf.attacks += out.events.filter((e) => e.t === 'attack').length; g_perf.summons += out.events.filter((e) => e.t === 'summon').length;
        const bt = { a: me, b: -1, names: [A.name, B.name], ghost: false, events: out.events };
        try { await Dir.playBattle(bt, { battle: bt, hull: null }); await STD.Anim.wait(500 / speed, Dir.scope); await Dir.roundStart(STD.Session.state); } catch (e) { if (e !== STD.Anim.CANCEL) throw e; }
      }
      g_perf.done = true;
    })();
  }, [BOARDS[kind], speed, SECS * 1000 + 1500]);
  await p.waitForTimeout(1200);
  await begin(p);
  await p.waitForTimeout(SECS * 1000);
  const extra = await p.evaluate(() => Object.assign({}, g_perf));
  const r = await finish(o, { speed, battles: extra.n, attacks: extra.attacks, summons: extra.summons, peakFx: extra.peakFx, peakVoices: extra.peakVoices, peakTokens: extra.peakTokens });
  await o.ctx.close(); return r;
}

/* —— 连续 N 局的内存走势 —— */
async function games(b, log) {
  const o = await page(b, '?scene=full&seed=mem-0&hero=flo&routes=1', log), p = o.p, rows = [];
  await p.evaluate(() => { STD.Stage.setManual(true); STD.Director.speed = 2; });
  rows.push(Object.assign({ game: 0, rounds: 0 }, await heap(o.cdp)));
  const t0 = Date.now();
  for (let gi = 1; gi <= GAMES; gi++) {
    const r = await p.evaluate(async ([gi, heroes]) => {
      const G = STD.Game, Dir = STD.Director, S = STD.Session, F = 1000 / 60;
      const step = async (n) => { for (let i = 0; i < n; i++) { STD.Stage.step(F); for (let k = 0; k < 12; k++) await null; } };
      G.routes = gi % 2 === 1; G.begin(heroes[gi % heroes.length], 'mem-' + gi); Dir.speed = 2; await step(30);
      let frames = 30, guard = 0;
      while (G.stage !== 'over' && guard++ < 400) {
        if (G.stage === 'recruit') { G.autoTurn(['steady', 'rush', 'focus'][gi % 3]); await step(20); frames += 20; G.primary(true); }
        else if (G.stage === 'battle') { let n = 0; while ((G.stage === 'battle' || Dir.busy) && n++ < 4000) { await step(6); frames += 6; } }
        else { G.primary(true); await step(12); frames += 12; }
      }
      return { rounds: S.state.round, stage: G.stage, frames, place: S.G.players[S.me].place, tokens: STD.Tokens.list.length, counts: STD.debug.counts(), check: STD.debug.check().length };
    }, [gi, ['flo', 'gordon', 'qinglan', 'abacus', 'marrow', 'vane', 'ember', 'quill']]);
    rows.push(Object.assign({ game: gi }, r, await heap(o.cdp)));
    console.log('  第 ' + gi + ' 局：' + r.rounds + ' 轮 ' + r.frames + ' 帧，名次 ' + r.place + '，堆 ' + rows[rows.length - 1].usedMB + ' MB');
  }
  await o.ctx.close();
  const used = rows.slice(1).map((r) => r.usedMB), first = used.slice(0, 3).reduce((a, v) => a + v, 0) / 3, last = used.slice(-3).reduce((a, v) => a + v, 0) / 3;
  /* 最小二乘斜率：每局堆内存的平均变化 */
  const n = used.length, mx = (n + 1) / 2, my = used.reduce((a, v) => a + v, 0) / n; let sxy = 0, sxx = 0;
  used.forEach((v, i) => { sxy += (i + 1 - mx) * (v - my); sxx += (i + 1 - mx) * (i + 1 - mx); });
  return { games: GAMES, secs: +((Date.now() - t0) / 1000).toFixed(1), rows, first3: +first.toFixed(2), last3: +last.toFixed(2), slopeMBperGame: +(sxy / sxx).toFixed(3), minMB: Math.min.apply(null, used), maxMB: Math.max.apply(null, used) };
}

(async () => {
  const b = await D.launch(), log = [];
  const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const probe = await page(b, '?scene=sample', log);
  out.env = await probe.p.evaluate(() => {
    let gpu = '无法取得'; try { const c = document.createElement('canvas').getContext('webgl'), e = c && c.getExtension('WEBGL_debug_renderer_info'); if (e) gpu = c.getParameter(e.UNMASKED_RENDERER_WEBGL); } catch (e) { /* 忽略 */ }
    return { ua: navigator.userAgent, dpr: devicePixelRatio, inner: innerWidth + 'x' + innerHeight, backing: document.getElementById('cv-fg').width + 'x' + document.getElementById('cv-fg').height, cores: navigator.hardwareConcurrency, gpu };
  });
  await probe.ctx.close();
  Object.assign(out.env, { browser: 'Chromium ' + b.version() + '（Playwright 无头）', os: os.type() + ' ' + os.release() + ' ' + os.arch(), cpu: (os.cpus()[0] || {}).model + ' × ' + os.cpus().length, memGB: +(os.totalmem() / 1073741824).toFixed(1), root: ROOT === D.root ? '源工程目录' : ROOT, secsPerScene: SECS, at: new Date().toISOString() });
  console.log('环境：', JSON.stringify(out.env));
  for (const part of parts) {
    console.log('—— ' + part + ' ——');
    if (part === 'recruit') out.recruit = await recruit(b, log);
    else if (part === 'summon') out.summon = await battles(b, log, 'summon', 1);
    else if (part === 'fast') out.fast = await battles(b, log, 'fast', 2);
    else if (part === 'games') out.games = await games(b, log);
    const r = out[part];
    if (part !== 'games') console.log('  ' + r.secs + ' 秒 ' + r.frames + ' 帧｜' + r.fps + ' fps｜帧间隔 平均 ' + r.frameMs.avg + ' P95 ' + r.frameMs.p95 + ' P99 ' + r.frameMs.p99 + ' 最大 ' + r.frameMs.max + '｜本帧耗时 平均 ' + r.workMs.avg + ' P95 ' + r.workMs.p95 + ' P99 ' + r.workMs.p99 + '｜>18ms ' + r.over18 + '%｜堆 ' + r.heap.usedMB + ' MB');
    else console.log('  堆内存：前三局均值 ' + r.first3 + ' MB，后三局均值 ' + r.last3 + ' MB，斜率 ' + r.slopeMBperGame + ' MB/局');
  }
  out.console = log;
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log('控制台错误与外部请求：' + log.length + (log.length ? '\n' + log.slice(0, 10).join('\n') : ''));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
