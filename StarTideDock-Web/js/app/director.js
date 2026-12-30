/* 演出导演：消费规则事件，安排补间、粒子、音效。战果在事件里早已确定，这里只负责把它演出来。
   时序（毫秒）：悬停 100 / 吸附 150 / 攻击预备 120 / 突进 95 / 命中停顿 45 / 回位 180。 */
(function (g) {
  'use strict';
  const STD = g.STD, L = STD.Layout, A = STD.Anim, E = STD.Ease;
  const T = { hover: 100, snap: 150, windup: 120, lunge: 95, hitstop: 45, recover: 180, bounce: 240, exit: 340, gap: 300 };
  const Tokens = STD.Tokens, Fx = STD.Fx, Audio = STD.Audio, Hud = STD.Hud;

  const Director = {
    T, scope: new A.Scope(), busy: false,
    /* 关键时刻打点（表现时钟，毫秒），供逐帧验收核对时序 */
    log: [],
    mark(tag, extra) { if (Director.log.length < 400) Director.log.push(Object.assign({ t: +A.time.toFixed(1), tag }, extra || {})); },

    /* 把立牌对齐到给定状态。instant 用于开场与重置；except 为正在被拖动的立牌 */
    layout(state, opt) {
      opt = opt || {};
      const seen = {}, n = state.shop.length, S = STD.Scene.S;
      S.shopN = n;
      [['shop', state.shop], ['deck', state.deck], ['bench', state.bench]].forEach((z) => {
        z[1].forEach((u, i) => {
          if (!u) return;
          const pos = L.slot(z[0], i, n), t = opt.preview ? Tokens.get(u.uid) : Tokens.ensure(u, z[0], pos);
          if (!t) return;
          seen[u.uid] = 1;
          if (u.uid === opt.except) return;
          if (opt.instant) { A.killOf(t); Object.assign(t, { x: pos.x, y: pos.y, s: pos.s, ox: 0, oy: 0, sc: 1, lift: 0, rot: 0, sx: 1, sy: 1, alpha: 1, flash: 0, z: 0, free: false }); }
          else A.tween(t, { x: pos.x, y: pos.y, s: pos.s, ox: 0, oy: 0, sc: 1, lift: 0, rot: 0 }, T.snap, E.outCubic, Director.scope);
        });
      });
      if (!opt.preview) {
        Tokens.list.slice().forEach((t) => { if (!seen[t.uid] && !(Director.busy && t.zone === 'enemy')) Tokens.remove(t.uid); });
        Hud.updateSlots(state);
      }
    },

    onEvents(p) {
      const evs = p.events, state = p.state;
      if (!evs.length) { Director.layout(state); return; }
      const first = evs[0];
      if (first.type === 'reset') { Director.reset(state); return; }
      if (first.type === 'battle_start') { Director.layout(state); Director.playBattle(evs).catch((e) => { if (e !== A.CANCEL) throw e; }); return; }
      Director.layout(state);
      evs.forEach((ev) => {
        if (ev.type === 'bought') {
          Audio.play('coin'); Audio.play('drop');
          Hud.setGold(ev.gold, true);
          const pos = Tokens.screenPos(ev.uid), home = STD.Board.find({ bench: state.bench, deck: state.deck }, ev.uid);
          const hp = home ? L.slot(home.zone, home.idx) : pos;
          Fx.text('−' + ev.cost + ' 金', hp.x, hp.y - 150 * hp.s - 8, { color: '#ffd27a', stroke: '#2a1608', size: 30, max: 950 });
          Fx.ring(hp.x, hp.y, '255,200,120', 30, 78);
          Hud.announce('已招募' + STD.CREW[Tokens.get(ev.uid).crew].name + '，花费 ' + ev.cost + ' 金，剩余 ' + ev.gold + ' 金');
        } else if (ev.type === 'moved') {
          Audio.play('drop');
        }
      });
    },

    reset(state) {
      Director.scope.cancel(); Director.scope = new A.Scope(); Director.busy = false; Director.log.length = 0;
      Fx.clear(); Audio.stopAll(); Tokens.clear();
      const S = STD.Scene.S; A.killOf(S); S.elev = 0; S.enemy = 0; S.dim = 0;
      Hud.hideBanner(); Hud.hideTip(); Hud.hideToast(); Hud.hideDragTag(); Hud.previewGold(null);
      Hud.setBattle(false); Hud.setEnemyLabel(null);
      Hud.setGold(state.gold, false);
      Director.layout(state, { instant: true });
      STD.bus.emit('reset-view', state);
      Audio.play('reset');
    },

    /* 无效落点：回弹并说明原因 */
    bounce(t, home, reason, at) {
      Audio.play('error');
      A.tween(t, { x: home.x, y: home.y, s: home.s, sc: 1, lift: 0, rot: 0 }, T.bounce, E.outBack, Director.scope);
      if (reason) Hud.toast(reason, at.x, at.y);
    },

    async playBattle(evs) {
      const sc = Director.scope, S = STD.Scene.S, start = evs[0];
      Director.busy = true;
      Hud.setBattle(true); Hud.hideTip(); Hud.setPhase('交锋｜对方飞船正从雾中靠近');
      start.sides[1].forEach((u) => { if (u) Tokens.ensure(u, 'enemy', L.enemySlot(u.slot)); });
      Audio.play('horn');
      A.tween(S, { elev: 1 }, 720, E.inCubic, sc); A.tween(S, { dim: 1 }, 420, E.outQuad, sc);
      await A.wait(300, sc);
      Audio.play('whoosh');
      await A.tween(S, { enemy: 1 }, 980, E.outCubic, sc);
      Hud.setEnemyLabel(start.names[1]); Hud.setPhase('交锋｜自动进行，战果已由规则算定');
      await A.wait(280, sc);
      let ret = null;
      for (let i = 1; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.type === 'attack') { if (ret) { await ret; await A.wait(T.gap, sc); } ret = (await Director.playAttack(ev, sc)).ret; }
        else if (ev.type === 'deaths') { await Director.playDeaths(ev, sc); await A.wait(160, sc); }
        else if (ev.type === 'battle_end') {
          if (ret) await ret;
          await A.wait(380, sc);
          const title = ev.winner === 0 ? '我方胜出' : ev.winner === 1 ? '我方落败' : '双方平手';
          Audio.play(ev.winner === 1 ? 'lose' : 'win');
          Hud.setPhase('试战结束｜共 ' + ev.attacks + ' 次冲撞');
          Hud.banner(title, '点「重置样片」可以再看一遍');
          Director.mark('end', { winner: ev.winner });
        }
      }
      Director.busy = false;
    },

    async playAttack(ev, sc) {
      const a = Tokens.get(ev.attacker), t = Tokens.get(ev.target);
      const pa = Tokens.screenPos(a.uid), pt = Tokens.screenPos(t.uid);
      const dx = pt.x - pa.x, dy = pt.y - pa.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      a.z = 10;
      Director.mark('windup', { attacker: ev.attacker });
      Audio.play('windup');
      await A.tween(a, { ox: -ux * 26, oy: -uy * 26, sx: 1.08, sy: 0.9 }, T.windup, E.outQuad, sc);
      const reach = Math.max(20, len - 132);   /* 停在目标身前，不盖住目标 */
      Director.mark('lunge');
      await A.tween(a, { ox: ux * reach, oy: uy * reach, sx: 0.93, sy: 1.08 }, T.lunge, E.inQuad, sc);
      /* —— 命中：闪光、碎片、音效、读数变化都挂在这一刻 —— */
      Director.mark('hit', { absorbed: ev.onTarget.absorbed, dmg: ev.onTarget.dmg });
      Director.hit(ev.onTarget, t, ux, uy, false);
      Director.hit(ev.onAttacker, a, -ux, -uy, true);
      await A.wait(T.hitstop, sc);
      Director.mark('recover');
      A.tween(t, { ox: ux * 16, oy: uy * 16 }, 60, E.outQuad, sc).then(() => A.tween(t, { ox: 0, oy: 0 }, 200, E.outBack, sc)).catch(() => {});
      const ret = A.tween(a, { ox: 0, oy: 0, sx: 1, sy: 1 }, T.recover, E.outCubic, sc).then(() => { a.z = 0; Director.mark('home'); });
      ret.catch(() => {});
      return { ret };
    },

    hit(h, v, ux, uy, counter) {
      const p = Tokens.screenPos(v.uid), cx = p.x, cy = p.y - 72 * p.s, ang = Math.atan2(uy, ux);
      const ix = cx - ux * 44, iy = cy - uy * 44;
      if (h.absorbed) {
        /* 破甲：釉面穹壳瞬间换成碎片 */
        v.d.shield = false; v.shieldA = 0;
        Fx.shards(cx, cy, ang, 24, Fx.CERAMIC); Fx.ring(cx, cy, '214,246,236', 44, 140); Fx.flash(ix, iy, 170, '214,240,255');
        Fx.text('陶甲碎裂', cx, cy - 104, { color: '#effcf6', stroke: '#16365f', size: 30, max: 1050, rise: 26 });
        Audio.play('shatter'); Fx.shakeBy(7);
        v.flash = 0.5; A.tween(v, { flash: 0 }, 180, E.outQuad, Director.scope);
        Hud.announce(STD.CREW[v.crew].name + '的陶甲碎裂，抵消了这次伤害');
      } else if (h.dmg > 0) {
        v.d.hp = h.hp;
        v.punchH = 1.5; A.tween(v, { punchH: 1 }, 260, E.outBack, Director.scope);
        Fx.sparks(ix, iy, ang, counter ? 6 : 13); Fx.shards(ix, iy, ang, counter ? 2 : 6, Fx.COPPER); Fx.flash(ix, iy, counter ? 90 : 130);
        /* 反伤数字标在攻击者的原位上方，与目标的数字分开 */
        if (counter) Fx.text('−' + h.dmg, v.x, v.y - 72 * v.s - 104, { kind: 'dmg', size: 32, rise: 22 });
        else Fx.text('−' + h.dmg, cx, cy - 108, { kind: 'dmg', size: 34, rise: 26 });
        Audio.play('hit'); Fx.shakeBy(h.dead ? 8 : 5);
        v.flash = counter ? 0.4 : 0.9; A.tween(v, { flash: 0 }, 170, E.outQuad, Director.scope);
        Hud.announce(STD.CREW[v.crew].name + '受到 ' + h.dmg + ' 点伤害，船体剩 ' + Math.max(0, h.hp));
      }
    },

    async playDeaths(ev, sc) {
      Audio.play('exit'); Director.mark('exit', { uids: ev.uids });
      await Promise.all(ev.uids.map((uid) => {
        const t = Tokens.get(uid); if (!t) return null;
        const p = Tokens.screenPos(uid), away = t.zone === 'enemy' ? -1 : 1;
        Fx.smoke(p.x, p.y - 60 * p.s, 8, 40);
        return A.tween(t, { alpha: 0, oy: t.oy + 46 * away, rot: 0.42 * away, sy: 0.78, sx: 0.9 }, T.exit, E.inQuad, sc).then(() => {
          Fx.ring(p.x, p.y, '170,190,235', 20, 80);
          Tokens.remove(uid);
        });
      }));
    }
  };

  STD.bus.on('events', (p) => Director.onEvents(p));
  STD.Director = Director;
})(window);
