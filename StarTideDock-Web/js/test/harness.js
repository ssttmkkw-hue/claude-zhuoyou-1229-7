/* 极简测试框架：浏览器（tests.html，双击可运行）与 Node（tools/run-tests.js）共用。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const cases = [];
  let current = '';
  function fmt(v) { try { return JSON.stringify(v); } catch (e) { return String(v); } }
  const T = {
    seed: 'std-20261230',
    suite(name, fn) { current = name; fn(); current = ''; },
    test(name, fn) { cases.push({ suite: current, name, fn }); },
    ok(cond, msg) { if (!cond) throw new Error(msg || '断言失败'); },
    eq(a, b, msg) { if (a !== b) throw new Error((msg ? msg + '：' : '') + '期望 ' + fmt(b) + '，实际 ' + fmt(a)); },
    deep(a, b, msg) { const x = fmt(a), y = fmt(b); if (x !== y) throw new Error((msg ? msg + '：' : '') + '期望 ' + y.slice(0, 300) + '，实际 ' + x.slice(0, 300)); },
    throws(fn, msg) { let t = false; try { fn(); } catch (e) { t = true; } if (!t) throw new Error(msg || '应当抛出异常'); },
    run(seed) {
      if (seed != null) T.seed = String(seed);
      const out = { seed: T.seed, total: cases.length, passed: 0, failed: [], ms: 0, notes: [] };
      const t0 = Date.now();
      cases.forEach((c) => {
        try { const r = c.fn(STD.Rng.create(T.seed + '|' + c.suite + '|' + c.name)); if (typeof r === 'string') out.notes.push(c.suite + ' › ' + c.name + '：' + r); out.passed++; }
        catch (e) { out.failed.push({ name: c.suite + ' › ' + c.name, reason: e && e.message ? e.message : String(e) }); }
      });
      out.ms = Date.now() - t0;
      return out;
    }
  };
  STD.Test = T;
})(typeof window !== 'undefined' ? window : globalThis);
