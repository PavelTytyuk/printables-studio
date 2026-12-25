'use strict';

/* ---------- Booster Studio: обёртки бустеров для пресса The DIY Booster Pack Maker ----------
   Обёртка — половина листа (A4 или Letter), лист режется пополам, вся половинка идёт в пресс.
   Развёртка по горизонтали: Seal | Back | Front | Back | Seal; сверху и снизу — зоны обжима (Seal).
   Боковые Seal склеиваются плашмя — это шов на обороте. Лицевая сторона при упаковке ложится не идеально
   ровно, поэтому редактируется вся развёртка целиком: один фон на весь лист, надписи и рамки — где угодно,
   направляющие показывают панели и швы. Что видно в редакторе — то и печатается.
   Координаты элементов — в мм от левого верхнего угла развёртки (верх обжима над левым клапаном),
   фон — на всю половинку листа.
   Редактор (надписи, рамки, краски, правка на месте, зум) — общий, в design-kit.js. */
// Геометрия моделей пресса (мм). sheet: 'half' — половина листа бумаги целиком идёт в пресс;
// 'strip' — полоса на всю ширину бумаги, высотой в развёртку; на листе их две, режутся только поперёк (метки у краёв, вылет 2 мм).
// Размеры можно поправить в панели («Template, mm») — правки лежат в state.geo[модель].
const MODELS = {
  poker: { name: 'Standard · ½ A4 sheet (6 sleeved / 12 cards)', sheet: 'half', seal: 12, back: 32.85, front: 70.1, top: 19.6, body: 91.8, bottom: 19.4 },
  // примерные размеры (шаблона нет): лист 148×125, обжим 10 мм, лицевая чуть шире, чем у стандартной
  compact: { name: 'Compact · full-width sheet, 125 mm tall (8 sleeved / 12 cards)', sheet: 'strip', seal: 3.1, back: 34.35, front: 73.1, top: 10, body: 105, bottom: 10 },
};
const GEO_KEYS = [['front', 'Front'], ['back', 'Back (each half)'], ['seal', 'Side seal (each)'], ['top', 'Top seal'], ['body', 'Body height'], ['bottom', 'Bottom seal']];
// правки размеров из панели; до создания state (при первом newBooster) их ещё нет
const geoOverrides = model => { try { return state.geo?.[model] || {}; } catch { return {}; } };
const geo = model => {
  const M = { ...(MODELS[model] || MODELS.poker), ...geoOverrides(model) };
  return { ...M, W: 2 * M.seal + 2 * M.back + M.front, H: M.top + M.body + M.bottom, backW: 2 * M.back };
};
// лист, на котором рисуется обёртка: половина бумаги или вырезной лист по развёртке
// На бумаге — два листа обёрток друг над другом, встык, без промежутка и без меток реза: режут где удобно
// (например, где достаёт гильотина). У полос Compact фон выходит на PIECE_BLEED мм за внешние края
const PIECE_BLEED = 2;
// лист обёртки: половина бумаги или полоса высотой в развёртку; ширина — вся бумага
const sheetOf = b => { const G = geo(b.model); return G.sheet === 'strip' ? { w: paper.w, h: G.H, trim: true } : { w: paper.w, h: paper.h / 2, trim: false }; };
// центр лицевой панели — туда ставятся новые элементы
const frontCenter = G => ({ x: G.seal + G.back + G.front / 2, y: G.top + G.body / 2 });
// положение развёртки на половинке листа (по центру)
const placement = b => { const G = geo(b.model), half = sheetOf(b); return { G, half, ox: (half.w - G.W) / 2, oy: (half.h - G.H) / 2 }; };
/* ---------- Готовые дизайны: фон и надписи на лицевой панели ----------
   make(b) — по развёртке модели бустера: F — центр лицевой панели, t/h — верх и высота тела (без швов),
   cx/cy — этот центр в долях листа (для центра шаблона фона) */
