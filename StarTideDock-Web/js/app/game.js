/* 对局流程：开局场景、主按钮（出航 / 下一轮 / 新航程）、电脑船长行动时机、右侧航线图。
   只调用 Session 发命令，不直接改规则数据。 */
(function (g) {
  'use strict';
  const STD = g.STD, R = STD.Rules, Hud = STD.Hud, Session = STD.Session, Director = STD.Director;
  const TIER = ['', '一级', '二级', '三级', '四级', '五级'];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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
  const newSeed = () => 'std-' + Date.now().toString(36);

  const Game = {
    mode: 'practice', seed: '', stage: 'recruit', seen: {}, warned: false, last: null,
    start(mode, seed) {
      Game.mode = mode || Game.mode; Game.seed = Game.mode === 'sample' ? 'sample' : (seed || newSeed());
      const b = Game.mode === 'sample' ? buildSample() : buildPractice(Game.seed);
      Session.begin(b.s, 0, b.opt);
      Session.log = b.fixed ? [] : [{ type: 'start' }];
      Game.stage = 'recruit'; Game.seen = {}; Game.warned = false; Game.last = null;
      Director.reset(Session.state);
      Game.sync();
    },
    opponent() {
      const G = Session.G, me = Session.me, pr = (G.pairs || []).find((p) => p.a === me || p.b === me);
      if (!pr) return null;
      const id = pr.a === me ? pr.b : pr.a;
      if (id == null) return pr.ghost && G.ghost ? { ghost: true, name: G.ghost.name + '（残影）', tier: G.ghost.tier, hp: null, id: null } : { bye: true };
      const p = G.players[id];
      return { id, name: p.name, tier: p.tier, hp: p.hp, wins: p.wins, losses: p.losses, draws: p.draws, ai: p.ai };
    },
    canAct() { return Game.stage === 'recruit' && !Director.busy && Session.state.phase === 'recruit' && Session.state.alive; },
    primary() {
      if (Director.busy) return;
      const s = Session.state;
      if (Game.stage === 'recruit') {
        if (!s.deck.some(Boolean) && !Game.warned) {
          const idle = s.bench.some(Boolean) || s.gold >= R.CFG.BUY;
          if (Game.mode === 'sample') { STD.Audio.play('error'); Hud.toast('甲板上还没有船员：先招募，再把船员拖上甲板', 1560, 800); return; }
          if (idle) { Game.warned = true; STD.Audio.play('error'); Hud.toast('甲板是空的，这样出航必败。再点一次确认出航', 1500, 800); return; }
        }
        Game.stage = 'battle';
        if (Game.mode !== 'sample') Session.batch((st, exec) => STD.Bots.playAll(st, exec, Session.me));
        const r = Session.dispatch({ type: 'sail' });
        if (!r.ok) { Game.stage = 'recruit'; STD.Audio.play('error'); Hud.toast(r.reason, 1560, 800); }
        Game.sync();
      } else if (Game.stage === 'result') {
        if (Game.mode === 'sample') return;
        Game.warned = false;
        const r = Session.dispatch({ type: 'next' });
        if (!r.ok) { STD.Audio.play('error'); Hud.toast(r.reason, 1560, 800); }
      } else if (Game.stage === 'over') Game.start(Game.mode);
    },
    secondary() { Game.start(Game.mode, Game.mode === 'sample' ? null : newSeed()); },
    act(type) {
      if (!Game.canAct()) return;
      const r = Session.dispatch({ type });
      if (!r.ok) { STD.Audio.play('error'); Hud.toast(r.reason, 200, 940); }
    },

    /* 把读数、按钮与航线图对齐到当前状态。交锋演出期间不提前透露耐久变化 */
    sync() {
      const s = Session.state, hold = Game.stage === 'battle', sample = Game.mode === 'sample', C = R.CFG;
      Hud.setGold(s.gold, Game.last && Game.last.gold !== s.gold);
      if (!hold) Hud.setHull(s.hp, Game.last && Game.last.hp !== s.hp);
      const on = Game.canAct();
      Hud.setShopCtl({ on, gold: s.gold, refreshCost: C.REFRESH, frozen: s.frozen, tier: s.tier, maxTier: C.MAX_TIER, upCost: s.upCost, upBase: C.UP_BASE[s.tier - 1] || 0, nextSlots: C.SLOTS[Math.min(C.MAX_TIER, s.tier + 1) - 1] });
      if (Game.stage === 'recruit') Hud.setPhase((sample ? '' : '第 ' + s.round + ' 轮 · ') + '招募｜把船员拖进候场舱，再排上甲板');
      Hud.setPrimary(Game.stage === 'result' && !sample ? '下一轮' : Game.stage === 'over' ? '新的航程' : sample ? '出航试战' : '出航',
        Game.stage === 'recruit' || (Game.stage === 'result' && !sample) || Game.stage === 'over');
      Hud.setSecondary(sample ? '重置样片' : '重新开局');
      if (!hold) Hud.renderRoute(Game.routeHtml());
      Game.last = { gold: s.gold, hp: hold && Game.last ? Game.last.hp : s.hp };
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
        h += '<div class="route-node"><small>侦察记录</small>' + (seen ? '第 ' + seen.round + ' 轮所见：' + esc(seen.names.join('、') || '空甲板') : '还没交过手') + '</div>';
      }
      if (Game.stage !== 'over') h += '<div class="route-node me"><small>我的航程</small>' + (Game.mode === 'sample' ? '表现测试场景' : '第 ' + s.round + ' 轮') + ' · ' + me.wins + ' 胜 ' + me.losses + ' 负' + (me.draws ? ' ' + me.draws + ' 平' : '') + '</div>';
      h += '<p class="route-note">' + (Game.mode === 'sample' ? '固定数据，真实规则结算。' : '种子 ' + esc(Game.seed)) + '</p>';
      return h;
    }
  };

  STD.bus.on('events', () => Game.sync());
  STD.bus.on('round-ready', () => { Game.stage = 'recruit'; Game.sync(); });
  STD.bus.on('battle-done', (info) => {
    const b = info.battle, me = Session.me;
    if (b) {
      /* 记下对手这一轮的阵容，供下次侦察 */
      const es = b.a === me ? 1 : 0, oid = b.a === me ? b.b : b.a;
      if (oid != null) Game.seen[oid] = { round: Session.state.round, names: b.events[0].sides[es].units.filter(Boolean).map((u) => (u.elite ? '精英' : '') + STD.defOf(u.crew).name) };
    }
    Game.stage = info.over ? 'over' : 'result';
    if (Game.mode === 'sample') Hud.setPhase('试战结束｜点「重置样片」可以再看一遍');
    if (info.over) {
      const place = Session.state.me.place;
      STD.Anim.wait(1100, Director.scope).then(() => { Hud.banner('航程结束 · 第 ' + place + ' 名', place === 1 ? '你的船坞撑到了最后' : '船体耗尽，本次航程到此为止'); STD.Audio.play(place === 1 ? 'win' : 'lose'); }, () => {});
    }
    Game.sync();
  });

  STD.Game = Game;
})(window);
