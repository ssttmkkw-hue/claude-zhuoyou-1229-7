/* 自制参数化矢量立绘生成器：node tools/gen-art.js
   按体型模板 + 配色 + 配件生成 assets/crew/<id>.svg。全部为本项目原创绘制，无外部素材。
   手绘的三张（lamp_hermit、glider_navigator、ceramic_tug）不会被覆盖。成品是功能验收级的风格化矢量稿，终稿原画规格见 docs/art-brief.md。 */
const fs = require('fs'), path = require('path');
const OUT = path.resolve(__dirname, '..', 'assets', 'crew');
const KEEP = ['lamp_hermit', 'glider_navigator', 'ceramic_tug'];

const PAL = {
  coral: ['#ffb07a', '#d9603a', '#6b2530'], brown: ['#d2a06c', '#8d6748', '#3f2c2c'], sand: ['#f3d9a0', '#c9a164', '#6d5a4c'],
  olive: ['#c2bb7e', '#7d7a4c', '#3e4038'], teal: ['#9be0cb', '#3f9485', '#1d4a4f'], indigo: ['#7f96d6', '#3c4f8e', '#1c2450'],
  slate: ['#aab6d6', '#55628f', '#20284a'], cream: ['#fffaf0', '#e9e2cf', '#9a9ab4'], amber: ['#ffe0a3', '#ffb347', '#a85d16'],
  copper: ['#f5bd80', '#b3682f', '#5b3320'], ink: ['#5a5f7a', '#2a2f48', '#12152a'], rose: ['#ffc0b8', '#e2686a', '#7a2a3e'],
  moss: ['#b7d98a', '#5f9a4a', '#274a2c'], plum: ['#c9a6e0', '#7a559e', '#34214e'], glaze: ['#ffffff', '#e3efe6', '#9fc4c0']
};
const g3 = (id, p, v) => `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="1"><stop offset="0" stop-color="${p[0]}"/><stop offset=".55" stop-color="${p[1]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient>`;
const eye = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffbe8"/><circle cx="${x + r * 0.25}" cy="${y + r * 0.05}" r="${r * 0.58}" fill="#1a1420"/><circle cx="${x + r * 0.45}" cy="${y - r * 0.28}" r="${r * 0.2}" fill="#fff"/>`;
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#1a1420"/><circle cx="${x + r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.3}" fill="#fff"/>`;
const rim = (d, w) => `<path d="${d}" fill="none" stroke="#8fc2ff" stroke-opacity=".72" stroke-width="${w || 5}" stroke-linecap="round"/>`;
const hi = (d, w) => `<path d="${d}" fill="none" stroke="#fff3d6" stroke-opacity=".75" stroke-width="${w || 6}" stroke-linecap="round"/>`;
const S = (d, col, w) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d, fill, extra) => `<path d="${d}" fill="${fill}"${extra || ''}/>`;
const E = (cx, cy, rx, ry, fill, rot) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}/>`;
const defs = (o) => g3('m', PAL[o.main]) + g3('s', PAL[o.sub || 'cream']) + g3('k', PAL[o.acc || 'copper']) + g3('cu', PAL.copper) + g3('gz', PAL.glaze);

/* ---------- 配件 ---------- */
const ACC = {
  key: (x, y, a) => `<g transform="rotate(${a || 0} ${x} ${y})">${S(`M${x} ${y} L${x} ${y - 46}`, 'url(#cu)', 9)}<circle cx="${x - 16}" cy="${y - 62}" r="15" fill="none" stroke="url(#cu)" stroke-width="9"/><circle cx="${x + 16}" cy="${y - 62}" r="15" fill="none" stroke="url(#cu)" stroke-width="9"/></g>`,
  rivet: (x, y) => `${S(`M${x} ${y} L${x + 34} ${y + 4}`, '#b3682f', 9)}<circle cx="${x + 40}" cy="${y + 5}" r="13" fill="url(#cu)"/>`,
  scroll: (x, y, a) => `<g transform="rotate(${a || 0} ${x} ${y})"><rect x="${x - 44}" y="${y - 13}" width="88" height="26" rx="12" fill="url(#cu)"/><rect x="${x - 30}" y="${y - 13}" width="10" height="26" fill="#2c6b66"/><rect x="${x + 20}" y="${y - 13}" width="10" height="26" fill="#2c6b66"/></g>`,
  goggles: (x, y) => `<circle cx="${x}" cy="${y}" r="18" fill="url(#cu)"/><circle cx="${x}" cy="${y}" r="11" fill="#6fdcf2"/><circle cx="${x + 38}" cy="${y + 2}" r="18" fill="url(#cu)"/><circle cx="${x + 38}" cy="${y + 2}" r="11" fill="#6fdcf2"/>`,
  scarf: (x, y, col) => F(`M${x} ${y} C${x - 40} ${y - 10} ${x - 80} ${y - 40} ${x - 130} ${y - 30} C${x - 100} ${y - 10} ${x - 96} ${y + 8} ${x - 116} ${y + 30} C${x - 70} ${y + 26} ${x - 36} ${y + 30} ${x - 4} ${y + 26} Z`, col || '#ff7a45'),
  flag: (x, y, a, c1, c2) => `<g transform="rotate(${a} ${x} ${y})">${S(`M${x} ${y} L${x} ${y - 110}`, '#e7cf9a', 7)}<rect x="${x}" y="${y - 110}" width="62" height="46" fill="${c1}"/>${F(`M${x} ${y - 110} L${x + 62} ${y - 110} L${x} ${y - 64} Z`, c2)}</g>`,
  cap: (x, y, r) => F(`M${x - r} ${y} C${x - r} ${y - r * 0.9} ${x + r} ${y - r * 0.9} ${x + r} ${y} Z`, '#27345f') + F(`M${x + r * 0.4} ${y - 4} L${x + r * 1.7} ${y + 8} L${x + r} ${y + 10} Z`, '#1a2344') + `<circle cx="${x}" cy="${y - r * 0.45}" r="${r * 0.18}" fill="#ffc45a"/>`,
  bicorne: (x, y, w) => F(`M${x - w} ${y} C${x - w * 0.7} ${y - w * 0.9} ${x + w * 0.7} ${y - w * 0.9} ${x + w} ${y} C${x + w * 0.4} ${y - w * 0.2} ${x - w * 0.4} ${y - w * 0.2} ${x - w} ${y} Z`, '#1c2450') + S(`M${x - w} ${y} C${x - w * 0.4} ${y - w * 0.2} ${x + w * 0.4} ${y - w * 0.2} ${x + w} ${y}`, '#ffc45a', 6) + `<circle cx="${x}" cy="${y - w * 0.42}" r="${w * 0.14}" fill="#ffc45a"/>`,
  brush: (x, y, a) => `<g transform="rotate(${a} ${x} ${y})"><rect x="${x - 6}" y="${y - 90}" width="12" height="90" rx="5" fill="url(#cu)"/>${F(`M${x - 14} ${y - 90} L${x + 14} ${y - 90} L${x + 8} ${y - 132} L${x - 8} ${y - 132} Z`, '#e3efe6')}${F(`M${x - 8} ${y - 132} L${x + 8} ${y - 132} L${x} ${y - 150} Z`, '#2f5fa8')}</g>`,
  wrench: (x, y, a) => `<g transform="rotate(${a} ${x} ${y})"><rect x="${x - 8}" y="${y - 100}" width="16" height="100" rx="6" fill="#aab6d6"/>${F(`M${x - 24} ${y - 132} L${x - 10} ${y - 100} L${x + 10} ${y - 100} L${x + 24} ${y - 132} L${x + 10} ${y - 124} L${x - 10} ${y - 124} Z`, '#aab6d6')}</g>`,
  lantern: (x, y) => `${S(`M${x} ${y - 56} L${x} ${y - 30}`, '#5b3320', 5)}<circle cx="${x}" cy="${y}" r="52" fill="#ffc45a" fill-opacity=".28"/><rect x="${x - 20}" y="${y - 30}" width="40" height="52" rx="10" fill="url(#cu)"/><rect x="${x - 13}" y="${y - 22}" width="26" height="36" rx="6" fill="#fff2c0"/>`,
  anchor: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k || 1})">${S('M0 -50 L0 40', 'url(#cu)', 12)}${S('M-22 -26 L22 -26', 'url(#cu)', 12)}<circle cx="0" cy="-60" r="13" fill="none" stroke="url(#cu)" stroke-width="9"/>${S('M-44 8 C-40 44 -16 56 0 44 C16 56 40 44 44 8', 'url(#cu)', 12)}</g>`,
  plates: (pts) => pts.map((p) => `<path d="${p}" fill="url(#gz)" stroke="#2f5fa8" stroke-width="4" stroke-linejoin="round"/>`).join(''),
  crown: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k || 1})">${F('M-28 0 L-34 -34 L-14 -16 L0 -42 L14 -16 L34 -34 L28 0 Z', '#ffc45a', ' stroke="#a85d16" stroke-width="3"')}</g>`,
  prop: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k || 1})">${S('M0 0 L0 -40', '#5b3320', 9)}<ellipse cx="-44" cy="-44" rx="46" ry="11" fill="url(#cu)"/><ellipse cx="44" cy="-44" rx="46" ry="11" fill="#f5bd80"/><circle cx="0" cy="-44" r="10" fill="#5b3320"/></g>`,
  drum: (x, y) => `<ellipse cx="${x}" cy="${y + 44}" rx="50" ry="16" fill="#5b3320"/><rect x="${x - 50}" y="${y}" width="100" height="44" fill="url(#cu)"/><ellipse cx="${x}" cy="${y}" rx="50" ry="16" fill="#fff3d6"/>${S(`M${x - 50} ${y + 6} L${x - 26} ${y + 44} L${x} ${y + 12} L${x + 26} ${y + 44} L${x + 50} ${y + 6}`, '#3a1d0a', 4)}${S(`M${x + 20} ${y - 6} L${x + 70} ${y - 60}`, '#e7cf9a', 8)}<circle cx="${x + 72}" cy="${y - 62}" r="10" fill="#e7cf9a"/>`,
  horn: (x, y, a) => `<g transform="rotate(${a} ${x} ${y})">${F(`M${x - 12} ${y} L${x + 12} ${y} L${x} ${y - 150} Z`, '#fff3d6', ' stroke="#c9a164" stroke-width="3"')}${S(`M${x - 9} ${y - 30} L${x + 7} ${y - 44} M${x - 7} ${y - 62} L${x + 5} ${y - 76} M${x - 5} ${y - 94} L${x + 3} ${y - 106}`, '#c9a164', 4)}</g>`,
  lure: (x, y) => `${S(`M${x} ${y} C${x + 10} ${y - 70} ${x + 60} ${y - 96} ${x + 96} ${y - 60}`, '#5a5f7a', 8)}<circle cx="${x + 100}" cy="${y - 50}" r="40" fill="#ffe36e" fill-opacity=".3"/><circle cx="${x + 100}" cy="${y - 50}" r="18" fill="#fff6cf"/>`,
  whistle: (x, y) => `<rect x="${x}" y="${y}" width="56" height="22" rx="8" fill="url(#cu)"/><circle cx="${x + 12}" cy="${y + 24}" r="20" fill="url(#cu)"/><circle cx="${x + 12}" cy="${y + 24}" r="8" fill="#3a1d0a"/>`,
  coin: (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r || 24}" fill="#ffc45a" stroke="#a85d16" stroke-width="6"/><circle cx="${x}" cy="${y}" r="${(r || 24) * 0.45}" fill="none" stroke="#a85d16" stroke-width="4"/>`,
  bomb: (x, y) => `<circle cx="${x}" cy="${y}" r="40" fill="#2a2f48"/><circle cx="${x - 12}" cy="${y - 14}" r="10" fill="#5a5f7a"/><rect x="${x - 10}" y="${y - 54}" width="20" height="18" fill="#5a5f7a"/>${S(`M${x} ${y - 54} C${x + 6} ${y - 80} ${x + 30} ${y - 76} ${x + 36} ${y - 96}`, '#e7cf9a', 5)}${ACC_flame(x + 38, y - 92, 0.42)}`,
  cross: (x, y) => `<rect x="${x - 40}" y="${y - 30}" width="80" height="62" rx="10" fill="#fffaf0" stroke="#9a9ab4" stroke-width="4"/><rect x="${x - 8}" y="${y - 22}" width="16" height="46" fill="#d6402c"/><rect x="${x - 23}" y="${y - 7}" width="46" height="16" fill="#d6402c"/>`,
  harpoon: (x, y, a) => `<g transform="rotate(${a} ${x} ${y})">${S(`M${x} ${y} L${x + 150} ${y}`, '#aab6d6', 9)}${F(`M${x + 150} ${y - 16} L${x + 196} ${y} L${x + 150} ${y + 16} L${x + 160} ${y} Z`, '#dfe6f7')}</g>`,
  bolt: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k || 1})">${F('M0 0 L40 40 L16 46 L52 100 L-14 54 L12 46 Z', '#ffe36e')}</g>`,
  crate: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="url(#cu)" stroke="#3a1d0a" stroke-width="4"/>${S(`M${x} ${y + h / 2} L${x + w} ${y + h / 2} M${x + w / 3} ${y} L${x + w / 3} ${y + h} M${x + 2 * w / 3} ${y} L${x + 2 * w / 3} ${y + h}`, '#5b3320', 4)}`,
  flame: (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k || 1})">${F('M0 0 C-26 -18 -18 -52 0 -84 C18 -52 26 -18 0 0 Z', '#ffb347')}${F('M0 -6 C-12 -18 -8 -36 0 -54 C8 -36 12 -18 0 -6 Z', '#fff6cf')}</g>`
};