const DINK = '#1f1d1a', DGOLD = '#ffd23f';
function frontBox(b) {
  const { G, half, ox, oy } = placement(b), F = frontCenter(G);
  return { G, F, t: G.top, h: G.body, w: G.front, cx: (ox + F.x) / half.w, cy: (oy + F.y) / half.h };
}
const DESIGNS = {
  classic: { name: 'Classic', make: b => { const { F, t, h } = frontBox(b); return { bg: { kind: 'template', tpl: 'rays', c1: '#e2337f', c2: '#f26aa6', tcx: null, tcy: null }, els: [
    newFrame(F.x, t + h * 0.79, { w: 58, h: 17, r: 4, fillA: 0.85, border: DGOLD, borderW: 0.8 }),
    newText(F.x, t + h * 0.79, { text: 'BOOSTER', size: 12, color: DGOLD }),
    newText(F.x, t + h * 0.16, { text: 'MY SET', font: 'Luckiest Guy', size: 9, color: '#ffffff', outline: DINK, outlineW: 0.5 }),
  ] }; } },
  holo: { name: 'Holo rare', make: b => { const { F, t, h } = frontBox(b); return { bg: { kind: 'template', tpl: 'holo', c1: '#ffffff', c2: '#ffffff', ts: 1, ta: 0 }, els: [
    newText(F.x, t + h * 0.15, { text: 'RARE', font: 'Bungee', size: 11, color: '#ffffff', outline: '#3a2a6e', outlineW: 0.6 }),
    ...[-14, 0, 14].map(dx => newShape('star', F.x + dx, t + h * 0.32, { w: 8, h: 8, paint: newBg('color', '#ffffff'), border: '#3a2a6e', borderW: 0.4 })),
    newFrame(F.x, t + h * 0.82, { w: 60, h: 13, r: 6.5, fillA: 1, paint: newBg('color', '#3a2a6e'), border: '#ffffff', borderW: 0.6 }),
    newText(F.x, t + h * 0.82, { text: 'BOOSTER PACK', font: 'Righteous', size: 6, color: '#ffffff' }),
  ] }; } },
  manga: { name: 'Manga', make: b => { const { F, t, h, cx, cy } = frontBox(b); return { bg: { kind: 'template', tpl: 'speed', c1: '#ffffff', c2: DINK, ts: 1.4, tcx: cx, tcy: cy }, els: [
    newShape('burst', F.x, t + h * 0.2, { w: 40, h: 26, paint: newBg('color', '#ffd23f'), border: DINK, borderW: 0.8, rot: -6 }),
    newText(F.x, t + h * 0.2, { text: 'POW!', font: 'Luckiest Guy', size: 10, color: '#e63946', outline: DINK, outlineW: 0.5, rot: -6 }),
    newFrame(F.x, t + h * 0.84, { w: 56, h: 12, r: 0, fillA: 1, paint: newBg('color', DINK), borderW: 0 }),
    newText(F.x, t + h * 0.84, { text: 'VOLUME 1', font: 'Bebas Neue', size: 9, color: '#ffffff' }),
  ] }; } },
  night: { name: 'Starlight', make: b => { const { F, t, h } = frontBox(b); return { bg: { kind: 'template', tpl: 'sparkles', c1: '#141a33', c2: '#ffe9a8', ts: 1.2 }, els: [
    newShape('star', F.x, t + h * 0.42, { w: 30, h: 30, paint: newBg('color', '#c9a227'), borderW: 0 }),
    newText(F.x, t + h * 0.12, { text: 'STARLIGHT', font: 'Playfair Display', bold: true, size: 8, color: '#f3e3b0' }),
    newText(F.x, t + h * 0.85, { text: '— 12 CARDS —', font: 'Playfair Display', size: 4, color: '#f3e3b0' }),
  ] }; } },
  arcade: { name: 'Arcade', make: b => { const { F, t, h } = frontBox(b); return { bg: { kind: 'template', tpl: 'stripes', c1: '#2b2d42', c2: '#3d3f5c', ts: 1, ta: 0 }, els: [
    newFrame(F.x, t + h / 2, { w: 60, h: h * 0.86, r: 0, fillA: 0, border: '#f72585', borderW: 1 }),
    newText(F.x, t + h * 0.18, { text: 'PLAYER 1', font: 'Press Start 2P', size: 4.5, color: DGOLD, outline: '#2b2d42', outlineW: 0.4 }),
    newText(F.x, t + h * 0.5, { text: 'LEVEL UP', font: 'Bungee', size: 10, color: '#4cc9f0', outline: '#2b2d42', outlineW: 0.5 }),
    newText(F.x, t + h * 0.84, { text: 'INSERT COIN', font: 'Press Start 2P', size: 3.4, color: '#ffffff' }),
  ] }; } },
  kraft: { name: 'Kraft', make: b => { const { F, t, h } = frontBox(b); return { bg: { kind: 'template', tpl: 'grain', c1: '#c9a47a', c2: '#7a5a3a', ts: 1 }, els: [
    newFrame(F.x, t + h / 2, { w: 52, h: 34, r: 2, fillA: 1, paint: newBg('color', '#f6efe3'), border: DINK, borderW: 0.5 }),
    newText(F.x, t + h / 2 - 5, { text: 'Handmade', font: 'Permanent Marker', size: 8, color: DINK }),
    newText(F.x, t + h / 2 + 7, { text: 'LIMITED EDITION', font: 'Bebas Neue', size: 4.5, color: '#8a6a4f' }),
  ] }; } },
  minimal: { name: 'Minimal', make: b => { const { F, t, h } = frontBox(b); return { bg: { kind: 'color', color: '#f4f1ec' }, els: [
    newFrame(F.x, t + h / 2, { w: 54, h: h * 0.8, r: 3, fillA: 0, border: DINK, borderW: 0.4 }),
    newText(F.x, t + h * 0.45, { text: 'my set', font: 'Playfair Display', size: 9, color: DINK }),
    newText(F.x, t + h * 0.58, { text: 'BOOSTER', font: 'Ubuntu Sans', size: 3.4, color: '#8d877e' }),
  ] }; } },
  blank: { name: 'Blank', make: () => ({ bg: { kind: 'color', color: '#ffffff' }, els: [] }) },
};
// дизайн на бустер: фон (фото поверх остаётся) и надписи
function applyDesign(b, D) {
  const L = D.make(b);
  b.bg = { ...b.bg, ...L.bg }; b.els = L.els;
}
function newBooster() {
  const b = { id: uid(), model: 'poker', bg: newBg('template'), els: [] };
  applyDesign(b, DESIGNS.classic);
  return b;
}
const freshState = () => {
  const b = newBooster();
  return { v: 2, boosters: [b], active: b.id, geo: {}, exp: { mode: 'sheet', format: 'png', copies: 1, foldMarks: false } };
};
let state = freshState();
let guides = true;      // направляющие панелей и швов поверх превью (не печатаются)
let view = 'flat';      // 'flat' — развёртка (редактирование); 'packed' — как бустер выглядит собранным
const activeBooster = () => state.boosters.find(b => b.id === state.active) || state.boosters[0];
// что общий редактор (design-kit.js) знает о бустерах
const DESIGN = {
  noun: 'wrapper', boxName: 'Frame',
  items: () => state.boosters, active: () => activeBooster(),
  activate(id) { state.active = id; },
  newAt: b => frontCenter(geo(b.model)),
  bounds: b => { const { half, ox, oy } = placement(b); return { x: -ox, y: -oy, w: half.w, h: half.h }; },
  bgSize: b => sheetOf(b),
  origin: b => placement(b),
  paint: (target, b) => target === 'bg' ? b.bg : null,
  paints: b => [b.bg],
  remove: b => deleteBooster(b),
};

