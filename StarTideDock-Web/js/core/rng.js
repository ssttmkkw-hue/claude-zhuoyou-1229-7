/* 可复现随机数：sfc32，状态可保存与恢复（失败命令回滚时连随机数一并恢复）。 */
(function (g) {
  'use strict';
  const STD = g.STD;

  function hash(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }

  function Rng(seed) {
    const h = hash(String(seed));
    this.s = [h(), h(), h(), h()];
    for (let i = 0; i < 12; i++) this.u32();
  }
  Rng.prototype.u32 = function () {
    const s = this.s;
    const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
    s[3] = (s[3] + 1) | 0;
    s[0] = s[1] ^ (s[1] >>> 9);
    s[1] = (s[2] + (s[2] << 3)) | 0;
    s[2] = (s[2] << 21) | (s[2] >>> 11);
    s[2] = (s[2] + t) | 0;
    return t >>> 0;
  };
  Rng.prototype.next = function () { return this.u32() / 4294967296; };
  /* [0, n) 的整数 */
  Rng.prototype.int = function (n) { return Math.floor(this.next() * n); };
  Rng.prototype.pick = function (arr) { return arr[this.int(arr.length)]; };
  Rng.prototype.shuffle = function (arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = this.int(i + 1); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  };
  Rng.prototype.save = function () { return this.s.slice(); };
  Rng.prototype.load = function (s) { this.s = s.slice(); return this; };

  STD.Rng = {
    create: (seed) => new Rng(seed),
    from: (state) => { const r = new Rng('x'); r.s = state.slice(); return r; },
    hash32: (str) => hash(String(str))()
  };
})(typeof window !== 'undefined' ? window : globalThis);
