'use strict';

/* ---------- Calendar Studio: календарь на месяц или на год — для бумаги или наклейки в журнал ----------
   Все размеры в мм. Месяц — сетка 7 × (5–6 недель) с названием месяца и днями недели, числа в углу клетки
   (место, чтобы вписать дела). Год — 12 маленьких месяцев сеткой. Выходные выделены: белым по тёмному.
   Тон бумаги, линии и экспорт — общие с Habit Tracker (print-kit.js). */
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD2 = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const WD1 = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const TYPES = { month: { name: 'Month', size: { w: 120, h: 100 } }, year: { name: 'Year', size: { w: 180, h: 130 } } };
const YEAR_LAYOUTS = [[2, '2 × 6 months'], [3, '3 × 4 months'], [4, '4 × 3 months'], [6, '6 × 2 months']];
const LIMITS = { w: [40, 290], h: [30, 290] };
const daysIn = (year, month) => new Date(year, month, 0).getDate(); // month — 1…12
const isWeekendDay = wd => wd === 0 || wd === 6;

/* ---------- Состояние ---------- */
const newCal = () => ({ id: uid(), type: 'month', month: new Date().getMonth() + 1, year: new Date().getFullYear(), weekStart: 'mon',
  ...TYPES.month.size, cols: 4, weekends: true, paper: PAPER_TONES[0], line: LINE_COLORS[1][0], weight: 'medium' });
const freshState = () => {
  const c = newCal();
  return { v: 1, cals: [c], active: c.id, exp: exportFresh() };
};
let state = freshState();
let exportPanel = false;
const isNarrow = () => matchMedia('(max-width: 1100px)').matches;
const activeCal = () => state.cals.find(c => c.id === state.active) || state.cals[0];
const calById = id => state.cals.find(c => c.id === id);
const calTitle = c => c.type === 'month' ? `${MONTH_NAMES[c.month - 1]} ${c.year}` : `Year ${c.year}`;

// Недели месяца: массивы по 7 ячеек (число или null), с учётом первого дня недели
function monthWeeks(year, month, weekStart) {
  const first = new Date(year, month - 1, 1).getDay(), start = weekStart === 'sun' ? 0 : 1;
  const offset = (first - start + 7) % 7, n = daysIn(year, month), weeks = [];
  for (let i = 0; i < offset + n; i += 7) weeks.push(Array.from({ length: 7 }, (_, j) => { const d = i + j - offset + 1; return d >= 1 && d <= n ? d : null; }));
  return weeks;
}
const weekOrder = weekStart => weekStart === 'sun' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];

/* ---------- Геометрия: список фигур, общий для превью (SVG) и экспорта (canvas) ----------
   { k: 'line', x1, y1, x2, y2, sw } · { k: 'rect', x, y, w, h, r } (тёмная плашка) · { k: 'text', text, x, y, size, weight, fill, anchor } */
