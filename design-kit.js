'use strict';

/* ---------- Design kit: общий редактор дизайна для Booster Studio и Card Studio ----------
   Поверхности (обёртки, карты) с фоном и элементами: надписи (text), рамки-плашки (frame),
   фигуры (shape: круг, звезда, взрыв, треугольник, линия) и картинки (image — фото или логотип целиком, с прозрачностью).
   Фон и заливка рамки — «краска» (paint): цвет, шаблон или фото из Materials.
   Здесь: шрифты, шаблоны, отрисовка (одна для превью и печати), SVG-превью элементов, правка текста
   прямо на поверхности, перетаскивание/размер/поворот, зум холста, общая часть боковой панели.
   Продукт объявляет DESIGN = {
     noun,                  // 'wrapper' / 'card' — в подсказках
     boxName,               // как называть рамку-плашку в панели ('Frame' / 'Box')
     items(), active(),     // все поверхности ({ id, bg, els }) и текущая
     activate(id),          // сделать текущей (state.active)
     newAt(item),           // { x, y } — куда ставить новые элементы
     bounds(item),          // { x, y, w, h } — видимая поверхность в координатах элементов (для вставки)
     bgSize(item),          // { w, h } — прямоугольник фона (для перетаскивания фото)
     origin(item),          // { ox, oy } — где начало координат элементов внутри поверхности (px превью = мм·k)
     paint(target, item),   // краска по имени из панели ('bg' и свои), кроме 'el' — заливки выбранной рамки
     paints(item),          // все краски поверхности кроме рамок-плашек (для Materials и экспорта)
     remove(item),          // необязательно: удалить поверхность (клавиша Delete, когда ничего не выбрано)
     pickTarget(),          // необязательно: куда класть фото по клику в Materials (по умолчанию 'bg')
     dropTarget(item, pt) } // необязательно: куда класть фото, брошенное в точку pt (мм)
   и сам рисует поверхности (renderSheets) в .bface[data-item=id] с canvas (фон) и svg[data-item] (элементы),
   вызывая beginRebuild() / endRebuild() вокруг перестройки и afterRender() в конце. */

const DPI = 300;
const PT = 25.4 / 72; // 1 pt в мм: размер шрифта хранится в мм, в панели — в пунктах
const fmt = v => +(+v).toFixed(1);
const opt = (v, cur, label = v) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
// шрифты (Google Fonts в index.html): w — обычное начертание, b — жирное (если есть);
// caps — в шрифте только заглавные буквы (строчные выглядят так же), в списке это подписано
const FONTS = {
  'Ubuntu Sans': { w: 500, b: 700 }, 'Bebas Neue': { w: 400, caps: true }, 'Anton': { w: 400 }, 'Bungee': { w: 400, caps: true },
  'Luckiest Guy': { w: 400, caps: true }, 'Righteous': { w: 400 }, 'Permanent Marker': { w: 400 }, 'Pacifico': { w: 400 },
  'Playfair Display': { w: 400, b: 800 }, 'Press Start 2P': { w: 400 },
};
const fontWeight = el => { const F = FONTS[el.font] || FONTS['Ubuntu Sans']; return el.bold && F.b ? F.b : F.w; };

/* ---------- Шаблоны фона: рисуются в мм по прямоугольнику R двумя цветами ----------
   o — настройки краски: s — размер узора, cx/cy — центр (в мм), a — угол (рад, для шаблонов, что крутят сами),
   seed — раскладка россыпи, img/p — картинка для плитки. p у шаблона — какие настройки показывать:
   s — размер, a — угол (кроме own — поворачивает drawTemplate), c — центр, r — «перемешать».
   Россыпь — от seed, поэтому в превью и при печати одна и та же. */
const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const fillAll = (c, R, col) => { c.fillStyle = col; c.fillRect(R.x, R.y, R.w, R.h); };
const star4 = (c, x, y, r) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.28 : r; c.lineTo(x + q * Math.sin(a), y - q * Math.cos(a)); } c.closePath(); c.fill(); };
const TEMPLATES = {
  rays: { name: 'Sunburst', p: 'sac', own: true, c0: [0.5, 0.42], draw(c, R, c1, c2, o) {
    fillAll(c, R, c1);
    const rad = Math.hypot(R.w, R.h) * 1.5, n = 2 * Math.max(3, Math.round(14 / o.s));
    c.fillStyle = c2;
    for (let i = 0; i < n; i += 2) { c.beginPath(); c.moveTo(o.cx, o.cy); c.arc(o.cx, o.cy, rad, o.a + i / n * 2 * Math.PI, o.a + (i + 1) / n * 2 * Math.PI); c.closePath(); c.fill(); }
  } },
  gradient: { name: 'Gradient', p: 'a', own: true, draw(c, R, c1, c2, o) {
    // направление: 0° — сверху вниз; длина — во всю область при любом угле
    const sx = -Math.sin(o.a), sy = Math.cos(o.a), half = Math.abs(sx) * R.w / 2 + Math.abs(sy) * R.h / 2, mx = R.x + R.w / 2, my = R.y + R.h / 2;
    const g = c.createLinearGradient(mx - sx * half, my - sy * half, mx + sx * half, my + sy * half); g.addColorStop(0, c1); g.addColorStop(1, c2);
    c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
  } },
  glow: { name: 'Glow', p: 'sc', c0: [0.5, 0.45], draw(c, R, c1, c2, o) {
    const g = c.createRadialGradient(o.cx, o.cy, 0, o.cx, o.cy, Math.max(R.w, R.h) * 0.7 * o.s);
    g.addColorStop(0, c2); g.addColorStop(1, c1);
    c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
  } },
  stripes: { name: 'Stripes', p: 'sa', draw(c, R, c1, c2, o) {
    fillAll(c, R, c1);
    const D = Math.hypot(R.w, R.h), P = 8 * o.s;
    c.save(); c.translate(R.x + R.w / 2, R.y + R.h / 2); c.rotate(-Math.PI / 4); c.fillStyle = c2;
    for (let x = -D; x < D; x += P) c.fillRect(x, -D, P / 2, 2 * D);
    c.restore();
  } },
  dots: { name: 'Dots', p: 'sa', draw(c, R, c1, c2, o) {
    fillAll(c, R, c1); c.fillStyle = c2;
    const P = 6 * o.s, r = 1.4 * o.s;
    for (let j = 0, y = R.y; y < R.y + R.h + P; y += P, j++) for (let x = R.x + (j % 2) * P / 2; x < R.x + R.w + P; x += P) { c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill(); }
  } },
  checker: { name: 'Checker', p: 'sa', draw(c, R, c1, c2, o) {
    fillAll(c, R, c1); c.fillStyle = c2;
    const P = 8 * o.s;
    for (let j = 0, y = R.y; y < R.y + R.h; y += P, j++) for (let x = R.x + (j % 2) * P; x < R.x + R.w; x += 2 * P) c.fillRect(x, y, P, P);
  } },
  halftone: { name: 'Halftone', p: 'sa', draw(c, R, c1, c2, o) {
    fillAll(c, R, c1); c.fillStyle = c2;
    const P = 4 * o.s;
    for (let j = 0, y = R.y; y < R.y + R.h + P; y += P, j++) {
      const r = (0.15 + 1.85 * clamp((y - R.y) / R.h, 0, 1)) * o.s;
      for (let x = R.x + (j % 2) * P / 2; x < R.x + R.w + P; x += P) { c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill(); }
    }
  } },
  waves: { name: 'Waves', p: 'sa', draw(c, R, c1, c2, o) {
    fillAll(c, R, c1);
    const P = 8 * o.s, step = Math.max(0.5, o.s);
    c.strokeStyle = c2; c.lineWidth = 2.2 * o.s; c.lineCap = 'round';
    for (let y = R.y; y < R.y + R.h + P; y += P) {
      c.beginPath();
      for (let x = R.x - 2; x <= R.x + R.w + 2 + step; x += step) c[x === R.x - 2 ? 'moveTo' : 'lineTo'](x, y + Math.sin(x / (5 * o.s)) * 1.8 * o.s);
      c.stroke();
    }
  } },
  holo: { name: 'Holo', p: 'sar', draw(c, R, c1, c2, o) {
    // радужный перелив по диагонали, оттенок цветом 1, блики цветом 2
    const P = 45 * o.s, g = c.createLinearGradient(R.x, R.y, R.x + R.w, R.y + R.h * 0.6), n = Math.max(1, Math.hypot(R.w, R.h) / P);
    for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `hsl(${(i / 12 * 360 * n) % 360}, 85%, 78%)`);
    c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
    c.save(); c.globalAlpha = 0.28; fillAll(c, R, c1); c.restore();
    const sh = c.createLinearGradient(R.x, R.y + R.h, R.x + R.w, R.y);
    [[0.3, 0], [0.38, 0.55], [0.44, 0], [0.62, 0], [0.67, 0.35], [0.71, 0]].forEach(([t, a]) => sh.addColorStop(t, `rgba(255,255,255,${a})`));
    c.fillStyle = sh; c.fillRect(R.x, R.y, R.w, R.h);
    const rnd = rng(o.seed); c.fillStyle = c2;
    for (let i = 0, n2 = Math.round(R.w * R.h / (18 * o.s) ** 2); i < n2; i++) star4(c, R.x + rnd() * R.w, R.y + rnd() * R.h, (0.4 + rnd() * 1.4) * o.s);
  } },
  speed: { name: 'Speed lines', p: 'scr', c0: [0.5, 0.42], draw(c, R, c1, c2, o) {
    // штрихи от края к центру; размер — пустое место в середине
    fillAll(c, R, c1);
    const rnd = rng(o.seed), far = Math.hypot(R.w, R.h) * 1.2, r0 = Math.min(R.w, R.h) * 0.3 * o.s;
    c.fillStyle = c2;
    for (let i = 0; i < 140; i++) {
      const a = rnd() * 2 * Math.PI, ri = r0 * (0.75 + rnd() * 0.9), w = (0.25 + rnd() * 1.1) * Math.PI / 180;
      c.beginPath(); c.moveTo(o.cx + ri * Math.cos(a), o.cy + ri * Math.sin(a));
      c.lineTo(o.cx + far * Math.cos(a - w), o.cy + far * Math.sin(a - w)); c.lineTo(o.cx + far * Math.cos(a + w), o.cy + far * Math.sin(a + w));
      c.closePath(); c.fill();
    }
  } },
  sparkles: { name: 'Sparkles', p: 'sr', draw(c, R, c1, c2, o) {
    fillAll(c, R, c1);
    const rnd = rng(o.seed); c.fillStyle = c2;
    for (let i = 0, n = Math.round(R.w * R.h / (9 * o.s) ** 2); i < n; i++) {
      const x = R.x + rnd() * R.w, y = R.y + rnd() * R.h, k = rnd();
      if (k < 0.45) { c.beginPath(); c.arc(x, y, 0.35 * o.s, 0, 2 * Math.PI); c.fill(); }
      else star4(c, x, y, (0.8 + 2.4 * (k - 0.45)) * o.s * (k > 0.9 ? 1.8 : 1));
    }
  } },
  chevron: { name: 'Chevron', p: 'sa', draw(c, R, c1, c2, o) {
    fillAll(c, R, c1);
    const P = 10 * o.s;
    c.strokeStyle = c2; c.lineWidth = P / 4; c.lineJoin = 'miter'; c.miterLimit = 10;
    for (let y = R.y - P; y < R.y + R.h + P; y += P / 2) {
      c.beginPath();
      for (let i = 0, x = R.x - P; x <= R.x + R.w + P; x += P / 2, i++) c.lineTo(x, y + (i % 2 ? P / 4 : -P / 4));
      c.stroke();
    }
  } },
  harlequin: { name: 'Harlequin', p: 'sa', draw(c, R, c1, c2, o) {
    // ромбы цветом 2 по чётным рядам; промежутки между ними — ромбы цветом 1
    fillAll(c, R, c1); c.fillStyle = c2;
    const W = 10 * o.s, H = 14 * o.s;
    for (let y = R.y - H; y < R.y + R.h + H; y += H) for (let x = R.x - W; x < R.x + R.w + W; x += W) {
      c.beginPath(); c.moveTo(x, y - H / 2); c.lineTo(x + W / 2, y); c.lineTo(x, y + H / 2); c.lineTo(x - W / 2, y); c.closePath(); c.fill();
    }
  } },
  plaid: { name: 'Plaid', p: 'sa', draw(c, R, c1, c2, o) {
    fillAll(c, R, c1);
    const P = 16 * o.s;
    c.fillStyle = c2;
    c.save(); c.globalAlpha = 0.45;
    for (let y = R.y; y < R.y + R.h; y += P) c.fillRect(R.x, y, R.w, P * 0.38);
    for (let x = R.x; x < R.x + R.w; x += P) c.fillRect(x, R.y, P * 0.38, R.h);
    c.globalAlpha = 0.7;
    for (let y = R.y + P * 0.62; y < R.y + R.h; y += P) c.fillRect(R.x, y, R.w, P * 0.04);
    for (let x = R.x + P * 0.62; x < R.x + R.w; x += P) c.fillRect(x, R.y, P * 0.04, R.h);
    c.restore();
  } },
  grain: { name: 'Grain', p: 'sr', draw(c, R, c1, c2, o) {
    // бумажное зерно: мелкие крапинки цветом 2
    fillAll(c, R, c1);
    const rnd = rng(o.seed), q = 0.9 * o.s; c.fillStyle = c2;
    for (let i = 0, n = Math.round(R.w * R.h / q / q * 0.6); i < n; i++) {
      const d = (0.18 + rnd() * 0.4) * o.s; c.globalAlpha = 0.35 + rnd() * 0.6;
      c.fillRect(R.x + rnd() * R.w, R.y + rnd() * R.h, d, d);
    }
    c.globalAlpha = 1;
  } },
  tile: { name: 'Tile image', p: 'sa', draw(c, R, c1, c2, o) {
    // картинка из Materials плиткой; цвет 1 — подложка под прозрачными местами
    fillAll(c, R, c1);
    if (!o.img) return;
    const w = 20 * o.s, h = w * o.p.h / o.p.w;
    for (let j = 0, y = R.y; y < R.y + R.h; y += h, j++) for (let x = R.x - (j % 2) * w / 2; x < R.x + R.w; x += w) c.drawImage(o.img, x, y, w, h);
  } },
};
// шаблон с настройками краски; угол для шаблонов без own — поворот всего узора вокруг центра области
function drawTemplate(c, bg, R, imgFor) {
  const T = TEMPLATES[bg.tpl], a = (bg.ta || 0) * Math.PI / 180, [dx, dy] = T.c0 || [0.5, 0.5];
  const p = bg.tile && photos.get(bg.tile);
  const o = { s: bg.ts || 1, a, seed: bg.seed || 1, cx: R.x + R.w * (bg.tcx ?? dx), cy: R.y + R.h * (bg.tcy ?? dy), p, img: p && imgFor(bg.tile) };
  if (T.own || !T.p.includes('a') || !a) return T.draw(c, R, bg.c1, bg.c2, o);
  const cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)), w = R.w * cs + R.h * sn, h = R.w * sn + R.h * cs;
  c.save(); c.beginPath(); c.rect(R.x, R.y, R.w, R.h); c.clip();
  c.translate(R.x + R.w / 2, R.y + R.h / 2); c.rotate(a);
  T.draw(c, { x: -w / 2, y: -h / 2, w, h }, bg.c1, bg.c2, o);
  c.restore();
}