/* ---------- Отрисовка (одна для превью и печати; координаты элементов — в мм от угла развёртки) ---------- */
// Лист обёртки целиком (мм, начало — левый верхний угол листа): фон на весь лист, элементы — от угла развёртки.
// bleed — сколько мм фона вывести за край (для вырезного листа)
function drawSheet(c, b, imgFor, withEls = true, bleed = 0) {
  const { half, ox, oy } = placement(b), R = { x: -bleed, y: -bleed, w: half.w + 2 * bleed, h: half.h + 2 * bleed };
  c.save(); c.beginPath(); c.rect(R.x, R.y, R.w, R.h); c.clip();
  drawBg(c, b.bg, R, imgFor);
  if (withEls) { c.translate(ox, oy); for (const el of b.els) drawEl(c, el, imgFor); }
  c.restore();
}
// в ctx (пиксели), k — px на мм
function composeHalf(ctx, b, k, imgFor, bleed = 0) {
  ctx.save(); ctx.scale(k, k); ctx.translate(bleed, bleed); drawSheet(ctx, b, imgFor, true, bleed); ctx.restore();
}
// линии сгибов развёртки (мм от левого края половинки)
function foldXs(b) {
  const { G, ox } = placement(b);
  return [ox + G.seal, ox + G.seal + G.back, ox + G.seal + G.back + G.front, ox + G.W - G.seal];
}

/* ---------- Превью ---------- */
// направляющие (не печатаются): поля бумаги, зоны обжима, клапаны шва, линии сгибов, подписи панелей
function guidesSvg(b) {
  if (!guides) return '';
  const { G, half, ox, oy } = placement(b), L = -ox, T = -oy, xs = [G.seal, G.seal + G.back, G.seal + G.back + G.front, G.W - G.seal];
  const zone = (x, y, w, h, cls = 'g-zone') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${cls}"/>`;
  const label = (x, y, t, rot) => `<text x="${x}" y="${y}" class="g-label"${rot ? ` transform="rotate(-90 ${x} ${y})"` : ''}>${t}</text>`;
  let s = zone(L, T, half.w, oy) + zone(L, G.H, half.w, half.h - G.H - oy) + zone(L, 0, ox, G.H) + zone(G.W, 0, half.w - G.W - ox, G.H)
    + zone(0, 0, G.W, G.top) + zone(0, G.H - G.bottom, G.W, G.bottom) + zone(0, G.top, G.seal, G.body, 'g-seam') + zone(G.W - G.seal, G.top, G.seal, G.body, 'g-seam');
  s += xs.map(x => `<line x1="${x}" y1="${T}" x2="${x}" y2="${T + half.h}" class="g-line"/>`).join('')
    + [G.top, G.H - G.bottom].map(y => `<line x1="${L}" y1="${y}" x2="${L + half.w}" y2="${y}" class="g-line"/>`).join('');
  const my = G.top + G.body / 2;
  s += label(G.seal + G.back / 2, my, 'BACK') + label(G.seal + G.back + G.front / 2, G.top + 4, 'FRONT') + label(G.W - G.seal - G.back / 2, my, 'BACK')
    + label(G.seal / 2, my, 'glue · seam', true) + label(G.W - G.seal / 2, my, 'glue · seam', true)
    + label(G.W / 2, G.top / 2 + 1, 'SEAL · crimped') + label(G.W / 2, G.H - G.bottom / 2 + 1, 'SEAL · crimped');
  return `<g class="guides">${s}</g>`;
}
// Все бустеры в ряд, как стрипы и трекеры: масштаб общий (по самому большому листу) и от их числа не зависит —
// лишние уходят в прокрутку. Править можно любой: клик делает его активным.
/* ---------- Превью собранного бустера ----------
   Из развёртки вырезаются лицевая панель и две половины оборота (сведённые у шва), сверху — рифление обжима
   на верхнем и нижнем швах, клапан шва на обороте и лёгкий объём по краям. Только для просмотра. */