function ACC_flame(x, y, k) { return `<g transform="translate(${x} ${y}) scale(${k || 1})">${F('M0 0 C-26 -18 -18 -52 0 -84 C18 -52 26 -18 0 0 Z', '#ffb347')}${F('M0 -6 C-12 -18 -8 -36 0 -54 C8 -36 12 -18 0 -6 Z', '#fff6cf')}</g>`; }

/* ---------- 体型模板（均朝右） ---------- */
const BODY = {
  perch(o) {   /* 圆滚滚的小鸟 */
    return F('M136 306 L44 244 L70 292 L40 336 L140 352 Z', 'url(#m)') +
      S('M226 404 L218 462 M218 462 L196 470 M218 462 L240 470', '#b3682f', 9) + S('M292 404 L300 462 M300 462 L278 470 M300 462 L322 470', '#b3682f', 9) +
      E(252, 300, 132, 116, 'url(#m)') + E(290, 338, 86, 70, 'url(#s)') + E(206, 306, 92, 60, PAL[o.main][2], 18) + hi('M150 252 C176 214 220 196 262 198') +
      `<circle cx="340" cy="206" r="82" fill="url(#m)"/>` + E(366, 232, 44, 34, 'url(#s)') + F('M412 196 L478 222 L414 246 Z', 'url(#k)') +
      eye(360, 190, 22) + rim('M384 300 C388 360 340 408 268 414') + rim('M418 180 C426 220 418 256 398 276', 4);
  },
  flyer(o) {   /* 镰翼飞鸟 */
    return F('M156 286 L30 238 L92 296 L34 352 L158 316 Z', 'url(#m)') +
      F('M290 246 C262 156 196 78 102 44 C146 116 170 196 192 268 Z', 'url(#m)') + hi('M270 230 C244 160 196 100 132 64', 5) +
      `<g transform="rotate(-14 256 276)">${E(256, 276, 128, 58, 'url(#m)')}${E(286, 296, 86, 34, 'url(#s)')}</g>` +
      F('M262 296 C244 378 204 446 126 486 C150 414 162 344 184 296 Z', PAL[o.main][2]) +
      `<circle cx="366" cy="222" r="56" fill="url(#m)"/>` + E(384, 240, 30, 22, 'url(#s)') + F('M412 210 L474 228 L412 244 Z', 'url(#k)') + eye(380, 210, 16) +
      rim('M392 262 C380 300 330 330 262 334') + rim('M126 486 C150 414 162 344 184 296', 4);
  },
  wader(o) {   /* 长腿长颈的涉禽 */
    return S('M246 336 L232 400 L242 470 M242 470 L218 478 M242 470 L266 478', '#b3682f', 9) + S('M286 336 L300 400 L292 470 M292 470 L268 478 M292 470 L316 478', '#b3682f', 9) +
      F('M176 300 L84 330 L110 286 L78 250 L186 262 Z', 'url(#m)') +
      `<g transform="rotate(-10 258 290)">${E(258, 290, 100, 64, 'url(#m)')}${E(226, 284, 70, 40, PAL[o.main][2], 8)}</g>` + hi('M186 250 C216 228 262 224 302 236', 5) +
      S('M326 268 C372 240 316 190 352 128', 'url(#m)', 30) +
      E(372, 112, 44, 34, 'url(#m)') + F('M404 100 L498 122 L404 130 Z', 'url(#k)') + S('M350 92 C320 70 290 72 268 86', PAL[o.main][2], 8) + eye(382, 104, 12) +
      rim('M352 300 C340 340 300 356 250 352') + rim('M366 150 C372 190 352 226 342 254', 4);
  },
  goose(o) {   /* 长颈大鹅 */
    return S('M210 410 L204 462 M204 462 L176 472 M204 462 L232 472', '#e08a2e', 11) + S('M280 414 L288 462 M288 462 L260 472 M288 462 L316 472', '#e08a2e', 11) +
      F('M110 330 L44 262 L60 330 L96 366 Z', 'url(#m)') + E(232, 330, 146, 98, 'url(#m)') + E(204, 322, 100, 58, PAL[o.main][2], 12) + hi('M112 290 C150 250 210 236 270 244') +
      S('M326 300 C392 268 330 196 366 138', 'url(#m)', 46) +
      `<circle cx="378" cy="124" r="48" fill="url(#m)"/>` + F('M414 110 L482 130 L414 150 Z', '#e08a2e') + eye(390, 114, 14) +
      rim('M374 340 C368 392 308 424 232 428') + rim('M392 172 C392 210 368 244 352 282', 4);
  },
  owl(o) {     /* 直立的猫头鹰 */
    return S('M216 440 L210 470 M296 440 L302 470', '#b3682f', 12) + E(256, 306, 124, 150, 'url(#m)') + E(256, 350, 82, 96, 'url(#s)') +
      F('M146 250 C110 300 116 380 156 420 C170 360 172 300 176 252 Z', PAL[o.main][2]) + F('M366 250 C402 300 396 380 356 420 C342 360 340 300 336 252 Z', PAL[o.main][2]) +
      F('M168 176 L150 104 L212 150 Z', 'url(#m)') + F('M344 176 L362 104 L300 150 Z', 'url(#m)') +
      `<circle cx="212" cy="222" r="56" fill="url(#s)"/><circle cx="302" cy="222" r="56" fill="url(#s)"/>` +
      `<circle cx="212" cy="222" r="34" fill="#ffb347"/><circle cx="302" cy="222" r="34" fill="#ffb347"/>` + dot(218, 222, 18) + dot(308, 222, 18) +
      F('M244 250 L270 250 L257 280 Z', 'url(#k)') + hi('M152 220 C160 180 196 156 240 152') + rim('M378 300 C384 380 340 440 268 452');
  },
  mammal(o) {  /* 坐立的小兽：ears round|point，tail long|curl|stub，stripe */
    const ears = o.ears === 'point' ? F('M214 132 L202 56 L262 108 Z', 'url(#m)') + F('M300 110 L346 52 L352 128 Z', 'url(#m)') + F('M222 120 L216 80 L246 108 Z', '#f0c8b0') + F('M312 112 L338 78 L342 120 Z', '#f0c8b0')
      : `<circle cx="212" cy="120" r="28" fill="url(#m)"/><circle cx="340" cy="118" r="28" fill="url(#m)"/><circle cx="212" cy="122" r="14" fill="#f0c8b0"/><circle cx="340" cy="120" r="14" fill="#f0c8b0"/>`;
    const tail = o.tail === 'curl' ? S('M186 420 C110 430 70 380 96 330 C116 296 160 312 150 346', 'url(#m)', 30)
      : o.tail === 'stub' ? F('M176 410 L120 430 L170 446 Z', 'url(#m)') : F('M196 402 C150 420 96 440 40 420 C36 446 52 470 80 476 C140 480 180 462 214 440 Z', 'url(#m)');
    return tail + F('M178 452 C146 350 176 252 252 240 C334 240 364 334 344 452 Z', 'url(#m)') + E(268, 372, 58, 78, 'url(#s)') +
      S('M200 300 C176 330 170 362 182 392', 'url(#m)', 30) + S('M326 300 C356 318 372 342 372 372', 'url(#m)', 30) + E(196, 452, 40, 18, PAL[o.main][2]) + E(318, 452, 40, 18, PAL[o.main][2]) +
      ears + `<circle cx="276" cy="184" r="82" fill="url(#m)"/>` + (o.stripe ? F('M236 110 C248 150 250 200 240 250 L264 252 C272 200 268 150 256 108 Z', o.stripe) + F('M302 108 C316 150 322 200 318 250 L340 246 C344 200 334 150 320 110 Z', o.stripe) : '') +
      E(304, 214, 46, 34, 'url(#s)') + E(336, 204, 11, 8, '#3a2226') + S('M334 214 C326 230 308 232 298 222', '#3a2226', 4) + eye(250, 172, 16) + eye(312, 170, 17) +
      hi('M206 150 C222 120 254 106 286 108') + rim('M352 320 C366 380 356 430 344 452') + rim('M352 160 C362 190 358 226 342 248', 4);
  },
  tortoise(o) { /* 龟 */
    return S('M150 380 L140 448 M240 392 L236 452 M330 388 L338 450 M400 366 L420 430', 'url(#s)', 40) + F('M92 372 L40 396 L96 396 Z', 'url(#s)') +
      S('M410 330 C440 320 456 300 462 274', 'url(#s)', 40) + `<circle cx="466" cy="262" r="38" fill="url(#s)"/>` + eye(476, 254, 13) + S('M478 282 Q466 290 452 284', '#3a2226', 4) +
      F('M84 372 C84 226 184 146 266 146 C352 146 432 228 432 372 Z', 'url(#m)') +
      S('M266 146 L266 372 M150 222 L380 222 M110 300 L420 300 M178 166 L140 372 M352 166 L392 372', PAL[o.main][2], 5) + F('M84 372 L432 372 L424 394 L92 394 Z', 'url(#k)') +
      hi('M112 300 C124 230 176 176 240 164') + rim('M432 372 C432 300 408 240 372 200');
  },
  spider(o) {  /* 蛛 */
    const leg = (x1, y1, kx, ky, fx, fy) => S(`M${x1} ${y1} L${kx} ${ky} L${fx} ${fy}`, 'url(#m)', 16) + `<circle cx="${kx}" cy="${ky}" r="10" fill="url(#cu)"/>`;
    return leg(300, 280, 230, 130, 150, 180) + leg(310, 280, 300, 110, 250, 60) + leg(330, 280, 380, 110, 430, 70) + leg(350, 284, 450, 160, 490, 220) +
      leg(300, 310, 220, 420, 150, 470) + leg(312, 316, 290, 440, 250, 488) + leg(336, 316, 380, 440, 420, 486) + leg(352, 310, 450, 400, 494, 440) +
      `<circle cx="214" cy="290" r="110" fill="url(#m)"/>` + S('M214 180 L214 400 M104 290 L324 290 M136 212 L292 368 M292 212 L136 368', PAL[o.sub || 'cream'][1], 4) +
      `<circle cx="214" cy="290" r="62" fill="none" stroke="${PAL[o.sub || 'cream'][1]}" stroke-width="4"/>` +
      `<circle cx="344" cy="296" r="60" fill="url(#m)"/>` + eye(356, 280, 18) + eye(388, 300, 13) + dot(332, 262, 7) + dot(372, 256, 6) +
      hi('M130 240 C150 204 190 186 232 188') + rim('M318 330 C300 372 262 396 214 400') + rim('M398 320 C388 344 370 354 350 356', 4);
  },
  lizard(o) {  /* 火蜥 */
    return S('M210 350 L170 420 L140 430 M170 420 L176 452', 'url(#m)', 18) + S('M330 330 L370 404 L404 410 M370 404 L364 440', 'url(#m)', 18) +
      S('M40 430 C100 470 180 420 210 360 C240 300 300 300 352 300', 'url(#m)', 72) + S('M60 430 C110 452 170 410 200 360 C226 316 290 318 340 318', 'url(#s)', 26) +
      [[120, 392, 0.7], [176, 346, 0.85], [232, 296, 1], [290, 268, 0.9]].map((f) => ACC.flame(f[0], f[1], f[2])).join('') +
      E(404, 276, 68, 50, 'url(#m)', -10) + E(430, 292, 40, 24, 'url(#s)', -10) + eye(410, 256, 17) + S('M446 290 Q430 304 408 300', '#3a2226', 4) +
      S('M250 380 L230 446 L200 456 M230 446 L246 470', 'url(#m)', 18) + S('M352 350 L392 430 L424 432 M392 430 L392 462', 'url(#m)', 18) +
      hi('M358 250 C380 232 410 230 436 242') + rim('M466 290 C458 320 430 336 396 334') + rim('M80 462 C140 470 196 430 222 380', 4);
  },
  whale(o) {   /* 巨鲸 */
    return F('M92 320 C60 300 42 262 46 214 C30 204 14 182 10 158 C36 164 56 178 68 196 C80 176 100 162 124 158 C120 186 108 206 92 218 C96 252 112 278 136 292 Z', 'url(#m)') +
      F('M82 318 C70 226 166 156 292 156 C412 156 498 216 500 300 C502 368 430 420 300 426 C196 430 112 400 82 318 Z', 'url(#m)') +
      F('M120 356 C196 378 336 378 494 324 C482 384 408 418 300 424 C222 426 154 406 120 356 Z', 'url(#s)') + S('M180 390 Q300 402 456 356 M222 408 Q320 414 428 380', '#7b83aa', 4) +
      eye(424, 288, 19) + S('M400 268 Q424 256 448 272', '#1c2450', 6) + S('M494 320 Q452 350 398 342', '#1c2450', 6) +
      F('M304 382 C310 428 290 458 250 476 C250 438 254 410 266 384 Z', 'url(#m)') + hi('M104 286 C116 226 180 176 292 164', 5) + rim('M500 300 C502 368 430 420 300 426');
  },
  bee(o) {     /* 蜂后 */
    return E(250, 150, 110, 50, '#dff5ff', -28).replace('/>', ' fill-opacity=".55" stroke="#8fc2ff" stroke-width="3"/>') + E(330, 130, 90, 40, '#dff5ff', -50).replace('/>', ' fill-opacity=".55" stroke="#8fc2ff" stroke-width="3"/>') +
      `<g transform="rotate(-16 190 330)">${E(190, 330, 128, 92, 'url(#m)')}<path d="M130 250 C116 300 116 360 130 410 M176 240 C160 300 160 360 176 422 M226 244 C212 300 212 362 226 418 M274 262 C264 310 264 352 274 398" fill="none" stroke="${PAL.ink[1]}" stroke-width="20"/>${[110, 160, 210, 260].map((x) => `<circle cx="${x}" cy="336" r="9" fill="#ffe9a8"/>`).join('')}</g>` +
      F('M70 372 L30 392 L78 398 Z', PAL.ink[1]) + S('M270 360 L262 430 M320 350 L330 424 M366 320 L392 388', PAL.ink[1], 10) +
      `<circle cx="322" cy="276" r="64" fill="url(#s)"/>` + `<circle cx="398" cy="244" r="50" fill="url(#m)"/>` + E(414, 240, 22, 28, '#1a1420') + `<circle cx="420" cy="230" r="7" fill="#fff"/>` +
      S('M384 200 C372 160 384 132 408 116 M418 198 C426 160 446 142 470 138', PAL.ink[1], 6) + `<circle cx="408" cy="114" r="8" fill="${PAL.ink[1]}"/><circle cx="472" cy="138" r="8" fill="${PAL.ink[1]}"/>` +
      hi('M96 286 C130 250 180 240 226 248') + rim('M300 380 C260 420 196 430 140 414');
  },
  frog(o) {    /* 蹲坐的蛙 */
    return E(160, 440, 70, 24, PAL[o.main][2]) + E(360, 444, 76, 24, PAL[o.main][2]) +
      S('M150 360 C110 380 100 420 130 440', 'url(#m)', 34) + S('M356 372 C404 384 420 420 396 442', 'url(#m)', 34) +
      E(256, 340, 150, 112, 'url(#m)') + E(280, 378, 104, 70, 'url(#s)') +
      `<circle cx="222" cy="214" r="52" fill="url(#m)"/><circle cx="330" cy="208" r="56" fill="url(#m)"/>` + eye(232, 210, 26) + eye(342, 204, 28) +
      S('M250 300 Q320 332 396 290', '#3a2226', 6) + dot(300, 262, 5) + dot(330, 260, 5) + hi('M130 300 C150 250 200 226 250 230') + rim('M404 340 C400 400 340 440 262 448');
  },
  fish(o) {    /* 飞鱼：round 为圆滚滚的河豚体型 */
    const ry = o.round ? 124 : 84, rx = o.round ? 136 : 164, t = 300 - ry, b = 300 + ry;
    return F('M120 300 L30 220 L58 300 L30 384 Z', 'url(#m)') + F(`M220 ${t + 14} C250 ${t - 70} 320 ${t - 60} 340 ${t + 16} Z`, PAL[o.main][2]) +
      E(270, 300, rx, ry, 'url(#m)') + F(`M150 ${300 + ry * 0.45} C230 ${b} 340 ${b} 420 ${300 + ry * 0.3} C360 ${300 + ry * 0.75} 220 ${300 + ry * 0.8} 150 ${300 + ry * 0.45} Z`, 'url(#s)') +
      F('M250 330 C230 380 196 404 160 408 C190 372 204 344 214 318 Z', PAL[o.main][2]) +
      eye(372, 276, 20) + S('M420 318 Q398 334 372 326', '#3a2226', 5) + S('M316 250 C306 290 306 320 318 352', PAL[o.main][2], 5) +
      hi(`M150 ${300 - ry * 0.5} C200 ${300 - ry * 0.95} 280 ${t} 350 ${300 - ry * 0.75}`) + rim(`M${270 + rx} 300 C${270 + rx - 10} ${300 + ry * 0.7} 340 ${b} 260 ${b}`);
  },
  jelly(o) {   /* 浮空水母 */
    const tent = [170, 214, 256, 298, 342].map((x, i) => S(`M${x} 300 C${x - 20} 350 ${x + 20} 390 ${x - 6 + i * 3} 450`, i % 2 ? 'url(#s)' : 'url(#m)', 14)).join('');
    return tent + F('M112 300 C112 180 180 120 256 120 C332 120 400 180 400 300 C370 324 330 300 300 318 C270 300 240 324 212 318 C180 300 142 324 112 300 Z', 'url(#m)') +
      F('M150 280 C160 210 200 170 250 160 C210 190 190 230 186 284 Z', '#ffffff', ' fill-opacity=".28"') + eye(226, 248, 18) + eye(296, 246, 19) + S('M240 280 Q262 294 284 280', '#3a2226', 5) +
      hi('M140 250 C156 190 200 150 256 140') + rim('M400 300 C400 230 372 176 330 146');
  },
  snail(o) {   /* 背壳的蜗牛 */
    return F('M60 440 C60 410 110 400 170 404 L420 404 C470 404 486 420 480 444 C380 462 160 462 60 440 Z', 'url(#s)') +
      S('M400 410 C420 360 420 320 410 280', 'url(#s)', 40) + `<circle cx="408" cy="262" r="44" fill="url(#s)"/>` +
      S('M392 226 L372 160 M424 224 L442 162', 'url(#s)', 10) + `<circle cx="370" cy="154" r="15" fill="url(#s)"/><circle cx="444" cy="156" r="15" fill="url(#s)"/>` + dot(372, 152, 8) + dot(446, 154, 8) + S('M430 280 Q416 292 398 286', '#3a2226', 4) +
      `<circle cx="230" cy="290" r="138" fill="url(#m)"/>` + S('M230 194 a96 96 0 1 1 -96 96 a66 66 0 1 1 66 66 a38 38 0 1 1 38 -38', PAL[o.main][2], 12) +
      hi('M116 240 C136 190 180 162 230 160') + rim('M368 290 C368 366 306 428 230 428');
  },
  drone(o) {   /* 无人机 */
    return S('M190 350 L160 430 L130 440 M160 430 L172 460 M322 350 L352 430 L382 440 M352 430 L340 460', 'url(#cu)', 12) +
      `<rect x="130" y="232" width="252" height="140" rx="70" fill="url(#m)"/>` + `<rect x="130" y="292" width="252" height="18" fill="url(#k)"/>` +
      [170, 220, 270].map((x) => `<circle cx="${x}" cy="270" r="6" fill="#5b3320"/>`).join('') +
      `<circle cx="330" cy="290" r="44" fill="url(#cu)"/><circle cx="330" cy="290" r="30" fill="#6fdcf2"/><circle cx="340" cy="282" r="12" fill="#1a1420"/><circle cx="346" cy="276" r="5" fill="#fff"/>` +
      S('M160 240 L140 190', '#5b3320', 6) + `<circle cx="138" cy="184" r="9" fill="#ff5a3c"/>` + hi('M158 256 C190 238 240 234 290 238', 5) + rim('M382 300 C382 344 350 372 300 372');
  }
};