/* ---------- Краски и элементы ---------- */
// фото: fx/fy — точка снимка в центре области, zoom, rot — поворот на 90°, mirror — отражение, angle — наклон −45…45°
const newBg = (kind = 'color', color = '#e2337f', over = {}) => ({ kind, color, tpl: 'rays', c1: '#e2337f', c2: '#f26aa6', photo: null, fx: 0.5, fy: 0.5, zoom: 1, rot: 0, mirror: false, angle: 0, layered: true, ts: 1, ta: 0, tcx: null, tcy: null, seed: 1 + Math.floor(Math.random() * 1e6), tile: null, ...over });
const newText = (x, y, over = {}) => ({ id: uid(), kind: 'text', x, y, text: 'Text', font: 'Ubuntu Sans', size: 8, color: '#ffffff', bold: false, align: 'center', outline: '#1f1d1a', outlineW: 0, rot: 0, ...over });
// paint — заливка рамки, устроена как фон: цвет, шаблон или фото (fillA — её прозрачность)
const newFrame = (x, y, over = {}) => ({ id: uid(), kind: 'frame', x, y, w: 50, h: 14, r: 3, paint: newBg('color', '#1f1d1a'), fillA: 0.75, border: '#ffffff', borderW: 0.6, rot: 0, ...over });
// фигуры: заливка — краска (как у рамки), обводка — border; у линии только обводка
const SHAPES = { ellipse: ['●', 'Circle'], star: ['★', 'Star'], burst: ['✸', 'Burst'], triangle: ['▲', 'Triangle'], line: ['—', 'Line'] };
const newShape = (shape, x, y, over = {}) => ({ id: uid(), kind: 'shape', shape, x, y, w: shape === 'line' ? 40 : 24, h: shape === 'line' ? 0 : 24,
  paint: newBg('color', '#ffd23f'), fillA: 1, border: '#1f1d1a', borderW: shape === 'line' ? 0.8 : 0, rot: 0, ...over });
// картинка: фото или логотип целиком (без обрезки), w — ширина в мм, высота — по пропорциям снимка
const newImage = (x, y, photo = null) => ({ id: uid(), kind: 'image', x, y, w: 30, photo, opacity: 1, mirror: false, rot: 0 });
const hasPaint = el => el.kind === 'frame' || el.kind === 'shape';
// элементы под рамкой карты держатся в начале списка (в своём порядке)
const sortUnder = item => { item.els = [...item.els.filter(e => e.under), ...item.els.filter(e => !e.under)]; };
const imgAspect = el => { const p = el.photo && photos.get(el.photo); return p ? p.h / p.w : 0.75; };
// старые рамки: заливка была только цветом (fill)
// фон краски — цвет или шаблон, фото — отдельный слой поверх (layered). Раньше фото было третьим видом фона:
// такое фото остаётся поверх цвета, а фото, спрятанное переключением на цвет или шаблон, убирается
const upgradePaint = bg => !bg || bg.layered ? bg
  : { ...bg, kind: bg.kind === 'template' ? 'template' : 'color', photo: bg.kind === 'photo' ? bg.photo : null, layered: true };
const upgradeEl = el => { if (el.kind === 'frame' && !el.paint) { el = { ...el, paint: newBg('color', el.fill || '#1f1d1a') }; delete el.fill; } return hasPaint(el) ? { ...el, paint: upgradePaint(el.paint) } : el; };
// все краски поверхности, включая заливки рамок-плашек
const paintsOf = item => [...(DESIGN.paints?.(item) || [item.bg]), ...item.els.filter(hasPaint).map(e => e.paint)];
// все фото поверхности: в красках и в картинках-элементах
const tileOf = bg => bg.kind === 'template' && bg.tpl === 'tile' ? bg.tile : null;
const photosOf = item => [...paintsOf(item).flatMap(bg => [bg.photo, tileOf(bg)]), ...item.els.filter(e => e.kind === 'image').map(e => e.photo)].filter(Boolean);

