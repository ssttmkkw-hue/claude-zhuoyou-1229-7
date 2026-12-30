/* 第 1 步样片的固定数据规则：只处理数据，输入命令、输出事件。完整规则在第 2 步替换。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const B = STD.Board;
  const COST = 3;
  const START_GOLD = 10;
  const SHOP = ['lamp_hermit', 'glider_navigator', 'ceramic_tug'];
  const ENEMY = { name: '雾鲸号', units: [null, null, { crew: 'ceramic_tug' }, null, null, null] };

  function mk(state, crewId) {
    const c = STD.CREW[crewId];
    return { uid: 'u' + (state.nextUid++), crew: crewId, atk: c.atk, hp: c.hp, shield: !!c.shield, guard: !!c.guard, tier: c.tier };
  }

  function init() {
    const s = { ruleset: 'sample-1', phase: 'recruit', gold: START_GOLD, nextUid: 1, shop: [], bench: new Array(8).fill(null), deck: new Array(6).fill(null), enemyName: ENEMY.name };
    s.shop = SHOP.map((id) => mk(s, id));
    return s;
  }

  function fail(reason) { return { ok: false, reason, events: [] }; }

  /* 固定数据的小型交锋：我方先攻，双方从左到右轮流冲撞，护甲抵消一次伤害。结果在动画之前算完。 */
  function resolve(state) {
    let eid = 1;
    const sides = [
      state.deck.map((u, i) => (u ? Object.assign({}, u, { slot: i, side: 0 }) : null)),
      ENEMY.units.map((e, i) => {
        if (!e) return null;
        const c = STD.CREW[e.crew];
        return { uid: 'e' + (eid++), crew: e.crew, atk: c.atk, hp: c.hp, shield: !!c.shield, guard: !!c.guard, tier: c.tier, slot: i, side: 1 };
      })
    ];
    const events = [{ type: 'battle_start', names: ['你的甲板', ENEMY.name], sides: STD.clone(sides), first: 0 }];
    const alive = (s) => sides[s].filter((u) => u && u.hp > 0);
    const ptr = [-1, -1];
    let turn = 0, n = 0;
    function hit(target, dmg) {
      const r = { uid: target.uid, dmg: 0, absorbed: false, hp: target.hp, dead: false };
      if (dmg <= 0) return r;
      if (target.shield) { target.shield = false; r.absorbed = true; return r; }
      target.hp -= dmg; r.dmg = dmg; r.hp = target.hp; r.dead = target.hp <= 0;
      return r;
    }
    while (alive(0).length && alive(1).length && n < 40) {
      const mine = sides[turn];
      let a = null;
      for (let k = 1; k <= mine.length; k++) {
        const u = mine[(ptr[turn] + k + mine.length) % mine.length];
        if (u && u.hp > 0 && u.atk > 0) { a = u; ptr[turn] = u.slot; break; }
      }
      if (a) {
        const foes = alive(1 - turn);
        const guards = foes.filter((u) => u.guard);
        const pool = guards.length ? guards : foes;
        const t = pool[0];
        const onTarget = hit(t, a.atk);
        const onAttacker = hit(a, t.atk);
        events.push({ type: 'attack', side: turn, attacker: a.uid, target: t.uid, onTarget, onAttacker });
        const dead = [a, t].filter((u) => u.hp <= 0).map((u) => u.uid);
        if (dead.length) events.push({ type: 'deaths', uids: dead });
        n++;
      }
      turn = 1 - turn;
    }
    const w0 = alive(0).length > 0, w1 = alive(1).length > 0;
    events.push({ type: 'battle_end', winner: w0 && !w1 ? 0 : w1 && !w0 ? 1 : -1, attacks: n });
    return events;
  }

  /* 纯函数：不改入参，返回 {ok, reason, state, events}。失败时 state 原样返回。 */
  function apply(prev, cmd) {
    if (cmd.type === 'reset') return { ok: true, state: init(), events: [{ type: 'reset' }] };
    const s = STD.clone(prev);
    const zones = { deck: s.deck, bench: s.bench };
    if (cmd.type === 'buy') {
      if (s.phase !== 'recruit') return fail('交锋中不能招募');
      const u = s.shop[cmd.shop];
      if (!u) return fail('这个升降位已经空了');
      if (!cmd.to || cmd.to.zone !== 'bench') return fail('新船员要先进候场舱');
      if (s.gold < COST) return fail('金币不足，招募需要 ' + COST + ' 金');
      if (B.countEmpty(s.bench) === 0) return fail('候场舱已满');
      s.shop[cmd.shop] = null;
      B.insertAt(s.bench, STD.clamp(cmd.to.idx, 0, s.bench.length - 1), u);
      s.gold -= COST;
      return { ok: true, state: s, events: [{ type: 'bought', uid: u.uid, cost: COST, gold: s.gold }] };
    }
    if (cmd.type === 'move') {
      if (s.phase !== 'recruit') return fail('交锋中不能调整阵容');
      if (cmd.from.zone === 'shop') return apply(prev, { type: 'buy', shop: cmd.from.idx, to: cmd.to });
      if (cmd.to.zone === 'shop') return fail('样片暂不开放出售');
      const r = B.move(zones, cmd.from, cmd.to);
      if (!r.ok) return fail(r.reason);
      return { ok: true, state: s, events: r.noop ? [] : [{ type: 'moved', from: cmd.from, to: cmd.to, swapped: !!r.swapped }] };
    }
    if (cmd.type === 'battle') {
      if (s.phase !== 'recruit') return fail('已经在交锋中');
      if (B.countEmpty(s.deck) === s.deck.length) return fail('甲板上还没有船员，先把船员拖上甲板');
      const events = resolve(s);
      s.phase = 'result';
      return { ok: true, state: s, events };
    }
    return fail('未知命令');
  }

  STD.SampleRules = { COST, START_GOLD, init, apply };
})(typeof window !== 'undefined' ? window : globalThis);
