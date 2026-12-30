/* 战报：把一场战斗的事件流整理成可读的结论。只读事件，不参与结算。
   build(battle, side) 以 side（0 或 1）为「我方」；fold(events) 还原终局时的场面，供跳过演出使用。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const TRIG = { death: '遗言', combatStart: '开战', allyShieldBreak: '陶甲碎裂', allySummon: '召唤', afterAttack: '攻击后', kill: '击倒后', hurt: '受伤', shieldBreak: '陶甲碎裂' };
  const nm = (u) => (u ? (u.elite ? '精英' : '') + (STD.defOf(u.crew) || { name: '？' }).name : '船长能力');

  /* 顺着事件还原场面。返回终局单位（按边、按槽位）与全部出场过的单位表 */
  function fold(events) {
    const units = {}, board = [new Array(6).fill(null), new Array(6).fill(null)];
    const put = (u, side) => { const x = { id: u.id, side, slot: u.slot, crew: u.crew, elite: !!u.elite, atk: u.atk, hp: u.hp, hp0: u.hp, atk0: u.atk, guard: !!u.guard, shield: !!u.shield, tier: u.tier, summoned: false, dealt: 0, kills: 0 }; units[u.id] = x; board[side][u.slot] = x; return x; };
    const hurt = (r) => { const v = units[r.u]; if (!v) return; if (r.absorbed) v.shield = false; else if (r.dmg > 0) v.hp = r.hp; };
    events.forEach((e) => {
      if (e.t === 'start') e.sides.forEach((S, s) => S.units.forEach((u) => { if (u) put(u, s); }));
      else if (e.t === 'attack') { hurt(e.toD); hurt(e.toA); }
      else if (e.t === 'hit') hurt(e);
      else if (e.t === 'buff') { const v = units[e.u]; if (v) { v.atk = e.natk; v.hp = e.nhp; } }
      else if (e.t === 'shield') { const v = units[e.u]; if (v) v.shield = true; }
      else if (e.t === 'summon') put(e.unit, e.side).summoned = true;
      else if (e.t === 'deaths') e.us.forEach((id) => { const v = units[id]; if (v && board[v.side][v.slot] === v) board[v.side][v.slot] = null; if (v) v.dead = true; });
    });
    return { units, board };
  }

  /* 一句话说清这条航线本场起了什么作用 */
  function routeText(r) {
    if (r.id === 'backflow') return r.fired ? '补了一架回流无人机' : '没有触发';
    if (!r.covered) return '对应号位没有船员';
    if (!r.fired) return '照顾 ' + r.covered + ' 人，没有触发';
    return r.id === 'tailwind' ? '触发 ' + r.fired + ' 次，共 +' + r.value + ' 攻击' : '触发 ' + r.fired + ' 次，共减免 ' + r.value + ' 点';
  }

  function build(b, side) {
    const ev = b.events, st = ev[0], end = ev[ev.length - 1], foe = 1 - side;
    const units = {}, who = (s) => (s === side ? '我方' : '对方');
    const tag = (id) => { const u = units[id]; return u ? who(u.side) + nm(u) : (/^side/.test(String(id)) ? who(+String(id).slice(4)) + '船长' : '？'); };
    const reg = (u, s) => { units[u.id] = { id: u.id, side: s, crew: u.crew, elite: !!u.elite, tier: u.tier, power: u.atk + u.hp, dealt: 0, kills: 0 }; };
    st.sides.forEach((S, s) => S.units.forEach((u) => { if (u) reg(u, s); }));
    const blocked = [0, 0], shields = [0, 0], kills = [], lines = [], summons = [0, 0];
    /* 航线：双方各自选了哪条、触发了几次、合计数值 */
    const RD = (STD.Routes && STD.Routes.DEFS) || {};
    const routes = [0, 1].map((s) => (st.sides[s].route && RD[st.sides[s].route] ? { id: st.sides[s].route, name: RD[st.sides[s].route].name, fired: 0, value: 0, covered: 0 } : null));
    let n = 0;
    const credit = (byId, r, fx) => {
      const v = units[r.u], by = units[byId]; if (!v) return;
      if (r.absorbed) { blocked[v.side] += r.blocked || 0; shields[v.side]++; }
      if (by && r.dmg > 0) by.dealt += r.dmg;
      if (r.dead) { if (by) by.kills++; kills.push({ by: byId, victim: r.u, n, fx: !!fx, power: v.power, side: v.side }); }
    };
    const part = (r) => (r.absorbed ? '被陶甲挡下 ' + (r.blocked || 0) : r.dmg > 0 ? '−' + r.dmg + (r.dead ? '，击倒' : '') : '无伤') + (r.reduced ? '（雾港线减免 ' + r.reduced + '）' : '');
    lines.push({ kind: 'start', text: '我方 ' + st.sides[side].units.filter(Boolean).length + ' 人，对方 ' + st.sides[foe].units.filter(Boolean).length + ' 人；' + (st.first === side ? '我方' : '对方') + '先攻' });
    ev.forEach((e) => {
      if (e.t === 'attack') {
        n++; credit(e.a, e.toD); credit(e.d, e.toA);
        lines.push({ kind: e.side === side ? 'mine' : 'foe', n, text: '第 ' + n + ' 次冲撞　' + tag(e.a) + ' → ' + tag(e.d) + '：' + part(e.toD) + '；反击：' + part(e.toA) + (e.extra ? '（追加攻击）' : '') + (e.bonus ? '（顺风线 +' + e.bonus + '）' : '') });
      } else if (e.t === 'hit') { credit(e.by, e, true); lines.push({ kind: 'fx', text: '　' + tag(e.by) + '的效果命中' + tag(e.u) + '：' + part(e) }); }
      else if (e.t === 'trigger') lines.push({ kind: 'fx', text: '　' + tag(e.u) + ' 触发「' + (TRIG[e.on] || e.on) + '」' });
      else if (e.t === 'buff') lines.push({ kind: 'fx', text: '　' + tag(e.u) + ' +' + e.atk + '/+' + e.hp + '（现为 ' + e.natk + '/' + e.nhp + '）' });
      else if (e.t === 'shield') lines.push({ kind: 'fx', text: '　' + tag(e.u) + ' 获得陶甲' });
      else if (e.t === 'summon') { reg(e.unit, e.side); units[e.unit.id].summoned = true; summons[e.side]++; lines.push({ kind: 'fx', text: '　' + who(e.side) + '召唤 ' + nm(e.unit) + '（' + e.unit.atk + '/' + e.unit.hp + '）到 ' + (e.slot + 1) + ' 号位' }); }
      else if (e.t === 'fizzle') lines.push({ kind: 'fx', text: '　' + who(e.side) + '甲板已满，一次召唤落空' });
      else if (e.t === 'deaths') lines.push({ kind: 'out', text: '　退场：' + e.us.map(tag).join('、') });
      else if (e.t === 'grant') lines.push({ kind: 'fx', text: '　' + tag(e.u) + ' 获得' + ((STD.KEYWORDS[e.key] || {}).name || e.key) });
      else if (e.t === 'route') {
        const r = routes[e.side]; if (!r) return;
        if (e.kind === 'begin') { r.covered = e.us.length; lines.push({ kind: 'route', text: who(e.side) + '航线「' + r.name + '」' + (e.route === 'backflow' ? '：首名船员阵亡后补一架无人机' : e.us.length ? '：照顾 ' + e.us.map(tag).join('、') : '：对应号位没有船员，本场无人受益') }); }
        else {
          r.fired++; r.value += e.kind === 'backflow' ? 1 : e.n;
          lines.push({ kind: 'route', text: '　' + (e.kind === 'tailwind' ? tag(e.u) + ' 乘顺风线，这次攻击 +' + e.n : e.kind === 'fog' ? tag(e.u) + ' 借雾港线，这次伤害 −' + e.n : who(e.side) + '回流线触发，补一架回流无人机') });
        }
      }
    });
    const won = end.winner === side, lost = end.winner === foe;
    /* 关键击杀：败方被击倒的最强单位；平局取全场最强的被击倒者 */
    const pool = kills.filter((k) => (lost ? k.side === side : won ? k.side === foe : true));
    const key = pool.length ? pool.reduce((a, c) => (c.power > a.power ? c : a)) : null;
    const best = (s) => { let m = null; for (const id in units) { const u = units[id]; if (u.side === s && (!m || u.dealt > m.dealt)) m = u; } return m && m.dealt > 0 ? { name: nm(m), dealt: m.dealt, kills: m.kills } : null; };
    const parts = end.dmgParts ? { tier: end.dmgParts.tier, units: end.dmgParts.units.map((u) => ({ name: nm(units[u.id] || u), tier: u.tier })) } : null;
    const sum = parts ? parts.tier + parts.units.reduce((a, u) => a + u.tier, 0) : 0;
    lines.push({ kind: 'end', text: (won ? '我方胜出' : lost ? '我方落败' : '双方平手') + (end.capped ? '（达到 200 次攻击上限）' : '') });
    return {
      result: won ? 'win' : lost ? 'loss' : 'draw', damage: end.damage, attacks: end.attacks, first: st.first === side ? 'me' : 'foe', capped: !!end.capped, anomaly: end.anomaly || null,
      names: [b.names[side], b.names[foe]], parts, partsSum: sum, cappedDamage: !!parts && sum > end.damage,
      blocked: { mine: blocked[side], foe: blocked[foe] }, shields: { mine: shields[side], foe: shields[foe] }, summons: { mine: summons[side], foe: summons[foe] },
      routes: { mine: routes[side] ? Object.assign({ text: routeText(routes[side]) }, routes[side]) : null, foe: routes[foe] ? Object.assign({ text: routeText(routes[foe]) }, routes[foe]) : null },
      keyKill: key ? { by: tag(key.by), victim: tag(key.victim), n: key.n, fx: key.fx } : null,
      best: { mine: best(side), foe: best(foe) }, kills: kills.length, lines, digest: b.digest
    };
  }

  STD.Report = { fold, build };
})(typeof window !== 'undefined' ? window : globalThis);
