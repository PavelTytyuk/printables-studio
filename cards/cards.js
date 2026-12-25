'use strict';

/* ---------- Card Studio: колода карт — рубашка (одна на всю колоду) и лицевые стороны ----------
   Карта: картинка в окне рамки, рамка вокруг (цвет, шаблон или фото) и элементы — надписи и плашки.
   Рубашка устроена так же. Размер общий для колоды: Poker, Bridge или Tarot.
   Печать: лицевые стороны сеткой на A4/Letter с вылетом 2 мм и метками реза; к каждому листу — лист рубашек,
   зеркально по горизонтали, для двусторонней печати с переворотом по длинному краю.
   Координаты элементов — в мм от левого верхнего угла карты.
   Редактор (надписи, плашки, краски, правка на месте, зум) — общий, в design-kit.js. */
const SIZES = {
  poker: { name: 'Poker · 63.5 × 88.9 mm (2.5 × 3.5 in)', w: 63.5, h: 88.9 },
  bridge: { name: 'Bridge · 57.2 × 88.9 mm (2.25 × 3.5 in)', w: 57.15, h: 88.9 },
  tarot: { name: 'Tarot · 69.9 × 120.7 mm (2.75 × 4.75 in)', w: 69.85, h: 120.65 },
};
const CORNER = 3.2;  // скругление углов карты — только в превью (печатается прямоугольник, углы скругляют после резки)
const SAFE = 3;      // безопасная зона от края: при резке карта может сместиться на миллиметр-два
const cardSize = (size = state.size) => SIZES[size] || SIZES.poker;

