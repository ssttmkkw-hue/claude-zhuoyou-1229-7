/* tests.html 的结果展示：通过数、失败原因、种子。可用 ?seed=xxx 指定种子。 */
(function (g) {
  'use strict';
  const T = g.STD.Test;
  function run() {
    const m = /[?&]seed=([^&]+)/.exec(g.location.search);
    const seed = m ? decodeURIComponent(m[1]) : T.seed;
    const out = T.run(seed);
    g.STD_TEST_RESULT = out;
    const el = document.getElementById('out');
    const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    let h = '<h1 class="' + (out.failed.length ? 'bad' : 'good') + '">' + (out.failed.length ? '有失败' : '全部通过') + '</h1>';
    h += '<p class="sum" id="summary">通过 <b>' + out.passed + '</b> / ' + out.total + '　失败 <b>' + out.failed.length + '</b>　种子 <code>' + esc(out.seed) + '</code>　耗时 ' + out.ms + ' ms</p>';
    if (out.failed.length) h += '<ol class="fail">' + out.failed.map((f) => '<li><b>' + esc(f.name) + '</b><br>' + esc(f.reason) + '</li>').join('') + '</ol>';
    if (out.notes.length) h += '<h2>统计</h2><ul class="notes">' + out.notes.map((n) => '<li>' + esc(n) + '</li>').join('') + '</ul>';
    h += '<p class="hint">换种子重跑：在地址后加 <code>?seed=任意文字</code>。</p>';
    el.innerHTML = h;
    const ds = document.body.dataset; ds.passed = out.passed; ds.total = out.total; ds.failed = out.failed.length; ds.seed = out.seed; ds.done = '1';
    document.title = (out.failed.length ? '✕ ' : '✓ ') + out.passed + '/' + out.total + ' 星潮船坞测试';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})(window);
