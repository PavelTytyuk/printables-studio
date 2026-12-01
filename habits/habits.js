'use strict';

/* ---------- Habit Tracker Studio: сетка-трекер привычек для бумаги или наклейки в журнал ----------
   Все размеры в мм. Сверху всегда 2 см под названия привычек (их можно вписать от руки),
   слева — подписи строк (дни, дни недели, недели или месяцы), дальше — сетка: колонка на привычку. */
const DPI = 300;
const HEADER = 20;
const LIMITS = { w: [20, 290], rowH: [2, 20], rowsN: [1, 100] };
const MAX_COLS = 31;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// строки трекера: { text, hi } — выходные (суббота, воскресенье) выделены: белым по чёрному
const plain = list => list.map(text => ({ text, hi: false }));
const range = n => Array.from({ length: n }, (_, i) => String(i + 1));
const daysIn = (year, month) => new Date(year, month, 0).getDate(); // month — 1…12
const isWeekend = (year, month, day) => [0, 6].includes(new Date(year, month - 1, day).getDay());
const TYPES = {
  week: { name: 'Week', rows: t => (t.weekStart === 'sun' ? ['Sun', ...DAYS.slice(0, 6)] : DAYS).map(text => ({ text, hi: text === 'Sat' || text === 'Sun' })) },
  // wd — день недели перед числом («Mo 2»), если включено
  month: { name: 'Month', rows: t => range(daysIn(t.year, t.month)).map((text, i) => ({
    text, hi: isWeekend(t.year, t.month, i + 1), wd: t.weekdays ? WD[new Date(t.year, t.month - 1, i + 1).getDay()] : '' })) },
  yearWeeks: { name: 'Year · by weeks', rows: () => plain(range(52)) },
  yearMonths: { name: 'Year · by months', rows: () => plain(MONTHS) },
  // без календаря: просто N пронумерованных строк — для челленджей («30 дней без сахара») и прочего
  custom: { name: 'Custom rows (no calendar)', rows: t => plain(range(t.rowsN)) },
};
const typeTitle = t => t.type === 'month' ? `${MONTH_NAMES[t.month - 1]} ${t.year}` : t.type === 'custom' ? `${t.rowsN} rows` : TYPES[t.type].name;
// оттенки бумаги от белого к жёлтому — подогнать под тон страниц журнала
const PAPER_TONES = ['#ffffff', '#fffdf8', '#fefbf1', '#fdf8e8', '#fcf5de', '#fbf1d3', '#f9edc7', '#f7e8ba', '#f4e2ab', '#f1db9b'];
// толщина линий, мм: внутренние и внешняя рамка
const LINE_WEIGHTS = { thin: { name: 'Thin', inner: 0.12, outer: 0.22 }, medium: { name: 'Medium', inner: 0.2, outer: 0.35 }, thick: { name: 'Thick', inner: 0.3, outer: 0.5 } };
const strokeW = (t, outer) => (LINE_WEIGHTS[t.weight] || LINE_WEIGHTS.medium)[outer ? 'outer' : 'inner'];
const LINE_COLORS = [['#bdb7ae', 'Light grey'], ['#8d877e', 'Grey'], ['#56514b', 'Dark grey'], ['#1f1d1a', 'Black'], ['#8a6a4f', 'Warm brown']];
const INK = '#2b2724';
const CRICUT_MAX = { w: 171.4, h: 234.9 }; // область Print Then Cut (6.75×9.25 in)

/* ---------- Состояние ----------
   Трекеров может быть несколько (как стрипов): панель правит активный, при экспорте на лист они раскладываются вместе. */
const newTracker = () => ({ id: uid(), type: 'month', month: new Date().getMonth() + 1, year: new Date().getFullYear(), weekStart: 'mon', weekdays: true,
  rowsN: 30, rowH: 5, square: true, w: 90, habits: Array(8).fill(''), paper: PAPER_TONES[0], line: LINE_COLORS[1][0], weight: 'medium' });
const freshState = () => {
  const t = newTracker();
  return { v: 2, trackers: [t], active: t.id, exp: { mode: 'images', format: 'png', copies: 1, marks: true, bleed: true, imgBleed: false } };
};
let state = freshState();
let exportPanel = false;
const fmt = v => +(+v).toFixed(1);
const isNarrow = () => matchMedia('(max-width: 1100px)').matches;
const activeTracker = () => state.trackers.find(t => t.id === state.active) || state.trackers[0];
const trackerById = id => state.trackers.find(t => t.id === id);
const habitName = (t, i) => (t.habits[i] || '').trim();

/* ---------- Геометрия: одна раскладка для превью (SVG) и экспорта (canvas) ----------
   Высота строки задана (t.rowH, по умолчанию 5 мм) — от неё и числа строк зависит высота трекера.
   Квадратные клетки: колонка той же ширины, что строка. Без квадрата колонки растягиваются на ширину t.w
   (например, одна широкая строка на день под текст). Колонок столько, сколько привычек в списке. */