/* ---------- Отрисовка (одна для превью и печати; координаты в мм) ---------- */
// ширина текста шрифтом надписи
function lineWidth(el, text) {
  measureCtx.font = `${fontWeight(el)} 100px "${el.font}"`;
  return measureCtx.measureText(text).width * el.size / 100;
}
// строки надписи: базовые линии и рамка выделения
function textBox(el) {
  const lines = String(el.text).split('\n'), lh = el.size * 1.18, h = lh * lines.length;
  const w = Math.max(1, ...lines.map(t => lineWidth(el, t)));
  const ax = el.align === 'left' ? el.x - w / 2 : el.align === 'right' ? el.x + w / 2 : el.x;
  return { lines, w, h, ax, base: lines.map((_, i) => el.y - h / 2 + lh * (i + 0.5) + el.size * 0.35) };
}
const elBox = el => el.kind === 'text' ? textBox(el) : el.kind === 'image' ? { w: el.w, h: el.w * imgAspect(el) } : { w: el.w, h: Math.max(el.h, el.borderW, 2) };
// контур фигуры — путь SVG в координатах поверхности (тот же путь рисует и холст: new Path2D)
function shapeD(el) {
  const { x: cx, y: cy } = el, rx = el.w / 2, ry = el.h / 2;
  if (el.shape === 'ellipse') return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
  if (el.shape === 'triangle') return `M${cx} ${cy - ry}L${cx + rx} ${cy + ry}L${cx - rx} ${cy + ry}Z`;
  if (el.shape === 'line') return `M${cx - rx} ${cy}L${cx + rx} ${cy}`;
  const n = el.shape === 'star' ? 5 : 14, inner = el.shape === 'star' ? 0.45 : 0.72;
  let d = '';
  for (let i = 0; i < 2 * n; i++) { const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? inner : 1; d += `${i ? 'L' : 'M'}${cx + Math.cos(a) * rx * r} ${cy + Math.sin(a) * ry * r}`; }
  return d + 'Z';
}
// фото «cover» по прямоугольнику R, с зумом, поворотом на 90°, отражением и наклоном; зажимает фокус.
// С наклоном фото должно закрыть габарит области, повёрнутой в систему фото (BW×BH), — тогда углы не оголяются
function bgFit(bg, R, p) {
  const a = (bg.angle || 0) * Math.PI / 180, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
  const BW = R.w * ca + R.h * sa, BH = R.w * sa + R.h * ca;
  const [pw, ph] = rotDims(p, bg.rot), s = Math.max(BW / pw, BH / ph) * bg.zoom;
  const hx = BW / 2 / (pw * s), hy = BH / 2 / (ph * s);
  // больше области — фото не отходит от края (нет пустоты); меньше (zoom < 1) — фото не выходит за область
  const lim = (f, h) => h <= 0.5 ? clamp(f, h, 1 - h) : clamp(f, 1 - h, h);
  bg.fx = lim(bg.fx, hx); bg.fy = lim(bg.fy, hy);
  return { s, dw: pw * s, dh: ph * s };
}
// zoom, при котором фото видно целиком (вписано в область), и меньше которого уменьшать не дают
const ZOOM_MIN = 0.2;
function fitWholeZoom(bg, R) {
  const p = photos.get(bg.photo); if (!p) return 1;
  const a = (bg.angle || 0) * Math.PI / 180, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
  const BW = R.w * ca + R.h * sa, BH = R.w * sa + R.h * ca, [pw, ph] = rotDims(p, bg.rot);
  return Math.max(ZOOM_MIN, Math.min(BW / pw, BH / ph) / Math.max(BW / pw, BH / ph));
}
function drawBg(c, bg, R, imgFor) {
  // сначала фон (шаблон или цвет), потом фото поверх — сквозь прозрачные места PNG виден фон
  if (bg.kind === 'template' && TEMPLATES[bg.tpl]) drawTemplate(c, bg, R, imgFor);
  else { c.fillStyle = bg.color; c.fillRect(R.x, R.y, R.w, R.h); }
  const p = bg.photo && photos.get(bg.photo), img = p && imgFor(bg.photo);
  if (!img) return;
  const { s, dw, dh } = bgFit(bg, R, p);
  c.save();
  c.translate(R.x + R.w / 2, R.y + R.h / 2);
  c.rotate((bg.angle || 0) * Math.PI / 180); // наклон вокруг центра области
  c.translate(-bg.fx * dw + dw / 2, -bg.fy * dh + dh / 2);
  if (bg.mirror) c.scale(-1, 1);
  c.rotate((bg.rot || 0) * Math.PI / 180);
  c.drawImage(img, -p.w * s / 2, -p.h * s / 2, p.w * s, p.h * s);
  c.restore();
}
const frameRect = el => ({ x: el.x - el.w / 2, y: el.y - el.h / 2, w: el.w, h: el.h });
function drawEl(c, el, imgFor) {
  c.save();
  c.translate(el.x, el.y); c.rotate((el.rot || 0) * Math.PI / 180); c.translate(-el.x, -el.y);
  if (el.kind === 'frame') {
    const R = frameRect(el), r = Math.min(el.r, el.w / 2, el.h / 2);
    c.save(); c.beginPath(); c.roundRect(R.x, R.y, R.w, R.h, r); c.clip();
    c.globalAlpha = el.fillA; drawBg(c, el.paint, R, imgFor);
    c.restore();
    if (el.borderW > 0) { c.beginPath(); c.roundRect(R.x, R.y, R.w, R.h, r); c.lineWidth = el.borderW; c.strokeStyle = el.border; c.stroke(); }
  } else if (el.kind === 'shape') {
    const path = new Path2D(shapeD(el));
    if (el.shape !== 'line') { c.save(); c.clip(path); c.globalAlpha = el.fillA; drawBg(c, el.paint, frameRect(el), imgFor); c.restore(); }
    if (el.borderW > 0) { c.lineWidth = el.borderW; c.strokeStyle = el.border; c.lineJoin = 'round'; c.lineCap = el.cap || 'round'; c.stroke(path); }
  } else if (el.kind === 'image') {
    const img = el.photo && imgFor(el.photo), h = el.w * imgAspect(el);
    if (img) { c.globalAlpha = el.opacity; c.translate(el.x, el.y); if (el.mirror) c.scale(-1, 1); c.drawImage(img, -el.w / 2, -h / 2, el.w, h); }
  } else {
    const T = textBox(el);
    c.font = `${fontWeight(el)} ${el.size}px "${el.font}"`;
    c.textAlign = { left: 'left', center: 'center', right: 'right' }[el.align]; c.textBaseline = 'alphabetic';
    c.lineJoin = 'round';
    T.lines.forEach((t, i) => {
      if (el.outlineW > 0) { c.lineWidth = el.outlineW * 2; c.strokeStyle = el.outline; c.strokeText(t, T.ax, T.base[i]); }
      c.fillStyle = el.color; c.fillText(t, T.ax, T.base[i]);
    });
  }
  c.restore();
}
// Перед печатью: полные фото (а не превью) и шрифты надписей
async function prepareAssets(list) {
  const bmps = new Map(), fonts = new Set();
  for (const item of list) {
    for (const id of photosOf(item))
      if (photos.has(id) && !bmps.has(id)) bmps.set(id, await createImageBitmap(photos.get(id).blob));
    item.els.forEach(el => { if (el.kind === 'text') fonts.add(`${fontWeight(el)} 20px "${el.font}"`); });
  }
  await Promise.all([...fonts].map(f => document.fonts.load(f)));
  return id => bmps.get(id) || null;
}

/* ---------- Состояние редактора ---------- */
let exportPanel = false;
// режим «двигать фото в заливке»: target краски ('el' — выбранный элемент, или краска продукта, напр. рамка карты).
// Пока он включён, перетаскивание по поверхности двигает это фото, колёсико — масштабирует
let panMode = null;
const panRect = (t, item) => { const el = t === 'el' ? selEl() : null; return el ? { w: el.w, h: el.h, rot: el.rot || 0 } : { ...(DESIGN.paintRect?.(t, item) || DESIGN.bgSize(item)), rot: 0 }; };
const panPaint = () => { const bg = panMode && paintOf(panMode); return bg?.photo && photos.has(bg.photo) ? bg : null; };
// подсказка над холстом, пока включён режим двигания фото
let panHint = null;
function setPanMode(t) {
  if (!panHint) { panHint = Object.assign(document.createElement('div'), { className: 'pan-hint', innerHTML: 'Moving the picture — drag to move, scroll to zoom · <b>Esc</b> or double-click to finish' }); sheets.parentElement.append(panHint); } panMode = t; document.body.classList.toggle('pan-mode', !!t); renderSheets(); renderPanel(); }
let selected = null;    // id выбранной надписи или рамки (на текущей поверхности)
let editing = null;     // id надписи, которая сейчас правится прямо на поверхности
let viewScaleNow = 1;   // px на мм текущей поверхности в превью — для поля ввода поверх надписи
let svgK = 1;           // px на мм поверхности, которая сейчас собирается в SVG — для разрешения заливок рамок
let caret = null;       // выделение в поле ввода — сохраняется, если превью перерисовалось во время правки
let rebuilding = false; // превью пересобирается: «уход фокуса» с удаляемого поля ввода — не конец правки
const selEl = () => selected && DESIGN.active().els.find(e => e.id === selected);
const sheets = $('#sheets');
const faceOf = id => sheets.querySelector(`.bface[data-item="${id}"]`);
function setActiveItem(id) {
  if (id === DESIGN.active().id || !DESIGN.items().some(x => x.id === id)) return false;
  if (editing) finishEdit();
  DESIGN.activate(id); selected = null; exportPanel = false;
  return true;
}

