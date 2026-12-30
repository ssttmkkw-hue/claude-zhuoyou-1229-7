/* 船长定义：每名船长一条可解释的被动能力。规则层只读取这里的数据字段：
   hp（初始耐久加成）、gold（每轮额外金币）、sellBonus（出售多返）、freeRefresh（每轮首次刷新免费）、
   upDiscount（升级基础费用减免）、sideFx（开战时的阵营效果，由战斗结算解释执行）。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const art = (id) => 'assets/captains/' + id + '.svg';
  const list = [
    { id: 'flo', name: '灯匠芙洛', title: '升降机的点灯人', text: '每轮第一次刷新免费。', short: '每轮首次刷新免费', why: '多看一批候选，适合找特定船员凑三合一。', freeRefresh: true },
    { id: 'gordon', name: '老锚戈登', title: '退役的拖船长', text: '船体耐久 +6（开局 34）。', short: '船体耐久 +6', why: '容错更高，适合前期攒钱升坞。', hp: 6 },
    { id: 'qinglan', name: '釉师青岚', title: '窑口的当家', text: '开战时：最左侧没有陶甲的船员获得陶甲。', short: '开战：最左无甲者得陶甲', why: '把最要紧的船员放在左边，多挡一次伤害。', sideFx: [{ on: 'combatStart', do: 'shield', who: 'leftmostBare' }] },
    { id: 'abacus', name: '账房算盘鸦', title: '码头的记账先生', text: '出售船员时多返 1 金（共 2 金）。', short: '出售多返 1 金', why: '换阵的损耗更小，适合频繁调整。', sellBonus: 1 }
  ];
  STD.HEROES = {};
  list.forEach((h) => { h.art = art(h.id); STD.HEROES[h.id] = h; });
  STD.HERO_IDS = list.map((h) => h.id);
})(typeof window !== 'undefined' ? window : globalThis);