function crimp(c, w, y, h) {
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(0,0,0,.10)'); g.addColorStop(1, 'rgba(0,0,0,.04)');
  c.fillStyle = g; c.fillRect(0, y, w, h);
  for (let x = 0.6; x < w; x += 1.2) {
    c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x, y, 0.35, h);
    c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x + 0.4, y, 0.3, h);
  }
}
function pillow(c, w, h) {
  const g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(0,0,0,.18)'); g.addColorStop(0.08, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.06)'); g.addColorStop(0.92, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.18)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}
function packedCanvases(b, k) {
  const { G, half, ox, oy } = placement(b), dpr = devicePixelRatio, kk = k * dpr, px = v => Math.round(v * kk);
  const full = document.createElement('canvas'); full.width = px(half.w); full.height = px(half.h);
  composeHalf(full.getContext('2d'), b, kk, previewImg);
  const side = (w, parts) => {
    const cv = document.createElement('canvas'); cv.width = px(w); cv.height = px(G.H);
    const c = cv.getContext('2d');
    parts.forEach(([sx, dx, pw]) => c.drawImage(full, px(ox + sx), px(oy), px(pw), px(G.H), px(dx), 0, px(pw), px(G.H)));
    c.scale(kk, kk);
    return [cv, c];
  };
  const [front, fc] = side(G.front, [[G.seal + G.back, 0, G.front]]);
  crimp(fc, G.front, 0, G.top); crimp(fc, G.front, G.H - G.bottom, G.bottom); pillow(fc, G.front, G.H);
  // оборот: слева — правая панель Back, справа — левая (так они встречаются сзади)
  const [back, bc] = side(G.backW, [[G.seal + G.back + G.front, 0, G.back], [G.seal, G.back, G.back]]);
  // клапаны шва, склеенные и уложенные плашмя: полоса у шва с тенью и рифлением
  bc.fillStyle = 'rgba(0,0,0,.10)'; bc.fillRect(G.back, G.top, G.seal, G.body);
  bc.fillStyle = 'rgba(0,0,0,.28)'; bc.fillRect(G.back + G.seal - 0.3, G.top, 0.3, G.body);
  for (let y = G.top + 0.6; y < G.H - G.bottom; y += 1.2) { bc.fillStyle = 'rgba(0,0,0,.10)'; bc.fillRect(G.back, y, G.seal, 0.3); }
  crimp(bc, G.backW, 0, G.top); crimp(bc, G.backW, G.H - G.bottom, G.bottom); pillow(bc, G.backW, G.H);
  return [front, back];
}
function renderPacked() {
  const act = activeBooster(), multi = state.boosters.length > 1;
  const maxH = Math.max(...state.boosters.map(b => geo(b.model).H)), maxW = Math.max(...state.boosters.map(b => { const G = geo(b.model); return G.front + G.backW + 8; }));
  const k = viewK(maxW, maxH) * zoom;
  sheets.innerHTML = state.boosters.map((b, i) => {
    const G = geo(b.model);
    return `<div class="bface-col"><div class="sheet-cap">${multi ? `${i + 1} · ` : ''}As packed — front and back</div>
      <div class="bpack${multi && b === act ? ' active' : ''}" data-pack="${b.id}" style="gap:${8 * k}px">
        <canvas style="width:${G.front * k}px;height:${G.H * k}px"></canvas><canvas style="width:${G.backW * k}px;height:${G.H * k}px"></canvas></div></div>`;
  }).join('');
  state.boosters.forEach(b => {
    const cvs = sheets.querySelectorAll(`[data-pack="${b.id}"] canvas`);
    packedCanvases(b, k).forEach((src, j) => { cvs[j].width = src.width; cvs[j].height = src.height; cvs[j].getContext('2d').drawImage(src, 0, 0); });
  });
}
function renderSheets() {
  const act = activeBooster(), dpr = devicePixelRatio, multi = state.boosters.length > 1;
  document.querySelectorAll('#viewSeg [data-view]').forEach(x => x.classList.toggle('active', x.dataset.view === view));
  if (view === 'packed') { $('#zoomOut').textContent = `${Math.round(zoom * 100)}%`; return renderPacked(); }
  $('#boosterSeg').innerHTML = state.boosters.map((x, i) => `<button data-item="${x.id}" class="${x === act ? 'active' : ''}">${i + 1}</button>`).join('') + '<button data-add title="Add booster">+</button>';
  const sizes = state.boosters.map(sheetOf), narrow = matchMedia('(max-width: 1100px)').matches;
  // на узком экране — по одному на экран, вписан; на широком — общий масштаб
  const kOf = S => (narrow ? viewK(S.w, S.h) : viewK(Math.max(...sizes.map(x => x.w)), Math.max(...sizes.map(x => x.h)))) * zoom;
  $('#zoomOut').textContent = `${Math.round(zoom * 100)}%`;
  beginRebuild();
  sheets.innerHTML = state.boosters.map((b, i) => {
    const { half, ox, oy } = placement(b), k = kOf(half);
    return `<div class="bface-col"><div class="sheet-cap">${multi ? `${i + 1} · ` : ''}${half.trim ? `${paper.name} strip, cut across` : `½ ${paper.name} sheet`} · ${fmt(half.w)} × ${fmt(half.h)} mm</div>
      <div class="bface${multi && b === act ? ' active' : ''}" data-item="${b.id}" style="width:${half.w * k}px;height:${half.h * k}px">
        <canvas width="${Math.round(half.w * k * dpr)}" height="${Math.round(half.h * k * dpr)}"></canvas>
        <svg viewBox="${-ox} ${-oy} ${half.w} ${half.h}" data-item="${b.id}">${guidesSvg(b)}${itemElsSvg(b, k)}</svg></div></div>`;
  }).join('') + '<div class="bface-col add-col"><button class="add-strip" data-add>+ Add booster</button></div>';
  endRebuild();
  state.boosters.forEach(b => {
    const cv = faceOf(b.id).querySelector('canvas'), kk = cv.width / sheetOf(b).w, c = cv.getContext('2d');
    c.scale(kk, kk);
    drawSheet(c, b, previewImg, false);
  });
  viewScaleNow = kOf(sheetOf(act));
  if (narrow && multi) sheets.scrollLeft = state.boosters.indexOf(act) * sheets.clientWidth;
  afterRender();
}