/* ---------- Превью ---------- */
const imgCache = new Map();
function previewImg(id) {
  let im = imgCache.get(id);
  if (!im) {
    const p = photos.get(id);
    if (!p) return null;
    // превью снимков в Materials — JPEG, без прозрачности; у PNG/WebP/GIF берём оригинал,
    // чтобы сквозь прозрачные места был виден цвет заливки, как при печати
    im = new Image(); im.onload = () => renderSheets(); im.src = /png|webp|gif|avif/.test(p.blob?.type || '') ? origUrl(id) : p.url; imgCache.set(id, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}
// зум холста: 1 — поверхности целиком в окне; больше — крупнее, прокручиваются
let zoom = 1;
const ZOOM = [0.5, 6];
function setZoom(z, cx, cy) {
  const old = zoom;
  zoom = clamp(Math.round(z * 100) / 100, ...ZOOM);
  if (zoom === old) return;
  // точка под курсором (или центр окна) остаётся на месте
  const r = sheets.getBoundingClientRect(), ax = (cx ?? r.left + r.width / 2) - r.left, ay = (cy ?? r.top + r.height / 2) - r.top;
  const sx = sheets.scrollLeft + ax, sy = sheets.scrollTop + ay, f = zoom / old;
  renderSheets();
  sheets.scrollLeft = sx * f - ax; sheets.scrollTop = sy * f - ay;
}
function viewK(wmm, hmm) {
  const pad = matchMedia('(max-width: 1100px)').matches ? 16 : 48;
  return Math.max(1, Math.min((sheets.clientWidth - pad) / wmm, (sheets.clientHeight - pad - 28) / hmm));
}
const fillCache = new Map();
function frameFillUrl(el) {
  const pw = Math.max(1, Math.round(el.w * svgK * devicePixelRatio)), ph = Math.max(1, Math.round(el.h * svgK * devicePixelRatio));
  const ready = [el.paint.photo, tileOf(el.paint)].every(id => !id || !!previewImg(id));
  const key = JSON.stringify([el.paint, el.w, el.h, pw, ph, ready]), hit = fillCache.get(el.id);
  if (hit?.key === key) return hit.url;
  const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
  const c = cv.getContext('2d'); c.scale(pw / el.w, ph / el.h);
  drawBg(c, el.paint, { x: 0, y: 0, w: el.w, h: el.h }, previewImg);
  const url = cv.toDataURL('image/png');
  fillCache.set(el.id, { key: JSON.stringify([el.paint, el.w, el.h, pw, ph, ready]), url }); // fx/fy могли поджаться при отрисовке
  return url;
}
// картинки-элементы в превью — из оригинала (превью снимков в JPEG, без прозрачности)
const origUrls = new Map();
const origUrl = id => { if (!origUrls.has(id)) origUrls.set(id, URL.createObjectURL(photos.get(id).blob)); return origUrls.get(id); };
function elSvg(el) {
  const tr = (el.rot ? ` transform="rotate(${el.rot} ${el.x} ${el.y})"` : '') + (el.id === editing ? ' opacity="0"' : '');
  if (el.kind === 'shape') {
    const d = shapeD(el), R = frameRect(el);
    const border = el.borderW > 0 ? `<path d="${d}" fill="none" stroke="${esc(el.border)}" stroke-width="${el.borderW}" stroke-linejoin="round" stroke-linecap="${el.cap || 'round'}"/>` : '';
    const fill = el.shape === 'line' ? `<path d="${d}" stroke="transparent" stroke-width="${Math.max(3, el.borderW)}"/>` // широкая невидимая полоса — чтобы линию было легко схватить
      : el.paint.kind === 'color' && !el.paint.photo ? `<path d="${d}" fill="${esc(el.paint.color)}" fill-opacity="${el.fillA}"/>`
      : `<clipPath id="fc-${el.id}"><path d="${d}"/></clipPath><image href="${frameFillUrl(el)}" x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" preserveAspectRatio="none" clip-path="url(#fc-${el.id})" opacity="${el.fillA}"/>`;
    return `<g data-el="${el.id}"${tr}>${fill}${border}</g>`;
  }
  if (el.kind === 'image') {
    const h = el.w * imgAspect(el), x0 = el.x - el.w / 2, y0 = el.y - h / 2;
    if (!el.photo || !photos.has(el.photo)) return `<g data-el="${el.id}"${tr}><rect x="${x0}" y="${y0}" width="${el.w}" height="${h}" class="img-empty"/><text x="${el.x}" y="${el.y + 1}" class="img-empty-t">Image</text></g>`;
    const mir = el.mirror ? ` transform="translate(${2 * el.x} 0) scale(-1 1)"` : '';
    return `<g data-el="${el.id}"${tr}><image href="${origUrl(el.photo)}" x="${x0}" y="${y0}" width="${el.w}" height="${h}" preserveAspectRatio="none" opacity="${el.opacity}"${mir}/></g>`;
  }
  if (el.kind === 'frame') {
    const R = frameRect(el), r = Math.min(el.r, el.w / 2, el.h / 2), box = `x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" rx="${r}"`;
    const border = el.borderW > 0 ? `<rect ${box} fill="none" stroke="${esc(el.border)}" stroke-width="${el.borderW}"/>` : '';
    const fill = el.paint.kind === 'color' && !el.paint.photo ? `<rect ${box} fill="${esc(el.paint.color)}" fill-opacity="${el.fillA}"/>`
      : `<clipPath id="fc-${el.id}"><rect ${box}/></clipPath><image href="${frameFillUrl(el)}" x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" preserveAspectRatio="none" clip-path="url(#fc-${el.id})" opacity="${el.fillA}"/>`;
    return `<g data-el="${el.id}"${tr}>${fill}${border}</g>`;
  }
  const T = textBox(el), anchor = { left: 'start', center: 'middle', right: 'end' }[el.align];
  return `<text data-el="${el.id}" font-family="'${esc(el.font)}'" font-weight="${fontWeight(el)}" font-size="${el.size}" fill="${esc(el.color)}" text-anchor="${anchor}"
    ${el.outlineW > 0 ? `stroke="${esc(el.outline)}" stroke-width="${el.outlineW * 2}" stroke-linejoin="round" paint-order="stroke"` : ''}${tr}>${
    T.lines.map((t, i) => `<tspan x="${T.ax}" y="${T.base[i]}">${esc(t) || ' '}</tspan>`).join('')}</text>`;
}
// рамка выделения: ручки размера на всех углах (у линии — на концах), сверху — ручка поворота.
// Рисуется поверх всего и не обрезается краем поверхности, поэтому ручки видны и за ней
function selSvg(el, k) {
  const B = elBox(el), pad = 1, hr = 6 / k, w = B.w + 2 * pad, h = B.h + 2 * pad, line = el.kind === 'shape' && el.shape === 'line';
  const corners = line ? [[-1, 0], [1, 0]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const top = el.y - h / 2, knob = top - 22 / k, a = (el.rot || 0) * Math.PI / 180;
  // курсор — по диагонали угла с учётом поворота элемента
  const cur = (sx, sy) => { const d = ((Math.atan2(sy, sx) + a) * 180 / Math.PI % 180 + 180) % 180; return d < 22.5 || d >= 157.5 ? 'ew-resize' : d < 67.5 ? 'nwse-resize' : d < 112.5 ? 'ns-resize' : 'nesw-resize'; };
  return `<g class="sel" transform="rotate(${el.rot || 0} ${el.x} ${el.y})"><rect x="${el.x - w / 2}" y="${top}" width="${w}" height="${h}" class="sel-box"/>
    <line x1="${el.x}" y1="${top}" x2="${el.x}" y2="${knob}" class="sel-stem"/>
    <circle cx="${el.x}" cy="${knob}" r="${hr}" class="sel-rot" data-handle="${el.id}" data-rot="1"><title>Drag to rotate (Shift — by 15°)</title></circle>
    ${corners.map(([sx, sy]) => `<circle cx="${el.x + sx * w / 2}" cy="${el.y + sy * h / 2}" r="${hr}" class="sel-handle" data-handle="${el.id}" data-corner="${sx},${sy}" style="cursor:${cur(sx, sy)}"/>`).join('')}</g>`;
}
// элементы поверхности и рамка выделения (только у текущей), k — px на мм
function itemElsSvg(item, k) {
  svgK = k;
  if (panMode && !panPaint()) { panMode = null; document.body.classList.remove('pan-mode'); } // фото убрали или сняли выделение
  const sel = item === DESIGN.active() ? selEl() : null;
  // элементы обрезаются по краю поверхности (как при печати), рамка выделения — нет
  // элементы «под рамкой» (у карт) видны только в окне картинки — рамка лежит поверх них
  const B = DESIGN.bounds(item), U = DESIGN.underClip?.(item), under = U ? item.els.filter(e => e.under) : [], over = U ? item.els.filter(e => !e.under) : item.els;
  // их рисует холст продукта вместе с рамкой (как при печати, без щели на стыке), здесь — прозрачные, чтобы их можно было схватить
  const underSvg = under.length ? `<clipPath id="under-${item.id}"><rect x="${U.x}" y="${U.y}" width="${U.w}" height="${U.h}" rx="${U.r}"/></clipPath><g clip-path="url(#under-${item.id})" opacity="0">${under.map(elSvg).join('')}</g>` : '';
  // B.r — скругление углов поверхности в превью (у карт)
  return `<clipPath id="surf-${item.id}"><rect x="${B.x}" y="${B.y}" width="${B.w}" height="${B.h}" rx="${B.r || 0}"/></clipPath><g clip-path="url(#surf-${item.id})">${underSvg}${over.map(elSvg).join('')}</g>`
    + (sel && sel.id !== editing ? selSvg(sel, k) : '');
}
function beginRebuild() {
  const old = sheets.querySelector('.text-edit');
  if (old && editing && !caret) caret = [old.selectionStart, old.selectionEnd];
  rebuilding = true;
}
function endRebuild() { rebuilding = false; }
function afterRender() { if (editing) { mountEditor(caret); caret = null; } }

/* ---------- Правка текста прямо на поверхности ----------
   Поле ввода лежит поверх надписи тем же шрифтом, размером, цветом и наклоном; надпись под ним скрыта.
   Enter — новая строка; Esc, Ctrl+Enter или клик мимо — готово. Пустая надпись удаляется. */
// насколько базовая линия поля ввода выше той, что у надписи на поверхности (в долях размера шрифта).
// Надпись ставит её в центр строки + 0.35 размера, а поле — по метрикам шрифта (у каждого шрифта по-своему)
function editorShift(el) {
  measureCtx.font = `${fontWeight(el)} 100px "${el.font}"`;
  const m = measureCtx.measureText('Hg'), A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent;
  return A > 0 ? 0.35 + (D - A) / 200 : 0;
}
function placeEditor(ta, el) {
  const { ox, oy } = DESIGN.origin(DESIGN.active()), T = textBox(el), k = viewScaleNow, padX = 1.5, padY = 0.6;
  const w = T.w + 2 * padX + el.size * 0.5, h = T.h + 2 * padY, d = editorShift(el) * el.size;
  const a = (el.rot || 0) * Math.PI / 180, sx = -Math.sin(a) * d, sy = Math.cos(a) * d; // сдвиг «вниз» по наклону надписи
  Object.assign(ta.style, {
    left: `${(ox + el.x - w / 2 + sx) * k}px`, top: `${(oy + el.y - h / 2 + sy) * k}px`, width: `${w * k}px`, height: `${h * k}px`,
    padding: `${padY * k}px ${padX * k}px`, fontFamily: `'${el.font}'`, fontWeight: fontWeight(el), fontSize: `${el.size * k}px`,
    color: el.color, textAlign: el.align, transform: el.rot ? `rotate(${el.rot}deg)` : '',
    webkitTextStroke: el.outlineW > 0 ? `${el.outlineW * 2 * k}px ${el.outline}` : '',
  });
}
function mountEditor(sel) {
  const el = selEl();
  if (!el || el.id !== editing || el.kind !== 'text') { editing = null; return; }
  const ta = document.createElement('textarea');
  ta.className = 'text-edit'; ta.value = el.text; ta.spellcheck = false; ta.setAttribute('aria-label', 'Text');
  faceOf(DESIGN.active().id).append(ta);
  placeEditor(ta, el);
  ta.addEventListener('input', () => { el.text = ta.value; placeEditor(ta, el); save(); });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); ta.blur(); }
  });
  // поле могли пересоздать при перерисовке — тогда «уход фокуса» со старого поля ничего не завершает
  ta.addEventListener('blur', () => { if (ta.isConnected && !rebuilding) finishEdit(); });
  ta.focus();
  if (sel === 'all') ta.select(); else if (sel) ta.setSelectionRange(sel[0], sel[1]); else ta.setSelectionRange(ta.value.length, ta.value.length);
}
function startEdit(id, selectAll) {
  editing = id; selected = id; caret = selectAll ? 'all' : null;
  renderSheets(); renderPanel();
  caret = null;
}
function finishEdit() {
  if (!editing) return;
  const item = DESIGN.active(), el = item.els.find(e => e.id === editing);
  editing = null;
  if (el && !el.text.trim()) { item.els = item.els.filter(e => e !== el); selected = null; }
  changed();
}

