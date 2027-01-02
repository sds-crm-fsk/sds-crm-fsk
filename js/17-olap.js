/* ================= КОНСТРУКТОР ОТЧЁТОВ (OLAP) ================= */
const SO_B_MON = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const SO_B_DIMS = [
  { k:'region', n:'Регион' },
  { k:'department', n:'Отдел' },
  { k:'distributor', n:'Дистрибьютор' },
  { k:'year', n:'Год' },
  { k:'month', n:'Месяц' }
];
let soBFilters = {};
let soBSearch = '';
let soBOpenPanel = null;

function soBDimName(dim) {
  if (dim === 'quarter') return 'Квартал';
  const d = SO_B_DIMS.find(x => x.k === dim);
  return d ? d.n : '';
}
function soBDimValue(row, dim) {
  if (!dim || dim === 'none') return '';
  if (dim === 'month') return soMonthName(row.month) || '—';
  if (dim === 'quarter') {
    const m = Number(row.month) || 0;
    return m ? (Math.floor((m - 1) / 3) + 1) + ' кв.' : '—';
  }
  if (dim === 'year') return String(row.year || '—');
  return String(row[dim] || '—');
}
function soBSortValues(dim, values) {
  if (dim === 'month') return values.slice().sort((a, b) =>
    SO_B_MON.findIndex(m => String(a).toLowerCase().startsWith(m)) - SO_B_MON.findIndex(m => String(b).toLowerCase().startsWith(m)));
  if (dim === 'quarter') return values.slice().sort((a, b) => parseInt(a) - parseInt(b));
  if (dim === 'year') return values.slice().sort((a, b) => Number(a) - Number(b));
  return values.slice().sort((a, b) => String(a).localeCompare(String(b), 'ru'));
}
function soBRowOk(row, excludeDim) {
  for (const d of SO_B_DIMS) {
    if (d.k === excludeDim) continue;
    const f = soBFilters[d.k];
    if (f && f.size && !f.has(soBDimValue(row, d.k))) return false;
  }
  if (soBSearch) {
    const hay = SO_B_DIMS.map(d => soBDimValue(row, d.k)).join(' ').toLowerCase();
    if (hay.indexOf(soBSearch.toLowerCase()) === -1) return false;
  }
  return true;
}
function soBVisibleRows() {
  return selloutCache.filter(r => selloutVisible(r) && soBRowOk(r, null));
}
function soBSearchInput() {
  soBSearch = (document.getElementById('soBSearch') || {}).value || '';
  renderSoBuilder();
}
function soBTogglePanel(e, dim) {
  e.stopPropagation();
  if (soBOpenPanel === dim) { soBClosePanels(); return; }
  soBClosePanels();
  soBOpenPanel = dim;
  soBRenderFilterButtons();
  const panel = document.querySelector('#soBFWrap-' + dim + ' .so-bf-panel');
  if (panel) panel.classList.add('open');
}
function soBClosePanels() {
  document.querySelectorAll('.so-bf-panel.open').forEach(p => p.classList.remove('open'));
  soBOpenPanel = null;
}
function soBAllValues(dim) {
  return [...new Set(selloutCache.filter(r => selloutVisible(r)).map(r => soBDimValue(r, dim)))];
}
function soBToggleAll(dim) {
  soBFilters[dim] = new Set();
  soBClosePanels();
  renderSoBuilder();
}
function soBToggleValue(dim, val, checked) {
  if (!soBFilters[dim] || !soBFilters[dim].size) soBFilters[dim] = new Set(soBAllValues(dim));
  if (checked) soBFilters[dim].add(val); else soBFilters[dim].delete(val);
  if (soBFilters[dim].size >= soBAllValues(dim).length) soBFilters[dim] = new Set();
  soBRenderFilterButtons();
  renderSoBuilder();
}
function soBReset() {
  soBFilters = {};
  soBSearch = '';
  const inp = document.getElementById('soBSearch');
  if (inp) inp.value = '';
  soBClosePanels();
  renderSoBuilder();
}
function soBRenderFilterButtons() {
  SO_B_DIMS.forEach(d => {
    const w = document.getElementById('soBFWrap-' + d.k);
    if (!w) return;
    const btn = w.querySelector('.so-bf-btn');
    const f = soBFilters[d.k];
    const n = f ? f.size : 0;
    if (btn) {
      let label = 'Все';
      if (n) {
        const arr = [...f].sort((a, b) => a.localeCompare(b, 'ru'));
        label = arr.length <= 2 ? arr.join(', ') : arr[0] + ' + ещё ' + (arr.length - 1);
        if (label.length > 26) label = label.slice(0, 26).trim() + '…';
      }
      btn.textContent = d.n + ': ' + label + ' ▾';
      btn.classList.toggle('active', !!n);
    }
    const panel = w.querySelector('.so-bf-panel');
    if (!panel) return;
    const rows = selloutCache.filter(r => selloutVisible(r) && soBRowOk(r, d.k));
    const vals = soBSortValues(d.k, [...new Set(rows.map(r => soBDimValue(r, d.k)))]);
    let html = '<div class="so-bf-item so-bf-all" onclick="soBToggleAll(\'' + d.k + '\')"><span>Все</span></div>';
    vals.forEach(v => {
      const checked = !n || f.has(v);
      html += '<label class="so-bf-item"><input type="checkbox" ' + (checked ? 'checked' : '') + ' onchange="soBToggleValue(\'' + d.k + '\', this.getAttribute(\'data-v\'), this.checked)" data-v="' + escapeHtml(v) + '"><span>' + escapeHtml(v) + '</span></label>';
    });
    if (!vals.length) html += '<div class="so-bf-item" style="color:var(--text-muted);">Нет данных</div>';
    panel.innerHTML = html;
  });
}
function soBAggAdd(a, amount) {
  if (!a) a = { s:0, c:0, mn:Infinity, mx:-Infinity };
  const x = Number(amount) || 0;
  a.s += x; a.c++;
  if (x < a.mn) a.mn = x;
  if (x > a.mx) a.mx = x;
  return a;
}
function soBAggMerge(target, src2) {
  if (!target) target = { s:0, c:0, mn:Infinity, mx:-Infinity };
  if (!src2) return target;
  target.s += src2.s; target.c += src2.c;
  if (src2.mn < target.mn) target.mn = src2.mn;
  if (src2.mx > target.mx) target.mx = src2.mx;
  return target;
}
function soBAggVal(a, measure) {
  if (!a || !a.c) return null;
  if (measure === 'sum') return a.s;
  if (measure === 'count') return a.c;
  if (measure === 'avg') return a.s / a.c;
  if (measure === 'min') return a.mn;
  return a.mx;
}
function soBFmt(v, measure) {
  if (v === null || v === undefined) return '—';
  return measure === 'count' ? Number(v).toLocaleString('ru-RU') : formatRub(v);
}
function soBPctOk(measure) {
  return measure === 'sum' || measure === 'count';
}
function renderSoBuilder() {
  soBSavedRefresh();
  soBRenderFilterButtons();
  const wrap = document.getElementById('soBuilderTable');
  if (!wrap) return;
  const d1 = document.getElementById('soBRow1').value;
  const d2 = document.getElementById('soBRow2').value;
  const dc = document.getElementById('soBCol').value;
  const measure = document.getElementById('soBMeasure').value;
  const sortMode = (document.getElementById('soBSortMode') || {}).value || 'name';
  if (d1 === 'none' && d2 === 'none' && dc === 'none') {
    wrap.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);font-size:13px;">Выберите хотя бы одну группировку (строки или столбцы)</div>';
    return;
  }
  const data = soBVisibleRows();
  if (!data.length) {
    wrap.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);font-size:13px;">Нет данных по выбранным условиям</div>';
    return;
  }
  const cells = {};          // rk|cv -> agg
  const rowKeys = new Map(); // rk -> {v1,v2}
  const g1Agg = {};          // v1 -> agg (все строки группы)
  const g2Agg = {};          // v1||v2 -> agg
  const colAgg = {};         // cv -> agg
  const g1ColAgg = {};       // v1 -> { cv: agg }
  let grandAgg = null;
  const colKeys = new Set();
  data.forEach(r => {
    const v1 = d1 !== 'none' ? soBDimValue(r, d1) : '';
    const v2 = d2 !== 'none' ? soBDimValue(r, d2) : '';
    const cv = dc !== 'none' ? soBDimValue(r, dc) : '';
    const rk = v1 + '||' + v2;
    if (!rowKeys.has(rk)) rowKeys.set(rk, { v1, v2 });
    if (cv) colKeys.add(cv);
    cells[rk + '|' + cv] = soBAggAdd(cells[rk + '|' + cv], r.amount);
    if (v1) {
      g1Agg[v1] = soBAggAdd(g1Agg[v1], r.amount);
      if (!g1ColAgg[v1]) g1ColAgg[v1] = {};
      g1ColAgg[v1][cv] = soBAggAdd(g1ColAgg[v1][cv], r.amount);
    }
    if (v1) g2Agg[rk] = soBAggAdd(g2Agg[rk], r.amount);
    if (cv) colAgg[cv] = soBAggAdd(colAgg[cv], r.amount);
    grandAgg = soBAggAdd(grandAgg, r.amount);
  });
  const grandVal = soBAggVal(grandAgg, measure);
  const colVals = dc !== 'none' ? soBSortValues(dc, [...colKeys]) : [''];
  const dimSortKey = dim => (dim === 'month' || dim === 'quarter') ? 'name' : (sortMode === 'total' ? 'total' : 'name');
  const sortVals = (dim, vals, totals) => {
    if (dim === 'none') return vals;
    if (sortMode === 'total' && totals) {
      return vals.slice().sort((a, b) => (totals[b] === undefined ? -1 : (totals[b] === null ? -1 : totals[b])) - (totals[a] === undefined ? -1 : (totals[a] === null ? -1 : totals[a])));
    }
    return soBSortValues(dim === 'none' ? 'name' : dim, vals);
  };
  let g1Vals;
  if (d1 !== 'none') {
    const totals = {};
    Object.keys(g1Agg).forEach(v => totals[v] = soBAggVal(g1Agg[v], measure));
    g1Vals = sortVals(d1, Object.keys(g1Agg), totals);
  } else if (d2 !== 'none') {
    const totals = {};
    Object.keys(g2Agg).forEach(rk => totals[rowKeys.get(rk).v2] = soBAggVal(g2Agg[rk], measure));
    g1Vals = [sortVals(d2, Object.keys(g2Agg).map(rk => rowKeys.get(rk).v2), totals)];
  } else {
    g1Vals = [''];
  }
  const headName = [d1, d2].filter(x => x !== 'none').map(soBDimName).join(' / ') || soBDimName(dc) || 'Отчёт';
  const showPct = soBPctOk(measure);
  const yoyOn = !!(document.getElementById('soBYoy') || {}).checked;
  const colIsYear = dc === 'year';
  const rowIsYear = dc === 'none' && (d1 === 'year' || d2 === 'year');
  const deltaMode = yoyOn ? (colIsYear ? 'col' : (rowIsYear ? 'row' : null)) : null;
  const deltaCount = deltaMode === 'col' ? Math.max(0, colVals.length - 1) : 0;
  const dataYearAgg = deltaMode === 'row' ? {} : null;
  if (deltaMode === 'row') {
    data.forEach(r => {
      const y = soBDimValue(r, 'year');
      dataYearAgg[y] = soBAggAdd(dataYearAgg[y], r.amount);
    });
  }
  const yvList = dataYearAgg ? soBSortValues('year', Object.keys(dataYearAgg)) : [];
  const prevYearOf = {};
  for (let i = 1; i < yvList.length; i++) prevYearOf[yvList[i]] = yvList[i - 1];
  const yoyPct = (curAgg, prevAgg) => {
    const cur = soBAggVal(curAgg, measure);
    const prev = soBAggVal(prevAgg, measure);
    if (cur === null || prev === null || prev === 0) return null;
    return (cur - prev) / Math.abs(prev) * 100;
  };
  const deltaTd = pct => {
    if (pct === null) return '<td class="num" style="color:var(--text-muted);">—</td>';
    const s = (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + '%';
    const color = pct > 0 ? 'var(--success)' : pct < 0 ? 'var(--error)' : 'var(--text-muted)';
    return '<td class="num" style="color:' + color + ';">' + s + '</td>';
  };
  let html = '<table style="min-width:100%;"><thead><tr><th style="text-align:left;">' + escapeHtml(headName) + '</th>'
    + (dc !== 'none' ? colVals.map((c, i) => '<th>' + escapeHtml(c) + '</th>' + (deltaMode === 'col' && i > 0 ? '<th style="color:var(--text-muted);">Δ ' + escapeHtml(c) + '/' + escapeHtml(colVals[i - 1]) + '</th>' : '')).join('') : '')
    + '<th>Итого</th>' + (deltaMode === 'row' ? '<th style="color:var(--text-muted);">Δ к пред. году</th>' : '')
    + (showPct ? '<th>% от общего</th>' : '') + '</tr></thead><tbody>';
  if (yoyOn && !deltaMode) {
    html = '<div style="margin:0 0 10px;color:var(--text-muted);font-size:12px;">Δ год к году доступна, когда по оси «Столбцы» выбран «Год» либо «Год» выбран в строках.</div>' + html;
  }
  const cellTd = (agg, isBold) => {
    const val = soBAggVal(agg, measure);
    const cls = 'num' + (isBold ? '" style="font-weight:700;' : '');
    return '<td class="' + cls + '">' + soBFmt(val, measure) + '</td>';
  };
  const pctTd = val => {
    if (!showPct) return '';
    if (val === null || !grandVal) return '<td class="num" style="color:var(--text-muted);">—</td>';
    return '<td class="num">' + (val / grandVal * 100).toLocaleString('ru-RU', { maximumFractionDigits:1 }) + '%</td>';
  };
  const renderRow = (label, aggForCells, aggTotal, isGroupTotal, prevTotalAgg) => {
    const tds = [];
    colVals.forEach((c, i) => {
      tds.push(cellTd(aggForCells ? aggForCells[c] : null, isGroupTotal));
      if (deltaMode === 'col' && i > 0) tds.push(deltaTd(yoyPct(aggForCells ? aggForCells[c] : null, aggForCells ? aggForCells[colVals[i - 1]] : null)));
    });
    const tot = soBAggVal(aggTotal, measure);
    const rowStyle = isGroupTotal ? 'font-weight:700;background:#f8fafc;' : '';
    return '<tr' + (isGroupTotal ? ' style="' + rowStyle + '"' : '') + '><td style="text-align:left;' + (isGroupTotal ? 'font-weight:700;' : '') + '">' + escapeHtml(label) + '</td>'
      + tds.join('') + '<td class="num" style="font-weight:700;">' + soBFmt(tot, measure) + '</td>'
      + (deltaMode === 'row' ? deltaTd(yoyPct(aggTotal, prevTotalAgg)) : '')
      + pctTd(tot) + '</tr>';
  };
  if (d1 !== 'none') {
    g1Vals.forEach(v1 => {
      const rowsMap = {};
      [...rowKeys.values()].filter(x => x.v1 === v1).forEach(x => rowsMap[x.v2] = true);
      let v2Vals = Object.keys(rowsMap);
      if (d2 !== 'none') {
        const totals = {};
        v2Vals.forEach(v2 => totals[v2] = soBAggVal(g2Agg[v1 + '||' + v2], measure));
        v2Vals = sortVals(d2, v2Vals, totals);
        html += '<tr><td colspan="' + (colVals.length + 1 + deltaCount + (deltaMode === 'row' ? 1 : 0) + (showPct ? 1 : 0)) + '" style="text-align:left;font-weight:700;background:#f8fafc;">' + escapeHtml(v1) + '</td></tr>';
        const prevV1 = deltaMode === 'row' ? prevYearOf[v1] : undefined;
        v2Vals.forEach(v2 => {
          const rk = v1 + '||' + v2;
          const aggForCells = {};
          colVals.forEach(c => aggForCells[c] = cells[rk + '|' + c] || null);
          html += renderRow(v2 || '—', aggForCells, g2Agg[rk], false, deltaMode === 'row' && prevV1 !== undefined ? g2Agg[prevV1 + '||' + v2] : null);
        });
        const gCells = {};
        colVals.forEach(c => gCells[c] = (g1ColAgg[v1] && g1ColAgg[v1][c]) || null);
        html += renderRow('Итого: ' + v1, gCells, g1Agg[v1], true, deltaMode === 'row' && prevV1 !== undefined ? g1Agg[prevV1] : null);
      } else {
        const aggForCells = {};
        colVals.forEach(c => aggForCells[c] = cells[v1 + '|||' + c] || null);
        html += renderRow(v1, aggForCells, g1Agg[v1], false, deltaMode === 'row' && prevYearOf[v1] !== undefined ? g1Agg[prevYearOf[v1]] : null);
      }
    });
  } else {
    const v2Vals = g1Vals[0];
    v2Vals.forEach(v2 => {
      const rk = '||' + v2;
      const aggForCells = {};
      colVals.forEach(c => aggForCells[c] = cells[rk + '|' + c] || null);
      html += renderRow(v2 || '—', aggForCells, g2Agg[rk], false, deltaMode === 'row' && d2 === 'year' && prevYearOf[v2] !== undefined ? g2Agg['||' + prevYearOf[v2]] : null);
    });
  }
  let grandTds = colVals.map(c => cellTd(colAgg[c] || null, true)).join('');
  if (deltaMode === 'col') {
    grandTds = '';
    colVals.forEach((c, i) => {
      grandTds += cellTd(colAgg[c] || null, true);
      if (i > 0) grandTds += deltaTd(yoyPct(colAgg[c] || null, colAgg[colVals[i - 1]] || null));
    });
  }
  let grandPrev = null;
  if (deltaMode === 'row') {
    const lastY = yvList.length ? yvList[yvList.length - 1] : null;
    const prevY = lastY !== null ? prevYearOf[lastY] : undefined;
    grandPrev = prevY !== undefined && dataYearAgg[prevY] ? dataYearAgg[prevY] : null;
  }
  html += '<tr style="font-weight:700;background:#f8fafc;"><td style="text-align:left;">ОБЩИЙ ИТОГ</td>'
    + grandTds
    + '<td class="num" style="font-weight:700;">' + soBFmt(grandVal, measure) + '</td>'
    + (deltaMode === 'row' ? deltaTd(yoyPct(grandAgg, grandPrev)) : '')
    + (showPct ? '<td class="num">100%</td>' : '') + '</tr></tbody></table>';
  wrap.innerHTML = html;
}
function sdsTableToAoa(table) {
  const aoa = [];
  const grid = {};
  let maxC = 0, r = 0;
  table.querySelectorAll('tr').forEach(tr => {
    const row = []; let c = 0;
    tr.querySelectorAll('th,td').forEach(td => {
      while (grid[r + '_' + c]) c++;
      const rs = td.rowSpan || 1, cs = td.colSpan || 1;
      const hasCtl = !!td.querySelector('button,.btn,input,svg');
      const txt = td.textContent.trim().replace(/\u00a0/g, ' ');
      let val = hasCtl ? '' : txt;
      if (!hasCtl && /^-?\d+(\.\d+)?$/.test(txt.replace(/\s/g, ''))) val = Number(txt.replace(/\s/g, '').replace(',', '.'));
      for (let i = 0; i < rs; i++) for (let jj = 0; jj < cs; jj++) {
        grid[(r + i) + '_' + (c + jj)] = true;
        if (i === 0 && jj === 0) row[c] = val; else if (row[c + jj] === undefined) row[c + jj] = '';
      }
      c += cs;
    });
    if (row.length > maxC) maxC = row.length;
    aoa.push(row);
    r++;
  });
  aoa.forEach(rw => { for (let k = 0; k < maxC; k++) if (rw[k] === undefined) rw[k] = ''; });
  return aoa;
}

