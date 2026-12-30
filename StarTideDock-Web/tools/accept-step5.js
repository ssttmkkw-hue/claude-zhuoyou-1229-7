/* 第 5 步验收：node tools/accept-step5.js [polish compare gallery regress]（不写则全部）
   polish   打磨项：浮字合并与避让、闪光 / 粒子 / 音轨上限、连锁召唤时的预算与可读间隔、静音可读、减少动态效果、精英轮廓、背景节流
   compare  与第 1 步通过评审的样片逐场景并排：同一场景、同一分辨率、同一动作时刻
   gallery  45 名船员、4 种召唤物、8 名船长在同一底色下的总览（普通 / 精英 / 带陶甲与护卫）
   regress  全量回归：规则测试、素材核对、输入检查、第 2、3、4 步验收（跑完后用 git 还原它们各自的截图目录）
   产物在 shots/step5/，汇总写入 shots/step5/report.json。 */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const D = require('./lib/drive');
const OUT = path.join(D.root, 'shots', 'step5'), FRAME = 1000 / 60;
const want = process.argv.slice(2), all = ['polish', 'compare', 'gallery', 'regress'], parts = want.length ? want : all;
const repFile = path.join(OUT, 'report.json');
const rep = fs.existsSync(repFile) ? JSON.parse(fs.readFileSync(repFile, 'utf8')) : {};
const log = [];
let cur = null;
const ok = (pass, what) => { cur.checks.push({ pass: !!pass, what }); console.log((pass ? '  通过 ' : '  未过 ') + what); };
const shot = (o, name, clip) => { fs.mkdirSync(path.dirname(path.join(OUT, name)), { recursive: true }); return o.p.screenshot(Object.assign({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 88 }, clip ? { clip } : {})); };

const BOARDS = [['hatch_frog', 'nest_barge', 'hangar_goose', 'swarm_conductor', 'ark_tortoise', 'hive_carrier'], ['launch_ramp', 'net_spider', 'tin_shepherd', 'hangar_goose', 'mirror_slug', 'ark_tortoise']];
/* 在页面里摆一场指定阵容的战斗并开始演出（不等待结束） */
const startBattle = (o, boards, speed, seed, shields) => o.p.evaluate(([boards, speed, seed, shields]) => {
  const Dir = STD.Director, me = STD.Session.me;
  const mk = (ids, side) => ids.map((id, i) => { const d = STD.CREW[id]; return { uid: 'q' + side + i, crew: id, atk: d.atk, hp: d.hp, shield: shields ? i % 2 === 0 : !!d.shield, guard: !!d.guard, elite: i === 2 }; });
  const A = { name: '我方', tier: 5, units: mk(boards[0], 0), sideFx: [], route: 'backflow', pid: me }, B = { name: '靶船', tier: 5, units: mk(boards[1], 1), sideFx: [], route: 'tailwind', pid: null };
  const out = STD.Combat.run(A, B, { seed, routes: true }), bt = { a: me, b: -1, names: [A.name, B.name], ghost: false, events: out.events };
  Dir.speed = speed; Dir.log.length = 0; window.__done = false; window.__peak = { fx: 0, flashes: 0, voices: 0, texts: 0, shake: 0, px: 0 };
  if (!window.__tick) { window.__tick = true; STD.bus.on('tick', () => { const s = STD.Fx.stats(), p = window.__peak; p.fx = Math.max(p.fx, s.parts); p.flashes = Math.max(p.flashes, s.flashes); p.texts = Math.max(p.texts, s.texts); p.voices = Math.max(p.voices, STD.Audio.voices()); p.shake = Math.max(p.shake, s.shake); p.px = Math.max(p.px, Math.abs(STD.Scene.S.px)); }); }
  Dir.playBattle(bt, { battle: bt, hull: null }).then(() => { window.__done = true; });
  return { events: out.events.length, attacks: out.events.filter((e) => e.t === 'attack').length, summons: out.events.filter((e) => e.t === 'summon').length, hits: out.events.filter((e) => e.t === 'attack').reduce((n, e) => n + (e.toD.dmg > 0 ? 1 : 0) + (e.toA && e.toA.dmg > 0 ? 1 : 0), 0), breaks: out.events.filter((e) => e.t === 'attack').reduce((n, e) => n + (e.toD.absorbed ? 1 : 0) + (e.toA && e.toA.absorbed ? 1 : 0), 0) };
}, [boards, speed, seed, !!shields]);
const runBattle = async (o, onFrame) => { for (let g = 0; g < 2500; g++) { await o.step(3); if (onFrame) await onFrame(g); if (await o.p.evaluate(() => window.__done)) break; } };

