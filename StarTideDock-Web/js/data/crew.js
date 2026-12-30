/* 船员、召唤物与关键词定义。数值均为原创原型的可调初值。
   fx 是数据化的效果组件：{ on: 触发时点, do: 动作, ... }，由 js/rules/ 解释执行。精英的数值效果翻倍。
   替换美术：把同名 PNG（≥1536 方图、透明通道）放到 assets/crew/，再把 art 改成对应路径。 */
(function (g) {
  'use strict';
  const STD = g.STD;

  STD.KEYWORDS = {
    guard: { name: '护卫', text: '敌方必须优先攻击护卫。' },
    shield: { name: '陶甲', text: '抵消下一次受到的伤害，随后碎裂。' },
    swift: { name: '先手', text: '开战后先攻击一次，再进入双方轮流。' },
    twin: { name: '连击', text: '每次轮到它时攻击两次。' }
  };
  STD.KITS = { shield: '陶甲体系', summon: '召唤体系', tempo: '攻序体系', common: '通用' };

  const art = (id) => 'assets/crew/' + id + '.svg';
  function C(id, name, tier, atk, hp, kit, o) { return Object.assign({ id, name, tier, atk, hp, kit, art: art(id), fx: [] }, o || {}); }

  const list = [
    /* 一级 */
    C('lamp_hermit', '灯塔寄居蟹', 1, 1, 4, 'common', { guard: true, glow: { x: 0.47, y: 0.40, r: 0.30, color: '255,190,90' }, line: '背着一盏不肯熄的灯，谁撞过来都先照亮谁。' }),
    C('glider_navigator', '鼯鼠领航员', 1, 3, 2, 'tempo', { swift: true, line: '风向一变，她已经在下一片云上了。' }),
    C('rivet_sparrow', '铆钉麻雀', 1, 2, 1, 'summon', { text: '遗言：召唤一只 1/1 发条雏鸟。', fx: [{ on: 'death', do: 'summon', token: 'chick', n: 1 }], line: '嘴里总叼着一枚没敲完的铆钉。' }),
    C('glaze_otter', '釉彩水獭', 1, 1, 2, 'shield', { shield: true, line: '给自己也刷了一层釉，说这样下水不冷。' }),
    /* 二级 */
    C('ceramic_tug', '陶甲鲸拖船', 2, 2, 3, 'shield', { shield: true, line: '釉面每裂一次，就用金漆再描一道。' }),
    C('bilge_cat', '舱底猫', 2, 2, 2, 'common', { text: '招募时：甲板最左侧的船员永久 +1/+1。', fx: [{ on: 'buy', do: 'buff', who: 'leftmost', atk: 1, hp: 1 }], line: '它来的那天，船头的人莫名精神了些。' }),
    C('net_spider', '缆网蛛', 2, 1, 3, 'summon', { text: '遗言：召唤两只 1/1 缆蛛幼体。', fx: [{ on: 'death', do: 'summon', token: 'spiderling', n: 2 }], line: '缆绳是它织的，账也是它记的。' }),
    /* 三级 */
    C('anchor_tortoise', '锚链陆龟', 3, 2, 6, 'shield', { guard: true, text: '开战时：获得陶甲。', fx: [{ on: 'combatStart', do: 'shield', who: 'self' }], line: '慢，但从没被拖走过。' }),
    C('signal_heron', '信号鹭', 3, 3, 3, 'common', { text: '出航时：右侧相邻的船员永久 +1/+1。', fx: [{ on: 'turnEnd', do: 'buff', who: 'right', atk: 1, hp: 1 }], line: '旗语打得比谁都准，就是不肯说话。' }),
    C('boiler_badger', '锅炉獾', 3, 4, 3, 'common', { text: '遗言：对一名随机敌人造成 3 点伤害。', fx: [{ on: 'death', do: 'damage', who: 'randomEnemy', n: 3 }], line: '压力表爆了他才肯下班。' }),
    C('relay_swift', '传令雨燕', 3, 3, 2, 'tempo', { text: '攻击后：右侧相邻的友军立即攻击一次。', fx: [{ on: 'afterAttack', do: 'attackNow', who: 'right' }], line: '话只带到一半，另一半让下一位自己冲。' }),
    /* 四级 */
    C('kiln_keeper', '守窑火蜥', 4, 3, 5, 'shield', { text: '每当友方陶甲碎裂：全体友军 +1/+1。', fx: [{ on: 'allyShieldBreak', do: 'buff', who: 'team', atk: 1, hp: 1 }], line: '碎一片，它就添一把火。' }),
    C('hangar_goose', '机库鹅', 4, 3, 4, 'summon', { text: '遗言：召唤两架 2/2 无人机。', fx: [{ on: 'death', do: 'summon', token: 'drone', n: 2 }], line: '机库钥匙挂在脖子上，谁也别想借。' }),
    C('storm_petrel', '风暴海燕', 4, 5, 3, 'tempo', { twin: true, line: '一次不够，它总要折回来再啄一口。' }),
    /* 五级 */
    C('dock_leviathan', '浮坞巨鲸', 5, 6, 9, 'shield', { guard: true, shield: true, line: '半座船坞就建在它背上。' }),
    C('clockwork_admiral', '发条提督', 5, 4, 6, 'tempo', { text: '开战时：其他友军 +2/+1。', fx: [{ on: 'combatStart', do: 'buff', who: 'allies', atk: 2, hp: 1 }], line: '每天上三次弦，发四道命令。' }),
    C('hive_carrier', '蜂巢母舰', 5, 4, 5, 'summon', { text: '每当友方单位被召唤：使它 +2/+2。', fx: [{ on: 'allySummon', do: 'buff', who: 'target', atk: 2, hp: 2 }], line: '出舱的每一只，她都亲手拧过螺丝。' })
  ];

  STD.CREW = {};
  list.forEach((c) => { STD.CREW[c.id] = c; });

  /* 召唤物：不进共享库存，等级按 1 计 */
  STD.TOKENS = {};
  [
    { id: 'chick', name: '发条雏鸟', atk: 1, hp: 1 },
    { id: 'spiderling', name: '缆蛛幼体', atk: 1, hp: 1 },
    { id: 'drone', name: '无人机', atk: 2, hp: 2 }
  ].forEach((t) => { STD.TOKENS[t.id] = Object.assign({ tier: 1, token: true, kit: 'summon', art: art(t.id), fx: [], line: '' }, t); });

  STD.defOf = (id) => STD.CREW[id] || STD.TOKENS[id];
})(typeof window !== 'undefined' ? window : globalThis);