function layout(t) {
  const rows = TYPES[t.type].rows(t), n = rows.length, gy = HEADER, count = t.habits.length, rh = t.rowH;
  const fs = clamp(rh * 0.55, 1.3, 3.2); // кегль подписей строк — по высоте строки
  // подписи строк: число по правому краю; день недели — отдельной колонкой слева от чисел
  const numW = Math.max(...rows.map(r => textWidth(r.text, fs, r.hi ? 700 : 500)));
  const wdW = Math.max(0, ...rows.map(r => r.wd ? textWidth(r.wd, fs, r.hi ? 700 : 500) : 0));
  const lw = numW + (wdW ? wdW + fs * 0.6 : 0) + 3;
  const cw = t.square ? rh : Math.max(0.5, (t.w - lw) / count);
  const gx = lw, gw = cw * count, gh = rh * n, w = gx + gw, h = gy + gh;
  const lines = [];
  // вертикали идут и через шапку — по ним удобно вписать название в свою колонку
  for (let i = 0; i <= count; i++) lines.push({ x1: gx + i * cw, y1: 0, x2: gx + i * cw, y2: h, outer: i === 0 || i === count });
  for (let j = 0; j <= n; j++) lines.push({ x1: gx, y1: gy + j * rh, x2: w, y2: gy + j * rh, outer: j === 0 || j === n });
  const texts = [], marks = [];
  rows.forEach((r, j) => {
    const y = gy + (j + 0.5) * rh + fs * 0.36, weight = r.hi ? 700 : 500, fill = r.hi ? '#ffffff' : INK;
    // выходной: тёмная плашка на всю колонку подписей, текст белый
    if (r.hi) marks.push({ x: 0.6, y: gy + j * rh + 0.3, w: gx - 1.1, h: rh - 0.6 });
    texts.push({ text: r.text, weight, fill, x: gx - 1.5, y, size: fs, anchor: 'end' });
    if (r.wd) texts.push({ text: r.wd, weight, fill, x: gx - 1.5 - numW - fs * 0.6 - wdW, y, size: fs, anchor: 'start' });
  });
  // месяц и год — в пустом углу над подписями строк: «Nov» и «2026» в две строки по центру
  if (t.type === 'month') {
    // обе строки одной ширины: у каждой свой кегль; ширина — по колонке подписей, но кегль не больше 6 мм
    const mon = MONTHS[t.month - 1], yr = String(t.year), wm = textWidth(mon, 1, 700), wy = textWidth(yr, 1, 500);
    const T = Math.min(gx - 1.6, 6 * Math.min(wm, wy)), sm = T / wm, sy = T / wy;
    const cap = 0.7, gap = 0.35 * (sm + sy) / 2, block = cap * sm + gap + cap * sy; // высота прописных ≈ 0.7 кегля
    const y1 = (HEADER - block) / 2 + cap * sm, y2 = y1 + gap + cap * sy;
    texts.push({ text: mon, weight: 700, fill: INK, x: gx / 2, y: y1, size: sm, anchor: 'middle' }, { text: yr, weight: 500, fill: INK, x: gx / 2, y: y2, size: sy, anchor: 'middle' });
  }
  const labels = [];
  for (let i = 0; i < count; i++) {
    const name = habitName(t, i);
    if (!name) continue;
    const { lines: ls, size } = fitLabel(name, clamp(cw * 0.6, 1.6, 3.6), cw);
    // текст снизу вверх: базовая линия смещена вправо, чтобы буквы встали по центру колонки
    ls.forEach((text, j) => labels.push({ text, x: gx + (i + 0.5) * cw + size * (0.36 + (j - (ls.length - 1) / 2) * 1.15), y: HEADER - 1.5, size }));
  }
  return { rows, n, gx, gy, gw, gh, cw, rh, w, h, lines, texts, marks, labels };
}

// Название в шапке (высота 2 см минус поля): одна строка; длинное — две строки, если колонка широкая;
// иначе кегль уменьшается, но не мельче 1.8 мм, а остаток обрезается многоточием
const LABEL_ROOM = HEADER - 3, LABEL_MIN = 1.8;
function fitLabel(name, size, cw) {
  const w = textWidth(name, size, 500);
  if (w <= LABEL_ROOM) return { lines: [name], size };
  // чуть длиннее места — просто немного мельче, без переноса
  if (w * 0.78 <= LABEL_ROOM) return { lines: [name], size: size * LABEL_ROOM / w };
  const words = name.split(/\s+/);
  if (words.length > 1 && cw >= size * 2.5) {
    let best = null;
    for (let k = 1; k < words.length; k++) {
      const pair = [words.slice(0, k).join(' '), words.slice(k).join(' ')], m = Math.max(...pair.map(x => textWidth(x, size, 500)));
      if (!best || m < best.m) best = { pair, m };
    }
    const s2 = best.m <= LABEL_ROOM ? size : Math.max(LABEL_MIN, size * LABEL_ROOM / best.m);
    return { lines: best.pair.map(x => clip(x, s2)), size: s2 };
  }
  const s1 = Math.max(LABEL_MIN, size * LABEL_ROOM / w);
  return { lines: [clip(name, s1)], size: s1 };
}
function clip(text, size) {
  if (textWidth(text, size, 500) <= LABEL_ROOM) return text;
  while (text.length > 1 && textWidth(text + '…', size, 500) > LABEL_ROOM) text = text.slice(0, -1);
  return text.trimEnd() + '…';
}