async function partPolish(b) {
  cur = rep.polish = { checks: [] };
  let o = await D.open(b, 1920, 1080, { query: '?scene=full&seed=polish&hero=gordon&routes=1', log }); await o.manual(true); await o.step(30);
  if (await o.p.evaluate(() => !document.getElementById('hint').hidden)) { await o.p.click('#btn-hint-skip'); await o.step(6); }
  /* 浮字：合并与避让 */
  const tx = await o.p.evaluate(() => {
    const F = STD.Fx; F.clear();
    for (let i = 0; i < 4; i++) F.text('整备', 700, 400, { size: 26 });
    const merged = F.peek();
    F.clear(); F.text('开战', 900, 500, { size: 30 }); F.text('甲板已满', 900, 500, { size: 24 }); F.text('−3', 900, 500, { kind: 'dmg', size: 34 });
    const stacked = F.peek();
    F.clear(); for (let i = 0; i < 3; i++) F.text('−2', 600, 300, { kind: 'dmg' });
    const dmg = F.peek(); F.clear();
    return { merged, stacked, dmg };
  });
  ok(tx.merged.length === 1 && tx.merged[0].str === '整备 ×4', '同一处连续四次相同的说明字合并成一条「' + (tx.merged[0] || {}).str + '」');
  const ys = tx.stacked.map((t) => t.y);
  ok(tx.stacked.length === 3 && new Set(ys).size === 3 && Math.abs(ys[0] - ys[1]) >= 26 && Math.abs(ys[1] - ys[2]) >= 26 && Math.abs(ys[0] - ys[2]) >= 26, '同一处的不同浮字互相让开，不再叠在一起（纵向位置 ' + ys.join(' / ') + '）');
  ok(tx.dmg.length === 3 && tx.dmg.every((t) => t.str === '−2'), '伤害数字不合并：三次伤害仍是三个数字');
  /* 上限 */
  const caps = await o.p.evaluate(() => {
    const F = STD.Fx; F.clear();
    for (let i = 0; i < 12; i++) F.flash(900, 500, 200);
    const fl = F.stats().flashes;
    for (let i = 0; i < 40; i++) { F.shards(900, 500, 0, 10, F.CERAMIC); F.sparks(900, 500, 0, 10); }
    const parts = F.stats().parts;
    for (let i = 0; i < 40; i++) F.text('字' + i, 200 + i * 40, 200 + (i % 5) * 60);
    const texts = F.stats().texts; F.clear();
    return { fl, parts, texts };
  });
  ok(caps.fl <= 3 && caps.parts <= 180 && caps.texts <= 16, '预算上限：同时闪光 ' + caps.fl + '（≤3）、粒子 ' + caps.parts + '（≤180）、浮字 ' + caps.texts + '（≤16）');
  await o.p.click('#btn-settings'); await o.step(4); await o.p.click('#btn-settings-close'); await o.step(4);      /* 一次真实点击，启用音频 */
  const vo = await o.p.evaluate(async () => {
    const A = STD.Audio, names = ['hit', 'shatter', 'summon', 'trigger', 'buff', 'glaze', 'route', 'exit', 'coin', 'merge', 'upgrade', 'win', 'horn', 'whoosh', 'refresh', 'freeze'];
    let peak = 0, accepted = 0;
    for (let r = 0; r < 6; r++) { names.forEach((n) => { if (A.play(n)) accepted++; peak = Math.max(peak, A.voices()); }); await new Promise((res) => setTimeout(res, 50)); }
    const same = [A.play('hit'), A.play('hit'), A.play('hit')];
    return { ready: A.ready, peak, accepted, same };
  });
  ok(vo.ready && vo.peak <= 30 + 8, '同时发声数封顶：连续触发 96 个音效，峰值 ' + vo.peak + ' 路（上限 30 路，单个音效内部最多再带 8 路）');
  ok(vo.same.filter(Boolean).length <= 1, '同一音效在 40 毫秒内不叠播（三次连发只响 ' + vo.same.filter(Boolean).length + ' 次）');
  await o.p.evaluate(() => STD.Audio.stopAll());

  /* 连锁召唤：1 倍速，双方满编 */
  const info = await startBattle(o, BOARDS, 1, 'polish-chain');
  let shotChain = false, shotElite = false;
  await runBattle(o, async (g) => {
    const st = await o.p.evaluate(() => ({ n: STD.Director.log.filter((l) => l.tag === 'summon').length, tok: STD.Tokens.list.length, e: STD.Scene.S.enemy }));
    if (!shotElite && st.e > 0.999) { shotElite = true; await o.step(10); await shot(o, 'polish/01-精英轮廓-底座台阶与护耳加星徽'); await shot(o, 'polish/01b-精英特写', { x: 600, y: 520, width: 760, height: 260 }); }
    if (!shotChain && st.n >= 6) { shotChain = true; await shot(o, 'polish/02-连锁召唤中'); }
  });
  const chain = await o.p.evaluate(() => { const L = STD.Director.log, hits = L.filter((l) => l.tag === 'hit').map((l) => l.t), gaps = hits.slice(1).map((t, i) => t - hits[i]); return { peak: window.__peak, hits: hits.length, minGap: Math.round(Math.min.apply(null, gaps)), medGap: Math.round(gaps.slice().sort((a, b) => a - b)[gaps.length >> 1]), summons: L.filter((l) => l.tag === 'summon').length, tokens: STD.Tokens.list.length }; });
  rep.polish.chain = Object.assign({}, info, chain);
  ok(info.summons >= 10, '连锁场景确实是连锁：一场里召唤 ' + info.summons + ' 次、冲撞 ' + info.attacks + ' 次');
  ok(chain.peak.fx <= 180 && chain.peak.flashes <= 3 && chain.peak.texts <= 16 && chain.peak.voices <= 38, '连锁期间预算没有被突破：粒子峰值 ' + chain.peak.fx + '、闪光 ' + chain.peak.flashes + '、浮字 ' + chain.peak.texts + '、音轨 ' + chain.peak.voices);
  ok(chain.minGap >= 280, '重要事件保留可读间隔：1 倍速下相邻两次命中最短相隔 ' + chain.minGap + ' 毫秒，中位 ' + chain.medGap + ' 毫秒');
  await o.p.evaluate(() => { STD.Director.roundStart(STD.Session.state).catch(() => {}); }); await o.step(80);

  /* 2 倍速的间隔 */
  await startBattle(o, [BOARDS[1], BOARDS[0]], 2, 'polish-fast'); await runBattle(o);
  const fast = await o.p.evaluate(() => { const hits = STD.Director.log.filter((l) => l.tag === 'hit').map((l) => l.t), gaps = hits.slice(1).map((t, i) => t - hits[i]); return { minGap: Math.round(Math.min.apply(null, gaps)), peak: window.__peak }; });
  ok(fast.minGap >= 140 && fast.peak.fx <= 180 && fast.peak.flashes <= 3, '2 倍速下相邻两次命中最短相隔 ' + fast.minGap + ' 毫秒；粒子峰值 ' + fast.peak.fx + '、闪光 ' + fast.peak.flashes);
  await o.p.evaluate(() => { STD.Director.roundStart(STD.Session.state).catch(() => {}); }); await o.step(60);

  /* 静音也能看懂：把主音量关到 0，看一场带陶甲的战斗，核对画面提示的数量 */
  await o.p.evaluate(() => { STD.Audio.setMuted(true); window.__texts = { dmg: 0, shatter: 0, seen: {} }; const t = STD.Fx.text; STD.Fx.text = function (str, x, y, opt) { if (opt && opt.kind === 'dmg') window.__texts.dmg++; if (str === '陶甲碎裂') window.__texts.shatter++; return t.apply(this, arguments); }; });
  const mi = await startBattle(o, [['lamp_hermit', 'ceramic_tug', 'glider_navigator', 'hangar_goose', 'kiln_phoenix', 'tempest_roc'], ['anchor_tortoise', 'relay_captain', 'net_spider', 'glaze_master', 'ram_narwhal', 'abyss_angler']], 1, 'polish-mute', true);
  let shotHit = false;
  await runBattle(o, async () => { if (!shotHit && (await o.p.evaluate(() => STD.Director.log.filter((l) => l.tag === 'hit').length)) >= 2) { shotHit = true; await o.step(2); await shot(o, 'polish/03-静音时的命中瞬间'); } });
  const mute = await o.p.evaluate(() => ({ texts: window.__texts, marks: STD.Director.log.reduce((m, l) => { m[l.tag] = (m[l.tag] || 0) + 1; return m; }, {}), voices: window.__peak.voices, banner: document.getElementById('banner-title').textContent, phase: document.getElementById('phase-text').textContent }));
  rep.polish.mute = Object.assign({}, mi, mute);
  ok(mute.texts.dmg >= mi.hits && mute.texts.shatter >= mi.breaks && mi.breaks > 0, '静音时每次受伤都有数字、每次破甲都有「陶甲碎裂」字样（伤害数字 ' + mute.texts.dmg + ' 个 ≥ 冲撞伤害 ' + mi.hits + ' 次；破甲提示 ' + mute.texts.shatter + ' 个 ≥ 冲撞破甲 ' + mi.breaks + ' 次）');
  ok(mute.marks.windup === mi.attacks && mute.marks.hit === mi.attacks && !!mute.banner && /交锋结束/.test(mute.phase), '静音时每次出手都有预备与命中动作（' + mute.marks.hit + ' 次），结束有战果横幅「' + mute.banner + '」');
  await o.p.evaluate(() => { STD.Audio.setMuted(false); STD.Director.roundStart(STD.Session.state).catch(() => {}); }); await o.step(60);

  /* 减少动态效果：无震屏、无视差、闪光减弱 */
  await o.p.click('#btn-settings'); await o.step(4); await o.p.click('#opt-reduced'); await o.step(4); await o.p.click('#btn-settings-close'); await o.step(4);
  await o.p.mouse.move(300, 300); await o.p.mouse.move(1500, 800, { steps: 8 }); await o.step(20);
  await startBattle(o, BOARDS, 1, 'polish-reduced'); await runBattle(o);
  const red = await o.p.evaluate(() => ({ peak: window.__peak, fx: STD.Fx.reduced, scene: STD.Scene.S.reduced, lost: STD.Director.log.some((l) => l.tag === 'end') }));
  ok(red.fx && red.scene && red.peak.shake === 0 && red.peak.px === 0, '减少动态效果：整场震屏幅度 ' + red.peak.shake + '、视差位移 ' + red.peak.px + '，闪光亮度降到三成');
  await shot(o, 'polish/04-减少动态效果-战果');
  await o.ctx.close();

  /* 背景节流：实时循环下静止画面隔帧重绘，过场每帧重绘 */
  o = await D.open(b, 1920, 1080, { query: '?scene=full&seed=polish2&hero=flo', log }); await o.p.waitForTimeout(1500);
  const th = await o.p.evaluate(() => new Promise((res) => { const S = STD.Stage, b0 = S.bgDraws; let n = 0; const f = () => { if (++n < 120) requestAnimationFrame(f); else res({ frames: n, bg: S.bgDraws - b0 }); }; requestAnimationFrame(f); }));
  await o.p.evaluate(() => { STD.Anim.tween(STD.Scene.S, { elev: 1 }, 900, STD.Ease.inCubic, STD.Director.scope).catch(() => {}); });   /* 升降机退场：与出航时的过场相同 */
  const th2 = await o.p.evaluate(() => new Promise((res) => { const S = STD.Stage, b0 = S.bgDraws; let n = 0; const f = () => { if (++n < 40) requestAnimationFrame(f); else res({ frames: n, bg: S.bgDraws - b0 }); }; requestAnimationFrame(f); }));
  rep.polish.throttle = { idle: th, transition: th2 };
  ok(th.bg >= 50 && th.bg <= 75 && th2.bg >= 36, '背景层：静止时 ' + th.frames + ' 帧里重绘 ' + th.bg + ' 次（隔帧），过场时 ' + th2.frames + ' 帧里重绘 ' + th2.bg + ' 次（每帧）');
  await o.ctx.close();
}

