/* 船员、召唤物与关键词定义。这里是初值；平衡调整写在 js/data/balance.js，加载时覆盖到这里。
   每名船员记录：定位 role、克制关系 counter、触发时点（fx[].on）、数值（atk / hp / fx 里的数字）、美术路径 art。
   fx 是数据化的效果组件：{ on: 触发时点, do: 动作, ... }，由 js/rules/ 解释执行。精英的数值效果翻倍。
   说明文字里的 {n}、{atk}、{hp}、{tok} 由第一条效果的数值填入，保证文字与数值一致。
   替换美术：把同名 PNG（≥1536 方图、透明通道）放到 assets/crew/，再把 art 改成对应路径。 */
(function (g) {
  'use strict';
  const STD = g.STD, BAL = STD.BALANCE || {};

  STD.KEYWORDS = {
    guard: { name: '护卫', text: '敌方必须优先攻击护卫。' },
    shield: { name: '陶甲', text: '抵消下一次受到的伤害，随后碎裂。' },
    swift: { name: '先手', text: '开战后先攻击一次，再进入双方轮流。' },
    twin: { name: '连击', text: '每次轮到它时攻击两次。' }
  };
  STD.KITS = { shield: '陶甲体系', summon: '召唤体系', tempo: '攻序体系', common: '通用' };
  /* 触发时点的中文名，界面与文档共用 */
  STD.TIMING = { buy: '招募时', sell: '出售时', turnEnd: '出航时', combatStart: '开战时', death: '遗言', afterAttack: '攻击后', kill: '击倒敌人后', hurt: '受伤后', shieldBreak: '自身陶甲碎裂时', allyShieldBreak: '友方陶甲碎裂时', allySummon: '友方被召唤时', allyDeath: '友方阵亡时' };

  const art = (id) => 'assets/crew/' + id + '.svg';
  function C(id, name, tier, atk, hp, kit, o) { return Object.assign({ id, name, tier, atk, hp, kit, art: art(id), fx: [] }, o || {}); }

  const list = [
    /* ================= 一级（8） ================= */
    C('lamp_hermit', '灯塔寄居蟹', 1, 1, 4, 'common', { guard: true, glow: { x: 0.47, y: 0.40, r: 0.30, color: '255,190,90' },
      role: '前期挡刀的护卫', counter: '怕绕过护卫的效果伤害；克制先手与高攻脆皮', line: '背着一盏不肯熄的灯，谁撞过来都先照亮谁。' }),
    C('glider_navigator', '鼯鼠领航员', 1, 3, 2, 'tempo', { swift: true,
      role: '开局抢先手输出', counter: '怕护卫与陶甲吃掉第一击；克制低血量阵容', line: '风向一变，她已经在下一片云上了。' }),
    C('rivet_sparrow', '铆钉麻雀', 1, 2, 1, 'summon', { text: '遗言：召唤 {n} 只 {tok}。', fx: [{ on: 'death', do: 'summon', token: 'chick', n: 1 }],
      role: '一换二的铺场单位', counter: '怕群体伤害；克制单体高攻', line: '嘴里总叼着一枚没敲完的铆钉。' }),
    C('glaze_otter', '釉彩水獭', 1, 1, 2, 'shield', { shield: true,
      role: '最便宜的陶甲载体', counter: '怕多段小伤害；克制单次高伤害', line: '给自己也刷了一层釉，说这样下水不冷。' }),
    C('putty_snail', '补釉蜗牛', 1, 1, 3, 'shield', { shield: true, text: '自身陶甲碎裂时：+{atk} 攻击。', fx: [{ on: 'shieldBreak', do: 'buff', who: 'self', atk: 2, hp: 0 }],
      role: '陶甲碎了反而变强的前排', counter: '怕被一击带走；克制小伤害蹭甲', line: '壳上的裂缝，它都当成花纹。' }),
    C('buoy_jelly', '浮标水母', 1, 1, 3, 'summon', { text: '友方被召唤时：自己 +{atk} 攻击。', fx: [{ on: 'allySummon', do: 'buff', who: 'self', atk: 1, hp: 0 }],
      role: '召唤体系的早期成长点', counter: '怕没有召唤来源；克制拖长的战斗', line: '每多一个伙伴，它就亮一格。' }),
    C('deck_runner', '甲板信鸽', 1, 2, 2, 'tempo', { text: '攻击后：自己 +{atk} 攻击。', fx: [{ on: 'afterAttack', do: 'buff', who: 'self', atk: 1, hp: 0 }],
      role: '越打越疼的小输出', counter: '怕先被集火；克制高血量低攻的墙', line: '送信只送一半，剩下一半靠喊。' }),
    C('scrap_magpie', '拾荒喜鹊', 1, 2, 2, 'common', { text: '出售时：额外获得 {n} 金。', fx: [{ on: 'sell', do: 'gold', n: 1 }],
      role: '过渡兼攒钱', counter: '身材普通；适合早期占位、中期卖掉换钱', line: '亮晶晶的都是它的，包括你的扳手。' }),
    /* ================= 二级（10） ================= */
    C('ceramic_tug', '陶甲鲸拖船', 2, 2, 3, 'shield', { shield: true,
      role: '二级标准陶甲前排', counter: '怕多段伤害；克制单次高伤害', line: '釉面每裂一次，就用金漆再描一道。' }),
    C('bilge_cat', '舱底猫', 2, 2, 2, 'common', { text: '招募时：甲板最左侧的船员永久 +{atk}/+{hp}。', fx: [{ on: 'buy', do: 'buff', who: 'leftmost', atk: 1, hp: 1 }],
      role: '给核心永久加成', counter: '自身偏弱；买了就能卖，属于经济换属性', line: '它来的那天，船头的人莫名精神了些。' }),
    C('net_spider', '缆网蛛', 2, 1, 3, 'summon', { text: '遗言：召唤 {n} 只 {tok}。', fx: [{ on: 'death', do: 'summon', token: 'spiderling', n: 2 }],
      role: '一换三的铺场单位', counter: '怕群体伤害与甲板已满；克制单体输出', line: '缆绳是它织的，账也是它记的。' }),
    C('glaze_apprentice', '上釉学徒', 2, 2, 2, 'shield', { text: '开战时：右侧相邻的船员获得陶甲。', fx: [{ on: 'combatStart', do: 'shield', who: 'right' }],
      role: '给右边的核心套甲', counter: '怕站位被打乱；克制首轮爆发', line: '刷子比他人还高，但从不刷歪。' }),
    C('shard_gull', '拾瓷鸥', 2, 3, 2, 'shield', { text: '友方陶甲碎裂时：自己 +{atk} 攻击。', fx: [{ on: 'allyShieldBreak', do: 'buff', who: 'self', atk: 2, hp: 0 }],
      role: '陶甲体系的输出点', counter: '身板脆；克制爱蹭甲的小伤害', line: '别人掉的碎片，它当勋章别在胸前。' }),
    C('hatch_frog', '舱盖蛙', 2, 2, 1, 'summon', { text: '开战时：在身边召唤 {n} 只 {tok}。', fx: [{ on: 'combatStart', do: 'summon', token: 'chick', n: 1 }],
      role: '开战就多一个身体', counter: '怕甲板已满；克制人数判定先攻', line: '舱盖一掀，总有东西跟着蹦出来。' }),
    C('tin_shepherd', '铁皮牧鹅', 2, 1, 3, 'summon', { text: '友方被召唤时：使它 +{atk}/+{hp}。', fx: [{ on: 'allySummon', do: 'buff', who: 'target', atk: 1, hp: 1 }],
      role: '让召唤物不再是 1/1', counter: '怕先被击倒；克制群体小伤害', line: '它数鹅从不出错，数自己除外。' }),
    C('whistle_marten', '哨音貂', 2, 2, 2, 'tempo', { swift: true, text: '击倒敌人后：立即再攻击一次。', fx: [{ on: 'kill', do: 'attackNow', who: 'self' }],
      role: '收割残血的先手', counter: '怕护卫；克制召唤物与残血', line: '哨子一响，它已经咬完了。' }),
    C('drum_pecker', '鼓点啄木鸟', 2, 1, 4, 'tempo', { text: '开战时：左侧相邻的船员获得先手。', fx: [{ on: 'combatStart', do: 'grant', who: 'left', key: 'swift' }],
      role: '让左边的大个子先出手', counter: '自身输出低；克制慢热阵容', line: '它敲的是别人的出场鼓点。' }),
    C('bollard_toad', '系缆桩蟾', 2, 1, 5, 'common', { guard: true,
      role: '便宜的厚护卫', counter: '没有输出；克制先手与连击的集火', line: '蹲在那儿一动不动，缆绳都往它身上拴。' }),
    /* ================= 三级（10） ================= */
    C('anchor_tortoise', '锚链陆龟', 3, 2, 6, 'shield', { guard: true, text: '开战时：获得陶甲。', fx: [{ on: 'combatStart', do: 'shield', who: 'self' }],
      role: '带陶甲的护卫', counter: '怕开战时的效果伤害先破甲；克制集火', line: '慢，但从没被拖走过。' }),
    C('signal_heron', '信号鹭', 3, 3, 3, 'common', { text: '出航时：右侧相邻的船员永久 +{atk}/+{hp}。', fx: [{ on: 'turnEnd', do: 'buff', who: 'right', atk: 1, hp: 1 }],
      role: '每轮养大右边的核心', counter: '见效慢；越早上场越值', line: '旗语打得比谁都准，就是不肯说话。' }),
    C('boiler_badger', '锅炉獾', 3, 4, 3, 'common', { text: '遗言：对一名随机敌人造成 {n} 点伤害。', fx: [{ on: 'death', do: 'damage', who: 'randomEnemy', n: 3 }],
      role: '死后还能换伤害', counter: '伤害随机；克制陶甲与残血', line: '压力表爆了他才肯下班。' }),
    C('relay_swift', '传令雨燕', 3, 3, 2, 'tempo', { text: '攻击后：右侧相邻的友军立即攻击一次。', fx: [{ on: 'afterAttack', do: 'attackNow', who: 'right' }],
      role: '让右边的高攻多打一次', counter: '身板脆；追加攻击不会再传令', line: '话只带到一半，另一半让下一位自己冲。' }),
    C('enamel_ray', '珐琅鳐', 3, 3, 4, 'shield', { shield: true, text: '自身陶甲碎裂时：对一名随机敌人造成 {n} 点伤害。', fx: [{ on: 'shieldBreak', do: 'damage', who: 'randomEnemy', n: 2 }],
      role: '破甲即反击的中排', counter: '伤害随机；克制蹭甲的小单位', line: '釉片飞出去的方向，它其实算过。' }),
    C('bellows_puffer', '风箱河豚', 3, 2, 4, 'shield', { text: '遗言：最左侧没有陶甲的友军获得陶甲。', fx: [{ on: 'death', do: 'shield', who: 'leftmostBare' }],
      role: '阵亡后给队友补甲', counter: '需要先死；克制拖长的战斗', line: '一口气吹完，釉也就干了。' }),
    C('nest_barge', '巢箱驳船', 3, 2, 4, 'summon', { guard: true, text: '遗言：召唤 {n} 只 {tok}。', fx: [{ on: 'death', do: 'summon', token: 'chick', n: 2 }],
      role: '挡刀后再铺场的护卫', counter: '怕群体伤害；克制集火', line: '船舱不装货，只装吵闹。' }),
    C('mirror_slug', '镜面海兔', 3, 2, 3, 'summon', { text: '遗言：召唤右侧相邻船员的 {atk}/{hp} 复制体。', fx: [{ on: 'death', do: 'copy', who: 'right', atk: 1, hp: 1 }],
      role: '复制右边船员的效果', counter: '复制体只有 1/1；配遗言与光环类船员最好', line: '它照见谁，就留下谁的影子。' }),
    C('harpoon_marlin', '鱼叉旗鱼', 3, 4, 2, 'tempo', { swift: true, text: '击倒敌人后：自己 +{atk}/+{hp}。', fx: [{ on: 'kill', do: 'buff', who: 'self', atk: 2, hp: 2 }],
      role: '先手击倒后滚雪球', counter: '怕护卫与陶甲；克制脆皮后排', line: '叉中了才算数，没叉中的不提。' }),
    C('rear_gunner', '尾炮鹅', 3, 3, 4, 'tempo', { text: '攻击后：对一名随机敌人造成 {n} 点伤害。', fx: [{ on: 'afterAttack', do: 'damage', who: 'randomEnemy', n: 1 }],
      role: '用小伤害蹭掉陶甲', counter: '单次伤害低；克制陶甲体系与 1 血召唤物', line: '它从不回头，尾巴替它看着。' }),
    /* ================= 四级（10） ================= */
    C('kiln_keeper', '守窑火蜥', 4, 3, 5, 'shield', { text: '友方陶甲碎裂时：全体友军 +{atk}/+{hp}。', fx: [{ on: 'allyShieldBreak', do: 'buff', who: 'team', atk: 1, hp: 1 }],
      role: '陶甲体系的团队成长核心', counter: '怕被先手集火；克制蹭甲', line: '碎一片，它就添一把火。' }),
    C('hangar_goose', '机库鹅', 4, 3, 4, 'summon', { text: '遗言：召唤 {n} 架 {tok}。', fx: [{ on: 'death', do: 'summon', token: 'drone', n: 2 }],
      role: '高质量的遗言铺场', counter: '怕甲板已满；克制单体输出', line: '机库钥匙挂在脖子上，谁也别想借。' }),
    C('storm_petrel', '风暴海燕', 4, 5, 3, 'tempo', { twin: true,
      role: '连击主输出', counter: '怕陶甲吃掉两段；克制没有护卫的后排', line: '一次不够，它总要折回来再啄一口。' }),
    C('glaze_master', '釉彩大匠', 4, 3, 5, 'shield', { text: '开战时：左右相邻的船员获得陶甲。', fx: [{ on: 'combatStart', do: 'shield', who: 'adjacent' }],
      role: '给两侧套甲的中军', counter: '依赖站位；克制首轮爆发', line: '他不亲自上釉，他只看一眼。' }),
    C('swarm_conductor', '群鸣指挥', 4, 3, 4, 'summon', { text: '友方阵亡时：召唤一只 {tok}（每场至多 {limit} 次）。', fx: [{ on: 'allyDeath', do: 'summon', token: 'spiderling', n: 1, limit: 3 }],
      role: '把阵亡变成补员', counter: '怕甲板已满与先被击倒；克制换血', line: '少一个声部，他就临时补一个。' }),
    C('launch_ramp', '弹射鼬', 4, 2, 3, 'summon', { text: '开战时：在身边召唤 {n} 架 {tok}。', fx: [{ on: 'combatStart', do: 'summon', token: 'drone', n: 2 }],
      role: '开战即多两个身体', counter: '怕甲板已满；克制人数判定先攻', line: '他负责喊三二一，后果由飞出去的负责。' }),
    C('relay_captain', '接力队长', 4, 3, 5, 'tempo', { text: '攻击后：左右相邻的友军立即各攻击一次。', fx: [{ on: 'afterAttack', do: 'attackNow', who: 'adjacent' }],
      role: '攻序体系的发动机', counter: '怕被先击倒；追加攻击不会再接力', line: '棒子交出去之前，他已经在找下一棒。' }),
    C('ram_narwhal', '冲角独角鲸', 4, 5, 4, 'tempo', { swift: true,
      role: '高攻先手，开场就换掉一个', counter: '怕护卫与陶甲；克制脆皮核心', line: '它不拐弯，路会自己让开。' }),
    C('sapper_mole', '爆破鼹', 4, 4, 3, 'common', { text: '开战时：对攻击最高的敌人造成 {n} 点伤害。', fx: [{ on: 'combatStart', do: 'damage', who: 'strongEnemy', n: 4 }],
      role: '开战点杀对方核心', counter: '会被陶甲挡掉；克制脆皮高攻', line: '引线留多长，全看他今天心情。' }),
    C('tide_surgeon', '潮汐医师', 4, 2, 6, 'common', { text: '出航时：左右相邻的船员永久 +{atk}/+{hp}。', fx: [{ on: 'turnEnd', do: 'buff', who: 'adjacent', atk: 0, hp: 2 }],
      role: '每轮给两侧加厚', counter: '不加攻击；越早上场越值', line: '涨潮缝针，退潮拆线。' }),
    /* ================= 五级（7） ================= */
    C('dock_leviathan', '浮坞巨鲸', 5, 6, 9, 'shield', { guard: true, shield: true,
      role: '带陶甲的终盘护卫', counter: '怕小伤害先破甲；克制单体爆发', line: '半座船坞就建在它背上。' }),
    C('clockwork_admiral', '发条提督', 5, 4, 6, 'tempo', { text: '开战时：其他友军 +{atk}/+{hp}。', fx: [{ on: 'combatStart', do: 'buff', who: 'allies', atk: 2, hp: 1 }],
      role: '开战全队加成', counter: '自身不算强；克制铺场不够的对手', line: '每天上三次弦，发四道命令。' }),
    C('hive_carrier', '蜂巢母舰', 5, 4, 5, 'summon', { text: '友方被召唤时：使它 +{atk}/+{hp}。', fx: [{ on: 'allySummon', do: 'buff', who: 'target', atk: 2, hp: 2 }],
      role: '召唤体系的终盘核心', counter: '怕先被击倒；克制群体小伤害', line: '出舱的每一只，她都亲手拧过螺丝。' }),
    C('kiln_phoenix', '窑变凤', 5, 5, 5, 'shield', { shield: true, text: '自身陶甲碎裂时：重新获得陶甲（每场 {limit} 次）。', fx: [{ on: 'shieldBreak', do: 'shield', who: 'self', limit: 1 }],
      role: '自带两层陶甲的输出', counter: '怕连击与小伤害；克制单次高伤害', line: '烧坏的那一窑，飞出来的就是它。' }),
    C('ark_tortoise', '方舟陆龟', 5, 4, 8, 'summon', { text: '遗言：召唤 {n} 架 {tok}。', fx: [{ on: 'death', do: 'summon', token: 'drone', n: 3 }],
      role: '厚身板加遗言铺场', counter: '怕甲板已满；克制换血', line: '背上那座棚子，住着半个机库。' }),
    C('tempest_roc', '飓风大鹏', 5, 5, 7, 'tempo', { text: '攻击后：全体友军 +{atk} 攻击。', fx: [{ on: 'afterAttack', do: 'buff', who: 'team', atk: 1, hp: 0 }],
      role: '每次出手都抬高全队攻击', counter: '需要活着多出手；克制拖长的战斗', line: '它扇一下翅膀，整条甲板都往前挪。' }),
    C('abyss_angler', '深渊鮟鱇', 5, 6, 6, 'common', { text: '遗言：对所有敌人造成 {n} 点伤害。', fx: [{ on: 'death', do: 'damage', who: 'allEnemies', n: 2 }],
      role: '清场召唤物的终盘大个', counter: '遗言会被陶甲挡掉；克制铺场与残血', line: '灯是真的，路是假的。' })
  ];

  /* 召唤物：不进共享库存，等级按 1 计 */
  const tokens = [
    { id: 'chick', name: '发条雏鸟', atk: 1, hp: 1 },
    { id: 'spiderling', name: '缆蛛幼体', atk: 1, hp: 1 },
    { id: 'drone', name: '无人机', atk: 2, hp: 2 },
    { id: 'tide_drone', name: '回流无人机', atk: 2, hp: 2, line: '顺着回流漂回来的那一架。' }
  ];

  /* 平衡表覆盖 */
  const over = (def, o) => {
    if (!o) return;
    if (o.atk != null) def.atk = o.atk; if (o.hp != null) def.hp = o.hp; if (o.tier != null) def.tier = o.tier;
    (o.fx || []).forEach((f, i) => { if (f && def.fx[i]) Object.assign(def.fx[i], f); });
  };
  const RB = (BAL.routes && BAL.routes.backflow) || null;
  STD.CREW_BASE = {};
  list.forEach((c) => { STD.CREW_BASE[c.id] = { atk: c.atk, hp: c.hp, fx: JSON.parse(JSON.stringify(c.fx)) }; over(c, BAL.crew && BAL.crew[c.id]); });
  tokens.forEach((t) => { over(t, BAL.tokens && BAL.tokens[t.id]); if (t.id === 'tide_drone' && RB) { t.atk = RB.atk; t.hp = RB.hp; } });

  STD.TOKENS = {};
  tokens.forEach((t) => { STD.TOKENS[t.id] = Object.assign({ tier: 1, token: true, kit: 'summon', art: art(t.id), fx: [], line: '' }, t); });

  /* 把数值填进说明文字 */
  const fill = (c) => {
    if (!c.text) return;
    const f = c.fx[0] || {}, tk = f.token ? STD.TOKENS[f.token] : null;
    c.text = c.text.replace(/\{(\w+)\}/g, (m, k) => (k === 'tok' ? (tk ? tk.atk + '/' + tk.hp + ' ' + tk.name : '') : f[k] != null ? f[k] : m));
  };
  STD.CREW = {};
  list.forEach((c) => { fill(c); STD.CREW[c.id] = c; });

  STD.defOf = (id) => STD.CREW[id] || STD.TOKENS[id];
})(typeof window !== 'undefined' ? window : globalThis);
