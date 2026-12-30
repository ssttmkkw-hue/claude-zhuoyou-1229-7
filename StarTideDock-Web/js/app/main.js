/* 启动：加载素材 → 建场景 → 开局 → 进入主循环。
   index.html 默认进入标题页；?scene=sample 是保留下来的表现测试场景，?scene=practice 是双人练习，?scene=full&seed=…&hero=… 直接开一局八人对局，?auto=1 让电脑代管玩家席位。 */
(function (g) {
  'use strict';
  const STD = g.STD;

  function boot() {
    const Hud = STD.Hud, Session = STD.Session, Director = STD.Director, Game = STD.Game;
    const q = new URLSearchParams(g.location.search);
    STD.Stage.init();
    STD.Settings.apply();
    Hud.init({
      battle() { Game.primary(); },
      reset() { Game.secondary(); },
      refresh() { Game.act('refresh'); },
      freeze() { Game.act('freeze'); },
      upgrade() { Game.act('upgrade'); },
      slot(zone, idx) { STD.Input.slot(zone, idx); }
    });
    STD.Input.init();
    STD.Assets.load(() => {
      STD.Screens.init(); STD.Tide.init();
      Game.boot(q);
      STD.Stage.start();
      document.body.classList.add('ready');
      const miss = STD.Assets.missing();
      if (miss.length) Hud.toast('缺少素材，已用占位剪影：' + miss.join('、'), 960, 300);
    });
    STD.debug = {
      state: () => Session.state,
      game: () => ({ mode: Game.mode, stage: Game.stage, seed: Game.seed, round: Session.state.round, cmds: Session.log.length, screen: STD.Screens.current, digest: Session.G ? STD.Rules.digest(Session.G) : null, hp: Session.state.hp, place: Session.state.place, timer: Game.timerLeft, speed: Director.speed, save: { ok: STD.Save.available, seq: STD.Save.seq } }),
      counts: () => ({ fx: STD.Fx.count(), anim: STD.Anim.counts(), voices: STD.Audio.voices(), tokens: STD.Tokens.list.length, busy: Director.busy }),
      perf: () => STD.Stage.perfReport(),
      check: () => (Session.G ? STD.Rules.check(Session.G) : [])
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