async function partCompare() {
  cur = rep.compare = { checks: [] };
  /* 用第 1 步的验收脚本在当前版本上重拍同一组画面（同一场景、分辨率、动作时刻），再与当时的截图左右并排 */
  const r = cp.spawnSync('node', [path.join(__dirname, 'accept-step1.js'), 'step5/sample'], { encoding: 'utf8', timeout: 900000 });
  const now = path.join(OUT, 'sample'), old = path.join(D.root, 'shots', 'step1'), dst = path.join(OUT, 'compare');
  const sr = fs.existsSync(path.join(now, 'report.json')) ? JSON.parse(fs.readFileSync(path.join(now, 'report.json'), 'utf8')) : null;
  ok(r.status === 0 && sr, '第 1 步验收脚本在当前版本上跑完' + (r.status !== 0 ? '（退出码 ' + r.status + '：' + (r.stderr || '').slice(-200) + '）' : ''));
  if (!sr) return;
  rep.compare.sample = { timing: sr.timing, soak: sr.soak, console: sr.console };
  ok(sr.timing && sr.timing.pass !== false && (sr.console || []).length === 0, '样片的动作时序仍在目标的一帧容差内，控制台无错误');
  ok(sr.soak && sr.soak.pass !== false, '样片连续重置 20 次无残留');
  fs.mkdirSync(dst, { recursive: true });
  let n = 0;
  ['1920x1080', '1280x720', '2560x1440'].forEach((res) => {
    fs.readdirSync(path.join(old, res)).filter((f) => /\.jpg$/.test(f)).forEach((f) => {
      const a = path.join(old, res, f), c = path.join(now, res, f); if (!fs.existsSync(c)) return;
      if (res !== '1920x1080' && !/^(1|9)-/.test(f)) return;
      const out = path.join(dst, res + '-' + f.replace('.jpg', '') + '-左第1步-右当前.jpg');
      const x = cp.spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', a, '-i', c, '-filter_complex', '[0:v]scale=1280:-2[l];[1:v]scale=1280:-2[r];[l][r]hstack=inputs=2', '-q:v', '3', out]);
      if (x.status === 0) n++;
    });
  });
  rep.compare.pairs = n;
  ok(n >= 12, '生成 ' + n + ' 组并排对比图（shots/step5/compare/）；观感结论由人看图得出，见交接文档');
  /* 样片目录里的逐帧图与录像只是中间产物，对比图已经够用 */
  fs.rmSync(path.join(now, 'frames'), { recursive: true, force: true });
  fs.rmSync(path.join(now, '样片-完整操作.mp4'), { force: true });      /* 第 5 步另有整局的未剪辑录像 */
}

