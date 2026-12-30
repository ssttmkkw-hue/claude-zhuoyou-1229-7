/* DOM 界面：读数、按钮、提示框、无障碍槽位按钮。只显示状态、发送命令，不改规则数据。 */
(function (g) {
  'use strict';
  const STD = g.STD, L = STD.Layout;
  const $ = (id) => document.getElementById(id);
  const TIER = ['', '一级', '二级', '三级', '四级', '五级'];
  let toastTimer = 0, pulseTimer = 0;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const Hud = {
    handlers: {},
    init(handlers) {
      Hud.handlers = handlers || {};
      const on = (id, k) => $(id).addEventListener('click', () => Hud.handlers[k] && Hud.handlers[k]());
      on('btn-battle', 'battle'); on('btn-reset', 'reset'); on('btn-refresh', 'refresh'); on('btn-freeze', 'freeze'); on('btn-upgrade', 'upgrade');
      /* 升级费用说明：悬停或聚焦时显示 */
      const up = $('btn-upgrade'), note = () => Hud.showNote(Hud.upNote || '', 372, 2000), hide = () => Hud.hideTip();
      up.addEventListener('pointerenter', note); up.addEventListener('focus', note); up.addEventListener('pointerleave', hide); up.addEventListener('blur', hide);
      $('btn-settings').addEventListener('click', () => Hud.toggleSettings());
      $('btn-settings-close').addEventListener('click', () => Hud.toggleSettings(false));
      /* 按下即反馈：不等 click */
      document.querySelectorAll('#ui .btn').forEach((b) => {
        b.addEventListener('pointerdown', () => { b.classList.add('pressed'); STD.Audio.unlock(); });
        ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((ev) => b.addEventListener(ev, () => b.classList.remove('pressed')));
      });
      const S = STD.Settings;
      [['vol-master', 'master'], ['vol-sfx', 'sfx'], ['vol-amb', 'amb']].forEach((p) => {
        const el = $(p[0]); el.value = Math.round(S.vol[p[1]] * 100);
        el.addEventListener('input', () => { STD.Audio.unlock(); S.setVol(p[1], el.value / 100); if (p[1] !== 'amb') STD.Audio.play('select'); });
      });
      const red = $('opt-reduced'); red.checked = S.reduced;
      red.addEventListener('change', () => S.setReduced(red.checked));
      $('settings-note').textContent = S.persistent ? '设置已保存在本机浏览器。' : '当前浏览器不允许本地存储，设置仅本次有效。';
      STD.bus.on('pause', (p) => { $('pause').hidden = !p; });
    },
    toggleSettings(on, quiet) {
      const el = $('settings'); const show = on == null ? el.hidden : on;
      el.hidden = !show; if (show) $('vol-master').focus(); else if (!quiet) { const b = document.querySelector('#screen [data-act="settings"]') || $('btn-settings'); b.focus(); }
    },
    setGold(n, pulse) {
      const el = $('gold-num'); el.textContent = n; $('gold').setAttribute('aria-label', '金币 ' + n);
      if (pulse) { el.classList.add('pulse'); clearTimeout(pulseTimer); pulseTimer = setTimeout(() => el.classList.remove('pulse'), 160); }
    },
    /* 拖动时预览花费：「→ 7」；不可行时变红 */
    previewGold(n, bad) {
      const el = $('gold-next');
      if (n == null) { el.hidden = true; return; }
      el.hidden = false; el.textContent = '→ ' + n; el.classList.toggle('bad', !!bad);
    },
    setHull(n, pulse) {
      const el = $('hull-num'); el.textContent = Math.max(0, n); $('hull').setAttribute('aria-label', '船体耐久 ' + Math.max(0, n));
      $('hull').classList.toggle('low', n <= 8);
      if (pulse) { el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 260); }
    },
    setPhase(text) { $('phase-text').textContent = text; },
    setBattle(on) { document.body.classList.toggle('battle', !!on); },
    setPrimary(text, enabled) { $('btn-battle').querySelector('.btn-text').textContent = text; $('btn-battle').disabled = !enabled; },
    setSecondary(text) { const b = $('btn-reset'); b.hidden = !text; if (text) b.textContent = text; },
    /* 升降机下方的三个按钮：刷新、冻结、升级 */
    setShopCtl(o) {
      const rf = $('btn-refresh'), fz = $('btn-freeze'), up = $('btn-upgrade');
      rf.disabled = !o.on || o.gold < o.refreshCost; rf.querySelector('b').textContent = o.refreshCost; rf.classList.toggle('free', o.refreshCost === 0); rf.title = o.refreshCost === 0 ? '本轮第一次刷新免费' : '';
      fz.disabled = !o.on; fz.setAttribute('aria-pressed', o.frozen ? 'true' : 'false'); fz.classList.toggle('on', !!o.frozen);
      fz.querySelector('.btn-text').textContent = o.frozen ? '已冻结' : '冻结';
      const max = o.tier >= o.maxTier;
      up.disabled = !o.on || max || o.gold < o.upCost;
      up.querySelector('.btn-text').innerHTML = max ? '船坞已满级' : '升到 ' + (o.tier + 1) + ' 级 · <b>' + o.upCost + '</b> 金';
      $('lbl-shop').textContent = '升降机 · ' + TIER[o.tier] + '船坞';
      Hud.upNote = max ? '<p class="kw">船坞已是最高的五级。</p>'
        : '<h3>升级船坞<small>' + TIER[o.tier] + ' → ' + TIER[o.tier + 1] + '</small></h3><p class="kw">现价 <b>' + o.upCost + '</b> 金（基础 ' + o.upBase + ' 金）。每过一轮没升级就便宜 1 金，最低 1 金；升级后重新按下一档基础价计算。</p><p class="kw">升级后，<b>下一次补货</b>（刷新或新一轮）起出现更高级的船员，升降位数为 ' + o.nextSlots + '。</p>'
          + (o.gold < o.upCost ? '<p class="act bad">还差 ' + (o.upCost - o.gold) + ' 金</p>' : '');
    },
    showNote(html, x, y) {
      if (!html) return;
      const el = $('tip'); el.innerHTML = html; el.hidden = false;
      el.style.left = x + 'px'; el.style.top = STD.clamp(y - el.offsetHeight / 2, 100, L.H - el.offsetHeight - 20) + 'px';
    },
    setEnemyLabel(name) { const el = $('lbl-enemy'); el.hidden = !name; if (name) el.textContent = '对方甲板 · ' + name; },
    renderRoute(html) { $('route-body').innerHTML = html; },
    tipHtml(t, hint) {
      const def = STD.defOf(t.crew), d = t.d, kws = [];
      if (d.guard) kws.push('guard'); if (d.shield) kws.push('shield'); if (def.swift) kws.push('swift'); if (def.twin) kws.push('twin');
      let h = '<h3>' + esc(def.name) + '<small>' + (d.elite ? '精英 · ' : '') + (def.token ? '召唤物' : TIER[def.tier] + '船员' + (STD.KITS[def.kit] && def.kit !== 'common' ? ' · ' + STD.KITS[def.kit] : '')) + '</small></h3>';
      h += '<div class="stats"><span><span class="shape-atk"></span>' + d.atk + '<i>攻击</i></span><span><span class="shape-hp"></span>' + Math.max(0, d.hp) + '<i>船体</i></span></div>';
      kws.forEach((k) => { h += '<p class="kw"><b>' + STD.KEYWORDS[k].name + '</b>' + STD.KEYWORDS[k].text + '</p>'; });
      if (def.text) h += '<p class="kw">' + esc(def.text) + (d.elite ? '<i>（精英：数值翻倍）</i>' : '') + '</p>';
      if (def.role) h += '<p class="role"><b>定位</b>' + esc(def.role) + '</p>';
      if (def.counter) h += '<p class="role"><b>克制</b>' + esc(def.counter) + '</p>';
      h += '<p class="line">' + esc(def.line || '') + '</p>';
      if (hint) h += '<p class="act">' + esc(hint) + '</p>';
      return h;
    },
    /* 详情放在立牌旁侧，不盖住立牌本身与金币读数 */
    showTip(t, pos, hint, side) {
      const el = $('tip');
      el.innerHTML = Hud.tipHtml(t, hint); el.hidden = false;
      el.style.left = el.style.top = el.style.bottom = el.style.right = '';
      const w = 380, h = el.offsetHeight;
      if (t.zone === 'shop') { el.style.left = '372px'; el.style.top = STD.clamp(pos.y - 150 * pos.s - 10, 100, L.H - h - 20) + 'px'; }
      else if (side) {
        const left = pos.x + 96 + w > 1560 ? pos.x - 96 - w : pos.x + 96;
        el.style.left = left + 'px'; el.style.top = STD.clamp(pos.y - 170, 100, L.H - h - 20) + 'px';
      } else {
        el.style.left = STD.clamp(pos.x - w / 2, 372, 1560 - w) + 'px';
        el.style.top = Math.max(96, pos.y - 150 * pos.s - 34 - h) + 'px';
      }
    },
    hideTip() { $('tip').hidden = true; },
    toast(reason, x, y) {
      const el = $('toast'); el.textContent = reason; el.hidden = false;
      el.style.left = STD.clamp(x - 150, 20, L.W - 560) + 'px'; el.style.top = STD.clamp(y - 110, 96, L.H - 80) + 'px';
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 1700);
      Hud.announce(reason);
    },
    hideToast() { clearTimeout(toastTimer); $('toast').hidden = true; },
    dragTag(text, x, y, bad) {
      const el = $('drag-tag'); el.hidden = false; el.textContent = text; el.classList.toggle('bad', !!bad);
      el.style.left = STD.clamp(x + 70, 10, L.W - 420) + 'px'; el.style.top = STD.clamp(y - 150, 96, L.H - 60) + 'px';
    },
    hideDragTag() { $('drag-tag').hidden = true; },
    banner(title, sub) { $('banner-title').textContent = title; $('banner-sub').textContent = sub || ''; $('banner').hidden = false; Hud.announce(title + '。' + (sub || '')); },
    hideBanner() { $('banner').hidden = true; },
    announce(t) { const el = $('live'); el.textContent = ''; el.textContent = t; },
    /* 键盘与读屏用的槽位按钮，与画面槽位一一对应 */
    updateSlots(state) {
      const box = $('slots'), want = [];
      const n = state.shop.length;
      state.shop.forEach((u, i) => want.push(['shop', i, u, L.shopSlot(i, n), '升降机 ' + (i + 1) + ' 号位']));
      state.deck.forEach((u, i) => want.push(['deck', i, u, L.deckSlot(i), '甲板 ' + (i + 1) + ' 号位']));
      state.bench.forEach((u, i) => want.push(['bench', i, u, L.benchSlot(i), '候场舱 ' + (i + 1) + ' 号位']));
      if (box.children.length !== want.length) {
        box.innerHTML = '';
        want.forEach((w) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'slot';
          b.addEventListener('click', () => Hud.handlers.slot && Hud.handlers.slot(b.dataset.zone, +b.dataset.idx));
          b.addEventListener('focus', () => Hud.handlers.slotFocus && Hud.handlers.slotFocus(b.dataset.zone, +b.dataset.idx));
          box.appendChild(b);
        });
      }
      want.forEach((w, i) => {
        const b = box.children[i], p = w[3], u = w[2];
        b.dataset.zone = w[0]; b.dataset.idx = w[1];
        b.style.left = (p.x - 68) + 'px'; b.style.top = (p.y - 150 * p.s - 6) + 'px'; b.style.width = '136px'; b.style.height = (150 * p.s + 52) + 'px';
        const def = u && STD.defOf(u.crew);
        b.setAttribute('aria-label', w[4] + '：' + (u ? (u.elite ? '精英' : '') + def.name + '，' + def.tier + ' 级，攻击 ' + u.atk + '，船体 ' + u.hp + (u.guard ? '，护卫' : '') + (u.shield ? '，陶甲' : '') + (def.text ? '。' + def.text : '') : '空'));
        b.disabled = state.phase !== 'recruit';
      });
    }
  };

  /* 设置：减少动态、三路音量 */
  const saved = STD.Store.get('settings', null);
  const mq = g.matchMedia ? g.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const Settings = {
    reduced: saved ? !!saved.reduced : !!(mq && mq.matches),
    vol: Object.assign({ master: 0.8, sfx: 0.9, amb: 0.5 }, saved && saved.vol),
    persistent: STD.Store.set('probe', 1),
    apply() {
      STD.Scene.S.reduced = Settings.reduced; STD.Fx.reduced = Settings.reduced;
      document.body.classList.toggle('reduced', Settings.reduced);
      ['master', 'sfx', 'amb'].forEach((k) => STD.Audio.setVol(k, Settings.vol[k]));
    },
    timer: !!(saved && saved.timer), speed: saved && saved.speed === 2 ? 2 : 1,
    save() { STD.Store.set('settings', { reduced: Settings.reduced, vol: Settings.vol, timer: Settings.timer, speed: Settings.speed }); },
    setReduced(v) { Settings.reduced = !!v; Settings.apply(); Settings.save(); },
    setVol(k, v) { Settings.vol[k] = v; STD.Audio.setVol(k, v); Settings.save(); }
  };
  STD.Settings = Settings;
  STD.Hud = Hud;
})(window);
