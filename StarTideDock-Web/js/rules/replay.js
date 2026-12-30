/* 记录与回放：规则版本、种子、命令、事件序号、状态摘要。相同输入回放应逐事件一致。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const evDigest = (events) => STD.Combat.fnv(JSON.stringify(events));

  /* 开一局并记录之后的每条命令 */
  function record(opt) {
    const state = STD.Rules.create(opt);
    const log = { v: STD.Rules.VERSION, opt: STD.clone(opt), cmds: [], steps: [] };
    return {
      state, log,
      exec(cmd) {
        const r = STD.Rules.exec(state, cmd);
        log.cmds.push(STD.clone(cmd));
        /* 状态摘要较贵：只在轮次边界与每 32 条命令处取一次，事件摘要每步都取 */
        const heavy = cmd && (cmd.type === 'sail' || cmd.type === 'next' || cmd.type === 'start') || log.cmds.length % 32 === 0;
        log.steps.push({ ok: r.ok, seq: state.cmdSeq, ev: state.evSeq, evd: r.ok ? evDigest(r.events) : null, sd: heavy ? STD.Rules.digest(state) : null });
        return r;
      }
    };
  }
  /* 按日志重放，返回每步摘要与首个分歧位置（-1 表示完全一致） */
  function run(log) {
    const rec = record(log.opt);
    let diverge = -1;
    log.cmds.forEach((c, i) => {
      rec.exec(c);
      const a = rec.log.steps[i], b = log.steps[i];
      if (diverge < 0 && b && (a.ok !== b.ok || a.evd !== b.evd || a.sd !== b.sd || a.ev !== b.ev)) diverge = i;
    });
    return { state: rec.state, steps: rec.log.steps, diverge, versionMatch: log.v === STD.Rules.VERSION };
  }
  STD.Replay = { record, run, evDigest };
})(typeof window !== 'undefined' ? window : globalThis);