/* ---------- 船员配方：体型 + 配色 + 配件 ---------- */
const CREW = {
  rivet_sparrow: { body: 'perch', main: 'brown', sub: 'sand', acc: 'copper', add: () => ACC.rivet(470, 220) },
  chick: { body: 'perch', main: 'amber', sub: 'cream', acc: 'copper', scale: 0.72, add: () => ACC.key(200, 200, -24) },
  relay_swift: { body: 'flyer', main: 'indigo', sub: 'cream', acc: 'amber', add: () => ACC.scroll(270, 318, -14) + ACC.goggles(352, 196) },
  storm_petrel: { body: 'flyer', main: 'ink', sub: 'slate', acc: 'amber', add: () => ACC.scarf(340, 262, '#ffd23f') + F('M210 150 L250 190 L226 196 L262 250 L196 204 L222 196 Z', '#ffe36e') },
  signal_heron: { body: 'wader', main: 'slate', sub: 'cream', acc: 'amber', add: () => ACC.flag(196, 262, -38, '#d6402c', '#ffd23f') + ACC.flag(300, 250, 24, '#ffd23f', '#d6402c') },
  hangar_goose: { body: 'goose', main: 'cream', sub: 'cream', acc: 'amber', add: () => ACC.cap(378, 92, 42) + S('M330 250 C350 262 372 258 384 240', '#5b3320', 5) + ACC.key(356, 322, 180) },
  clockwork_admiral: { body: 'owl', main: 'plum', sub: 'cream', acc: 'amber', add: () => ACC.bicorne(256, 132, 120) + `<g transform="rotate(90 380 300)">${ACC.key(380, 300, 0)}</g>` + F('M140 262 L182 250 L176 278 L146 290 Z', '#ffc45a') + F('M372 262 L330 250 L336 278 L366 290 Z', '#ffc45a') },
  glaze_otter: { body: 'mammal', main: 'brown', sub: 'sand', ears: 'round', tail: 'long', add: () => ACC.brush(380, 372, 24) + ACC.plates(['M206 300 C230 282 300 282 330 300 L322 356 C296 372 240 372 214 356 Z']) + S('M240 316 q10 -14 22 -2 M280 330 q10 -14 22 -2', '#2f5fa8', 4) },
  bilge_cat: { body: 'mammal', main: 'ink', sub: 'slate', ears: 'point', tail: 'curl', add: () => ACC.lantern(392, 400) + F('M226 250 L326 250 L318 276 L234 276 Z', '#d6402c') },
  boiler_badger: { body: 'mammal', main: 'slate', sub: 'cream', ears: 'round', tail: 'stub', stripe: '#1c2030', add: () => F('M196 300 L340 300 L348 452 L186 452 Z', '#3c5a66', ' fill-opacity=".92"') + S('M214 300 L230 250 M320 300 L306 250', '#3c5a66', 12) + ACC.wrench(392, 392, 30) + `<circle cx="268" cy="356" r="22" fill="url(#cu)"/><circle cx="268" cy="356" r="13" fill="#fff6e2"/>` + S('M268 356 L276 346', '#d6402c', 4) },
  anchor_tortoise: { body: 'tortoise', main: 'teal', sub: 'olive', acc: 'copper', add: () => S('M110 250 C180 210 300 200 410 260', '#e7cf9a', 7).replace('/>', ' stroke-dasharray="14 9"/>') + ACC.anchor(250, 286, 1.15) },
  net_spider: { body: 'spider', main: 'teal', sub: 'cream', add: () => `<circle cx="150" cy="238" r="26" fill="none" stroke="#e7cf9a" stroke-width="10"/><circle cx="150" cy="238" r="12" fill="none" stroke="#bfa678" stroke-width="6"/>` },
  spiderling: { body: 'spider', main: 'moss', sub: 'cream', scale: 0.66, add: () => '' },
  kiln_keeper: { body: 'lizard', main: 'coral', sub: 'amber', add: () => ACC.plates(['M360 232 C392 214 440 218 464 244 C434 244 396 250 368 264 Z']) },
  dock_leviathan: { body: 'whale', main: 'indigo', sub: 'cream', add: () => ACC.plates(['M292 158 C392 154 470 196 496 264 C446 238 372 226 298 232 Z', 'M110 262 C126 216 162 190 200 182 L216 240 C184 246 158 262 142 282 Z', 'M198 182 C226 170 258 162 290 160 L296 230 C268 230 240 234 216 242 Z']) +
      S('M250 162 L250 60 L380 92', 'url(#cu)', 12) + S('M250 110 L300 162 M250 60 L214 162', '#5b3320', 6) + S('M380 92 L380 138', '#e7cf9a', 4) + `<circle cx="380" cy="146" r="9" fill="none" stroke="url(#cu)" stroke-width="5"/>` +
      `<circle cx="250" cy="56" r="10" fill="#ffc45a"/>` + S('M320 200 q10 -14 22 -2 M380 208 q10 -14 22 -2 M150 240 q8 -12 20 -2', '#2f5fa8', 4) },
  hive_carrier: { body: 'bee', main: 'amber', sub: 'sand', add: () => ACC.crown(398, 200, 0.9) },
  drone: { body: 'drone', main: 'slate', acc: 'teal', scale: 0.78, add: () => ACC.prop(256, 236, 1) },
  /* ---- 第 4 步新增 ---- */
  tide_drone: { body: 'drone', main: 'teal', acc: 'amber', scale: 0.78, add: () => ACC.prop(256, 236, 1) + S('M150 330 q20 -16 40 0 t40 0 t40 0', '#fffaf0', 6) },
  putty_snail: { body: 'snail', main: 'sand', sub: 'cream', add: () => ACC.plates(['M150 210 C190 180 260 176 310 206 L296 250 C250 232 200 234 164 252 Z']) + ACC.brush(470, 330, 30) },
  buoy_jelly: { body: 'jelly', main: 'coral', sub: 'amber', add: () => `<rect x="232" y="76" width="48" height="50" rx="10" fill="url(#cu)"/><circle cx="256" cy="66" r="16" fill="#ffe36e"/><circle cx="256" cy="66" r="34" fill="#ffe36e" fill-opacity=".25"/>` + F('M112 300 C200 316 312 316 400 300 L400 280 C312 296 200 296 112 280 Z', '#fffaf0') },
  deck_runner: { body: 'perch', main: 'slate', sub: 'cream', acc: 'coral', add: () => ACC.scarf(316, 268, '#58d6f0') + ACC.scroll(250, 400, -8) },
  scrap_magpie: { body: 'perch', main: 'ink', sub: 'cream', acc: 'amber', add: () => E(206, 306, 60, 34, '#fffaf0', 18) + ACC.coin(452, 262, 22) + ACC.coin(150, 446, 18) },
  glaze_apprentice: { body: 'frog', main: 'teal', sub: 'cream', add: () => ACC.brush(430, 360, 26) + ACC.plates(['M214 330 C250 316 310 316 344 332 L334 372 C300 384 250 384 224 372 Z']) },
  shard_gull: { body: 'flyer', main: 'cream', sub: 'cream', acc: 'amber', add: () => ACC.plates(['M300 286 L340 276 L330 318 Z', 'M232 300 L270 292 L258 332 Z', 'M420 280 L452 300 L424 316 Z']) },
  hatch_frog: { body: 'frog', main: 'moss', sub: 'sand', add: () => `<ellipse cx="276" cy="150" rx="120" ry="26" fill="url(#cu)" transform="rotate(-10 276 150)"/><ellipse cx="276" cy="144" rx="96" ry="16" fill="#5b3320" transform="rotate(-10 276 144)"/>` + ACC.key(120, 330, -20) },
  tin_shepherd: { body: 'goose', main: 'slate', sub: 'slate', acc: 'amber', add: () => ACC.cap(378, 92, 42) + [150, 200, 250, 300].map((x) => `<circle cx="${x}" cy="300" r="7" fill="#20284a"/>`).join('') + S('M430 180 L470 60 C440 40 420 60 430 86', '#e7cf9a', 9) },
  whistle_marten: { body: 'mammal', main: 'amber', sub: 'cream', ears: 'round', tail: 'long', add: () => ACC.scarf(300, 262, '#27345f') + ACC.whistle(336, 226) },
  drum_pecker: { body: 'perch', main: 'rose', sub: 'cream', acc: 'copper', add: () => F('M300 132 L330 70 L350 130 L384 84 L380 146 Z', '#d6402c') + ACC.drum(396, 372) },
  bollard_toad: { body: 'frog', main: 'olive', sub: 'sand', add: () => S('M110 330 C180 372 330 376 410 330', '#e7cf9a', 12).replace('/>', ' stroke-dasharray="18 8"/>') + ACC.anchor(256, 396, 0.6) },
  enamel_ray: { body: 'fish', main: 'indigo', sub: 'glaze', add: () => F('M210 250 C150 170 90 150 40 160 C90 200 130 250 170 300 Z', 'url(#m)') + ACC.plates(['M220 236 C270 214 330 218 370 244 L356 276 C316 262 268 262 232 276 Z']) },
  bellows_puffer: { body: 'fish', round: true, main: 'amber', sub: 'cream', add: () => [[200, 180, -30], [270, 168, 0], [340, 184, 30], [396, 230, 58]].map((q) => `<g transform="rotate(${q[2]} ${q[0]} ${q[1]})">${F(`M${q[0] - 10} ${q[1]} L${q[0] + 10} ${q[1]} L${q[0]} ${q[1] - 34} Z`, '#a85d16')}</g>`).join('') + ACC.plates(['M190 330 C240 350 300 350 350 330 L340 366 C300 380 240 380 200 366 Z']) },
  nest_barge: { body: 'whale', main: 'moss', sub: 'sand', add: () => ACC.crate(210, 96, 150, 70) + `<circle cx="250" cy="92" r="20" fill="#ffe0a3"/><circle cx="310" cy="88" r="22" fill="#ffe0a3"/>` + dot(256, 90, 5) + dot(318, 86, 5) + F('M270 90 L288 96 L270 102 Z', '#e08a2e') + F('M332 86 L350 92 L332 98 Z', '#e08a2e') },
  mirror_slug: { body: 'snail', main: 'plum', sub: 'rose', add: () => `<ellipse cx="230" cy="290" rx="74" ry="92" fill="#dff5ff" stroke="url(#cu)" stroke-width="10"/>` + S('M196 250 L236 220 M206 300 L262 256', '#ffffff', 8) },
  harpoon_marlin: { body: 'fish', main: 'teal', sub: 'cream', add: () => ACC.harpoon(420, 300, -4) + F('M230 220 C250 120 330 110 360 222 Z', PAL.teal[2]) },
  rear_gunner: { body: 'goose', main: 'olive', sub: 'sand', acc: 'amber', add: () => ACC.goggles(372, 112) + `<rect x="30" y="246" width="110" height="34" rx="10" fill="#55628f" transform="rotate(-14 86 262)"/><circle cx="36" cy="276" r="20" fill="#20284a"/>` },
  glaze_master: { body: 'wader', main: 'plum', sub: 'cream', acc: 'amber', add: () => ACC.bicorne(372, 86, 50) + ACC.brush(240, 300, -34) + ACC.plates(['M214 262 C240 244 290 244 318 262 L308 316 C282 330 244 330 222 316 Z']) },
  swarm_conductor: { body: 'owl', main: 'teal', sub: 'cream', acc: 'amber', add: () => S('M366 300 L470 190', '#fffaf0', 8) + `<circle cx="472" cy="188" r="9" fill="#ffe36e"/>` + F('M196 330 L316 330 L300 420 L212 420 Z', '#1c2450', ' fill-opacity=".85"') },
  launch_ramp: { body: 'mammal', main: 'coral', sub: 'cream', ears: 'point', tail: 'stub', stripe: '#6b2530', add: () => ACC.goggles(238, 150) + ACC.prop(120, 300, 0.6) },
  relay_captain: { body: 'wader', main: 'indigo', sub: 'cream', acc: 'amber', add: () => ACC.cap(372, 84, 40) + ACC.flag(220, 262, -30, '#58d6f0', '#fffaf0') },
  ram_narwhal: { body: 'whale', main: 'slate', sub: 'cream', scale: 0.84, add: () => ACC.horn(486, 250, 70) },
  sapper_mole: { body: 'mammal', main: 'brown', sub: 'sand', ears: 'round', tail: 'stub', add: () => ACC.goggles(240, 154) + ACC.bomb(410, 400) },
  tide_surgeon: { body: 'wader', main: 'cream', sub: 'cream', acc: 'coral', add: () => ACC.cross(250, 300) + ACC.cap(372, 84, 38) },
  kiln_phoenix: { body: 'flyer', main: 'coral', sub: 'amber', acc: 'amber', add: () => ACC.flame(120, 120, 1.1) + ACC.flame(60, 250, 0.9) + ACC.flame(150, 470, 0.8) + ACC.plates(['M236 262 C270 244 316 246 346 268 L330 300 C300 288 268 288 244 298 Z']) + ACC.crown(372, 172, 0.7) },
  ark_tortoise: { body: 'tortoise', main: 'moss', sub: 'sand', acc: 'copper', add: () => ACC.crate(170, 70, 190, 90) + F('M158 74 L266 20 L372 74 Z', '#27345f') + ACC.prop(266, 40, 0.6) },
  tempest_roc: { body: 'flyer', main: 'indigo', sub: 'slate', acc: 'amber', add: () => ACC.bolt(190, 120, 1.1) + ACC.bolt(280, 330, 0.8) + ACC.crown(370, 172, 0.8) },
  abyss_angler: { body: 'fish', round: true, main: 'ink', sub: 'plum', add: () => ACC.lure(330, 190) + [366, 388, 410].map((x) => F(`M${x} 322 L${x + 10} 348 L${x + 20} 322 Z`, '#fffaf0')).join('') }
};