function layout(c) {
  return c.type === 'year' ? yearLayout(c) : monthLayout(c);
}
function monthLayout(c) {
  const W = c.w, H = c.h, ops = [], weeks = monthWeeks(c.year, c.month, c.weekStart), order = weekOrder(c.weekStart);
  const titleH = clamp(H * 0.13, 7, 16), headH = clamp(H * 0.07, 4, 7), R = weeks.length;
  const gy = titleH, cw = W / 7, ch = (H - titleH - headH) / R, by = gy + headH;
  // заголовок: «December» жирным и год
  const ts = titleH * 0.5, ty = titleH * 0.68, name = MONTH_NAMES[c.month - 1];
  ops.push({ k: 'text', text: name, x: 1.2, y: ty, size: ts, weight: 700, fill: INK, anchor: 'start' },
    { k: 'text', text: String(c.year), x: 1.2 + textWidth(name, ts, 700) + ts * 0.35, y: ty, size: ts, weight: 500, fill: INK, anchor: 'start' });
  // дни недели; выходные — белым по тёмному
  const hs = clamp(Math.min(headH * 0.55, cw * 0.32), 1.6, 3.6);
  order.forEach((wd, i) => {
    const hi = c.weekends && isWeekendDay(wd), x = i * cw;
    if (hi) ops.push({ k: 'rect', x: x + 0.35, y: gy + 0.35, w: cw - 0.7, h: headH - 0.7, r: 0.5 });
    ops.push({ k: 'text', text: WD2[wd], x: x + cw / 2, y: gy + headH / 2 + hs * 0.36, size: hs, weight: hi ? 700 : 500, fill: hi ? '#ffffff' : INK, anchor: 'middle' });
  });
  // сетка: вертикали через шапку дней и клетки, горизонтали под каждой неделей
  for (let i = 0; i <= 7; i++) ops.push({ k: 'line', x1: i * cw, y1: gy, x2: i * cw, y2: H, outer: i === 0 || i === 7 });
  [gy, by, ...weeks.map((_, j) => by + (j + 1) * ch)].forEach((y, j, all) => ops.push({ k: 'line', x1: 0, y1: y, x2: W, y2: y, outer: j === 0 || j === all.length - 1 }));
  // числа — в левом верхнем углу клетки, остальное место под записи
  const fs = clamp(Math.min(cw, ch) * 0.24, 1.8, 4.2);
  weeks.forEach((wk, j) => wk.forEach((d, i) => {
    if (!d) return;
    const x = i * cw, y = by + j * ch, hi = c.weekends && isWeekendDay(order[i]), tw = textWidth(String(d), fs, hi ? 700 : 500);
    if (hi) ops.push({ k: 'rect', x: x + 0.5, y: y + 0.5, w: tw + 1.2, h: fs * 0.95 + 0.6, r: 0.5 });
    ops.push({ k: 'text', text: String(d), x: x + 1.1, y: y + 0.8 + fs * 0.75, size: fs, weight: hi ? 700 : 500, fill: hi ? '#ffffff' : INK, anchor: 'start' });
  }));
  return { w: W, h: H, ops, info: `${R} weeks · cells ${fmt(cw)} × ${fmt(ch)} mm` };
}
function yearLayout(c) {
  const W = c.w, H = c.h, ops = [], order = weekOrder(c.weekStart), cols = c.cols, rows = 12 / cols;
  const m = 4, gapX = 4, gapY = 3, titleH = clamp(H * 0.1, 8, 16);
  ops.push({ k: 'text', text: String(c.year), x: m, y: titleH * 0.72, size: titleH * 0.6, weight: 700, fill: INK, anchor: 'start' });
  const mw = (W - 2 * m - (cols - 1) * gapX) / cols, mh = (H - titleH - m - (rows - 1) * gapY) / rows;
  for (let k = 0; k < 12; k++) {
    const x0 = m + (k % cols) * (mw + gapX), y0 = titleH + Math.floor(k / cols) * (mh + gapY);
    const nameH = mh * 0.17, headH = mh * 0.12, cw = mw / 7, ch = (mh - nameH - headH) / 6;
    ops.push({ k: 'text', text: MONTH_NAMES[k], x: x0 + cw * 0.15, y: y0 + nameH * 0.72, size: Math.min(nameH * 0.62, mw * 0.11), weight: 700, fill: INK, anchor: 'start' });
    // буквы дней недели; выходные — белым по тёмному
    const ls = clamp(Math.min(headH * 0.6, cw * 0.55), 1.2, 3.2);
    order.forEach((wd, i) => {
      const hi = c.weekends && isWeekendDay(wd), x = x0 + i * cw, y = y0 + nameH;
      if (hi) ops.push({ k: 'rect', x: x + 0.2, y: y + 0.2, w: cw - 0.4, h: headH - 0.4, r: 0.4 });
      ops.push({ k: 'text', text: WD1[wd], x: x + cw / 2, y: y + headH / 2 + ls * 0.36, size: ls, weight: 700, fill: hi ? '#ffffff' : INK, anchor: 'middle' });
    });
    ops.push({ k: 'line', x1: x0, y1: y0 + nameH + headH + 0.3, x2: x0 + mw, y2: y0 + nameH + headH + 0.3 });
    // числа по центру клеток; выходные жирным
    const fs = clamp(Math.min(ch * 0.62, cw * 0.48), 1.2, 3.4);
    monthWeeks(c.year, k + 1, c.weekStart).forEach((wk, j) => wk.forEach((d, i) => {
      if (!d) return;
      const hi = c.weekends && isWeekendDay(order[i]);
      ops.push({ k: 'text', text: String(d), x: x0 + (i + 0.5) * cw, y: y0 + nameH + headH + (j + 0.5) * ch + fs * 0.36, size: fs, weight: hi ? 700 : 400, fill: INK, anchor: 'middle' });
    }));
  }
  return { w: W, h: H, ops, info: `${rows} rows of ${cols} months · each ${fmt(mw)} × ${fmt(mh)} mm` };
}

