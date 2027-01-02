/* ================= ПЛАН-ФАКТ ================= */
function pfEsc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
var SDS_PF_MONTHS = ['ЯНВ','ФЕВ','МАР','АПР','МАЙ','ИЮН','ИЮЛ','АВГ','СЕН','ОКТ','НОЯ','ДЕК'];
var SDS_MONTH_RU = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
function pfFmt(v) { return (Math.round(Number(v) || 0)).toLocaleString('ru-RU'); }
function pfKey(d, r) { return String(d || '').trim().toUpperCase() + '|' + String(r || '').trim().toUpperCase(); }
function pfAllowed() { if (state && state.role === 'kam_etm') return ['ЭТМ']; if (state && state.role === 'kam_rs') return ['РС']; return null; }
function pfCanEdit() { return !!(state && ['admin','rp','kam','kam_etm','kam_rs'].indexOf(state.role) !== -1); }
function pfPctCls(pc) { return pc >= 100 ? 'pf-ok' : (pc >= 80 ? 'pf-warn' : 'pf-bad'); }
(function injectPfStyle() {
  if (document.getElementById('sdsPfStyle')) return;
  var st = document.createElement('style'); st.id = 'sdsPfStyle';
  st.textContent = '.sds-pf{width:100%;border-collapse:collapse;font-size:13px;}'
    + '.sds-pf th,.sds-pf td{border:1px solid #d8e2d0;padding:6px 8px;text-align:center;white-space:nowrap;}'
    + '.sds-pf th{background:#eef4e8;font-weight:600;font-size:12px;position:sticky;top:0;z-index:1;}'
    + '.sds-pf .pf-lab{text-align:left;font-weight:600;}'
    + '.sds-pf .pf-num{text-align:right;font-variant-numeric:tabular-nums;}'
    + '.sds-pf .pf-plan td{background:#f6faf2;}'
    + '.sds-pf .pf-pct td{background:#fbfdf9;font-size:12px;}'
    + '.sds-pf .pf-ok{color:#1a7f37;font-weight:700;}'
    + '.sds-pf .pf-warn{color:#9a6700;font-weight:700;}'
    + '.sds-pf .pf-bad{color:#c62828;font-weight:700;}'
    + '.sds-pf .pf-dash{color:#999;}'
    + '.sds-pf .sds-pf-total td{background:#f0f5ec;font-weight:600;}'
    + '.pf-editor-grid{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;}'
    + '.pf-editor-grid label{font-size:11px;display:flex;flex-direction:column;gap:2px;}'
    + '.pf-editor-grid input{padding:5px 6px;border:1px solid #c9d8bd;border-radius:6px;width:100%;box-sizing:border-box;}'
    + '.pf-note{font-size:12px;color:#667;}'
    + '.sds-pf-wrap{max-height:60vh;overflow:auto;border:1px solid #d8e2d0;border-radius:8px;}'
    + '.sds-pf .pf-c1,.sds-pf .pf-c2,.sds-pf .pf-c3{position:sticky;background:#f6faf2;z-index:2;}'
    + '.sds-pf .pf-c1{left:0;min-width:80px;max-width:96px;}'
    + '.sds-pf .pf-c2{left:96px;min-width:180px;text-align:left;}'
    + '.sds-pf .pf-c3{left:276px;min-width:56px;font-weight:600;}'
    + '.sds-pf th.pf-c1,.sds-pf th.pf-c2,.sds-pf th.pf-c3{background:#eef4e8;z-index:3;}'
    + '.sds-pf .pf-act{position:sticky;left:920px;z-index:2;background:#f6faf2;min-width:96px;}'
    + '.sds-pf .pf-in{width:100px;padding:4px 6px;border:1px solid #7ba05b;border-radius:6px;text-align:right;font-variant-numeric:tabular-nums;box-sizing:border-box;}'
    + '.sds-pf .pf-act .pf-mini{display:block;margin:2px 0;padding:3px 8px;border:1px solid #c9d8bd;border-radius:6px;background:#fff;cursor:pointer;font-size:11px;white-space:nowrap;}'
    + '.sds-pf .pf-act .pf-mini:hover{background:#eef4e8;}'
    + '.sds-pf td.pf-edcell{padding:3px;}';
  document.head.appendChild(st);
})();

function pfAggFact(year) {
  var a = {};
  selloutCache.forEach(function (x) {
    if (Number(x.year) !== year) return;
    if (!selloutVisible(x)) return; // ролевой доступ: РП — свои регионы/отделы, КАМ — свой дистрибутор
    if (!msfMatch('pfDist', x.distributor)) return;
    if (!msfMatch('pfRegion', x.region)) return;
    var k = pfKey(x.distributor, x.region);
    if (k === '|') return;
    if (!a[k]) a[k] = { dist: String(x.distributor || '').trim(), region: String(x.region || '').trim(), m: {} };
    var mo = Number(x.month) || 0;
    if (mo >= 1 && mo <= 12) a[k].m[mo] = (a[k].m[mo] || 0) + (Number(x.amount) || 0);
  });
  return a;
}
function pfPrevFactYear(curY) {
  var p = 0;
  selloutCache.forEach(function (x) { var y = Number(x.year) || 0; if (y && y < curY && y > p) p = y; });
  return p;
}
function pfResetFilters() {
  msfState.pfDist = new Set(); msfState.pfRegion = new Set();
  renderMsf('pfDist'); renderMsf('pfRegion');
  if (window.renderPlanFact) window.renderPlanFact();
}
function fcResetFilters() {
  msfState.fcDist = new Set(); msfState.fcRegion = new Set(); msfState.fcDept = new Set(); msfState.fcMonth = new Set();
  renderMsf('fcDist'); renderMsf('fcRegion'); renderMsf('fcDept'); renderMsf('fcMonth');
  if (window.renderForecast) window.renderForecast();
}
window.pfResetFilters = pfResetFilters;
window.fcResetFilters = fcResetFilters;

window.renderPlanFact = async function () {
  var box = document.getElementById('soTabPlanfact');
  if (!box) return;
  if (!selloutCache || !selloutCache.length) {
    box.innerHTML = '<div class="section-card"><h3 class="section-title">🎯 План-факт по Sell out</h3><p class="muted">Нет данных Sell out. Загрузите файл на вкладке «Сводка».</p></div>';
    return;
  }
  var plans = [];
  try {
    var r = await apiPost({ action: 'soPlans.get', token: (state && state.token) || '' });
    if (r && r.ok) plans = r.plans || [];
  } catch (e) {}
  var allowed = pfAllowed();
  var maxFactY = selloutCache.reduce(function (mx, x) { var y = Number(x.year) || 0; return y > mx ? y : mx; }, 0);
  var yset = {};
  selloutCache.forEach(function (x) { if (x.year) yset[Number(x.year)] = 1; });
  plans.forEach(function (p) { if (p.year) yset[Number(p.year)] = 1; });
  if (maxFactY) yset[maxFactY + 1] = 1;
  if (!Object.keys(yset).length) yset[new Date().getFullYear() + 1] = 1;
  var yl = Object.keys(yset).map(Number).sort(function (a, b) { return a - b; });
  var curY = (window.__pfYear && yset[window.__pfYear]) ? window.__pfYear : (maxFactY ? maxFactY + 1 : yl[yl.length - 1]);
  window.__pfYear = curY;
  var prevY = pfPrevFactYear(curY);
  var fact = pfAggFact(curY);
  var prev = pfAggFact(prevY);
  var plansMap = {};
  plans.forEach(function (p) { plansMap[pfKey(p.distributor, p.region) + '|' + Number(p.year)] = p.months || []; });
  window.__pfPlansMap = plansMap;
  var gset = {}, groups = [];
  function addG(d, rg) {
    d = String(d || '').trim(); rg = String(rg || '').trim();
    if (!d || !rg) return;
    if (allowed && allowed.indexOf(d.toUpperCase()) === -1) return;
    var k = pfKey(d, rg);
    if (gset[k]) return; gset[k] = 1;
    groups.push({ dist: d, region: rg, key: k });
  }
  Object.keys(fact).forEach(function (k) { addG(fact[k].dist, fact[k].region); });
  Object.keys(prev).forEach(function (k) { addG(prev[k].dist, prev[k].region); });
  plans.forEach(function (p) { if (Number(p.year) === curY) addG(p.distributor, p.region); });
  groups = groups.filter(function (g) { return msfMatch('pfDist', g.dist) && msfMatch('pfRegion', g.region); });
  groups.sort(function (a, b) { return a.dist.localeCompare(b.dist, 'ru') || a.region.localeCompare(b.region, 'ru'); });
  var ysel = '<select id="pfYearSel" onchange="window.__pfYear=Number(this.value);window.renderPlanFact();" style="padding:5px 8px;border:1px solid #c9d8bd;border-radius:8px;">';
  yl.forEach(function (y) { ysel += '<option value="' + y + '"' + (y === curY ? ' selected' : '') + '>' + y + '</option>'; });
  ysel += '</select>';
  var expRows = [];
  var grandP = {}, grandF = {};
  var head = '<table class="sds-pf"><thead><tr><th style="text-align:left;">Дистрибьютор</th><th style="text-align:left;">Регион</th><th></th>';
  for (var i = 0; i < 12; i++) head += '<th>' + SDS_PF_MONTHS[i] + '</th>';
  head += '<th>ИТОГО</th><th></th></tr></thead><tbody>';
  var body = '';
  groups.forEach(function (g) {
    var pm = plansMap[g.key + '|' + curY];
    var auto = prev[g.key] ? prev[g.key].m : null;
    var f = fact[g.key] ? fact[g.key].m : null;
    var planV = [], factV = [];
    var totP = 0, hasP = false, totF = 0, hasF = false;
    for (var m = 1; m <= 12; m++) {
      var pv = (pm && Number(pm[m - 1])) ? Number(pm[m - 1]) : (auto && auto[m] != null ? auto[m] : null);
      var fv = (f && f[m] != null) ? f[m] : null;
      planV.push(pv); factV.push(fv);
      if (pv != null) { hasP = true; totP += pv; grandP[m] = (grandP[m] || 0) + pv; }
      if (fv != null) { hasF = true; totF += fv; grandF[m] = (grandF[m] || 0) + fv; }
    }
    function row3(label, vals, tot, cls) {
      var h = '<tr class="' + cls + '">';
      if (label === 'ПЛАН') h += '<td class="pf-lab" rowspan="3">' + pfEsc(g.dist) + '</td><td class="pf-lab" rowspan="3">' + pfEsc(g.region) + '</td>';
      h += '<td class="pf-lab">' + label + '</td>';
      var editing = label === 'ПЛАН' && window.__pfEdit === g.key;
      if (editing) {
        for (var ei = 0; ei < 12; ei++) {
          var vv = vals[ei];
          h += '<td class="pf-num"><input type="text" inputmode="decimal" class="pf-in" data-m="' + (ei + 1) + '" value="' + (vv != null && !isNaN(vv) ? String(vv) : '') + '" style="width:92%;min-width:72px;text-align:right;padding:3px 6px;"></td>';
        }
      } else {
        vals.forEach(function (v) { h += (v == null || isNaN(v)) ? '<td class="pf-dash">—</td>' : '<td class="pf-num">' + pfFmt(v) + '</td>'; });
      }
      h += (tot == null) ? '<td class="pf-dash">—</td>' : '<td class="pf-num" style="font-weight:600;">' + pfFmt(tot) + '</td>';
      if (label === 'ПЛАН') {
        if (editing) {
          h += '<td rowspan="3" style="min-width:118px;">' + (pfCanEdit() ? '<div style="display:flex;flex-direction:column;gap:4px;align-items:stretch;">'
            + '<button class="btn btn-primary btn-sm" data-pfact="save" title="Сохранить план">💾 Сохранить</button>'
            + '<button class="btn btn-outline btn-sm" data-pfact="fill" title="Заполнить из факта ' + (prevY || '') + ' г.">⧉ Из факта</button>'
            + (pm ? '<button class="btn btn-danger btn-sm" data-pfact="del" title="Удалить план — вернётся авто-план">🗑 Удалить</button>' : '')
            + '<button class="btn btn-outline btn-sm" data-pfact="close" title="Отмена">✕ Отмена</button></div>' : '') + '</td>';
        } else {
          h += '<td rowspan="3">' + (pfCanEdit() ? '<button class="btn btn-outline btn-sm" data-pfk="' + pfEsc(g.key) + '">✎ План</button>' : '') + '</td>';
        }
      }
      h += '</tr>';
      return h;
    }
    var h3 = '<tr class="pf-pct"><td class="pf-lab">%</td>';
    for (var m2 = 1; m2 <= 12; m2++) {
      var pv2 = planV[m2 - 1], fv2 = factV[m2 - 1];
      var pc = (pv2 && fv2 != null) ? Math.round(fv2 / pv2 * 100) : null;
      h3 += pc == null ? '<td class="pf-dash">—</td>' : '<td class="' + pfPctCls(pc) + '">' + pc + '%</td>';
    }
    h3 += (hasP && hasF && totP) ? '<td class="' + pfPctCls(Math.round(totF / totP * 100)) + '">' + Math.round(totF / totP * 100) + '%</td>' : '<td class="pf-dash">—</td>';
    h3 += '</tr>';
    body += row3('ПЛАН', planV, hasP ? totP : null, 'pf-plan') + row3('ФАКТ', factV, hasF ? totF : null, 'pf-fact') + h3;
    for (var m3 = 1; m3 <= 12; m3++) {
      if (planV[m3 - 1] != null) expRows.push({ d: g.dist, r: g.region, line: 'План', mi: m3, v: planV[m3 - 1] });
      if (factV[m3 - 1] != null) expRows.push({ d: g.dist, r: g.region, line: 'Факт', mi: m3, v: factV[m3 - 1] });
    }
  });
  var totRow = '';
  if (groups.length) {
    var tp = 0, tf = 0;
    totRow = '<tr class="sds-pf-total"><td class="pf-lab" colspan="3">ИТОГО по фильтру</td>';
    for (var m4 = 1; m4 <= 12; m4++) {
      var p4 = grandP[m4] || 0, f4 = grandF[m4] || 0; tp += p4; tf += f4;
      var pc4 = p4 ? Math.round(f4 / p4 * 100) : null;
      totRow += '<td class="pf-num">' + pfFmt(p4) + ' / ' + pfFmt(f4) + (pc4 != null ? ' <span class="' + pfPctCls(pc4) + '">' + pc4 + '%</span>' : '') + '</td>';
    }
    var pcT = tp ? Math.round(tf / tp * 100) : null;
    totRow += '<td class="pf-num">' + pfFmt(tp) + ' / ' + pfFmt(tf) + (pcT != null ? ' <span class="' + pfPctCls(pcT) + '">' + pcT + '%</span>' : '') + '</td><td></td></tr>';
  }
  var noRows = !groups.length ? '<p class="muted">Нет строк по фильтрам.</p>' : '';
  box.innerHTML = '<div class="section-card" style="margin-top:16px;">'
    + '<h3 class="section-title">🎯 План-факт по Sell out</h3>'
    + '<div class="crm-filters" style="margin-bottom:10px;align-items:center;gap:8px;">'
    + '<div class="msf" data-msf="pfDist"></div><div class="msf" data-msf="pfRegion"></div>'
    + '<label style="white-space:nowrap;font-size:13px;">Год: ' + ysel + '</label>'
    + '<button class="btn btn-outline btn-sm" onclick="exportPlanFact()">⬇️ Скачать XLSX</button>' + '<button class="btn btn-outline btn-sm" onclick="pfResetFilters()">✕ Сбросить</button>'
    + '</div>'
    + '<p class="pf-note" style="margin:0 0 8px;">Три строки на пару «дистрибьютор — регион»: ПЛАН (без ручных правок = факт ' + (prevY || '—') + ' г.), ФАКТ (автоматически из Sell out за ' + curY + ' г.), % выполнения.</p>'
    + noRows
    + '<div class="table-scroll-outer"><div class="table-scroll-top" id="pfScrollTop"><div></div></div><div class="table-scroll-inner" id="pfScrollInner" style="max-height:62vh;overflow:auto;">' + head + body + totRow + '</tbody></table></div></div>'
    + '<div id="pfMsg" class="pf-note"></div>'
    + '</div>';
  renderMsf('pfDist'); renderMsf('pfRegion');
  sdsPfSyncScroll();
  window.__pfExport = { year: curY, rows: expRows };
};