/* ---------- Боковая панель: краски и элементы ---------- */
// краска по имени: 'el' — заливка выбранной рамки, остальные — у продукта
const paintOf = target => target === 'el' ? selEl()?.paint : DESIGN.paint(target, DESIGN.active());
// куда ставится фото по клику в Materials: в выбранную рамку, иначе — куда скажет продукт (обычно фоном)
const pickTarget = () => { const el = selEl(); return el?.kind === 'image' ? 'img' : el && hasPaint(el) ? 'el' : DESIGN.pickTarget?.() || 'bg'; };
// редактор краски: цвет, шаблон или фото; target — какую краску он правит
function bgPanel(bg, title, hint, target = 'bg') {
  const kinds = [['color', 'Color'], ['template', 'Template']];
  let html = `<div class="sec" data-target="${target}"><h3>${title}</h3><div class="seg wide">${kinds.map(([k, l]) => `<button data-bgkind="${k}" class="${bg.kind === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
  const match = matchHtml(bg, target);
  if (bg.kind === 'template') {
    const T = TEMPLATES[bg.tpl] || TEMPLATES.rays, has = k => T.p.includes(k);
    html += `<div class="tpl-grid">${Object.entries(TEMPLATES).map(([id, t]) => `<button type="button" class="tpl-btn${bg.tpl === id ? ' active' : ''}" data-tpl="${id}" title="${t.name}"><canvas width="60" height="80"></canvas><span>${t.name}</span></button>`).join('')}</div>`;
    if (bg.tpl === 'tile') html += photos.size ? `<div class="f">Image to tile<div class="tile-pick">${[...photos.keys()].map(id => `<button type="button" class="${bg.tile === id ? 'active' : ''}" data-tile="${id}"><img src="${photos.get(id).url}" alt=""></button>`).join('')}</div></div>`
      : `<p class="note">Upload a photo or logo to Materials below to tile it.</p>`;
    html += `<div class="row"><label class="f">Color 1<input type="color" value="${esc(bg.c1)}" data-bg="c1"></label><label class="f">Color 2<input type="color" value="${esc(bg.c2)}" data-bg="c2"></label></div>
    <button class="btn" data-act="swapColors">⇅ Swap colors</button>${match}`;
    if (has('s')) html += `<label class="f">${bg.tpl === 'speed' ? 'Empty center' : bg.tpl === 'glow' ? 'Glow size' : bg.tpl === 'rays' ? 'Ray width' : 'Pattern size'}<input type="range" min="0.3" max="3" step="0.01" value="${bg.ts || 1}" data-bg="ts"></label>`;
    if (has('a')) html += `<label class="f"><span class="label-row">Pattern angle: <output class="tangle-out">${fmtAngle(bg.ta || 0)}</output><button type="button" class="icon-btn" data-act="ta0" title="Reset angle" aria-label="Reset angle">↺</button></span>
      <input type="range" min="-180" max="180" step="1" value="${bg.ta || 0}" data-bg="ta"></label>`;
    if (has('c')) { const [dx, dy] = T.c0 || [0.5, 0.5];
      html += `<div class="row"><label class="f">Center ←→<input type="range" min="0" max="1" step="0.005" value="${bg.tcx ?? dx}" data-bg="tcx"></label><label class="f">Center ↑↓<input type="range" min="0" max="1" step="0.005" value="${bg.tcy ?? dy}" data-bg="tcy"></label></div>
      <p class="note">${target === 'bg' ? 'Or drag the background (with a picture on top — hold Shift). ' : ''}<button type="button" class="linkish" data-act="tc0">Reset center</button></p>`; }
    if (has('r')) html += `<button class="btn" data-act="reseed">⟳ Shuffle</button>`;
  }
  else html += `<label class="f">Color<input type="color" value="${esc(bg.color)}" data-bg="color"></label>${match}`;
  // фото — отдельный слой поверх фона
  // фото из Materials — миниатюрами прямо здесь: клик ставит снимок в эту краску (повторный клик по выбранному — убирает)
  const pick = photos.size ? `<div class="tile-pick photo-pick">${[...photos.keys()].map(id => `<button type="button" class="${bg.photo === id ? 'active' : ''}" data-pickphoto="${id}" title="${bg.photo === id ? 'Remove this picture' : 'Use this picture'}"><img src="${photos.get(id).url}" alt=""></button>`).join('')}</div>`
    : `<p class="note">Upload photos to Materials below to put one here.</p>`;
  html += `<h4 class="sub">Picture on top</h4>${pick}`;
  html += bg.photo && photos.has(bg.photo) ? `<label class="f">Zoom<input type="range" min="${ZOOM_MIN}" max="5" step="0.01" value="${bg.zoom}" data-bg="zoom"></label>
    ${rotateRow('data-act')}
    <label class="f"><span class="label-row">Adjust angle: <output class="angle-out">${fmtAngle(bg.angle)}</output><button type="button" class="icon-btn" data-act="angle0" title="Reset angle" aria-label="Reset angle">↺</button></span>
      <input type="range" min="-45" max="45" step="0.5" value="${bg.angle || 0}" data-bg="angle"></label>
    ${target === 'bg' ? '' : `<button class="btn block${panMode === target ? ' armed' : ''}" data-act="panMode">${panMode === target ? '✓ Done moving the picture' : '✥ Move the picture with the mouse'}</button>`}
    <div class="row"><button class="btn" data-act="bgWhole" title="Zoom out until the whole picture fits">Fit whole picture</button><button class="btn" data-act="bgCenter">Reset framing</button></div>
    <button class="btn" data-act="bgRemove">Remove picture</button>
    <p class="note">${hint.move}</p>`
    : photos.size ? `<p class="note">Pick a photo above, or drag one from Materials onto the design.</p>` : '';
  return html + '</div>';
}
function elPanel(el) {
  const common = `<label class="f"><span class="label-row">Rotation: <output id="rotOut">${fmtAngle(el.rot)}</output><button type="button" class="icon-btn" data-act="rot0" title="Reset rotation">↺</button></span>
      <input type="range" min="-180" max="180" step="1" value="${el.rot || 0}" data-elp="rot"></label>
    <div class="row"><button class="btn" data-act="rot90l" title="Rotate 90° counterclockwise">↺ 90°</button><button class="btn" data-act="rot90r" title="Rotate 90° clockwise">90° ↻</button></div>
    <div class="row"><button class="btn" data-act="forward" title="Bring forward">↑ Forward</button><button class="btn" data-act="backward" title="Send backward${DESIGN.underClip?.(DESIGN.active()) ? ' (from the bottom — behind the frame)' : ''}">↓ Backward</button></div>
    ${DESIGN.underClip?.(DESIGN.active()) ? `<label class="f check"><input type="checkbox" data-elp="under" ${el.under ? 'checked' : ''}> Behind the ${DESIGN.frameName || 'frame'}</label>` : ''}
    <div class="row"><button class="btn" data-act="dupEl">Duplicate</button><button class="btn" data-act="copyEl" title="Copy (Ctrl+C) — then Paste on any ${DESIGN.noun}">Copy</button><button class="btn" data-act="delEl">Delete</button></div>`;
  const box = DESIGN.boxName || 'Frame';
  if (el.kind === 'image') return `<div class="sec">${panelTitle('Image', 'deselect')}
    ${el.photo ? '' : '<p class="note warn">Click a photo in Materials to put it here.</p>'}
    <label class="f">Width, mm<input type="number" min="2" max="300" step="0.5" value="${fmt(el.w)}" data-elp="w"></label>
    <label class="f">Opacity<input type="range" min="0" max="1" step="0.01" value="${el.opacity}" data-elp="opacity"></label>
    <button class="btn" data-act="imgMirror">⇆ Flip</button>
    ${common}
    <p class="note">Click another photo in Materials (or drop one onto the image) to replace it. PNG logos keep their transparency.</p></div>
    ${doneButton('deselect')}`;
  if (el.kind === 'shape') {
    const line = el.shape === 'line';
    return `<div class="sec">${panelTitle(SHAPES[el.shape]?.[1] || 'Shape', 'deselect')}
    <label class="f">Shape<select data-elp="shape">${Object.entries(SHAPES).map(([id, [icon, name]]) => opt(id, el.shape, `${icon} ${name}`)).join('')}</select></label>
    <div class="row"><label class="f">${line ? 'Length' : 'Width'}, mm<input type="number" min="1" max="300" step="0.5" value="${fmt(el.w)}" data-elp="w"></label>
    ${line ? '' : `<label class="f">Height, mm<input type="number" min="1" max="300" step="0.5" value="${fmt(el.h)}" data-elp="h"></label>`}</div>
    ${line ? '' : `<label class="f">Fill opacity<input type="range" min="0" max="1" step="0.01" value="${el.fillA}" data-elp="fillA"></label>`}
    <div class="row"><label class="f">${line ? 'Color' : 'Outline'}<input type="color" value="${esc(el.border)}" data-elp="border"></label>
    <label class="f">${line ? 'Thickness' : 'Outline'}, mm<input type="number" min="0" max="10" step="0.1" value="${el.borderW}" data-elp="borderW"></label></div>
    ${line ? `<label class="f">Ends<select data-elp="cap">${opt('round', el.cap || 'round', 'Round')}${opt('butt', el.cap || 'round', 'Flat — ends exactly at the length')}${opt('square', el.cap || 'round', 'Square — sticks out by half the thickness')}</select></label>` : ''}
    ${common}</div>
    ${line ? '' : bgPanel(el.paint, 'Fill', { move: 'Double-click the shape (or use the button above) and drag to move the photo inside it; scroll wheel over it to zoom.', pick: 'Click a photo in Materials while this shape is selected, or drop one onto it.' }, 'el')}
    ${doneButton('deselect')}`;
  }
  if (el.kind === 'frame') return `<div class="sec">${panelTitle(box, 'deselect')}
    <div class="row"><label class="f">Width, mm<input type="number" min="2" max="200" step="0.5" value="${fmt(el.w)}" data-elp="w"></label>
    <label class="f">Height, mm<input type="number" min="2" max="200" step="0.5" value="${fmt(el.h)}" data-elp="h"></label></div>
    <label class="f">Corner radius<input type="range" min="0" max="20" step="0.25" value="${el.r}" data-elp="r"></label>
    <label class="f">Fill opacity<input type="range" min="0" max="1" step="0.01" value="${el.fillA}" data-elp="fillA"></label>
    <div class="row"><label class="f">Border<input type="color" value="${esc(el.border)}" data-elp="border"></label>
    <label class="f">Border, mm<input type="number" min="0" max="5" step="0.1" value="${el.borderW}" data-elp="borderW"></label></div>
    ${common}</div>
    ${bgPanel(el.paint, 'Fill', { move: `Double-click the ${box.toLowerCase()} (or use the button above) and drag to move the photo inside it; scroll wheel over it to zoom.`, pick: `Click a photo in Materials while this ${box.toLowerCase()} is selected, or drop one onto it.` }, 'el')}
    ${doneButton('deselect')}`;
  return `<div class="sec">${panelTitle('Text', 'deselect')}
    <p class="note">Double-click the text on the ${DESIGN.noun} to type in place. Enter adds a line; Esc or a click outside finishes.</p>
    <label class="f">Font<select data-elp="font">${Object.keys(FONTS).map(f => `<option value="${f}" style="font-family:'${f}'" ${f === el.font ? 'selected' : ''}>${f}${FONTS[f].caps ? ' (caps only)' : ''}</option>`).join('')}</select></label>
    <div class="row"><label class="f">Font size, pt<input type="number" min="4" max="170" step="0.5" value="${fmt(el.size / PT)}" data-elp="sizePt"></label>
    <label class="f">Color<input type="color" value="${esc(el.color)}" data-elp="color"></label></div>
    <input type="range" min="1.5" max="60" step="0.25" value="${el.size}" data-elp="size" aria-label="Font size">
    <div class="row"><label class="f">Align<select data-elp="align">${opt('left', el.align)}${opt('center', el.align)}${opt('right', el.align)}</select></label>
    <label class="f check" style="align-self:end">${FONTS[el.font]?.b ? `<input type="checkbox" data-elp="bold" ${el.bold ? 'checked' : ''}> Bold` : ''}</label></div>
    <div class="row"><label class="f">Outline<input type="color" value="${esc(el.outline)}" data-elp="outline"></label>
    <label class="f">Outline, mm<input type="number" min="0" max="3" step="0.1" value="${el.outlineW}" data-elp="outlineW"></label></div>
    ${common}</div>
    ${doneButton('deselect')}`;
}
// миниатюры шаблонов — цветами той краски, к которой относится раздел
function drawTplThumbs() {
  $('#panel').querySelectorAll('[data-target]').forEach(sec => {
    const bg = paintOf(sec.dataset.target);
    if (bg) sec.querySelectorAll('.tpl-btn canvas').forEach(cv => {
      const c = cv.getContext('2d'); c.setTransform(2, 0, 0, 2, 0, 0);
      c.clearRect(0, 0, 30, 40); drawTemplate(c, { ...bg, tpl: cv.parentElement.dataset.tpl }, { x: 0, y: 0, w: 30, h: 40 }, previewImg);
    });
  });
}
/* ---------- Цвета из картинки ----------
   Главные цвета снимка (k-средних по уменьшенной копии, прозрачные места не считаются).
   В панели — сразу все варианты: у шаблона пары «фон + узор», у цвета — отдельные цвета. Клик — применить. */