/* ---------- Превью и экспорт: одни и те же фигуры ---------- */
function calSvg(c, L) {
  const body = L.ops.map(o => o.k === 'line' ? `<line x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" stroke="${esc(c.line)}" stroke-width="${strokeW(c, o.outer)}" stroke-linecap="square"/>`
    : o.k === 'rect' ? `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.r}" fill="${INK}"/>`
    : `<text x="${o.x}" y="${o.y}" font-size="${o.size}" font-weight="${o.weight}" text-anchor="${o.anchor}" fill="${o.fill}">${esc(o.text)}</text>`).join('');
  return `<svg viewBox="0 0 ${L.w} ${L.h}" font-family="'Ubuntu Sans', sans-serif"><rect width="${L.w}" height="${L.h}" fill="${esc(c.paper)}"/>${body}</svg>`;
}
function drawCal(ctx, c, k) {
  const L = layout(c);
  ctx.save(); ctx.scale(k, k);
  ctx.fillStyle = c.paper; ctx.fillRect(0, 0, L.w, L.h);
  ctx.textBaseline = 'alphabetic'; ctx.lineCap = 'square';
  for (const o of L.ops) {
    if (o.k === 'line') { ctx.strokeStyle = c.line; ctx.lineWidth = strokeW(c, o.outer); ctx.beginPath(); ctx.moveTo(o.x1, o.y1); ctx.lineTo(o.x2, o.y2); ctx.stroke(); }
    else if (o.k === 'rect') { ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(o.x, o.y, o.w, o.h, o.r); ctx.fill(); }
    else { ctx.fillStyle = o.fill; ctx.font = `${o.weight} ${o.size}px "Ubuntu Sans", sans-serif`; ctx.textAlign = { start: 'left', middle: 'center', end: 'right' }[o.anchor]; ctx.fillText(o.text, o.x, o.y); }
  }
  ctx.restore();
}
// что print-kit.js знает о календарях
const PRINT = {
  noun: 'calendar', zip: 'calendars',
  list: () => state.cals, active: () => activeCal(),
  size: c => ({ w: c.w, h: c.h }),
  draw: (ctx, c, k) => drawCal(ctx, c, k),
  fileBase: c => `calendar_${c.type === 'month' ? `${c.year}-${String(c.month).padStart(2, '0')}` : c.year}_${fmt(c.w)}x${fmt(c.h)}mm`,
};

// на узком экране каждый календарь вписан в экран; на широком — общий масштаб по самому большому (лишние — в прокрутку)
function viewScale(c) {
  const host = $('#sheets');
  if (isNarrow()) return Math.max(0.5, Math.min((host.clientWidth - 24) / c.w, (host.clientHeight - 24) / c.h));
  const maxW = Math.max(...state.cals.map(x => x.w)), maxH = Math.max(...state.cals.map(x => x.h));
  return clamp(Math.min((host.clientHeight - 36 - 44) / maxH, (host.clientWidth - 36) / maxW), 1.2, 8);
}
function renderSheets() {
  const host = $('#sheets'), multi = state.cals.length > 1, idx = Math.max(0, state.cals.indexOf(activeCal()));
  host.innerHTML = state.cals.map((c, i) => {
    const k = viewScale(c);
    return `<div class="sheet-col" data-cal="${c.id}"><div class="sheet-cap">${multi ? `${i + 1} · ` : ''}${calTitle(c)} · ${fmt(c.w)} × ${fmt(c.h)} mm</div>
      <div class="tracker${multi && i === idx ? ' active' : ''}" data-cal="${c.id}" style="width:${c.w * k}px;height:${c.h * k}px">${calSvg(c, layout(c))}</div></div>`;
  }).join('') + '<div class="sheet-col add-col"><button class="add-strip" data-add>+ Add calendar</button></div>';
  $('#calSeg').innerHTML = state.cals.map((c, i) => `<button data-cal="${c.id}" class="${i === idx ? 'active' : ''}">${i + 1}</button>`).join('')
    + '<button data-add title="Add calendar">+</button>';
  if (isNarrow()) host.scrollLeft = idx * host.clientWidth;
}

