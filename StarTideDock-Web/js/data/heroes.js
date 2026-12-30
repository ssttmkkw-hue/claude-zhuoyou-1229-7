/* 船长定义：每名船长一条可解释的被动能力。这里是初值；平衡调整写在 js/data/balance.js。
   规则层只读取这里的数据字段：
   hp（初始耐久加成）、gold（每轮额外金币）、sellBonus（出售多返）、freeRefresh（每轮首次刷新免费）、
   upDiscount（升级基础费用减免）、sideFx（开战时的阵营效果，由战斗结算解释执行）。
   说明文字里的 {hp}、{gold}、{n} 等由数值填入。 */
(function (g) {
  'use strict';
  const STD = g.STD, BAL = (STD.BALANCE && STD.BALANCE.heroes) || {}, BASE_HP = 28;
  const art = (id) => 'assets/captains/' + id + '.svg';
  const list = [
    { id: 'flo', name: '灯匠芙洛', title: '升降机的点灯人', text: '每轮第一次刷新免费。', short: '每轮首次刷新免费', why: '多看一批候选，适合找特定船员凑三合一。', freeRefresh: true },
    { id: 'gordon', name: '老锚戈登', title: '退役的拖船长', text: '船体耐久 +{hp}（开局 {start}）。', short: '船体耐久 +{hp}', why: '容错更高，适合前期攒钱升坞。', hp: 6 },
    { id: 'qinglan', name: '釉师青岚', title: '窑口的当家', text: '开战时：最左侧没有陶甲的船员获得陶甲。', short: '开战：最左无甲者得陶甲', why: '把最要紧的船员放在左边，多挡一次伤害。', sideFx: [{ on: 'combatStart', do: 'shield', who: 'leftmostBare' }] },
    { id: 'abacus', name: '账房算盘鸦', title: '码头的记账先生', text: '出售船员时多返 {sellBonus} 金。', short: '出售多返 {sellBonus} 金', why: '换阵的损耗更小，适合频繁调整。', sellBonus: 1 },
    { id: 'marrow', name: '坞匠玛罗', title: '背着工棚的老龟', text: '升级船坞的基础费用 −{upDiscount} 金。', short: '升坞费用 −{upDiscount}', why: '更早见到高级船员，适合稳扎稳打。', upDiscount: 1 },
    { id: 'vane', name: '风标瓦恩', title: '桅顶的瞭望手', text: '开战时：最右侧的船员 +{atk} 攻击。', short: '开战：最右 +{atk} 攻击', why: '把主输出放在最右，开场就多一截伤害。', sideFx: [{ on: 'combatStart', do: 'buff', who: 'rightmost', atk: 2, hp: 0 }] },
    { id: 'ember', name: '炉工小烬', title: '锅炉房的火蜥', text: '开战时：对一名随机敌人造成 {n} 点伤害。', short: '开战：随机敌人 −{n}', why: '先蹭掉一层陶甲，或者点掉一个小单位。', sideFx: [{ on: 'combatStart', do: 'damage', who: 'randomEnemy', n: 2 }] },
    { id: 'quill', name: '书记官翎', title: '管账也管航线', text: '每轮多 {gold} 金；船体耐久 {hp}（开局 {start}）。', short: '每轮 +{gold} 金，耐久 {hp}', why: '用耐久换经济，适合有把握早早成型的人。', gold: 1, hp: -6 }
  ];
  STD.HEROES = {};
  list.forEach((h) => {
    const o = BAL[h.id];
    if (o) { ['hp', 'gold', 'sellBonus', 'upDiscount'].forEach((k) => { if (o[k] != null) h[k] = o[k]; }); (o.sideFx || []).forEach((f, i) => { if (f && h.sideFx && h.sideFx[i]) Object.assign(h.sideFx[i], f); }); }
    const f = (h.sideFx && h.sideFx[0]) || {}, vals = { hp: h.hp != null && h.hp < 0 ? '−' + (-h.hp) : h.hp, gold: h.gold, sellBonus: h.sellBonus, upDiscount: h.upDiscount, start: BASE_HP + (h.hp || 0), atk: f.atk, n: f.n };
    const fill = (t) => t.replace(/\{(\w+)\}/g, (m, k) => (vals[k] != null ? vals[k] : m));
    /* 平衡表给了耐久修正、而说明里没写的，自动补一句，保证文字与数值一致 */
    if (h.hp && h.text.indexOf('{hp}') < 0) { const sg = h.hp > 0 ? '+' + h.hp : '−' + (-h.hp); h.text += '船体耐久 ' + sg + '（开局 ' + (BASE_HP + h.hp) + '）。'; h.short += '，耐久 ' + sg; }
    h.text = fill(h.text); h.short = fill(h.short); h.art = art(h.id); STD.HEROES[h.id] = h;
  });
  STD.HERO_IDS = list.map((h) => h.id);
})(typeof window !== 'undefined' ? window : globalThis);
