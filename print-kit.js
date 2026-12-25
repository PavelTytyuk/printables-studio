'use strict';

/* ---------- Print kit: общее для «карточек» без фото — трекеров привычек и календарей ----------
   Тон бумаги, линии, экспорт картинками и листом PDF (раскладка, вылет, метки реза), пробный лист тонов.
   Продукт объявляет PRINT = {
     noun, zip,            // 'tracker' / 'calendar'; имя ZIP с картинками
     list(), active(),     // все карточки и выбранная
     size(it),             // { w, h } в мм — итоговый размер
     draw(ctx, it, k),     // рисует карточку в (0,0), k — px на мм; фон тона бумаги рисует сама
     fileBase(it) }        // имя файла без расширения
   и вызывает styleSections(it) в панели, renderExportPanel() вместо своей панели при экспорте,
   handleExportInput(el) в обработчике ввода. Поля карточки: paper, line, weight. */
const DPI = 300;
const fmt = v => +(+v).toFixed(1);
const opt = (v, cur, label = v) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
// оттенки бумаги от белого к жёлтому — подогнать под тон страниц журнала
const PAPER_TONES = ['#ffffff', '#fffdf8', '#fefbf1', '#fdf8e8', '#fcf5de', '#fbf1d3', '#f9edc7', '#f7e8ba', '#f4e2ab', '#f1db9b'];
// толщина линий, мм: внутренние и внешняя рамка
const LINE_WEIGHTS = { thin: { name: 'Thin', inner: 0.12, outer: 0.22 }, medium: { name: 'Medium', inner: 0.2, outer: 0.35 }, thick: { name: 'Thick', inner: 0.3, outer: 0.5 } };
const strokeW = (t, outer) => (LINE_WEIGHTS[t.weight] || LINE_WEIGHTS.medium)[outer ? 'outer' : 'inner'];
const LINE_COLORS = [['#bdb7ae', 'Light grey'], ['#8d877e', 'Grey'], ['#56514b', 'Dark grey'], ['#1f1d1a', 'Black'], ['#8a6a4f', 'Warm brown']];
const INK = '#2b2724';
const CRICUT_MAX = { w: 171.4, h: 234.9 }; // область Print Then Cut (6.75×9.25 in)
const exportFresh = () => ({ mode: 'images', format: 'png', copies: 1, marks: true, bleed: true, imgBleed: false });

// Разделы панели «Paper tone» и «Lines» (поля data-t="paper|line|weight", образцы data-paper-tone, кнопка data-act="tones")
const styleSections = t => `<div class="sec"><h3>Paper tone</h3>
    <div class="swatches">${PAPER_TONES.map((c, i) => `<button type="button" class="swatch${c === t.paper ? ' active' : ''}" data-paper-tone="${c}" style="background:${c}" title="Tone ${i + 1} · ${c}" aria-label="Paper tone ${i + 1}">${i + 1}</button>`).join('')}</div>
    <label class="f">Custom tone<input type="color" value="${esc(t.paper)}" data-t="paper"></label>
    <button class="btn block" data-act="tones">Print tone test (PDF)</button>
    <p class="note">Print the numbered tones at 100% on your printer and hold them against a journal page to pick the closest one. Each tone also shows every line colour and weight; the current choice is underlined.</p></div>
    <div class="sec"><h3>Lines</h3>
    <div class="row"><label class="f">Line colour<select data-t="line">${LINE_COLORS.map(([c, n]) => opt(c, t.line, n)).join('')}</select></label>
    <label class="f">Line weight<select data-t="weight">${Object.entries(LINE_WEIGHTS).map(([id, x]) => opt(id, t.weight, x.name)).join('')}</select></label></div></div>`;