function sdsPfSyncScroll() {
  var inner = document.getElementById('pfScrollInner'), top = document.getElementById('pfScrollTop');
  if (!inner || !top) return;
  var ti = top.firstElementChild, t = inner.querySelector('table');
  if (t && ti) ti.style.width = t.scrollWidth + 'px';
  inner.onscroll = function () { top.scrollLeft = inner.scrollLeft; };
  top.onscroll = function () { inner.scrollLeft = top.scrollLeft; };
}
function sdsPfMsg(t) { var m = document.getElementById('pfMsg'); if (m) m.textContent = t; }
document.addEventListener('click', function (e) {
  var t = e.target;
  if (!t || !t.closest) return;
  var b = t.closest('[data-pfk]');
  if (b) {
    e.preventDefault();
    window.__pfEdit = b.getAttribute('data-pfk');
    sdsPfMsg('Редактируйте цифры прямо в строке ПЛАН. Кнопки 💾 ⧉ 🗑 ✕ — в колонке справа.');
    if (window.renderPlanFact) window.renderPlanFact();
    return;
  }
  var a = t.closest('[data-pfact]');
  if (!a) return;
  e.preventDefault();
  var act = a.getAttribute('data-pfact');
  var E = window.__pfEdit ? window.__pfEdit.split('|') : null;
  if (act === 'close' || !E) { window.__pfEdit = null; if (window.renderPlanFact) window.renderPlanFact(); return; }
  var EK = window.__pfEdit, dist = E[0] || '', reg = E.slice(1).join('|') || '';
  var curY2 = Number(window.__pfYear) || 0;
  if (act === 'fill') {
    var prevY2 = pfPrevFactYear(curY2);
    var src = pfAggFact(prevY2)[EK];
    document.querySelectorAll('#soTabPlanfact .pf-in').forEach(function (inp) {
      var m = Number(inp.getAttribute('data-m'));
      inp.value = (src && src[m] != null) ? Math.round(src[m]) : '';
    });
    return;
  }
  if (act === 'save') {
    var months = [];
    document.querySelectorAll('#soTabPlanfact .pf-in').forEach(function (inp) {
      var raw = String(inp.value || '').trim().replace(',', '.');
      var n = raw === '' ? 0 : Number(raw);
      months.push(isNaN(n) ? 0 : n);
    });
    sdsPfMsg('Сохранение…');
    apiPost({ action: 'soPlans.save', token: (state && state.token) || '', distributor: dist, region: reg, year: curY2, months: months })
      .then(function (r) {
        if (r && r.ok) { window.__pfEdit = null; sdsPfMsg('План сохранён.'); window.renderPlanFact(); }
        else sdsPfMsg('Ошибка: ' + ((r && r.error) || 'неизвестная'));
      })
      .catch(function (er) { sdsPfMsg('Ошибка: ' + (er && er.message ? er.message : er)); });
    return;
  }
  if (act === 'del') {
    apiPost({ action: 'soPlans.delete', token: (state && state.token) || '', distributor: dist, region: reg, year: curY2 })
      .then(function (r) {
        if (r && r.ok) { window.__pfEdit = null; sdsPfMsg('План удалён — вернулся авто-план.'); window.renderPlanFact(); }
        else sdsPfMsg('Ошибка: ' + ((r && r.error) || 'неизвестная'));
      })
      .catch(function (er) { sdsPfMsg('Ошибка: ' + (er && er.message ? er.message : er)); });
  }
});

window.exportPlanFact = async function () {
  const wrap = document.getElementById('soTabPlanfact');
  const table = wrap && wrap.querySelector('table');
  if (!table) { uiAlert('Откройте вкладку «План-факт» — таблица ещё не построена'); return; }
  if (typeof XLSX === 'undefined') { try { await window.ensureXLSX(); } catch (eX) { uiAlert('Библиотека Excel не загрузилась'); return; } }
  const wb = XLSX.utils.book_new();
  const X = window.__pfExport || {};
  const aoa = [['План-факт по Sell out' + (X.year ? ' — ' + X.year + ' г.' : '')]];
  const rows = X.rows || [];
  if (rows.length) {
    const pairs = [];
    const map = {};
    rows.forEach(rw => {
      const k = rw.d + '||' + rw.r;
      if (!map[k]) { map[k] = { d: rw.d, r: rw.r }; pairs.push(map[k]); }
      const g = map[k];
      if (!g[rw.line]) g[rw.line] = {};
      if (g[rw.line][rw.mi] == null) g[rw.line][rw.mi] = rw.v;
    });
    const head = ['Дистрибьютор', 'Регион'];
    for (let m = 1; m <= 12; m++) {
      head.push(MONTH_NAMES_RU[m - 1] + ' — план');
      head.push(MONTH_NAMES_RU[m - 1] + ' — факт');
      head.push(MONTH_NAMES_RU[m - 1] + ', %');
    }
    head.push('Год — план', 'Год — факт', 'Год, %');
    aoa.push(head);
    const totP = {}, totF = {};
    pairs.forEach(g => {
      const row = [g.d, g.r];
      let sP = 0, sF = 0;
      const GP = g['План'] || {}, GF = g['Факт'] || {};
      for (let m = 1; m <= 12; m++) {
        const p = (GP[m] != null) ? Math.round(GP[m]) : '';
        const f = (GF[m] != null) ? Math.round(GF[m]) : '';
        const pc = (p !== '' && f !== '' && p !== 0) ? Math.round(f / p * 100) : '';
        row.push(p, f, pc);
        if (p !== '') { totP[m] = (totP[m] || 0) + p; sP += p; }
        if (f !== '') { totF[m] = (totF[m] || 0) + f; sF += f; }
      }
      row.push(sP || '', sF || '', sP ? Math.round(sF / sP * 100) : '');
      aoa.push(row);
    });
    const trow = ['Итого', ''];
    for (let m = 1; m <= 12; m++) {
      trow.push(totP[m] != null ? totP[m] : '', totF[m] != null ? totF[m] : '',
        (totP[m] && totF[m] != null) ? Math.round(totF[m] / totP[m] * 100) : '');
    }
    const tP = Object.keys(totP).reduce(function (a, k) { return a + totP[k]; }, 0);
    const tF = Object.keys(totF).reduce(function (a, k) { return a + totF[k]; }, 0);
    trow.push(tP || '', tF || '', tP ? Math.round(tF / tP * 100) : '');
    aoa.push(trow);
  } else {
    sdsTableToAoa(table).forEach(rw => aoa.push(rw));
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 20 }, { wch: 26 }].concat(
    Array(36).fill({ wch: 13 }).concat([{ wch: 14 }, { wch: 14 }, { wch: 10 }]));
  XLSX.utils.book_append_sheet(wb, ws, 'План-факт');
  XLSX.writeFile(wb, 'План-факт_sellout' + (X.year ? '_' + X.year : '') + '.xlsx');
};

