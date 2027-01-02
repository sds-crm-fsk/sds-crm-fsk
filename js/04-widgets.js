/* ================= PICKER WIDGET ================= */
function createPickerWidget(opts) {
  const { key, inputId, chipsId, dropdownId, containerId, getOptions, onChange, allowSelf, single } = opts;
  const input = document.getElementById(inputId);
  const chips = document.getElementById(chipsId);
  const dropdown = document.getElementById(dropdownId);
  const container = document.getElementById(containerId);
  if (!input || !chips || !dropdown || !container) return;
  const w = { selected: [] };
  w.setSelected = function (list) {
    w.selected = Array.isArray(list) ? list.slice() : [];
    renderChips(); input.value = ''; closeDropdown(); if (onChange) onChange(w.selected);
  };
  w.getSelected = function () { return w.selected.slice(); };
  pickerWidgets[key] = w;
  function displayName(email) {
    const options = getOptions() || [];
    const found = options.find(o => (typeof o === 'string' ? o : o.email) === email);
    if (found && typeof found === 'object') {
      const full = `${found.lastName || ''} ${found.firstName || ''}`.trim();
      return full || found.email;
    }
    return email;
  }
  function renderChips() {
    chips.innerHTML = w.selected.map(email =>
      `<span class="observer-chip">${escapeHtml(displayName(email))}<button type="button" class="chip-x" onclick="pickerWidgets['${key}'].remove('${escapeHtml(email)}')">×</button></span>`
    ).join('');
  }
  w.remove = function (email) {
    w.selected = w.selected.filter(e => e !== email);
    renderChips(); if (onChange) onChange(w.selected); input.focus();
  };
  function openDropdown(query) {
    const q = String(query || '').toLowerCase().trim();
    const me = String(state.email || '').toLowerCase();
    const options = getOptions() || [];
    const filtered = options
      .filter(o => { const e = typeof o === 'string' ? o : o.email; return allowSelf || e.toLowerCase() !== me; })
      .filter(o => { const e = typeof o === 'string' ? o : o.email; return !w.selected.includes(e); })
      .filter(o => {
        if (!q) return true;
        if (typeof o === 'string') return o.toLowerCase().includes(q);
        const full = `${o.lastName || ''} ${o.firstName || ''}`.toLowerCase();
        return o.email.toLowerCase().includes(q) || full.includes(q);
      });
    if (filtered.length === 0) { dropdown.innerHTML = '<div class="observer-option no-match">Нет совпадений</div>'; dropdown.classList.remove('hidden'); return; }
    dropdown.innerHTML = filtered.slice(0, 50).map(o => {
      if (typeof o === 'string') return `<div class="observer-option" onmousedown="event.preventDefault()" onclick="pickerWidgets['${key}'].pick('${escapeHtml(o)}')">${escapeHtml(o)}</div>`;
      const full = `${o.lastName || ''} ${o.firstName || ''}`.trim() || o.email;
      return `<div class="observer-option" onmousedown="event.preventDefault()" onclick="pickerWidgets['${key}'].pick('${escapeHtml(o.email)}')"><div style="font-weight:600;">${escapeHtml(full)}</div><div style="font-size:11px;color:var(--text-muted);">${escapeHtml(o.email)}</div></div>`;
    }).join('');
    dropdown.classList.remove('hidden');
  }
  function closeDropdown() { dropdown.classList.add('hidden'); }
  w.closeDropdown = closeDropdown;
  w.pick = function (email) {
    if (single) w.selected = [];
    if (!w.selected.includes(email)) w.selected.push(email);
    renderChips(); if (onChange) onChange(w.selected); input.value = ''; closeDropdown();
    if (!single) input.focus();
  };
  function commitInput() {
    const val = input.value.trim().replace(/,$/, '');
    if (!val) return;
    const me = String(state.email || '').toLowerCase();
    const options = getOptions() || [];
    const candidates = options.filter(o => {
      const e = typeof o === 'string' ? o : o.email;
      return (allowSelf || e.toLowerCase() !== me) && !w.selected.includes(e);
    });
    const exact = candidates.find(o => { const e = typeof o === 'string' ? o : o.email; return e.toLowerCase() === val.toLowerCase(); });
    if (exact) { w.pick(typeof exact === 'string' ? exact : exact.email); return; }
    const matches = candidates.filter(o => {
      if (typeof o === 'string') return o.toLowerCase().includes(val.toLowerCase());
      const full = `${o.lastName || ''} ${o.firstName || ''}`.toLowerCase();
      return o.email.toLowerCase().includes(val.toLowerCase()) || full.includes(val.toLowerCase());
    });
    if (matches.length === 1) { const m = matches[0]; w.pick(typeof m === 'string' ? m : m.email); return; }
    if (matches.length > 1) { openDropdown(val); return; }
    if (typeof showTaskMsg === 'function') showTaskMsg('error', `Пользователь «${val}» не найден`);
  }
  input.addEventListener('input', () => openDropdown(input.value));
  input.addEventListener('focus', () => openDropdown(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commitInput(); }
    else if (e.key === ',') { e.preventDefault(); commitInput(); }
    else if (e.key === 'Backspace' && input.value === '' && w.selected.length > 0) { w.selected.pop(); renderChips(); if (onChange) onChange(w.selected); }
    else if (e.key === 'Escape') closeDropdown();
  });
  document.addEventListener('click', (e) => { if (!container.contains(e.target)) closeDropdown(); });
  renderChips();
  return w;
}

