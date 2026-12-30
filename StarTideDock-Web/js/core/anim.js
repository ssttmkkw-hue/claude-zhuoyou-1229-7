/* 时间差驱动的补间与等待。全部由主循环的 dt 推进，暂停时自然停住；动画只做表现，不决定战果。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const CANCEL = { cancelled: true };
  const noop = () => {};
  const tweens = [];
  const waits = [];
  /* 上一段补间超出的零头，交给紧接着的下一段，避免逐段累积一帧误差 */
  let carry = 0;

  function Scope() { this.dead = false; }
  Scope.prototype.cancel = function () { this.dead = true; };

  const Anim = {
    CANCEL, Scope,
    time: 0,
    speed: 1,
    /* 补间 obj 的若干数值属性。同对象同属性的旧补间会被新补间接管。 */
    tween(obj, to, dur, ease, scope) {
      for (let i = tweens.length - 1; i >= 0; i--) {
        const t = tweens[i];
        if (t.obj !== obj) continue;
        for (const k in to) delete t.to[k];
        if (Object.keys(t.to).length === 0) { tweens.splice(i, 1); t.res(); }
      }
      const p = new Promise((res, rej) => {
        const from = {};
        for (const k in to) from[k] = obj[k];
        tweens.push({ obj, from, to: Object.assign({}, to), t: carry, dur: Math.max(1, dur), ease: ease || STD.Ease.outCubic, scope: scope || null, res, rej });
      });
      p.catch(noop);
      return p;
    },
    wait(ms, scope) {
      const p = new Promise((res, rej) => waits.push({ t: carry, dur: ms, scope: scope || null, res, rej }));
      p.catch(noop);
      return p;
    },
    update(dtRaw) {
      const dt = dtRaw * Anim.speed;
      Anim.time += dt;
      let over = 0;
      for (let i = tweens.length - 1; i >= 0; i--) {
        const t = tweens[i];
        if (t.scope && t.scope.dead) { tweens.splice(i, 1); t.rej(CANCEL); continue; }
        t.t += dt;
        const k = t.t >= t.dur ? 1 : t.t / t.dur;
        const e = t.ease(k);
        for (const p in t.to) t.obj[p] = t.from[p] + (t.to[p] - t.from[p]) * e;
        if (k >= 1) { tweens.splice(i, 1); over = Math.max(over, t.t - t.dur); t.res(); }
      }
      for (let i = waits.length - 1; i >= 0; i--) {
        const w = waits[i];
        if (w.scope && w.scope.dead) { waits.splice(i, 1); w.rej(CANCEL); continue; }
        w.t += dt;
        if (w.t >= w.dur) { waits.splice(i, 1); over = Math.max(over, w.t - w.dur); w.res(); }
      }
      carry = Math.min(over, dt);
    },
    killOf(obj) {
      for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].obj === obj) { const t = tweens[i]; tweens.splice(i, 1); t.res(); }
    },
    counts() { return { tweens: tweens.length, waits: waits.length }; }
  };
  STD.Anim = Anim;
})(typeof window !== 'undefined' ? window : globalThis);
