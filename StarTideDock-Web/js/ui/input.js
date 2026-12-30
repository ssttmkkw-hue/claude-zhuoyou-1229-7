/* 输入：Pointer Events + 指针捕获的拖放，按画布实际显示区域换算坐标；
   另提供「点击选中，再点落点」与键盘槽位按钮两种替代操作。取消拖动时恢复原位。 */
(function (g) {
  'use strict';
  const STD = g.STD, L = STD.Layout, A = STD.Anim, E = STD.Ease;
  const Tokens = STD.Tokens, Hud = STD.Hud, Session = STD.Session, Director = STD.Director, Audio = STD.Audio;
  const DRAG_PX = 8;
  let hitEl, down = null, drag = null, hover = null, hoverTimer = 0, sel = null, lastKey = '', lastPt = { x: 0, y: 0 };

  const own = ['shop', 'deck', 'bench'];
  function canAct() { return STD.Game.canAct(); }
  function locate(t) {
    const s = Session.state;
    if (t.zone === 'shop') { for (let i = 0; i < s.shop.length; i++) if (s.shop[i] && s.shop[i].uid === t.uid) return { zone: 'shop', idx: i }; return null; }
    return STD.Board.find({ deck: s.deck, bench: s.bench }, t.uid);
  }
  function homeOf(loc) { return L.slot(loc.zone, loc.idx, Session.state.shop.length); }
  function cmdFor(from, to) { return { type: 'move', from, to }; }
  const COST = () => STD.Rules.CFG.BUY, SELL = () => STD.Rules.CFG.SELL + ((STD.HEROES && Session.state.me.hero && STD.HEROES[Session.state.me.hero].sellBonus) || 0);

  function setHover(t) {
    if (hover === t) return;
    clearTimeout(hoverTimer);
    if (hover) { A.tween(hover, { hv: 0 }, Director.T.hover, E.outQuad); Hud.hideTip(); }
    hover = t;
    hitEl.classList.toggle('grab', !!t && canAct() && own.indexOf(t.zone) >= 0);
    if (!t) return;
    A.tween(t, { hv: 1 }, Director.T.hover, E.outQuad);
    hoverTimer = setTimeout(() => {
      if (hover !== t || drag) return;
      const p = Tokens.screenPos(t.uid); if (!p) return;
      let hint = null;
      if (canAct()) hint = t.zone === 'shop' ? '拖到候场舱招募 · ' + COST() + ' 金' : t.zone === 'bench' ? '拖上甲板登舰；拖回升降机出售 +' + SELL() + ' 金' : t.zone === 'deck' ? '拖动调整登舰顺序；拖回升降机出售 +' + SELL() + ' 金' : null;
      Hud.showTip(t, p, hint, Director.busy || Session.state.phase !== 'recruit');
      Audio.play('hover');
    }, Director.T.hover);
  }

  /* 试算落点：标记可否、挤开相邻船员、预览花费 */
  function preview(from, uid, pt, crewName) {
    const target = L.zoneAt(pt.x, pt.y, Session.state.shop.length);
    const key = target ? target.zone + target.idx : '-';
    const isBuy = from.zone === 'shop', cost = COST(), isSell = !isBuy && !!target && target.zone === 'shop';
    if (key !== lastKey) {
      lastKey = key;
      /* 立牌随落点区域预先变到该区尺寸 */
      if (drag) A.tween(drag.t, { s: target ? L.slot(target.zone, target.idx, Session.state.shop.length).s : drag.home.s }, 120, E.outCubic);
      if (!target || (target.zone === from.zone && target.idx === from.idx) || (isBuy && target.zone === 'shop')) {
        Tokens.marks = []; Director.layout(Session.state, { preview: true, except: uid });
        Hud.previewGold(null);
        preview.res = null;
      } else {
        const r = Session.preview(cmdFor(from, target));
        preview.res = r;
        Tokens.marks = [{ zone: target.zone, idx: target.idx, kind: r.ok ? 'ok' : 'bad' }];
        Director.layout(r.ok ? r.state : Session.state, { preview: true, except: uid });
        if (isBuy || isSell) Hud.previewGold(r.ok ? r.state.gold : Session.state.gold, !r.ok); else Hud.previewGold(null);
      }
    }
    if (drag) {
      const r = preview.res;
      if (r && !r.ok) Hud.dragTag(r.reason, pt.x, pt.y, true);
      else if (isBuy) Hud.dragTag(r ? '招募 −' + cost + ' 金' : '拖入候场舱招募 · ' + cost + ' 金', pt.x, pt.y, false);
      else if (r && isSell) Hud.dragTag('出售 +' + SELL() + ' 金', pt.x, pt.y, false);
      else if (r) Hud.dragTag(target.zone === 'deck' ? '登舰 · 甲板 ' + (target.idx + 1) + ' 号位' : '回候场舱 ' + (target.idx + 1) + ' 号位', pt.x, pt.y, false);
      else Hud.hideDragTag();
    }
    return target;
  }
  function clearPreview() { lastKey = ''; preview.res = null; Tokens.marks = []; Hud.previewGold(null); Hud.hideDragTag(); }

  function startDrag(t, pt) {
    const from = locate(t); if (!from) return;
    deselect();
    const home = homeOf(from);
    drag = { t, from, home, offx: pt.x - t.x, offy: pt.y - t.y, lx: pt.x };
    Tokens.dragged = t.uid; Tokens.ghost = { crew: t.crew, x: home.x, y: home.y, s: home.s };
    t.free = true; A.killOf(t); t.pr = 0; t.hv = 0;
    A.tween(t, { sc: 1.1, lift: 26 }, 110, E.outCubic);
    setHover(null); Hud.hideTip(); hitEl.classList.add('grabbing');
    Audio.play('pick');
    lastKey = '';
  }
  function moveDrag(pt) {
    const t = drag.t;
    t.x = pt.x - drag.offx; t.y = pt.y - drag.offy;
    const vx = pt.x - drag.lx; drag.lx = pt.x;
    t.rot += (STD.clamp(vx * 0.018, -0.2, 0.2) - t.rot) * 0.35;
    preview(drag.from, t.uid, pt);
  }
  function finishDrag(uid) {
    const t = Tokens.get(uid);
    A.wait(Director.T.snap + 30).then(() => { if (Tokens.dragged === uid) Tokens.dragged = null; if (t) t.free = false; });
  }
  function endDrag(pt, cancelled) {
    const d = drag, t = d.t; drag = null;
    hitEl.classList.remove('grabbing');
    const target = cancelled ? null : L.zoneAt(pt.x, pt.y, Session.state.shop.length);
    clearPreview(); Tokens.ghost = null;
    const same = target && target.zone === d.from.zone && (target.idx === d.from.idx || d.from.zone === 'shop');
    if (!target || same) {
      /* 取消或放回原处：安静复位 */
      Director.layout(Session.state, { preview: true, except: t.uid });
      A.tween(t, { x: d.home.x, y: d.home.y, s: d.home.s, sc: 1, lift: 0, rot: 0 }, Director.T.snap, E.outCubic);
      finishDrag(t.uid); return;
    }
    const r = Session.dispatch(cmdFor(d.from, target));
    if (!r.ok) {
      Director.layout(Session.state, { preview: true, except: t.uid });
      Director.bounce(t, d.home, r.reason, pt);
    }
    finishDrag(t.uid);
  }

  function select(t) {
    const from = locate(t); if (!from) return;
    sel = { t, from }; Tokens.selected = t.uid; lastKey = '';
    const s = Session.state, marks = [];
    s.bench.forEach((u, i) => { if (!u) marks.push({ zone: 'bench', idx: i, kind: 'hint' }); });
    if (from.zone !== 'shop') s.deck.forEach((u, i) => { if (!u) marks.push({ zone: 'deck', idx: i, kind: 'hint' }); });
    Tokens.marks = marks;
    Audio.play('select');
    Hud.announce('已选中' + STD.defOf(t.crew).name + '，再点一个落点' + (from.zone === 'shop' ? '（候场舱）招募' : '；点升降机则出售'));
  }
  function deselect() {
    if (!sel) return;
    sel = null; Tokens.selected = null; clearPreview();
    Director.layout(Session.state, { preview: true });
  }
  function placeSelected(target, pt) {
    const s = sel;
    if (target.zone === s.from.zone && (target.idx === s.from.idx || s.from.zone === 'shop')) { deselect(); return; }
    const r = Session.dispatch(cmdFor(s.from, target));
    if (r.ok) { sel = null; Tokens.selected = null; clearPreview(); }
    else { Audio.play('error'); Hud.toast(r.reason, pt.x, pt.y); lastKey = ''; }
  }
  function click(pt, t) {
    if (!canAct()) return;
    if (sel) {
      if (t && t.uid === sel.t.uid) { deselect(); return; }
      if (t && t.zone === 'shop' && sel.from.zone === 'shop') { deselect(); select(t); return; }
      const target = L.zoneAt(pt.x, pt.y, Session.state.shop.length);   /* 以指针所在槽位为准，不受预览挤位影响 */
      if (!target) { deselect(); return; }
      placeSelected(target, pt); return;
    }
    if (t && own.indexOf(t.zone) >= 0) select(t);
  }

  const Input = {
    init() {
      hitEl = document.getElementById('hit');
      hitEl.addEventListener('pointerdown', (e) => {
        Audio.unlock();
        if (e.button !== 0 || down) return;
        const pt = Stage().toDesign(e.clientX, e.clientY);
        const t = canAct() ? Tokens.hitTest(pt.x, pt.y, own) : null;
        down = { id: e.pointerId, x: pt.x, y: pt.y, t };
        try { hitEl.setPointerCapture(e.pointerId); } catch (err) { /* 合成事件无法捕获 */ }
        if (t) { A.killOf(t); t.pr = 1; A.tween(t, { pr: 0 }, 160, E.outBack); }   /* 按下即有反馈 */
        e.preventDefault();
      });
      hitEl.addEventListener('pointermove', (e) => {
        const pt = Stage().toDesign(e.clientX, e.clientY); lastPt = pt;
        STD.Scene.setParallax((pt.x / L.W - 0.5) * 2, (pt.y / L.H - 0.5) * 2);
        if (down && down.id !== e.pointerId) return;
        if (drag) { moveDrag(pt); return; }
        if (down && down.t && Math.hypot(pt.x - down.x, pt.y - down.y) > DRAG_PX) { startDrag(down.t, pt); if (drag) moveDrag(pt); return; }
        if (down) return;
        setHover(Tokens.hitTest(pt.x, pt.y));
        if (sel && canAct()) preview(sel.from, sel.t.uid, pt);   /* 选中的立牌留在原位，只标出落点 */
      });
      hitEl.addEventListener('pointerup', (e) => {
        if (!down || down.id !== e.pointerId) return;
        const pt = Stage().toDesign(e.clientX, e.clientY), d = down; down = null;
        try { hitEl.releasePointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
        if (drag) endDrag(pt, false); else click(pt, d.t || Tokens.hitTest(pt.x, pt.y, own));
      });
      const cancel = (e) => { if (down && (!e || down.id === e.pointerId)) { down = null; if (drag) endDrag(lastPt, true); } };
      hitEl.addEventListener('pointercancel', cancel);
      hitEl.addEventListener('lostpointercapture', (e) => { if (drag) cancel(e); });
      hitEl.addEventListener('pointerleave', () => { if (!down) setHover(null); });
      hitEl.addEventListener('contextmenu', (e) => e.preventDefault());
      g.addEventListener('keydown', (e) => {
        Audio.unlock();
        if (e.key === 'Escape') { if (drag) { down = null; endDrag(lastPt, true); } else if (sel) deselect(); else if (!document.getElementById('settings').hidden) Hud.toggleSettings(false); }
      });
      g.addEventListener('blur', () => { if (drag) { down = null; endDrag(lastPt, true); } });
      STD.bus.on('reset-view', () => { down = null; drag = null; sel = null; hover = null; clearTimeout(hoverTimer); lastKey = ''; preview.res = null; hitEl.classList.remove('grab', 'grabbing'); });
      STD.bus.on('events', () => { setHover(null); });
    },
    /* 键盘：聚焦槽位后回车。无选中时选中该位船员，有选中时把它放到该位 */
    slot(zone, idx) {
      if (!canAct()) return;
      const p = L.slot(zone, idx, Session.state.shop.length), u = Session.state[zone][idx];
      if (!sel) { if (u) select(Tokens.get(u.uid)); return; }
      if (u && u.uid === sel.t.uid) { deselect(); return; }
      if (zone === 'shop' && sel.from.zone === 'shop') { deselect(); if (u) select(Tokens.get(u.uid)); return; }
      placeSelected({ zone, idx }, { x: p.x, y: p.y - 60 });
    },
    state() { return { dragging: !!drag, selected: sel ? sel.t.uid : null, hover: hover ? hover.uid : null }; }
  };
  function Stage() { return STD.Stage; }
  STD.Input = Input;
})(window);