/* ---------- Превью ---------- */
// на узком экране каждый трекер вписан в экран; на широком — общий масштаб по самому большому,
// от числа трекеров он не зависит (лишние уходят в прокрутку, как у стрипов)
function viewScale(L, all) {
  const host = $('#sheets');
  if (isNarrow()) return Math.max(0.5, Math.min((host.clientWidth - 24) / L.w, (host.clientHeight - 24) / L.h));
  const maxW = Math.max(...all.map(x => x.w)), maxH = Math.max(...all.map(x => x.h));
  return clamp(Math.min((host.clientHeight - 36 - 44) / maxH, (host.clientWidth - 36) / maxW), 1.2, 8);
}
function trackerSvg(t, L) {
  const ln = L.lines.map(l => `<line x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}" stroke-width="${strokeW(t, l.outer)}"/>`).join('');
  const mk = L.marks.map(m => `<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" rx="0.5"/>`).join('');
  const tx = L.texts.map(x => `<text x="${x.x}" y="${x.y}" font-size="${x.size}" font-weight="${x.weight}" text-anchor="${x.anchor}" fill="${x.fill}">${esc(x.text)}</text>`).join('');
  const lb = L.labels.map(x => `<text font-size="${x.size}" transform="translate(${x.x} ${x.y}) rotate(-90)">${esc(x.text)}</text>`).join('');
  // прозрачные зоны шапки — клик по колонке открывает её название в панели
  const hot = Array.from({ length: t.habits.length }, (_, i) => `<rect class="col-hot" data-col="${i}" x="${L.gx + i * L.cw}" y="0" width="${L.cw}" height="${HEADER}"/>`).join('');
  return `<svg viewBox="0 0 ${L.w} ${L.h}" font-family="'Ubuntu Sans', sans-serif" font-weight="500">
    <rect width="${L.w}" height="${L.h}" fill="${esc(t.paper)}"/>
    <g stroke="${esc(t.line)}" stroke-linecap="square">${ln}</g>
    <g fill="${INK}">${mk}${tx}${lb}</g>${hot}</svg>`;
}
function renderSheets() {
  const host = $('#sheets'), Ls = state.trackers.map(layout), multi = state.trackers.length > 1;
  const idx = Math.max(0, state.trackers.indexOf(activeTracker()));
  host.innerHTML = state.trackers.map((t, i) => {
    const L = Ls[i], k = viewScale(L, Ls);
    return `<div class="sheet-col" data-tracker="${t.id}"><div class="sheet-cap">${multi ? `${i + 1} · ` : ''}${typeTitle(t)} · ${fmt(L.w)} × ${fmt(L.h)} mm</div>
      <div class="tracker${multi && i === idx ? ' active' : ''}" data-tracker="${t.id}" style="width:${L.w * k}px;height:${L.h * k}px">${trackerSvg(t, L)}</div></div>`;
  }).join('') + '<div class="sheet-col add-col"><button class="add-strip" data-add>+ Add tracker</button></div>';
  $('#trackerSeg').innerHTML = state.trackers.map((t, i) => `<button data-tracker="${t.id}" class="${i === idx ? 'active' : ''}">${i + 1}</button>`).join('')
    + '<button data-add title="Add tracker">+</button>';
  if (isNarrow()) host.scrollLeft = idx * host.clientWidth;
}