/* ---------- Боковая панель ---------- */
function renderPanel() {
  $('#exportBtn').classList.toggle('active', exportPanel);
  if (exportPanel) return renderExportPanel();
  const b = activeBooster(), el = selEl(), n = state.boosters.length;
  if (el) { $('#panel').innerHTML = elPanel(el); drawTplThumbs(); return; }
  $('#panel').innerHTML = `<div class="sec"><h3>Booster${n > 1 ? ` ${state.boosters.indexOf(b) + 1}` : ''}</h3>
    <label class="f">Press model<select data-b="model">${Object.entries(MODELS).map(([id, m]) => opt(id, b.model, m.name)).join('')}</select></label>
    <label class="f check"><input type="checkbox" id="guidesToggle" ${guides ? 'checked' : ''}> Show seals and seam (not printed)</label>
    <details class="geo-box"${state.geo?.[b.model] ? ' open' : ''}><summary>Template, mm${state.geo?.[b.model] ? ' · adjusted' : ''}</summary>
    <div class="geo-grid">${GEO_KEYS.map(([key, label]) => `<label class="f">${label}<input type="number" min="0" max="200" step="0.1" value="${fmt(geo(b.model)[key])}" data-geo="${key}"></label>`).join('')}</div>
    <p class="note">${(() => { const G = geo(b.model); return `Wrapper ${fmt(G.W)} × ${fmt(G.H)} mm${G.sheet === 'strip' ? ` on a full-width ${paper.name} strip ${fmt(G.H)} mm tall` : ` on a half ${paper.name} sheet`}.`; })()} Changes apply to every ${MODELS[b.model].name.split(' ·')[0]} booster.</p>
    <button class="btn block" data-act="geoReset" ${state.geo?.[b.model] ? '' : 'disabled'}>Reset to default sizes</button></details></div>
    <div class="sec"><h3>Design</h3><div class="design-grid">${Object.entries(DESIGNS).map(([id, D]) => `<button type="button" class="tpl-btn design-btn" data-design="${id}" title="${D.name}"><canvas></canvas><span>${D.name}</span></button>`).join('')}</div>
    <p class="note">Replaces the background and the texts and frames of this booster; a photo on the background stays. Undo (Ctrl+Z) brings the old ones back.</p></div>
    ${bgPanel(b.bg, 'Background · whole wrapper', { move: 'Drag the background to reframe it; scroll wheel to zoom.', pick: 'Click a photo in Materials below (or drop one onto the wrapper) to put it on top of the background.' })}
    ${addSection('New items appear on the front. Click an item to edit it, drag to move, drag the round handle to resize. The front may shift a little when packing — keep important things away from its edges.')}
    <div class="sec"><div class="row"><button class="btn" data-act="dupBooster">Duplicate booster</button>
    <button class="btn" data-act="delBooster" ${n > 1 ? '' : 'disabled'}>Delete booster</button></div></div>`;
  drawTplThumbs(); drawDesignThumbs(b);
}