/* ================= МУЛЬТИСЕЛЕКТ-ФИЛЬТРЫ ================= */
const msfState = { region:new Set(), city:new Set(), office:new Set(), distributor:new Set(), author:new Set(),
  clientStatus:new Set(), deadline:new Set(), rpDist:new Set(), rpEmail:new Set(), soDist:new Set(), soYear:new Set(), soMonth:new Set(),
  soDDist:new Set(), soRegion:new Set(), soDept:new Set(), soDYear:new Set(), soDMonth:new Set(), soMxDept:new Set(), soMxRegion:new Set(), prDirection:new Set(), prStatus:new Set(), prBranch:new Set(), prEmployee:new Set(), prNumber:new Set(), prName:new Set(), prOrder:new Set(), prPotential:new Set(), prAmount:new Set(), prDeadline:new Set(), prClient:new Set(), prManager:new Set(), prComment:new Set() };
const msfSearchQ = {};
const msfOptions = {};
const MSF_SEARCH_KEYS = { soRegion:1, soDept:1, soMxRegion:1, soMxDept:1, prEmployee:1, prNumber:1, prName:1, prOrder:1, prClient:1, prManager:1, prComment:1, pfRegion:1, fcRegion:1, fcDept:1 };
const MONTH_NAMES_RU = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
function soMonthName(m) { const n = Number(m); return (n >= 1 && n <= 12) ? MONTH_NAMES_RU[n - 1] : String(m || ''); }
const MSF_LABELS = { region:'Регион', city:'Город', office:'Офис продаж', distributor:'Дистрибьютор', author:'РП (автор)',
  clientStatus:'Статус клиента', deadline:'Дедлайн', rpDist:'Дистрибьютор', rpEmail:'РП', soDist:'Дистрибьютор', soYear:'Год', soMonth:'Месяц',
  soDDist:'Дистрибьютор', soRegion:'Регион', soDept:'Отдел', soDYear:'Год', soDMonth:'Месяц', soMxDept:'Отдел', soMxRegion:'Регион', pfDist:'Дистрибьютор', pfRegion:'Регион', fcDist:'Дистрибьютор', fcRegion:'Регион', fcDept:'Отдел', fcMonth:'Месяц', prDirection:'Направление', prStatus:'Статус', prBranch:'Филиал', prEmployee:'Сотрудник', prNumber:'№ проекта', prName:'Наименование', prOrder:'№ заказа', prPotential:'Потенциал', prAmount:'Сумма заказа', prDeadline:'Срок реализации', prClient:'Клиент', prManager:'Менеджер дистрибьютора', prComment:'Комментарий' };
 const MSF_DEADLINES = [['overdue','⚠️ Просрочено'],['today','Сегодня'],['week','📅 На этой неделе'],['month','📆 В этом месяце'],['none','Без дедлайна']];