/* ---------- Боковая панель ---------- */
function renderPanel() {
  $('#exportBtn').classList.toggle('active', exportPanel);
  if (exportPanel) return renderExportPanel();
  const c = activeCal(), n = state.cals.length;
  $('#panel').innerHTML = `<div class="sec"><h3>Calendar${n > 1 ? ` ${state.cals.indexOf(c) + 1}` : ''}</h3>
    <label class="f">Type<select data-t="type">${Object.entries(TYPES).map(([id, x]) => opt(id, c.type, x.name)).join('')}</select></label>
    <div class="row">${c.type === 'month' ? `<label class="f">Month<select data-t="month">${MONTH_NAMES.map((m, i) => opt(i + 1, c.month, m)).join('')}</select></label>` : ''}
    <label class="f">Year<input type="number" min="2000" max="2100" step="1" value="${c.year}" data-t="year"></label></div>
    ${c.type === 'year' ? `<label class="f">Layout<select data-t="cols">${YEAR_LAYOUTS.map(([v, l]) => opt(v, c.cols, l)).join('')}</select></label>` : ''}
    <label class="f">Week starts on<select data-t="weekStart">${opt('mon', c.weekStart, 'Monday')}${opt('sun', c.weekStart, 'Sunday')}</select></label>
    <div class="row"><label class="f">Width, mm<input type="number" min="40" max="290" step="0.5" value="${fmt(c.w)}" data-t="w"></label>
    <label class="f">Height, mm<input type="number" min="30" max="290" step="0.5" value="${fmt(c.h)}" data-t="h"></label></div>
    <label class="f check"><input type="checkbox" data-t="weekends" ${c.weekends ? 'checked' : ''}> Highlight weekends</label>
    <p class="note" id="calNote">${layout(c).info}</p></div>
    ${styleSections(c)}
    <div class="sec"><div class="row"><button class="btn" data-act="duplicate">Duplicate calendar</button>
    <button class="btn" data-act="deleteCal" ${n > 1 ? '' : 'disabled'}>Delete calendar</button></div></div>`;
}

const panel = $('#panel');
panel.addEventListener('input', e => {
  const el = e.target, c = activeCal();
  if (el.dataset.t) {
    const key = el.dataset.t;
    if (key === 'weekends') c.weekends = el.checked;
    else if (key === 'type') { c.type = el.value in TYPES ? el.value : 'month'; Object.assign(c, TYPES[c.type].size); } // у месяца и года свои размеры по умолчанию
    else if (key === 'weekStart' || key === 'paper' || key === 'line' || key === 'weight') c[key] = el.value;
    else {
      const v = parseFloat(el.value);
      if (!Number.isFinite(v)) return;
      c[key] = key === 'month' ? clamp(Math.round(v), 1, 12) : key === 'year' ? clamp(Math.round(v), 2000, 2100)
        : key === 'cols' ? (YEAR_LAYOUTS.some(([x]) => x === v) ? v : 4) : clamp(v, ...LIMITS[key]);
    }
  } else if (handleExportInput(el)) return;
  else return;
  renderSheets();
  const note = $('#calNote');
  if (note) note.textContent = layout(c).info;
  save();
});
// списки меняют состав панели — перерисовываем по change (чтобы не терять фокус при вводе)
panel.addEventListener('change', e => {
  if (e.target.matches('select[data-t], input[data-t=year], input[data-t=paper]')) renderPanel();
});
panel.addEventListener('click', e => {
  const tone = e.target.closest('[data-paper-tone]')?.dataset.paperTone;
  if (tone) { activeCal().paper = tone; changed(); return; }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'closeExport') { exportPanel = false; renderPanel(); }
  else if (handlePrintAction(act)) return;
  else if (act === 'duplicate') addCal(true);
  else if (act === 'deleteCal') deleteCal(activeCal());
});

