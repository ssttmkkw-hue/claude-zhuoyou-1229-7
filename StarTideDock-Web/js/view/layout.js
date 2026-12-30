/* 设计基准 1920×1080 下的槽位与区域。所有命中检测都用设计坐标。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const L = {
    W: 1920, H: 1080,
    shopRect: { x: 44, y: 118, w: 312, h: 800 },
    deckRect: { x: 396, y: 500, w: 1140, h: 300 },
    benchRect: { x: 396, y: 836, w: 1140, h: 222 },
    enemyRect: { x: 396, y: 210, w: 1140, h: 270 },
    DECK_X0: 525, DECK_PITCH: 176, DECK_Y: 708,
    ENEMY_Y: 424,
    BENCH_X0: 486, BENCH_PITCH: 137, BENCH_Y: 996,
    SHOP_X: 200, SHOP_TOP: 180, SHOP_H: 730,
    deckSlot(i) { return { x: L.DECK_X0 + i * L.DECK_PITCH, y: L.DECK_Y, s: 1 }; },
    enemySlot(i) { return { x: L.DECK_X0 + i * L.DECK_PITCH, y: L.ENEMY_Y, s: 0.94 }; },
    benchSlot(i) { return { x: L.BENCH_X0 + i * L.BENCH_PITCH, y: L.BENCH_Y, s: 0.74 }; },
    shopSlot(i, n) {
      const m = Math.max(3, n);
      const pitch = L.SHOP_H / m;
      const s = m <= 3 ? 1.12 : m === 4 ? 0.94 : 0.8;
      return { x: L.SHOP_X, y: L.SHOP_TOP + pitch * (i + 1) - 46, s };
    },
    slot(zone, idx, n) {
      if (zone === 'deck') return L.deckSlot(idx);
      if (zone === 'bench') return L.benchSlot(idx);
      if (zone === 'enemy') return L.enemySlot(idx);
      return L.shopSlot(idx, n || 3);
    },
    inRect(r, x, y) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; },
    /* 指针所在的区域与最近槽位 */
    zoneAt(x, y, shopN) {
      if (L.inRect(L.deckRect, x, y)) return { zone: 'deck', idx: STD.clamp(Math.round((x - L.DECK_X0) / L.DECK_PITCH), 0, 5) };
      if (L.inRect(L.benchRect, x, y)) return { zone: 'bench', idx: STD.clamp(Math.round((x - L.BENCH_X0) / L.BENCH_PITCH), 0, 7) };
      if (L.inRect(L.shopRect, x, y)) {
        const m = Math.max(3, shopN || 3), pitch = L.SHOP_H / m;
        return { zone: 'shop', idx: STD.clamp(Math.floor((y - L.SHOP_TOP) / pitch), 0, m - 1) };
      }
      return null;
    }
  };
  STD.Layout = L;
})(window);