/* ---------- 船长徽章：黄铜圆框 + 夜色底 + 半身像。与船员立牌区分开 ---------- */
const CAPTAINS = {
  flo: { body: 'mammal', main: 'coral', sub: 'cream', ears: 'point', tail: 'long', bg: ['#3a2c5e', '#151033'], add: () => ACC.lantern(392, 330) + ACC.scarf(300, 262, '#ffd23f') },
  gordon: { body: 'mammal', main: 'olive', sub: 'sand', ears: 'round', tail: 'stub', bg: ['#1f4a55', '#0b1c2a'], add: () => ACC.cap(276, 112, 70) + ACC.anchor(268, 372, 0.8) },
  qinglan: { body: 'wader', main: 'teal', sub: 'cream', acc: 'amber', bg: ['#254a7a', '#0d1836'], add: () => ACC.brush(250, 300, -30) + ACC.plates(['M214 262 C240 244 290 244 318 262 L308 316 C282 330 244 330 222 316 Z']) },
  abacus: { fit: [-84, 34, 1.1], body: 'perch', main: 'ink', sub: 'slate', acc: 'amber', bg: ['#5a3a22', '#1e120c'], add: () => ACC.goggles(336, 186) + `<circle cx="212" cy="420" r="26" fill="#ffc45a" stroke="#a85d16" stroke-width="6"/><circle cx="262" cy="436" r="22" fill="#ffd98a" stroke="#a85d16" stroke-width="6"/>` },
  /* 第 4 步新增 */
  marrow: { fit: [-176, 10, 1.1], body: 'tortoise', main: 'plum', sub: 'sand', acc: 'copper', bg: ['#22503c', '#0b2018'], add: () => ACC.wrench(250, 250, 24) + ACC.crown(466, 222, 0.7) },
  vane: { fit: [-70, 40, 1.08], body: 'flyer', main: 'cream', sub: 'cream', acc: 'amber', bg: ['#1c4f7a', '#0a1a30'], add: () => ACC.scarf(340, 262, '#d6402c') + ACC.flag(250, 250, -20, '#58d6f0', '#ffd23f') },
  ember: { fit: [-150, 20, 1.12], body: 'lizard', main: 'amber', sub: 'cream', bg: ['#6a2418', '#220b0a'], add: () => ACC.goggles(388, 250) },
  quill: { body: 'owl', main: 'slate', sub: 'cream', acc: 'amber', bg: ['#3c3f66', '#12142c'], add: () => ACC.scroll(256, 420, -8) + ACC.prop(256, 110, 0.8) }
};
function buildCaptain(id) {
  const o = CAPTAINS[id];
  const fig = BODY[o.body](o) + (o.add ? o.add() : ''), f = o.fit || [-36, 30, 1.12];
  const rivets = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return `<circle cx="${(256 + Math.cos(a) * 226).toFixed(1)}" cy="${(256 + Math.sin(a) * 226).toFixed(1)}" r="6" fill="#5b3320"/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">\n<!-- 船长 ${id}｜StarTideDock-Web 自制参数化矢量稿（tools/gen-art.js 生成），原创绘制 -->\n<defs>${defs(o)}<radialGradient id="bg" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="${o.bg[0]}"/><stop offset="1" stop-color="${o.bg[1]}"/></radialGradient><clipPath id="cp"><circle cx="256" cy="256" r="206"/></clipPath></defs>\n` +
    `<circle cx="256" cy="256" r="244" fill="url(#cu)"/><circle cx="256" cy="256" r="244" fill="none" stroke="#3a1d0a" stroke-width="6"/>${rivets}<circle cx="256" cy="256" r="208" fill="url(#bg)" stroke="#f5bd80" stroke-width="5"/>` +
    `<g clip-path="url(#cp)"><ellipse cx="170" cy="150" rx="150" ry="90" fill="#fff3d6" fill-opacity=".10"/><g transform="translate(${f[0]} ${f[1]}) scale(${f[2]})">${fig}</g></g>\n</svg>\n`;
}

