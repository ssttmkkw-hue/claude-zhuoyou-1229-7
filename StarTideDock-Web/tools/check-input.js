/* 输入替代路径走查：点击选中、键盘槽位、取消拖动、pointercancel、减少动态。
   用法：node tools/check-input.js   结果打印为 JSON，并写入 shots/<目录>/input.json（目录默认 step2）。 */
const path = require('path'), fs = require('fs');
const D = require('./lib/drive');
const dir = path.join(D.root, 'shots', process.argv[2] || 'step2');
(async () => {
  const b = await D.launch(), log = [], res = {};
  const o = await D.open(b, 1920, 1080, { query: '?scene=sample', log });
  const p = o.p, st = () => o.state();
  const click = async (x, y) => { await o.move(x, y); await p.mouse.down(); await p.mouse.up(); await o.wait(260); };
  const reset = async () => { await p.click('#btn-reset'); await o.wait(200); };

  /* 1 点击选中升降机船员，再点候场舱槽位 = 招募 */
  let a = await o.pos('shop', 0), t = await o.pos('bench', 3);
  await click(a.x, a.y);
  const sel1 = await p.evaluate(() => STD.Input.state().selected);
  await click(t.x, t.y + 40);
  let s = await st();
  res['点击选中后点候场舱招募'] = !!sel1 && s.gold === 7 && !!s.bench[3];
  /* 2 点击选中候场舱船员，再点甲板槽位 = 登舰 */
  a = await o.pos('bench', 3); t = await o.pos('deck', 1);
  await click(a.x, a.y); await click(t.x, t.y + 40);
  s = await st(); res['点击选中后点甲板登舰'] = !!s.deck[1] && !s.bench[3];
  /* 3 点击选中甲板船员，再点升降机 = 出售 */
  a = await o.pos('deck', 1); await click(a.x, a.y); await click(200, 520);
  s = await st(); res['点击选中后点升降机出售'] = !s.deck[1] && s.gold === 8;
  /* 4 点击选中后点无效处：报错并保持状态 */
  await reset();
  a = await o.pos('shop', 1); t = await o.pos('deck', 0);
  await click(a.x, a.y); await click(t.x, t.y + 40);
  s = await st();
  res['点击选中直接点甲板被拒并给出原因'] = s.gold === 10 && !s.deck[0] && await p.evaluate(() => !document.getElementById('toast').hidden && document.getElementById('toast').textContent.length > 3);
  await p.keyboard.press('Escape'); await o.wait(120);
  res['Esc 取消选中'] = await p.evaluate(() => STD.Input.state().selected === null);

  /* 5 键盘：聚焦槽位按钮后回车 */
  await reset();
  const key = async (zone, idx) => { await p.evaluate(([z, i]) => document.querySelector('.slot[data-zone="' + z + '"][data-idx="' + i + '"]').focus(), [zone, idx]); await p.keyboard.press('Enter'); await o.wait(260); };
  await key('shop', 2); await key('bench', 0);
  s = await st(); const k1 = s.gold === 7 && !!s.bench[0];
  await key('bench', 0); await key('deck', 2);
  s = await st(); res['键盘槽位按钮完成招募与登舰'] = k1 && !!s.deck[2];
  res['槽位按钮带读屏说明'] = await p.evaluate(() => /甲板 3 号位：.+攻击 \d+，船体 \d+/.test(document.querySelector('.slot[data-zone="deck"][data-idx="2"]').getAttribute('aria-label')));
  await p.evaluate(() => document.getElementById('btn-battle').focus());
  res['主按钮可聚焦'] = await p.evaluate(() => document.activeElement.id === 'btn-battle');

  /* 6 拖动途中按 Esc：回到原位，不扣金币 */
  await reset();
  a = await o.pos('shop', 0); t = await o.pos('bench', 2);
  await o.drag(a.x, a.y, t.x, t.y); await p.keyboard.press('Escape'); await o.wait(320); await o.up(); await o.wait(120);
  s = await st();
  const home = await p.evaluate(() => { const u = STD.debug.state().shop[0], tk = STD.Tokens.get(u.uid), q = STD.Layout.shopSlot(0, 3); return Math.abs(tk.x - q.x) < 1 && Math.abs(tk.y - q.y) < 1 && !STD.Input.state().dragging; });
  res['拖动途中 Esc 恢复原位'] = s.gold === 10 && !s.bench[2] && home;
  /* 7 pointercancel（系统打断拖动）：恢复原位 */
  a = await o.pos('shop', 1);
  await o.drag(a.x, a.y, t.x, t.y);
  await p.evaluate(() => document.getElementById('hit').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })));
  await o.wait(320); await o.up(); await o.wait(120);
  s = await st();
  res['pointercancel 恢复原位'] = s.gold === 10 && !s.bench[2] && await p.evaluate(() => { const u = STD.debug.state().shop[1], tk = STD.Tokens.get(u.uid), q = STD.Layout.shopSlot(1, 3); return Math.abs(tk.x - q.x) < 1 && Math.abs(tk.y - q.y) < 1 && !STD.Input.state().dragging; });
  /* 8 失焦暂停：表现时钟不走，恢复后不跳帧 */
  const t0 = await p.evaluate(() => { STD.Stage.setPaused(true); return STD.Stage.time; });
  await o.wait(600);
  const t1 = await p.evaluate(() => STD.Stage.time);
  await p.evaluate(() => STD.Stage.setPaused(false)); await o.wait(120);
  const t2 = await p.evaluate(() => STD.Stage.time);
  res['失焦暂停时表现时钟停住，恢复不跳帧'] = t1 === t0 && t2 - t1 < 300;

  /* 9 减少动态：开关生效，交锋时不震屏 */
  await reset();
  await p.click('#btn-settings'); await p.check('#opt-reduced'); await p.click('#btn-settings-close');
  await o.buy(0, 0); await o.dragDrop({ zone: 'bench', idx: 0 }, { zone: 'deck', idx: 0 });
  await p.click('#btn-battle');
  let maxShake = 0;
  for (let i = 0; i < 60; i++) { await o.wait(100); maxShake = Math.max(maxShake, await p.evaluate(() => Math.abs(STD.Fx.shakeOffset().x) + Math.abs(STD.Fx.shakeOffset().y))); if (await p.evaluate(() => STD.Game.stage !== 'battle')) break; }
  res['减少动态：开关写入场景与粒子，交锋全程零震屏'] = maxShake === 0 && await p.evaluate(() => STD.Scene.S.reduced && STD.Fx.reduced && document.body.classList.contains('reduced'));
  await p.click('#btn-settings'); await p.uncheck('#opt-reduced'); await p.click('#btn-settings-close');
  res['三路音量滑块存在且可调'] = await p.evaluate(() => { const el = document.getElementById('vol-sfx'); el.value = 30; el.dispatchEvent(new Event('input')); return Math.abs(STD.Audio.vol.sfx - 0.3) < 0.001; });

  await b.close();
  const out = { date: new Date().toISOString(), results: res, pass: Object.values(res).every(Boolean), console: log };
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'input.json'), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 1));
  process.exit(out.pass && !log.length ? 0 : 1);
})();