function sdsFcFiltered() {
  return selloutCache.filter(function (x) {
    if (!selloutVisible(x)) return false; // ролевой доступ: РП — свои регионы/отделы, КАМ — свой дистрибутор
    return msfMatch('fcDist', x.distributor) && msfMatch('fcRegion', x.region) && msfMatch('fcDept', x.department);
  });
}
// Фильтр «Месяц» влияет только на отображение (таблицы и графики), не на расчёт модели
function fcMonthsSel() {
  var s = msfState.fcMonth;
  if (!s || !s.size) return null;
  var arr = Array.from(s).map(Number).filter(function (m) { return m >= 1 && m <= 12; });
  arr.sort(function (a, b) { return a - b; });
  return arr.length ? arr : null;
}
function fcMonthList() { return fcMonthsSel() || [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]; }
function sdsFcModel(rows, fy) {
  var raw = [];
  rows.forEach(function (r) {
    var y = Number(r.year), m = Number(r.month), v = Number(r.amount);
    if (y > 0 && y <= fy - 1 && m >= 1 && m <= 12 && v > 0) raw.push({ y: y, m: m, v: v });
  });
  if (!raw.length) return null;
  var byYM = {};
  raw.forEach(function (p) { var k = p.y * 100 + p.m; byYM[k] = (byYM[k] || 0) + p.v; });
  var series = Object.keys(byYM).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return { y: Math.floor(k / 100), m: k % 100, v: byYM[k] }; });
  if (series.length < 6) return null;
  // База — факт последнего отчётного года (fy-1); темп роста — средний по годовым переходам за последние 3 года (fy-1/fy-2, fy-2/fy-3), с гашением x0.5, пределы +/-30%
  var rep = sdsFcRepY(rows, fy), R = 0;
  var yTot = {};
  series.forEach(function (p) { R += (p.y === rep ? p.v : 0); if (p.y >= rep - 2 && p.y <= rep) yTot[p.y] = (yTot[p.y] || 0) + p.v; });
  if (R <= 0) return null;
  var gs = [];
  for (var yy = rep; yy >= rep - 2; yy--) { if (yTot[yy] > 0 && yTot[yy - 1] > 0) gs.push(yTot[yy] / yTot[yy - 1] - 1); }
  var g = 0;
  if (gs.length) g = Math.max(-0.3, Math.min(0.3, (gs.reduce(function (a, b) { return a + b; }, 0) / gs.length) * 0.5));
  // Сезонные индексы по последним 3 годам (среднее по месяцам внутри окна), нормированы на 12
  var w = series.slice(-36);
  var byM = {}, cntM = {}, tw = 0;
  w.forEach(function (p) { byM[p.m] = (byM[p.m] || 0) + p.v; cntM[p.m] = (cntM[p.m] || 0) + 1; tw += p.v; });
  var mw = tw / w.length;
  var season = {}, defVals = [];
  for (var m = 1; m <= 12; m++) {
    if (byM[m] && mw > 0) { season[m] = Math.max(0.4, Math.min(2.0, byM[m] / cntM[m] / mw)); defVals.push(season[m]); }
  }
  var defAvg = defVals.length ? defVals.reduce(function (a, b) { return a + b; }, 0) / defVals.length : 1;
  var ssum = 0;
  for (var m2 = 1; m2 <= 12; m2++) { if (!season[m2]) season[m2] = defAvg; ssum += season[m2]; }
  for (var m3 = 1; m3 <= 12; m3++) season[m3] = season[m3] * 12 / (ssum || 12);
  var out = {};
  for (var m4 = 1; m4 <= 12; m4++) out[m4] = R * (1 + g) / 12 * season[m4];
  return out;
}
/* Темп роста: средний по годовым переходам за последние 3 года (fy-1/fy-2, fy-2/fy-3), с гашением x0.5, пределы +/-30% */
function sdsFcGrowth(rows, fy) {
  var raw = [];
  rows.forEach(function (r) {
    var y = Number(r.year), m = Number(r.month), v = Number(r.amount);
    if (y > 0 && y <= fy - 1 && m >= 1 && m <= 12 && v > 0) raw.push({ y: y, m: m, v: v });
  });
  if (!raw.length) return 0;
  var rep = sdsFcRepY(rows, fy), yTot = {};
  raw.forEach(function (p) { if (p.y >= rep - 2 && p.y <= rep) yTot[p.y] = (yTot[p.y] || 0) + p.v; });
  if (!(yTot[rep] > 0)) return 0;
  var gs = [];
  for (var yy = rep; yy >= rep - 2; yy--) { if (yTot[yy] > 0 && yTot[yy - 1] > 0) gs.push(yTot[yy] / yTot[yy - 1] - 1); }
  if (!gs.length) return 0;
  return Math.max(-0.3, Math.min(0.3, (gs.reduce(function (a, b) { return a + b; }, 0) / gs.length) * 0.5));
}
/* Фолбэк для пар без факта в отчётном году: база — средний годовой объём пары за последние 3 года,
   темп — темп дистрибьютора, профиль месяцев — самой пары, иначе сезонный профиль дистрибьютора, иначе равномерный */
function sdsFcPairBase(rows, fy) {
  var rep = sdsFcRepY(rows, fy), yTot = {};
  rows.forEach(function (r) {
    var y = Number(r.year), m = Number(r.month), v = Number(r.amount);
    if (y > 0 && m >= 1 && m <= 12 && v > 0 && y >= rep - 2 && y <= rep) yTot[y] = (yTot[y] || 0) + v;
  });
  var ys = Object.keys(yTot).map(Number);
  if (!ys.length) return 0;
  return ys.reduce(function (s, y) { return s + yTot[y]; }, 0) / ys.length;
}
function sdsFcPairProfile(rows, fy) {
  var rep = sdsFcRepY(rows, fy), byM = {}, tot = 0;
  rows.forEach(function (r) {
    var y = Number(r.year), m = Number(r.month), v = Number(r.amount);
    if (y > 0 && m >= 1 && m <= 12 && v > 0 && y >= rep - 2 && y <= rep) { byM[m] = (byM[m] || 0) + v; tot += v; }
  });
  if (tot <= 0) return null;
  var out = {};
  for (var m = 1; m <= 12; m++) out[m] = (byM[m] || 0) / tot;
  return out;
}
function sdsFcFallback(rows, fy, refModel, refGrowth) {
  var base = sdsFcPairBase(rows, fy);
  if (base <= 0) return { mod: null, gr: null };
  var g = refGrowth == null ? 0 : refGrowth;
  var prof = sdsFcPairProfile(rows, fy);
  var out = {}, refSum = 0;
  if (refModel) for (var m0 = 1; m0 <= 12; m0++) refSum += refModel[m0] || 0;
  for (var m = 1; m <= 12; m++) {
    if (prof) out[m] = base * (1 + g) * prof[m];
    else if (refModel && refSum > 0) out[m] = base * (1 + g) * (refModel[m] || 0) / refSum;
    else out[m] = base * (1 + g) / 12;
  }
  return { mod: out, gr: g };
}

