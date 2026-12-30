/* 验收脚本共用：用 Playwright 通过 file:// 打开页面，并以真实的指针事件操作。 */
const { chromium } = require('playwright');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const FRAME = 1000 / 60;

async function launch() { return chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); }

/* 打开一个页面。log 收集控制台错误、页面异常与任何非 file:// 请求 */
async function open(b, w, h, opt) {
  opt = opt || {};
  const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h } }, opt.context || {}));
  const p = await ctx.newPage(), log = opt.log || [];
  p.on('console', (m) => { if (m.type() === 'error') log.push(w + 'x' + h + ' ' + m.text()); });
  p.on('pageerror', (e) => log.push(w + 'x' + h + ' pageerror ' + e.message));
  p.on('request', (r) => { if (!r.url().startsWith('file://')) log.push('外部请求 ' + r.url()); });
  await p.goto('file://' + path.join(root, opt.page || 'index.html') + (opt.query || ''));
  if (!opt.noReady) await p.waitForFunction(() => document.body.classList.contains('ready'));
  const o = { ctx, p, k: w / 1920, log, w, h };
  return Object.assign(o, tools(o));
}

function tools(o) {
  const p = o.p, k = o.k;
  const T = {
    move: (x, y, steps) => p.mouse.move(x * k, y * k, { steps: steps || 1 }),
    down: () => p.mouse.down(), up: () => p.mouse.up(),
    /* 按下并拖到目标上方，不松手 */
    drag: async (x1, y1, x2, y2) => { await p.mouse.move(x1 * k, y1 * k); await p.mouse.down(); await p.mouse.move(((x1 + x2) / 2) * k, ((y1 + y2) / 2) * k, { steps: 5 }); await p.mouse.move(x2 * k, y2 * k, { steps: 5 }); },
    /* 每帧之间让出若干次微任务，使 await 链（演出脚本）与实时运行时一样逐帧推进 */
    step: (n) => p.evaluate(async ([n, f]) => { for (let i = 0; i < n; i++) { STD.Stage.step(f); for (let k = 0; k < 12; k++) await null; } }, [n, FRAME]),
    wait: (ms) => p.waitForTimeout(ms),
    manual: (on) => p.evaluate((on) => STD.Stage.setManual(on), on !== false),
    state: () => p.evaluate(() => { const s = STD.debug.state(); const m = (u) => (u ? { crew: u.crew, atk: u.atk, hp: u.hp, elite: u.elite } : null); return { gold: s.gold, hp: s.hp, tier: s.tier, upCost: s.upCost, frozen: s.frozen, round: s.round, phase: s.phase, shop: s.shop.map(m), deck: s.deck.map(m), bench: s.bench.map(m) }; }),
    game: () => p.evaluate(() => STD.debug.game()),
    pos: (zone, idx) => p.evaluate(([z, i]) => { const n = STD.debug.state().shop.length, q = STD.Layout.slot(z, i, n); return { x: q.x, y: q.y - 70 * q.s }; }, [zone, idx]),
    /* 推进：手动步进时走帧，否则等待真实时间 */
    settle: async (frames) => { if (o.isManual) await T.step(frames || 14); else await T.wait((frames || 14) * FRAME + 40); },
    dragDrop: async (from, to) => { const a = await T.pos(from.zone, from.idx), b = to.x != null ? to : await T.pos(to.zone, to.idx); await T.drag(a.x, a.y, b.x, b.y); await T.up(); await T.settle(); },
    buy: async (shopIdx, benchIdx) => T.dragDrop({ zone: 'shop', idx: shopIdx }, { zone: 'bench', idx: benchIdx }),
    sell: async (zone, idx) => T.dragDrop({ zone, idx }, { x: 200, y: 520 }),
    click: async (sel) => { await p.click(sel); await T.settle(6); },
    /* 简单的陪练打法：能买就买，甲板有空位就登舰；舱满就卖掉最弱的 */
    autoRecruit: async (limit) => {
      for (let n = 0; n < (limit || 6); n++) {
        const s = await T.state();
        const i = s.shop.findIndex(Boolean);
        if (s.gold < 3 || i < 0) break;
        let bi = s.bench.indexOf(null);
        if (bi < 0) { await T.sell('bench', 0); bi = 0; }
        await T.buy(i, bi);
        const s2 = await T.state(), di = s2.deck.indexOf(null), b2 = s2.bench.findIndex(Boolean);
        if (di >= 0 && b2 >= 0) await T.dragDrop({ zone: 'bench', idx: b2 }, { zone: 'deck', idx: di });
      }
    },
    /* 出航并等到本轮演出结束。onFrame(tags) 可在手动步进时逐帧抓拍 */
    sail: async (onFrame) => {
      await p.click('#btn-battle');
      if (o.isManual) {
        for (let g = 0; g < 9000; g++) {
          await T.step(onFrame ? 1 : 6);
          const st = await p.evaluate(() => ({ stage: STD.Game.stage, busy: STD.Director.busy, tags: STD.Director.log.map((l) => l.tag) }));
          if (onFrame) await onFrame(st.tags);
          if (st.stage !== 'battle' && !st.busy) break;
        }
        await T.step(20);
      } else await p.waitForFunction(() => STD.Game.stage !== 'battle' && !STD.Director.busy, null, { timeout: 120000 });
      return T.game();
    },
    next: async () => {
      await p.click('#btn-battle');
      if (o.isManual) { for (let g = 0; g < 400; g++) { await T.step(4); if (await p.evaluate(() => STD.Game.stage === 'recruit' && !STD.Director.busy)) break; } await T.step(24); }
      else { await p.waitForFunction(() => STD.Game.stage === 'recruit' && !STD.Director.busy, null, { timeout: 20000 }); await T.wait(450); }
    },
    setManual: async (on) => { o.isManual = on !== false; await T.manual(on); }
  };
  return T;
}
/* 给一个已经打开的页面装上同一套工具 */
function attach(o) { return Object.assign(o, tools(o)); }
module.exports = { launch, open, attach, root, FRAME };