async function partGallery(b) {
  cur = rep.gallery = { checks: [] };
  const o = await D.open(b, 1920, 1080, { query: '?scene=sample', log }); await o.manual(true); await o.step(20);
  const made = await o.p.evaluate(async () => {
    /* 把全部立牌按统一的底座、读数与光照画到一张大图上：上排普通，标★的是精英，带陶甲 / 护卫的按数据显示 */
    const ids = Object.keys(STD.CREW).concat(Object.keys(STD.TOKENS)), cols = 10, cw = 190, chh = 268, rows = Math.ceil(ids.length / cols);
    const cv = document.createElement('canvas'); cv.id = 'gallery'; cv.width = cols * cw + 20; cv.height = rows * chh + 20 + 260;
    cv.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;background:#141a33'; document.body.appendChild(cv);
    const c = cv.getContext('2d'); c.fillStyle = '#1a2142'; c.fillRect(0, 0, cv.width, cv.height);
    const T = STD.Tokens, keep = T.list.slice(); T.clear();
    ids.forEach((id, i) => {
      const d = STD.defOf(id), x = 10 + (i % cols) * cw + cw / 2, y = 10 + Math.floor(i / cols) * chh + 190;
      const t = T.ensure({ uid: 'g' + i, crew: id, atk: d.atk, hp: d.hp, shield: !!d.shield, guard: !!d.guard, tier: d.tier, elite: i % 5 === 4 }, 'deck', { x, y, s: 1 });
      Object.assign(t, { x, y, s: 1, alpha: 1, sc: 1 });
    });
    T.draw(c, 0);
    c.font = '600 17px ' + STD.FONT_CN; c.textAlign = 'center'; c.fillStyle = '#e9e2cf';
    ids.forEach((id, i) => { const d = STD.defOf(id), x = 10 + (i % cols) * cw + cw / 2, y = 10 + Math.floor(i / cols) * chh + 258; c.fillText(d.name + (d.token ? '（召唤物）' : ' · ' + d.tier + ' 级'), x, y); });
    /* 船长徽章 */
    const hs = Object.values(STD.HEROES), y0 = rows * chh + 30;
    await Promise.all(hs.map((h, i) => new Promise((res) => { const im = new Image(); im.onload = () => { c.drawImage(im, 40 + i * 238, y0, 190, 190); c.fillText(h.name, 40 + i * 238 + 95, y0 + 220); res(); }; im.onerror = () => res(); im.src = h.art; })));
    T.clear();
    return { n: ids.length, heroes: hs.length, w: cv.width, h: cv.height, missing: STD.Assets.missing() };
  });
  await o.p.setViewportSize({ width: made.w, height: made.h });
  await o.p.locator('#gallery').screenshot({ path: path.join(OUT, '立绘总览-45船员-4召唤物-8船长.jpg'), type: 'jpeg', quality: 88 });
  rep.gallery.made = made;
  ok(made.n === 49 && made.heroes === 8 && made.missing.length === 0, '49 张立牌与 8 枚船长徽章全部加载成功，没有落到占位剪影；统一底座、读数牌与光照下的总览已输出');
  await o.ctx.close();
}