/* ---------- Состояние ---------- */
const newCardFrame = (color = '#1f1d1a') => ({ on: true, width: 3.5, radius: 2.5, paint: newBg('color', color) });
// Готовые раскладки карты: рамка и элементы (картинка карты не меняется). S — размер карты, мм
const ink = '#1f1d1a', paperW = '#fbfaf8', gold = '#c9a227';
// нижняя плашка цвета рамки: от top (мм) до края карты с вылетом и во всю ширину — заходит под рамку,
// чтобы на стыке с окном картинки не просвечивал фон
const bottomPanel = (S, top) => newFrame(S.w / 2, (top + S.h + BLEED) / 2, { w: S.w + 2 * BLEED, h: S.h + BLEED - top, r: 0, fillA: 1, paint: newBg('color', paperW), borderW: 0 });
const LAYOUTS = {
  blank: { name: 'Blank', make: () => ({ frame: { ...newCardFrame(), on: false }, els: [] }) },
  framed: { name: 'Framed', make: () => ({ frame: newCardFrame(), els: [] }) },
  classic: { name: 'Classic', make: S => ({ frame: newCardFrame(), els: [
    newFrame(S.w / 2, 9.5, { w: S.w - 9, h: 7, r: 1.5, fillA: 0.85, border: '#ffd23f', borderW: 0.4 }),
    newText(S.w / 2, 9.5, { text: 'Card name', font: 'Righteous', size: 4.2 }),
    newFrame(S.w / 2, S.h - 15, { w: S.w - 9, h: 20, r: 2, fillA: 0.9, paint: newBg('color', paperW), border: ink, borderW: 0.4 }),
    newText(S.w / 2, S.h - 15, { text: 'Description', size: 3, color: ink }),
  ] }) },
  snapshot: { name: 'Snapshot', make: S => ({ frame: { ...newCardFrame(paperW), width: 3.5, radius: 0 }, els: [
    bottomPanel(S, S.h - 3.5 - 14),
    newText(S.w / 2, S.h - 3.5 - 7, { text: 'Caption', font: 'Permanent Marker', size: 4.5, color: ink }),
  ] }) },
  banner: { name: 'Banner', make: S => ({ frame: { ...newCardFrame('#ffffff'), width: 2.5, radius: 2 }, els: [
    newFrame(S.w / 2, S.h - 12, { w: S.w - 12, h: 10, r: 5, fillA: 1, paint: newBg('color', '#e2337f'), border: '#ffffff', borderW: 0.6 }),
    newText(S.w / 2, S.h - 12, { text: 'CARD NAME', font: 'Bebas Neue', size: 6 }),
  ] }) },
  game: { name: 'Game', make: S => ({ frame: newCardFrame(), els: [
    newFrame(S.w / 2 - 5, 9.5, { w: S.w - 19, h: 7, r: 1.5, fillA: 0.85, border: '#ffd23f', borderW: 0.4 }),
    newText(S.w / 2 - 5, 9.5, { text: 'Card name', font: 'Righteous', size: 4 }),
    newShape('ellipse', S.w - 9.5, 9.5, { w: 9, h: 9, paint: newBg('color', '#ffd23f'), border: ink, borderW: 0.5 }),
    newText(S.w - 9.5, 9.5, { text: '3', font: 'Luckiest Guy', size: 5.5, color: ink }),
    newFrame(S.w / 2, S.h - 19, { w: S.w - 9, h: 18, r: 2, fillA: 0.92, paint: newBg('color', paperW), border: ink, borderW: 0.4 }),
    newText(S.w / 2, S.h - 19, { text: 'What the card does', size: 3, color: ink }),
    newFrame(S.w - 12.5, S.h - 7.5, { w: 15, h: 7, r: 3.5, fillA: 1, border: '#ffd23f', borderW: 0.4 }),
    newText(S.w - 12.5, S.h - 7.5, { text: '2 / 3', font: 'Luckiest Guy', size: 4 }),
  ] }) },
  arcana: { name: 'Arcana', make: S => ({ frame: { ...newCardFrame(gold), width: 4, radius: 1 }, els: [
    newFrame(S.w / 2, 9.5, { w: 16, h: 7, r: 3.5, fillA: 0.85, border: gold, borderW: 0.4 }),
    newText(S.w / 2, 9.5, { text: 'XVII', font: 'Playfair Display', bold: true, size: 3.6, color: '#f3e3b0' }),
    newFrame(S.w / 2, S.h - 10, { w: S.w - 14, h: 9, r: 1, fillA: 0.9, border: gold, borderW: 0.4 }),
    newText(S.w / 2, S.h - 10, { text: 'THE STAR', font: 'Playfair Display', bold: true, size: 4, color: '#f3e3b0' }),
  ] }) },
  corners: { name: 'Corners', make: S => ({ frame: { ...newCardFrame(), on: false }, els: [
    newText(8, 10, { text: 'A', font: 'Righteous', size: 8, outline: ink, outlineW: 0.4 }),
    newText(S.w - 8, S.h - 10, { text: 'A', font: 'Righteous', size: 8, outline: ink, outlineW: 0.4, rot: 180 }),
  ] }) },
  headline: { name: 'Headline', make: S => ({ frame: { ...newCardFrame(), width: 3, radius: 1.5 }, els: [
    newFrame(S.w / 2, 3 + 7, { w: S.w - 6, h: 14, r: 0, fillA: 1, borderW: 0 }),
    newText(S.w / 2, 3 + 7, { text: 'CARD NAME', font: 'Anton', size: 6 }),
  ] }) },
  badge: { name: 'Badge', make: S => ({ frame: { ...newCardFrame('#ffffff'), width: 3, radius: 2.5 }, els: [
    newShape('burst', S.w - 11, 11, { w: 16, h: 16, paint: newBg('color', '#ffd23f'), border: ink, borderW: 0.4, rot: 12 }),
    newText(S.w - 11, 11, { text: 'NEW!', font: 'Luckiest Guy', size: 3.6, color: ink, rot: 12 }),
    newFrame(S.w / 2, S.h - 11, { w: S.w - 10, h: 9, r: 1.5, fillA: 0.9, paint: newBg('color', '#ffffff'), border: ink, borderW: 0.4 }),
    newText(S.w / 2, S.h - 11, { text: 'Card name', font: 'Righteous', size: 4.2, color: ink }),
  ] }) },
  retro: { name: 'Retro', make: S => ({ frame: { ...newCardFrame('#2b2d42'), width: 4.5, radius: 0 }, els: [
    newFrame(S.w / 2, S.h / 2, { w: S.w - 12, h: S.h - 12, r: 0, fillA: 0, borderW: 0.8, border: '#ffd23f' }),
    newText(S.w / 2, 11, { text: 'PLAYER 1', font: 'Press Start 2P', size: 2.8, color: '#ffd23f', outline: '#2b2d42', outlineW: 0.4 }),
    newText(S.w / 2, S.h - 11, { text: 'LEVEL 01', font: 'Press Start 2P', size: 2.4, color: '#ffffff', outline: '#2b2d42', outlineW: 0.4 }),
  ] }) },
  rarity: { name: 'Rarity', make: S => ({ frame: { ...newCardFrame(), width: 3.5, radius: 2.5 }, els: [
    newFrame(S.w / 2, S.h - 13, { w: S.w - 9, h: 14, r: 2, fillA: 0.88, border: '#ffd23f', borderW: 0.4 }),
    newText(S.w / 2, S.h - 15.5, { text: 'Card name', font: 'Righteous', size: 4.2 }),
    ...[-6, 0, 6].map(dx => newShape('star', S.w / 2 + dx, S.h - 9.5, { w: 4.5, h: 4.5, paint: newBg('color', '#ffd23f'), borderW: 0 })),
  ] }) },
  split: { name: 'Split', make: S => ({ frame: { ...newCardFrame(paperW), width: 3, radius: 1.5 }, els: [
    bottomPanel(S, S.h - 3 - S.h * 0.38),
    newText(S.w / 2, S.h * 0.66, { text: 'Card name', font: 'Playfair Display', bold: true, size: 4.6, color: ink }),
    newText(S.w / 2, S.h * 0.8, { text: 'A few words about it', size: 3, color: '#56514b' }),
  ] }) },
};
// Готовые рубашки: фон (без фото), рамка и надписи
const BACKS = {
  classic: { name: 'Sunburst', make: S => ({ bg: { kind: 'template', tpl: 'rays', c1: '#1f3a8a', c2: '#2f6fed' }, frame: { ...newCardFrame('#ffd23f'), radius: 3 },
    els: [newText(S.w / 2, S.h / 2, { text: 'MY DECK', font: 'Luckiest Guy', size: 9, outline: ink, outlineW: 0.5 })] }) },
  pattern: { name: 'Harlequin', make: S => ({ bg: { kind: 'template', tpl: 'harlequin', c1: '#7a1f3d', c2: '#a8325a', ts: 0.8, ta: 0 }, frame: { ...newCardFrame('#f3e3b0'), width: 3, radius: 2 },
    els: [newShape('ellipse', S.w / 2, S.h / 2, { w: 26, h: 26, paint: newBg('color', '#f3e3b0'), border: '#7a1f3d', borderW: 0.6 }),
      newText(S.w / 2, S.h / 2, { text: 'MD', font: 'Playfair Display', bold: true, size: 8, color: '#7a1f3d' })] }) },
  holo: { name: 'Holo', make: S => ({ bg: { kind: 'template', tpl: 'holo', c1: '#ffffff', c2: '#ffffff', ts: 1, ta: 0 }, frame: { ...newCardFrame(), on: false },
    els: [newText(S.w / 2, S.h / 2, { text: 'MY DECK', font: 'Bungee', size: 7, color: '#ffffff', outline: '#3a2a6e', outlineW: 0.5 })] }) },
  night: { name: 'Night', make: S => ({ bg: { kind: 'template', tpl: 'sparkles', c1: '#141a33', c2: '#ffe9a8', ts: 1 }, frame: { ...newCardFrame(gold), width: 2.5, radius: 2 },
    els: [newShape('star', S.w / 2, S.h / 2, { w: 22, h: 22, paint: newBg('color', gold), borderW: 0 })] }) },
  minimal: { name: 'Minimal', make: S => ({ bg: { kind: 'color', color: '#1f1d1a' }, frame: { ...newCardFrame(gold), width: 1.2, radius: 2.5 },
    els: [newText(S.w / 2, S.h / 2, { text: 'MY DECK', font: 'Playfair Display', size: 5, color: gold })] }) },
  blank: { name: 'Blank', make: () => ({ bg: { kind: 'color', color: '#ffffff' }, frame: { ...newCardFrame(), on: false }, els: [] }) },
};
const presetsFor = it => isBack(it) ? BACKS : LAYOUTS;
// раскладка поверх карты: рубашка меняет и фон (фото и кадр фото остаются)
function applyPreset(it, P) {
  const L = P.make(cardSize());
  it.frame = L.frame; it.els = L.els;
  if (L.bg) it.bg = { ...it.bg, ...L.bg };
}
// новая колода начинается с пустой карты; раскладку выбирают в панели
function newCard(size) {
  return { id: uid(), bg: newBg('color', '#ffffff'), ...LAYOUTS.blank.make(cardSize(size)) };
}
function newBack(size) {
  const L = BACKS.classic.make(cardSize(size));
  return { id: 'back', ...L, bg: newBg(L.bg.kind, '#1f3a8a', L.bg) };
}
const freshState = () => {
  const c = newCard('poker');
  return { v: 1, size: 'poker', back: newBack('poker'), cards: [c], active: c.id, exp: { mode: 'sheet', format: 'png', copies: 1, backs: true, marks: true, offX: 0, offY: 0 } };
};
let state = freshState();
let guides = true;          // безопасная зона поверх превью (не печатается)
let lastTarget = 'bg';      // в какую краску класть фото по клику в Materials: картинка или рамка карты
const isBack = it => it === state.back;
const items = () => [state.back, ...state.cards];
const activeItem = () => items().find(x => x.id === state.active) || state.cards[0];
// окно картинки: внутри рамки или (без рамки) вся карта с вылетом
const windowRect = it => {
  const S = cardSize(), f = it.frame;
  return f.on ? { x: f.width, y: f.width, w: Math.max(1, S.w - 2 * f.width), h: Math.max(1, S.h - 2 * f.width) } : { x: -BLEED, y: -BLEED, w: S.w + 2 * BLEED, h: S.h + 2 * BLEED };
};
// что общий редактор (design-kit.js) знает о картах
const DESIGN = {
  noun: 'card', boxName: 'Box',
  items, active: activeItem,
  activate(id) { state.active = id; lastTarget = 'bg'; layoutMsg = null; },
  newAt: () => { const S = cardSize(); return { x: S.w / 2, y: S.h / 2 }; },
  bounds: () => { const S = cardSize(); return { x: 0, y: 0, w: S.w, h: S.h, r: CORNER }; },
  bgSize: it => windowRect(it),
  underClip: it => it.frame.on ? { ...windowRect(it), r: Math.min(it.frame.radius, windowRect(it).w / 2, windowRect(it).h / 2) } : null,
  frameName: 'card frame',
  paintRect: (target, it) => target === 'cframe' ? { w: cardSize().w + 2 * BLEED, h: cardSize().h + 2 * BLEED } : windowRect(it),
  origin: () => ({ ox: 0, oy: 0 }),
  paint: (target, it) => target === 'bg' ? it.bg : target === 'cframe' ? it.frame.paint : null,
  paints: it => [it.bg, it.frame.paint],
  remove: it => deleteCard(it), // рубашку не удалить — deleteCard её пропускает
  pickTarget: () => activeItem().frame.on ? lastTarget : 'bg',
  // брошено на рамку (вне окна картинки) — в рамку
  dropTarget(it, p) {
    const W = windowRect(it);
    return it.frame.on && (p.x < W.x || p.y < W.y || p.x > W.x + W.w || p.y > W.y + W.h) ? 'cframe' : 'bg';
  },
};