async function exportSoBuilder() {
  const wrap = document.getElementById('soBuilderTable');
  if (!wrap || !wrap.querySelector('table')) { uiAlert('Сначала постройте отчёт'); return; }
  if (typeof XLSX === 'undefined') { try { await window.ensureXLSX(); } catch (eX) { uiAlert('Библиотека Excel не загрузилась'); return; } }
  const table = wrap.querySelector('table');
  const aoa = [];
  table.querySelectorAll('tr').forEach(tr => {
    const row = [];
    tr.querySelectorAll('th,td').forEach(td => {
      const txt = td.textContent.trim().replace(/\u00a0/g, ' ');
      const n = txt.replace(/\s/g, '').replace(',', '.');
      row.push(txt.match(/^-?\d+(\.\d+)?$/) ? Number(n) : txt);
    });
    aoa.push(row);
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Отчёт');
  const safeName = (soBCurrentName || '').replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_');
  XLSX.writeFile(wb, 'so_builder' + (safeName ? '_' + safeName : '') + '.xlsx');
}
/* ==== Сохраняемые конфигурации отчётов конструктора ==== */
const SO_B_SAVED_KEY = 'sds_so_builder_saved_v1';
let soBCurrentName = '';
const SO_B_DIM_KEYS = ['none','region','department','distributor','year','month','quarter'];
function soBSavedAll() {
  try { return JSON.parse(localStorage.getItem(SO_B_SAVED_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function soBSavedStore(obj) {
  try { localStorage.setItem(SO_B_SAVED_KEY, JSON.stringify(obj)); } catch (e) { uiAlert('Не удалось сохранить: хранилище браузера недоступно'); }
}
function soBSavedRefresh(sel) {
  const el = document.getElementById('soBSaved');
  if (!el) return;
  const all = soBSavedAll();
  const names = Object.keys(all).sort((a, b) => a.localeCompare(b, 'ru'));
  const cur = sel !== undefined ? sel : el.value;
  el.innerHTML = '<option value="">— сохранённые отчёты —</option>' +
    names.map(n => '<option value="' + escapeHtml(n) + '"' + (n === cur ? ' selected' : '') + '>' + escapeHtml(n) + '</option>').join('');
}
function soBSavedConfig() {
  const read = (id, keys) => {
    const v = (document.getElementById(id) || {}).value;
    return keys.includes(v) ? v : keys[0];
  };
  const filters = {};
  Object.keys(soBFilters).forEach(k => {
    const f = soBFilters[k];
    if (f && f.size) filters[k] = [...f];
  });
  return {
    rows1: read('soBRow1', SO_B_DIM_KEYS),
    rows2: read('soBRow2', SO_B_DIM_KEYS),
    col: read('soBCol', SO_B_DIM_KEYS),
    measure: read('soBMeasure', ['sum','count','avg','min','max']),
    sort: read('soBSortMode', ['name','total']),
    yoy: !!(document.getElementById('soBYoy') || {}).checked,
    filters: filters,
    search: String(soBSearch || '')
  };
}
async function soBSavedSave() {
  const name = (await uiPrompt('Название отчёта:', soBCurrentName || '') || '').trim();
  if (!name) return;
  const all = soBSavedAll();
  all[name] = soBSavedConfig();
  soBSavedStore(all);
  soBCurrentName = name;
  soBSavedRefresh(name);
}
function soBSavedApply() {
  const el = document.getElementById('soBSaved');
  const name = el ? el.value : '';
  if (!name) return;
  const cfg = soBSavedAll()[name];
  if (!cfg) { soBSavedRefresh(); return; }
  const set = (id, v) => { const e2 = document.getElementById(id); if (e2) e2.value = v; };
  set('soBRow1', cfg.rows1 || 'none');
  set('soBRow2', cfg.rows2 || 'none');
  set('soBCol', cfg.col || 'none');
  set('soBMeasure', cfg.measure || 'sum');
  set('soBSortMode', cfg.sort || 'name');
  const yoy = document.getElementById('soBYoy'); if (yoy) yoy.checked = !!cfg.yoy;
  soBFilters = {};
  Object.keys(cfg.filters || {}).forEach(k => {
    if (!SO_B_DIM_KEYS.includes(k)) return;
    const arr = cfg.filters[k];
    if (Array.isArray(arr) && arr.length) soBFilters[k] = new Set(arr.map(v => String(v)));
  });
  soBSearch = String(cfg.search || '');
  const inp = document.getElementById('soBSearch');
  if (inp) inp.value = soBSearch;
  soBClosePanels();
  soBCurrentName = name;
  renderSoBuilder();
}
async function soBSavedDelete() {
  const el = document.getElementById('soBSaved');
  const name = el ? el.value : '';
  if (!name) { uiAlert('Выберите сохранённый отчёт для удаления.'); return; }
  if (!(await uiConfirm('Удалить сохранённый отчёт «' + name + '»?'))) return;
  const all = soBSavedAll();
  delete all[name];
  soBSavedStore(all);
  if (soBCurrentName === name) soBCurrentName = '';
  soBSavedRefresh();
}
document.addEventListener('click', e => {
  if (soBOpenPanel !== null && !e.target.closest('.so-bf-wrap')) soBClosePanels();
});