/* ---------- Боковая панель ---------- */
const opt = (v, cur, label = v) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
function renderPanel() {
  $('#exportBtn').classList.toggle('active', exportPanel);
  if (exportPanel) return renderExportPanel();
  const t = activeTracker(), L = layout(t), n = state.trackers.length;
  const cols = t.habits.length;
  // строка привычки: ручка для перетаскивания, номер колонки, название, удалить
  const names = t.habits.map((h, i) => `<div class="habit-row" data-i="${i}"><span class="grip" title="Drag to reorder" aria-label="Drag to reorder">⋮⋮</span><span class="num">${i + 1}</span>
    <input type="text" data-habit="${i}" value="${esc(h)}" placeholder="Leave empty to write by hand">
    <button type="button" class="icon-btn" data-act="delHabit" data-i="${i}" title="Remove this column" aria-label="Remove column ${i + 1}" ${cols > 1 ? '' : 'disabled'}>×</button></div>`).join('');
  $('#panel').innerHTML = `<div class="sec"><h3>Tracker${n > 1 ? ` ${state.trackers.indexOf(t) + 1}` : ''}</h3>
    <label class="f">Type<select data-t="type">${Object.entries(TYPES).map(([id, x]) => opt(id, t.type, x.name)).join('')}</select></label>
    ${t.type === 'month' ? `<div class="row"><label class="f">Month<select data-t="month">${MONTH_NAMES.map((m, i) => opt(i + 1, t.month, m)).join('')}</select></label>
    <label class="f">Year<input type="number" min="2000" max="2100" step="1" value="${t.year}" data-t="year"></label></div>
    <label class="f check"><input type="checkbox" data-t="weekdays" ${t.weekdays ? 'checked' : ''}> Days of the week</label>
    <p class="note">${daysIn(t.year, t.month)} days · weekends are highlighted.</p>` : ''}
    ${t.type === 'custom' ? `<label class="f">Rows<input type="number" min="1" max="100" step="1" value="${t.rowsN}" data-t="rowsN"></label>
    <p class="note">Numbered 1, 2, 3… — for challenges and anything not tied to dates.</p>` : ''}
    ${t.type === 'week' ? `<label class="f">Week starts on<select data-t="weekStart">${opt('mon', t.weekStart, 'Monday')}${opt('sun', t.weekStart, 'Sunday')}</select></label>` : ''}
    <div class="row"><label class="f">Row height, mm<input type="number" min="2" max="20" step="0.5" value="${fmt(t.rowH)}" data-t="rowH"></label>
    ${t.square ? '<span></span>' : `<label class="f">Width, mm<input type="number" min="20" max="290" step="0.5" value="${fmt(t.w)}" data-t="w"></label>`}</div>
    <label class="f check"><input type="checkbox" data-t="square" ${t.square ? 'checked' : ''}> Square cells</label>
    <p class="note" id="cellNote">${cellNote(L)}</p></div>
    <div class="sec"><h3>Habits (columns)</h3><div class="habit-list">${names}</div>
    <button class="btn block" data-act="addHabit" ${cols < MAX_COLS ? '' : 'disabled'}>+ Add column</button>
    <p class="note">Drag ⋮⋮ to change the order. The top 2 cm are kept for the names — empty columns stay blank to label by hand.</p></div>
    <div class="sec"><h3>Paper tone</h3>
    <div class="swatches">${PAPER_TONES.map((c, i) => `<button type="button" class="swatch${c === t.paper ? ' active' : ''}" data-paper-tone="${c}" style="background:${c}" title="Tone ${i + 1} · ${c}" aria-label="Paper tone ${i + 1}">${i + 1}</button>`).join('')}</div>
    <label class="f">Custom tone<input type="color" value="${esc(t.paper)}" data-t="paper"></label>
    <button class="btn block" data-act="tones">Print tone test (PDF)</button>
    <p class="note">Print the numbered tones at 100% on your printer and hold them against a journal page to pick the closest one.</p></div>
    <div class="sec"><h3>Lines</h3>
    <div class="row"><label class="f">Line colour<select data-t="line">${LINE_COLORS.map(([c, n]) => opt(c, t.line, n)).join('')}</select></label>
    <label class="f">Line weight<select data-t="weight">${Object.entries(LINE_WEIGHTS).map(([id, x]) => opt(id, t.weight, x.name)).join('')}</select></label></div></div>
    <div class="sec"><div class="row"><button class="btn" data-act="duplicate">Duplicate tracker</button>
    <button class="btn" data-act="deleteTracker" ${n > 1 ? '' : 'disabled'}>Delete tracker</button></div></div>`;
}
const cellNote = L => `${L.n} rows · cells ${fmt(L.cw)} × ${fmt(L.rh)} mm · tracker ${fmt(L.w)} × ${fmt(L.h)} mm`
  + (activeTracker().square ? '' : ' — the columns stretch to the width.');

