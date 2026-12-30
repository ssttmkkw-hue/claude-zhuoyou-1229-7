/* 演出导演：消费规则事件，安排补间、粒子、音效。战果在事件里早已确定，这里只负责把它演出来；
   动画进度、倍速与跳过都不会改变任何结果。
   时序（毫秒，1 倍速）：悬停 100 / 吸附 150 / 攻击预备 120 / 突进 95 / 命中停顿 45 / 回位 180。 */
(function (g) {
  'use strict';
  const STD = g.STD, L = STD.Layout, A = STD.Anim, E = STD.Ease;
  const T = { hover: 100, snap: 150, windup: 120, lunge: 95, hitstop: 45, recover: 180, bounce: 240, exit: 340, gap: 300 };
  const Tokens = STD.Tokens, Fx = STD.Fx, Audio = STD.Audio, Hud = STD.Hud;
  const nameOf = (crew) => (STD.defOf(crew) || {}).name || '船员';
  const TRIG = { death: '遗言', combatStart: '开战', allyShieldBreak: '添火', allySummon: '整备', afterAttack: '传令', kill: '追击', hurt: '应激', shieldBreak: '碎甲' };

  const Director = {
    T, scope: new A.Scope(), busy: false, speed: 1, battle: null,
    /* fast：不演出，事件到达即进入下一步（电脑代管与批量模拟用）；sailing / skipped：出航演出中与是否被跳过 */
    fast: false, sailing: false, skipped: false,
    /* 关键时刻打点（表现时钟，毫秒），供逐帧验收核对时序 */
    log: [],
    mark(tag, extra) { if (Director.log.length < 600) Director.log.push(Object.assign({ t: +A.time.toFixed(1), tag }, extra || {})); },
    d(ms) { return ms / Director.speed; },

    /* 把立牌对齐到给定状态。instant 用于开场与重置；except 为正在被拖动的立牌；preview 只移动不增删 */
    layout(state, opt) {
      opt = opt || {};
      const seen = {}, n = state.shop.length, S = STD.Scene.S;
      if (S.shopN !== n || Director.warmK !== STD.Stage.k) {
        /* 升降机这一档尺寸的立绘全部排队预热：之后刷新候选时不用现场栅格化 */
        Director.warmK = STD.Stage.k;
        const k = 150 * STD.Stage.k * 1.12, all = Object.keys(STD.CREW).concat(Object.keys(STD.TOKENS));
        Object.keys(STD.CREW).forEach((id) => STD.Assets.warm(id, k * L.shopSlot(0, n).s));
        if (!Director.warmed || Director.warmed !== STD.Stage.k) {       /* 交锋要用的两档尺寸（对方甲板、我方甲板）只需排一次 */
          Director.warmed = STD.Stage.k;
          all.forEach((id) => STD.Assets.warm(id, k * L.enemySlot(0).s)); all.forEach((id) => STD.Assets.warm(id, k * L.deckSlot(0).s));
        }
      }
      S.shopN = n;
      [['shop', state.shop], ['deck', state.deck], ['bench', state.bench]].forEach((z) => {
        z[1].forEach((u, i) => {
          if (!u) return;
          const pos = L.slot(z[0], i, n), had = !!Tokens.get(u.uid), t = opt.preview ? Tokens.get(u.uid) : Tokens.ensure(u, z[0], pos);
          if (!t) return;
          seen[u.uid] = 1; t.leaving = false;
          if (u.uid === opt.except) return;
          if (opt.instant) { A.killOf(t); Object.assign(t, { x: pos.x, y: pos.y, s: pos.s, ox: 0, oy: 0, sc: 1, lift: 0, rot: 0, sx: 1, sy: 1, alpha: 1, flash: 0, z: 0, free: false }); }
          else if (!had) {
            /* 新出现的立牌：落位弹入 */
            A.killOf(t); Object.assign(t, { x: pos.x, y: pos.y, s: pos.s, ox: 0, oy: -22, sc: 0.82, alpha: 0, rot: 0, lift: 0, sx: 1, sy: 1 });
            A.tween(t, { oy: 0, sc: 1, alpha: 1 }, 200 + i * 28, E.outBack, Director.scope);
          } else A.tween(t, { x: pos.x, y: pos.y, s: pos.s, ox: 0, oy: 0, sc: 1, lift: 0, rot: 0, alpha: 1, sx: 1, sy: 1 }, T.snap, E.outCubic, Director.scope);
        });
      });
      if (!opt.preview) {
        Tokens.frozen = !!state.frozen;
        Tokens.list.slice().forEach((t) => { if (!seen[t.uid] && !t.leaving && !(Director.busy && (t.zone === 'enemy' || t.battle))) Tokens.remove(t.uid); });
        Hud.updateSlots(state);
      }
    },

    /* 立牌离场：飞向某点并淡出，期间不被 layout 清掉 */
    leave(t, to, dur) {
      t.leaving = true; t.free = true; A.killOf(t);
      const fin = () => Tokens.remove(t.uid);
      A.tween(t, Object.assign({ alpha: 0, sc: 0.6 }, to || {}), dur || 220, E.inQuad, Director.scope).then(fin, fin);
    },

    onEvents(p) {
      const evs = p.events, state = p.state, me = STD.Session.me;
      const has = (t) => evs.some((e) => e.type === t);
      if (Director.fast) {
        if (has('round_start')) STD.bus.emit('round-ready', state);
        else if (p.cmd.type === 'sail') STD.bus.emit('battle-done', Director.sailInfo(evs, state));
        return;
      }
      if (has('round_start')) { Director.roundStart(state).catch(pass); return; }
      if (p.cmd.type === 'sail') { Director.layout(state); Director.playSail(evs, state).catch(pass); return; }
      const mine = evs.filter((e) => e.p === me);
      /* 先安排要离场的立牌，再对齐其余 */
      mine.forEach((ev) => {
        if (ev.type === 'sold') { const t = Tokens.get(ev.uid); if (t) { Director.leave(t, { x: L.SHOP_X, y: t.y - 30 }, 240); } }
        else if (ev.type === 'merged') {
          const at = L.slot(ev.at.zone, ev.at.idx);
          ev.from.forEach((uid) => { const t = Tokens.get(uid); if (t) { t.z = 5; Director.leave(t, { x: at.x, y: at.y, s: at.s, sc: 0.9, alpha: 0.2 }, 200); } });
        }
      });
      Director.layout(state);
      mine.forEach((ev) => {
        if (ev.type === 'bought') {
          Audio.play('coin'); Audio.play('drop');
          const home = STD.Board.find({ bench: state.bench, deck: state.deck }, ev.uid), mg = mine.find((e) => e.type === 'merged');
          const hp = home ? L.slot(home.zone, home.idx) : mg ? L.slot(mg.at.zone, mg.at.idx) : L.benchSlot(0);
          Fx.text('−' + ev.cost + ' 金', hp.x, hp.y - 150 * hp.s - 8, { color: '#ffd27a', stroke: '#2a1608', size: 30, max: 950 });
          Fx.ring(hp.x, hp.y, '255,200,120', 30, 78);
          Hud.announce('已招募' + nameOf(ev.crew) + '，花费 ' + ev.cost + ' 金，剩余 ' + ev.gold + ' 金');
        } else if (ev.type === 'sold') {
          Audio.play('coin');
          Fx.text('+' + ev.gain + ' 金', L.SHOP_X, 214, { color: '#ffd27a', stroke: '#2a1608', size: 32, max: 1000 });
          Hud.announce('已出售' + nameOf(ev.crew) + '，收回 ' + ev.gain + ' 金');
        } else if (ev.type === 'moved') {
          Audio.play('drop');
        } else if (ev.type === 'refreshed') {
          Audio.play('refresh');
          if (ev.cost) Fx.text('−' + ev.cost + ' 金', L.SHOP_X, 214, { color: '#ffd27a', stroke: '#2a1608', size: 30, max: 900 });
          Hud.announce('升降机已换上新的候选船员');
        } else if (ev.type === 'frozen') {
          Audio.play(ev.on ? 'freeze' : 'select');
          Hud.announce(ev.on ? '已冻结升降机，下一轮保留这些候选' : '已解除冻结');
        } else if (ev.type === 'upgraded') {
          Audio.play('upgrade');
          Fx.text('船坞升到 ' + ev.tier + ' 级', L.SHOP_X, 262, { color: '#bff4ff', stroke: '#06202a', size: 32, max: 1500, rise: 30 });
          Fx.ring(L.SHOP_X, 520, '120,220,245', 60, 260);
          Hud.announce('船坞升到 ' + ev.tier + ' 级，花费 ' + ev.cost + ' 金。下次补货起出现更高级的船员');
        } else if (ev.type === 'merged') {
          const at = L.slot(ev.at.zone, ev.at.idx), t = Tokens.get(ev.uid);
          Audio.play('merge');
          if (t) { t.flash = 0.9; A.tween(t, { flash: 0 }, 420, E.outQuad, Director.scope); }
          Fx.ring(at.x, at.y, '255,214,120', 30, 150); Fx.sparks(at.x, at.y - 70 * at.s, -Math.PI / 2, 16);
          Fx.text('三合一 · 精英', at.x, at.y - 150 * at.s - 30, { color: '#ffe9a8', stroke: '#3a1d0a', size: 32, max: 1500, rise: 30 });
          Hud.announce('三名' + nameOf(ev.crew) + '合成精英，属性翻倍');
        } else if (ev.type === 'perm_buff') {
          Director.buffText(ev.uid, ev.atk, ev.hp);
        }
      });
    },

    buffText(uid, atk, hp) {
      const t = Tokens.get(uid), p = Tokens.screenPos(uid); if (!t || !p) return;
      t.punchA = 1.4; t.punchH = 1.4; A.tween(t, { punchA: 1, punchH: 1 }, 300, E.outBack, Director.scope);
      Fx.text('+' + atk + '/+' + hp, p.x, p.y - 150 * p.s - 6, { color: '#b9f5c8', stroke: '#0b3a22', size: 28, max: 1000, rise: 24 });
      Fx.ring(p.x, p.y, '150,240,180', 24, 80);
    },

    /* 回到开场状态（新开一局、重置样片、读档） */
    reset(state) {
      Director.scope.cancel(); Director.scope = new A.Scope(); Director.busy = false; Director.battle = null; Director.log.length = 0; Director.sailing = false; Director.skipped = false;
      Fx.clear(); Audio.stopAll(); Tokens.clear();
      const S = STD.Scene.S; A.killOf(S); S.elev = 0; S.enemy = 0; S.dim = 0;
      Hud.hideBanner(); Hud.hideTip(); Hud.hideToast(); Hud.hideDragTag(); Hud.previewGold(null);
      Hud.setBattle(false); Hud.setEnemyLabel(null);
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

    /* 新一轮：对方飞船退回雾中，升降机带着新候选降下 */
    async roundStart(state) {
      const sc = Director.scope, S = STD.Scene.S, d = Director.d;
      Director.busy = true; Director.battle = null;
      Hud.hideBanner(); Hud.hideTip(); Hud.setEnemyLabel(null);
      Tokens.list.slice().forEach((t) => {
        t.side = null;
        if (t.zone === 'enemy') t.leaving = true;
        else if (t.battle) Director.leave(t, { oy: t.oy - 20 }, 200);
      });
      A.tween(S, { enemy: 0 }, d(620), E.inCubic, sc); A.tween(S, { dim: 0 }, d(420), E.outQuad, sc);
      Director.layout(state);
      Audio.play('whoosh');
      await A.tween(S, { elev: 0 }, d(640), E.outCubic, sc);
      Tokens.list.slice().forEach((t) => { if (t.zone === 'enemy') Tokens.remove(t.uid); });
      Hud.setBattle(false);
      Director.busy = false;
      STD.bus.emit('round-ready', state);
    },

    sailInfo(evs, state) {
      const me = STD.Session.me, b = evs.find((e) => e.type === 'battle' && (e.a === me || e.b === me));
      return { battle: b || null, hull: evs.find((e) => e.type === 'hull' && e.p === me) || null, out: evs.find((e) => e.type === 'eliminated' && e.p === me) || null, over: evs.find((e) => e.type === 'game_over') || null, events: evs, state };
    },
    /* 出航：找出本席位的战斗并演出。中途被跳过时直接摆出终局场面，发出的战果与看完演出完全相同 */
    async playSail(evs, state) {
      const me = STD.Session.me;
      Director.log.length = 0;
      const info = Director.sailInfo(evs, state), b = info.battle;
      Director.sailing = true; Director.skipped = false;
      try {
        evs.forEach((ev) => { if (ev.type === 'perm_buff' && ev.p === me) Director.buffText(ev.uid, ev.atk, ev.hp); });
        if (evs.some((e) => e.type === 'perm_buff' && e.p === me)) await A.wait(Director.d(520), Director.scope);
        if (b) await Director.playBattle(b, info);
        else {
          Director.busy = true; Hud.setBattle(true);
          Hud.banner('本轮轮空', '没有对手，船体不受损'); await A.wait(Director.d(900), Director.scope);
          Director.busy = false;
        }
      } catch (e) {
        if (e !== A.CANCEL || !Director.skipped) { Director.sailing = false; throw e; }
        Director.finishBattle(b, info);
      }
      Director.sailing = false;
      STD.bus.emit('battle-done', info);
    },
    /* 跳过：取消在途演出；playSail 接住后调用 finishBattle */
    skipBattle() {
      if (!Director.sailing || Director.skipped) return false;
      Director.skipped = true;
      Director.scope.cancel(); Director.scope = new A.Scope();
      return true;
    },
    /* 直接摆出终局：按事件流还原场上幸存者，不重新结算 */
    finishBattle(b, info) {
      const S = STD.Scene.S;
      Fx.clear(); A.killOf(S);
      Hud.setBattle(true); Hud.hideTip();
      Director.mark('skipped');
      if (!b) { S.elev = 1; S.dim = 1; Hud.banner('本轮轮空', '没有对手，船体不受损'); Director.busy = false; return; }
      const ms = b.a === STD.Session.me ? 0 : 1, es = 1 - ms, end = b.events[b.events.length - 1];
      S.elev = 1; S.enemy = 1; S.dim = 1;
      Director.battle = { ms, names: b.names, ghost: b.ghost };
      Tokens.list.slice().forEach((t) => { if (t.zone === 'enemy' || t.zone === 'deck' || t.battle || t.side != null) Tokens.remove(t.uid); });
      STD.Report.fold(b.events).board.forEach((row, side) => row.forEach((u) => {
        if (!u) return;
        const pos = side === ms ? L.deckSlot(u.slot) : L.enemySlot(u.slot);
        const t = Tokens.ensure({ uid: u.id, crew: u.crew, atk: u.atk, hp: u.hp, shield: u.shield, guard: u.guard, tier: u.tier, elite: u.elite }, side === ms ? 'deck' : 'enemy', pos);
        Object.assign(t, { x: pos.x, y: pos.y, s: pos.s, ox: 0, oy: 0, sc: 1, alpha: 1, rot: 0, lift: 0, sx: 1, sy: 1, flash: 0, z: 0, side, battle: u.summoned });
      }));
      Hud.setEnemyLabel(b.names[es]);
      if (STD.Tide) { STD.Tide.battle(b.events[0], ms); Tokens.proj = []; }
      const won = end.winner === ms, lost = end.winner === es, hull = info.hull;
      Audio.stopAll(); Audio.play(lost ? 'lose' : 'win');
      Hud.setPhase('交锋结束（已跳过演出）｜共 ' + end.attacks + ' 次冲撞' + (end.capped ? '（达到上限判平）' : ''));
      Hud.banner(won ? '我方胜出' : lost ? '我方落败' : '双方平手',
        won ? '对方船体 −' + end.damage + '（船坞等级 + 幸存船员等级）' : lost ? '我方船体 −' + end.damage + (hull ? '，剩余 ' + Math.max(0, hull.hp) : '') : '双方都不受损');
      Director.mark('end', { winner: won ? 0 : lost ? 1 : -1, damage: end.damage, skipped: true });
      Director.busy = false;
    },

    async playBattle(b, info) {
      const sc = Director.scope, S = STD.Scene.S, d = Director.d, evs = b.events, start = evs[0];
      const ms = b.a === STD.Session.me ? 0 : 1, es = 1 - ms;
      const zoneOf = (side) => (side === ms ? 'deck' : 'enemy');
      const posOf = (side, slot) => (side === ms ? L.deckSlot(slot) : L.enemySlot(slot));
      const gone = {};
      const mk = (u, side) => {
        const t = Tokens.ensure({ uid: u.id, crew: u.crew, atk: u.atk, hp: u.hp, shield: u.shield, guard: u.guard, tier: u.tier, elite: u.elite }, zoneOf(side), posOf(side, u.slot));
        t.side = side; return t;
      };
      Director.busy = true; Director.battle = { ms, names: b.names, ghost: b.ghost };
      /* 趁对方靠近的这一秒多，把本场会出场的船员（含召唤物）的受击闪白提前备好；立绘本身在招募的空闲时间已经预热 */
      const warm = (crew, side) => { const px = 150 * posOf(side, 0).s * STD.Stage.k * 1.12; STD.Assets.warm(crew, px); STD.Assets.warm(crew, px, '#ffffff'); };
      [0, 1].forEach((sd) => start.sides[sd].units.forEach((u) => { if (u) warm(u.crew, sd); }));
      evs.forEach((ev) => { if (ev.t === 'summon') warm(ev.unit.crew, ev.side); });
      Hud.setBattle(true); Hud.hideTip(); Hud.setPhase('交锋｜对方飞船正从雾中靠近');
      start.sides[ms].units.forEach((u) => { if (u) mk(u, ms); });
      start.sides[es].units.forEach((u) => { if (u) mk(u, es); });
      Audio.play('horn');
      A.tween(S, { elev: 1 }, d(720), E.inCubic, sc); A.tween(S, { dim: 1 }, d(420), E.outQuad, sc);
      await A.wait(d(300), sc);
      Audio.play('whoosh');
      await A.tween(S, { enemy: 1 }, d(980), E.outCubic, sc);
      Hud.setEnemyLabel(b.names[es]);
      if (STD.Tide) STD.Tide.battle(start, ms);
      Hud.setPhase('交锋｜' + (start.first === ms ? '我方人多，先攻' : '对方先攻') + ' · 自动进行，战果已由规则算定');
      Director.mark('engage', { first: start.first === ms ? 'me' : 'foe' });
      await A.wait(d(280), sc);
      let ret = null;
      for (let i = 1; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.t === 'attack') {
          if (ret) { await ret; await A.wait(d(ev.extra ? 150 : T.gap), sc); }
          ret = (await Director.playAttack(ev, sc)).ret;
        } else if (ev.t === 'deaths') {
          ev.us.forEach((id) => { const t = Tokens.get(id); if (t) gone[id] = { x: t.x, y: t.y, s: t.s }; });   /* 记原位：攻击者可能正停在对方身前 */
          await Director.playDeaths(ev, sc); await A.wait(d(160), sc);
        } else if (ev.t === 'trigger') {
          const p = Tokens.screenPos(ev.u) || gone[ev.u];
          if (p) {
            Fx.ring(p.x, p.y, '255,214,140', 22, 96);
            if (TRIG[ev.on]) Fx.text(TRIG[ev.on], p.x, p.y - 150 * p.s - 34, { color: '#ffe9a8', stroke: '#3a1d0a', size: 26, max: 900, rise: 18 });
            Audio.play('trigger'); await A.wait(d(150), sc);
          }
        } else if (ev.t === 'buff') {
          /* 同一来源的连续加成一起演出 */
          let j = i;
          while (j < evs.length && evs[j].t === 'buff' && evs[j].by === ev.by) {
            const e2 = evs[j], t = Tokens.get(e2.u);
            if (t) { t.d.atk = e2.natk; t.d.hp = e2.nhp; t.d.maxHp += e2.hp; Director.buffText(e2.u, e2.atk, e2.hp); }
            j++;
          }
          i = j - 1; Audio.play('buff'); await A.wait(d(200), sc);
        } else if (ev.t === 'shield') {
          const t = Tokens.get(ev.u), p = Tokens.screenPos(ev.u);
          if (t && p) { t.d.shield = true; A.tween(t, { shieldA: 1 }, d(220), E.outBack, sc); Fx.ring(p.x, p.y - 70 * p.s, '214,246,236', 30, 110); Audio.play('glaze'); Hud.announce(nameOf(t.crew) + '获得陶甲'); await A.wait(d(180), sc); }
        } else if (ev.t === 'hit') {
          const v = Tokens.get(ev.u), from = Tokens.screenPos(ev.by) || gone[ev.by], p = Tokens.screenPos(ev.u);
          if (v && p) {
            let ux = 0, uy = v.zone === 'enemy' ? -1 : 1;
            if (from) { const dx = p.x - from.x, dy = p.y - from.y, len = Math.hypot(dx, dy) || 1; ux = dx / len; uy = dy / len; Fx.bolt(from.x, from.y - 70 * from.s, p.x, p.y - 72 * p.s); }
            Director.mark('fxhit', { dmg: ev.dmg });
            Director.hit(ev, v, ux, uy, false);
            A.tween(v, { ox: ux * 14, oy: uy * 14 }, 60, E.outQuad, sc).then(() => A.tween(v, { ox: 0, oy: 0 }, 200, E.outBack, sc)).catch(pass);
            await A.wait(d(240), sc);
          }
        } else if (ev.t === 'summon') {
          const u = ev.unit, pos = posOf(ev.side, ev.slot), t = mk(u, ev.side);
          t.battle = true; A.killOf(t);
          Object.assign(t, { x: pos.x, y: pos.y, s: pos.s, ox: 0, oy: 0, sc: 0.3, alpha: 0, rot: 0, lift: 0, sx: 1, sy: 1 });
          A.tween(t, { sc: 1, alpha: 1 }, d(220), E.outBack, sc);
          const p = Tokens.screenPos(u.id);
          Fx.ring(p.x, p.y, u.crew === 'tide_drone' ? '120,230,200' : '255,214,140', 18, u.crew === 'tide_drone' ? 130 : 90); Fx.smoke(p.x, p.y - 40 * p.s, 5, 30);
          Audio.play('summon'); Director.mark('summon', { crew: u.crew });
          Hud.announce((ev.side === ms ? '我方' : '对方') + '召唤了' + nameOf(u.crew));
          await A.wait(d(170), sc);
        } else if (ev.t === 'fizzle') {
          const p = Tokens.screenPos(ev.by) || gone[ev.by] || (ev.token === 'tide_drone' ? posOf(ev.side, 2.5) : null);
          if (p) Fx.text(ev.token === 'tide_drone' ? '甲板已满，回流落空' : '甲板已满', p.x, p.y - 150 * p.s - 20, { color: '#ffd9d0', stroke: '#3a0e08', size: 24, max: 800, rise: 14 });
          await A.wait(d(90), sc);
        } else if (ev.t === 'grant') {
          const p = Tokens.screenPos(ev.u);
          if (p) { Fx.ring(p.x, p.y, '255,214,140', 22, 96); Fx.text('获得' + ((STD.KEYWORDS[ev.key] || {}).name || ''), p.x, p.y - 150 * p.s - 34, { color: '#ffe9a8', stroke: '#3a1d0a', size: 26, max: 900, rise: 18 }); Audio.play('buff'); await A.wait(d(160), sc); }
        } else if (ev.t === 'route') {
          /* 航线触发提示：顺风在出手前亮起；雾港的减免数字跟着那次伤害一起出（见 hit）；回流先报幕再召唤 */
          const who = ev.side === ms ? '我方' : '对方';
          if (ev.kind === 'tailwind') {
            const p = Tokens.screenPos(ev.u);
            if (p) { Fx.ring(p.x, p.y, '255,196,90', 26, 120); Fx.text('顺风 +' + ev.n, p.x, p.y - 150 * p.s - 84, { color: '#ffd98a', stroke: '#3a1d0a', size: 30, max: 1000, rise: 22 }); }
            if (STD.Tide) STD.Tide.spend(ev.u);
            Audio.play('route'); Director.mark('route', { kind: 'tailwind' }); Hud.announce(who + '顺风线触发，这次攻击 +' + ev.n);
            await A.wait(d(170), sc);
          } else if (ev.kind === 'fog') {
            Hud.announce(who + '雾港线触发，这次伤害 −' + ev.n);       /* 画面提示在命中那一刻出，见 hit */
          } else if (ev.kind === 'backflow') {
            const p = posOf(ev.side, 2.5);
            Fx.text('回流线 · 补位', p.x, p.y - 190 * p.s, { color: '#a8f3dc', stroke: '#0c2b2a', size: 30, max: 1000, rise: 20 });
            Audio.play('route'); Director.mark('route', { kind: 'backflow' }); Hud.announce(who + '回流线触发，补一架回流无人机');
            await A.wait(d(200), sc);
          }
        } else if (ev.t === 'end') {
          if (ret) await ret;
          await A.wait(d(380), sc);
          const won = ev.winner === ms, lost = ev.winner === es, hull = info.hull;
          Audio.play(lost ? 'lose' : 'win');
          Hud.setPhase('交锋结束｜共 ' + ev.attacks + ' 次冲撞' + (ev.capped ? '（达到上限判平）' : ''));
          Hud.banner(won ? '我方胜出' : lost ? '我方落败' : '双方平手',
            won ? '对方船体 −' + ev.damage + '（船坞等级 + 幸存船员等级）' : lost ? '我方船体 −' + ev.damage + (hull ? '，剩余 ' + Math.max(0, hull.hp) : '') : '双方都不受损');
          if (lost) { Fx.shakeBy(9); }
          Director.mark('end', { winner: won ? 0 : lost ? 1 : -1, damage: ev.damage });
        }
      }
      Director.busy = false;
    },

    async playAttack(ev, sc) {
      const d = Director.d, a = Tokens.get(ev.a), t = Tokens.get(ev.d);
      if (!a || !t) return { ret: null };
      const pa = Tokens.screenPos(a.uid), pt = Tokens.screenPos(t.uid);
      const dx = pt.x - pa.x, dy = pt.y - pa.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      a.z = 10;
      Director.mark('windup', { attacker: ev.a });
      Audio.play('windup');
      await A.tween(a, { ox: -ux * 26, oy: -uy * 26, sx: 1.08, sy: 0.9 }, d(T.windup), E.outQuad, sc);
      const reach = Math.max(20, len - 132);   /* 停在目标身前，不盖住目标 */
      Director.mark('lunge');
      await A.tween(a, { ox: ux * reach, oy: uy * reach, sx: 0.93, sy: 1.08 }, d(T.lunge), E.inQuad, sc);
      /* —— 命中：闪光、碎片、音效、读数变化都挂在这一刻 —— */
      Director.mark('hit', { absorbed: ev.toD.absorbed, dmg: ev.toD.dmg });
      Director.hit(ev.toD, t, ux, uy, false);
      Director.hit(ev.toA, a, -ux, -uy, true);
      await A.wait(d(T.hitstop), sc);
      Director.mark('recover');
      A.tween(t, { ox: ux * 16, oy: uy * 16 }, 60, E.outQuad, sc).then(() => A.tween(t, { ox: 0, oy: 0 }, 200, E.outBack, sc)).catch(pass);
      const ret = A.tween(a, { ox: 0, oy: 0, sx: 1, sy: 1 }, d(T.recover), E.outCubic, sc).then(() => { a.z = 0; Director.mark('home'); });
      ret.catch(pass);
      return { ret };
    },

    hit(h, v, ux, uy, counter) {
      const p = Tokens.screenPos(v.uid), cx = p.x, cy = p.y - 72 * p.s, ang = Math.atan2(uy, ux);
      const ix = cx - ux * 44, iy = cy - uy * 44;
      if (h.reduced) {
        /* 雾港线：减免数字与这次伤害同时出现 */
        Fx.ring(cx, cy, '170,210,255', 30, 130);
        Fx.text('雾港 −' + h.reduced, cx, cy - 150, { color: '#cfe4ff', stroke: '#10244a', size: 28, max: 1000, rise: 20 });
        Audio.play('route'); Director.mark('route', { kind: 'fog' });
        if (STD.Tide) STD.Tide.spend(v.uid);
      }
      if (h.absorbed) {
        /* 破甲：釉面穹壳瞬间换成碎片 */
        v.d.shield = false; A.tween(v, { shieldA: 0 }, 1);
        Fx.shards(cx, cy, ang, 24, Fx.CERAMIC); Fx.ring(cx, cy, '214,246,236', 44, 140); Fx.flash(ix, iy, 170, '214,240,255');
        Fx.text('陶甲碎裂', cx, cy - 104, { color: '#effcf6', stroke: '#16365f', size: 30, max: 1050, rise: 26 });
        Audio.play('shatter'); Fx.shakeBy(7);
        v.flash = 0.5; A.tween(v, { flash: 0 }, 180, E.outQuad, Director.scope);
        Hud.announce(nameOf(v.crew) + '的陶甲碎裂，抵消了这次伤害');
      } else if (h.dmg > 0) {
        v.d.hp = h.hp;
        v.punchH = 1.5; A.tween(v, { punchH: 1 }, 260, E.outBack, Director.scope);
        Fx.sparks(ix, iy, ang, counter ? 6 : 13); Fx.shards(ix, iy, ang, counter ? 2 : 6, Fx.COPPER); Fx.flash(ix, iy, counter ? 90 : 130);
        /* 反伤数字标在攻击者的原位上方，与目标的数字分开 */
        if (counter) Fx.text('−' + h.dmg, v.x, v.y - 72 * v.s - 104, { kind: 'dmg', size: 32, rise: 22 });
        else Fx.text('−' + h.dmg, cx, cy - 108, { kind: 'dmg', size: 34, rise: 26 });
        Audio.play('hit'); Fx.shakeBy(h.dead ? 8 : 5);
        v.flash = counter ? 0.4 : 0.9; A.tween(v, { flash: 0 }, 170, E.outQuad, Director.scope);
        Hud.announce(nameOf(v.crew) + '受到 ' + h.dmg + ' 点伤害，船体剩 ' + Math.max(0, h.hp));
      }
    },

    async playDeaths(ev, sc) {
      Audio.play('exit'); Director.mark('exit', { uids: ev.us });
      await Promise.all(ev.us.map((uid) => {
        const t = Tokens.get(uid); if (!t) return null;
        const p = Tokens.screenPos(uid), away = t.zone === 'enemy' ? -1 : 1;
        Fx.smoke(p.x, p.y - 60 * p.s, 8, 40);
        return A.tween(t, { alpha: 0, oy: t.oy + 46 * away, rot: 0.42 * away, sy: 0.78, sx: 0.9 }, Director.d(T.exit), E.inQuad, sc).then(() => {
          Fx.ring(p.x, p.y, '170,190,235', 20, 80);
          Tokens.remove(uid);
        });
      }));
    },

    /* 跳过演出：直接取消在途动画，由调用方随后进入结算 */
    skip() {
      if (!Director.busy) return false;
      Director.scope.cancel(); Director.scope = new A.Scope();
      Fx.clear(); Director.busy = false;
      return true;
    }
  };
  function pass(e) { if (e !== A.CANCEL) throw e; }

  STD.bus.on('events', (p) => Director.onEvents(p));
  STD.Director = Director;
})(window);
