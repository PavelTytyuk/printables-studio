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

/* ---------- Шаблоны фона: рисуются в мм по прямоугольнику R двумя цветами ---------- */
const TEMPLATES = {
  rays: { name: 'Sunburst', draw(c, R, c1, c2) {
    c.fillStyle = c1; c.fillRect(R.x, R.y, R.w, R.h);
    const cx = R.x + R.w / 2, cy = R.y + R.h * 0.42, rad = Math.hypot(R.w, R.h), n = 28;
    c.fillStyle = c2;
    for (let i = 0; i < n; i += 2) { c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, rad, i / n * 2 * Math.PI, (i + 1) / n * 2 * Math.PI); c.closePath(); c.fill(); }
  } },
  gradient: { name: 'Gradient', draw(c, R, c1, c2) {
    const g = c.createLinearGradient(0, R.y, 0, R.y + R.h); g.addColorStop(0, c1); g.addColorStop(1, c2);
    c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
  } },
  glow: { name: 'Glow', draw(c, R, c1, c2) {
    const cx = R.x + R.w / 2, cy = R.y + R.h * 0.45, g = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(R.w, R.h) * 0.7);
    g.addColorStop(0, c2); g.addColorStop(1, c1);
    c.fillStyle = g; c.fillRect(R.x, R.y, R.w, R.h);
  } },
  stripes: { name: 'Stripes', draw(c, R, c1, c2) {
    c.fillStyle = c1; c.fillRect(R.x, R.y, R.w, R.h);
    const D = Math.hypot(R.w, R.h);
    c.save(); c.translate(R.x + R.w / 2, R.y + R.h / 2); c.rotate(-Math.PI / 4); c.fillStyle = c2;
    for (let x = -D; x < D; x += 8) c.fillRect(x, -D, 4, 2 * D);
    c.restore();
  } },
  dots: { name: 'Dots', draw(c, R, c1, c2) {
    c.fillStyle = c1; c.fillRect(R.x, R.y, R.w, R.h); c.fillStyle = c2;
    for (let j = 0, y = R.y; y < R.y + R.h + 6; y += 6, j++) for (let x = R.x + (j % 2) * 3; x < R.x + R.w + 6; x += 6) { c.beginPath(); c.arc(x, y, 1.4, 0, 2 * Math.PI); c.fill(); }
  } },
  checker: { name: 'Checker', draw(c, R, c1, c2) {
    c.fillStyle = c1; c.fillRect(R.x, R.y, R.w, R.h); c.fillStyle = c2;
    for (let j = 0, y = R.y; y < R.y + R.h; y += 8, j++) for (let i = j % 2, x = R.x + i * 8; x < R.x + R.w; x += 16) c.fillRect(x, y, 8, 8);
  } },
  halftone: { name: 'Halftone', draw(c, R, c1, c2) {
    c.fillStyle = c1; c.fillRect(R.x, R.y, R.w, R.h); c.fillStyle = c2;
    for (let j = 0, y = R.y; y < R.y + R.h + 4; y += 4, j++) {
      const r = 0.15 + 1.85 * clamp((y - R.y) / R.h, 0, 1);
      for (let x = R.x + (j % 2) * 2; x < R.x + R.w + 4; x += 4) { c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill(); }
    }
  } },
  waves: { name: 'Waves', draw(c, R, c1, c2) {
    c.fillStyle = c1; c.fillRect(R.x, R.y, R.w, R.h);
    c.strokeStyle = c2; c.lineWidth = 2.2; c.lineCap = 'round';
    for (let y = R.y; y < R.y + R.h + 8; y += 8) {
      c.beginPath();
      for (let x = R.x - 2; x <= R.x + R.w + 2; x += 1) c[x === R.x - 2 ? 'moveTo' : 'lineTo'](x, y + Math.sin(x / 5) * 1.8);
      c.stroke();
    }
  } },
};