const panel = $('#panel');
panel.addEventListener('input', e => {
  const el = e.target, t = activeTracker();
  if (el.dataset.habit != null) { t.habits[+el.dataset.habit] = el.value; }
  else if (el.dataset.t) {
    const key = el.dataset.t;
    if (key === 'weekdays' || key === 'square') t[key] = el.checked;
    else if (key === 'type' || key === 'weekStart' || key === 'paper' || key === 'line' || key === 'weight') t[key] = el.value;
    else {
      const v = parseFloat(el.value);
      if (!Number.isFinite(v)) return;
      t[key] = key === 'month' ? clamp(Math.round(v), 1, 12) : key === 'year' ? clamp(Math.round(v), 2000, 2100)
        : key === 'rowsN' ? Math.round(clamp(v, ...LIMITS.rowsN)) : clamp(v, ...LIMITS[key]);
    }
  } else if (el.dataset.ex) {
    const key = el.dataset.ex;
    state.exp[key] = el.type === 'checkbox' ? el.checked : key === 'copies' ? Math.round(clamp(parseFloat(el.value) || 1, 1, 50)) : el.value;
    if (key === 'mode' || key === 'format' || key === 'imgBleed') renderPanel(); else updatePack();
    save();
    return;
  } else return;
  renderSheets();
  const note = $('#cellNote');
  if (note) note.textContent = cellNote(layout(t));
  save();
});
// список и число колонок меняют сам состав панели — перерисовываем по change (чтобы не терять фокус при вводе)
panel.addEventListener('change', e => {
  if (e.target.matches('select[data-t], input[data-t=year], input[data-t=paper], input[data-t=square]')) renderPanel();
});
panel.addEventListener('click', e => {
  const tone = e.target.closest('[data-paper-tone]')?.dataset.paperTone;
  if (tone) { activeTracker().paper = tone; changed(); return; }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'closeExport') { exportPanel = false; renderPanel(); }
  else if (act === 'dlActive') exportImages([activeTracker()]);
  else if (act === 'dlAll') exportImages(state.trackers);
  else if (act === 'dlSheet') exportSheet();
  else if (act === 'duplicate') addTracker(true);
  else if (act === 'addHabit') addHabit();
  else if (act === 'delHabit') { const t = activeTracker(); if (t.habits.length > 1) { t.habits.splice(+e.target.closest('[data-i]').dataset.i, 1); changed(); } }
  else if (act === 'tones') exportTones();
  else if (act === 'deleteTracker') deleteTracker(activeTracker());
});
/* ---------- Колонки: добавить и перетащить ---------- */
function addHabit() {
  const t = activeTracker();
  if (t.habits.length >= MAX_COLS) return;
  t.habits.push('');
  changed();
  const input = panel.querySelector(`[data-habit="${t.habits.length - 1}"]`);
  input?.scrollIntoView({ block: 'nearest' });
  input?.focus();
}
// Перетаскивание за ⋮⋮ (мышь и палец): строка переезжает в списке на лету, порядок применяется при отпускании
let habitDrag = null;
panel.addEventListener('pointerdown', e => {
  const grip = e.target.closest('.grip');
  if (!grip || e.button !== 0) return;
  e.preventDefault();
  const row = grip.closest('.habit-row');
  habitDrag = { row, list: row.parentElement };
  row.classList.add('dragging');
  capture(grip, e.pointerId);
});
panel.addEventListener('pointermove', e => {
  if (!habitDrag) return;
  const { row, list } = habitDrag;
  // встаём перед первой строкой, чья середина ниже указателя
  const next = [...list.children].find(r => r !== row && e.clientY < r.getBoundingClientRect().top + r.offsetHeight / 2);
  if (next) { if (row.nextElementSibling !== next) list.insertBefore(row, next); }
  else if (list.lastElementChild !== row) list.append(row);
});
const habitDrop = () => {
  if (!habitDrag) return;
  const { row, list } = habitDrag, t = activeTracker();
  habitDrag = null;
  row.classList.remove('dragging');
  const order = [...list.children].map(r => +r.dataset.i);
  if (order.every((v, i) => v === i)) return;
  t.habits = order.map(i => t.habits[i]);
  changed();
};
panel.addEventListener('pointerup', habitDrop);
panel.addEventListener('pointercancel', habitDrop);

