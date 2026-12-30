/* 潮汐航线（独立开关，Rules.create({ routes: true }) 时启用）。
   第 3 轮起每 3 轮，在招募阶段开始时向所有人公开同样的三条航线；每人选一条，持续三场战斗；出航前可改选。
   效果只看甲板的固定物理槽位编号与「初始船员」（开战时就在场上的单位；召唤物与复制体不算）。
   数值在 js/data/balance.js 的 routes 里。 */
(function (g) {
  'use strict';
  const STD = g.STD, BAL = (STD.BALANCE && STD.BALANCE.routes) || {};
  const START = 3, EVERY = 3, LAST = 3;
  const tw = Object.assign({ bonus: 3 }, BAL.tailwind), fg = Object.assign({ cut: 3 }, BAL.fog), bf = Object.assign({ atk: 2, hp: 2 }, BAL.backflow);
  const DEFS = {
    tailwind: { id: 'tailwind', name: '顺风线', short: '顺风', slots: [0, 1], bonus: tw.bonus, color: '255,196,90',
      text: '1、2 号位的初始船员：本场第一次主动攻击 +' + tw.bonus + ' 攻击，只管那一次。', tip: '把出手早、攻击高的船员放在 1、2 号位。' },
    fog: { id: 'fog', name: '雾港线', short: '雾港', slots: [4, 5], cut: fg.cut, color: '150,200,255',
      text: '5、6 号位的初始船员：本场第一次受到的伤害 −' + fg.cut + '（最低 0）。陶甲先挡，减免留给下一次。', tip: '把怕被秒的核心放在 5、6 号位。' },
    backflow: { id: 'backflow', name: '回流线', short: '回流', slots: [], token: 'tide_drone', color: '120,230,200',
      text: '本方第一名初始船员阵亡、那一批遗言结算完后：在最左侧空位召唤一架 ' + bf.atk + '/' + bf.hp + ' 回流无人机。甲板满则落空，每场一次。', tip: '适合人少或爱换血的阵容。' }
  };
  const IDS = ['tailwind', 'fog', 'backflow'];
  const isOfferRound = (r) => r >= START && (r - START) % EVERY === 0;
  /* 下一次公开航线的轮次 */
  const nextOffer = (r) => (r < START ? START : r + ((EVERY - ((r - START) % EVERY)) % EVERY || (isOfferRound(r) ? 0 : EVERY)));

  /* 每轮开始时调用：到了公开轮就给每个存活席位同样的三条 */
  function offer(s) {
    if (!isOfferRound(s.round)) { s.routeOffer = null; return; }
    s.routeOffer = {};
    s.players.forEach((p) => { if (p.alive) s.routeOffer[p.id] = IDS.slice(); });
  }
  function choose(s, p, id) {
    if (!s.routeOffer || !s.routeOffer[p.id]) return { ok: false, reason: '现在不是选航线的时候（第 ' + START + ' 轮起每 ' + EVERY + ' 轮一次）' };
    if (s.routeOffer[p.id].indexOf(id) < 0) return { ok: false, reason: '没有这条航线' };
    p.route = id; p.routeLeft = LAST;
    return { ok: true };
  }
  /* 预览：按当前甲板，这条航线会照顾到谁。返回 { slots, units, note } */
  function preview(deck, id) {
    const d = DEFS[id]; if (!d) return { slots: [], units: [], note: '' };
    if (id === 'backflow') { const n = deck.filter(Boolean).length; return { slots: [], units: [], note: n ? '首名船员阵亡后补一架无人机' : '甲板上还没有船员，不会触发' }; }
    const units = d.slots.map((i) => deck[i]).filter(Boolean);
    return { slots: d.slots.slice(), units, note: units.length ? '' : (d.slots[0] + 1) + '、' + (d.slots[1] + 1) + ' 号位现在没有船员' };
  }

  /* 一场战斗里的航线运行时。api：{ meta, board, emit, first }。
     所有触发都会发出 { t: 'route', kind, side, route, u?, n? } 事件，供演出、提示与战报使用。 */
  function runtime(api) {
    const meta = api.meta, board = api.board, emit = api.emit, order = [api.first, 1 - api.first], st = [null, null];
    return {
      begin() {
        order.forEach((s) => {
          const d = DEFS[meta[s].route]; if (!d) return;
          const us = d.slots.map((i) => board[s][i]).filter((u) => u && u.initial && u.hp > 0);
          st[s] = { id: d.id, pend: {}, back: d.id === 'backflow' };
          us.forEach((u) => { st[s].pend[u.id] = true; });
          emit({ t: 'route', kind: 'begin', side: s, route: d.id, us: us.map((u) => u.id) });
        });
      },
      /* 顺风线：1–2 号位初始船员的第一次主动攻击 */
      attackBonus(a) {
        const r = st[a.side]; if (!r || r.id !== 'tailwind' || !r.pend[a.id]) return 0;
        delete r.pend[a.id];
        emit({ t: 'route', kind: 'tailwind', side: a.side, route: 'tailwind', u: a.id, n: DEFS.tailwind.bonus });
        return DEFS.tailwind.bonus;
      },
      /* 雾港线：5–6 号位初始船员的第一次正伤害。被陶甲挡下的那次不会走到这里，减免因此保留 */
      reduce(v, n) {
        const r = st[v.side]; if (!r || r.id !== 'fog' || !r.pend[v.id] || n <= 0) return 0;
        delete r.pend[v.id];
        const cut = Math.min(DEFS.fog.cut, n);
        emit({ t: 'route', kind: 'fog', side: v.side, route: 'fog', u: v.id, n: cut });
        return cut;
      },
      /* 回流线：本方首个初始船员阵亡并完成该批遗言之后 */
      afterDeaths(dead, summon) {
        order.forEach((s) => {
          const r = st[s]; if (!r || !r.back || !dead.some((u) => u.side === s && u.initial)) return;
          r.back = false;
          emit({ t: 'route', kind: 'backflow', side: s, route: 'backflow' });
          summon(s, DEFS.backflow.token, -1, null, false);   /* near = -1：自左向右找第一个空位，找不到即落空 */
        });
      }
    };
  }

  STD.Routes = { DEFS, IDS, START, EVERY, LAST, isOfferRound, nextOffer, offer, choose, preview, runtime };
})(typeof window !== 'undefined' ? window : globalThis);