/* ---------- Ввод в панели: настройки бустера и экспорт (краски и элементы — в design-kit.js) ---------- */
panel.addEventListener('input', e => {
  const t = e.target, b = activeBooster();
  if (t.id === 'guidesToggle') { guides = t.checked; return renderSheets(); }
  if (t.dataset.b === 'model') {
    // элементы переезжают вместе с центром лицевой панели — остаются на своих местах относительно Front
    const from = frontCenter(geo(b.model));
    b.model = t.value in MODELS ? t.value : 'poker';
    const to = frontCenter(geo(b.model));
    b.els.forEach(el => { el.x += to.x - from.x; el.y += to.y - from.y; });
    renderSheets(); renderPanel(); return save();
  }
  if (t.dataset.geo) {
    const v = parseFloat(t.value);
    if (!Number.isFinite(v) || v < 0) return;
    state.geo = { ...state.geo, [b.model]: { ...(state.geo?.[b.model] || {}), [t.dataset.geo]: clamp(v, 0, 200) } };
    renderSheets(); return save();
  }
  if (t.dataset.ex) {
    const key = t.dataset.ex;
    state.exp[key] = t.type === 'checkbox' ? t.checked : key === 'copies' ? Math.round(clamp(parseFloat(t.value) || 1, 1, 50)) : t.value;
    if (key === 'mode') renderPanel(); else updatePackNote();
    save();
  }
});
// миниатюры дизайнов — на развёртке этого бустера, с его фото
function drawDesignThumbs(b) {
  const { half } = placement(b);
  $('#panel').querySelectorAll('[data-design] canvas').forEach(cv => {
    const W = 64, k = 2 * W / half.w; cv.width = Math.round(half.w * k); cv.height = Math.round(half.h * k);
    cv.style.width = `${W}px`; cv.style.height = `${W * half.h / half.w}px`;
    const L = DESIGNS[cv.parentElement.dataset.design].make(b), c = cv.getContext('2d');
    c.scale(k, k); drawSheet(c, { ...b, bg: { ...b.bg, ...L.bg }, els: L.els }, previewImg);
  });
}
panel.addEventListener('click', e => {
  const design = e.target.closest('[data-design]')?.dataset.design;
  if (design && DESIGNS[design]) { applyDesign(activeBooster(), DESIGNS[design]); selected = null; return changed(); }
  const act = e.target.closest('[data-act]')?.dataset.act, b = activeBooster();
  if (act === 'closeExport') { exportPanel = false; renderPanel(); }
  else if (act === 'dlSheet') exportPdf();
  else if (act === 'dlImages') exportImages();
  else if (act === 'geoReset') { const g = { ...state.geo }; delete g[b.model]; state.geo = g; changed(); }
  else if (act === 'dupBooster') addBooster(true);
  else if (act === 'delBooster') deleteBooster(b);
});

/* ---------- Несколько бустеров ---------- */
// dup — копия сразу за текущим; иначе новый (тоже по образцу текущего) — в конец
function addBooster(dup) {
  const a = activeBooster(), b = JSON.parse(JSON.stringify(a));
  b.id = uid(); b.els.forEach(el => { el.id = uid(); });
  if (dup) state.boosters.splice(state.boosters.indexOf(a) + 1, 0, b); else state.boosters.push(b);
  state.active = b.id; selected = null; exportPanel = false;
  changed();
  faceOf(b.id)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}
