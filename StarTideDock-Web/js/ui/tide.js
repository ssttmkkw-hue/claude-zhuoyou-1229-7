/* 潮汐航线的界面：三选一卡片、已选标签、甲板投影、交锋时公开双方选择。
   只读规则状态、只发 route 命令；图形是自绘的三枚航线徽记（顺风：三道风纹；雾港：灯下雾层；回流：回卷的浪）。 */
(function (g) {
  'use strict';
  const STD = g.STD, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* 徽记路径（24×24 视窗），DOM 与画布共用 */
  const PATHS = {
    tailwind: ['M3 7 H13 a3 3 0 1 0 -3 -3', 'M3 12 H19 a3 3 0 1 1 -3 3', 'M3 17 H10'],
    fog: ['M12 3 a4 4 0 0 1 4 4 v2 H8 V7 a4 4 0 0 1 4 -4 Z', 'M3 13 H21', 'M5 17 H19', 'M8 21 H16'],
    backflow: ['M20 8 A8 8 0 1 0 20 16', 'M20 3 V8 H15', 'M10 12 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0']
  };
  const glyph = (id, size) => '<svg class="tg" viewBox="0 0 24 24" width="' + (size || 44) + '" height="' + (size || 44) + '" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + (PATHS[id] || []).map((d) => '<path d="' + d + '"/>').join('') + '</svg>';
  const nameOf = (u) => (u.elite ? '精英' : '') + STD.defOf(u.crew).name;

  const Tide = {
    PATHS, glyph, open: false, hover: null, key: '',
    def(id) { return STD.Routes.DEFS[id]; },
    /* 当前是否处在「本轮可选」的时刻，以及本轮是否已经选好 */
    status() {
      const S = STD.Session, G = S.G; if (!G || !G.routes) return null;
      const me = G.players[S.me], offer = G.phase === 'recruit' && G.routeOffer && G.routeOffer[S.me] ? G.routeOffer[S.me] : null;
      return { me, offer, picked: offer && me.route ? me.route : null, route: me.route, left: me.routeLeft, round: G.round, next: STD.Routes.nextOffer(G.round + (offer ? 0 : 0)) };
    },
    /* 招募阶段：没选时摊开三张卡，选好后收成一枚标签（公开轮里可点开改选） */
    sync() {
      const el = $('tide'), Game = STD.Game, st = Tide.status();
      if (!st || !st.me.alive || Game.stage === 'title' || Game.stage === 'over') { if (!el.hidden) { el.hidden = true; el.innerHTML = ''; Tide.key = ''; } Tide.project(); return; }
      if (Game.stage !== 'recruit') {                                   /* 交锋时由 battle() 接管；出航后就不能再改选，先把入口收起来 */
        const chip = el.querySelector('.tide-chip[data-open]'), cards = el.querySelector('.tide-cards');
        if (chip) { chip.removeAttribute('data-open'); chip.disabled = true; const i = chip.querySelector('i'); if (i) i.remove(); Tide.key = ''; }
        if (cards) { el.innerHTML = ''; el.hidden = true; Tide.key = ''; }
        Tide.project(); return;
      }
      const deck = st.me.deck, showCards = st.offer && (!st.picked || Tide.open);
      const key = ['r', st.round, st.route, st.left, showCards ? 1 : 0, deck.map((u) => (u ? u.uid : '-')).join(''), STD.Game.canAct() ? 1 : 0].join('|');
      if (key !== Tide.key) {
        Tide.key = key;
        let h = '';
        if (showCards) {
          h += '<div class="tide-cards" role="group" aria-label="潮汐航线三选一"><p class="tide-head"><b>潮汐航线</b>第 ' + st.round + ' 轮公开 · 八位船长看到的是同样三条 · 选一条，管接下来三场 · 出航前可改选</p><div class="tide-row">';
          st.offer.forEach((id) => {
            const d = Tide.def(id), pv = STD.Routes.preview(deck, id);
            const who = pv.units.length ? '照顾：' + pv.units.map(nameOf).join('、') : pv.note;
            h += '<button type="button" class="tide-card r-' + id + '" data-route="' + id + '" aria-pressed="' + (st.picked === id ? 'true' : 'false') + '">' + glyph(id, 54) + '<b>' + d.name + '</b><p>' + esc(d.text) + '</p><small class="' + (pv.units.length || id === 'backflow' ? 'who' : 'who none') + '">' + esc(who) + '</small></button>';
          });
          h += '</div></div>';
        } else if (st.route) {
          const d = Tide.def(st.route), txt = d.name + ' · ' + (st.picked ? '本轮起管 ' + st.left + ' 场' : '还剩 ' + st.left + ' 场');
          h += st.offer ? '<button type="button" class="tide-chip r-' + st.route + '" data-open="1" title="' + esc(d.text) + '">' + glyph(st.route, 34) + '<span>' + txt + '</span><i>改选</i></button>'
            : '<div class="tide-chip static r-' + st.route + '" title="' + esc(d.text) + '">' + glyph(st.route, 34) + '<span>' + txt + '</span></div>';
        } else h += '<div class="tide-chip static none"><span>潮汐航线 · ' + (st.round < STD.Routes.START ? '第 ' + STD.Routes.START + ' 轮公开' : '本期未选，第 ' + Tide.nextRound(st.round) + ' 轮再公开') + '</span></div>';
        el.innerHTML = h; el.hidden = false; el.className = showCards ? 'cards' : 'chip';
      }
      Tide.project();
    },
    nextRound(r) { const R = STD.Routes; let n = r + 1; while (!R.isOfferRound(n)) n++; return n; },
    /* 甲板投影：把航线照顾的物理槽位画在甲板上。悬停卡片时预览那一条 */
    project() {
      const T = STD.Tokens, Game = STD.Game, st = Tide.status();
      if (!st || !st.me.alive || (Game.stage !== 'recruit')) { if (Game.stage !== 'battle' && Game.stage !== 'result') T.proj = []; T.slotNums = !!st && (Game.stage === 'recruit' || Game.stage === 'battle' || Game.stage === 'result'); return; }
      T.slotNums = true;
      const id = Tide.hover || st.route, out = [];
      if (id) {
        const pv = STD.Routes.preview(st.me.deck, id), strong = !!Tide.hover;
        pv.slots.forEach((i) => out.push({ zone: 'deck', idx: i, route: id, strong, empty: !st.me.deck[i] }));
        if (id === 'backflow') { const i = st.me.deck.findIndex((u) => !u); if (i >= 0) out.push({ zone: 'deck', idx: i, route: id, strong, empty: true }); }
      }
      T.proj = out;
    },
    /* 交锋开始：公开双方的航线，并把双方受照顾的槽位投到各自甲板上 */
    battle(start, ms) {
      const el = $('tide'), T = STD.Tokens, es = 1 - ms, out = [];
      if (!STD.Session.G || !STD.Session.G.routes) return;
      const chip = (side, label) => { const id = start.sides[side].route, d = id && Tide.def(id); return '<div class="tide-chip static ' + (d ? 'r-' + id : 'none') + '" title="' + (d ? esc(d.text) : '') + '">' + (d ? glyph(id, 34) : '') + '<span>' + label + '：' + (d ? d.name : '没有航线') + '</span></div>'; };
      el.innerHTML = '<div class="tide-vs">' + chip(ms, '我方') + chip(es, '对方') + '</div>'; el.className = 'vs'; el.hidden = false; Tide.key = 'battle';
      [ms, es].forEach((side) => {
        const id = start.sides[side].route, d = id && Tide.def(id); if (!d) return;
        d.slots.forEach((i) => { const u = start.sides[side].units[i]; if (u) out.push({ zone: side === ms ? 'deck' : 'enemy', idx: i, route: id, strong: true, uid: u.id }); });
      });
      T.proj = out; T.slotNums = true;
      const a = start.sides[ms].route, b = start.sides[es].route;
      STD.Hud.announce('我方航线：' + (a ? Tide.def(a).name : '无') + '；对方航线：' + (b ? Tide.def(b).name : '无'));
    },
    /* 某名船员的航线效果已经用掉：撤掉它脚下的投影 */
    spend(uid) { const T = STD.Tokens; T.proj = (T.proj || []).filter((p) => p.uid !== uid); },
    init() {
      const el = $('tide');
      el.addEventListener('click', (e) => {
        const card = e.target.closest('[data-route]'), open = e.target.closest('[data-open]');
        if (open) { Tide.open = true; Tide.key = ''; STD.Audio.play('select'); Tide.sync(); const f = el.querySelector('[aria-pressed="true"]') || el.querySelector('[data-route]'); if (f) f.focus(); return; }
        if (!card) return;
        if (!STD.Game.canAct()) { STD.Audio.play('error'); return; }
        const id = card.getAttribute('data-route'), r = STD.Session.dispatch({ type: 'route', route: id });
        if (!r.ok) { STD.Audio.play('error'); STD.Hud.toast(r.reason, 966, 470); return; }
        Tide.open = false; Tide.hover = null; Tide.key = '';
        STD.Audio.play('route'); STD.Hud.announce('已选' + Tide.def(id).name + '，接下来三场生效');
        STD.Game.sync();
        const chip = el.querySelector('[data-open]'); if (chip) chip.focus();
      });
      const hov = (e, on) => { const card = e.target.closest && e.target.closest('[data-route]'); if (!card && on) return; Tide.hover = on && card ? card.getAttribute('data-route') : null; Tide.project(); };
      el.addEventListener('mouseover', (e) => hov(e, true)); el.addEventListener('mouseout', (e) => hov(e, false));
      el.addEventListener('focusin', (e) => hov(e, true)); el.addEventListener('focusout', (e) => hov(e, false));
      el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && Tide.open) { Tide.open = false; Tide.key = ''; Tide.sync(); } });
    }
  };
  STD.Tide = Tide;
})(window);
