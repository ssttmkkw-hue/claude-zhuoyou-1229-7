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
      $('btn-battle').addEventListener('click', () => Hud.handlers.battle && Hud.handlers.battle());
      $('btn-reset').addEventListener('click', () => Hud.handlers.reset && Hud.handlers.reset());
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
    toggleSettings(on) {
      const el = $('settings'); const show = on == null ? el.hidden : on;
      el.hidden = !show; if (show) $('vol-master').focus(); else $('btn-settings').focus();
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
    setPhase(text) { $('phase-text').textContent = text; },
    setBattle(on) {
      document.body.classList.toggle('battle', !!on);
      $('btn-battle').disabled = !!on;
    },
    setBattleLabel(text) { $('btn-battle').querySelector('.btn-text').textContent = text; },
    setEnemyLabel(name) { const el = $('lbl-enemy'); el.hidden = !name; if (name) el.textContent = '对方甲板 · ' + name; },
    renderRoute(html) { $('route-body').innerHTML = html; },
    tipHtml(t, hint) {
      const def = STD.CREW[t.crew], d = t.d, kws = [];
      if (d.guard) kws.push('guard'); if (d.shield) kws.push('shield');
      let h = '<h3>' + esc(def.name) + '<small>' + TIER[def.tier] + '船员</small></h3>';
      h += '<div class="stats"><span><span class="shape-atk"></span>' + d.atk + '<i>攻击</i></span><span><span class="shape-hp"></span>' + Math.max(0, d.hp) + '<i>船体</i></span></div>';
      kws.forEach((k) => { h += '<p class="kw"><b>' + STD.KEYWORDS[k].name + '</b>' + STD.KEYWORDS[k].text + '</p>'; });
      if (def.text) h += '<p class="kw">' + esc(def.text) + '</p>';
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
        const def = u && STD.CREW[u.crew];
        b.setAttribute('aria-label', w[4] + '：' + (u ? def.name + '，攻击 ' + u.atk + '，船体 ' + u.hp + (u.guard ? '，护卫' : '') + (u.shield ? '，陶甲' : '') : '空'));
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
    save() { STD.Store.set('settings', { reduced: Settings.reduced, vol: Settings.vol }); },
    setReduced(v) { Settings.reduced = !!v; Settings.apply(); Settings.save(); },
    setVol(k, v) { Settings.vol[k] = v; STD.Audio.setVol(k, v); Settings.save(); }
  };
  STD.Settings = Settings;
  STD.Hud = Hud;
})(window);