function soDetailBase() {
  const q = (document.getElementById('soSearch').value || '').toLowerCase().trim();
  return selloutCache.filter(row => {
    if (!selloutVisible(row)) return false;
    if (!msfMatch('soDist', row.distributor)) return false;
    if (!msfMatch('soYear', String(row.year || ''))) return false;
    if (!msfMatch('soMonth', String(row.month || ''))) return false;
    if (q) {
      const hay = [row.region, row.department, row.distributor].map(v => String(v || '')).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}


function msfValues(key) {
  const uniq = arr => [...new Set(arr.filter(Boolean))].sort((a,b) => String(a).localeCompare(String(b),'ru'));
  switch (key) {
    case 'pfDist': case 'fcDist': return (state.role === 'kam_etm') ? ['ЭТМ'] : (state.role === 'kam_rs') ? ['РС'] : uniq(selloutCache.map(s => s.distributor));
    case 'pfRegion': return uniq(selloutCache.filter(s => msfMatch('pfDist', s.distributor)).map(s => s.region));
    case 'fcRegion': return uniq(selloutCache.filter(s => msfMatch('fcDist', s.distributor)).map(s => s.region));
    case 'fcDept': return uniq(selloutCache
      .filter(s => msfMatch('fcDist', s.distributor) && msfMatch('fcRegion', s.region))
      .map(s => s.department));

    case 'fcMonth': return MONTH_NAMES_RU.map((_, i) => String(i + 1));
    case 'region': return uniq(crmCache.map(r => r.region));
    case 'city': return uniq(crmCache.map(r => r.city));
    case 'office': return uniq(crmCache.map(r => r.office));
    case 'distributor': return (state.role === 'kam_etm') ? ['ЭТМ'] : (state.role === 'kam_rs') ? ['РС'] : ['ЭТМ','РС'];
    case 'author': return uniq(crmCache.map(r => r.author));
    case 'clientStatus': return CLIENT_STATUSES.slice();
    case 'deadline': return MSF_DEADLINES.map(x => x[0]);
    case 'rpDist': return ['ЭТМ','РС'];
    case 'rpEmail': return uniq(rpCardsCache.map(c => c.rpEmail));
    case 'soDist': return uniq(selloutCache.map(s => s.distributor));
    case 'soYear': return uniq(selloutCache.map(s => String(s.year || '')));
    case 'soMonth': return uniq(selloutCache.map(s => String(s.month || ''))).sort((a,b) => Number(a) - Number(b));
    case 'soDDist': return uniq(soDetailBase()
      .filter(s => msfMatch('soRegion', s.region) && msfMatch('soDept', s.department))
      .map(s => s.distributor));
    case 'soRegion': return uniq(soDetailBase()
      .filter(s => msfMatch('soDDist', s.distributor))
      .map(s => s.region));

    case 'soDept': {
      const regs = msfState.soRegion;
      return uniq(soDetailBase()
        .filter(s => !regs || regs.size === 0 || regs.has(String(s.region)))
        .map(s => s.department));
    }
    case 'soDYear': return uniq(soDetailBase()
      .filter(s => msfMatch('soRegion', s.region) && msfMatch('soDept', s.department))
      .map(s => String(s.year || '')));
    case 'soDMonth': return uniq(soDetailBase()
      .filter(s => msfMatch('soRegion', s.region) && msfMatch('soDept', s.department) && msfMatch('soDYear', String(s.year || '')))
      .map(s => String(s.month || ''))).sort((a,b) => Number(a) - Number(b));
       case 'soMxRegion': return uniq(soDetailBase().map(s => s.region));
    case 'soMxDept': {
      const regsMx = msfState.soMxRegion;
      return uniq(soDetailBase()
        .filter(s => !regsMx || regsMx.size === 0 || regsMx.has(String(s.region)))
        .map(s => s.department));
    }


    case 'prDirection': case 'prStatus': case 'prBranch':
    case 'prEmployee': case 'prNumber': case 'prName': case 'prOrder':
    case 'prPotential': case 'prAmount': case 'prDeadline': case 'prClient':
    case 'prManager': case 'prComment':
      return uniq(prFilterList().map(p => prFilterValue(key, p)));
    default: return [];
  }
}

function prFilterKeys() { return ['prDirection','prStatus','prBranch','prEmployee','prNumber','prName','prOrder','prPotential','prAmount','prDeadline','prClient','prManager','prComment']; }
function prFilterList() { return projectsCache.filter(projectVisible); }
function prFilterValue(key, p) {
  switch (key) {
    case 'prDirection': return String(p.direction || 'РС');
    case 'prStatus': return String(p.status || '');
    case 'prBranch': return String(p.branch || '');
    case 'prEmployee': return String(p.employee || '') || '—';
    case 'prNumber': return String(p.number || '') || '—';
    case 'prName': return String(p.name || '') || '—';
    case 'prOrder': return String(p.orderNumber || '') || '—';
    case 'prPotential': return fmtProjectMoney(p.potential) || '—';
    case 'prAmount': return fmtProjectMoney(p.amount) || '—';
    case 'prDeadline': return String(p.deadline || '') || '—';
    case 'prClient': return String(p.client || '') || '—';
    case 'prManager': return String(p.manager || '') || '—';
    case 'prComment': return String(p.comment || '') || '—';
  }
  return '';
}
function prVisibleList() {
  const q = (document.getElementById('prSearch').value || '').toLowerCase().trim();
  return projectsCache.filter(p => {
    if (!projectVisible(p)) return false;
    for (const k of prFilterKeys()) if (!msfMatch(k, prFilterValue(k, p))) return false;
    if (q) {
      const hay = [p.name, p.client, p.manager, p.number, p.orderNumber, p.branch, p.employee, p.status, p.comment]
        .map(v => String(v || '')).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function msfOptionLabel(key, val) {
  if (key === 'deadline') { const f = MSF_DEADLINES.find(x => x[0] === val); return f ? f[1] : val; }
  if (key === 'author' || key === 'rpEmail') return getUserDisplayName(val);
  if (key === 'soMonth' || key === 'soDMonth' || key === 'fcMonth') return soMonthName(val);
  if (key === 'prComment') return truncatePr(val, 60);
  return val;
}
function renderMsf(key) {
  const host = document.querySelector(`.msf[data-msf="${key}"]`);
  const panelEl = document.getElementById('msfPanel_' + key);
  const wasOpen = window.__msfOpen && !!window.__msfOpen[key] || !!(panelEl && !panelEl.classList.contains('hidden'));
  if (!host) return;
  const sel = msfState[key] || new Set();
  const values = msfValues(key);
  msfOptions[key] = values;
  const label = MSF_LABELS[key] || key;
  const btnText = sel.size === 0 ? `Все: ${label}`
    : (sel.size === 1 && (key === 'soDMonth' || key === 'soMonth' || key === 'soDYear' || key === 'soYear' || key === 'fcMonth')) ? `${label}: ${msfOptionLabel(key, [...sel][0])}`
    : `${label}: ${sel.size}`;
  host.innerHTML = `
    <button type="button" class="msf-btn ${sel.size ? 'active' : ''}" onclick="toggleMsfPanel('${key}', event)">
      <span>${escapeHtml(btnText)}</span><span style="font-size:10px;">▼</span>
    </button>
        <div class="msf-panel ${wasOpen ? '' : 'hidden'}" id="msfPanel_${key}">
            <div class="msf-tools">
        <button type="button" onclick="msfSelectAll('${key}')">Все</button>
        <button type="button" onclick="msfClear('${key}')">Снять</button>
        <button type="button" onclick="closeMsfPanel('${key}')" style="margin-left:auto;">✓ Готово</button>
      </div>
      ${MSF_SEARCH_KEYS[key] ? `<input type="text" class="msf-search" placeholder="🔍 Поиск..." value="${escapeHtml(msfSearchQ[key] || '')}" oninput="msfSearch('${key}', this.value)">` : ''}
      <div class="msf-list">
        ${values.length === 0 ? '<div class="msf-empty">Нет данных</div>' : values.map((v, i) => `
          <label class="msf-opt">
            <input type="checkbox" ${sel.has(String(v)) ? 'checked' : ''} onchange="msfToggleIdx('${key}',${i},this.checked)">
            <span>${escapeHtml(msfOptionLabel(key, v))}</span>
          </label>`).join('')}
      </div>
      ${MSF_SEARCH_KEYS[key] ? '<div class="msf-empty msf-search-empty" style="display:none;">Не найдено</div>' : ''}
    </div>`;
  if (MSF_SEARCH_KEYS[key] && msfSearchQ[key]) msfSearch(key, msfSearchQ[key]);
}
function msfSearch(key, q) {
  msfSearchQ[key] = q;
  const panel = document.getElementById('msfPanel_' + key);
  if (!panel) return;
  const nq = String(q || '').trim().toLowerCase();
  const opts = panel.querySelectorAll('.msf-opt');
  let visible = 0;
  opts.forEach(lb => {
    const show = !nq || lb.textContent.toLowerCase().includes(nq);
    lb.style.display = show ? '' : 'none';
    if (show) visible++;
  });
  const empty = panel.querySelector('.msf-search-empty');
  if (empty) empty.style.display = visible === 0 ? '' : 'none';
}
function toggleMsfPanel(key, ev) {
  if (ev) ev.stopPropagation();
  const panel = document.getElementById('msfPanel_' + key);
  if (!panel) return;
  const willShow = panel.classList.contains('hidden');
  document.querySelectorAll('.msf-panel').forEach(p => p.classList.add('hidden'));
  window.__msfOpen = window.__msfOpen || {};
  if (willShow) { panel.classList.remove('hidden'); window.__msfOpen[key] = true; }
  else window.__msfOpen[key] = false;
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.msf')) {
    document.querySelectorAll('.msf-panel').forEach(p => p.classList.add('hidden'));
    window.__msfOpen = window.__msfOpen || {};
    Object.keys(window.__msfOpen).forEach(k => window.__msfOpen[k] = false);
  }
});

function closeMsfPanel(key) {
  const panel = document.getElementById('msfPanel_' + key);
  if (panel) panel.classList.add('hidden');
  window.__msfOpen = window.__msfOpen || {};
  window.__msfOpen[key] = false;
}

function msfToggle(key, val, checked) {
  if (!msfState[key]) msfState[key] = new Set();
  if (checked) msfState[key].add(String(val)); else msfState[key].delete(String(val));
  renderMsf(key);
  msfAfterChange(key);
}
function msfToggleIdx(key, idx, checked) {
  const v = String((msfOptions[key] || [])[idx]);
  if (v === 'undefined' || v === 'null') return;
  msfToggle(key, v, checked);
}
function clearPrFilters() {
  prFilterKeys().forEach(k => { msfState[k] = new Set(); renderMsf(k); });
  prPage = 1;
  renderProjects();
}
function msfSelectAll(key) {
  msfState[key] = new Set(msfValues(key).map(String));
  renderMsf(key); msfAfterChange(key);
}
function msfClear(key) {
  msfState[key] = new Set();
  renderMsf(key); msfAfterChange(key);
}
function msfAfterChange(key) {
  if (key === 'pfDist' || key === 'pfRegion') {
    const availR = new Set(msfValues('pfRegion').map(String));
    (msfState.pfRegion || new Set()).forEach(v => { if (!availR.has(v)) msfState.pfRegion.delete(v); });
    renderMsf('pfRegion');
    if (window.renderPlanFact) window.renderPlanFact();
    return;
  }
  if (key === 'fcDist' || key === 'fcRegion' || key === 'fcDept' || key === 'fcMonth') {
    const availR2 = new Set(msfValues('fcRegion').map(String));
    (msfState.fcRegion || new Set()).forEach(v => { if (!availR2.has(v)) msfState.fcRegion.delete(v); });
    renderMsf('fcRegion');
    const availD2 = new Set(msfValues('fcDept').map(String));
    (msfState.fcDept || new Set()).forEach(v => { if (!availD2.has(v)) msfState.fcDept.delete(v); });
    renderMsf('fcDept');
    if (window.renderForecast) window.renderForecast();
    return;
  }

    if (key === 'soDDist' || key === 'soRegion' || key === 'soDept' || key === 'soDYear') {
    const chain = key === 'soDDist' ? ['soRegion','soDept','soDYear','soDMonth']
                : key === 'soRegion' ? ['soDept','soDYear','soDMonth']
                : key === 'soDept' ? ['soDYear','soDMonth'] : ['soDMonth'];

    chain.forEach(child => {
      const avail = new Set(msfValues(child).map(String));
      (msfState[child] || new Set()).forEach(v => { if (!avail.has(v)) msfState[child].delete(v); });
      renderMsf(child);
    });
  }
  if (key === 'soMxRegion' || key === 'soMxDept') {
    const availMx = new Set(msfValues('soMxDept').map(String));
    (msfState.soMxDept || new Set()).forEach(v => { if (!availMx.has(v)) msfState.soMxDept.delete(v); });
  }
  if (key.startsWith('pr')) { prPage = 1; renderProjects(); return; }
  if (key.startsWith('rp')) { renderRpCards(); return; }
  if (key.startsWith('so')) { renderSellout(); return; }
  if (crmViewMode === 'kanban') renderKanban(); else renderCrmTable();
}

function clearAllMsf() {
  Object.keys(msfState).forEach(k => { msfState[k] = new Set(); renderMsf(k); });
  if (crmViewMode === 'kanban') renderKanban(); else renderCrmTable();
  renderRpCards(); renderSellout(); prPage = 1; renderProjects();
}
function initMsfFilters() {
  document.querySelectorAll('.msf[data-msf]').forEach(el => renderMsf(el.dataset.msf));
}
function msfMatch(key, value) {
  const sel = msfState[key];
  if (!sel || sel.size === 0) return true;
  return sel.has(String(value === null || value === undefined ? '' : value));
}
function msfDeadlineMatch(deadlineStr) {
  const sel = msfState.deadline;
  if (!sel || sel.size === 0) return true;
  const d = parseDeadline(deadlineStr);
  const t = todayStart();
  const wb = weekBounds(), mb = monthBounds();
  for (const kind of sel) {
    if (kind === 'none') { if (!d) return true; continue; }
    if (!d) continue;
    if (kind === 'overdue' && d < t) return true;
    if (kind === 'today' && d.getTime() === t.getTime()) return true;
    if (kind === 'week' && d >= wb.start && d <= wb.end) return true;
    if (kind === 'month' && d >= mb.start && d <= mb.end) return true;
  }
  return false;
}
function applyDeadlineFilter(kind) {
  const sel = msfState.deadline;
  if (sel.size === 1 && sel.has(kind)) msfState.deadline = new Set();
  else msfState.deadline = new Set([kind]);
  renderMsf('deadline');
  if (crmViewMode === 'kanban') renderKanban(); else renderCrmTable();
}

