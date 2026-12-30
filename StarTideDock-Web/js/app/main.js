/* 启动：加载素材 → 建场景 → 开局 → 进入主循环。 */
(function (g) {
  'use strict';
  const STD = g.STD;

  function routeHtml(state) {
    return '<div class="route-node next"><small>下一位对手</small><b>' + state.enemyName + '</b><span class="tag">陶甲鲸拖船 ×1</span></div>' +
      '<div class="route-node"><small>第 2 站</small>航线未定</div>' +
      '<div class="route-node"><small>第 3 站</small>航线未定</div>' +
      '<p class="route-note">样片使用固定数据。</p>';
  }

  function boot() {
    const Hud = STD.Hud, Session = STD.Session, Director = STD.Director;
    STD.Stage.init();
    STD.Settings.apply();
    const state = Session.start(STD.SampleRules);
    Hud.init({
      battle() {
        const r = Session.dispatch({ type: 'battle' });
        if (!r.ok) { STD.Audio.play('error'); Hud.toast(r.reason, 1560, 800); }
      },
      reset() { Session.dispatch({ type: 'reset' }); },
      slot(zone, idx) { STD.Input.slot(zone, idx); }
    });
    STD.Input.init();
    const fresh = (s) => { Hud.setGold(s.gold, false); Hud.setPhase('招募｜把船员拖进候场舱，再排上甲板'); Hud.renderRoute(routeHtml(s)); };
    STD.bus.on('reset-view', fresh);
    STD.Assets.load(() => {
      fresh(state);
      Director.layout(state, { instant: true });
      STD.Stage.start();
      document.body.classList.add('ready');
      const miss = STD.Assets.missing();
      if (miss.length) Hud.toast('缺少素材，已用占位剪影：' + miss.join('、'), 960, 300);
    });
    STD.debug = {
      state: () => Session.state,
      counts: () => ({ fx: STD.Fx.count(), anim: STD.Anim.counts(), voices: STD.Audio.voices(), tokens: STD.Tokens.list.length, busy: Director.busy }),
      perf: () => STD.Stage.perfReport()
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