function sdsFcCardHtmlGoal(title, sp, yearTotal, mk) {
  var t = (yearTotal != null && isFinite(yearTotal)) ? yearTotal * (1 + mk) : null;
  var sg = (sp + 1) * (1 + mk) - 1;
  return '<div style="flex:1;min-width:200px;background:#fff;border:2px dashed #2e7d32;border-radius:12px;padding:14px;text-align:center;">'
    + '<div style="font-size:12px;color:#667;">🎯 ' + title + ' — цель на ' + SDS_FCY + ' год</div>'
    + '<div style="font-size:24px;font-weight:700;margin:4px 0;">' + (t != null ? pfFmt(Math.round(t)) : '—') + '</div>'
    + '<div style="font-size:11px;color:' + (sg > 0.001 ? '#1b7a2e' : (sg < -0.001 ? '#b3261e' : '#889')) + ';">рост: ' + (sg > 0 ? '+' : '') + String((Math.round(sg * 1000) / 10).toFixed(1)).replace('.', ',') + '% к ' + (SDS_FCY - 1) + '</div>'
    + '</div>';
}
function sdsFcCardHtmlGoalTotal(yE, yR, fE, fR, mkE, mkR) {
  var tE = (yE != null && isFinite(yE)) ? yE * (1 + mkE) : null;
  var tR = (yR != null && isFinite(yR)) ? yR * (1 + mkR) : null;
  var t = (tE != null || tR != null) ? (tE || 0) + (tR || 0) : null;
  var fsum = 0, hasF = false;
  for (var m = 1; m <= 12; m++) {
    var v1 = fE && fE[m] ? fE[m] : 0;
    var v2 = fR && fR[m] ? fR[m] : 0;
    if (v1 || v2) hasF = true;
    fsum += v1 + v2;
  }
  var sg = (t != null && hasF && fsum > 0) ? t / fsum - 1 : null;
  return '<div style="flex:1;min-width:200px;background:#fff;border:2px dashed #2e7d32;border-radius:12px;padding:14px;text-align:center;">'
    + '<div style="font-size:12px;color:#667;">🎯 Всего — цель на ' + (window.SDS_FCY || '') + ' год</div>'
    + '<div style="font-size:24px;font-weight:700;margin:4px 0;">' + (t != null ? pfFmt(Math.round(t)) : '—') + '</div>'
    + '<div style="font-size:11px;color:' + (sg != null && sg > 0.001 ? '#1b7a2e' : (sg != null && sg < -0.001 ? '#b3261e' : '#889')) + ';">рост: '
    + (sg == null ? '—' : ((sg > 0 ? '+' : '') + String((Math.round(sg * 1000) / 10).toFixed(1)).replace('.', ',') + '% к ' + ((window.SDS_FCY || 0) - 1)))
    + '</div></div>';
}
function fcGoalControlHtml() {
  var g = window.__fcGoal || { etm: 0, rs: 0 };
  var role = '';
  try { role = (typeof state !== 'undefined' && state && state.role) || ''; } catch (eR) {}
  var canE = (role === 'admin' || role === 'kam_etm');
  var canR = (role === 'admin' || role === 'kam_rs');
  var sE = String(Math.round((Number(g.etm) || 0) * 10) / 10).replace('.', ',');
  var sR = String(Math.round((Number(g.rs) || 0) * 10) / 10).replace('.', ',');
  function field(id, val, can, dist) {
    if (can) return '<input type="number" step="0.1" id="' + id + '" value="' + val + '" style="width:80px;padding:7px;border:1px solid #cfd8c8;border-radius:8px;">'
      + '<button type="button" class="btn btn-primary btn-sm" onclick="fcGoalSave(\'' + dist + '\')">Сохранить</button>';
    return '<input type="number" step="0.1" id="' + id + '" value="' + val + '" disabled style="width:80px;padding:7px;border:1px solid #cfd8c8;border-radius:8px;background:#f1f5f9;color:#889;">';
  }
  var note = 'Меняют администратор и КАМ (по своему дистрибутору).';
  if (role === 'admin') note = 'Вы меняете оба; КАМ — только свой дистрибутор.';
  else if (role === 'kam_etm') note = 'Вы меняете только ЭТМ; РС меняет KAM РС.';
  else if (role === 'kam_rs') note = 'Вы меняете только РС; ЭТМ меняет KAM ЭТМ.';
  return '<div style="min-width:250px;max-width:320px;">'
    + '<div style="font-size:13px;font-weight:600;margin-bottom:6px;">Рост к прогнозу, %</div>'
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;"><span style="font-size:12px;color:#667;">ЭТМ:</span>' + field('fcGoalInputE', sE, canE, 'ЭТМ') + '</div>'
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px;"><span style="font-size:12px;color:#667;">РС:</span>' + field('fcGoalInputR', sR, canR, 'РС') + '</div>'
    + '<div style="font-size:11px;color:#667;margin-top:5px;">Цель = база × (1 + рост). Видят все. ' + note + '</div></div>';
}
window.fcGoalSave = async function (dist) {
  var id = dist === 'ЭТМ' ? 'fcGoalInputE' : 'fcGoalInputR';
  var el = document.getElementById(id);
  if (!el) return;
  var mk = Number(String(el.value).replace(',', '.'));
  if (!isFinite(mk) || mk < -100 || mk > 1000) { uiAlert('Введите рост от −100 до 1000%'); return; }
  try {
    var res = await apiPost({ action: 'soGoal.set', token: localStorage.getItem('sds_token'), dist: dist, markup: mk });
  } catch (e) { uiAlert('Ошибка сохранения'); return; }
  if (!res || !res.ok) { uiAlert((res && res.error) || 'Не удалось сохранить'); return; }
  window.__fcGoal = { etm: Number(res.etm) || 0, rs: Number(res.rs) || 0, loaded: true };
  if (window.renderForecast) window.renderForecast();
};
  // ===== Фиксация прогноза: снимки (fc.get / fc.save) =====
  window.fcSetView = function (val) {
    if (val === 'auto') window.__fcView = { mode: 'auto' };
    else window.__fcView = { mode: 'snap', year: Number(val) };
    if (window.renderForecast) window.renderForecast();
  };
  window.fcFixCurrent = async function () {
    var role = '';
    try { role = (typeof state !== 'undefined' && state && state.role) || ''; } catch (eR) {}
    if (role !== 'admin' && role !== 'kam_etm' && role !== 'kam_rs') { uiAlert('Фиксация доступна администратору и КАМ'); return; }
    var live = window.__fcLive;
    if (!live) { uiAlert('Прогноз ещё не построен — откройте вкладку «Прогноз»'); return; }
    var fyV = Number(live.fy) || (new Date()).getFullYear();
    // Фиксация всегда по полному объёму, доступному по роли (без фильтров интерфейса)
    var baseRows = (selloutCache || []).filter(function (x) { return selloutVisible(x); });
    var liveFull = null;
    try { liveFull = sdsFcComputeAll(baseRows, fyV); } catch (eL) { liveFull = null; }
    if (!liveFull) { uiAlert('Не удалось пересчитать прогноз для фиксации'); return; }
    var dists = role === 'admin' ? ['ЭТМ', 'РС'] : [role === 'kam_etm' ? 'ЭТМ' : 'РС'];
    var items = window.__fcSnapBuild(fyV, liveFull, dists);
    if (!items.length) { uiAlert('Нет данных для фиксации — модель не построена по доступным данным'); return; }
    var fixed = items.map(function (it) { return it.dist; });
    var ok = await uiConfirm('Зафиксировать прогноз на ' + fyV + ' год (' + fixed.join(' и ') + ')? После фиксации прогноз за этот год перестанет меняться при новых загрузках данных.', 'Фиксация прогноза');
    if (!ok) return;
    try {
      var res = await apiPost({ action: 'fc.save', token: localStorage.getItem('sds_token'), items: items });
    } catch (eS) { uiAlert('Ошибка сохранения снимка'); return; }
    if (!res || !res.ok) { uiAlert((res && res.error) || 'Не удалось зафиксировать прогноз'); return; }
    try {
      var rFc = await apiPost({ action: 'fc.get', token: localStorage.getItem('sds_token') });
      window.__fcSnaps = (rFc && rFc.ok && Array.isArray(rFc.snaps)) ? rFc.snaps : window.__fcSnaps || [];
    } catch (eG) {}
    window.__fcView = { mode: 'snap', year: fyV };
    if (window.renderForecast) window.renderForecast();
  };
  // ===== Отмена фиксации прогноза (только администратор) =====
  window.fcUnfix = async function (yearArg) {
    var role = '';
    try { role = (typeof state !== 'undefined' && state && state.role) || ''; } catch (eR) {}
    if (role !== 'admin') { uiAlert('Отменить фиксацию может только администратор'); return; }
    var y = parseInt(String(yearArg), 10);
    if (!(y >= 2020 && y <= 2100)) { uiAlert('Некорректный год'); return; }
    var okC = await uiConfirm('Отменить фиксацию прогноза на ' + y + ' год (ЭТМ и РС)? Снимок будет удалён, вкладка вернётся к автоматическому расчёту.', 'Отмена фиксации');
    if (!okC) return;
    var res;
    try { res = await apiPost({ action: 'fc.del', token: localStorage.getItem('sds_token'), year: y }); }
    catch (eD) { uiAlert('Ошибка удаления снимка'); return; }
    if (!res || !res.ok) { uiAlert((res && res.error) || 'Не удалось отменить фиксацию'); return; }
    try {
      var rFc = await apiPost({ action: 'fc.get', token: localStorage.getItem('sds_token') });
      window.__fcSnaps = (rFc && rFc.ok && Array.isArray(rFc.snaps)) ? rFc.snaps : window.__fcSnaps || [];
    } catch (eG) {}
    window.__fcView = { mode: 'auto' };
    if (window.renderForecast) window.renderForecast();
  };
  window.fcRecalcYear = async function () {
    var role = '';
    try { role = (typeof state !== 'undefined' && state && state.role) || ''; } catch (eR2) {}
    if (role !== 'admin' && role !== 'kam_etm' && role !== 'kam_rs') { uiAlert('Пересчёт доступен администратору и КАМ'); return; }
    var defY = (new Date()).getFullYear() + 1;
    var inp = await uiPrompt('Введите год для пересчёта и фиксации прогноза (например, ' + defY + '):', String(defY), 'Пересчёт прогноза');
    if (inp == null) return;
    var y = parseInt(String(inp).trim(), 10);
    if (!(y >= 2020 && y <= 2100)) { uiAlert('Введите корректный год, например ' + defY); return; }
    var baseRows2 = (selloutCache || []).filter(function (x) { return selloutVisible(x); });
    var calc2 = null;
    try { calc2 = sdsFcComputeAll(baseRows2, y); } catch (eC) { calc2 = null; }
    if (!calc2) { uiAlert('Не удалось пересчитать прогноз'); return; }
    var dists2 = role === 'admin' ? ['ЭТМ', 'РС'] : [role === 'kam_etm' ? 'ЭТМ' : 'РС'];
    var items2 = window.__fcSnapBuild(y, calc2, dists2);
    if (!items2.length) { uiAlert('Недостаточно данных для прогноза на ' + y + ' год'); return; }
    var fixed2 = items2.map(function (it) { return it.dist; });
    var ok2 = await uiConfirm('Построить и зафиксировать прогноз на ' + y + ' год (' + fixed2.join(' и ') + ')? База — последний полный год факта.', 'Пересчёт прогноза');
    if (!ok2) return;
    try {
      var res2 = await apiPost({ action: 'fc.save', token: localStorage.getItem('sds_token'), items: items2 });
    } catch (eS2) { uiAlert('Ошибка сохранения снимка'); return; }
    if (!res2 || !res2.ok) { uiAlert((res2 && res2.error) || 'Не удалось зафиксировать прогноз'); return; }
    try {
      var rFc2 = await apiPost({ action: 'fc.get', token: localStorage.getItem('sds_token') });
      window.__fcSnaps = (rFc2 && rFc2.ok && Array.isArray(rFc2.snaps)) ? rFc2.snaps : window.__fcSnaps || [];
    } catch (eG2) {}
    window.__fcView = { mode: 'snap', year: y };
    if (window.renderForecast) window.renderForecast();
  };
  // ===== Правка цифр прогноза вручную (с фиксацией снимка) =====
  window.fcEditSnapshot = async function (yearArg) {
    var role = '';
    try { role = (typeof state !== 'undefined' && state && state.role) || ''; } catch (eR) {}
    if (role !== 'admin' && role !== 'kam_etm' && role !== 'kam_rs') { uiAlert('Правка цифр доступна администратору и КАМ'); return; }
    var fyV = parseInt(String(yearArg || window.SDS_FCY || (new Date()).getFullYear()), 10);
    if (!(fyV >= 2020 && fyV <= 2100)) { uiAlert('Некорректный год'); return; }
    var dists = role === 'admin' ? ['ЭТМ', 'РС'] : [role === 'kam_etm' ? 'ЭТМ' : 'РС'];
    var baseRows = (selloutCache || []).filter(function (x) { return selloutVisible(x); });
    var liveFull = null;
    try { liveFull = sdsFcComputeAll(baseRows, fyV); } catch (eL) { liveFull = null; }
    var snaps = (window.__fcSnaps || []).filter(function (sn) { return Number(sn.year) === fyV; });
    var bases = {}, have = false;
    dists.forEach(function (d) {
      var sn = snaps.filter(function (s) { return s.dist === d; })[0];
      if (sn && sn.data) { bases[d] = JSON.parse(JSON.stringify(sn.data)); have = true; return; }
      if (liveFull) {
        var it = window.__fcSnapBuild(fyV, liveFull, [d]);
        if (it.length && it[0].data) { bases[d] = JSON.parse(it[0].data); have = true; }
      }
    });
    if (!have) { uiAlert('Нет данных для правки на ' + fyV + ' год — постройте прогноз кнопкой «Пересчитать»'); return; }
    var months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    var ov = document.createElement('div');
    ov.id = 'fcEditOverlay';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,30,45,.55);z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;';
    var rowsHtml = '';
    for (var m = 1; m <= 12; m++) {
      rowsHtml += '<tr><td style="text-align:left;padding:6px 8px;white-space:nowrap;">' + months[m - 1] + '</td>';
      dists.forEach(function (d) {
        var base = bases[d], v = (base && base.m && base.m[m] != null) ? base.m[m] : null;
        rowsHtml += '<td style="padding:4px 6px;"><input class="fcEdIn" data-dist="' + d + '" data-m="' + m + '" inputmode="decimal" style="width:110px;padding:6px 8px;border:1px solid #cfd8c8;border-radius:6px;font-size:13px;text-align:right;" value="' + (v == null ? '' : String(Math.round(v))) + '" placeholder="—"></td>';
      });
      rowsHtml += '</tr>';
    }
    ov.innerHTML = '<div style="background:#fff;border-radius:14px;max-width:520px;width:100%;max-height:90vh;overflow-y:auto;padding:20px;box-shadow:0 10px 30px rgba(0,0,0,.3);">'
      + '<div style="font-size:16px;font-weight:700;margin-bottom:6px;">Правка цифр прогноза на ' + fyV + ' год</div>'
      + '<div style="font-size:12px;color:#667;margin-bottom:12px;">Введите свои значения по месяцам. Пустое поле — оставить как есть. После сохранения прогноз будет зафиксирован с этими цифрами (автором правки станете вы); разбивки по регионам и отделам пересчитаются пропорционально. Итог пересчитывается автоматически.</div>'
      + '<table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr><th style="text-align:left;padding:6px 8px;">Месяц</th>'
      + dists.map(function (d) { return '<th style="padding:6px 8px;">' + d + '</th>'; }).join('')
      + '</tr></thead><tbody>' + rowsHtml + '</tbody></table>'
      + '<div id="fcEdTotals" style="font-size:12px;color:#667;margin-top:8px;"></div>'
      + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">'
      + '<button class="btn btn-outline btn-sm" id="fcEdCancel">Отмена</button>'
      + '<button class="btn btn-primary btn-sm" id="fcEdSave">💾 Сохранить и зафиксировать</button></div></div>';
    document.body.appendChild(ov);
    var upd = function () {
      var t = '';
      dists.forEach(function (d) {
        var s = 0, has = false;
        Array.prototype.forEach.call(ov.querySelectorAll('input.fcEdIn[data-dist="' + d + '"]'), function (inp) {
          var num = parseFloat(String(inp.value).replace(',', '.'));
          if (isFinite(num) && num >= 0) { s += num; has = true; }
        });
        t += '<span style="margin-right:14px;">Итого ' + d + ': <b>' + (has ? Math.round(s).toLocaleString('ru-RU') : '—') + '</b></span>';
      });
      document.getElementById('fcEdTotals').innerHTML = t;
    };
    upd();
    Array.prototype.forEach.call(ov.querySelectorAll('input.fcEdIn'), function (inp) { inp.addEventListener('input', upd); });
    var closeModal = function () { ov.remove(); };
    document.getElementById('fcEdCancel').onclick = closeModal;
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    document.getElementById('fcEdSave').onclick = async function () {
      var items = [];
      dists.forEach(function (d) {
        var snap = bases[d] || { fy: fyV, factYear: (liveFull && liveFull.factY) || null, m: {}, f: {}, g: null };
        var changed = false;
        Array.prototype.forEach.call(ov.querySelectorAll('input.fcEdIn[data-dist="' + d + '"]'), function (inp) {
          var mm = Number(inp.getAttribute('data-m'));
          var raw = String(inp.value).trim();
          if (!raw) return;
          var num = parseFloat(raw.replace(',', '.'));
          if (!isFinite(num) || num < 0) return;
          num = Math.round(num);
          var oldV = snap.m && snap.m[mm] != null ? snap.m[mm] : null;
          if (oldV != null && Math.abs(num - oldV) < 0.5) return;
          snap.m = snap.m || {};
          snap.m[mm] = num;
          changed = true;
        });
        if (!changed) return;
        var sm = 0, sf = 0;
        for (var q = 1; q <= 12; q++) { sm += snap.m && snap.m[q] ? snap.m[q] : 0; sf += snap.f && snap.f[q] ? snap.f[q] : 0; }
        snap.g = (sf > 0) ? (sm / sf - 1) : snap.g;
        snap.fy = fyV;
        if (!snap.factYear && liveFull) snap.factYear = liveFull.factY;
        // компактный снимок: разбивки не храним — пересчитываются пропорционально при показе
        items.push({ year: fyV, dist: d, data: JSON.stringify({ fy: snap.fy, factYear: snap.factYear, m: sdsFcRound12(snap.m), f: sdsFcRound12(snap.f), g: snap.g }) });
      });
      if (!items.length) { uiAlert('Изменений нет — снимок сохранён не будет'); return; }
      var ok = await uiConfirm('Зафиксировать прогноз на ' + fyV + ' год с внесёнными правками (' + items.map(function (i2) { return i2.dist; }).join(' и ') + ')?', 'Правка прогноза');
      if (!ok) return;
      closeModal();
      try {
        var res = await apiPost({ action: 'fc.save', token: localStorage.getItem('sds_token'), items: items });
      } catch (eS) { uiAlert('Ошибка сохранения снимка'); return; }
      if (!res || !res.ok) { uiAlert((res && res.error) || 'Не удалось зафиксировать правку'); return; }
      try {
        var rFc = await apiPost({ action: 'fc.get', token: localStorage.getItem('sds_token') });
        window.__fcSnaps = (rFc && rFc.ok && Array.isArray(rFc.snaps)) ? rFc.snaps : window.__fcSnaps || [];
      } catch (eG) {}
      window.__fcView = { mode: 'snap', year: fyV };
      if (window.renderForecast) window.renderForecast();
    };
  };
  window.__fcSnapBuild = function (fyV, calc, dists) {
    var items = [];
    dists.forEach(function (d) {
      var m = d === 'ЭТМ' ? calc.mE : calc.mR;
      if (!m) return;
      var f = d === 'ЭТМ' ? calc.fE : calc.fR;
      // Компактный снимок: только итоги по месяцам (размер не зависит от числа пар).
      // Разбивки по регионам/отделам при показе пересчитываются пропорционально из текущих данных.
      var snap = { fy: fyV, factYear: calc.factY, m: sdsFcRound12(m), f: sdsFcRound12(f), g: (d === 'ЭТМ' ? calc.gE : calc.gR) };
      items.push({ year: fyV, dist: d, data: JSON.stringify(snap) });
    });
    return items;
  };