/* ---------- Несколько трекеров ---------- */
// Новый трекер — копия активного (вид, размер, привычки). Трекер на месяц сразу ставится на следующий месяц —
// так удобно напечатать несколько месяцев одним листом. copyAll — «Duplicate»: точная копия
function addTracker(copyAll) {
  const a = activeTracker(), t = { ...JSON.parse(JSON.stringify(a)), id: uid() };
  if (!copyAll && t.type === 'month') { t.month = a.month % 12 + 1; if (a.month === 12) t.year = a.year + 1; }
  state.trackers.splice(state.trackers.indexOf(a) + 1, 0, t);
  state.active = t.id; exportPanel = false;
  changed();
  if (!isNarrow()) $('#sheets').querySelector(`.tracker[data-tracker="${t.id}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}
function deleteTracker(t) {
  if (state.trackers.length < 2) return;
  const i = state.trackers.indexOf(t);
  state.trackers.splice(i, 1);
  state.active = state.trackers[Math.min(i, state.trackers.length - 1)].id;
  changed();
}
function setActive(id) {
  if (!trackerById(id) || (id === state.active && !exportPanel)) return;
  state.active = id; exportPanel = false;
  renderSheets(); renderPanel();
}
const sheets = $('#sheets');
// клик по трекеру — сделать активным; по шапке колонки — ещё и к полю её названия
sheets.addEventListener('click', e => {
  if (e.target.closest('[data-add]')) return addTracker();
  const id = e.target.closest('.tracker')?.dataset.tracker;
  if (!id) return;
  setActive(id);
  const col = e.target.closest('[data-col]')?.dataset.col;
  if (col == null) return;
  const input = panel.querySelector(`[data-habit="${col}"]`);
  input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  input?.focus();
});
// узкий экран: переключатель трекеров и свайп между ними
$('#trackerSeg').addEventListener('click', e => {
  if (e.target.closest('[data-add]')) return addTracker();
  const id = e.target.closest('[data-tracker]')?.dataset.tracker;
  if (id) setActive(id);
});
sheets.addEventListener('scroll', () => {
  if (!isNarrow() || !sheets.clientWidth) return;
  const t = state.trackers[Math.round(sheets.scrollLeft / sheets.clientWidth)];
  if (t && t.id !== state.active) {
    state.active = t.id;
    document.querySelectorAll('#trackerSeg [data-tracker]').forEach(b => b.classList.toggle('active', b.dataset.tracker === t.id));
    renderPanel();
  }
}, { passive: true });
// Delete — удалить выбранный трекер (Undo вернёт); в полях ввода клавиша работает как обычно
document.addEventListener('keydown', e => {
  if (e.target.matches?.('input, select, textarea') || exportPanel || isNarrow()) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteTracker(activeTracker()); }
});

$('#addBtn').addEventListener('click', () => addTracker());
$('#exportBtn').addEventListener('click', () => { exportPanel = !exportPanel; renderPanel(); });
// Очистить: удалить все трекеры и начать с одного нового (Undo вернёт)
$('#resetBtn').addEventListener('click', () => {
  if (state.trackers.length === 1 && !state.trackers[0].habits.some(h => h?.trim())) return;
  const t = newTracker();
  state.trackers = [t]; state.active = t.id; exportPanel = false;
  changed();
});
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderSheets, 80); });

/* ---------- Для shared.js: фото в трекере нет ---------- */
const APP = {
  key: 'habits',
  histIgnore: ['exp', 'active'],
  usedPhotos: () => new Set(),
  pick() {},
  sanitize() {},
  // после Undo/Redo — активным становится изменившийся трекер
  afterRestore(prev) {
    const was = new Map(prev.trackers.map(t => [t.id, JSON.stringify(t)]));
    const diff = state.trackers.find(t => was.get(t.id) !== JSON.stringify(t));
    if (diff) state.active = diff.id;
    if (!trackerById(state.active)) state.active = state.trackers[0].id;
  },
};

/* ---------- Экспорт ---------- */
function drawTracker(ctx, t, k) {
  const L = layout(t);
  ctx.save(); ctx.scale(k, k);
  ctx.fillStyle = t.paper; ctx.fillRect(0, 0, L.w, L.h);
  ctx.strokeStyle = t.line; ctx.lineCap = 'square';
  for (const l of L.lines) { ctx.lineWidth = strokeW(t, l.outer); ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke(); }
  ctx.fillStyle = INK;
  for (const m of L.marks) { ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, 0.5); ctx.fill(); }
  ctx.textBaseline = 'alphabetic';
  for (const x of L.texts) { ctx.fillStyle = x.fill; ctx.font = `${x.weight} ${x.size}px "Ubuntu Sans", sans-serif`; ctx.textAlign = { start: 'left', middle: 'center', end: 'right' }[x.anchor]; ctx.fillText(x.text, x.x, x.y); }
  ctx.textAlign = 'left'; ctx.fillStyle = INK;
  for (const x of L.labels) {
    ctx.save(); ctx.translate(x.x, x.y); ctx.rotate(-Math.PI / 2);
    ctx.font = `500 ${x.size}px "Ubuntu Sans", sans-serif`; ctx.fillText(x.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
// Все трекеры (каждый — copies раз) раскладываются на листы вместе; поля 8 мм, промежуток 6 мм — с запасом под вылет
const printSheet = () => ({ w: paper.w, h: paper.h, margin: 8, gap: 6 });
function packSheet() {
  const P = printSheet();
  return { P, ...packShelves(state.trackers.map(t => { const L = layout(t); return { t, w: L.w, h: L.h, copies: state.exp.copies }; }), P) };
}
function packHtml() {
  const { P, pages, skipped } = packSheet(), total = pages.reduce((a, p) => a + p.length, 0);
  return `${pages.length ? `<div class="pack-diagram">${pages.map(pg => `<svg viewBox="0 0 ${P.w} ${P.h}">${pg.map(it => `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}"/>`).join('')}</svg>`).join('')}</div>
    <p class="note">${total} tracker${total === 1 ? '' : 's'} on ${pages.length} sheet${pages.length === 1 ? '' : 's'}.</p>` : ''}
    ${skipped.length ? `<p class="note warn">Tracker ${skipped.join(', ')} is larger than ${paper.name} paper (with 8 mm margins) and is left out.</p>` : ''}`;
}
function updatePack() { const el = $('#packBox'); if (el) el.innerHTML = packHtml(); }
function renderExportPanel() {
  const x = state.exp, a = activeTracker(), t = layout(a), n = state.trackers.length, inch = v => (v / 25.4).toFixed(2); // t — итоговый размер активного
  const big = t.w > CRICUT_MAX.w || t.h > CRICUT_MAX.h;
  let html = `<div class="sec"><div class="zone-title label-row">Export<button type="button" class="icon-btn" data-act="closeExport" title="Close" aria-label="Close" style="margin-left:auto">×</button></div>
    <label class="f">Export as<select data-ex="mode">${opt('images', x.mode, 'Images (sticker / Cricut)')}${opt('sheet', x.mode, 'Sheet for printing (PDF)')}</select></label></div>`;
  if (x.mode === 'images') html += `<div class="sec">
    <label class="f">Format<select data-ex="format">${opt('png', x.format, 'PNG')}${opt('jpg', x.format, 'JPG')}</select></label>
    <p class="note">One image per tracker at ${DPI} dpi, exactly its size, filled with the paper tone.</p>
    ${bleedImgOption(x)}
    <button class="btn primary block" data-act="dlActive">Download tracker ${n > 1 ? state.trackers.indexOf(a) + 1 : ''}</button>
    ${n > 1 ? `<button class="btn block" data-act="dlAll">Download all ${n} trackers (ZIP)</button>` : ''}</div>
    <div class="sec"><h3>Cricut (Print Then Cut)</h3>
    ${big ? `<p class="note warn">Print Then Cut fits up to 171 × 234 mm (6.75 × 9.25 in) — make the tracker smaller or print the PDF sheet.</p>` : ''}
    <ol class="steps">
    <li>In Design Space: Upload → the image → “Complex” → save as <b>Print Then Cut</b>.</li>
    ${x.imgBleed ? '<li class="warn">Turn the bleed off for Cricut — Design Space adds its own.</li>' : ''}
    <li>Set the size to <b>${fmt(t.w)} × ${fmt(t.h)} mm</b> (${inch(t.w)} × ${inch(t.h)} in) — it is also in the file name.</li>
    <li>Print on sticker paper and let the Cricut cut it out.</li></ol></div>`;
  else html += `<div class="sec">
    ${paperSelect()}
    <label class="f">Copies of each tracker<input type="number" min="1" max="50" step="1" value="${x.copies}" data-ex="copies"></label>
    <label class="f check"><input type="checkbox" data-ex="marks" ${x.marks ? 'checked' : ''}> Crop marks at the corners</label>
    ${bleedSheetOption(x)}
    <div id="packBox">${packHtml()}</div>
    <p class="note">All trackers share the sheets. Print at 100% (“actual size”), without “fit to page”, then cut along the marks.</p>
    <button class="btn primary block" data-act="dlSheet">Download PDF</button></div>`;
  $('#panel').innerHTML = html;
}
const trackerName = t => t.type === 'month' ? `${t.year}-${String(t.month).padStart(2, '0')}` : t.type === 'custom' ? `${t.rowsN}-rows` : t.type;
const fileBase = t => { const L = layout(t); return `habit-tracker_${trackerName(t)}_${fmt(L.w)}x${fmt(L.h)}mm`; };
// Трекер в итоговом размере → canvas, с вылетом bleed мм по краям. Вылет — только тон бумаги:
// рамка лежит на линии реза, растягивать края (addBleed) нельзя — вышла бы полоса цвета линий
function trackerCanvas(t, bleed) {
  const L = layout(t), k = DPI / 25.4, bp = Math.round(bleed * k), cv = document.createElement('canvas');
  cv.width = Math.round(L.w * k) + 2 * bp; cv.height = Math.round(L.h * k) + 2 * bp;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = t.paper; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.translate(bp, bp);
  drawTracker(ctx, t, k);
  return cv;
}
function exportImages(list) {
  const jpg = state.exp.format === 'jpg', b = state.exp.imgBleed ? BLEED : 0;
  return busy('Preparing images…', async () => {
    const files = [];
    for (const t of list) {
      const blob = await withDpi(await canvasBlob(trackerCanvas(t, b), jpg ? 'image/jpeg' : 'image/png', 0.95), DPI);
      files.push({ blob, name: `${fileBase(t)}${list.length > 1 ? `_${state.trackers.indexOf(t) + 1}` : ''}${b ? `_bleed${b}mm` : ''}.${jpg ? 'jpg' : 'png'}` });
    }
    await downloadFiles(files, 'habit-trackers.zip');
  });
}
function exportSheet() {
  const { P, pages } = packSheet(), k = DPI / 25.4, b = state.exp.bleed ? BLEED : 0, bp = Math.round(b * k);
  if (!pages.length) return;
  return busy('Preparing PDF…', async () => {
    const drawn = new Map(), out = []; // копии одного трекера одинаковые — рисуем каждый один раз
    for (const pg of pages) {
      const cv = document.createElement('canvas');
      cv.width = Math.round(P.w * k); cv.height = Math.round(P.h * k);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
      for (const it of pg) {
        if (!drawn.has(it.t)) drawn.set(it.t, trackerCanvas(it.t, b));
        ctx.save(); ctx.translate(it.x * k, it.y * k);
        if (it.rot) { ctx.translate(it.w * k, 0); ctx.rotate(Math.PI / 2); }
        ctx.drawImage(drawn.get(it.t), -bp, -bp);
        ctx.restore();
      }
      if (state.exp.marks) pg.forEach(it => cropMarks(ctx, it, k, b));
      out.push({ bytes: new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', 0.93)).arrayBuffer()), W: cv.width, H: cv.height });
    }
    const name = state.trackers.length > 1 ? 'habit-trackers' : fileBase(state.trackers[0]);
    download(makePdf(out), `${name}_${paper.name}.pdf`);
  });
}

/* ---------- Пробный лист тонов бумаги ----------
   Нумерованные плашки всех тонов (и свой тон активного трекера, если он не из списка) с кусочком сетки
   в цвете и толщине линий активного трекера — чтобы по отпечатку выбрать тон, ближе всего к бумаге журнала. */
function exportTones() {
  const t = activeTracker(), k = DPI / 25.4, P = { w: paper.w, h: paper.h };
  const tones = PAPER_TONES.map((c, i) => ({ c, label: `Tone ${i + 1}` }));
  if (!PAPER_TONES.includes(t.paper)) tones.push({ c: t.paper, label: 'Custom' });
  const cols = 2, m = 12, gap = 6, top = 26, cw = (P.w - 2 * m - gap) / cols, rows = Math.ceil(tones.length / cols);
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
    tones.forEach(({ c, label }, i) => {
      const x = m + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap);
      ctx.fillStyle = c; ctx.fillRect(x, y, cw, ch);
      // кусочек сетки 5 мм в цвете и толщине линий трекера
      ctx.strokeStyle = t.line; ctx.lineCap = 'square';
      const gx = x + cw * 0.45, gy = y + 4, gw = cw * 0.55 - 4, gh = ch - 8, step = 5;
      for (let v = 0; v <= Math.floor(gw / step); v++) { ctx.lineWidth = strokeW(t, false); ctx.beginPath(); ctx.moveTo(gx + v * step, gy); ctx.lineTo(gx + v * step, gy + Math.floor(gh / step) * step); ctx.stroke(); }
      for (let h = 0; h <= Math.floor(gh / step); h++) { ctx.lineWidth = strokeW(t, false); ctx.beginPath(); ctx.moveTo(gx, gy + h * step); ctx.lineTo(gx + Math.floor(gw / step) * step, gy + h * step); ctx.stroke(); }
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

/* ---------- Запуск (хранение и Undo — в shared.js) ---------- */
async function init() {
  const saved = await loadStudio();
  // v1 — один трекер в saved.t; v2 — список трекеров
  const list = saved?.v === 2 ? saved.trackers : saved?.v === 1 && saved.t ? [saved.t] : null;
  if (list?.length) {
    const f = freshState();
    state = { ...f, active: saved.active, exp: { ...f.exp, ...saved.exp }, trackers: list.map(t => {
      const x = { ...newTracker(), ...t, id: t.id || uid() };
      if (!(x.type in TYPES)) x.type = 'month';
      // раньше: число колонок count и размеры w×h — теперь колонки = список привычек, высота строки задаётся
      if (t.count) x.habits = Array.from({ length: t.count }, (_, i) => (t.habits || [])[i] || '');
      if (t.rowH == null) x.rowH = !t.square && t.h ? +clamp((t.h - HEADER) / TYPES[x.type].rows(x).length, ...LIMITS.rowH).toFixed(1) : 5;
      if (!x.habits.length) x.habits = [''];
      delete x.count; delete x.h;
      delete x.days; // раньше месяц задавался числом дней — теперь месяцем и годом
      return x;
    }) };
    if (!trackerById(state.active)) state.active = state.trackers[0].id;
  }
  changed();
  histReset();
  // подписи меряются шрифтом Ubuntu Sans — когда он догрузится, раскладку пересчитываем
  Promise.all(['500 20px "Ubuntu Sans"', '700 20px "Ubuntu Sans"'].map(f => document.fonts.load(f))).then(() => { renderSheets(); renderPanel(); });
}
init();
