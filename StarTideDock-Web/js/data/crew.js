/* 船员定义（第 1 步：三名样片船员）。数值均为原创原型的可调初值。
   替换美术：把同名 PNG（≥1536 方图、透明通道）放到 assets/crew/，再把 art 改成对应路径即可。 */
(function (g) {
  'use strict';
  const STD = g.STD;

  STD.KEYWORDS = {
    guard: { name: '护卫', text: '敌方必须优先攻击护卫。' },
    shield: { name: '陶甲', text: '抵消下一次受到的伤害，随后碎裂。' }
  };

  STD.CREW = {
    lamp_hermit: {
      id: 'lamp_hermit', name: '灯塔寄居蟹', tier: 1, atk: 1, hp: 4, guard: true,
      art: 'assets/crew/lamp_hermit.svg',
      glow: { x: 0.47, y: 0.40, r: 0.30, color: '255,190,90' },
      line: '背着一盏不肯熄的灯，谁撞过来都先照亮谁。'
    },
    glider_navigator: {
      id: 'glider_navigator', name: '鼯鼠领航员', tier: 1, atk: 3, hp: 2,
      art: 'assets/crew/glider_navigator.svg',
      line: '风向一变，她已经在下一片云上了。'
    },
    ceramic_tug: {
      id: 'ceramic_tug', name: '陶甲鲸拖船', tier: 2, atk: 2, hp: 3, shield: true,
      art: 'assets/crew/ceramic_tug.svg',
      line: '釉面每裂一次，就用金漆再描一道。'
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
