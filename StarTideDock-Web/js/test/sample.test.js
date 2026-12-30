/* 第 1 步样片规则与基础设施的测试。 */
(function (g) {
  'use strict';
  const STD = g.STD, T = STD.Test, R = STD.SampleRules, B = STD.Board;

  T.suite('随机数', () => {
    T.test('同种子序列一致，保存后可恢复', () => {
      const a = STD.Rng.create('s1'), b = STD.Rng.create('s1');
      for (let i = 0; i < 50; i++) T.eq(a.u32(), b.u32());
      const snap = a.save(), x = [a.next(), a.next(), a.next()];
      a.load(snap); T.deep([a.next(), a.next(), a.next()], x);
      T.ok(STD.Rng.create('s2').u32() !== STD.Rng.create('s1').u32(), '不同种子应不同');
    });
    T.test('int 落在范围内且大致均匀', (rng) => {
      const n = [0, 0, 0, 0, 0];
      for (let i = 0; i < 5000; i++) { const v = rng.int(5); T.ok(v >= 0 && v < 5); n[v]++; }
      n.forEach((c) => T.ok(c > 850 && c < 1150, '分布偏离：' + n.join(',')));
    });
  });

  T.suite('槽位排布', () => {
    T.test('落在占用位时把相邻单位推向最近空位', () => {
      const arr = [null, { uid: 'a' }, { uid: 'b' }, null, null, null];
      B.insertAt(arr, 1, { uid: 'x' });   /* 左侧 0 号位最近 */
      T.deep(arr.map((u) => (u ? u.uid : '-')), ['a', 'x', 'b', '-', '-', '-']);
      const arr2 = [{ uid: 'a' }, { uid: 'b' }, null, null, null, null];
      B.insertAt(arr2, 0, { uid: 'x' });  /* 只能向右推 */
      T.deep(arr2.map((u) => (u ? u.uid : '-')), ['x', 'a', 'b', '-', '-', '-']);
    });
    T.test('随机插入与移动后单位数守恒、无重复', (rng) => {
      for (let round = 0; round < 200; round++) {
        const zones = { deck: new Array(6).fill(null), bench: new Array(8).fill(null) };
        let n = 0;
        for (let i = 0; i < 40; i++) {
          if (rng.next() < 0.4 && B.countEmpty(zones.bench) > 0) { B.insertAt(zones.bench, rng.int(8), { uid: 'u' + (n++) }); continue; }
          const fz = rng.next() < 0.5 ? 'deck' : 'bench', tz = rng.next() < 0.5 ? 'deck' : 'bench';
          B.move(zones, { zone: fz, idx: rng.int(zones[fz].length) }, { zone: tz, idx: rng.int(zones[tz].length) });
        }
        const ids = zones.deck.concat(zones.bench).filter(Boolean).map((u) => u.uid);
        T.eq(ids.length, n, '单位数'); T.eq(new Set(ids).size, n, '无重复');
      }
    });
    T.test('目标区已满时对调', () => {
      const zones = { deck: [1, 2, 3, 4, 5, 6].map((i) => ({ uid: 'd' + i })), bench: [{ uid: 'b' }, null, null, null, null, null, null, null] };
      const r = B.move(zones, { zone: 'bench', idx: 0 }, { zone: 'deck', idx: 2 });
      T.ok(r.ok && r.swapped); T.eq(zones.deck[2].uid, 'b'); T.eq(zones.bench[0].uid, 'd3');
    });
  });

  T.suite('样片规则', () => {
    const buy = (s, i, j) => R.apply(s, { type: 'buy', shop: i, to: { zone: 'bench', idx: j } });
    T.test('开局固定数据', () => {
      const s = R.init();
      T.eq(s.gold, 10); T.eq(s.shop.length, 3); T.eq(s.bench.length, 8); T.eq(s.deck.length, 6);
    });
    T.test('招募只扣一次费，且不改动入参', () => {
      const s = R.init(), snap = JSON.stringify(s), r = buy(s, 1, 2);
      T.ok(r.ok); T.eq(r.state.gold, 7); T.eq(r.state.bench[2].crew, 'glider_navigator'); T.eq(r.state.shop[1], null);
      T.eq(JSON.stringify(s), snap, '入参被修改');
      T.eq(r.events.filter((e) => e.type === 'bought').length, 1);
    });
    T.test('非法招募原样失败并给出原因', () => {
      const s = R.init();
      let r = R.apply(s, { type: 'buy', shop: 0, to: { zone: 'deck', idx: 0 } });
      T.ok(!r.ok && /候场舱/.test(r.reason));
      let cur = s; [0, 1, 2].forEach((i) => { cur = buy(cur, i, i).state; });
      T.eq(cur.gold, 1);
      r = buy(cur, 0, 5); T.ok(!r.ok, '空升降位');
      const poor = STD.clone(R.init()); poor.gold = 2;
      r = buy(poor, 0, 0); T.ok(!r.ok && /金币不足/.test(r.reason));
    });
    T.test('试战不改动招募阵容（战斗副本隔离），同输入同事件', () => {
      let s = R.init(); s = buy(s, 0, 0).state; s = buy(s, 1, 1).state;
      s = R.apply(s, { type: 'move', from: { zone: 'bench', idx: 0 }, to: { zone: 'deck', idx: 2 } }).state;
      s = R.apply(s, { type: 'move', from: { zone: 'bench', idx: 1 }, to: { zone: 'deck', idx: 3 } }).state;
      const deckBefore = JSON.stringify(s.deck);
      const a = R.apply(s, { type: 'battle' }), b = R.apply(s, { type: 'battle' });
      T.ok(a.ok); T.eq(JSON.stringify(a.state.deck), deckBefore, '甲板被战斗改动');
      T.deep(a.events, b.events, '两次结算不一致');
      T.eq(a.events[0].type, 'battle_start'); T.eq(a.events[a.events.length - 1].type, 'battle_end');
      T.ok(a.events.some((e) => e.type === 'attack' && e.onTarget.absorbed), '应出现破甲');
      T.ok(a.events.some((e) => e.type === 'deaths'), '应出现退场');
    });
    T.test('空甲板不能出航', () => { const r = R.apply(R.init(), { type: 'battle' }); T.ok(!r.ok); });
    T.test('连续重置 20 次不残留、不重复扣费', () => {
      let s = R.init(); const fresh = JSON.stringify(s);
      for (let i = 0; i < 20; i++) {
        s = buy(s, i % 3, i % 8).state; T.eq(s.gold, 7);
        s = R.apply(s, { type: 'reset' }).state; T.eq(JSON.stringify(s), fresh);
      }
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