/* ---------- Отрисовка (одна для превью и печати) ---------- */
// Карта целиком, с вылетом BLEED за край: рамка на всю площадь, картинка — в её окне, сверху элементы
// withEls: true — все элементы, 'under' — только те, что под рамкой (превью: остальные рисует SVG)
function drawCard(c, it, imgFor, withEls = true) {
  const S = cardSize(), full = { x: -BLEED, y: -BLEED, w: S.w + 2 * BLEED, h: S.h + 2 * BLEED };
  c.save(); c.beginPath(); c.rect(full.x, full.y, full.w, full.h); c.clip();
  if (it.frame.on) {
    drawBg(c, it.frame.paint, full, imgFor);
    const W = windowRect(it);
    c.save(); c.beginPath(); c.roundRect(W.x, W.y, W.w, W.h, Math.min(it.frame.radius, W.w / 2, W.h / 2)); c.clip();
    drawBg(c, it.bg, W, imgFor);
    // элементы «под рамкой» — в окне картинки, рамка их перекрывает
    if (withEls) for (const el of it.els) if (el.under) drawEl(c, el, imgFor);
    c.restore();
  } else drawBg(c, it.bg, full, imgFor);
  if (withEls === true) for (const el of it.els) if (!el.under || !it.frame.on) drawEl(c, el, imgFor);
  c.restore();
}
// карта на холсте печати: размер с вылетом, k — px на мм
function cardCanvas(it, k, imgFor) {
  const S = cardSize(), cv = document.createElement('canvas');
  cv.width = Math.round((S.w + 2 * BLEED) * k); cv.height = Math.round((S.h + 2 * BLEED) * k);
  const c = cv.getContext('2d'); c.scale(k, k); c.translate(BLEED, BLEED);
  drawCard(c, it, imgFor);
  return cv;
}

