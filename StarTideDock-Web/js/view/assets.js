/* 素材加载与精灵缓存。只用 <img> 读取本地文件，不做像素回读，file:// 下可用。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const imgs = {};
  const sprites = {};

  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

  /* 素材缺失时的占位剪影：只用于功能验收。 */
  function placeholder(c, px, def) {
    const x = c.getContext('2d');
    x.fillStyle = '#5a6aa8';
    x.beginPath(); x.ellipse(px / 2, px * 0.56, px * 0.34, px * 0.38, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#e9e2cf'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 ' + Math.round(px * 0.32) + 'px sans-serif';
    x.fillText((def && def.name ? def.name : '?').slice(0, 1), px / 2, px * 0.58);
  }

  const Assets = {
    makeCanvas,
    load(done) {
      const ids = Object.keys(STD.CREW).concat(Object.keys(STD.TOKENS || {}));
      let left = ids.length;
      if (!left) { done(); return; }
      ids.forEach((id) => {
        const im = new Image();
        const fin = (ok) => { imgs[id] = ok ? im : null; if (--left === 0) done(); };
        im.onload = () => fin(true);
        im.onerror = () => fin(false);
        im.src = STD.defOf(id).art;
      });
    },
    missing() { return Object.keys(imgs).filter((k) => !imgs[k]); },
    flush() { for (const k in sprites) delete sprites[k]; },
    /* 把立绘栅格化到固定像素尺寸并缓存，避免每帧重绘矢量。 */
    sprite(id, px) {
      px = Math.max(8, Math.round(px / 8) * 8);
      const key = id + '@' + px;
      if (sprites[key]) return sprites[key];
      const c = makeCanvas(px, px);
      const im = imgs[id];
      if (im) c.getContext('2d').drawImage(im, 0, 0, px, px); else placeholder(c, px, STD.defOf(id));
      return (sprites[key] = c);
    },
    /* 纯色剪影：用于拖动留影、受击闪白。 */
    silhouette(id, px, color) {
      px = Math.max(8, Math.round(px / 8) * 8);
      const key = id + '@' + px + '#' + color;
      if (sprites[key]) return sprites[key];
      const c = makeCanvas(px, px), x = c.getContext('2d');
      x.drawImage(Assets.sprite(id, px), 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = color; x.fillRect(0, 0, px, px);
      return (sprites[key] = c);
    }
  };
  STD.Assets = Assets;
})(window);
