/* 存档：带版本、序号与校验的双槽备份 + JSON 导出导入。
   不直接假设 localStorage 可用：启动时实测读写，失败则只在内存保留并提示手动导出。
   纯数据部分（pack / unpack / validate / pick）不碰浏览器对象，测试可在 Node 里跑。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const VERSION = 1, SLOTS = ['std.save.a', 'std.save.b'], STAGES = ['recruit', 'pending-sail', 'result', 'over'];
  const sum = (text) => STD.Combat.fnv(text) + '-' + text.length.toString(36);

  /* 包一层信封：版本、序号、时间、校验 */
  function pack(data, seq, time) {
    const body = JSON.stringify(data);
    return JSON.stringify({ app: 'StarTideDock', v: VERSION, seq, time: time || 0, sum: sum(body), body });
  }
  /* 结构与数值检查：任何一项不对都不接受 */
  function validate(d) {
    const R = STD.Rules, bad = (m) => ({ ok: false, reason: m });
    if (!d || typeof d !== 'object') return bad('内容不是存档');
    if (d.rules !== R.VERSION) return bad('规则版本不符（存档 ' + d.rules + '，当前 ' + R.VERSION + '）');
    if (STAGES.indexOf(d.stage) < 0) return bad('阶段字段无效');
    const G = d.G;
    if (!G || !Array.isArray(G.players) || G.players.length < 2 || G.players.length > 8) return bad('席位数据无效');
    if (!Number.isInteger(d.me) || !G.players[d.me]) return bad('玩家席位无效');
    if (!Number.isInteger(G.round) || G.round < 1 || G.round > R.CFG.ROUND_CAP) return bad('轮次无效');
    if (['recruit', 'combat', 'over'].indexOf(G.phase) < 0) return bad('对局阶段无效');
    if (!G.pool || !G.rng || typeof G.seed !== 'string') return bad('缺少库存或随机数状态');
    for (let i = 0; i < G.players.length; i++) {
      const p = G.players[i];
      if (!p || p.id !== i || !Array.isArray(p.deck) || !Array.isArray(p.bench) || !Array.isArray(p.shop)) return bad('第 ' + (i + 1) + ' 席数据无效');
      if (!Number.isInteger(p.gold) || p.gold < 0 || p.gold > 99) return bad('金币数值无效');
      if (!Number.isInteger(p.hp) || p.hp > 60) return bad('耐久数值无效');
      if (!Number.isInteger(p.tier) || p.tier < 1 || p.tier > R.CFG.MAX_TIER) return bad('船坞等级无效');
      if (p.hero && !(STD.HEROES && STD.HEROES[p.hero])) return bad('未知船长');
      if (p.route && !(STD.Routes && STD.Routes.DEFS[p.route])) return bad('未知航线');
      const all = p.deck.concat(p.bench, p.shop);
      for (let k = 0; k < all.length; k++) { const u = all[k]; if (u && (!STD.CREW[u.crew] || !Number.isInteger(u.atk) || !Number.isInteger(u.hp) || u.atk < 0 || u.hp < 1 || u.atk > 999 || u.hp > 999)) return bad('船员数据无效'); }
    }
    const inv = R.check(G);
    if (inv.length) return bad('库存或槽位不一致：' + inv[0]);
    if (d.digest && d.digest !== R.digest(G)) return bad('状态摘要不符');
    const okStage = (d.stage === 'recruit' || d.stage === 'pending-sail') ? G.phase === 'recruit' : d.stage === 'result' ? G.phase === 'combat' : G.phase === 'over';
    if (!okStage) return bad('阶段与对局状态不一致');
    return { ok: true };
  }
  function unpack(text) {
    let env;
    try { env = JSON.parse(text); } catch (e) { return { ok: false, reason: '不是有效的 JSON' }; }
    if (!env || env.app !== 'StarTideDock' || typeof env.body !== 'string') return { ok: false, reason: '不是星潮船坞的存档' };
    if (env.v !== VERSION) return { ok: false, reason: '存档格式版本不符（' + env.v + '）' };
    if (env.sum !== sum(env.body)) return { ok: false, reason: '校验不通过，文件可能损坏或被改动' };
    let data;
    try { data = JSON.parse(env.body); } catch (e) { return { ok: false, reason: '存档内容损坏' }; }
    const v = validate(data);
    if (!v.ok) return { ok: false, reason: v.reason };
    return { ok: true, data, seq: env.seq | 0, time: env.time || 0 };
  }
  /* 两个槽里选序号最新且有效的；较新的那份坏了就退回另一份 */
  function pick(texts) {
    const recs = texts.map((t, i) => (t ? Object.assign(unpack(t), { slot: i, present: true }) : { ok: false, present: false, slot: i }));
    const good = recs.filter((r) => r.ok).sort((a, b) => b.seq - a.seq);
    const broken = recs.filter((r) => r.present && !r.ok);
    return { rec: good[0] || null, fellBack: !!good[0] && broken.length > 0, broken: broken.map((r) => r.reason), maxSeq: recs.reduce((m, r) => Math.max(m, r.ok ? r.seq : 0), 0) };
  }

  const Save = {
    VERSION, SLOTS, pack, unpack, validate, pick,
    available: false, seq: 0, lastError: null, mem: [null, null], writes: 0,
    /* 实测读写能力 */
    probe() {
      try {
        const ls = g.localStorage, k = 'std.probe', v = String(Date.now());
        ls.setItem(k, v); const back = ls.getItem(k); ls.removeItem(k);
        Save.available = back === v;
      } catch (e) { Save.available = false; }
      return Save.available;
    },
    read(i) { if (Save.available) { try { return g.localStorage.getItem(SLOTS[i]); } catch (e) { Save.available = false; } } return Save.mem[i]; },
    /* 交替写入两个槽。返回是否真正落盘 */
    write(data) {
      const seq = ++Save.seq, i = seq % 2, text = pack(data, seq, Date.now());
      Save.mem[i] = text; Save.writes++;
      if (!Save.available) return false;
      try { g.localStorage.setItem(SLOTS[i], text); if (g.localStorage.getItem(SLOTS[i]) !== text) throw new Error('回读不一致'); return true; }
      catch (e) { Save.available = false; Save.lastError = String(e && e.message); return false; }
    },
    latest() { const r = pick([Save.read(0), Save.read(1)]); Save.seq = Math.max(Save.seq, r.maxSeq); return r; },
    clear() { Save.mem = [null, null]; if (Save.available) { try { SLOTS.forEach((k) => g.localStorage.removeItem(k)); } catch (e) { /* 忽略 */ } } },
    exportText(data) { return pack(data, Save.seq, Date.now()); },
    /* 触发浏览器下载一个 JSON 文件 */
    download(name, text) {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.href = url; a.download = name; document.body.appendChild(a); a.click();
      setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
    }
  };
  STD.Save = Save;
})(typeof window !== 'undefined' ? window : globalThis);