/* ---------- Превью ---------- */
const guidesSvg = () => {
  if (!guides) return '';
  const S = cardSize();
  return `<g class="guides"><rect x="${SAFE}" y="${SAFE}" width="${S.w - 2 * SAFE}" height="${S.h - 2 * SAFE}" rx="1.5" class="g-line"/></g>`;
};
// рубашка и все карты в ряд; масштаб общий и от их числа не зависит — лишние уходят в прокрутку
function renderSheets() {
  const S = cardSize(), list = items(), act = activeItem(), dpr = devicePixelRatio, narrow = matchMedia('(max-width: 1100px)').matches;
  $('#cardSeg').innerHTML = list.map((x, i) => `<button data-item="${x.id}" class="${x === act ? 'active' : ''}">${isBack(x) ? 'Back' : i}</button>`).join('') + '<button data-add title="Add card">+</button>';
  const k = (narrow ? viewK(S.w, S.h) : Math.min(viewK(S.w, S.h), 6)) * zoom;
  $('#zoomOut').textContent = `${Math.round(zoom * 100)}%`;
  beginRebuild();
  sheets.innerHTML = list.map((it, i) => `<div class="bface-col"><div class="sheet-cap">${isBack(it) ? 'Back · all cards' : `Card ${i}`}</div>
      <div class="bface card${it === act ? ' active' : ''}" data-item="${it.id}" style="width:${S.w * k}px;height:${S.h * k}px;border-radius:${CORNER * k}px">
        <canvas width="${Math.round(S.w * k * dpr)}" height="${Math.round(S.h * k * dpr)}"></canvas>
        <svg viewBox="0 0 ${S.w} ${S.h}" data-item="${it.id}">${guidesSvg()}${itemElsSvg(it, k)}</svg></div></div>`).join('')
    + '<div class="bface-col add-col"><button class="add-strip" data-add>+ Add card</button></div>';
  endRebuild();
  list.forEach(it => {
    const cv = faceOf(it.id).querySelector('canvas'), kk = cv.width / S.w, c = cv.getContext('2d');
    c.scale(kk, kk);
    drawCard(c, it, previewImg, 'under');
  });
  viewScaleNow = k;
  if (narrow) sheets.scrollLeft = list.indexOf(act) * sheets.clientWidth;
  afterRender();
}

/* ---------- Боковая панель ---------- */
function renderPanel() {
  $('#exportBtn').classList.toggle('active', exportPanel);
  if (exportPanel) return renderExportPanel();
  const it = activeItem(), el = selEl(), f = it.frame, n = state.cards.length;
  if (el) { $('#panel').innerHTML = elPanel(el); drawTplThumbs(); return; }
  $('#panel').innerHTML = `<div class="sec"><h3>${isBack(it) ? 'Back · shared by all cards' : `Card ${state.cards.indexOf(it) + 1} of ${n}`}</h3>
    <label class="f">Card size (whole deck)<select data-c="size">${Object.entries(SIZES).map(([id, s]) => opt(id, state.size, s.name)).join('')}</select></label>
    <label class="f check"><input type="checkbox" id="guidesToggle" ${guides ? 'checked' : ''}> Show safe area (not printed)</label>
    <p class="note">Keep text inside the dashed safe area — the cut can be off by a millimetre or two.</p></div>
    ${`<div class="sec"><h3>${isBack(it) ? 'Back design' : 'Layout'}</h3><div class="layout-grid">${Object.entries(presetsFor(it)).map(([id, L]) => `<button type="button" class="tpl-btn layout-btn" data-layout="${id}" title="${L.name}"><canvas></canvas><span>${L.name}</span></button>`).join('')}</div>
    <p class="note">${isBack(it) ? 'Replaces the background, frame and texts of the back; a photo on it stays.' : 'Replaces the frame, texts and boxes of this card; the picture stays.'} Undo (Ctrl+Z) brings the old ones back.</p>
    <div class="row"><button class="btn" data-act="saveLayout" title="${isBack(it) ? 'Download the back — background, frame and texts — as a JSON file' : 'Download this card’s frame, texts and boxes as a JSON file'}">Save ${isBack(it) ? 'back' : 'layout'}…</button>
    <label class="btn" title="Apply a ${isBack(it) ? 'back' : 'layout'} saved as JSON"><input type="file" accept=".json,application/json" data-c="loadLayout" hidden>Load ${isBack(it) ? 'back' : 'layout'}…</label></div>
    ${layoutMsg ? `<p class="note${layoutMsg.warn ? ' warn' : ''}">${esc(layoutMsg.text)}</p>` : ''}</div>`}
    ${bgPanel(it.bg, 'Background', { move: 'Drag the picture to reframe it; scroll wheel to zoom.', pick: 'Click a photo in Materials below, or drop one onto the card.' })}
    <div class="sec"><h3>Frame</h3>
    <label class="f check"><input type="checkbox" data-cf="on" ${f.on ? 'checked' : ''}> Frame around the picture</label>
    ${f.on ? `<label class="f">Frame width, mm<input type="range" min="0.5" max="15" step="0.25" value="${f.width}" data-cf="width"></label>
    <label class="f">Picture corner radius<input type="range" min="0" max="10" step="0.25" value="${f.radius}" data-cf="radius"></label>
    ${isBack(it) ? '' : '<button class="btn" data-act="frameAll">Use this frame on all cards</button>'}` : ''}</div>
    ${f.on ? bgPanel(f.paint, 'Frame fill', { move: 'Press “Move the picture with the mouse”, then drag anywhere on the card; scroll wheel to zoom.', pick: 'Click in this section, then click a photo in Materials — or drop one onto the frame.' }, 'cframe') : ''}
    ${addSection('A box is a rounded panel behind text — color, template or photo. Click an item to edit it, drag to move, drag the round handle to resize.')}
    ${isBack(it) ? '' : `<div class="sec"><div class="row"><button class="btn" data-act="dupCard">Duplicate card</button>
    <button class="btn" data-act="delCard" ${n > 1 ? '' : 'disabled'}>Delete card</button></div></div>`}`;
  drawTplThumbs(); drawLayoutThumbs(it);
}