/* ---------- Краски и элементы ---------- */
// фото: fx/fy — точка снимка в центре области, zoom, rot — поворот на 90°, mirror — отражение, angle — наклон −45…45°
const newBg = (kind = 'color', color = '#e2337f', over = {}) => ({ kind, color, tpl: 'rays', c1: '#e2337f', c2: '#f26aa6', photo: null, fx: 0.5, fy: 0.5, zoom: 1, rot: 0, mirror: false, angle: 0, ...over });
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
const imgAspect = el => { const p = el.photo && photos.get(el.photo); return p ? p.h / p.w : 0.75; };
// старые рамки: заливка была только цветом (fill)
const upgradeEl = el => { if (el.kind === 'frame' && !el.paint) { el = { ...el, paint: newBg('color', el.fill || '#1f1d1a') }; delete el.fill; } return el; };
// все краски поверхности, включая заливки рамок-плашек
const paintsOf = item => [...(DESIGN.paints?.(item) || [item.bg]), ...item.els.filter(hasPaint).map(e => e.paint)];
// все фото поверхности: в красках и в картинках-элементах
const photosOf = item => [...paintsOf(item).filter(bg => bg.kind === 'photo').map(bg => bg.photo), ...item.els.filter(e => e.kind === 'image').map(e => e.photo)].filter(Boolean);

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
  bg.fx = clamp(bg.fx, hx, 1 - hx); bg.fy = clamp(bg.fy, hy, 1 - hy);
  return { s, dw: pw * s, dh: ph * s };
}
function drawBg(c, bg, R, imgFor) {
  if (bg.kind === 'template' && TEMPLATES[bg.tpl]) return TEMPLATES[bg.tpl].draw(c, R, bg.c1, bg.c2);
  c.fillStyle = bg.color; c.fillRect(R.x, R.y, R.w, R.h);
  const p = bg.kind === 'photo' && bg.photo && photos.get(bg.photo), img = p && imgFor(bg.photo);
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
    if (el.borderW > 0) { c.lineWidth = el.borderW; c.strokeStyle = el.border; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(path); }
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
  const ready = el.paint.kind !== 'photo' || !!previewImg(el.paint.photo);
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
    const border = el.borderW > 0 ? `<path d="${d}" fill="none" stroke="${esc(el.border)}" stroke-width="${el.borderW}" stroke-linejoin="round" stroke-linecap="round"/>` : '';
    const fill = el.shape === 'line' ? `<path d="${d}" stroke="transparent" stroke-width="${Math.max(3, el.borderW)}"/>` // широкая невидимая полоса — чтобы линию было легко схватить
      : el.paint.kind === 'color' ? `<path d="${d}" fill="${esc(el.paint.color)}" fill-opacity="${el.fillA}"/>`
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
    const fill = el.paint.kind === 'color' ? `<rect ${box} fill="${esc(el.paint.color)}" fill-opacity="${el.fillA}"/>`
      : `<clipPath id="fc-${el.id}"><rect ${box}/></clipPath><image href="${frameFillUrl(el)}" x="${R.x}" y="${R.y}" width="${R.w}" height="${R.h}" preserveAspectRatio="none" clip-path="url(#fc-${el.id})" opacity="${el.fillA}"/>`;
    return `<g data-el="${el.id}"${tr}>${fill}${border}</g>`;
  }
  const T = textBox(el), anchor = { left: 'start', center: 'middle', right: 'end' }[el.align];
  return `<text data-el="${el.id}" font-family="'${esc(el.font)}'" font-weight="${fontWeight(el)}" font-size="${el.size}" fill="${esc(el.color)}" text-anchor="${anchor}"
    ${el.outlineW > 0 ? `stroke="${esc(el.outline)}" stroke-width="${el.outlineW * 2}" stroke-linejoin="round" paint-order="stroke"` : ''}${tr}>${
    T.lines.map((t, i) => `<tspan x="${T.ax}" y="${T.base[i]}">${esc(t) || ' '}</tspan>`).join('')}</text>`;
}
function selSvg(el, k) {
  const B = elBox(el), pad = 1, hr = 7 / k, w = B.w + 2 * pad, h = B.h + 2 * pad;
  return `<g transform="rotate(${el.rot || 0} ${el.x} ${el.y})"><rect x="${el.x - w / 2}" y="${el.y - h / 2}" width="${w}" height="${h}" class="sel-box"/>
    <circle cx="${el.x + w / 2}" cy="${el.y + h / 2}" r="${hr}" class="sel-handle" data-handle="${el.id}"/></g>`;
}
// элементы поверхности и рамка выделения (только у текущей), k — px на мм
function itemElsSvg(item, k) {
  svgK = k;
  const sel = item === DESIGN.active() ? selEl() : null;
  return item.els.map(elSvg).join('') + (sel && sel.id !== editing ? selSvg(sel, k) : '');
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
function placeEditor(ta, el) {
  const { ox, oy } = DESIGN.origin(DESIGN.active()), T = textBox(el), k = viewScaleNow, padX = 1.5, padY = 0.6;
  const w = T.w + 2 * padX + el.size * 0.5, h = T.h + 2 * padY;
  Object.assign(ta.style, {
    left: `${(ox + el.x - w / 2) * k}px`, top: `${(oy + el.y - h / 2) * k}px`, width: `${w * k}px`, height: `${h * k}px`,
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
  const kinds = [['color', 'Color'], ['template', 'Template'], ['photo', 'Photo']];
  let html = `<div class="sec" data-target="${target}"><h3>${title}</h3><div class="seg wide">${kinds.map(([k, l]) => `<button data-bgkind="${k}" class="${bg.kind === k ? 'active' : ''}">${l}</button>`).join('')}</div>`;
  if (bg.kind === 'color') html += `<label class="f">Color<input type="color" value="${esc(bg.color)}" data-bg="color"></label>`;
  else if (bg.kind === 'template') html += `<div class="tpl-grid">${Object.entries(TEMPLATES).map(([id, t]) => `<button type="button" class="tpl-btn${bg.tpl === id ? ' active' : ''}" data-tpl="${id}" title="${t.name}"><canvas width="60" height="80"></canvas><span>${t.name}</span></button>`).join('')}</div>
    <div class="row"><label class="f">Color 1<input type="color" value="${esc(bg.c1)}" data-bg="c1"></label><label class="f">Color 2<input type="color" value="${esc(bg.c2)}" data-bg="c2"></label></div>
    <button class="btn" data-act="swapColors">⇅ Swap colors</button>`;
  else html += bg.photo && photos.has(bg.photo) ? `<label class="f">Zoom<input type="range" min="1" max="5" step="0.01" value="${bg.zoom}" data-bg="zoom"></label>
    ${rotateRow('data-act')}
    <label class="f"><span class="label-row">Adjust angle: <output class="angle-out">${fmtAngle(bg.angle)}</output><button type="button" class="icon-btn" data-act="angle0" title="Reset angle" aria-label="Reset angle">↺</button></span>
      <input type="range" min="-45" max="45" step="0.5" value="${bg.angle || 0}" data-bg="angle"></label>
    <div class="row"><button class="btn" data-act="bgCenter">Reset framing</button><button class="btn" data-act="bgRemove">Remove photo</button></div>
    <label class="f">Background color <span class="muted">— shows through transparent parts (PNG)</span><input type="color" value="${esc(bg.color)}" data-bg="color"></label>
    <p class="note">${hint.move}</p>`
    : `<p class="note">${hint.pick}</p>`;
  return html + '</div>';
}
function elPanel(el) {
  const common = `<label class="f"><span class="label-row">Rotation: <output id="rotOut">${fmtAngle(el.rot)}</output><button type="button" class="icon-btn" data-act="rot0" title="Reset rotation">↺</button></span>
      <input type="range" min="-180" max="180" step="1" value="${el.rot || 0}" data-elp="rot"></label>
    <div class="row"><button class="btn" data-act="rot90l" title="Rotate 90° counterclockwise">↺ 90°</button><button class="btn" data-act="rot90r" title="Rotate 90° clockwise">90° ↻</button></div>
    <div class="row"><button class="btn" data-act="forward" title="Bring forward">↑ Forward</button><button class="btn" data-act="backward" title="Send backward">↓ Backward</button></div>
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
    ${common}</div>
    ${line ? '' : bgPanel(el.paint, 'Fill', { move: 'Alt- or Shift-drag the shape to move the photo inside it; scroll wheel over it to zoom.', pick: 'Click a photo in Materials while this shape is selected, or drop one onto it.' }, 'el')}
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
    ${bgPanel(el.paint, 'Fill', { move: `Alt- or Shift-drag the ${box.toLowerCase()} to move the photo inside it; scroll wheel over it to zoom.`, pick: `Click a photo in Materials while this ${box.toLowerCase()} is selected, or drop one onto it.` }, 'el')}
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
      TEMPLATES[cv.parentElement.dataset.tpl].draw(c, { x: 0, y: 0, w: 30, h: 40 }, bg.c1, bg.c2);
    });
  });
}
// фото из Materials — в рамку или фоном (с началом кадра по «интересной области»)
function pickPhoto(id, target = pickTarget()) {
  if (target === 'img') { const el = selEl(); if (el) { el.photo = id; exportPanel = false; changed(); } return; }
  const bg = paintOf(target);
  if (!bg) return;
  Object.assign(bg, { kind: 'photo', photo: id, ...focusFor(id), zoom: 1, rot: 0, mirror: false, angle: 0 });
  if (!selEl() || !hasPaint(selEl())) selected = null;
  exportPanel = false;
  changed();
}
const kitUsedPhotos = () => new Set(DESIGN.items().flatMap(photosOf));
const kitSanitize = () => DESIGN.items().forEach(it => {
  paintsOf(it).forEach(bg => { if (bg.photo && !photos.has(bg.photo)) { bg.photo = null; if (bg.kind === 'photo') bg.kind = 'color'; } });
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
  item.els.push(n); selected = n.id; exportPanel = false;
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
    bg[key] = key === 'zoom' || key === 'angle' ? +t.value : t.value;
    if (key === 'angle') t.closest('[data-target]').querySelector('.angle-out').textContent = fmtAngle(bg.angle);
    if (key === 'c1' || key === 'c2') drawTplThumbs();
    renderSheets(); return save();
  }
  if (t.dataset.elp) {
    const el = selEl(), key = t.dataset.elp;
    if (!el) return;
    if (key === 'bold') el.bold = t.checked;
    else if (['text', 'font', 'color', 'align', 'outline', 'border', 'shape'].includes(key)) el[key] = t.value;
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
  if (tpl && bg) { bg.tpl = tpl; return changed(); }
  const act = e.target.closest('[data-act]')?.dataset.act, el = selEl();
  if (!act) return;
  if (bg && act === 'swapColors') { [bg.c1, bg.c2] = [bg.c2, bg.c1]; changed(); }
  else if (bg && act === 'bgCenter') { Object.assign(bg, focusFor(bg.photo, bg.rot, bg.mirror), { zoom: 1 }); changed(); }
  else if (bg && act === 'bgRemove') { bg.photo = null; bg.kind = 'color'; changed(); }
  else if (bg && (act === 'rotl' || act === 'rotr') && bg.photo) { rotatePhoto(bg, act === 'rotr' ? 1 : -1); changed(); }
  else if (bg && act === 'mirror' && bg.photo) { mirrorPhoto(bg); changed(); }
  else if (bg && act === 'angle0') { bg.angle = 0; changed(); }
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
    const i = item.els.indexOf(el), j = clamp(i + (act === 'forward' ? 1 : -1), 0, item.els.length - 1);
    item.els.splice(i, 1); item.els.splice(j, 0, el); changed();
  }
});

/* ---------- Мышь и палец на превью ---------- */
let drag = null;
// сдвиг на экране → в систему фото, наклонённого на deg градусов
const intoPhoto = (dx, dy, deg) => { const a = -deg * Math.PI / 180; return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]; };
const toMm = (svg, e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return { x: p.x, y: p.y }; };
sheets.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  if (e.target.closest('[data-add]')) return;
  const svg = e.target.closest('.bface svg');
  if (!svg) return;
  if (editing) finishEdit(); // клик по холсту во время правки — сначала закончить её
  setActiveItem(svg.dataset.item); // клик по другой поверхности — она становится текущей, и сразу можно править
  const item = DESIGN.active(), p = toMm(svg, e);
  const hid = e.target.closest('[data-handle]')?.dataset.handle, id = hid || e.target.closest('[data-el]')?.dataset.el;
  if (id) {
    const el = item.els.find(x => x.id === id);
    const again = selected === id && !hid; // клик по уже выбранной надписи — правка на месте
    selected = id;
    // Alt/Shift + перетаскивание рамки с фото — сдвиг фото внутри неё
    const inner = !hid && hasPaint(el) && el.paint.kind === 'photo' && el.paint.photo && (e.altKey || e.shiftKey);
    if (inner) drag = { kind: 'framePan', el, p0: p, fx0: el.paint.fx, fy0: el.paint.fy, moved: false };
    else drag = { kind: hid ? 'resize' : 'move', again, el, p0: p, x0: el.x, y0: el.y, w0: el.w, h0: el.h, size0: el.size, d0: Math.hypot(p.x - el.x, p.y - el.y), moved: false };
  } else {
    selected = null;
    if (item.bg.kind === 'photo' && item.bg.photo) drag = { kind: 'pan', bg: item.bg, p0: p, fx0: item.bg.fx, fy0: item.bg.fy, moved: false };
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
  else if (drag.kind === 'resize') {
    if (el.kind === 'image') {
      const [lx] = intoPhoto(dx, dy, el.rot || 0);
      el.w = Math.max(2, drag.w0 + 2 * lx); // высота — по пропорциям снимка
    } else if (hasPaint(el)) {
      // в системе рамки (с учётом поворота); тянем угол — меняются обе стороны симметрично
      const a = -(el.rot || 0) * Math.PI / 180, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      el.w = Math.max(2, drag.w0 + 2 * lx); if (el.shape !== 'line') el.h = Math.max(2, drag.h0 + 2 * ly);
    } else el.size = clamp(drag.size0 * Math.hypot(p.x - el.x, p.y - el.y) / Math.max(0.5, drag.d0), 1.5, 60);
  } else if (drag.kind === 'framePan') {
    // сдвиг — в системе фото: поворот рамки плюс наклон фото в ней
    const [lx, ly] = intoPhoto(dx, dy, (el.rot || 0) + (el.paint.angle || 0));
    const { dw, dh } = bgFit(el.paint, { w: el.w, h: el.h }, photos.get(el.paint.photo));
    el.paint.fx = drag.fx0 - lx / dw; el.paint.fy = drag.fy0 - ly / dh;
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
  const id = e.target.closest('text[data-el]')?.dataset.el;
  if (id) startEdit(id);
});
sheets.addEventListener('pointerup', endDrag);
sheets.addEventListener('pointercancel', endDrag);
sheets.addEventListener('wheel', e => {
  // Ctrl/⌘ + колёсико или щипок на тачпаде — зум холста вокруг курсора
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); return setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY); }
  const svg = e.target.closest('.bface svg');
  if (!svg) return;
  const item = DESIGN.items().find(x => x.id === svg.dataset.item), eid = e.target.closest('[data-el]')?.dataset.el;
  // над рамкой с фото — зум фото в рамке; над фоном — зум фона
  const bg = eid ? item?.els.find(x => x.id === eid && hasPaint(x))?.paint : item?.bg;
  if (!bg || bg.kind !== 'photo' || !bg.photo) return;
  e.preventDefault();
  bg.zoom = clamp(bg.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 1, 5);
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
document.fonts.addEventListener?.('loadingdone', () => renderSheets());
