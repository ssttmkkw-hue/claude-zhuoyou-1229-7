/* 会话：界面唯一的规则入口。dispatch 提交命令并广播事件；preview 只试算、不提交。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const Session = {
    rules: null, state: null,
    start(rules) { Session.rules = rules; Session.state = rules.init(); return Session.state; },
    preview(cmd) { return Session.rules.apply(Session.state, cmd); },
    dispatch(cmd) {
      const prev = Session.state, r = Session.rules.apply(prev, cmd);
      if (r.ok) { Session.state = r.state; STD.bus.emit('events', { events: r.events, state: r.state, prev, cmd }); }
      return r;
    }
  };
  STD.Session = Session;
})(typeof window !== 'undefined' ? window : globalThis);
