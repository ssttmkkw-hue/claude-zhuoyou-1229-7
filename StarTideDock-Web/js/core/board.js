/* 甲板与候场舱的纯数据排布：固定物理槽位，空位不压缩。供规则层与落点预览共用。 */
(function (g) {
  'use strict';
  const STD = g.STD;

  function countEmpty(arr) { let n = 0; for (let i = 0; i < arr.length; i++) if (!arr[i]) n++; return n; }

  /* 在 idx 处放入 unit；若被占用，把沿途单位朝最近空位推一格。调用前需保证有空位。 */
  function insertAt(arr, idx, unit) {
    if (!arr[idx]) { arr[idx] = unit; return true; }
    let best = -1;
    for (let d = 1; d < arr.length; d++) {
      if (idx + d < arr.length && !arr[idx + d]) { best = idx + d; break; }
      if (idx - d >= 0 && !arr[idx - d]) { best = idx - d; break; }
    }
    if (best < 0) return false;
    if (best > idx) for (let i = best; i > idx; i--) arr[i] = arr[i - 1];
    else for (let i = best; i < idx; i++) arr[i] = arr[i + 1];
    arr[idx] = unit;
    return true;
  }

  /* 在 zones（{deck:[], bench:[]}）内移动一名单位。返回 {ok, reason}；ok 为假时不改动数据。 */
  function move(zones, from, to) {
    const src = zones[from.zone], dst = zones[to.zone];
    if (!src || !dst) return { ok: false, reason: '这里不能停靠' };
    if (to.idx < 0 || to.idx >= dst.length) return { ok: false, reason: '超出槽位范围' };
    const unit = src[from.idx];
    if (!unit) return { ok: false, reason: '这个槽位是空的' };
    if (from.zone === to.zone && from.idx === to.idx) return { ok: true, noop: true };
    if (src === dst) {
      src[from.idx] = null;
      insertAt(dst, to.idx, unit);
      return { ok: true };
    }
    if (!dst[to.idx]) { src[from.idx] = null; dst[to.idx] = unit; return { ok: true }; }
    if (countEmpty(dst) > 0) { src[from.idx] = null; insertAt(dst, to.idx, unit); return { ok: true }; }
    /* 目标区已满：与落点单位对调 */
    src[from.idx] = dst[to.idx]; dst[to.idx] = unit;
    return { ok: true, swapped: true };
  }

  function firstEmpty(arr) { for (let i = 0; i < arr.length; i++) if (!arr[i]) return i; return -1; }
  function find(zones, uid) {
    for (const z in zones) { const a = zones[z]; for (let i = 0; i < a.length; i++) if (a[i] && a[i].uid === uid) return { zone: z, idx: i }; }
    return null;
  }

  STD.Board = { insertAt, move, countEmpty, firstEmpty, find };
})(typeof window !== 'undefined' ? window : globalThis);
