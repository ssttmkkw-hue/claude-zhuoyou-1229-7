/* 星潮船坞｜命名空间与基础工具。经典脚本，按 index.html 中的顺序加载。 */
(function (g) {
  'use strict';
  const STD = g.STD = g.STD || {};
  STD.VERSION = '0.1.0';
  STD.global = g;

  STD.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  STD.lerp = (a, b, t) => a + (b - a) * t;
  STD.clone = (o) => JSON.parse(JSON.stringify(o));

  STD.Ease = {
    linear: (t) => t,
    inQuad: (t) => t * t,
    outQuad: (t) => 1 - (1 - t) * (1 - t),
    inCubic: (t) => t * t * t,
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t))
  };

  /* 极简事件总线：界面发送命令，表现层消费事件。 */
  function Emitter() { this._m = {}; }
  Emitter.prototype.on = function (k, f) { (this._m[k] = this._m[k] || []).push(f); return this; };
  Emitter.prototype.off = function (k, f) { const a = this._m[k]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } };
  Emitter.prototype.emit = function (k, a, b) { const l = this._m[k]; if (l) l.slice().forEach((f) => f(a, b)); };
  STD.Emitter = Emitter;
  STD.bus = new Emitter();

  /* 本地设置：localStorage 不可用时静默退回内存。 */
  const mem = {};
  STD.Store = {
    get(key, def) {
      try { const v = g.localStorage.getItem('std.' + key); return v == null ? (key in mem ? mem[key] : def) : JSON.parse(v); }
      catch (e) { return key in mem ? mem[key] : def; }
    },
    set(key, val) {
      mem[key] = val;
      try { g.localStorage.setItem('std.' + key, JSON.stringify(val)); return true; } catch (e) { return false; }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
