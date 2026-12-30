/* 会话：界面唯一的规则入口。持有整局规则状态 G 与命令日志；界面只看到本席位的视图 state。
   dispatch 提交命令并广播事件；preview 只试算、不提交；batch 供电脑船长在同一份副本上连续执行。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const GLOBAL = { start: 1, sail: 1, next: 1 };

  function view(G, me) {
    const p = G.players[me];
    return { phase: G.phase, round: G.round, gold: p.gold, shop: p.shop, deck: p.deck, bench: p.bench, tier: p.tier, upCost: p.upCost, frozen: p.frozen, hp: p.hp, alive: p.alive, place: p.place, me: p, G };
  }
  const Session = {
    G: null, me: 0, opt: null, log: [], state: null,
    begin(G, me, opt) { Session.G = G; Session.me = me; Session.opt = opt || null; Session.log = []; Session.state = view(G, me); return Session.state; },
    fill(cmd) { return GLOBAL[cmd.type] || cmd.p != null ? cmd : Object.assign({ p: Session.me }, cmd); },
    preview(cmd) {
      const r = STD.Rules.apply(Session.G, Session.fill(cmd));
      return r.ok ? { ok: true, state: view(r.state, Session.me), events: r.events } : { ok: false, reason: r.reason };
    },
    dispatch(cmd) {
      const prev = Session.state, c = Session.fill(cmd), r = STD.Rules.apply(Session.G, c);
      if (r.ok) {
        Session.G = r.state; Session.log.push(c); Session.state = view(r.state, Session.me);
        STD.bus.emit('events', { events: r.events, state: Session.state, prev, cmd: c });
      }
      return r;
    },
    /* fn(s, exec)：在一份副本上执行多条命令，成功的记入日志；不向表现层广播 */
    batch(fn) {
      const s = STD.clone(Session.G), cmds = [];
      fn(s, (cmd) => { const r = STD.Rules.exec(s, cmd); if (r.ok) cmds.push(cmd); return r; });
      Session.G = s; Array.prototype.push.apply(Session.log, cmds); Session.state = view(s, Session.me);
      return cmds.length;
    }
  };
  STD.Session = Session;
})(typeof window !== 'undefined' ? window : globalThis);
