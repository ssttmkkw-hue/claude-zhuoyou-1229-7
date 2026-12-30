/* 电脑船长测试：只发合法命令、同种子同决策、整局能打完且不破坏不变量。 */
(function (g) {
  'use strict';
  const STD = g.STD, T = STD.Test, R = STD.Rules;

  /* 全部席位由电脑操作，打完一局。返回统计与命令日志 */
  function aiGame(seed, profiles, opt) {
    const o = Object.assign({ seed, players: profiles.map((ai, i) => ({ name: 'AI' + i, ai })) }, opt || {});
    const s = R.create(o), log = [{ type: 'start' }]; let bad = 0, cmds = 0, battles = 0, anomalies = 0;
    const exec = (c) => { const r = R.exec(s, c); cmds++; if (r.ok) log.push(c); else bad++; return r; };
    R.exec(s, { type: 'start' });
    let guard = 0;
    while (s.phase !== 'over' && guard++ < 60) {
      STD.Bots.playAll(s, exec, -1);
      const r = R.exec(s, { type: 'sail' }); log.push({ type: 'sail' });
      r.events.forEach((e) => { if (e.type === 'battle') { battles++; if (e.anomaly) anomalies++; } });
      const inv = R.check(s); if (inv.length) throw new Error('种子 ' + seed + ' 第 ' + s.round + ' 轮不变量被破坏：' + inv[0]);
      if (s.phase === 'combat') { R.exec(s, { type: 'next' }); log.push({ type: 'next' }); }
    }
    return { s, o, log, bad, cmds, battles, anomalies };
  }
  T.aiGame = aiGame;

  T.suite('电脑船长', () => {
    T.test('两名电脑船长能把一局打完，且不发非法命令', () => {
      let rounds = 0;
      for (let i = 0; i < 6; i++) {
        const out = aiGame('ai2-' + i, ['steady', 'rush']);
        T.eq(out.s.phase, 'over', '应当分出胜负'); T.eq(out.bad, 0, '不应有被拒绝的命令');
        T.ok(out.s.players.every((p) => p.place >= 1), '都有名次'); rounds += out.s.round;
      }
      return '双人对局 6 局，平均 ' + (rounds / 6).toFixed(1) + ' 轮';
    });
    T.test('同一种子下决策完全一致', () => {
      const a = aiGame('same', ['steady', 'rush', 'focus', 'steady']), b = aiGame('same', ['steady', 'rush', 'focus', 'steady']);
      T.eq(JSON.stringify(a.log), JSON.stringify(b.log)); T.eq(R.digest(a.s), R.digest(b.s));
      const c = aiGame('other', ['steady', 'rush', 'focus', 'steady']);
      T.ok(JSON.stringify(c.log) !== JSON.stringify(a.log), '换种子应当不同');
    });
    T.test('电脑船长的命令日志可原样回放', () => {
      const a = aiGame('replay-ai', ['focus', 'rush', 'steady']);
      const s = R.create(a.o); let fail = 0;
      a.log.forEach((c) => { if (!R.exec(s, c).ok) fail++; });
      T.eq(fail, 0); T.eq(R.digest(s), R.digest(a.s));
    });
    T.test('三种风格都会升级船坞并凑出满甲板', () => {
      ['steady', 'rush', 'focus'].forEach((pf) => {
        const s = R.create({ seed: 'grow-' + pf, players: [{ name: 'A', ai: pf }, { name: 'B', ai: pf }] });
        R.exec(s, { type: 'start' });
        for (let r = 0; r < 9 && s.phase !== 'over'; r++) { STD.Bots.playAll(s, (c) => R.exec(s, c), -1); s.players.forEach((p) => { p.hp = 28; }); R.exec(s, { type: 'sail' }); if (s.phase === 'combat') R.exec(s, { type: 'next' }); }
        s.players.forEach((p) => { T.ok(p.tier >= 3, pf + ' 第 9 轮应至少三级船坞，实际 ' + p.tier); T.ok(p.deck.filter(Boolean).length >= 5, pf + ' 甲板应接近满员，实际 ' + p.deck.filter(Boolean).length); });
      });
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