/* ---------- Экспорт ---------- */
// Карточка в итоговом размере → canvas, с вылетом bleed мм по краям. Вылет — только тон бумаги:
// рамка лежит на линии реза, растягивать края (addBleed) нельзя — вышла бы полоса цвета линий
function printCanvas(it, bleed) {
  const S = PRINT.size(it), k = DPI / 25.4, bp = Math.round(bleed * k), cv = document.createElement('canvas');
  cv.width = Math.round(S.w * k) + 2 * bp; cv.height = Math.round(S.h * k) + 2 * bp;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = it.paper; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.translate(bp, bp);
  PRINT.draw(ctx, it, k);
  return cv;
}
// Все карточки (каждая — copies раз) раскладываются на листы вместе; поля 8 мм, промежуток 6 мм — с запасом под вылет
const printSheet = () => ({ w: paper.w, h: paper.h, margin: 8, gap: 6 });
function packSheet() {
  const P = printSheet();
  return { P, ...packShelves(PRINT.list().map(it => { const S = PRINT.size(it); return { it, w: S.w, h: S.h, copies: state.exp.copies }; }), P) };
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const capital = s => s[0].toUpperCase() + s.slice(1);
function packHtml() {
  const { P, pages, skipped } = packSheet(), total = pages.reduce((a, p) => a + p.length, 0);
  return `${pages.length ? `<div class="pack-diagram">${pages.map(pg => `<svg viewBox="0 0 ${P.w} ${P.h}">${pg.map(it => `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}"/>`).join('')}</svg>`).join('')}</div>
    <p class="note">${plural(total, PRINT.noun)} on ${plural(pages.length, 'sheet')}.</p>` : ''}
    ${skipped.length ? `<p class="note warn">${capital(PRINT.noun)} ${skipped.join(', ')} is larger than ${paper.name} paper (with 8 mm margins) and is left out.</p>` : ''}`;
}
function updatePack() { const el = $('#packBox'); if (el) el.innerHTML = packHtml(); }
function renderExportPanel() {
  const x = state.exp, list = PRINT.list(), a = PRINT.active(), S = PRINT.size(a), n = list.length, noun = PRINT.noun, inch = v => (v / 25.4).toFixed(2);
  const big = S.w > CRICUT_MAX.w || S.h > CRICUT_MAX.h;
  let html = `<div class="sec">${panelTitle('Export', 'closeExport')}
    <label class="f">Export as<select data-ex="mode">${opt('images', x.mode, 'Images (sticker / Cricut)')}${opt('sheet', x.mode, 'Sheet for printing (PDF)')}</select></label></div>`;
  if (x.mode === 'images') html += `<div class="sec">
    <label class="f">Format<select data-ex="format">${opt('png', x.format, 'PNG')}${opt('jpg', x.format, 'JPG')}</select></label>
    <p class="note">One image per ${noun} at ${DPI} dpi, exactly its size, filled with the paper tone.</p>
    ${bleedImgOption(x)}
    <button class="btn primary block" data-act="dlActive">Download ${noun} ${n > 1 ? list.indexOf(a) + 1 : ''}</button>
    ${n > 1 ? `<button class="btn block" data-act="dlAll">Download all ${n} ${noun}s (ZIP)</button>` : ''}</div>
    <div class="sec"><h3>Cricut (Print Then Cut)</h3>
    ${big ? `<p class="note warn">Print Then Cut fits up to 171 × 234 mm (6.75 × 9.25 in) — make the ${noun} smaller or print the PDF sheet.</p>` : ''}
    <ol class="steps">
    <li>In Design Space: Upload → the image → “Complex” → save as <b>Print Then Cut</b>.</li>
    ${x.imgBleed ? '<li class="warn">Turn the bleed off for Cricut — Design Space adds its own.</li>' : ''}
    <li>Set the size to <b>${fmt(S.w)} × ${fmt(S.h)} mm</b> (${inch(S.w)} × ${inch(S.h)} in) — it is also in the file name.</li>
    <li>Print on sticker paper and let the Cricut cut it out.</li></ol></div>`;
  else html += `<div class="sec">
    ${paperSelect()}
    <label class="f">Copies of each ${noun}<input type="number" min="1" max="50" step="1" value="${x.copies}" data-ex="copies"></label>
    <label class="f check"><input type="checkbox" data-ex="marks" ${x.marks ? 'checked' : ''}> Crop marks at the corners</label>
    ${bleedSheetOption(x)}
    <div id="packBox">${packHtml()}</div>
    <p class="note">All ${noun}s share the sheets. Print at 100% (“actual size”), without “fit to page”, then cut along the marks.</p>
    <button class="btn primary block" data-act="dlSheet">Download PDF</button></div>`;
  $('#panel').innerHTML = html + doneButton('closeExport');
}
// поля экспорта (data-ex): true — обработано
function handleExportInput(el) {
  const key = el.dataset.ex;
  if (!key) return false;
  state.exp[key] = el.type === 'checkbox' ? el.checked : key === 'copies' ? Math.round(clamp(parseFloat(el.value) || 1, 1, 50)) : el.value;
  if (key === 'mode' || key === 'format' || key === 'imgBleed') renderPanel(); else updatePack();
  save();
  return true;
}
// кнопки панели экспорта и пробного листа (data-act): true — обработано
function handlePrintAction(act) {
  if (act === 'dlActive') exportImages([PRINT.active()]);
  else if (act === 'dlAll') exportImages(PRINT.list());
  else if (act === 'dlSheet') exportSheet();
  else if (act === 'tones') exportTones(PRINT.active());
  else return false;
  return true;
}
function exportImages(list) {
  const jpg = state.exp.format === 'jpg', b = state.exp.imgBleed ? BLEED : 0, all = PRINT.list();
  return busy('Preparing images…', async () => {
    const files = [];
    for (const it of list) {
      const blob = await withDpi(await canvasBlob(printCanvas(it, b), jpg ? 'image/jpeg' : 'image/png', 0.95), DPI);
      files.push({ blob, name: `${PRINT.fileBase(it)}${list.length > 1 ? `_${all.indexOf(it) + 1}` : ''}${b ? `_bleed${b}mm` : ''}.${jpg ? 'jpg' : 'png'}` });
    }
    await downloadFiles(files, `${PRINT.zip}.zip`);
  });
}
function exportSheet() {
  const { P, pages } = packSheet(), k = DPI / 25.4, b = state.exp.bleed ? BLEED : 0, bp = Math.round(b * k);
  if (!pages.length) return;
  return busy('Preparing PDF…', async () => {
    const drawn = new Map(), out = []; // копии одной карточки одинаковые — рисуем каждую один раз
    for (const pg of pages) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(P.w * k); cv.height = Math.round(P.h * k);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      for (const it of pg) {
        if (!drawn.has(it.it)) drawn.set(it.it, printCanvas(it.it, b));
        ctx.save(); ctx.translate(it.x * k, it.y * k);
        if (it.rot) { ctx.translate(it.w * k, 0); ctx.rotate(Math.PI / 2); }
        ctx.drawImage(drawn.get(it.it), -bp, -bp);
        ctx.restore();
      }
      if (state.exp.marks) pg.forEach(it => cropMarks(ctx, it, k, b));
      out.push({ bytes: new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', 0.93)).arrayBuffer()), W: cv.width, H: cv.height });
    }
    const list = PRINT.list(), name = list.length > 1 ? PRINT.zip : PRINT.fileBase(list[0]);
    download(makePdf(out), `${name}_${paper.name}.pdf`);
  });
}

/* ---------- Пробный лист тонов бумаги ----------
   Нумерованные плашки всех тонов (и свой тон карточки, если он не из списка). В каждой — кусочки сетки
   всеми цветами линий (столбцы) и толщинами (строки), чтобы по отпечатку выбрать и тон, и линии. */
function exportTones(t) {
  const k = DPI / 25.4, P = { w: paper.w, h: paper.h };
  const tones = PAPER_TONES.map((c, i) => ({ c, label: `Tone ${i + 1}` }));
  if (!PAPER_TONES.includes(t.paper)) tones.push({ c: t.paper, label: 'Custom' });
  const cols = 2, m = 12, gap = 6, top = 30, cw = (P.w - 2 * m - gap) / cols, rows = Math.ceil(tones.length / cols);
  const ch = Math.min(45, (P.h - top - m - (rows - 1) * gap) / rows);
  return busy('Preparing tone test…', async () => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(P.w * k); cv.height = Math.round(P.h * k);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.scale(k, k);
    ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 5px "Ubuntu Sans", sans-serif'; ctx.fillText('Paper tone test', m, 16);
    ctx.font = '500 3px "Ubuntu Sans", sans-serif';
    ctx.fillText('Print at 100% (actual size). Hold each tone against your journal page and pick the closest number.', m, 21.5);
    ctx.fillText(`In every tone: columns — line colours (${LINE_COLORS.map(([, n]) => n).join(', ')}); rows — ${Object.values(LINE_WEIGHTS).map(x => x.name).join(', ')}.`, m, 25.5);
    const weights = Object.keys(LINE_WEIGHTS), L = 22; // L — место под номер тона слева
    tones.forEach(({ c, label }, i) => {
      const x = m + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap);
      ctx.fillStyle = c; ctx.fillRect(x, y, cw, ch);
      // кусочки сетки 2×2 клетки: цвет линий по столбцам, толщина по строкам; выбранное сейчас сочетание подчёркнуто
      const ax = x + L, aw = cw - L - 3, ay = y + 3, ah = ch - 6, nc = LINE_COLORS.length, nr = weights.length;
      const g = Math.min(10, (aw - (nc - 1) * 2.5) / nc, (ah - (nr - 1) * 2.5) / nr), sx = (aw - nc * g) / Math.max(1, nc - 1), sy = (ah - nr * g) / Math.max(1, nr - 1);
      ctx.lineCap = 'square';
      LINE_COLORS.forEach(([col], ci) => weights.forEach((w, wi) => {
        const gx = ax + ci * (g + sx), gy = ay + wi * (g + sy), lw = LINE_WEIGHTS[w];
        ctx.strokeStyle = col;
        for (let v = 0; v <= 2; v++) {
          ctx.lineWidth = v % 2 ? lw.inner : lw.outer;
          ctx.beginPath(); ctx.moveTo(gx + v * g / 2, gy); ctx.lineTo(gx + v * g / 2, gy + g); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(gx, gy + v * g / 2); ctx.lineTo(gx + g, gy + v * g / 2); ctx.stroke();
        }
        if (col === t.line && w === (t.weight in LINE_WEIGHTS ? t.weight : 'medium')) { ctx.fillStyle = INK; ctx.fillRect(gx, gy + g + 0.6, g, 0.4); }
      }));
      ctx.fillStyle = INK;
      ctx.font = '700 9px "Ubuntu Sans", sans-serif'; ctx.fillText(label === 'Custom' ? '★' : String(i + 1), x + 4, y + 12);
      ctx.font = '500 3.2px "Ubuntu Sans", sans-serif'; ctx.fillText(label, x + 4, y + ch - 8);
      ctx.fillText(c.toUpperCase(), x + 4, y + ch - 4);
      // тонкая серая рамка — чтобы границы светлых плашек были видны на белом листе
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 0.15; ctx.strokeRect(x, y, cw, ch);
    });
    const bytes = new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', 0.97)).arrayBuffer());
    download(makePdf([{ bytes, W: cv.width, H: cv.height }]), `paper-tones_${paper.name}.pdf`);
  });
}