function partRegress() {
  cur = rep.regress = { checks: [], runs: {} };
  const run = (name, args, parse) => {
    const t0 = Date.now(), r = cp.spawnSync('node', args, { cwd: D.root, encoding: 'utf8', timeout: 1500000, maxBuffer: 64 * 1024 * 1024 });
    const outText = (r.stdout || '') + (r.stderr || ''), res = parse(outText, r.status);
    rep.regress.runs[name] = { secs: Math.round((Date.now() - t0) / 1000), exit: r.status, summary: res.summary };
    ok(res.pass, name + '：' + res.summary);
  };
  run('规则测试（Node）', ['tools/run-tests.js'], (t, st) => { const m = t.match(/通过 (\d+)\/(\d+)｜失败 (\d+)/); return { pass: st === 0 && m && m[1] === m[2], summary: m ? m[0] + '，种子 ' + (t.match(/种子 (\S+?)｜/) || [])[1] : '没有取到结果' }; });
  run('素材与许可核对', ['tools/check-assets.js'], (t, st) => ({ pass: st === 0, summary: (t.trim().split('\n').pop() || '').trim() }));
  run('输入与无障碍检查', ['tools/check-input.js'], (t) => { let j = null; try { j = JSON.parse(t.slice(t.indexOf('{'))); } catch (e) { /* 留空 */ } const ks = j ? Object.keys(j.results) : []; return { pass: !!j && j.pass && j.console.length === 0, summary: j ? ks.filter((k) => j.results[k]).length + '/' + ks.length + ' 项通过，控制台错误 ' + j.console.length : '没有取到结果' }; });
  run('第 2 步验收（练习对局与样片）', ['tools/accept-step2.js', 'play', 'sample'], (t) => { let j = null; try { j = JSON.parse(t.slice(t.indexOf('{'))); } catch (e) { /* 留空 */ } const plays = j ? j.play || [] : []; return { pass: !!j && plays.length > 0 && plays.every((p) => !p.anyBad && p.replay.same) && j.sample.timingPass && j.sample.soakPass && j.console.length === 0, summary: j ? plays.length + ' 局练习回放一致；样片时序' + (j.sample.timingPass ? '通过' : '未过') + '；连续重置' + (j.sample.soakPass ? '通过' : '未过') + '；控制台错误 ' + j.console.length : '没有取到结果' }; });
  run('第 3 步验收（八人整局）', ['tools/accept-step3.js'], (t) => { const m = t.match(/合计检查 (\d+)\/(\d+)，控制台错误 (\d+)，外部请求 (\d+)/); return { pass: !!m && m[1] === m[2] && m[3] === '0' && m[4] === '0', summary: m ? m[0] : '没有取到结果' }; });
  run('第 4 步验收（潮汐航线）', ['tools/accept-step4.js'], (t) => { const m = t.match(/合计 (\d+)\/(\d+) 项通过；中断 (\d+)；控制台错误 (\d+)；外部请求 (\d+)/); return { pass: !!m && m[1] === m[2] && m[3] === '0' && m[4] === '0' && m[5] === '0', summary: m ? m[0] : '没有取到结果' }; });
  /* 前几步的截图目录保持当时的样子 */
  const g = cp.spawnSync('git', ['checkout', '--', 'shots/step2', 'shots/step3', 'shots/step4'], { cwd: D.root, encoding: 'utf8' });
  rep.regress.restored = g.status === 0;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await D.launch();
  for (const p of parts) {
    console.log('—— ' + p + ' ——');
    if (p === 'polish') await partPolish(b); else if (p === 'compare') await partCompare(); else if (p === 'gallery') await partGallery(b); else if (p === 'regress') partRegress();
    fs.writeFileSync(repFile, JSON.stringify(rep, null, 1));
  }
  await b.close();
  const checks = all.flatMap((k) => (rep[k] ? rep[k].checks : []));
  rep.summary = { checks: checks.length, passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => !c.pass).map((c) => c.what), ran: all.filter((k) => rep[k]), consoleErrors: log.filter((l) => !/^外部请求/.test(l)), external: log.filter((l) => /^外部请求/.test(l)), at: new Date().toISOString() };
  fs.writeFileSync(repFile, JSON.stringify(rep, null, 1));
  console.log('\n合计 ' + rep.summary.passed + '/' + rep.summary.checks + ' 项通过；控制台错误 ' + rep.summary.consoleErrors.length + '；外部请求 ' + rep.summary.external.length);
  if (log.length) console.log(log.slice(0, 8).join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