/* ---------- Несколько календарей ---------- */
// Новый календарь — копия активного: месяц сразу следующий, год — следующий год. copyAll — «Duplicate»: точная копия
function addCal(copyAll) {
  const a = activeCal(), c = { ...JSON.parse(JSON.stringify(a)), id: uid() };
  if (!copyAll) {
    if (c.type === 'month') { c.month = a.month % 12 + 1; if (a.month === 12) c.year = a.year + 1; }
    else c.year = a.year + 1;
  }
  state.cals.splice(state.cals.indexOf(a) + 1, 0, c);
  state.active = c.id; exportPanel = false;
  changed();
  if (!isNarrow()) $('#sheets').querySelector(`.tracker[data-cal="${c.id}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}
function deleteCal(c) {
  if (state.cals.length < 2) return;
  const i = state.cals.indexOf(c);
  state.cals.splice(i, 1);
  state.active = state.cals[Math.min(i, state.cals.length - 1)].id;
  changed();
}
function setActive(id) {
  if (!calById(id) || (id === state.active && !exportPanel)) return;
  state.active = id; exportPanel = false;
  renderSheets(); renderPanel();
}
const sheets = $('#sheets');
sheets.addEventListener('click', e => {
  if (e.target.closest('[data-add]')) return addCal();
  const id = e.target.closest('.tracker')?.dataset.cal;
  if (id) setActive(id);
});
// узкий экран: переключатель календарей и свайп между ними
$('#calSeg').addEventListener('click', e => {
  if (e.target.closest('[data-add]')) return addCal();
  const id = e.target.closest('[data-cal]')?.dataset.cal;
  if (id) setActive(id);
});
sheets.addEventListener('scroll', () => {
  if (!isNarrow() || !sheets.clientWidth) return;
  const c = state.cals[Math.round(sheets.scrollLeft / sheets.clientWidth)];
  if (c && c.id !== state.active) {
    state.active = c.id;
    document.querySelectorAll('#calSeg [data-cal]').forEach(b => b.classList.toggle('active', b.dataset.cal === c.id));
    renderPanel();
  }
}, { passive: true });
// Delete — удалить выбранный календарь (Undo вернёт); в полях ввода клавиша работает как обычно
document.addEventListener('keydown', e => {
  if (e.target.matches?.('input, select, textarea') || exportPanel || isNarrow()) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteCal(activeCal()); }
});

$('#addBtn').addEventListener('click', () => addCal());
$('#exportBtn').addEventListener('click', () => { exportPanel = !exportPanel; renderPanel(); });
// Очистить: удалить все календари и начать с одного нового (Undo вернёт)
$('#resetBtn').addEventListener('click', () => {
  if (state.cals.length === 1 && JSON.stringify({ ...state.cals[0], id: 0 }) === JSON.stringify({ ...newCal(), id: 0 })) return;
  const c = newCal();
  state.cals = [c]; state.active = c.id; exportPanel = false;
  changed();
});
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderSheets, 80); });

/* ---------- Для shared.js: фото в календаре нет ---------- */
const APP = {
  key: 'calendar',
  histIgnore: ['exp', 'active'],
  usedPhotos: () => new Set(),
  pick() {},
  sanitize() {},
  // после Undo/Redo — активным становится изменившийся календарь
  afterRestore(prev) {
    const was = new Map(prev.cals.map(c => [c.id, JSON.stringify(c)]));
    const diff = state.cals.find(c => was.get(c.id) !== JSON.stringify(c));
    if (diff) state.active = diff.id;
    if (!calById(state.active)) state.active = state.cals[0].id;
  },
};

/* ---------- Запуск (хранение и Undo — в shared.js) ---------- */
async function init() {
  const saved = await loadStudio();
  if (saved?.v === 1 && saved.cals?.length) {
    const f = freshState();
    state = { ...f, active: saved.active, exp: { ...f.exp, ...saved.exp }, cals: saved.cals.map(c => ({ ...newCal(), ...c, type: c.type in TYPES ? c.type : 'month' })) };
    if (!calById(state.active)) state.active = state.cals[0].id;
  }
  changed();
  histReset();
  // подписи меряются шрифтом Ubuntu Sans — когда он догрузится, раскладку пересчитываем
  Promise.all(['500 20px "Ubuntu Sans"', '700 20px "Ubuntu Sans"'].map(f => document.fonts.load(f))).then(() => { renderSheets(); renderPanel(); });
}
init();