function build(id) {
  const o = CREW[id];
  let inner = BODY[o.body](o) + (o.add ? o.add() : '');
  if (o.scale) inner = `<g transform="translate(${256 * (1 - o.scale)} ${440 * (1 - o.scale)}) scale(${o.scale})">${inner}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1536" viewBox="0 0 512 512">\n<!-- ${id}｜StarTideDock-Web 自制参数化矢量稿（tools/gen-art.js 生成），原创绘制 -->\n<defs>${defs(o)}</defs>\n${inner}\n</svg>\n`;
}

if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  const made = [];
  Object.keys(CREW).forEach((id) => { if (KEEP.indexOf(id) >= 0) return; fs.writeFileSync(path.join(OUT, id + '.svg'), build(id)); made.push(id); });
  console.log('已生成 ' + made.length + ' 张：' + made.join(' '));
  const CO = path.resolve(__dirname, '..', 'assets', 'captains'); fs.mkdirSync(CO, { recursive: true });
  Object.keys(CAPTAINS).forEach((id) => fs.writeFileSync(path.join(CO, id + '.svg'), buildCaptain(id)));
  console.log('船长徽章 ' + Object.keys(CAPTAINS).length + ' 张');
}
module.exports = { CREW, CAPTAINS, BODY, ACC, PAL, build, buildCaptain, KEEP };
