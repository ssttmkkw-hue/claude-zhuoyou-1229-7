/* 平衡表：改数值只动这一个文件。
   crew：按船员 id 覆盖攻击、船体与效果数值（fx 数组按顺序与 js/data/crew.js 里的效果一一对应，只写要改的字段）。
   heroes：覆盖船长被动的数值。routes：潮汐航线的数值。
   这里没有写到的条目使用 js/data/crew.js、js/data/heroes.js 里的初值（即第 4 步平衡前的数值）。
   改完后跑 node tools/sim.js 看数据，跑 node tools/run-tests.js 确认规则测试仍然通过。
   每条调整的依据记录在 docs/balance.md。 */
(function (g) {
  'use strict';
  g.STD.BALANCE = {
    crew: {
      /* —— 下调：同级在场胜率明显偏高 —— */
      putty_snail: { hp: 2, fx: [{ atk: 1 }] },
      ceramic_tug: { hp: 2 },
      enamel_ray: { atk: 2, hp: 3, fx: [{ n: 1 }] },
      signal_heron: { atk: 2 },
      anchor_tortoise: { hp: 5 },
      glaze_master: { atk: 2, hp: 4 },
      kiln_keeper: { fx: [{ hp: 0 }] },
      hangar_goose: { atk: 2, hp: 3 },
      ark_tortoise: { hp: 6 },
      sapper_mole: { fx: [{ n: 3 }] },
      tide_surgeon: { fx: [{ hp: 1 }] },
      clockwork_admiral: { fx: [{ atk: 1 }] },
      dock_leviathan: { hp: 8 },
      /* —— 上调：同级在场胜率明显偏低 —— */
      deck_runner: { hp: 3 },
      buoy_jelly: { atk: 2 },
      lamp_hermit: { hp: 5 },
      scrap_magpie: { hp: 3 },
      whistle_marten: { atk: 3, hp: 3 },
      shard_gull: { hp: 3 },
      drum_pecker: { atk: 2 },
      hatch_frog: { atk: 3, hp: 3 },
      tin_shepherd: { atk: 2, hp: 4 },
      bollard_toad: { atk: 2 },
      relay_swift: { hp: 4 },
      harpoon_marlin: { hp: 3 },
      mirror_slug: { atk: 3 },
      storm_petrel: { hp: 5 },
      launch_ramp: { atk: 4, hp: 4 },
      ram_narwhal: { atk: 6, hp: 5 },
      relay_captain: { atk: 4 },
      hive_carrier: { atk: 5, hp: 6 },
      tempest_roc: { atk: 6 }
    },
    tokens: {},
    heroes: {
      qinglan: { hp: -3 }   /* 每场白送一层陶甲，整局名次明显靠前；用耐久找补 */
    },
    routes: {
      tailwind: { bonus: 3 },   /* 顺风线：1–2 号位首次主动攻击的额外攻击 */
      fog: { cut: 3 },          /* 雾港线：5–6 号位首次正伤害的减免 */
      backflow: { atk: 2, hp: 2 }   /* 回流线：回流无人机的身材 */
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