/* ---------- Ввод в панели: колода, рамка карты, экспорт (краски и элементы — в design-kit.js) ---------- */
// фото по клику в Materials — в ту краску (картинка или рамка), с разделом которой работали последним
panel.addEventListener('click', e => { const t = e.target.closest('[data-target]')?.dataset.target; if (t === 'bg' || t === 'cframe') lastTarget = t; }, true);
panel.addEventListener('input', e => {
  const t = e.target, it = activeItem();
  if (t.id === 'guidesToggle') { guides = t.checked; return renderSheets(); }
  if (t.dataset.c === 'size') {
    // элементы остаются на своих местах относительно карты
    const from = cardSize(), to = cardSize(t.value in SIZES ? t.value : 'poker');
    items().forEach(x => x.els.forEach(el => { el.x *= to.w / from.w; el.y *= to.h / from.h; }));
    state.size = t.value in SIZES ? t.value : 'poker';
    renderSheets(); renderPanel(); return save();
  }
  if (t.dataset.cf) {
    const key = t.dataset.cf;
    it.frame[key] = key === 'on' ? t.checked : +t.value;
    renderSheets();
    if (key === 'on') renderPanel();
    return save();
  }
  if (t.dataset.ex) {
    const key = t.dataset.ex;
    if (key === 'offX' || key === 'offY') { const v = parseFloat(String(t.value).replace(',', '.')); if (!Number.isFinite(v)) return; state.exp[key] = clamp(v, -10, 10); return save(); }
    state.exp[key] = t.type === 'checkbox' ? t.checked : key === 'copies' ? Math.round(clamp(parseFloat(t.value) || 1, 1, 50)) : t.value;
    if (key === 'mode' || key === 'backs') renderPanel(); else updatePackNote();
    save();
  }
});
/* ---------- Свои раскладки: файл JSON ----------
   В файле — рамка карты и элементы (тексты, плашки, фигуры, картинки) в мм и размер карты, для которой их делали.
   Фото в файл не попадают: при загрузке ссылки на фото, которых нет в Materials, убираются. */
