/* 全屏页面：标题页、选择船长、战报、最终排名。全部是 DOM，按钮通过 data-act 把意图交给调用方。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const TIER = ['', '一级', '二级', '三级', '四级', '五级'];
  let handler = null, current = null;

  const Screens = {
    get current() { return current; },
    init() {
      $('screen').addEventListener('click', (e) => {
        const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
        STD.Audio.unlock(); STD.Audio.play('select');
        if (handler) handler(el.dataset.act, el.dataset.arg, el);
      });
      $('screen').addEventListener('pointerdown', () => STD.Audio.unlock());
      g.addEventListener('keydown', (e) => { if (e.key === 'Escape' && current === 'report') { e.stopPropagation(); if (handler) handler('close'); } }, true);
    },
    show(name, html, onAct, clear) {
      current = name; handler = onAct;
      $('screen').innerHTML = html; $('screen').setAttribute('aria-label', { title: '标题页', captain: '选择船长', report: '战报', final: '最终排名' }[name] || name);
      $('overlay').classList.toggle('clear', !!clear); $('overlay').hidden = false; Screens.lock(true);
      document.body.classList.toggle('at-title', name === 'title' || name === 'captain');
      const f = $('screen').querySelector('[data-focus]') || $('screen').querySelector('button'); if (f) f.focus();
    },
    /* 弹出全屏页时，下面的界面不接受键盘焦点 */
    lock(on) { Array.prototype.forEach.call($('ui').children, (el) => { if (el.id !== 'overlay' && el.id !== 'settings' && el.id !== 'toast' && el.id !== 'live') el.inert = !!on; }); },
    hide() { current = null; handler = null; Screens.lock(false); $('overlay').hidden = true; $('screen').innerHTML = ''; document.body.classList.remove('at-title'); },

    title(o, onAct) {
      let h = '<div class="title"><h1>星潮船坞</h1><p class="sub">夜航浮空修船厂 · 单机八人自走棋</p><div class="menu">';
      h += '<button class="btn primary" data-act="new" data-focus><span class="ico ico-sail" aria-hidden="true"></span>新航程</button>';
      h += '<button class="btn" data-act="continue"' + (o.resume ? '' : ' disabled') + '>继续航程<small>' + (o.resume ? esc(o.resume) : '没有可用存档') + '</small></button>';
      h += '<button class="btn" data-act="demo"' + (o.demo ? '' : ' disabled') + '>载入演示存档<small>' + (o.demo ? '中盘局面' : '未随包提供') + '</small></button>';
      h += '<button class="btn" data-act="import">导入存档<small>选择 JSON 文件</small></button>';
      h += '<button class="btn" data-act="settings">设置<small>音量 · 动态 · 倒计时</small></button>';
      h += '</div><p class="foot' + (o.storage ? '' : ' warn') + '">' + (o.storage ? '自动存档可用：每次招募操作后保存在本机浏览器。' : '⚠ 这个浏览器不允许本地存储：可以照常游玩，但关闭页面会丢失进度。请在「设置」里用「导出存档」手动保存。') + (o.note ? '<br>' + esc(o.note) : '') + '</p></div>';
      Screens.show('title', h, onAct, true);
    },

    captain(o, onAct) {
      let h = '<div class="panel"><h2>选择船长</h2><div class="caps">';
      o.offers.forEach((id, i) => {
        const c = STD.HEROES[id];
        h += '<button class="cap" data-act="pick" data-arg="' + id + '" aria-pressed="' + (o.picked === id ? 'true' : 'false') + '"' + (i === 0 ? ' data-focus' : '') + '><img src="' + c.art + '" alt=""><b>' + esc(c.name) + '</b><small>' + esc(c.title) + '</small><p>' + esc(c.text) + '</p><p class="why">' + esc(c.why) + '</p></button>';
      });
      h += '</div><button class="toggle" data-act="routes" role="switch" aria-checked="' + (o.routes ? 'true' : 'false') + '"><span class="knob" aria-hidden="true"></span><b>潮汐航线：' + (o.routes ? '开' : '关') + '</b><span>第 3 轮起每 3 轮公开三条航线，每人选一条，按甲板号位照顾船员，持续三场。关闭则是基础规则。</span></button>';
      h += '<div class="row-btns"><span class="grow">三选一。七名电脑船长各自随机选择，可能与你相同。种子 ' + esc(o.seed) + '</span>';
      h += '<button class="btn" data-act="back">返回</button><button class="btn primary" data-act="go"' + (o.picked ? '' : ' disabled') + '><span class="ico ico-sail" aria-hidden="true"></span>启航</button></div></div>';
      Screens.show('captain', h, onAct, false);
    },

    /* r 为 STD.Report.build 的结果；others 为同轮其他对局的一行摘要 */
    report(o, onAct) {
      const r = o.report, word = { win: '我方胜出', loss: '我方落败', draw: '双方平手' }[r.result];
      let h = '<div class="panel report"><div class="head"><b class="' + r.result + '">' + word + '</b><span>第 ' + o.round + ' 轮 · 对手 ' + esc(r.names[1]) + ' · 共 ' + r.attacks + ' 次冲撞 · ' + (r.first === 'me' ? '我方先攻' : '对方先攻') + '</span></div><div class="facts">';
      if (r.parts) {
        const who = r.result === 'win' ? '对方' : '我方';
        h += '<div><b>耐久损失构成</b>' + who + '船体 −' + r.damage + ' = 胜方船坞 ' + r.parts.tier + ' 级' + r.parts.units.map((u) => ' + ' + esc(u.name) + ' ' + u.tier).join('') + (r.cappedDamage ? '（合计 ' + r.partsSum + '，单场上限 12）' : '') + '</div>';
      } else h += '<div><b>耐久损失构成</b>平手，双方都不掉耐久</div>';
      h += '<div><b>关键击倒</b>' + (r.keyKill ? '第 ' + r.keyKill.n + ' 次冲撞' + (r.keyKill.fx ? '后的连锁里' : '') + '，' + esc(r.keyKill.by) + ' 击倒了 ' + esc(r.keyKill.victim) : '本场没有击倒') + '</div>';
      h += '<div><b>陶甲吸收</b>我方挡下 ' + r.blocked.mine + ' 点（' + r.shields.mine + ' 次）· 对方挡下 ' + r.blocked.foe + ' 点（' + r.shields.foe + ' 次）</div>';
      h += '<div><b>输出最高</b>我方 ' + (r.best.mine ? esc(r.best.mine.name) + ' ' + r.best.mine.dealt + ' 点' : '无') + ' · 对方 ' + (r.best.foe ? esc(r.best.foe.name) + ' ' + r.best.foe.dealt + ' 点' : '无') + '</div>';
      if (r.routes && (r.routes.mine || r.routes.foe)) {
        const one = (x) => (x ? x.name + '：' + x.text : '没有航线');
        h += '<div><b>潮汐航线</b>我方 ' + esc(one(r.routes.mine)) + ' · 对方 ' + esc(one(r.routes.foe)) + '</div>';
      }
      h += '</div><div class="log" tabindex="0" aria-label="逐次结算">' + r.lines.map((l) => '<p class="' + l.kind + '">' + esc(l.text) + '</p>').join('') + '</div>';
      if (o.others && o.others.length) h += '<p class="others">同轮其他对局：' + o.others.map(esc).join('；') + '</p>';
      h += '<div class="row-btns"><span class="grow">战果摘要 ' + esc(r.digest || '') + (r.anomaly ? ' · 异常：' + esc(r.anomaly) : '') + '</span><button class="btn primary" data-act="close" data-focus>关闭</button></div></div>';
      Screens.show('report', h, onAct, false);
    },

    final(o, onAct) {
      const G = o.G;
      let h = '<div class="panel final"><h2>航程结束 · 你获得第 ' + G.players[o.me].place + ' 名</h2><ol>';
      G.ranking.forEach((id) => {
        const p = G.players[id], c = p.hero && STD.HEROES[p.hero];
        h += '<li class="' + (id === o.me ? 'me' : '') + '"><span class="pl">' + p.place + '</span>' + (c ? '<img src="' + c.art + '" alt="">' : '') + '<span class="nm">' + esc(p.name) + '<small>' + (c ? esc(c.name) : '') + ' · ' + TIER[p.tier] + '船坞</small></span><span class="rec">' + p.wins + ' 胜 ' + p.losses + ' 负' + (p.draws ? ' ' + p.draws + ' 平' : '') + (p.elimRound ? ' · 第 ' + p.elimRound + ' 轮出局' : ' · 存活到第 ' + G.round + ' 轮') + '</span></li>';
      });
      h += '</ol><div class="row-btns"><span class="grow">种子 ' + esc(G.seed) + ' · 共 ' + G.round + ' 轮</span><button class="btn" data-act="title">回到标题</button><button class="btn primary" data-act="again" data-focus><span class="ico ico-sail" aria-hidden="true"></span>再来一局</button></div></div>';
      Screens.show('final', h, onAct, false);
    }
  };
  STD.Screens = Screens;
})(window);