function deleteBooster(b) {
  if (state.boosters.length < 2) return;
  const i = state.boosters.indexOf(b);
  state.boosters.splice(i, 1);
  state.active = state.boosters[Math.min(i, state.boosters.length - 1)].id; selected = null;
  changed();
}
$('#boosterSeg').addEventListener('click', e => {
  if (e.target.closest('[data-add]')) return addBooster();
  const id = e.target.closest('[data-item]')?.dataset.item;
  if (id && setActiveItem(id)) { renderSheets(); renderPanel(); }
});
sheets.addEventListener('click', e => {
  if (e.target.closest('[data-add]')) return addBooster();
  // в виде «как упакован» клик выбирает бустер
  const id = e.target.closest('[data-pack]')?.dataset.pack;
  if (id && setActiveItem(id)) { renderSheets(); renderPanel(); }
});
$('#viewSeg').addEventListener('click', e => {
  const v = e.target.closest('[data-view]')?.dataset.view;
  if (!v || v === view) return;
  if (editing) finishEdit();
  view = v; selected = null;
  renderSheets(); renderPanel();
});
// узкий экран: свайп между бустерами — активным становится тот, что на экране
sheets.addEventListener('scroll', () => {
  if (!matchMedia('(max-width: 1100px)').matches || !sheets.clientWidth || drag || editing) return;
  const b = state.boosters[Math.round(sheets.scrollLeft / sheets.clientWidth)];
  if (b && b.id !== state.active) {
    state.active = b.id; selected = null;
    document.querySelectorAll('#boosterSeg [data-item]').forEach(x => x.classList.toggle('active', x.dataset.item === b.id));
    renderPanel();
  }
}, { passive: true });
$('#addBtn').addEventListener('click', () => addBooster());
$('#exportBtn').addEventListener('click', () => { exportPanel = !exportPanel; selected = null; renderSheets(); renderPanel(); });
// Очистить: удалить все бустеры и начать с одного нового (Undo вернёт); материалы остаются
$('#resetBtn').addEventListener('click', () => {
  const b = newBooster();
  state.boosters = [b]; state.active = b.id; selected = null; exportPanel = false;
  changed();
});

/* ---------- Материалы: что продукт сообщает shared.js ---------- */
const APP = {
  key: 'booster',
  histIgnore: ['exp', 'active'],
  usedPhotos: kitUsedPhotos,
  restore: restoreState, projectName: 'boosters', sceneLabel: () => kitSceneLabel(), afterOpen: () => kitAfterOpen(),
  // клик по фото в Materials — в выбранную рамку, иначе фоном всей обёртки
  pick: pickPhoto,
  sanitize: kitSanitize,
  afterRestore(prev) {
    const was = new Map(prev.boosters.map(b => [b.id, JSON.stringify(b)]));
    const diff = state.boosters.find(b => was.get(b.id) !== JSON.stringify(b));
    if (diff) state.active = diff.id;
    if (!state.boosters.some(b => b.id === state.active)) state.active = state.boosters[0].id;
    if (!selEl()) selected = null;
  },
};

