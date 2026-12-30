/* 录一段 60–90 秒、不剪辑的实机录像：node tools/record.js
   1920×1080，实时主循环，真实指针操作，一镜到底：
   标题页 → 新航程（打开潮汐航线）→ 选船长 → 第 1 轮招募、登舰、出航、交锋、结算
   → 回标题页 → 读入第 12 轮的中盘存档 → 航线三选一（逐张悬停看投影）→ 调整站位 → 出航 → 1 倍速转 2 倍速看完 → 战报 → 下一轮 → 再出航并中途跳过。
   产物：shots/step5/实机录像-未剪辑.mp4 与 shots/step5/record.json（时间线与时长）。
   录像本身会占用不少 CPU，录出来的帧率低于不录像时的实测值。 */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const D = require('./lib/drive');
const OUT = path.join(D.root, 'shots', 'step5'), vdir = path.join(OUT, '_video');
(async () => {
  fs.mkdirSync(vdir, { recursive: true });
  const b = await D.launch(), log = [], marks = [];
  const o = await D.open(b, 1920, 1080, { log, context: { recordVideo: { dir: vdir, size: { width: 1920, height: 1080 } } } });
  const p = o.p, t0 = Date.now(), el = () => (Date.now() - t0) / 1000, mark = (s) => { marks.push({ t: +el().toFixed(1), what: s }); console.log(el().toFixed(1).padStart(5) + ' 秒 ' + s); };
  const W = (ms) => p.waitForTimeout(ms);
  const pos = (zone, idx) => p.evaluate(([z, i]) => { const n = STD.debug.state().shop.length, q = STD.Layout.slot(z, i, n); return { x: q.x, y: q.y - 70 * q.s }; }, [zone, idx]);
  const glide = async (x, y, steps) => { await p.mouse.move(x, y, { steps: steps || 14 }); };
  const drag = async (a, c) => { const A = await pos(a[0], a[1]), C = await pos(c[0], c[1]); await glide(A.x, A.y, 12); await W(220); await p.mouse.down(); await p.mouse.move((A.x + C.x) / 2, (A.y + C.y) / 2 - 30, { steps: 16 }); await p.mouse.move(C.x, C.y, { steps: 16 }); await W(260); await p.mouse.up(); await W(420); };
  const tap = async (sel) => { const box = await p.locator(sel).first().boundingBox(); await glide(box.x + box.width / 2, box.y + box.height / 2, 12); await W(180); await p.mouse.down(); await W(60); await p.mouse.up(); };
  const battleOver = () => p.evaluate(() => STD.Game.stage !== 'battle' && !STD.Director.busy);

  mark('标题页'); await W(1600);
  await tap('[data-act="new"]'); await W(700); mark('选船长页');
  await tap('[data-act="routes"]'); await W(600);
  await tap('.cap:nth-child(2)'); await W(700);
  await tap('[data-act="go"]'); await W(1500); mark('第 1 轮招募');
  if (await p.evaluate(() => !document.getElementById('hint').hidden)) { await tap('#btn-hint-skip'); await W(400); }
  const s0 = await pos('shop', 0); await glide(s0.x, s0.y, 16); await W(1300);
  await drag(['shop', 0], ['bench', 0]); await drag(['bench', 0], ['deck', 0]); mark('招募并登舰');
  await tap('#btn-battle'); mark('第 1 轮出航');
  for (let i = 0; i < 80 && !(await battleOver()); i++) await W(250);
  await W(900); mark('第 1 轮结算');

  /* 回标题页，读入中盘存档 */
  await tap('#btn-settings'); await W(700); await tap('#btn-title'); await W(900); mark('回到标题页');
  const save = path.join(D.root, 'saves', 'midgame-3-round12.json');
  await p.setInputFiles('#file-import', { name: 'midgame-3-round12.json', mimeType: 'application/json', buffer: fs.readFileSync(save) });
  await p.waitForFunction(() => STD.Session.G && STD.Session.state.round === 12, null, { timeout: 10000 }); await W(1400); mark('读入第 12 轮中盘存档（航线三选一）');
  for (const id of ['tailwind', 'fog', 'backflow']) { const box = await p.locator('.tide-card.r-' + id).boundingBox(); await glide(box.x + box.width / 2, box.y + box.height / 2, 14); await W(1300); }
  await tap('.tide-card.r-tailwind'); await W(900); mark('选定顺风线');
  const d1 = await pos('deck', 1); await glide(d1.x, d1.y, 14); await W(1200);
  await drag(['deck', 4], ['deck', 0]); mark('调整站位');
  const sh = await pos('shop', 1); await glide(sh.x, sh.y, 14); await W(900);
  await tap('#btn-battle'); mark('第 12 轮出航');
  const tb = el(); let fast = false, skipped = false;
  for (let i = 0; i < 400 && !(await battleOver()); i++) {
    await W(250);
    if (!fast && el() - tb > 7) { fast = true; await tap('#btn-speed2'); mark('切到 2 倍速'); }
    if (!skipped && el() > 76) { skipped = true; await tap('#btn-skip'); mark('跳过余下演出'); }
  }
  await W(1000); mark('第 12 轮结算');
  await tap('#btn-reset'); await W(2600); mark('战报');
  await tap('[data-act="close"]'); await W(600);
  if (el() < 70) {
    await tap('#btn-battle'); await W(2200); mark('进入下一轮');
    await tap('#btn-battle'); mark('再次出航'); await W(5200);
    if (!(await battleOver())) { await tap('#btn-skip'); mark('中途跳过，直接看战果'); }
    await W(2400);
  }
  while (el() < 62) await W(300);
  mark('结束');
  const info = await p.evaluate(() => ({ game: STD.debug.game(), check: STD.debug.check().length }));
  const video = p.video(); await o.ctx.close(); const raw = await video.path();
  const mp4 = path.join(OUT, '实机录像-未剪辑.mp4');
  cp.execSync('ffmpeg -loglevel error -y -i "' + raw + '" -c:v libx264 -pix_fmt yuv420p -crf 25 -preset medium -movflags +faststart "' + mp4 + '"');
  const dur = +cp.execSync('ffprobe -v error -show_entries format=duration -of csv=p=0 "' + mp4 + '"').toString().trim();
  const fps = cp.execSync('ffprobe -v error -select_streams v:0 -show_entries stream=avg_frame_rate,width,height -of csv=p=0 "' + mp4 + '"').toString().trim();
  fs.rmSync(vdir, { recursive: true, force: true });
  fs.writeFileSync(path.join(OUT, 'record.json'), JSON.stringify({ file: path.relative(D.root, mp4), seconds: +dur.toFixed(1), stream: fps, bytes: fs.statSync(mp4).size, marks, console: log, end: info, at: new Date().toISOString() }, null, 1));
  console.log('录像 ' + path.relative(D.root, mp4) + '：' + dur.toFixed(1) + ' 秒，' + (fs.statSync(mp4).size / 1048576).toFixed(1) + ' MB，流 ' + fps + '；控制台错误与外部请求 ' + log.length + '；不变量问题 ' + info.check);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
