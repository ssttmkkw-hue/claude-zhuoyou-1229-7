/* 基础设施测试：随机数、槽位排布。 */
(function (g) {
  'use strict';
  const STD = g.STD, T = STD.Test, B = STD.Board;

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

})(typeof window !== 'undefined' ? window : globalThis);