const palettes = new Map(), paletteWait = new Set();
// откуда брать цвета: картинка поверх этой краски, иначе картинка на фоне поверхности, иначе первая картинка-элемент
const matchSource = (bg, target) => {
  const item = DESIGN.active(), ok = id => id && photos.has(id) ? id : null;
  return ok(bg.photo) || ok(item.bg?.photo) || ok(item.els.find(e => e.kind === 'image' && photos.has(e.photo))?.photo) || null;
};
async function paletteOf(id) {
  if (palettes.has(id)) return palettes.get(id);
  const p = photos.get(id), k = 64 / Math.max(p.w, p.h), w = Math.max(1, Math.round(p.w * k)), h = Math.max(1, Math.round(p.h * k));
  const bmp = await createImageBitmap(p.blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' });
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); c.drawImage(bmp, 0, 0);
  const d = c.getImageData(0, 0, w, h).data, px = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) px.push([d[i], d[i + 1], d[i + 2]]);
  if (!px.length) { palettes.set(id, { colors: [], pairs: [] }); return palettes.get(id); }
  const dist = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // начальные центры — как можно дальше друг от друга
  const K = Math.min(6, px.length), C = [px[Math.floor(px.length / 2)]];
  while (C.length < K) C.push(px.reduce((best, q) => { const m = Math.min(...C.map(cc => dist(q, cc))); return m > best.m ? { q, m } : best; }, { q: px[0], m: -1 }).q);
  let cnt = [];
  for (let it = 0; it < 10; it++) {
    const sum = C.map(() => [0, 0, 0]); cnt = C.map(() => 0);
    for (const q of px) { let bi = 0, bd = Infinity; C.forEach((cc, i) => { const dd = dist(q, cc); if (dd < bd) { bd = dd; bi = i; } }); sum[bi][0] += q[0]; sum[bi][1] += q[1]; sum[bi][2] += q[2]; cnt[bi]++; }
    C.forEach((cc, i) => { if (cnt[i]) C[i] = sum[i].map(v => v / cnt[i]); });
  }
  const hex = q => '#' + q.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const out = C.map((q, i) => ({ q, n: cnt[i] })).filter(x => x.n > px.length * 0.03).sort((a, b) => b.n - a.n).map(x => ({ ...x, hex: hex(x.q) }));
  // пары «фон + узор»: фон — от самого частого цвета, к нему — сначала самый контрастный
  const groups = out.map(a => out.filter(b => b !== a && dist(a.q, b.q) > 60 ** 2).sort((x, y) => dist(a.q, y.q) - dist(a.q, x.q)).map(b => ({ c1: a.hex, c2: b.hex })));
  // по очереди из каждой группы — чтобы среди первых вариантов были разные фоны
  const pairs = [];
  for (let i = 0; groups.some(g => g[i]); i++) groups.forEach(g => g[i] && pairs.push(g[i]));
  const res = { colors: out.map(x => x.hex), pairs: pairs.length ? pairs : out.map(x => ({ c1: x.hex, c2: x.hex })) };
  palettes.set(id, res);
  return res;
}
// варианты цветов из картинки; пока палитра считается — надпись, потом панель перерисуется сама
function matchHtml(bg, target) {
  const id = matchSource(bg, target);
  if (!id) return '';
  const pal = palettes.get(id);
  if (!pal) {
    if (!paletteWait.has(id)) { paletteWait.add(id); paletteOf(id).catch(() => palettes.set(id, { colors: [], pairs: [] })).finally(() => { paletteWait.delete(id); renderPanel(); }); }
    return `<p class="note">Finding colors in the picture…</p>`;
  }
  const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();
  const chips = bg.kind === 'template'
    ? pal.pairs.slice(0, 10).map(pr => `<button type="button" class="match-chip${same(bg.c1, pr.c1) && same(bg.c2, pr.c2) ? ' active' : ''}" data-match="${pr.c1},${pr.c2}" title="${pr.c1} + ${pr.c2}" style="background:linear-gradient(135deg, ${pr.c1} 50%, ${pr.c2} 50%)"></button>`)
    : pal.colors.map(c => `<button type="button" class="match-chip${same(bg.color, c) ? ' active' : ''}" data-match="${c}" title="${c}" style="background:${c}"></button>`);
  return chips.length ? `<div class="f">Colors from the picture<div class="match-row">${chips.join('')}</div></div>` : '';
}
// фото из Materials — в рамку или фоном (с началом кадра по «интересной области»)
function pickPhoto(id, target = pickTarget()) {
  if (target === 'img') { const el = selEl(); if (el) { el.photo = id; exportPanel = false; changed(); } return; }
  const bg = paintOf(target);
  if (!bg) return;
  Object.assign(bg, { photo: id, ...focusFor(id), zoom: 1, rot: 0, mirror: false, angle: 0 });
  if (!selEl() || !hasPaint(selEl())) selected = null;
  exportPanel = false;
  changed();
}
const kitUsedPhotos = () => new Set(DESIGN.items().flatMap(photosOf));
const kitSanitize = () => DESIGN.items().forEach(it => {
  paintsOf(it).forEach(bg => { if (bg.photo && !photos.has(bg.photo)) bg.photo = null; if (bg.tile && !photos.has(bg.tile)) bg.tile = null; });
  it.els.forEach(el => { if (el.kind === 'image' && el.photo && !photos.has(el.photo)) el.photo = null; });
});

/* ---------- Копировать и вставить ----------
   Ctrl/⌘+C, X, V или кнопки в панели. Буфер — в localStorage: вставка работает и между бустерами и картами. */
let clipEl = null;
const getClip = () => { try { return JSON.parse(localStorage.getItem('design-clipboard')) || clipEl; } catch { return clipEl; } };
function copyEl(el) {
  clipEl = JSON.parse(JSON.stringify(el));
  try { localStorage.setItem('design-clipboard', JSON.stringify(clipEl)); } catch { /* без хранилища — буфер только в этой вкладке */ }
  renderPanel();
}
function pasteEl() {
  const c = getClip(), item = DESIGN.active();
  if (!c) return;
  const n = { ...JSON.parse(JSON.stringify(upgradeEl(c))), id: uid() };
  if (n.kind === 'image' && n.photo && !photos.has(n.photo)) n.photo = null;
  // скопировано с поверхности другого размера (бустер → карта) и центр оказался за краем — ставим на лицевую сторону
  const B = DESIGN.bounds(item);
  if (n.x < B.x || n.y < B.y || n.x > B.x + B.w || n.y > B.y + B.h) Object.assign(n, DESIGN.newAt(item));
  // на то же место, где уже лежит такой элемент, — со сдвигом, чтобы копия была видна
  if (item.els.some(e => Math.abs(e.x - n.x) < 0.01 && Math.abs(e.y - n.y) < 0.01)) { n.x += 3; n.y += 3; }
  item.els.push(n); if (n.under) sortUnder(item); selected = n.id; exportPanel = false;
  changed();
}

/* ---------- Раздел «Add»: надпись, плашка, картинка, фигуры, вставка ---------- */
function addSection(note) {
  const clip = getClip();
  return `<div class="sec"><h3>Add</h3>
    <div class="row"><button class="btn" data-act="addText">+ Text</button><button class="btn" data-act="addFrame">+ ${DESIGN.boxName || 'Frame'}</button><button class="btn" data-act="addImage">+ Image</button></div>
    <div class="shape-row">${Object.entries(SHAPES).map(([id, [icon, name]]) => `<button class="btn" data-act="addShape" data-shape="${id}" title="Add ${name.toLowerCase()}" aria-label="Add ${name.toLowerCase()}">${icon}</button>`).join('')}</div>
    ${clip ? `<button class="btn block" data-act="paste" title="Paste (Ctrl+V)">Paste ${clip.kind === 'frame' ? (DESIGN.boxName || 'frame').toLowerCase() : clip.kind === 'shape' ? SHAPES[clip.shape]?.[1].toLowerCase() || 'shape' : clip.kind}</button>` : ''}
    <p class="note">${note} Image places a photo or logo whole (PNG keeps its transparency). Ctrl+C / Ctrl+V copy and paste between ${DESIGN.noun}s.</p></div>`;
}