function sdsFcSnapPairsScaled(calcX, dist, key, snapM, snapF) {
  var out = [];
  if (!calcX) return out;
  var list = (key === 'region' ? (calcX.glist || []) : (calcX.dlist || [])).filter(function (p) { return p.dist === dist; });
  if (!list.length) return out;
  var liveM = {}, liveF = {}, annTot = 0;
  list.forEach(function (p) {
    var ptot = 0;
    for (var q = 1; q <= 12; q++) {
      var v = p.mod && p.mod[q] ? Number(p.mod[q]) : 0;
      liveM[q] = (liveM[q] || 0) + v;
      ptot += v;
      var fv = p.f && p.f[q] ? Number(p.f[q]) : 0;
      liveF[q] = (liveF[q] || 0) + fv;
    }
    p._tot = ptot; annTot += ptot;
  });
  list.forEach(function (p) {
    var share = annTot > 0 ? (p._tot || 0) / annTot : 1 / list.length;
    var pm = {}, pf = {}, hasM = false, hasF = false;
    for (var m = 1; m <= 12; m++) {
      var sm = snapM && snapM[m] != null ? Number(snapM[m]) : null;
      if (sm != null) {
        var lv = liveM[m] || 0;
        pm[m] = lv > 0 ? Math.round(sm * ((p.mod && p.mod[m] ? Number(p.mod[m]) : 0) / lv)) : Math.round(sm * share);
        hasM = true;
      }
      var sfv = snapF && snapF[m] != null ? Number(snapF[m]) : null;
      if (sfv != null) {
        var lf = liveF[m] || 0;
        pf[m] = lf > 0 ? Math.round(sfv * ((p.f && p.f[m] ? Number(p.f[m]) : 0) / lf)) : Math.round(sfv * share);
        hasF = true;
      }
    }
    delete p._tot;
    out.push({ dist: p.dist, region: p.region, dept: p.dept, mod: (hasM ? pm : null), f: (hasF ? pf : null), gr: (p.gr == null ? null : Math.round(p.gr * 1000) / 1000) });
  });
  return out;
}
function sdsFcChannel(rows, name) {
  return rows.filter(function (x) { return String(x.distributor || '').trim().toUpperCase() === name; });
}
function sdsFcCardHtml(title, sp, yearTotal, emblem) {
  var em = emblem ? '<div style="height:34px;display:flex;align-items:center;justify-content:center;margin-bottom:6px;">' + emblem + '</div>' : '';
  return '<div style="flex:1;min-width:200px;background:#fff;border:1px solid #d8e2d0;border-radius:12px;padding:14px;text-align:center;">'
    + em
    + '<div style="font-size:12px;color:#667;">' + title + ' — базовый прогноз на ' + SDS_FCY + ' год</div>'
    + '<div style="font-size:24px;font-weight:700;margin:4px 0;">' + (yearTotal != null ? pfFmt(yearTotal) : '—') + '</div>'
    + '<div style="font-size:11px;color:' + (sp > 0.001 ? '#1b7a2e' : (sp < -0.001 ? '#b3261e' : '#889')) + ';">рост: ' + (sp > 0 ? '+' : '') + String((Math.round(sp * 1000) / 10).toFixed(1)).replace('.', ',') + '% к ' + (SDS_FCY - 1) + '</div>'
    + '</div>';
}
function sdsFcLineChart(mE, mR, mAll, fy, msArg) {
  if (!mAll) return '';
  var ms = (Array.isArray(msArg) && msArg.length) ? msArg : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  var max = 0;
  [mE, mR, mAll].forEach(function (sr) { ms.forEach(function (m) { if (sr && sr[m] != null && sr[m] > max) max = sr[m]; }); });
  if (!max) return '';
  var W = 760, H = 250, L = 74, R = 14, T = 14, B = 34;
  var pw = W - L - R, ph = H - T - B;
  var yOf = function (v) { return T + (1 - v / max) * ph; };
  var xOf = function (i) { return ms.length > 1 ? L + (i * pw / (ms.length - 1)) : L + pw / 2; };
  var svg = '<div class="zoomable" style="cursor:zoom-in;"><svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;background:#fbfdf8;border:1px solid #dfe8d8;border-radius:10px;">';
  for (var gi = 0; gi <= 4; gi++) {
    var gv = max * gi / 4, gy = yOf(gv);
    svg += '<line x1="' + L + '" y1="' + gy.toFixed(1) + '" x2="' + (W - R) + '" y2="' + gy.toFixed(1) + '" stroke="#e3ead9" stroke-width="1"/>';
    var gl = gv >= 1e6 ? (Math.round(gv / 1e5) / 10).toFixed(1).replace('.', ',') + ' млн' : String(Math.round(gv));
    svg += '<text x="' + (L - 6) + '" y="' + (gy + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#78847a">' + gl + '</text>';
  }
  for (var li = 0; li < ms.length; li++) {
    svg += '<text x="' + xOf(li).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="11" fill="#78847a">' + SDS_MONTH_RU[ms[li] - 1] + '</text>';
  }
  var series = [
    { nm: 'Всего', data: mAll, col: '#ef8f2e', dy: -10, fw: 700 },
    { nm: 'ЭТМ', data: mE, col: '#2e7d32', dy: -10, fw: 600 },
    { nm: 'РС', data: mR, col: '#2f6fb7', dy: 17, fw: 600 }
  ];
  series.forEach(function (sr) {
    var pts = [];
    ms.forEach(function (m) { if (sr.data && sr.data[m] != null) pts.push({ x: xOf(ms.indexOf(m)), y: yOf(sr.data[m]), v: sr.data[m], m: m }); });
    if (pts.length) {
      svg += '<polyline points="' + pts.map(function (p) { return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ') + '" fill="none" stroke="' + sr.col + '" stroke-width="2.5" stroke-linejoin="round"/>';
      pts.forEach(function (p) {
        svg += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.5" fill="' + sr.col + '" title="' + SDS_MONTH_RU[p.m - 1] + ' ' + fy + ' — ' + sr.nm + ': ' + pfFmt(Math.round(p.v)) + '"/>';
        var lab = (Math.round(p.v / 1e5) / 10).toFixed(1).replace('.', ',');
        svg += '<text x="' + p.x.toFixed(1) + '" y="' + (p.y + sr.dy).toFixed(1) + '" text-anchor="middle" font-size="7.5" font-weight="' + sr.fw + '" fill="#3c4a3a" stroke="#fbfdf8" stroke-width="2.6" paint-order="stroke">' + lab + '</text>';
      });
    }
  });
  svg += '</svg></div>';
  svg += '<div style="display:flex;gap:18px;justify-content:flex-end;margin-top:6px;font-size:12px;color:#556;">'
    + '<span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#ef8f2e;margin-right:5px;vertical-align:middle;"></span>Всего</span>'
    + '<span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#2e7d32;margin-right:5px;vertical-align:middle;"></span>ЭТМ</span>'
    + '<span><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#2f6fb7;margin-right:5px;vertical-align:middle;"></span>РС</span>'
    + '</div>';
  return svg;
}

  var sdsFcPct = false;
  try { sdsFcPct = localStorage.getItem('sdsFcPct') === '1'; } catch (e) {}
  window.sdsFcTogglePct = function () {
    sdsFcPct = !sdsFcPct;
    try { localStorage.setItem('sdsFcPct', sdsFcPct ? '1' : '0'); } catch (e) {}
    if (typeof window.renderForecast === 'function') window.renderForecast();
  };
  function sdsFcSyncScroll() {
    [['fcScrollRegTop', 'fcTblReg'], ['fcScrollDeptTop', 'fcTblDept']].forEach(function (p) {
      var top = document.getElementById(p[0]), inner = document.getElementById(p[1]);
      if (!top || !inner) return;
      var ti = top.firstElementChild, t = inner.querySelector('table');
      if (t && ti) ti.style.width = t.scrollWidth + 'px';
      inner.onscroll = function () { top.scrollLeft = inner.scrollLeft; };
      top.onscroll = function () { inner.scrollLeft = top.scrollLeft; };
    });
  }
  // Год-репер модели: последний полный год факта до прогнозного (fy-1), иначе последний доступный
  function sdsFcRepY(rows, fy) {
    var mx = 0;
    (rows || []).forEach(function (r) {
      var y = Number(r.year) || 0;
      if (y > 0 && y < fy && y > mx) mx = y;
    });
    return mx || (fy - 1);
  }
  // Полный расчёт прогноза по набору строк Sell out (используется и для фиксации снимка)
  function sdsFcComputeAll(rows, fy) {
    var rowsE = sdsFcChannel(rows, 'ЭТМ'), rowsR = sdsFcChannel(rows, 'РС');
    var mE = sdsFcModel(rowsE, fy), mR = sdsFcModel(rowsR, fy);
    var mRefAll = sdsFcModel(rows, fy);
    var gE = sdsFcGrowth(rowsE, fy), gR = sdsFcGrowth(rowsR, fy);
    var gRefAll = sdsFcGrowth(rows, fy);
    var factY = Math.min(sdsFcRepY(rows, fy), fy - 1);
    function sdsFcFactM(list, yr) {
      var f = {};
      (list || []).forEach(function (x) {
        var y = Number(x.year), m = Number(x.month), v = Number(x.amount);
        if (y === yr && m >= 1 && m <= 12 && v > 0) f[m] = (f[m] || 0) + v;
      });
      return f;
    }
    var fE = sdsFcFactM(rowsE, factY), fR = sdsFcFactM(rowsR, factY);
    // FIX v60: «Всего» = сумма ЭТМ + РС (раньше считалось отдельной моделью по всем строкам — расхождение с суммой карточек)
    var mAll = null;
    if (mE || mR) {
      mAll = {}; var _hasA = false;
      for (var miA = 1; miA <= 12; miA++) {
        var vEA = mE && mE[miA] != null ? Number(mE[miA]) : null;
        var vRA = mR && mR[miA] != null ? Number(mR[miA]) : null;
        if (vEA == null && vRA == null) continue;
        mAll[miA] = (vEA || 0) + (vRA || 0); _hasA = true;
      }
      if (!_hasA) mAll = null;
    }
    var fAll = null;
    if (fE || fR) {
      fAll = {}; var _hasF = false;
      for (var miF = 1; miF <= 12; miF++) {
        var vEF = fE && fE[miF] ? Number(fE[miF]) : null;
        var vRF = fR && fR[miF] ? Number(fR[miF]) : null;
        if (vEF == null && vRF == null) continue;
        fAll[miF] = (vEF || 0) + (vRF || 0); _hasF = true;
      }
      if (!_hasF) fAll = null;
    }
    var gAll = null;
    if (mAll && fAll) { var smA = 0, sfA = 0; for (var mgA = 1; mgA <= 12; mgA++) { smA += mAll[mgA] || 0; sfA += fAll[mgA] || 0; } if (sfA > 0) gAll = smA / sfA - 1; }
    function yrSum(mod) {
      if (!mod) return null;
      var s = 0, has = false;
      for (var m = 1; m <= 12; m++) if (mod[m] != null) { s += mod[m]; has = true; }
      return has ? s : null;
    }
    var yE = yrSum(mE), yR = yrSum(mR), yAll = yrSum(mAll);
    var gmap = {};
    rows.forEach(function (x) {
      var k = pfKey(x.distributor, x.region);
      if (k === '|') return;
      if (!gmap[k]) gmap[k] = { dist: String(x.distributor || '').trim(), region: String(x.region || '').trim(), rows: [] };
      gmap[k].rows.push(x);
    });
    var glist = Object.keys(gmap).map(function (k) {
      var pr = gmap[k];
      var mod = sdsFcModel(pr.rows, fy), gr = sdsFcGrowth(pr.rows, fy);
      if (!mod) {
        var du = String(pr.dist).trim().toUpperCase();
        var ref = du === 'ЭТМ' ? { mod: mE, gr: gE } : (du === 'РС' ? { mod: mR, gr: gR } : { mod: mRefAll, gr: gRefAll });
        var fb = sdsFcFallback(pr.rows, fy, ref.mod, ref.gr);
        if (fb.mod) { mod = fb.mod; gr = fb.gr; }
      }
      return { key: k, dist: pr.dist, region: pr.region, mod: mod, gr: gr, f: sdsFcFactM(pr.rows, factY),
        tot: pr.rows.reduce(function (s2, x) { return s2 + (Number(x.amount) || 0); }, 0) };
    }).sort(function (a, b) { return b.tot - a.tot; });
    var dmap = {};
    rows.forEach(function (x) {
      var k = pfKey(x.distributor, x.department);
      if (k === '|') return;
      if (!dmap[k]) dmap[k] = { dist: String(x.distributor || '').trim(), dept: String(x.department || '').trim(), rows: [] };
      dmap[k].rows.push(x);
    });
    var dlist = Object.keys(dmap).map(function (k) {
      var pr = dmap[k];
      var mod = sdsFcModel(pr.rows, fy), gr = sdsFcGrowth(pr.rows, fy);
      if (!mod) {
        var du2 = String(pr.dist).trim().toUpperCase();
        var ref2 = du2 === 'ЭТМ' ? { mod: mE, gr: gE } : (du2 === 'РС' ? { mod: mR, gr: gR } : { mod: mRefAll, gr: gRefAll });
        var fb2 = sdsFcFallback(pr.rows, fy, ref2.mod, ref2.gr);
        if (fb2.mod) { mod = fb2.mod; gr = fb2.gr; }
      }
      return { key: k, dist: pr.dist, dept: pr.dept, mod: mod, gr: gr, f: sdsFcFactM(pr.rows, factY),
        tot: pr.rows.reduce(function (s3, x) { return s3 + (Number(x.amount) || 0); }, 0) };
    }).sort(function (a, b) { return b.tot - a.tot; });
    return { fy: fy, factY: factY, rows: rows, rowsE: rowsE, rowsR: rowsR,
      mE: mE, mR: mR, mAll: mAll, gE: gE, gR: gR, gAll: gAll,
      fE: fE, fR: fR, fAll: fAll, yE: yE, yR: yR, yAll: yAll, glist: glist, dlist: dlist };
  }
  function sdsFcRound12(obj) {
    var o = {};
    for (var m = 1; m <= 12; m++) {
      var v = obj && obj[m] != null ? Number(obj[m]) : null;
      if (v != null && isFinite(v)) o[m] = Math.round(v);
    }
    return o;
  }
  window.renderForecast = async function () {
  var box = document.getElementById('soTabForecast');
  if (!box) return;
  var maxFactY = selloutCache.reduce(function (mx, x) { var y = Number(x.year) || 0; return y > mx ? y : mx; }, 0);
  if (!maxFactY) { box.innerHTML = '<div class="section-card"><h3 class="section-title">🔮 Прогноз продаж</h3><p class="muted">Нет данных Sell out для прогноза.</p></div>'; return; }
  var nowY = (new Date()).getFullYear();
  var fy = nowY;
  window.SDS_FCY = fy;
  if (!window.__fcGoal) {
    try {
      var rGoal = await apiPost({ action: 'soGoal.get', token: localStorage.getItem('sds_token') });
      if (rGoal && rGoal.ok) window.__fcGoal = { etm: Number(rGoal.etm) || 0, rs: Number(rGoal.rs) || 0, loaded: true };
    } catch (eG) {}
  }
  window.__fcGoal = window.__fcGoal || { etm: 0, rs: 0, loaded: true };
  if (!window.__fcSnapsLoaded) {
    window.__fcSnapsLoaded = true;
    try {
      var rFc = await apiPost({ action: 'fc.get', token: localStorage.getItem('sds_token') });
      window.__fcSnaps = (rFc && rFc.ok && Array.isArray(rFc.snaps)) ? rFc.snaps : [];
    } catch (eFc) { window.__fcSnaps = []; }
  }
  var rows = sdsFcFiltered();
  var calc = sdsFcComputeAll(rows, fy);
  window.__fcLive = calc;
  var rowsE = calc.rowsE, rowsR = calc.rowsR;
  var mE = calc.mE, mR = calc.mR, mAll = calc.mAll;
  var gE = calc.gE, gR = calc.gR, gAll = calc.gAll;
  var fE = calc.fE, fR = calc.fR, fAll = calc.fAll;
  var factY = calc.factY;
  function growthCell(mod, fmap, m) {
    var p = mod && mod[m] != null ? mod[m] : 0, f = fmap && fmap[m] ? fmap[m] : 0;
    if (!p || !f) return '<td class="pf-dash">—</td>';
    var g = p / f - 1;
    var col = g > 0.0001 ? 'color:#1b7a2e;' : (g < -0.0001 ? 'color:#b3261e;' : '');
    return '<td class="pf-num" style="font-weight:600;' + col + '">' + (g > 0 ? '+' : '') + (g * 100).toFixed(1).replace('.', ',') + '%</td>';
  }
  function yrSum(mod) {
    if (!mod) return null;
    var s = 0, has = false;
    for (var m = 1; m <= 12; m++) if (mod[m] != null) { s += mod[m]; has = true; }
    return has ? s : null;
  }
  var yE = calc.yE, yR = calc.yR, yAll = calc.yAll;
  var glist = calc.glist, dlist = calc.dlist;
  // === Режимы: автоматический прогноз или зафиксированный снимок ===
  var fcRole = '';
  try { fcRole = (typeof state !== 'undefined' && state && state.role) || ''; } catch (eRol) {}
  var fcCanFix = (fcRole === 'admin' || fcRole === 'kam_etm' || fcRole === 'kam_rs');
  var fcMyDist = fcRole === 'kam_etm' ? 'ЭТМ' : (fcRole === 'kam_rs' ? 'РС' : '');
  var fcAccSnaps = (window.__fcSnaps || []).filter(function (sn) {
    if (!sn || !sn.data) return false;
    if (fcMyDist && sn.dist !== fcMyDist) return false;
    return true;
  });
  var fcView = window.__fcView || (fcAccSnaps.some(function (sn) { return Number(sn.year) === Number(fy); }) ? { mode: 'snap', year: Number(fy) } : { mode: 'auto' });
  var fcFrozen = false, fcShowYear = fy;
  if (fcView.mode === 'snap' && fcView.year) {
    fcShowYear = Number(fcView.year);
    fcFrozen = fcAccSnaps.some(function (sn) { return Number(sn.year) === fcShowYear; });
  } else {
    fcFrozen = false;
  }
  if (fcFrozen) {
    var fcSn = fcAccSnaps.filter(function (sn) { return Number(sn.year) === Number(fcShowYear); });
    var _mE = null, _mR = null, _fE = null, _fR = null, _gE = null, _gR = null, _gl = [], _dl = [];
    var _calcSnap = null;
    try { _calcSnap = sdsFcComputeAll((selloutCache || []).filter(function (x) { return selloutVisible(x); }), fcShowYear); } catch (eCS) { _calcSnap = null; }
    var _hasE = false, _hasR = false;
    fcSn.forEach(function (sn) {
      var d = sn.data || {};
      if (sn.dist === 'ЭТМ') { _mE = d.m || null; _fE = d.f || null; _gE = (d.g == null ? null : d.g); _gl = _gl.concat(d.pairsReg || sdsFcSnapPairsScaled(_calcSnap, 'ЭТМ', 'region', d.m, d.f)); _dl = _dl.concat(d.pairsDep || sdsFcSnapPairsScaled(_calcSnap, 'ЭТМ', 'dept', d.m, d.f)); _hasE = true; }
      else { _mR = d.m || null; _fR = d.f || null; _gR = (d.g == null ? null : d.g); _gl = _gl.concat(d.pairsReg || sdsFcSnapPairsScaled(_calcSnap, 'РС', 'region', d.m, d.f)); _dl = _dl.concat(d.pairsDep || sdsFcSnapPairsScaled(_calcSnap, 'РС', 'dept', d.m, d.f)); _hasR = true; }
      });
    // маскировка по ролевому доступу (не админ): убираем недоступные пары
    if (fcRole !== 'admin') {
      _gl = _gl.filter(function (p) { return accessOkSellout({ distributor: p.dist, region: p.region, department: '' }); });
      _dl = _dl.filter(function (p) { return accessOkSellout({ distributor: p.dist, region: '', department: p.dept }); });
    }
    // для не-админа пересчитываем суммы по доступным парам
    if (fcRole !== 'admin') {
      var fcSumM = function (pairs, dist) {
        var mm = {}, ff = {};
        pairs.forEach(function (p) {
          if (dist && p.dist !== dist) return;
          for (var m = 1; m <= 12; m++) {
            var v = p.mod && p.mod[m] != null ? p.mod[m] : 0;
            if (v > 0) mm[m] = (mm[m] || 0) + v;
            var fv = p.f && p.f[m] ? p.f[m] : 0;
            if (fv > 0) ff[m] = (ff[m] || 0) + fv;
          }
        });
        return { m: (Object.keys(mm).length ? mm : null), f: (Object.keys(ff).length ? ff : null) };
      };
      var rE = fcSumM(_gl, 'ЭТМ'), rR = fcSumM(_gl, 'РС');
      if (fcRole === 'kam_etm') { if (rE.m) { _mE = rE.m; _fE = rE.f; } _mR = null; _fR = null; }
      else if (fcRole === 'kam_rs') { if (rR.m) { _mR = rR.m; _fR = rR.f; } _mE = null; _fE = null; }
      else { if (rE.m) { _mE = rE.m; _fE = rE.f; } if (rR.m) { _mR = rR.m; _fR = rR.f; } }
    }
    mE = _mE; mR = _mR; fE = _fE; fR = _fR; gE = _gE; gR = _gR;
    var _sumPair = function (a, b) {
      var out = {}, has = false;
      for (var m = 1; m <= 12; m++) {
        var va = a && a[m] != null ? a[m] : null, vb = b && b[m] != null ? b[m] : null;
        if (va == null && vb == null) continue;
        out[m] = (va || 0) + (vb || 0); has = true;
      }
      return has ? out : null;
    };
    mAll = _sumPair(mE, mR); fAll = _sumPair(fE, fR);
    gAll = null;
    if (mAll && fAll) { var sm = 0, sf = 0; for (var mS = 1; mS <= 12; mS++) { sm += mAll[mS] || 0; sf += fAll[mS] || 0; } if (sf > 0) gAll = sm / sf - 1; }
    yE = yrSum(mE); yR = yrSum(mR); yAll = yrSum(mAll);
    glist = _gl; dlist = _dl;
    fy = fcShowYear;
    window.SDS_FCY = fy;
    factY = (fcSn.length && fcSn[0].data && fcSn[0].data.factYear) ? Number(fcSn[0].data.factYear) : factY;
  }
  var fcMiss = [];
  if (fcFrozen) {
    if ((!fcMyDist || fcMyDist === 'ЭТМ') && !mE) fcMiss.push('ЭТМ');
    if ((!fcMyDist || fcMyDist === 'РС') && !mR) fcMiss.push('РС');
  }
  var head = '<table class="sds-pf"><thead><tr><th style="text-align:left;">Месяц</th><th>ЭТМ</th><th>РС</th><th>ВСЕГО</th><th>Цель</th><th>Рост</th></tr></thead><tbody>';
  var ms = fcMonthList();
  var mkE = ((window.__fcGoal && Number(window.__fcGoal.etm)) || 0) / 100;
  var mkR = ((window.__fcGoal && Number(window.__fcGoal.rs)) || 0) / 100;
  var statusHtml = '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 10px;padding:10px 12px;border-radius:10px;' + (fcFrozen ? 'background:rgba(47,111,183,0.08);border:1px solid #b9cfe8;' : 'background:rgba(46,125,50,0.08);border:1px solid #bcd9ba;') + '">'
    + '<span style="font-size:13px;font-weight:700;">' + (fcFrozen ? '🔒 Зафиксирован прогноз на ' + fcShowYear + ' год' : '⚡ Автоматический прогноз на ' + fy + ' год') + '</span>'
    + (fcFrozen && fcMiss.length ? '<span style="font-size:12px;color:#b3261e;">не зафиксирован: ' + pfEsc(fcMiss.join(', ')) + '</span>' : '')
    + '<span style="flex:1;"></span>';
  var fcYears = [];
  (window.__fcSnaps || []).forEach(function (sn) {
    if (!sn || !sn.data) return;
    if (fcMyDist && sn.dist !== fcMyDist) return;
    var yv = Number(sn.year) || 0;
    if (yv > 0 && fcYears.indexOf(yv) === -1) fcYears.push(yv);
  });
  if (fcYears.length) {
    fcYears.sort(function (a, b) { return a - b; });
    var opts = '<option value="auto"' + (!fcFrozen ? ' selected' : '') + '>⚡ Авто (' + fy + ')</option>';
    fcYears.forEach(function (yv2) { opts += '<option value="' + yv2 + '"' + (fcFrozen && Number(fcShowYear) === yv2 ? ' selected' : '') + '>🔒 ' + yv2 + '</option>'; });
    statusHtml += '<select id="fcViewSel" onchange="fcSetView(this.value)" style="padding:7px 8px;border:1px solid #cfd8c8;border-radius:8px;font-size:13px;">' + opts + '</select>';
  }
  if (fcCanFix) statusHtml += '<button class="btn btn-primary btn-sm" onclick="fcFixCurrent()">📌 Зафиксировать</button><button class="btn btn-outline btn-sm" onclick="fcRecalcYear()">🔄 Пересчитать</button><button class="btn btn-outline btn-sm" onclick="fcEditSnapshot(' + fy + ')">✏️ Правка цифр</button>';
  if (fcCanFix && fcRole === 'admin' && fcFrozen) statusHtml += '<button class="btn btn-outline btn-sm" onclick="fcUnfix(' + fcShowYear + ')">🗑 Отменить фиксацию</button>';
  statusHtml += '</div>';
  var bodyF = '';
  for (var mi0 = 0; mi0 < ms.length; mi0++) {
    var m = ms[mi0];
    bodyF += '<tr><td class="pf-lab">' + SDS_MONTH_RU[m - 1] + ' ' + fy + '</td>';
    [mE, mR, mAll].forEach(function (mod) {
      var v = mod && mod[m] != null ? mod[m] : null;
      bodyF += v == null ? '<td class="pf-dash">—</td>' : '<td class="pf-num">' + pfFmt(Math.round(v)) + '</td>';
    });
    var tEm = mE && mE[m] != null ? mE[m] * (1 + mkE) : null;
    var tRm = mR && mR[m] != null ? mR[m] * (1 + mkR) : null;
    var tA = (tEm != null || tRm != null) ? (tEm || 0) + (tRm || 0) : null;
    bodyF += tA == null ? '<td class="pf-dash">—</td>' : '<td class="pf-num" style="font-weight:600;">' + pfFmt(Math.round(tA)) + '</td>';
    bodyF += growthCell(mAll, fAll, m);
    bodyF += '</tr>';
  }
  function brkTable(list, nameFn) {
    if (!list || !list.length) return '<div style="text-align:center;padding:16px;color:#667;font-size:13px;">Нет данных для разбивки — проверьте фильтры или загрузите Sell out</div>';
    var h = '<table class="sds-pf"><thead><tr><th style="text-align:left;">' + nameFn + '</th><th>Рост</th>';
    for (var i = 0; i < ms.length; i++) h += '<th>' + SDS_PF_MONTHS[ms[i] - 1] + '</th>' + (sdsFcPct ? '<th style="font-size:10px;min-width:58px;">%</th>' : '');
    h += '</tr></thead><tbody>';
    var bd = '';
    list.forEach(function (g) {
      var gt = g.gr != null ? (g.gr > 0 ? '+' : '') + String((Math.round(g.gr * 1000) / 10).toFixed(1)).replace('.', ',') + '%' : '—';
      var gc = g.gr != null ? (g.gr > 0.0001 ? 'color:#1b7a2e;' : (g.gr < -0.0001 ? 'color:#b3261e;' : '')) : '';
      bd += '<tr><td class="pf-lab">' + pfEsc(g.dist + ' — ' + (g.region || g.dept)) + '</td><td class="pf-num" style="font-weight:600;' + gc + '">' + gt + '</td>';
      for (var mi1 = 0; mi1 < ms.length; mi1++) {
        var m1 = ms[mi1];
        var v1 = g.mod && g.mod[m1] != null ? Math.round(g.mod[m1]) : null;
        bd += v1 == null ? '<td class="pf-dash">—</td>' : '<td class="pf-num">' + pfFmt(v1) + '</td>';
        if (sdsFcPct) {
          var fv = (g.f && Number(g.f[m1])) || 0, pv = v1 != null ? v1 : 0;
          if (fv > 0 && pv > 0) {
            var gp = pv / fv - 1;
            var cp = gp > 0.0001 ? 'color:#1b7a2e;' : (gp < -0.0001 ? 'color:#b3261e;' : '');
            bd += '<td class="pf-num" style="font-size:11px;' + cp + '">' + (gp > 0 ? '+' : '') + (gp * 100).toFixed(1).replace('.', ',') + '%</td>';
          } else bd += '<td class="pf-dash">—</td>';
        }
      }
      bd += '</tr>';
    });
    if (list.length) {
      var fp = {}, ff = {};
      list.forEach(function (g) {
        for (var m1 = 1; m1 <= 12; m1++) { var v1 = g.mod && g.mod[m1] != null ? g.mod[m1] : 0; if (v1 > 0) fp[m1] = (fp[m1] || 0) + v1; }
        if (g.f) for (var m2 = 1; m2 <= 12; m2++) { var f2 = g.f[m2] || 0; if (f2 > 0) ff[m2] = (ff[m2] || 0) + f2; }
      });
      bd += '<tr style="background:rgba(27,122,46,0.05);"><td class="pf-lab" style="font-weight:700;">Рост, %</td><td></td>';
      for (var mi3 = 0; mi3 < ms.length; mi3++) {
        var m3 = ms[mi3];
        var p = fp[m3] || 0, f = ff[m3] || 0;
        if (!p || !f) { bd += '<td class="pf-dash">—</td>' + (sdsFcPct ? '<td class="pf-dash">—</td>' : ''); continue; }
        var gg = p / f - 1;
        var col = gg > 0.0001 ? 'color:#1b7a2e;' : (gg < -0.0001 ? 'color:#b3261e;' : '');
        var cell = '<td class="pf-num" style="font-weight:700;' + col + '">' + (gg > 0 ? '+' : '') + (gg * 100).toFixed(1).replace('.', ',') + '%</td>';
        bd += cell + (sdsFcPct ? cell : '');
      }
      bd += '</tr>';
    }
    return h + bd + '</tbody></table>';
  }
  var chart = '';
  if (mAll) {
    var mx = 0; for (var c = 1; c <= 12; c++) if (mAll[c]) mx = Math.max(mx, mAll[c]);
    chart = '<div style="margin-top:18px;"><div style="display:flex;gap:6px;align-items:flex-end;height:150px;">';
    for (var ci = 0; ci < ms.length; ci++) {
      var c2 = ms[ci];
      var v2 = mAll[c2] || 0;
      var h = mx ? Math.round(v2 / mx * 100) : 0;
      var lab = v2 >= 1e6 ? (Math.round(v2 / 1e5) / 10).toFixed(1).replace('.', ',') : pfFmt(Math.round(v2));
      var labSuf = v2 >= 1e6 ? ' млн' : '';
      chart += '<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;min-width:0;">'
        + '<span class="fc-bar-lab" style="font-size:11px;font-weight:600;color:#2e4d2e;white-space:nowrap;">' + lab + (labSuf ? '<span class="fc-lab-suf">' + labSuf + '</span>' : '') + '</span>'
        + '<div style="width:100%;background:linear-gradient(180deg,#2e7d32,#66a05a);border-radius:6px 6px 0 0;height:' + Math.max(4, h) + '%;" title="' + SDS_MONTH_RU[c2 - 1] + ': ' + pfFmt(Math.round(v2)) + '"></div>'
        + '</div>';
    }
    chart += '</div><div style="display:flex;gap:6px;margin-top:4px;">';
    for (var c3i = 0; c3i < ms.length; c3i++) chart += '<div style="flex:1;text-align:center;font-size:11px;color:#667;min-width:0;overflow:hidden;">'
      + '<span class="fc-mo-full">' + SDS_MONTH_RU[ms[c3i] - 1] + '</span><span class="fc-mo-short">' + String(SDS_MONTH_RU[ms[c3i] - 1] || '').slice(0, 3) + '</span></div>';
    chart += '</div>'
    + '<h4 style="margin:22px 0 8px;">Кривые прогноза</h4>'
    + sdsFcLineChart(mE, mR, mAll, fy, ms)
    + '</div>';
  }
  box.innerHTML = '<div class="section-card" style="margin-top:16px;">'
    + '<h3 class="section-title">🔮 Прогноз продаж</h3>'
    + '<div class="crm-filters" style="margin-bottom:10px;align-items:center;gap:8px;">'
    + '<div class="msf" data-msf="fcDist"></div><div class="msf" data-msf="fcRegion"></div><div class="msf" data-msf="fcDept"></div><div class="msf" data-msf="fcMonth"></div>'
    + '<button type="button" class="btn btn-primary btn-sm" style="font-weight:600;" onclick="sdsFcTogglePct()">' + (sdsFcPct ? '✕ Скрыть % роста' : '⊞ Показать % роста') + '</button>'
    + '<button class="btn btn-outline btn-sm" onclick="exportForecast()">⬇️ Скачать XLSX</button>' + '<button class="btn btn-outline btn-sm" onclick="fcResetFilters()">✕ Сбросить</button>'
    + '</div>'
    + statusHtml
    + '<details class="pf-note" style="margin:0 0 8px;border:1px solid var(--border);border-radius:8px;background:#f8fafc;padding:0;"><summary style="cursor:pointer;padding:8px 12px;font-size:13px;font-weight:600;color:var(--primary);user-select:none;list-style:none;">ℹ️ Описание модели прогноза <span style="color:var(--text-muted);font-weight:400;">(нажмите, чтобы раскрыть)</span></summary><p class="pf-note" style="margin:0;padding:0 12px 10px;">Модель: база — факт последнего полного отчётного года (' + factY + ' г.); годовой темп роста — средний по годовым переходам за последние 3 года (' + factY + '/' + (factY - 1) + ' и ' + (factY - 1) + '/' + (factY - 2) + '; при меньшей истории — по доступным годам), с гашением ×0,5, предел ±30%; распределение по месяцам — сезонные индексы (среднее каждого месяца за последние 3 года, нормированное на 12). Прогноз строится на 12 месяцев ' + fy + ' года — текущего календарного года; данные будущих лет не влияют на расчёт. Автоматический прогноз пересчитывается при каждой загрузке данных, если за год ещё нет зафиксированного снимка; зафиксированный снимок не меняется при новых импортах, а после наступления нового года прогноз строится автоматически. Зафиксировать прогноз могут администратор (ЭТМ и РС) и КАМ (свой дистрибутор); РП — просмотр. Кнопка «Пересчитать» строит и фиксирует прогноз на выбранный год (база — последний полный год факта). Кнопка «Правка цифр» позволяет администратору и КАМ вручную задать цифры по месяцам и зафиксировать их. Для пар без факта в отчётном году базовый прогноз рассчитывается по среднему объёму за последние 3 года с темпом роста дистрибутора и профилем помесячных продаж пары (или дистрибутора). Карточки «базовый прогноз» — реалистичный уровень по фактическим данным Sell out; блок «Цель» = база × (1 + рост к прогнозу), рост задают администратор и КАМ (КАМ — только по своему дистрибутору), видят все. Фильтр «Месяц» влияет только на отображение (таблицы и графики), не на расчёт модели.</p></details>'
    + '<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px;">'
    + sdsFcCardHtml('ЭТМ', gE, yE, distEmblem('ЭТМ'))
    + sdsFcCardHtml('Русский Свет', gR, yR, distEmblem('РС'))
    + sdsFcCardHtml('Всего', gAll, yAll, '')
    + '</div>'
    + '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:14px;padding:12px;border:2px dashed #2e7d32;border-radius:12px;background:rgba(46,125,50,0.04);">'
    + sdsFcCardHtmlGoal('ЭТМ', gE, yE, mkE)
    + sdsFcCardHtmlGoal('Русский Свет', gR, yR, mkR)
    + sdsFcCardHtmlGoalTotal(yE, yR, fE, fR, mkE, mkR)
    + fcGoalControlHtml()
    + '</div>'
    + '<h4 style="margin:14px 0 6px;">Основная таблица</h4><div class="table-container" id="fcTblMain" style="max-height:50vh;overflow:auto;">' + head + bodyF + '</tbody></table></div>'
    + '<h4 style="margin:6px 0 6px;">Разбивка по парам «дистрибьютор — регион»</h4><div class="table-scroll-outer"><div class="table-scroll-top" id="fcScrollRegTop"><div></div></div><div class="table-scroll-inner" id="fcTblReg" style="max-height:50vh;overflow:auto;">' + brkTable(glist, 'Дистрибьютор — регион', ms) + '</div></div>'
    + '<h4 style="margin:16px 0 6px;">Разбивка по парам «дистрибьютор — отдел»</h4><div class="table-scroll-outer"><div class="table-scroll-top" id="fcScrollDeptTop"><div></div></div><div class="table-scroll-inner" id="fcTblDept" style="max-height:50vh;overflow:auto;">' + brkTable(dlist, 'Дистрибьютор — отдел', ms) + '</div></div>'
    + chart
    + '<p class="pf-note" style="margin-top:10px;">Прогноз — ориентир: строится по фактическим данным Sell out. Автоматический прогноз пересчитывается при каждой загрузке, если за год нет зафиксированного снимка; зафиксированный снимок остаётся неизменным.</p>'
    + '</div>';
  renderMsf('fcDist'); renderMsf('fcRegion'); renderMsf('fcDept'); renderMsf('fcMonth');
  sdsFcSyncScroll();
  window.__fcExport = { fy: fy, ms: ms.slice(), mE: mE, mR: mR, mAll: mAll, fE: fE, fR: fR, fAll: fAll, mkE: mkE, mkR: mkR, glist: glist, dlist: dlist, pct: sdsFcPct, factYear: factY, distSel: (function () { try { var s = msfState.fcDist; if (!s || !s.size) return null; var arr = Array.from(s).map(function (d) { return String(d || '').trim(); }).filter(Boolean); return arr.length ? arr : null; } catch (eD) { return null; } })(), hasE: (yE != null), hasR: (yR != null) };
};
window.exportForecast = async function () {
  if (typeof XLSX === 'undefined') { try { await window.ensureXLSX(); } catch (eX) { uiAlert('Библиотека Excel не загрузилась'); return; } }
  const X = window.__fcExport || {};
  if (!X.fy || (!X.mAll && !X.glist && !X.dlist)) {
    const wrap0 = document.getElementById('fcTblMain');
    if (!wrap0) { uiAlert('Откройте вкладку «Прогноз» — таблица ещё не построена'); return; }
    const wb0 = XLSX.utils.book_new();
    const secs0 = [
      { id: 'fcTblMain', title: 'Прогноз — основная таблица', sheet: 'Прогноз' },
      { id: 'fcTblReg', title: 'Разбивка по парам «дистрибьютор — регион»', sheet: 'По регионам' },
      { id: 'fcTblDept', title: 'Разбивка по парам «дистрибьютор — отдел»', sheet: 'По отделам' }
    ];
    secs0.forEach(function (sc) {
      const wrap = document.getElementById(sc.id);
      if (!wrap || !wrap.querySelector('table')) return;
      const aoa = [[sc.title]];
      sdsTableToAoa(wrap.querySelector('table')).forEach(rw => aoa.push(rw));
      XLSX.utils.book_append_sheet(wb0, XLSX.utils.aoa_to_sheet(aoa), sc.sheet);
    });
    if (!wb0.SheetNames.length) { uiAlert('Нет данных для выгрузки'); return; }
    XLSX.writeFile(wb0, 'Прогноз_sellout.xlsx');
    return;
  }
  const ms = (Array.isArray(X.ms) && X.ms.length) ? X.ms.slice() : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const mkE = Number(X.mkE) || 0, mkR = Number(X.mkR) || 0;
  const dash = '—';
  const applyPct = function (ws, cols) {
    if (!ws['!ref']) return;
    const range = XLSX.utils.decode_range(ws['!ref']);
    for (let R = 1; R <= range.e.r; R++) {
      cols.forEach(function (C) {
        const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
        if (cell && typeof cell.v === 'number') cell.z = '+0.0%;-0.0%';
      });
    }
  };
  const wb = XLSX.utils.book_new();

  // --- Определение активного дистрибутора: фильтр интерфейса или естественное ограничение данных ---
  const actDists = (function () {
    let sel = null;
    if (Array.isArray(X.distSel) && X.distSel.length) {
      const arr = X.distSel.map(function (d) { return String(d || '').trim(); }).filter(Boolean);
      const hE = arr.some(function (d) { return d.indexOf('ЭТМ') !== -1; });
      const hR = arr.some(function (d) { return d.indexOf('ЭТМ') === -1; });
      if (hE && !hR) sel = ['ЭТМ']; else if (hR && !hE) sel = ['РС'];
    }
    if (!sel && X.hasE === true && X.hasR === false) sel = ['ЭТМ'];
    if (!sel && X.hasE === false && X.hasR === true) sel = ['РС'];
    return sel;
  })();
  const onlyOne = !!(actDists && actDists.length === 1);
  const dName = onlyOne ? actDists[0] : '';
  const dModel = onlyOne ? (dName === 'ЭТМ' ? X.mE : X.mR) : null;
  const dFact = onlyOne ? (dName === 'ЭТМ' ? X.fE : X.fR) : null;
  const dMk = onlyOne ? (dName === 'ЭТМ' ? mkE : mkR) : null;

  // --- Лист «Прогноз»: основная таблица ---
  const a1 = onlyOne
    ? [['Прогноз ' + X.fy + ' — дистрибутор ' + (dName === 'ЭТМ' ? 'ЭТМ' : 'РС (Русский Свет)') + ' (факт сравнения — ' + (X.factYear || '') + ' г.)'],
       ['Месяц', dName, 'Цель', 'Рост, %']]
    : [['Прогноз ' + X.fy + ' — основная таблица (факт сравнения — ' + (X.factYear || '') + ' г.)'],
       ['Месяц', 'ЭТМ', 'РС', 'ВСЕГО', 'Цель', 'Рост, %']];
  const sE = { s: 0, has: false }, sR = { s: 0, has: false }, sA = { s: 0, has: false }, sC = { s: 0, has: false }, sF = { s: 0, has: false };
  ms.forEach(function (m) {
    if (onlyOne) {
      const v = dModel && dModel[m] != null ? Math.round(dModel[m]) : null;
      const t = v != null ? Math.round(v * (1 + dMk)) : null;
      const f = Number(dFact && dFact[m]) || 0;
      const g = (v != null && v > 0 && f > 0) ? v / f - 1 : dash;
      a1.push([SDS_MONTH_RU[m - 1] + ' ' + X.fy, v == null ? dash : v, t == null ? dash : t, g]);
      if (v != null) { sA.s += v; sA.has = true; }
      if (t != null) { sC.s += t; sC.has = true; }
      if (f > 0) { sF.s += f; sF.has = true; }
    } else {
      const vE = X.mE && X.mE[m] != null ? Math.round(X.mE[m]) : null;
      const vR = X.mR && X.mR[m] != null ? Math.round(X.mR[m]) : null;
      const vA = X.mAll && X.mAll[m] != null ? Math.round(X.mAll[m]) : null;
      const tE = X.mE && X.mE[m] != null ? X.mE[m] * (1 + mkE) : null;
      const tR = X.mR && X.mR[m] != null ? X.mR[m] * (1 + mkR) : null;
      const tA = (tE != null || tR != null) ? Math.round((tE || 0) + (tR || 0)) : null;
      const fA = Number(X.fAll && X.fAll[m]) || 0;
      const g = (vA != null && vA > 0 && fA > 0) ? vA / fA - 1 : dash;
      a1.push([SDS_MONTH_RU[m - 1] + ' ' + X.fy, vE == null ? dash : vE, vR == null ? dash : vR, vA == null ? dash : vA, tA == null ? dash : tA, g]);
      if (vE != null) { sE.s += vE; sE.has = true; }
      if (vR != null) { sR.s += vR; sR.has = true; }
      if (vA != null) { sA.s += vA; sA.has = true; }
      if (tA != null) { sC.s += tA; sC.has = true; }
      if (fA > 0) { sF.s += fA; sF.has = true; }
    }
  });
  const gY = (sA.has && sF.has && sA.s > 0 && sF.s > 0) ? sA.s / sF.s - 1 : dash;
  if (onlyOne) a1.push(['Итого ' + X.fy, sA.has ? sA.s : dash, sC.has ? sC.s : dash, gY]);
  else a1.push(['Итого ' + X.fy, sE.has ? sE.s : dash, sR.has ? sR.s : dash, sA.has ? sA.s : dash, sC.has ? sC.s : dash, gY]);
  const ws1 = XLSX.utils.aoa_to_sheet(a1);
  ws1['!cols'] = onlyOne
    ? [{ wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 10 }]
    : [{ wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 10 }];
  applyPct(ws1, onlyOne ? [3] : [5]);
  XLSX.utils.book_append_sheet(wb, ws1, 'Прогноз');

  // --- Листы разбивок: по регионам и по отделам ---
  const mkBrk = function (list, nameCol, sheetName) {
    const aoa = [['Разбивка по парам «дистрибьютор — ' + nameCol + '»' + (actDists && actDists.length === 1 ? ' — дистрибутор ' + actDists[0] : '') + ' — прогноз ' + X.fy + ' г. (факт сравнения — ' + (X.factYear || '') + ' г.)']];
    const head = ['Дистрибьютор — ' + nameCol, 'Рост (год), %'];
    ms.forEach(function (m) { head.push(SDS_PF_MONTHS[m - 1], SDS_PF_MONTHS[m - 1] + ', %'); });
    aoa.push(head);
    const totP = {}, totF = {};
    (list || []).forEach(function (g) {
      const row = [String(g.dist || '') + ' — ' + String(g.region || g.dept || ''), (g.gr != null && isFinite(g.gr)) ? g.gr : dash];
      ms.forEach(function (m) {
        const v = g.mod && g.mod[m] != null ? Math.round(g.mod[m]) : null;
        const f = (g.f && Number(g.f[m])) || 0;
        const gp = (v != null && v > 0 && f > 0) ? v / f - 1 : dash;
        row.push(v == null ? dash : v, gp);
        if (v != null) totP[m] = (totP[m] || 0) + v;
        if (f > 0) totF[m] = (totF[m] || 0) + f;
      });
      aoa.push(row);
    });
    if (list && list.length) {
      let tP = 0, tF = 0;
      ms.forEach(function (m) { tP += totP[m] || 0; tF += totF[m] || 0; });
      const gYear = (tP > 0 && tF > 0) ? tP / tF - 1 : dash;
      const rowG = ['Рост, %', gYear];
      const rowT = ['Прогноз, итого', gYear];
      ms.forEach(function (m) {
        const p = totP[m] || 0, f = totF[m] || 0;
        const gm = (p > 0 && f > 0) ? p / f - 1 : dash;
        rowG.push(gm, gm);
        rowT.push(p > 0 ? p : dash, gm);
      });
      aoa.push(rowG);
      aoa.push(rowT);
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const pctCols = [1];
    ms.forEach(function (_, i) { pctCols.push(3 + i * 2); });
    ws['!cols'] = [{ wch: 34 }, { wch: 13 }].concat(Array(ms.length * 2).fill({ wch: 14 }));
    applyPct(ws, pctCols);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  };
  const distFilter = function (g) { return !actDists || actDists.indexOf(String(g.dist || '').trim()) !== -1; };
  mkBrk((X.glist || []).filter(distFilter), 'регион', 'По регионам');
  mkBrk((X.dlist || []).filter(distFilter), 'отдел', 'По отделам');
  XLSX.writeFile(wb, 'Прогноз_sellout' + (X.fy ? '_' + X.fy : '') + (actDists && actDists.length === 1 ? '_' + actDists[0] : '') + '.xlsx');
};

})();