/* ---------- Экспорт ---------- */
// порядок обёрток на печать: каждый бустер copies раз; по 2 на лист бумаги, разные модели на один лист не попадают
const printList = () => state.boosters.flatMap(b => Array(state.exp.copies).fill(b));
function printPages() {
  const pages = [];
  for (const b of printList()) {
    const last = pages[pages.length - 1];
    if (last && last.length < 2 && last[0].model === b.model) last.push(b); else pages.push([b]);
  }
  return pages;
}
const packNote = () => { const n = printList().length, p = printPages().length; return `${n} wrapper${n === 1 ? '' : 's'} → ${p} sheet${p === 1 ? '' : 's'} of ${paper.name}, 2 per sheet.`; };
function updatePackNote() { const el = $('#packNote'); if (el) el.textContent = packNote(); }
function renderExportPanel() {
  const x = state.exp, n = state.boosters.length, trim = state.boosters.some(b => sheetOf(b).trim), half = state.boosters.some(b => !sheetOf(b).trim);
  let html = `<div class="sec">${panelTitle('Export', 'closeExport')}
    ${paperSelect()}
    <label class="f">Export as<select data-ex="mode">${opt('sheet', x.mode, 'Sheets for printing (PDF)')}${opt('images', x.mode, 'Images, one wrapper each')}</select></label></div>`;
  if (x.mode === 'sheet') html += `<div class="sec">
    <label class="f">Copies of each booster<input type="number" min="1" max="50" step="1" value="${x.copies}" data-ex="copies"></label>
    <label class="f check"><input type="checkbox" data-ex="foldMarks" ${x.foldMarks ? 'checked' : ''}> Small fold marks at the paper edge</label>
    <p class="note" id="packNote">${packNote()}</p>
    <p class="note">Print at 100% (“actual size”), without “fit to page”. The two wrappers touch, with no gap and no cut marks — cut between them wherever suits your cutter.${half ? ' Standard: each half goes into the press whole.' : ''}${trim ? ` Compact: the strips sit in the middle of the paper; their background runs ${PIECE_BLEED} mm past the top and bottom, so trim those edges a little inside.` : ''}</p>
    <button class="btn primary block" data-act="dlSheet">Download PDF</button></div>`;
  else html += `<div class="sec">
    <label class="f">Format<select data-ex="format">${opt('png', x.format, 'PNG')}${opt('jpg', x.format, 'JPG')}</select></label>
    <p class="note">One image per booster at ${DPI} dpi, exactly the size of its sheet.</p>
    <button class="btn primary block" data-act="dlImages">Download ${n > 1 ? `all ${n} (ZIP)` : 'image'}</button></div>`;
  $('#panel').innerHTML = html + doneButton('closeExport');
}
// засечки сгибов у края листа обёртки; (x0, y0) — его левый верхний угол на бумаге, мм
function drawFoldMarks(ctx, k, b, x0, y0) {
  if (!state.exp.foldMarks) return;
  const S = sheetOf(b);
  ctx.save(); ctx.scale(k, k); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 0.2;
  foldXs(b).forEach(x => { ctx.beginPath(); ctx.moveTo(x0 + x, y0); ctx.lineTo(x0 + x, y0 + 2.5); ctx.moveTo(x0 + x, y0 + S.h - 2.5); ctx.lineTo(x0 + x, y0 + S.h); ctx.stroke(); });
  ctx.restore();
}
function exportPdf() {
  const pages = printPages(), k = DPI / 25.4;
  return busy('Preparing PDF…', async () => {
    const imgFor = await prepareAssets(state.boosters), out = [];
    for (const pg of pages) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(paper.w * k); cv.height = Math.round(paper.h * k);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      // два листа друг над другом встык: стандартные — половины бумаги, полосы Compact — по центру.
      // Каждый рисуется со своим вылетом и обрезается по шву (целая строка пикселей) — без белой щели и без нахлёста
      const S = sheetOf(pg[0]), y0 = S.trim ? (paper.h - 2 * S.h) / 2 : 0, bp = Math.round(PIECE_BLEED * k);
      const ys = pg.map((b, j) => y0 + j * S.h), seam = Math.round((y0 + S.h) * k);
      pg.forEach((b, j) => {
        const tc = document.createElement('canvas');
        tc.width = Math.round(S.w * k) + 2 * bp; tc.height = Math.round(S.h * k) + 2 * bp;
        composeHalf(tc.getContext('2d'), b, k, imgFor, PIECE_BLEED);
        ctx.save(); ctx.beginPath();
        if (pg.length > 1) j ? ctx.rect(0, seam, cv.width, cv.height - seam) : ctx.rect(0, 0, cv.width, seam);
        else ctx.rect(0, 0, cv.width, cv.height);
        ctx.clip();
        ctx.drawImage(tc, -bp, Math.round(ys[j] * k) - bp);
        ctx.restore();
        drawFoldMarks(ctx, k, b, 0, ys[j]);
      });
      out.push({ bytes: new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', 0.94)).arrayBuffer()), W: cv.width, H: cv.height });
    }
    download(makePdf(out), `boosters_${paper.name}.pdf`);
  });
}
function exportImages() {
  const jpg = state.exp.format === 'jpg', k = DPI / 25.4;
  return busy('Preparing images…', async () => {
    const imgFor = await prepareAssets(state.boosters), files = [];
    for (const [i, b] of state.boosters.entries()) {
      const S = sheetOf(b), cv = document.createElement('canvas');
      cv.width = Math.round(S.w * k); cv.height = Math.round(S.h * k);
      composeHalf(cv.getContext('2d'), b, k, imgFor);
      files.push({ blob: await withDpi(await canvasBlob(cv, jpg ? 'image/jpeg' : 'image/png', 0.95), DPI), name: `booster-${i + 1}_${S.trim ? `${fmt(S.w)}x${fmt(S.h)}mm` : `half-${paper.name}`}.${jpg ? 'jpg' : 'png'}` });
    }
    await downloadFiles(files, 'boosters.zip');
  });
}

/* ---------- Запуск (хранение, материалы и Undo — в shared.js) ---------- */
// сохранённые бустеры (из хранилища или файла сцены) → state; false — не бустеры
function restoreState(saved) {
  if (!(saved?.v === 1 || saved?.v === 2) || !saved.boosters?.length) return false;
  {
    const f = freshState();
    state = { ...f, active: saved.active, geo: saved.geo || {}, exp: { ...f.exp, ...saved.exp }, boosters: saved.boosters.map(b => {
      const model = b.model in MODELS ? b.model : 'poker', G = geo(model);
      // v1: стороны Front/Back отдельно — фон берём с лицевой, элементы переносим на развёртку
      const els = (b.els || []).map(upgradeEl).map(el => {
        if (!el.face) return el;
        const x = el.face === 'front' ? G.seal + G.back + el.x : el.x < G.back ? G.seal + G.back + G.front + el.x : G.seal + el.x - G.back;
        const { face: _, ...rest } = el;
        return { ...rest, x };
      });
      return { id: b.id, model, bg: { ...newBg(), ...upgradePaint(b.bg || b.front) }, els };
    }) };
    if (!state.boosters.some(b => b.id === state.active)) state.active = state.boosters[0].id;
    APP.sanitize();
  }
  return true;
}
async function init() {
  restoreState(await loadStudio());
  changed();
  histReset();
  analyzeMissing();
}
init();