/* ---------- Ввод в панели (краски и элементы; остальное — у продукта) ---------- */
const panel = $('#panel');
panel.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.bg) {
    const bg = paintOf(t.closest('[data-target]')?.dataset.target), key = t.dataset.bg;
    if (!bg) return;
    bg[key] = t.type === 'range' ? +t.value : t.value;
    if (key === 'angle') t.closest('[data-target]').querySelector('.angle-out').textContent = fmtAngle(bg.angle);
    if (key === 'ta') t.closest('[data-target]').querySelector('.tangle-out').textContent = fmtAngle(bg.ta);
    if (key === 'c1' || key === 'c2' || key === 'ts' || key === 'ta') drawTplThumbs();
    renderSheets(); return save();
  }
  if (t.dataset.elp) {
    const el = selEl(), key = t.dataset.elp;
    if (!el) return;
    if (key === 'under') { el.under = t.checked; const it = DESIGN.active(); it.els.splice(it.els.indexOf(el), 1); it.els.splice(it.els.filter(e => e.under && e !== el).length, 0, el); return changed(); }
    if (key === 'bold') el.bold = t.checked;
    else if (['text', 'font', 'color', 'align', 'outline', 'border', 'shape', 'cap'].includes(key)) el[key] = t.value;
    else if (key === 'sizePt') { const v = parseFloat(t.value); if (!Number.isFinite(v)) return; el.size = clamp(v, 4, 170) * PT; panel.querySelector('[data-elp=size]').value = el.size; }
    else { const v = parseFloat(t.value); if (!Number.isFinite(v)) return; el[key] = v; }
    if (key === 'size') panel.querySelector('[data-elp=sizePt]').value = fmt(el.size / PT);
    if (key === 'rot') $('#rotOut').textContent = fmtAngle(el.rot);
    renderSheets(); return save();
  }
});
// шрифт меняет набор полей (жирное есть не у всех)
panel.addEventListener('change', e => { if (e.target.dataset.elp === 'font' || e.target.dataset.elp === 'shape') renderPanel(); });
panel.addEventListener('click', e => {
  const bg = paintOf(e.target.closest('[data-target]')?.dataset.target), item = DESIGN.active();
  const kind = e.target.closest('[data-bgkind]')?.dataset.bgkind;
  if (kind && bg) { bg.kind = kind; return changed(); }
  const tpl = e.target.closest('[data-tpl]')?.dataset.tpl;
  if (tpl && bg) { bg.tpl = tpl; if (tpl === 'tile' && !bg.tile) bg.tile = matchSource(bg, e.target.closest('[data-target]').dataset.target) || [...photos.keys()][0] || null; return changed(); }
  const mt = e.target.closest('[data-match]')?.dataset.match;
  if (mt && bg) { const [c1, c2] = mt.split(','); if (bg.kind === 'template') { bg.c1 = c1; bg.c2 = c2; } else bg.color = c1; return changed(); }
  const pp = e.target.closest('[data-pickphoto]')?.dataset.pickphoto;
  if (pp && bg) { if (bg.photo === pp) { bg.photo = null; return changed(); } return pickPhoto(pp, e.target.closest('[data-target]').dataset.target); }
  const tile = e.target.closest('[data-tile]')?.dataset.tile;
  if (tile && bg) { bg.tile = tile; return changed(); }
  const act = e.target.closest('[data-act]')?.dataset.act, el = selEl();
  if (!act) return;
  if (bg && act === 'swapColors') { [bg.c1, bg.c2] = [bg.c2, bg.c1]; changed(); }
  else if (bg && act === 'bgWhole' && bg.photo) { const t = e.target.closest('[data-target]').dataset.target, el = t === 'el' ? selEl() : null;
    Object.assign(bg, { zoom: fitWholeZoom(bg, el ? { w: el.w, h: el.h } : t === 'bg' ? DESIGN.bgSize(item) : DESIGN.paintRect?.(t, item) || DESIGN.bgSize(item)), fx: 0.5, fy: 0.5 }); changed(); }
  else if (bg && act === 'bgCenter') { Object.assign(bg, focusFor(bg.photo, bg.rot, bg.mirror), { zoom: 1 }); changed(); }
  else if (bg && act === 'bgRemove') { bg.photo = null; changed(); }
  else if (bg && (act === 'rotl' || act === 'rotr') && bg.photo) { rotatePhoto(bg, act === 'rotr' ? 1 : -1); changed(); }
  else if (bg && act === 'mirror' && bg.photo) { mirrorPhoto(bg); changed(); }
  else if (bg && act === 'angle0') { bg.angle = 0; changed(); }
  else if (bg && act === 'panMode') setPanMode(panMode ? null : e.target.closest('[data-target]').dataset.target);
  else if (bg && act === 'ta0') { bg.ta = 0; changed(); }
  else if (bg && act === 'tc0') { bg.tcx = bg.tcy = null; changed(); }
  else if (bg && act === 'reseed') { bg.seed = 1 + Math.floor(Math.random() * 1e6); changed(); }
  else if (act === 'addText' || act === 'addFrame' || act === 'addImage' || act === 'addShape') {
    const { x, y } = DESIGN.newAt(item);
    const n = act === 'addText' ? newText(x, y) : act === 'addFrame' ? newFrame(x, y) : act === 'addImage' ? newImage(x, y)
      : newShape(e.target.closest('[data-shape]').dataset.shape, x, y);
    item.els.push(n); selected = n.id; changed();
    if (n.kind === 'text') startEdit(n.id, true);
  }
  else if (act === 'paste') pasteEl();
  else if (!el) return;
  else if (act === 'copyEl') copyEl(el);
  else if (act === 'imgMirror') { el.mirror = !el.mirror; changed(); }
  else if (act === 'deselect') { selected = null; renderSheets(); renderPanel(); }
  else if (act === 'rot0') { el.rot = 0; changed(); }
  else if (act === 'rot90l' || act === 'rot90r') {
    // поворот на 90° от текущего, в пределах −180…180
    el.rot = (((el.rot || 0) + (act === 'rot90r' ? 90 : -90) + 540) % 360) - 180;
    changed();
  }
  else if (act === 'delEl') { item.els = item.els.filter(x => x !== el); selected = null; changed(); }
  // копия глубокая: у рамки своя заливка, не общая с оригиналом
  else if (act === 'dupEl') { const c = { ...JSON.parse(JSON.stringify(el)), id: uid(), x: el.x + 3, y: el.y + 3 }; item.els.splice(item.els.indexOf(el) + 1, 0, c); selected = c.id; changed(); }
  else if (act === 'forward' || act === 'backward') {
    // слои: снизу — элементы под рамкой, над ними рамка, выше — остальные. Нижний над рамкой «назад» уходит под неё, и наоборот
    const U = !!DESIGN.underClip?.(item); sortUnder(item);
    const nu = U ? item.els.filter(e => e.under).length : 0, i = item.els.indexOf(el), up = act === 'forward';
    if (U && !el.under && !up && i === nu) el.under = true;
    else if (U && el.under && up && i === nu - 1) el.under = false;
    else { const lo = U && !el.under ? nu : 0, hi = U && el.under ? nu - 1 : item.els.length - 1, j = clamp(i + (up ? 1 : -1), lo, hi); item.els.splice(i, 1); item.els.splice(j, 0, el); }
    changed();
  }
});

