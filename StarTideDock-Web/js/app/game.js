/* 对局流程：标题 → 选船长 → 招募 → 出航 → 交锋 → 战报 → 下一轮 → 最终排名 → 再来一局。
   负责开局搭建、主按钮、电脑船长行动时机、存档时机、倒计时、教学提示、电脑代管与右侧航线图。
   只通过 Session 发命令，不直接改规则数据。 */
(function (g) {
  'use strict';
  const STD = g.STD, R = STD.Rules, Hud = STD.Hud, Session = STD.Session, Director = STD.Director, Screens = STD.Screens, Save = STD.Save;
  const TIER = ['', '一级', '二级', '三级', '四级', '五级'];
  const AI_NAMES = ['雾港三号', '铜钟号', '白鲸快递', '夜航邮船', '锈锚商会', '风筝舰队', '琥珀灯塔', '钴蓝信使', '半月拖网'];
  const STYLES = ['steady', 'rush', 'focus'];
  const TIMER_MS = 60000;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = (id) => document.getElementById(id);
  const EMPTY = () => ({ phase: 'title', round: 0, gold: 0, shop: [], deck: new Array(6).fill(null), bench: new Array(8).fill(null), tier: 1, upCost: 0, frozen: false, hp: 0, alive: false, me: null });
  const newSeed = () => 'std-' + Date.now().toString(36);
  const heroOf = (p) => (p && p.hero && STD.HEROES[p.hero]) || null;
  const unitName = (u) => (u.elite ? '精英' : '') + STD.defOf(u.crew).name;
  /* 同名合并：「鼯鼠领航员×2、铆钉麻雀」 */
  const tally = (names) => { const c = {}, order = []; names.forEach((n) => { if (!c[n]) order.push(n); c[n] = (c[n] || 0) + 1; }); return order.map((n) => n + (c[n] > 1 ? '×' + c[n] : '')).join('、'); };

  /* 表现测试场景：固定三名候选、10 金、固定对手，用真实规则结算 */
  function buildSample() {
    const opt = { seed: 'sample', players: [{ name: '你', human: true }, { name: '试航靶船' }] };
    const s = R.create(opt); R.exec(s, { type: 'start' });
    const me = s.players[0], foe = s.players[1];
    const put = (arr, i, crew) => { s.pool[crew]--; arr[i] = R.mkUnit(s, crew); };
    me.shop.forEach((u) => { if (u) s.pool[u.crew]++; }); me.shop = [null, null, null];
    ['lamp_hermit', 'glider_navigator', 'ceramic_tug'].forEach((c, i) => put(me.shop, i, c));
    me.gold = 10;
    foe.shop.forEach((u) => { if (u) s.pool[u.crew]++; }); foe.shop = [null, null, null];
    put(foe.deck, 2, 'ceramic_tug');
    return { s, opt, fixed: true };
  }
  function buildPractice(seed) {
    const opt = { seed, players: [{ name: '你', human: true }, { name: '雾港练习舰', ai: 'steady' }] };
    const s = R.create(opt); R.exec(s, { type: 'start' });
    return { s, opt };
  }
  /* 八人整局：七名电脑三种风格轮流分配，船长随机且允许重复 */
  function buildFull(seed, hero, routes) {
    const rng = STD.Rng.create(seed + '|setup');
    const names = rng.shuffle(AI_NAMES.slice()).slice(0, 7);
    const players = [{ name: '你', human: true, hero }];
    names.forEach((n, i) => players.push({ name: n, ai: STYLES[i % 3], hero: STD.HERO_IDS[rng.int(STD.HERO_IDS.length)] }));
    const opt = { seed, players, routes: !!routes };
    const s = R.create(opt); R.exec(s, { type: 'start' });
    return { s, opt };
  }
  const offersFor = (seed) => STD.Rng.create(seed + '|offer').shuffle(STD.HERO_IDS.slice()).slice(0, 3);

  const Game = {
    mode: 'full', seed: '', stage: 'title', seen: {}, warned: false, last: null,
    report: null, reportRound: 0, others: [], timerLeft: null, tut: null, routes: false,
    auto: null, storageWarned: false, AI_NAMES, STYLES, offersFor,

    /* ---------- 入口 ---------- */
    boot(q) {
      Save.probe();
      Game.setSpeed(STD.Settings.speed || 1, true);
      Game.bindMenu();
      const scene = q.get('scene');
      if (q.get('auto')) Game.auto = { visible: true, style: q.get('auto') === '1' ? 'steady' : q.get('auto') };
      if (scene === 'sample' || scene === 'practice') Game.start(scene, q.get('seed'));
      else if (scene === 'full') { const seed = q.get('seed') || newSeed(); if (q.get('routes') != null) Game.routes = q.get('routes') !== '0'; Game.begin(q.get('hero') || offersFor(seed)[0], seed); }
      else Game.toTitle();
    },
    toTitle(note) {
      Game.stage = 'title'; Game.mode = 'full'; Game.timerLeft = null; Game.hideHint();
      Session.G = null; Session.state = EMPTY();
      Director.reset(Session.state);
      $('speedctl').hidden = true;
      const r = Save.latest(), d = r.rec && r.rec.data;
      let resume = null;
      if (d) { const p = d.G.players[d.me], h = heroOf(p); resume = (d.stage === 'over' ? '已结束 · 第 ' + p.place + ' 名' : '第 ' + d.G.round + ' 轮 · 船体 ' + Math.max(0, p.hp)) + (h ? ' · ' + h.name : ''); }
      Game.titleRec = d || null;
      Screens.title({ resume, demo: !!STD.DEMO_SAVE, storage: Save.available, note: note || (r.fellBack ? '较新的一份存档已损坏，已退回上一份有效记录。' : '') }, (act) => {
        if (act === 'new') Game.newVoyage();
        else if (act === 'continue' && Game.titleRec) Game.resume(Game.titleRec);
        else if (act === 'demo') { const u = Save.unpack(STD.DEMO_SAVE); if (u.ok) Game.resume(u.data); else Hud.toast('演示存档无法载入：' + u.reason, 700, 800); }
        else if (act === 'import') $('file-import').click();
        else if (act === 'settings') Hud.toggleSettings(true);
      });
    },
    newVoyage() {
      const seed = newSeed(), offers = offersFor(seed); let picked = null;
      Game.routes = !!STD.Store.get('routes', false);
      const draw = () => Screens.captain({ offers, picked, seed, routes: Game.routes }, (act, arg) => {
        if (act === 'pick') { picked = arg; draw(); }
        else if (act === 'routes') { Game.routes = !Game.routes; STD.Store.set('routes', Game.routes); STD.Audio.play('select'); draw(); const b = document.querySelector('#screen [data-act="routes"]'); if (b) b.focus(); }
        else if (act === 'go' && picked) Game.begin(picked, seed);
        else if (act === 'back') Game.toTitle();
      });
      draw();
    },
    begin(hero, seed) {
      const b = buildFull(seed, hero, Game.routes);
      Game.mode = 'full'; Game.seed = seed;
      Session.begin(b.s, 0, b.opt); Session.log = [{ type: 'start' }];
      Game.enter('recruit', {});
      if (!STD.Store.get('tutorialDone', false) && !Director.fast && !Game.auto) Game.showHint(1);
      Game.save('recruit');
      Game.autoKick();
    },
    /* 样片与双人练习（保留给表现测试与旧验收脚本） */
    start(mode, seed) {
      Game.mode = mode || Game.mode; Game.seed = Game.mode === 'sample' ? 'sample' : (seed || newSeed());
      const b = Game.mode === 'sample' ? buildSample() : buildPractice(Game.seed);
      Session.begin(b.s, 0, b.opt); Session.log = b.fixed ? [] : [{ type: 'start' }];
      Game.enter('recruit', {});
    },
    enter(stage, meta) {
      Game.stage = stage; Game.seen = meta.seen || {}; Game.report = meta.report || null; Game.reportRound = meta.reportRound || 0; Game.others = meta.others || [];
      Game.warned = false; Game.warnedRoute = false; Game.last = null; Game.hideHint();
      if (STD.Tide) { STD.Tide.open = false; STD.Tide.hover = null; STD.Tide.key = ''; }
      Game.timerLeft = STD.Settings.timer && Game.mode === 'full' ? TIMER_MS : null;
      Screens.hide(); $('speedctl').hidden = true;
      Director.reset(Session.state);
      Game.sync();
    },
    /* 读档：按存档阶段接着走。战斗途中退出的存档停在出航前，重新出航会得到同一份战果 */
    resume(data) {
      Game.mode = 'full'; Game.seed = data.G.seed;
      Session.begin(STD.clone(data.G), data.me, data.opt); Session.log = (data.log || []).slice();
      const meta = data.meta || {};
      if (data.stage === 'over') { Game.enter('over', meta); Game.showFinal(); }
      else if (data.stage === 'result') {
        Game.enter(Session.state.alive ? 'result' : 'out', meta);
        Hud.banner(Session.state.alive ? '上一场已结算' : '你的船坞已沉没', Session.state.alive ? '点「下一轮」继续航程' : '点「看完航程」查看最终排名');
      } else {
        Game.enter('recruit', meta);
        if (data.stage === 'pending-sail') Game.primary(true);
      }
      /* 导入或读档后立即落一份到本机；出航前的快照已在 primary 里写过 */
      if (data.stage !== 'pending-sail') Game.save(data.stage);
      Game.autoKick();
    },

    /* ---------- 存档 ---------- */
    snapshot(stage) {
      return { rules: R.VERSION, mode: 'full', stage, me: Session.me, G: Session.G, digest: R.digest(Session.G), opt: Session.opt, log: Session.log,
        meta: { seen: Game.seen, report: Game.report, reportRound: Game.reportRound, others: Game.others } };
    },
    save(stage) {
      if (Game.mode !== 'full' || !Session.G) return;
      const ok = Save.write(Game.snapshot(stage));
      if (!ok && !Game.storageWarned && !Director.fast) { Game.storageWarned = true; Hud.toast('自动存档不可用：请在「设置」里导出存档手动保存', 760, 200); }
      Game.noteSave();
    },
    noteSave() {
      const el = $('save-note'); if (!el) return;
      el.textContent = Game.mode !== 'full' || !Session.G ? '当前场景不存档。' : Save.available ? '自动存档正常（第 ' + Save.seq + ' 次写入，双槽轮换）。' : '浏览器不允许本地存储：进度只在本页内保留，请导出存档。';
    },
    exportSave() {
      if (Game.mode !== 'full' || !Session.G) { Hud.toast('当前没有可导出的航程', 1300, 300); return; }
      const st = Game.stage === 'battle' ? 'pending-sail' : Game.stage === 'out' ? 'result' : Game.stage;
      /* 交锋途中导出的是出航前的快照 */
      const text = Game.stage === 'battle' && Game.preSail ? Game.preSail : Save.exportText(Game.snapshot(st));
      Game.lastExport = text;
      /* 文件名只用 ASCII：个别环境下带中文的下载名会被浏览器换成「download」 */
      Save.download('StarTideDock-R' + Session.state.round + '-' + String(Game.seed).replace(/[^A-Za-z0-9_-]/g, '_') + '.json', text);
      Hud.announce('已导出存档文件');
    },
    importText(text) {
      const u = Save.unpack(text);
      if (!u.ok) { STD.Audio.play('error'); Hud.toast('导入失败：' + u.reason, 760, 300); return u; }
      Hud.toggleSettings(false, true);
      Game.resume(u.data);
      Hud.announce('已导入存档，回到第 ' + Session.state.round + ' 轮');
      return u;
    },
    bindMenu() {
      $('btn-export').addEventListener('click', () => Game.exportSave());
      $('btn-import').addEventListener('click', () => $('file-import').click());
      $('btn-title').addEventListener('click', () => { Hud.toggleSettings(false, true); Game.toTitle(); });
      $('file-import').addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = () => { Game.importText(String(rd.result)); e.target.value = ''; };
        rd.onerror = () => { Hud.toast('读取文件失败', 760, 300); e.target.value = ''; };
        rd.readAsText(f);
      });
      const tm = $('opt-timer'); tm.checked = !!STD.Settings.timer;
      tm.addEventListener('change', () => { STD.Settings.timer = tm.checked; STD.Settings.save(); Game.timerLeft = tm.checked && Game.mode === 'full' && Game.stage === 'recruit' ? TIMER_MS : null; Game.sync(); });
      $('btn-speed1').addEventListener('click', () => Game.setSpeed(1));
      $('btn-speed2').addEventListener('click', () => Game.setSpeed(2));
      $('btn-skip').addEventListener('click', () => Game.skip());
      $('btn-hint-ok').addEventListener('click', () => Game.hideHint());
      $('btn-hint-skip').addEventListener('click', () => { Game.tut = null; STD.Store.set('tutorialDone', true); Game.hideHint(); });
    },

    /* ---------- 对局中 ---------- */
    opponent() {
      const G = Session.G, me = Session.me, pr = (G.pairs || []).find((p) => p.a === me || p.b === me);
      if (!pr) return null;
      const id = pr.a === me ? pr.b : pr.a;
      if (id == null) return pr.ghost && G.ghost ? { ghost: true, name: G.ghost.name + '（残影）', tier: G.ghost.tier, hp: null, id: null, units: G.ghost.deck.filter(Boolean).map(unitName) } : { bye: true };
      const p = G.players[id];
      return { id, name: p.name, tier: p.tier, hp: p.hp, wins: p.wins, losses: p.losses, draws: p.draws, ai: p.ai, hero: heroOf(p) };
    },
    canAct() { return Game.stage === 'recruit' && !Director.busy && !!Session.G && Session.state.phase === 'recruit' && Session.state.alive && !Screens.current; },
    refreshCost() { const me = Session.state.me, h = heroOf(me); return h && h.freeRefresh && !me.used.refresh ? 0 : R.CFG.REFRESH; },
    primary(force) {
      if (Director.busy || !Session.G) return;
      const s = Session.state;
      if (Game.stage === 'recruit') {
        if (!force && !s.deck.some(Boolean) && !Game.warned) {
          const idle = s.bench.some(Boolean) || s.gold >= R.CFG.BUY;
          if (Game.mode === 'sample') { STD.Audio.play('error'); Hud.toast('甲板上还没有船员：先招募，再把船员拖上甲板', 1560, 800); return; }
          if (idle) { Game.warned = true; STD.Audio.play('error'); Hud.toast('甲板是空的，这样出航必败。再点一次确认出航', 1500, 800); return; }
        }
        /* 公开航线的那一轮还没选：提醒一次，再点就按不选出航 */
        if (!force && !Game.warnedRoute && STD.Tide) { const st = STD.Tide.status(); if (st && st.offer && !st.picked) { Game.warnedRoute = true; STD.Audio.play('error'); Hud.toast('这一轮可以选潮汐航线（甲板上方三选一）。再点一次则不选直接出航', 1500, 800); return; } }
        if (Game.tut) { Game.tut = null; STD.Store.set('tutorialDone', true); }
        Game.hideHint(); Game.timerLeft = null;
        if (STD.Tide) { STD.Tide.open = false; STD.Tide.hover = null; }
        /* 战斗前保存完整快照：此刻退出再读档，会重新出航并得到同一份战果，不会重复扣血 */
        if (Game.mode === 'full') { Game.preSail = Save.exportText(Game.snapshot('pending-sail')); Game.save('pending-sail'); }
        Game.stage = 'battle';
        if (Game.mode !== 'sample') Session.batch((st, exec) => STD.Bots.playAll(st, exec, Session.me));
        const r = Session.dispatch({ type: 'sail' });
        if (!r.ok) { Game.stage = 'recruit'; STD.Audio.play('error'); Hud.toast(r.reason, 1560, 800); }
        Game.sync();
      } else if (Game.stage === 'result') {
        if (Game.mode === 'sample') return;
        Game.warned = false; Game.warnedRoute = false;
        const r = Session.dispatch({ type: 'next' });
        if (!r.ok) { STD.Audio.play('error'); Hud.toast(r.reason, 1560, 800); }
      } else if (Game.stage === 'out') Game.fastForward();
      else if (Game.stage === 'over') { if (Game.mode === 'full') Game.showFinal(); else Game.start(Game.mode); }
    },
    secondary() {
      if (Game.mode === 'full') Game.openReport();
      else Game.start(Game.mode, Game.mode === 'sample' ? null : newSeed());
    },
    act(type) {
      if (!Game.canAct()) return;
      const r = Session.dispatch({ type });
      if (!r.ok) { STD.Audio.play('error'); Hud.toast(r.reason, 200, 940); }
    },
    setSpeed(n, quiet) {
      Director.speed = n === 2 ? 2 : 1; STD.Settings.speed = Director.speed; if (!quiet) STD.Settings.save();
      $('btn-speed1').setAttribute('aria-pressed', Director.speed === 1 ? 'true' : 'false'); $('btn-speed2').setAttribute('aria-pressed', Director.speed === 2 ? 'true' : 'false');
    },
    skip() { if (Game.stage === 'battle') Director.skipBattle(); },
    openReport() {
      if (!Game.report) { Hud.toast('还没有战报', 1560, 900); return; }
      Screens.report({ report: Game.report, round: Game.reportRound, others: Game.others }, () => { Screens.hide(); Game.sync(); });
    },
    showFinal() {
      Screens.final({ G: Session.G, me: Session.me }, (act) => { if (act === 'again') Game.newVoyage(); else if (act === 'title') Game.toTitle(); });
    },
    /* 玩家出局后：不再演出，直接把剩余航程算完 */
    fastForward() {
      Session.batch((s, exec) => {
        let guard = 0;
        while (s.phase !== 'over' && guard++ < 60) {
          if (s.phase === 'recruit') { STD.Bots.playAll(s, exec, Session.me); exec({ type: 'sail' }); } else exec({ type: 'next' });
        }
      });
      Game.stage = 'over'; Hud.hideBanner(); Game.save('over'); Game.sync(); Game.showFinal();
    },

    /* ---------- 教学提示（三次，可跳过） ---------- */
    showHint(step) {
      const H = [null,
        { x: 372, y: 300, cls: 'left', text: '① 把升降机上的船员拖进下方的候场舱，就是招募（每名 3 金）。也可以先点船员，再点舱位。' },
        { x: 430, y: 330, cls: 'down', text: '② 候场舱里的船员不参战。把它拖上甲板；甲板自左向右依次出手。' },
        { x: 1080, y: 760, cls: 'right', text: '③ 排好了就点「出航」。交锋自动进行，结果由规则算定，可以 2 倍速或跳过。' }][step];
      if (!H) return;
      Game.tut = { step };
      const el = $('hint'); $('hint-text').textContent = H.text; el.className = H.cls; el.style.left = H.x + 'px'; el.style.top = H.y + 'px'; el.hidden = false;
      Hud.announce(H.text);
    },
    hideHint() { $('hint').hidden = true; },

    /* ---------- 电脑代管玩家席位 ---------- */
    autoTurn(style) {
      const live = new Proxy({}, { get: (_, k) => Session.G[k] });
      return STD.Bots.play(live, Session.me, (cmd) => Session.dispatch(cmd), style || (Game.auto && Game.auto.style) || 'steady');
    },
    autoKick() {
      if (!Game.auto || !Game.auto.visible || Director.fast) return;
      const sc = Director.scope, W = (ms) => STD.Anim.wait(ms, sc);
      if (Game.stage === 'recruit') W(700).then(() => { Game.autoTurn(); return W(900); }).then(() => Game.primary(true)).catch(() => {});
      else if (Game.stage === 'result' || Game.stage === 'out') W(1400).then(() => Game.primary()).catch(() => {});
    },
    /* 不演出，连续代管 n 局，返回每局摘要。用于验收与模拟 */
    async autoRun(n, opt) {
      opt = opt || {}; const out = [];
      Director.fast = true;
      for (let i = 0; i < n; i++) {
        const seed = (opt.seed || 'auto') + '-' + i, style = opt.style || STYLES[i % 3];
        Game.begin(offersFor(seed)[i % 3], seed);
        let guard = 0, firstOut = false, ghost = 0;
        while (Game.stage !== 'over' && guard++ < 200) {
          if (Game.stage === 'recruit') { if (style !== 'idle') Game.autoTurn(style); Game.primary(true); }
          else if (Game.stage === 'result') Game.primary();
          else if (Game.stage === 'out') Game.primary();
          else break;
        }
        const G = Session.G, me = G.players[Session.me], rep = R.create(Session.opt); let fail = 0;
        Session.log.forEach((c) => { if (!R.exec(rep, c).ok) fail++; });
        ghost = me.ghostFights; firstOut = me.place === G.players.length;
        out.push({ seed, style, hero: me.hero, place: me.place, rounds: G.round, over: G.phase === 'over', stage: Game.stage, firstOut, ghostFights: ghost, anyGhost: G.players.some((p) => p.ghostFights > 0), bad: R.check(G).length, replay: fail === 0 && R.digest(rep) === R.digest(G), cmds: Session.log.length });
        if (i % 5 === 4) await new Promise((r) => setTimeout(r, 0));
      }
      Director.fast = false;
      Director.reset(Session.state); Game.sync();
      return out;
    },

    /* ---------- 读数、按钮与航线图 ---------- */
    sync() {
      if (!Session.G) { Hud.setPrimary('出航', false); Hud.setSecondary(null); if (STD.Tide) STD.Tide.sync(); return; }
      const s = Session.state, hold = Game.stage === 'battle', sample = Game.mode === 'sample', full = Game.mode === 'full', C = R.CFG;
      Hud.setGold(s.gold, Game.last && Game.last.gold !== s.gold);
      if (!hold) Hud.setHull(s.hp, Game.last && Game.last.hp !== s.hp);
      const on = Game.canAct();
      Hud.setShopCtl({ on, gold: s.gold, refreshCost: Game.refreshCost(), frozen: s.frozen, tier: s.tier, maxTier: C.MAX_TIER, upCost: s.upCost, upBase: C.UP_BASE[s.tier - 1] || 0, nextSlots: C.SLOTS[Math.min(C.MAX_TIER, s.tier + 1) - 1] });
      if (Game.stage === 'recruit') Game.phaseText();
      else if (Game.stage === 'over' && full) Hud.setPhase('航程结束｜第 ' + s.me.place + ' 名 · 共 ' + s.round + ' 轮');
      const label = { recruit: sample ? '出航试战' : '出航', battle: sample ? '出航试战' : '交锋中', result: sample ? '出航试战' : '下一轮', out: '看完航程', over: full ? '查看排名' : '新的航程' }[Game.stage];
      Hud.setPrimary(label, Game.stage === 'recruit' || (Game.stage === 'result' && !sample) || Game.stage === 'out' || Game.stage === 'over');
      const battle = Game.stage === 'battle' && !sample;
      $('speedctl').hidden = !battle;
      Hud.setSecondary(battle ? null : sample ? '重置样片' : full ? (Game.report ? '战报 · 第 ' + Game.reportRound + ' 轮' : null) : '重新开局');
      if (!hold) Hud.renderRoute(full ? Game.routeFull() : Game.routeHtml());
      Game.last = { gold: s.gold, hp: hold && Game.last ? Game.last.hp : s.hp };
      if (STD.Tide) STD.Tide.sync();
      Game.noteSave();
    },
    phaseText() {
      const s = Session.state, t = Game.timerLeft;
      Hud.setPhase((Game.mode === 'sample' ? '' : '第 ' + s.round + ' 轮 · ') + '招募｜把船员拖进候场舱，再排上甲板' + (t != null ? '｜' + (t <= 10000 ? '⚠ ' : '') + '剩 ' + Math.ceil(t / 1000) + ' 秒' : ''));
      document.body.classList.toggle('hurry', t != null && t <= 10000);
    },
    routeFull() {
      const s = Session.state, G = Session.G, me = s.me, o = Game.stage === 'over' ? null : Game.opponent(), h = heroOf(me), C = R.CFG;
      let html = '';
      if (h) html += '<div class="route-me"><img src="' + h.art + '" alt=""><div title="' + esc(h.text) + '"><b>' + esc(h.name) + '</b>' + esc(h.short || h.text) + '</div></div>';
      if (o && !o.bye) {
        const seen = o.id != null ? Game.seen[o.id] : null;
        html += '<div class="route-opp"><span class="lab">' + (Game.stage === 'recruit' ? '本轮对手' : '刚交过手') + '</span><b>' + esc(o.name) + '</b><span class="tag">' + (o.hp != null ? '船体 ' + Math.max(0, o.hp) + ' · ' : '') + TIER[o.tier] + '船坞</span>'
          + '<small>' + (o.ghost ? '残影阵容：' + esc(tally(o.units) || '空甲板') : seen ? '第 ' + seen.round + ' 轮所见：' + esc(tally(seen.names) || '空甲板') : '还没有它的公开战报') + '</small></div>';
      } else if (o && o.bye) html += '<div class="route-opp"><span class="lab">本轮对手</span><b>轮空</b><small>本轮不交锋</small></div>';
      const rows = G.players.slice().sort((a, b) => (b.alive - a.alive) || (a.alive ? (b.hp - a.hp) || (a.id - b.id) : a.place - b.place));
      html += '<ul class="rank">' + rows.map((p, i) => '<li class="' + (p.id === Session.me ? 'me ' : '') + (o && o.id === p.id && Game.stage !== 'over' ? 'opp ' : '') + (p.alive ? '' : 'dead') + '"><span class="n">' + (p.alive ? i + 1 : p.place) + '</span><span class="nm">' + esc(p.name) + '</span><span class="hp">' + (p.alive ? Math.max(0, p.hp) : '出局') + '</span><span class="tr">' + (p.alive ? p.tier + '级' : '') + '</span></li>').join('') + '</ul>';
      if (s.alive && Game.stage !== 'over') html += '<p class="route-eco">下轮金币 <b>' + R.goldFor(s.round + 1) + '</b>' + (s.tier < C.MAX_TIER ? ' · 下轮升坞费 <b>' + Math.max(1, s.upCost - 1) + '</b>' : '') + '</p>';
      return html;
    },
    routeHtml() {
      const s = Session.state, G = Session.G, me = s.me, o = Game.opponent();
      let h = '';
      if (Game.stage === 'over') {
        h += '<div class="route-node next"><small>航程结束</small><b>第 ' + me.place + ' 名</b></div>';
        (G.ranking || []).forEach((id) => { const p = G.players[id]; h += '<div class="route-node' + (id === Session.me ? ' me' : '') + '"><small>第 ' + p.place + ' 名</small>' + esc(p.name) + ' · ' + p.wins + ' 胜 ' + p.losses + ' 负</div>'; });
      } else if (!o) h += '<div class="route-node next"><small>本轮对手</small><b>未定</b></div>';
      else if (o.bye) h += '<div class="route-node next"><small>本轮对手</small><b>轮空</b>本轮不交锋</div>';
      else {
        const seen = o.id != null ? Game.seen[o.id] : null;
        h += '<div class="route-node next"><small>' + (Game.stage === 'result' ? '刚交过手' : '本轮对手') + '</small><b>' + esc(o.name) + '</b>'
          + '<span class="tag">' + (o.hp != null ? '船体 ' + Math.max(0, o.hp) + ' · ' : '') + TIER[o.tier] + '船坞</span></div>';
        h += '<div class="route-node"><small>侦察记录</small>' + (seen ? '第 ' + seen.round + ' 轮所见：' + esc(tally(seen.names) || '空甲板') : '还没交过手') + '</div>';
      }
      if (Game.stage !== 'over') h += '<div class="route-node me"><small>我的航程</small>' + (Game.mode === 'sample' ? '表现测试场景' : '第 ' + s.round + ' 轮') + ' · ' + me.wins + ' 胜 ' + me.losses + ' 负' + (me.draws ? ' ' + me.draws + ' 平' : '') + '</div>';
      h += '<p class="route-note">' + (Game.mode === 'sample' ? '固定数据，真实规则结算。' : '种子 ' + esc(Game.seed)) + '</p>';
      return h;
    }
  };

  STD.bus.on('events', (p) => {
    if (Game.stage === 'recruit' && p.cmd.p === Session.me) {
      Game.save('recruit');
      if (Game.tut) {
        const bought = p.events.some((e) => e.type === 'bought'), deck = p.state.deck.some(Boolean);
        if (Game.tut.step === 1 && bought) Game.showHint(deck ? 3 : 2);
        else if (Game.tut.step === 2 && deck) Game.showHint(3);
      }
    }
    Game.sync();
  });
  STD.bus.on('round-ready', (state) => {
    Game.stage = 'recruit';
    Game.timerLeft = STD.Settings.timer && Game.mode === 'full' ? TIMER_MS : null;
    if (!Director.fast) STD.Fx.text('第 ' + state.round + ' 轮 · +' + state.gold + ' 金', 200, 196, { color: '#ffd27a', stroke: '#2a1608', size: 30, max: 1500, rise: 0 });
    Game.save('recruit');
    Game.sync(); Game.autoKick();
  });
  STD.bus.on('battle-done', (info) => {
    const b = info.battle, me = Session.me, round = Session.state.round;
    /* 每轮所有对局都是公开战报：记下各家阵容，供下次侦察 */
    info.events.forEach((e) => {
      if (e.type !== 'battle') return;
      [e.a, e.b].forEach((pid, side) => { if (pid != null && pid !== me) Game.seen[pid] = { round, names: e.events[0].sides[side].units.filter(Boolean).map(unitName) }; });
    });
    if (b) { Game.report = STD.Report.build(b, b.a === me ? 0 : 1); Game.reportRound = round; }
    Game.others = info.events.filter((e) => e.type === 'battle' && e !== b).map((e) => e.names[0] + (e.winner === 0 ? ' 胜 ' : e.winner === 1 ? ' 负 ' : ' 平 ') + e.names[1] + (e.damage ? '（−' + e.damage + '）' : ''));
    Game.stage = info.over ? 'over' : info.out ? 'out' : 'result';
    if (Game.mode === 'sample') Hud.setPhase('试战结束｜点「重置样片」可以再看一遍');
    if (Game.stage === 'out' && !Director.fast) STD.Anim.wait(900, Director.scope).then(() => { Hud.banner('你的船坞沉没 · 第 ' + Session.state.me.place + ' 名', '点「看完航程」查看最终排名'); STD.Audio.play('lose'); }, () => {});
    if (info.over) {
      const place = Session.state.me.place;
      if (Director.fast) { if (Game.mode === 'full') Game.showFinal(); }
      else STD.Anim.wait(1100, Director.scope).then(() => {
        STD.Audio.play(place === 1 ? 'win' : 'lose');
        if (Game.mode === 'full') Game.showFinal(); else Hud.banner('航程结束 · 第 ' + place + ' 名', place === 1 ? '你的船坞撑到了最后' : '船体耗尽，本次航程到此为止');
      }, () => {});
    }
    Game.save(Game.stage === 'over' ? 'over' : 'result');
    Game.sync(); Game.autoKick();
  });
  /* 可选倒计时：只在招募阶段走，暂停与弹窗时不走 */
  let lastSec = -1;
  STD.bus.on('tick', (dt) => {
    if (Game.timerLeft == null || Game.stage !== 'recruit' || Director.busy || Screens.current || !$('settings').hidden) return;
    Game.timerLeft -= dt;
    const sec = Math.ceil(Game.timerLeft / 1000);
    if (sec !== lastSec) { lastSec = sec; Game.phaseText(); if (sec <= 5 && sec > 0) STD.Audio.play('hover'); }
    if (Game.timerLeft <= 0) { Game.timerLeft = null; Hud.announce('时间到，自动出航'); Game.primary(true); }
  });

  STD.Game = Game;
})(window);