let layoutMsg = null; // сообщение под кнопками: { text, warn }
function saveLayout(it) {
  const S = cardSize(), back = isBack(it), name = it.els.find(e => e.kind === 'text' && e.text.trim())?.text.trim() || (back ? 'deck' : 'card');
  // у рубашки в файл идёт и фон — цвет или шаблон (фото — нет)
  const bg = back ? (({ photo, fx, fy, zoom, rot, mirror, angle, ...rest }) => rest)(it.bg) : undefined;
  const data = { type: 'printables-card-layout', version: 1, part: back ? 'back' : 'card', size: state.size, w: S.w, h: S.h, ...(bg ? { bg } : {}), frame: it.frame, els: it.els.map(({ id, ...el }) => el) };
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${back ? 'back' : 'layout'}_${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'card'}.json`);
}
const cleanPaint = p => p && { ...newBg(), ...upgradePaint(p), photo: photos.has(p.photo) ? p.photo : null, tile: photos.has(p.tile) ? p.tile : null };
async function loadLayout(file, it) {
  try {
    const d = JSON.parse(await file.text());
    if (d?.type !== 'printables-card-layout' || !Array.isArray(d.els)) throw new Error('not a card layout');
    // сделан для другого размера карты — элементы растягиваются на этот, как при смене размера колоды
    const S = cardSize(), kx = d.w > 0 ? S.w / d.w : 1, ky = d.h > 0 ? S.h / d.h : 1;
    const els = d.els.filter(el => el && ['text', 'frame', 'shape', 'image'].includes(el.kind)).map(el => {
      const n = { ...upgradeEl({ ...el }), id: uid(), x: (+el.x || 0) * kx, y: (+el.y || 0) * ky };
      if (hasPaint(n)) n.paint = cleanPaint(n.paint);
      if (n.kind === 'image' && !photos.has(n.photo)) n.photo = null;
      return n;
    });
    it.frame = { ...newCardFrame(), ...(d.frame || {}), paint: cleanPaint(d.frame?.paint) || newBg('color', ink) };
    it.els = els; selected = null;
    // фон из файла — только на рубашку (у карты фон — её картинка); фото и кадр остаются свои
    const withBg = d.bg && isBack(it);
    if (withBg) { const p = cleanPaint(d.bg); it.bg = { ...p, photo: it.bg.photo, fx: it.bg.fx, fy: it.bg.fy, zoom: it.bg.zoom, rot: it.bg.rot, mirror: it.bg.mirror, angle: it.bg.angle }; }
    layoutMsg = { text: `Loaded “${file.name}”: ${withBg ? 'background and ' : ''}${els.length} item${els.length === 1 ? '' : 's'}${d.size && d.size !== state.size ? `, adapted from ${SIZES[d.size]?.name.split(' ·')[0] || d.size} size` : ''}.` };
    changed();
  } catch (err) {
    layoutMsg = { text: `Couldn’t load “${file.name}” — it isn’t a layout saved here (${err.message}).`, warn: true };
    renderPanel();
  }
}
// миниатюры раскладок — с картинкой этой карты
function drawLayoutThumbs(it) {
  const S = cardSize();
  $('#panel').querySelectorAll('[data-layout] canvas').forEach(cv => {
    const k = 2 * 34 / S.w; cv.width = Math.round(S.w * k); cv.height = Math.round(S.h * k);
    cv.style.width = '34px'; cv.style.height = `${34 * S.h / S.w}px`;
    const c = cv.getContext('2d'); c.scale(k, k);
    const L = presetsFor(it)[cv.parentElement.dataset.layout].make(S);
    drawCard(c, { ...it, ...L, bg: L.bg ? { ...it.bg, ...L.bg } : it.bg }, previewImg);
  });
}
panel.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.c === 'loadLayout' && t.files?.[0]) { loadLayout(t.files[0], activeItem()); t.value = ''; }
});
panel.addEventListener('click', e => {
  const layout = e.target.closest('[data-layout]')?.dataset.layout;
  if (layout && presetsFor(activeItem())[layout]) { applyPreset(activeItem(), presetsFor(activeItem())[layout]); selected = null; layoutMsg = null; return changed(); }
  const act = e.target.closest('[data-act]')?.dataset.act, it = activeItem();
  if (act === 'saveLayout') return saveLayout(it);
  if (act === 'closeExport') { exportPanel = false; renderPanel(); }
  else if (act === 'dlSheet') exportPdf();
  else if (act === 'dlImages') exportImages();
  else if (act === 'dlCricut') exportCricut();
  else if (act === 'calib') exportCalibration();
  else if (act === 'frameAll') { state.cards.forEach(c => { if (c !== it) c.frame = JSON.parse(JSON.stringify(it.frame)); }); changed(); }
  else if (act === 'dupCard') addCard(true);
  else if (act === 'delCard') deleteCard(it);
});

/* ---------- Карты ---------- */
// Новая карта — по образцу текущей (рамка, надписи, плашки), но с пустой картинкой; copyAll — точная копия
function addCard(copyAll) {
  const a = isBack(activeItem()) ? state.cards[state.cards.length - 1] : activeItem(), c = JSON.parse(JSON.stringify(a));
  c.id = uid(); c.els.forEach(el => { el.id = uid(); });
  if (!copyAll) c.bg = newBg('color', '#ffffff');
  // копия — сразу за оригиналом, новая карта — в конец колоды
  if (copyAll) state.cards.splice(state.cards.indexOf(a) + 1, 0, c); else state.cards.push(c);
  state.active = c.id; selected = null; exportPanel = false; lastTarget = 'bg';
  changed();
  faceOf(c.id)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}
// Автозаполнение, как в зине: каждая фотография из Materials, которой ещё нет на картах, — картинкой карты.
// Сначала заполняются карты без картинки, на остальные фото создаются новые карты по образцу текущей
const setPicture = (c, id) => { c.bg = { ...c.bg, photo: id, ...focusFor(id), zoom: 1, rot: 0, mirror: false, angle: 0 }; };
function autofill() {
  const used = new Set(state.cards.map(c => c.bg.photo).filter(Boolean));
  const free = library.filter(id => photos.has(id) && !used.has(id));
  if (!free.length) return;
  const model = isBack(activeItem()) ? state.cards[state.cards.length - 1] : activeItem();
  for (const c of state.cards) if (free.length && !c.bg.photo) setPicture(c, free.shift());
  for (const id of free) {
    const c = JSON.parse(JSON.stringify(model));
    c.id = uid(); c.els.forEach(el => { el.id = uid(); });
    setPicture(c, id);
    state.cards.push(c);
  }
  selected = null; exportPanel = false;
  changed();
}
function deleteCard(c) {
  if (state.cards.length < 2 || isBack(c)) return;
  const i = state.cards.indexOf(c);
  state.cards.splice(i, 1);
  state.active = state.cards[Math.min(i, state.cards.length - 1)].id; selected = null;
  changed();
}
$('#cardSeg').addEventListener('click', e => {
  if (e.target.closest('[data-add]')) return addCard();
  const id = e.target.closest('[data-item]')?.dataset.item;
  if (id && setActiveItem(id)) { renderSheets(); renderPanel(); }
});
sheets.addEventListener('click', e => { if (e.target.closest('[data-add]')) addCard(); });
// узкий экран: свайп между картами — текущей становится та, что на экране
sheets.addEventListener('scroll', () => {
  if (!matchMedia('(max-width: 1100px)').matches || !sheets.clientWidth || drag || editing) return;
  const it = items()[Math.round(sheets.scrollLeft / sheets.clientWidth)];
  if (it && it.id !== state.active) {
    state.active = it.id; selected = null; lastTarget = 'bg';
    document.querySelectorAll('#cardSeg [data-item]').forEach(x => x.classList.toggle('active', x.dataset.item === it.id));
    renderPanel();
  }
}, { passive: true });
$('#addBtn').addEventListener('click', () => addCard());
$('#autofillBtn').addEventListener('click', autofill);
$('#exportBtn').addEventListener('click', () => { exportPanel = !exportPanel; selected = null; renderSheets(); renderPanel(); });
// Очистить: новая колода — одна карта и рубашка по умолчанию (Undo вернёт); материалы остаются
$('#resetBtn').addEventListener('click', () => {
  const f = freshState();
  Object.assign(state, { size: f.size, back: f.back, cards: f.cards, active: f.active });
  selected = null; exportPanel = false;
  changed();
});

/* ---------- Материалы: что продукт сообщает shared.js ---------- */
const APP = {
  key: 'cards',
  histIgnore: ['exp', 'active'],
  usedPhotos: kitUsedPhotos,
  restore: restoreState, projectName: 'deck', sceneLabel: () => kitSceneLabel(), afterOpen: () => kitAfterOpen(),
  pick: id => pickPhoto(id),
  sanitize: kitSanitize,
  afterRestore(prev) {
    const was = new Map([prev.back, ...prev.cards].map(c => [c.id, JSON.stringify(c)]));
    const diff = items().find(c => was.get(c.id) !== JSON.stringify(c));
    if (diff) state.active = diff.id;
    if (!items().some(c => c.id === state.active)) state.active = state.cards[0].id;
    if (!selEl()) selected = null;
  },
};

/* ---------- Экспорт ---------- */
// Сетка на листе: карты без поворота (чтобы рубашки совпали при двусторонней печати); промежуток — два вылета.
// Поля 5 мм; если с узкими полями (1,5 мм) влезает больше карт — берём их (так 9 карт Poker встают и на Letter):
// вылет у крайних карт тогда частично уходит в непечатаемый край, сами карты — целиком
const GRID = { margins: [5, 1.5], gap: 2 * BLEED };
function grid() {
  const S = cardSize(), fit = m => {
    const cols = Math.max(0, Math.floor((paper.w - 2 * m + GRID.gap) / (S.w + GRID.gap))), rows = Math.max(0, Math.floor((paper.h - 2 * m + GRID.gap) / (S.h + GRID.gap)));
    return { cols, rows, per: cols * rows };
  };
  const [a, b] = GRID.margins.map(fit), best = b.per > a.per ? b : a;
  const bw = best.cols * S.w + (best.cols - 1) * GRID.gap, bh = best.rows * S.h + (best.rows - 1) * GRID.gap;
  return { S, ...best, ox: (paper.w - bw) / 2, oy: (paper.h - bh) / 2 };
}
const printList = () => state.cards.flatMap(c => Array(state.exp.copies).fill(c));
const pageCount = () => { const g = grid(); return g.per ? Math.ceil(printList().length / g.per) : 0; };
const packNote = () => {
  const g = grid(), n = printList().length, p = pageCount();
  if (!g.per) return `${cardSize().name.split(' ·')[0]} cards don’t fit on ${paper.name}.`;
  return `${n} card${n === 1 ? '' : 's'} → ${p} sheet${p === 1 ? '' : 's'} of ${paper.name} (${g.per} per sheet)${state.exp.backs ? ` + ${p} back sheet${p === 1 ? '' : 's'}` : ''}.`;
};
function updatePackNote() { const el = $('#packNote'); if (el) el.textContent = packNote(); }
function renderExportPanel() {
  const x = state.exp;
  let html = `<div class="sec">${panelTitle('Export', 'closeExport')}
    ${paperSelect()}
    <label class="f">Export as<select data-ex="mode">${opt('sheet', x.mode, 'Sheets for printing (PDF)')}${opt('cricut', x.mode, 'Cricut Print Then Cut (PNG)')}${opt('images', x.mode, 'Images, one per card')}</select></label></div>`;
  if (x.mode === 'sheet') html += `<div class="sec">
    <label class="f">Copies of each card<input type="number" min="1" max="50" step="1" value="${x.copies}" data-ex="copies"></label>
    <label class="f check"><input type="checkbox" data-ex="backs" ${x.backs ? 'checked' : ''}> Back pages for double-sided printing</label>
    <label class="f check"><input type="checkbox" data-ex="marks" ${x.marks ? 'checked' : ''}> Crop marks</label>
    <p class="note" id="packNote">${packNote()}</p>
    <p class="note">Print at 100% (“actual size”).${x.backs ? ' Double-sided: flip on the long edge — every back page follows its front page.' : ''} The design runs ${BLEED} mm past the cut; round the corners after cutting (a ${CORNER} mm corner punch).</p>
    <button class="btn primary block" data-act="dlSheet" ${grid().per ? '' : 'disabled'}>Download PDF</button></div>
    ${x.backs ? `<div class="sec"><h3>Back alignment</h3>
    <p class="note">Printers shift the second side a little. Print the calibration sheet double-sided, hold it up to the light and read where each red cross falls on the scales — add those numbers to X and Y.</p>
    <div class="row"><label class="f">Back offset X, mm<input type="number" min="-10" max="10" step="0.1" value="${x.offX}" data-ex="offX"></label>
    <label class="f">Back offset Y, mm<input type="number" min="-10" max="10" step="0.1" value="${x.offY}" data-ex="offY"></label></div>
    <button class="btn block" data-act="calib">Print calibration sheet (PDF)</button></div>` : ''}`;
  else if (x.mode === 'cricut') html += `<div class="sec">
    <p class="note">One PNG per card at ${DPI} dpi with rounded ${CORNER} mm corners and a transparent outside — Design Space cuts around the rounded shape.</p>
    <button class="btn primary block" data-act="dlCricut">Download PNGs (ZIP)</button></div>
    <div class="sec"><h3>How to use</h3><ol class="steps">
    <li>In Design Space: Upload → each image → “Complex” → save as <b>Print Then Cut</b>.</li>
    <li>Set the size to <b>${fmt(cardSize().w)} × ${fmt(cardSize().h)} mm</b> (${(cardSize().w / 25.4).toFixed(2)} × ${(cardSize().h / 25.4).toFixed(2)} in) — it is also in the file names.</li>
    <li>Print Then Cut prints one side only: print the backs on the other side with “Sheets for printing”, or glue them on.</li></ol></div>`;
  else html += `<div class="sec">
    <label class="f">Format<select data-ex="format">${opt('png', x.format, 'PNG')}${opt('jpg', x.format, 'JPG')}</select></label>
    <p class="note">One image per card and one for the back, at ${DPI} dpi, exactly the card size.</p>
    <button class="btn primary block" data-act="dlImages">Download images (ZIP)</button></div>`;
  $('#panel').innerHTML = html + doneButton('closeExport');
}
function exportPdf() {
  const g = grid(), list = printList(), k = DPI / 25.4, bp = Math.round(BLEED * k);
  if (!g.per) return;
  return busy('Preparing PDF…', async () => {
    const imgFor = await prepareAssets(items()), drawn = new Map(), out = [];
    const canvasFor = it => { if (!drawn.has(it)) drawn.set(it, cardCanvas(it, k, imgFor)); return drawn.get(it); };
    // лист: карты по ячейкам сетки; mirror — столбцы справа налево (лист рубашек)
    const page = async (cards, mirror) => {
      const cv = document.createElement('canvas');
      cv.width = Math.round(paper.w * k); cv.height = Math.round(paper.h * k);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      const cells = cards.map((it, i) => {
        const col = mirror ? g.cols - 1 - i % g.cols : i % g.cols, row = Math.floor(i / g.cols);
        // лист рубашек сдвигается целиком на offX/offY — поправка на неточность второй стороны у принтера
        const dx = mirror ? state.exp.offX : 0, dy = mirror ? state.exp.offY : 0;
        return { it, x: g.ox + col * (g.S.w + GRID.gap) + dx, y: g.oy + row * (g.S.h + GRID.gap) + dy, w: g.S.w, h: g.S.h };
      });
      cells.forEach(c => ctx.drawImage(canvasFor(c.it), Math.round(c.x * k) - bp, Math.round(c.y * k) - bp));
      if (state.exp.marks) cells.forEach(c => cropMarks(ctx, c, k, BLEED));
      out.push({ bytes: new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', 0.94)).arrayBuffer()), W: cv.width, H: cv.height });
    };
    for (let i = 0; i < list.length; i += g.per) {
      const cards = list.slice(i, i + g.per);
      await page(cards, false);
      if (state.exp.backs) await page(cards.map(() => state.back), true);
    }
    download(makePdf(out), `cards_${state.size}_${paper.name}.pdf`);
  });
}
function exportImages() {
  const jpg = state.exp.format === 'jpg', k = DPI / 25.4, S = cardSize();
  return busy('Preparing images…', async () => {
    const imgFor = await prepareAssets(items()), files = [];
    for (const it of items()) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(S.w * k); cv.height = Math.round(S.h * k);
      const c = cv.getContext('2d'); c.scale(k, k);
      drawCard(c, it, imgFor);
      const name = isBack(it) ? 'back' : `card-${String(state.cards.indexOf(it) + 1).padStart(2, '0')}`;
      files.push({ blob: await withDpi(await canvasBlob(cv, jpg ? 'image/jpeg' : 'image/png', 0.95), DPI), name: `${name}_${state.size}.${jpg ? 'jpg' : 'png'}` });
    }
    await downloadFiles(files, `cards_${state.size}.zip`);
  });
}

// Cricut Print Then Cut: карта со скруглёнными углами, снаружи прозрачно — Design Space режет по этому контуру
function exportCricut() {
  const k = DPI / 25.4, S = cardSize();
  return busy('Preparing PNGs…', async () => {
    const imgFor = await prepareAssets(items()), files = [];
    for (const it of items()) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(S.w * k); cv.height = Math.round(S.h * k);
      const c = cv.getContext('2d'); c.scale(k, k);
      c.beginPath(); c.roundRect(0, 0, S.w, S.h, CORNER); c.clip();
      drawCard(c, it, imgFor);
      const name = isBack(it) ? 'back' : `card-${String(state.cards.indexOf(it) + 1).padStart(2, '0')}`;
      files.push({ blob: await withDpi(await canvasBlob(cv, 'image/png'), DPI), name: `${name}_cricut_${fmt(S.w)}x${fmt(S.h)}mm.png` });
    }
    await downloadFiles(files, `cards_${state.size}_cricut.zip`);
  });
}
// Калибровочный лист для двусторонней печати. Лицевая сторона — шкалы в мм у пяти точек; оборот — красные кресты
// в тех же точках (зеркально, с текущим сдвигом). На просвет: где крест на шкале — столько и прибавить к X и Y.
// Подписи шкал уже со знаком поправки: вправо «+», а по вертикали вниз «−» (сдвиг вниз лечится отрицательным Y)
function exportCalibration() {
  const k = DPI / 25.4, P = { w: paper.w, h: paper.h }, m = 50, pts = [[P.w / 2, P.h / 2], [m, m], [P.w - m, m], [m, P.h - m], [P.w - m, P.h - m]]; // угловые точки — ниже текста инструкции
  const sheet = draw => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(P.w * k); cv.height = Math.round(P.h * k);
    const c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    c.scale(k, k); c.textBaseline = 'alphabetic';
    draw(c);
    return cv;
  };
  const front = sheet(c => {
    c.fillStyle = INK_DARK; c.font = '700 5px "Ubuntu Sans", sans-serif'; c.fillText('Back alignment — front side', 12, 16);
    c.font = '500 3px "Ubuntu Sans", sans-serif';
    ['Print this PDF double-sided (flip on the long edge) at 100%. Hold the sheet up to the light.',
      'Read where each red cross from the back falls on the scales and add those numbers to Back offset X and Y.',
      `Current offset: X ${fmt(state.exp.offX)} mm, Y ${fmt(state.exp.offY)} mm. When every cross sits on 0, the backs are aligned.`].forEach((t, i) => c.fillText(t, 12, 23 + i * 4.5));
    c.strokeStyle = INK_DARK; c.fillStyle = INK_DARK; c.lineWidth = 0.15;
    for (const [x, y] of pts) {
      c.beginPath(); c.moveTo(x - 10, y); c.lineTo(x + 10, y); c.moveTo(x, y - 10); c.lineTo(x, y + 10); c.stroke();
      c.font = '500 2.1px "Ubuntu Sans", sans-serif';
      for (let v = -10; v <= 10; v += 0.5) {
        const big = Number.isInteger(v), t = big ? 1.6 : 0.8;
        c.beginPath(); c.moveTo(x + v, y - t); c.lineTo(x + v, y + t); c.moveTo(x - t, y + v); c.lineTo(x + t, y + v); c.stroke();
        if (big && v % 2 === 0 && v) {
          c.textAlign = 'center'; c.fillText(`${v > 0 ? '+' : ''}${v}`, x + v, y + 4);
          c.textAlign = 'right'; c.fillText(`${-v > 0 ? '+' : ''}${-v}`, x - 2.2, y + v + 0.6);
        }
      }
      c.beginPath(); c.arc(x, y, 0.6, 0, 2 * Math.PI); c.stroke();
    }
  });
  const back = sheet(c => {
    c.fillStyle = '#d32f2f'; c.font = '700 5px "Ubuntu Sans", sans-serif'; c.fillText('Back alignment — back side', 12, 16);
    c.strokeStyle = '#d32f2f'; c.lineWidth = 0.35;
    // при перевороте по длинному краю точка (x, y) лицевой стороны — это (ширина − x, y) оборота
    for (const [x, y] of pts) { const bx = P.w - x + state.exp.offX, by = y + state.exp.offY; c.beginPath(); c.moveTo(bx - 3, by); c.lineTo(bx + 3, by); c.moveTo(bx, by - 3); c.lineTo(bx, by + 3); c.stroke(); }
  });
  return busy('Preparing calibration sheet…', async () => {
    const out = [];
    for (const cv of [front, back]) out.push({ bytes: new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', 0.95)).arrayBuffer()), W: cv.width, H: cv.height });
    download(makePdf(out), `card-back-calibration_${paper.name}.pdf`);
  });
}
const INK_DARK = '#1f1d1a';

/* ---------- Запуск (хранение, материалы и Undo — в shared.js) ---------- */
// сохранённая колода (из хранилища или файла сцены) → state; false — не колода
function restoreState(saved) {
  if (saved?.v !== 1 || !saved.cards?.length) return false;
  {
    const f = freshState(), fix = c => ({ ...c, bg: { ...newBg(), ...upgradePaint(c.bg) }, frame: { ...newCardFrame(), ...c.frame, paint: { ...newBg(), ...upgradePaint(c.frame?.paint) } }, els: (c.els || []).map(upgradeEl) });
    state = { ...f, size: saved.size in SIZES ? saved.size : 'poker', active: saved.active, exp: { ...f.exp, ...saved.exp },
      back: fix({ ...saved.back, id: 'back' }), cards: saved.cards.map(fix) };
    if (!items().some(c => c.id === state.active)) state.active = state.cards[0].id;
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