/* ---------- Мышь и палец на превью ---------- */
let drag = null;
// сдвиг на экране → в систему фото, наклонённого на deg градусов
const intoPhoto = (dx, dy, deg) => { const a = -deg * Math.PI / 180; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
const toMm = (svg, e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return { x: p.x, y: p.y }; };
// клик мимо поверхностей (серое поле вокруг, пустая часть верхней панели) — снять выбор элемента и выйти из
// режима двигания фото. Кнопки, поля, панель справа и Materials выбор не трогают: ими элемент как раз правят
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || (!selected && !panMode)) return;
  if (e.target.closest('.bface svg, #panel, .library, footer, .text-edit, button, input, select, textarea, label, a, [data-add], dialog, .busy')) return;
  if (editing) finishEdit();
  selected = null;
  if (panMode) { panMode = null; document.body.classList.remove('pan-mode'); }
  renderSheets(); renderPanel();
});
sheets.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  if (e.target.closest('[data-add]')) return;
  const svg = e.target.closest('.bface svg');
  if (!svg) return;
  if (editing) finishEdit(); // клик по холсту во время правки — сначала закончить её
  setActiveItem(svg.dataset.item); // клик по другой поверхности — она становится текущей, и сразу можно править
  const item = DESIGN.active(), p = toMm(svg, e);
  const hid = e.target.closest('[data-handle]')?.dataset.handle, id = hid || e.target.closest('[data-el]')?.dataset.el;
  // режим двигания фото: тянуть можно где угодно на этой поверхности (элемент могут закрывать другие); выход — Esc,
  // двойной клик, кнопка в панели или клик по другой поверхности
  if (panMode) {
    const bg = panPaint();
    if (bg && svg.dataset.item === item.id) {
      drag = { kind: 'paintPan', bg, R: panRect(panMode, item), p0: p, fx0: bg.fx, fy0: bg.fy, moved: false };
      capture(svg, e.pointerId); return;
    }
    panMode = null; document.body.classList.remove('pan-mode');
  }
  if (id) {
    const el = item.els.find(x => x.id === id);
    const again = selected === id && !hid; // клик по уже выбранной надписи — правка на месте
    selected = id;
    // Alt/Shift + перетаскивание рамки с фото — сдвиг фото внутри неё
    const inner = !hid && hasPaint(el) && el.paint.photo && (e.altKey || e.shiftKey);
    if (inner) drag = { kind: 'framePan', el, p0: p, fx0: el.paint.fx, fy0: el.paint.fy, moved: false };
    else if (hid && e.target.dataset.rot) drag = { kind: 'rotate', el, p0: p, rot0: el.rot || 0, a0: Math.atan2(p.y - el.y, p.x - el.x), moved: false };
    else {
      const [sx, sy] = (e.target.dataset.corner || '1,1').split(',').map(Number), B = elBox(el);
      drag = { kind: hid ? 'resize' : 'move', again, el, p0: p, x0: el.x, y0: el.y, w0: el.w, h0: el.h, size0: el.size, sx, sy, bw: B.w, bh: B.h, moved: false };
    }
  } else {
    selected = null;
    const T = item.bg.kind === 'template' ? TEMPLATES[item.bg.tpl] : null, [dx, dy] = T?.c0 || [0.5, 0.5];
    if (T?.p.includes('c') && (e.shiftKey || !item.bg.photo)) drag = { kind: 'center', bg: item.bg, p0: p, cx0: item.bg.tcx ?? dx, cy0: item.bg.tcy ?? dy, moved: false };
    else if (item.bg.photo) drag = { kind: 'pan', bg: item.bg, p0: p, fx0: item.bg.fx, fy0: item.bg.fy, moved: false };
  }
  capture(svg, e.pointerId);
  renderSheets(); renderPanel();
});
sheets.addEventListener('pointermove', e => {
  if (!drag) return;
  const svg = faceOf(DESIGN.active().id).querySelector('svg'), p = toMm(svg, e), dx = p.x - drag.p0.x, dy = p.y - drag.p0.y, el = drag.el;
  if (!drag.moved && Math.hypot(dx, dy) < 0.4) return;
  drag.moved = true;
  if (drag.kind === 'move') { el.x = drag.x0 + dx; el.y = drag.y0 + dy; }
  else if (drag.kind === 'rotate') {
    // угол — от центра элемента; с Shift — шагами по 15°
    let d = drag.rot0 + (Math.atan2(p.y - el.y, p.x - el.x) - drag.a0) * 180 / Math.PI;
    if (e.shiftKey) d = Math.round(d / 15) * 15;
    el.rot = Math.round(((d + 540) % 360) - 180);
  } else if (drag.kind === 'resize') {
    // в системе элемента (с учётом поворота); противоположный угол стоит на месте
    const a = (el.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), { sx, sy } = drag;
    const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
    let gw, gh; // насколько выросли ширина и высота рамки выделения
    if (el.kind === 'text' || el.kind === 'image' || (e.shiftKey && sy)) { // рамки и фигуры — свободно, с Shift — пропорционально
      // пропорционально: проекция сдвига на диагональ от противоположного угла
      const vx = sx * drag.bw, vy = sy * drag.bh, f = Math.max(0.05, 1 + (lx * vx + ly * vy) / (vx * vx + vy * vy));
      if (el.kind === 'text') el.size = clamp(drag.size0 * f, 1.5, 60);
      else if (el.kind === 'image') el.w = Math.max(2, drag.w0 * f);
      else { el.w = Math.max(2, drag.w0 * f); el.h = Math.max(2, drag.h0 * f); }
      const B = elBox(el); gw = B.w - drag.bw; gh = B.h - drag.bh;
    } else {
      el.w = Math.max(2, drag.w0 + sx * lx); gw = el.w - drag.w0;
      if (sy && el.shape !== 'line') { el.h = Math.max(2, drag.h0 + sy * ly); gh = el.h - drag.h0; } else gh = 0;
    }
    // центр сдвигается на половину прироста в сторону тянущего угла
    const mx = sx * gw / 2, my = sy * gh / 2;
    el.x = drag.x0 + mx * ca - my * sa; el.y = drag.y0 + mx * sa + my * ca;
  } else if (drag.kind === 'paintPan') {
    const [lx, ly] = intoPhoto(dx, dy, drag.R.rot + (drag.bg.angle || 0)), { dw, dh } = bgFit(drag.bg, drag.R, photos.get(drag.bg.photo));
    drag.bg.fx = drag.fx0 - lx / dw; drag.bg.fy = drag.fy0 - ly / dh;
  } else if (drag.kind === 'framePan') {
    // сдвиг — в системе фото: поворот рамки плюс наклон фото в ней
    const [lx, ly] = intoPhoto(dx, dy, (el.rot || 0) + (el.paint.angle || 0));
    const { dw, dh } = bgFit(el.paint, { w: el.w, h: el.h }, photos.get(el.paint.photo));
    el.paint.fx = drag.fx0 - lx / dw; el.paint.fy = drag.fy0 - ly / dh;
  } else if (drag.kind === 'center') {
    const S = DESIGN.bgSize(DESIGN.active());
    drag.bg.tcx = clamp(drag.cx0 + dx / S.w, 0, 1); drag.bg.tcy = clamp(drag.cy0 + dy / S.h, 0, 1);
  } else {
    const [lx, ly] = intoPhoto(dx, dy, drag.bg.angle || 0);
    const S = DESIGN.bgSize(DESIGN.active()), { dw, dh } = bgFit(drag.bg, S, photos.get(drag.bg.photo));
    drag.bg.fx = drag.fx0 - lx / dw; drag.bg.fy = drag.fy0 - ly / dh;
  }
  renderSheets();
});
const endDrag = () => {
  if (!drag) return;
  const { moved, again, el } = drag;
  drag = null;
  if (moved) changed();
  else if (again && el?.kind === 'text') startEdit(el.id);
};
sheets.addEventListener('dblclick', e => {
  // двойной клик по плашке или фигуре с фото — двигать фото внутри; ещё раз (где угодно) — закончить
  if (panMode) return setPanMode(null);
  const id = e.target.closest('text[data-el]')?.dataset.el;
  if (id) return startEdit(id);
  const el = selEl();
  if (el && hasPaint(el) && el.paint.photo && e.target.closest('[data-el]')?.dataset.el === el.id) setPanMode('el');
});
sheets.addEventListener('pointerup', endDrag);
sheets.addEventListener('pointercancel', endDrag);
sheets.addEventListener('wheel', e => {
  // Ctrl/⌘ + колёсико или щипок на тачпаде — зум холста вокруг курсора
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); return setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY); }
  const svg = e.target.closest('.bface svg');
  if (!svg) return;
  const item = DESIGN.items().find(x => x.id === svg.dataset.item), eid = e.target.closest('[data-el]')?.dataset.el;
  // в режиме двигания фото — зум этого фото; над рамкой с фото — зум фото в рамке; над фоном — зум фона
  const bg = panMode && item === DESIGN.active() ? panPaint() : eid ? item?.els.find(x => x.id === eid && hasPaint(x))?.paint : item?.bg;
  if (!bg?.photo) return;
  e.preventDefault();
  bg.zoom = clamp(bg.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06), ZOOM_MIN, 5);
  renderSheets(); save();
}, { passive: false });
// фото из Materials или файл — бросить на поверхность (на рамку — в рамку)
sheets.addEventListener('dragover', e => { if (e.target.closest('.bface')) e.preventDefault(); });
sheets.addEventListener('drop', async e => {
  const face = e.target.closest('.bface');
  if (!face) return;
  e.preventDefault();
  setActiveItem(face.dataset.item);
  // на рамку или фигуру — в её заливку; на картинку — заменить её; мимо — куда скажет продукт (обычно фоном)
  const fid = e.target.closest('[data-el]')?.dataset.el, hit = fid && DESIGN.active().els.find(x => x.id === fid);
  selected = hit && (hasPaint(hit) || hit.kind === 'image') ? fid : null;
  const target = hit?.kind === 'image' ? 'img' : selected ? 'el' : DESIGN.dropTarget?.(DESIGN.active(), toMm(face.querySelector('svg'), e)) || 'bg';
  const pid = e.dataTransfer.getData(PHOTO_MIME);
  if (pid) return pickPhoto(pid, target);
  await importFiles(e.dataTransfer.files, id => pickPhoto(id, target));
});
document.addEventListener('keydown', e => {
  if (e.target.matches?.('input, select, textarea')) return;
  const el = selEl(), item = DESIGN.active();
  if (e.key === 'Escape' && panMode) { e.preventDefault(); return setPanMode(null); }
  // Ctrl/⌘+C, X, V — копировать, вырезать, вставить элемент
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !editing) {
    const k = e.key.toLowerCase();
    if ((k === 'c' || k === 'x') && el) { e.preventDefault(); copyEl(el); if (k === 'x') { item.els = item.els.filter(x => x !== el); selected = null; changed(); } return; }
    if (k === 'v' && getClip()) { e.preventDefault(); pasteEl(); return; }
  }
  if (!el) {
    // ничего не выбрано — Delete удаляет саму поверхность (бустер, карту); Undo вернёт
    if ((e.key === 'Delete' || e.key === 'Backspace') && DESIGN.remove && !exportPanel && !editing && !matchMedia('(max-width: 1100px)').matches) { e.preventDefault(); DESIGN.remove(item); }
    return;
  }
  if (e.key === 'Escape') { selected = null; renderSheets(); renderPanel(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); item.els = item.els.filter(x => x !== el); selected = null; changed(); }
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    const s = e.shiftKey ? 2 : 0.25;
    if (e.key === 'ArrowLeft') el.x -= s; if (e.key === 'ArrowRight') el.x += s; if (e.key === 'ArrowUp') el.y -= s; if (e.key === 'ArrowDown') el.y += s;
    renderSheets(); save();
  }
});
$('#zoomBar').addEventListener('click', e => {
  const z = e.target.closest('[data-zoom]')?.dataset.zoom;
  if (z === 'in') setZoom(zoom * 1.25); else if (z === 'out') setZoom(zoom / 1.25); else if (z === 'fit') { zoom = 1; renderSheets(); }
});
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderSheets, 80); });
document.fonts.addEventListener?.('loadingdone', () => typeof renderSheets === 'function' && renderSheets());

/* ---------- Сцена в файл: все карты или бустеры вместе с фото ----------
   Один JSON: state продукта и использованные в нём фото (оригиналы, base64). При открытии фото, которых
   ещё нет в Materials, добавляются туда; сцена заменяет текущую — Undo вернёт прежнюю. */
let toastTimer = null;
// сколько карт или бустеров (рубашка карт не считается)
const countLabel = () => { const n = DESIGN.items().filter(x => x.id !== 'back').length; return `${n} ${DESIGN.noun}${n === 1 ? '' : 's'}`; };
function toast(text, warn = false) {
  let t = $('#toast');
  if (!t) { t = Object.assign(document.createElement('div'), { id: 'toast', className: 'toast' }); document.body.append(t); }
  t.textContent = text; t.classList.toggle('warn', warn); t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), warn ? 6000 : 3500);
}
const blobToB64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(b); });
const b64ToBlob = (s, type) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };
async function saveProject() {
  await busy('Saving…', async () => {
    const ids = [...kitUsedPhotos()].filter(id => photos.has(id)), list = [];
    for (const id of ids) { const p = photos.get(id); list.push({ id, name: p.name || `${id}.jpg`, type: p.blob.type || 'image/jpeg', data: await blobToB64(p.blob) }); }
    const data = { type: 'printables-project', version: 1, app: APP.key, saved: new Date().toISOString(), state, photos: list };
    const day = new Date().toISOString().slice(0, 10);
    download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `${DESIGN.projectName || APP.key}_${day}.json`);
  });
  toast(`Saved ${countLabel()} with ${kitUsedPhotos().size} photo${kitUsedPhotos().size === 1 ? '' : 's'}.`);
}
async function openProject(file) {
  let d;
  try { d = JSON.parse(await file.text()); } catch { return toast(`“${file.name}” isn’t a saved file.`, true); }
  if (d?.type !== 'printables-project' || !d.state) return toast(`“${file.name}” isn’t a file saved with Save.`, true);
  if (d.app !== APP.key) return toast(`“${file.name}” was saved in ${PRODUCTS[d.app] ? `the ${PRODUCTS[d.app]} studio` : 'another studio'} — open it there.`, true);
  let added = 0, ok = false;
  await busy('Opening…', async () => {
    // фото: уже есть в Materials — берём как есть, иначе загружаем; ссылки в сцене — на новые id
    const map = new Map();
    for (const p of d.photos || []) {
      if (photos.has(p.id)) continue;
      try {
        const blob = b64ToBlob(p.data, p.type);
        // то же фото уже загружено раньше (другой id) — по имени и размеру файла
        const same = [...photos.values()].find(q => q.name === p.name && q.blob?.size === blob.size);
        if (same) { map.set(p.id, same.id); continue; }
        const id = await importOne(new File([blob], p.name, { type: p.type }));
        library.push(id); map.set(p.id, id); added++;
      } catch (err) { /* битое фото — ссылка на него уберётся при проверке */ }
    }
    if (added) { saveLibrary(); renderLibrary(); }
    let json = JSON.stringify(d.state);
    map.forEach((to, from) => { json = json.split(`"${from}"`).join(`"${to}"`); });
    const prev = JSON.stringify(state);
    ok = DESIGN.restore(JSON.parse(json));
    if (!ok) state = JSON.parse(prev);
  });
  if (!ok) return toast(`Couldn’t open “${file.name}” — the scene in it is damaged.`, true);
  selected = null; editing = null; panMode = null; exportPanel = false; document.body.classList.remove('pan-mode');
  changed();
  toast(`Opened “${file.name}”: ${countLabel()}${added ? `, ${added} photo${added === 1 ? '' : 's'} added to Materials` : ''}. Undo brings back the previous one.`);
}
$('#saveProjBtn')?.addEventListener('click', saveProject);
$('#openProjInput')?.addEventListener('change', e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) openProject(f); });
