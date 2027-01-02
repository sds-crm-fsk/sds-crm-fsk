/* ================= УЧЕТ ПРОЕКТОВ ================= */
const PROJECT_STATUS_LIST = ['Не зарегистрирован','Зарегистрирован','Зарегистрирован за другим партнёром','В работе','Выигран','Проигран','Отложен','Отменён'];
function normPrName(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }

async function loadProjects(silent) {
  const status = document.getElementById('projectsStatus');
  if (status) { status.className = 'status-badge loading'; status.textContent = '⏳ Загрузка...'; }
  try {
    const r = await apiPost({ action: 'project.list', token: state.token });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    projectsCache = r.rows || [];
    if (status) { status.className = 'status-badge online'; status.textContent = '✅ Проектов: ' + projectsCache.length; }
  } catch (e) {
    if (status) { status.className = 'status-badge offline'; status.textContent = '❌ ' + e.message; }
  }
  renderProjects();
}

function projectVisible(p) {
  const r = state.role;
  if (r === 'admin') return true;
  if (r === 'kam_etm') return String(p.direction || '').toUpperCase() === 'ЭТМ';
  if (r === 'kam_rs') return String(p.direction || '').toUpperCase() === 'РС';
  if (r === 'rp') {
    const me = String(state.email || '').toLowerCase();
    const ee = String(p.employeeEmail || '').toLowerCase();
    if (ee) return ee === me;
    const myName = normPrName(((state.lastName || '') + ' ' + (state.firstName || '')));
    return !!myName && normPrName(p.employee) === myName;
  }
  return false;
}

function canEditProjectRow(p) {
  const r = state.role;
  if (r === 'admin') return true;
  if (r === 'kam_etm') return String(p.direction || '').toUpperCase() === 'ЭТМ';
  if (r === 'kam_rs') return String(p.direction || '').toUpperCase() === 'РС';
  if (r === 'rp') {
    const me = String(state.email || '').toLowerCase();
    const ee = String(p.employeeEmail || '').toLowerCase();
    if (ee) return ee === me;
    const myName = normPrName(((state.lastName || '') + ' ' + (state.firstName || '')));
    return !!myName && normPrName(p.employee) === myName;
  }
  return false;
}

function projectStatusBadge(s) {
  if (!s) return '<span style="color:var(--text-muted);">—</span>';
  const v = String(s).toLowerCase();
  let bg = '#e2e8f0', fg = '#334155';
  if (v.includes('выигран')) { bg = '#ecfdf5'; fg = '#047857'; }
  else if (v.includes('проигран') || v.includes('другим партн')) { bg = '#fef2f2'; fg = '#b91c1c'; }
  else if (v.includes('в работе')) { bg = '#fffbeb'; fg = '#92400e'; }
  else if (v.includes('зарегистрирован') && !v.includes('другим')) { bg = '#eff6ff'; fg = '#1d4ed8'; }
  return `<span style="display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:600;background:${bg};color:${fg};white-space:nowrap;">${escapeHtml(s)}</span>`;
}

function fmtProjectMoney(n) {
  n = Number(n) || 0;
  return n ? n.toLocaleString('ru-RU') : '';
}

function truncatePr(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n) + '…' : s;
}

function renderProjects() {
  if (!document.getElementById('projectsBody')) return;
  const clearBtn = document.getElementById('prClearBtn');
  if (clearBtn) clearBtn.style.display = state.role === 'admin' ? '' : 'none';
  prFilterKeys().forEach(renderMsf);

  // подсказки для полей
  const fill = (id, vals) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = vals.map(v => `<option value="${escapeHtml(v)}">`).join('');
  };
  fill('prStatusList', Array.from(new Set(PROJECT_STATUS_LIST.concat(projectsCache.map(p => p.status).filter(Boolean)))));
  fill('prBranchList', Array.from(new Set(projectsCache.map(p => p.branch).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ru')));
  fill('prEmployeeList', Array.from(new Set(projectsCache.map(p => p.employee).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ru')));

  const list = prVisibleList();
  list.sort((a, b) => String(b.deadline || '').localeCompare(String(a.deadline || ''), 'ru', { numeric: true }));

  const sumPot = list.reduce((s, p) => s + (Number(p.potential) || 0), 0);
  const sumAmt = list.reduce((s, p) => s + (Number(p.amount) || 0), 0);

  const totalPages = Math.max(1, Math.ceil(list.length / PR_PAGE_SIZE));
  if (prPage > totalPages) prPage = totalPages;
  const pageItems = list.slice((prPage - 1) * PR_PAGE_SIZE, prPage * PR_PAGE_SIZE);
  const totals = document.getElementById('projectsTotals');
  totals.classList.remove('hidden');
  totals.innerHTML = `Проектов: <b>${list.length}</b> · Потенциал: <b>${fmtProjectMoney(sumPot)} ₽</b> · Сумма заказов: <b>${fmtProjectMoney(sumAmt)} ₽</b>`;

  const tbody = document.getElementById('projectsBody');
  tbody.innerHTML = pageItems.map(p => {
    const canEdit = canEditProjectRow(p);
    const actions = canEdit
      ? `<button class="btn btn-outline btn-sm" onclick="openProjectModal('${escapeHtml(p.id)}')">✏️</button>
         <button class="btn btn-danger btn-sm" onclick="deleteProjectRow('${escapeHtml(p.id)}')">🗑</button>`
      : '';
    const dirColor = String(p.direction).toUpperCase() === 'ЭТМ' ? 'var(--etm-color)' : 'var(--rs-color)';
    return `<tr>
      <td style="text-align:left;white-space:nowrap;"><span style="display:inline-block;padding:1px 6px;border-radius:8px;font-size:10px;font-weight:700;background:${dirColor};color:#fff;margin-right:6px;">${escapeHtml(p.direction || 'РС')}</span>${escapeHtml(p.employee || '—')}</td>
      <td style="text-align:left;">${escapeHtml(p.number || '')}</td>
      <td style="text-align:left;" title="${escapeHtml(p.name)}">${escapeHtml(truncatePr(p.name, 40))}</td>
      <td style="text-align:left;">${projectStatusBadge(p.status)}</td>
      <td style="text-align:left;">${escapeHtml(p.orderNumber || '')}</td>
      <td class="num">${fmtProjectMoney(p.potential)}</td>
      <td class="num">${fmtProjectMoney(p.amount)}</td>
      <td style="text-align:left;">${escapeHtml(p.deadline || '')}</td>
      <td style="text-align:left;">${escapeHtml(truncatePr(p.client, 30))}</td>
      <td style="text-align:left;">${escapeHtml(p.manager || '')}</td>
      <td style="text-align:left;">${escapeHtml(p.branch || '')}</td>
      <td style="text-align:left;font-size:12px;" title="${escapeHtml(p.comment)}">${escapeHtml(truncatePr(p.comment, 50))}</td>
      <td><div class="row-actions">${actions}</div></td>
    </tr>`;
  }).join('');
  document.getElementById('projectsEmpty').style.display = pageItems.length ? 'none' : 'block';
  renderProjectsPager(list.length);
}

/* ================= ПАГИНАЦИЯ ПРОЕКТОВ ================= */
function renderProjectsPager(total) {
  const pager = document.getElementById('projectsPager');
  if (!pager) return;
  if (total <= PR_PAGE_SIZE) { pager.innerHTML = ''; pager.classList.add('hidden'); return; }
  const totalPages = Math.ceil(total / PR_PAGE_SIZE);
  if (prPage > totalPages) prPage = totalPages;
  const from = (prPage - 1) * PR_PAGE_SIZE + 1;
  const to = Math.min(total, prPage * PR_PAGE_SIZE);
  const seen = new Set();
  const pages = [];
  const push = p => { if (p >= 1 && p <= totalPages && !seen.has(p)) { seen.add(p); pages.push(p); } };
  push(1);
  for (let p = prPage - 1; p <= prPage + 1; p++) push(p);
  push(totalPages);
  pages.sort((a, b) => a - b);
  const chip = (label, page, active) => active
    ? `<span style="min-width:36px;padding:7px 10px;text-align:center;border-radius:8px;background:var(--primary);color:#fff;font-weight:700;">${label}</span>`
    : `<button style="min-width:36px;padding:7px 10px;text-align:center;border-radius:8px;border:1px solid var(--border);background:var(--card-bg);cursor:pointer;font-weight:600;" onclick="prPageTo(${page})">${label}</button>`;
  let html = `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;">
    <span style="color:var(--text-muted);font-size:13px;margin-right:8px;">${from}–${to} из ${total}</span>
    ${chip('‹', prPage - 1, false)}
    ${pages.map((p, i) => {
      const prev = pages[i - 1];
      const gap = prev && p - prev > 1 ? '<span style="color:var(--text-muted);">…</span>' : '';
      return gap + chip(p, p, p === prPage);
    }).join('')}
    ${chip('›', prPage + 1, false)}
  </div>`;
  pager.innerHTML = html;
  pager.classList.remove('hidden');
}
function prPageTo(p) {
  prPage = p;
  renderProjects();
  const el = document.querySelector('#projectsView .section-card');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function openProjectModal(id) {
  currentProjectId = null;
  const p = id ? projectsCache.find(x => String(x.id) === String(id)) : null;
  document.getElementById('projectModalTitle').textContent = p ? 'Редактирование проекта' : 'Новый проект';
  document.getElementById('prEditBanner').style.display = p ? '' : 'none';
  if (p) currentProjectId = p.id;
  const isRp = state.role === 'rp';
  const empInput = document.getElementById('prEmployee');
  empInput.value = p ? (p.employee || '') : (isRp ? ((state.lastName || '') + ' ' + (state.firstName || '')).trim() : '');
  empInput.disabled = isRp;
  const dirSel = document.getElementById('prDirection');
  dirSel.value = p ? (p.direction || 'РС') : (state.role === 'kam_etm' ? 'ЭТМ' : 'РС');
  dirSel.disabled = (state.role === 'kam_etm' || state.role === 'kam_rs');
  document.getElementById('prName').value = p ? p.name || '' : '';
  document.getElementById('prStatusInput').value = p ? p.status || '' : '';
  document.getElementById('prNumber').value = p ? p.number || '' : '';
  document.getElementById('prOrderNumber').value = p ? p.orderNumber || '' : '';
  document.getElementById('prPotential').value = p && p.potential ? p.potential : '';
  document.getElementById('prAmount').value = p && p.amount ? p.amount : '';
  document.getElementById('prDeadline').value = p ? (p.deadline || '') : '';
  document.getElementById('prClient').value = p ? p.client || '' : '';
  document.getElementById('prManager').value = p ? p.manager || '' : '';
  document.getElementById('prBranch').value = p ? p.branch || '' : '';
  document.getElementById('prComment').value = p ? p.comment || '' : '';
  const m = document.getElementById('prMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('projectModal').classList.remove('hidden');
}
function cancelProjectEdit() { closeProjectModal(); }
function closeProjectModal() { document.getElementById('projectModal').classList.add('hidden'); }

function collectProjectForm() {
  return {
    id: currentProjectId || '',
    employee: document.getElementById('prEmployee').value.trim(),
    direction: document.getElementById('prDirection').value,
    number: document.getElementById('prNumber').value.trim(),
    name: document.getElementById('prName').value.trim(),
    status: document.getElementById('prStatusInput').value.trim(),
    orderNumber: document.getElementById('prOrderNumber').value.trim(),
    potential: document.getElementById('prPotential').value,
    amount: document.getElementById('prAmount').value,
    deadline: document.getElementById('prDeadline').value,
    client: document.getElementById('prClient').value.trim(),
    manager: document.getElementById('prManager').value.trim(),
    comment: document.getElementById('prComment').value.trim(),
    branch: document.getElementById('prBranch').value.trim()
  };
}

async function saveProjectForm() {
  const project = collectProjectForm();
  const m = document.getElementById('prMsg');
  if (!project.name) { m.className = 'auth-message error'; m.textContent = 'Введите наименование проекта'; return; }
  const btn = document.getElementById('prSaveBtn');
  btn.disabled = true;
  try {
    const r = await apiPost({ action: 'project.save', token: state.token, project });
    if (!r.ok) throw new Error(r.error || 'Ошибка сохранения');
    closeProjectModal();
    await loadProjects(true);
  } catch (e) { m.className = 'auth-message error'; m.textContent = e.message; }
  finally { btn.disabled = false; }
}

async function deleteProjectRow(id) {
  if (!(await uiConfirm('Удалить проект?'))) return;
  try {
    const r = await apiPost({ action: 'project.delete', token: state.token, projectId: id });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    await loadProjects(true);
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}

/* Очистка всего списка проектов (только админ) */
async function clearProjectsList() {
  if (state.role !== 'admin') { uiAlert('Очистка доступна только администратору'); return; }
  const total = projectsCache.length;
  if (!total) { uiAlert('Список проектов уже пуст'); return; }
  if (!(await uiConfirm(`Удалить ВСЕ проекты (${total} шт.) из таблицы? Действие необратимо.`))) return;
  if (!(await uiConfirm('Точно удаляем? Рекомендуем перед этим сохранить выгрузку кнопкой «📊 Excel».'))) return;
  const btn = document.getElementById('prClearBtn');
  if (btn) btn.disabled = true;
  try {
    const r = await apiPost({ action: 'project.clear', token: state.token });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    await loadProjects(true);
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
  finally { if (btn) btn.disabled = false; }
}

/* ---------- Импорт (Excel/CSV в структуре листа «Проекты») ---------- */
const PROJECT_COL_MAP = {
  'сотрудник': 'employee', 'номер проекта': 'number', 'наименование проекта': 'name', 'наименование': 'name',
  'статус': 'status', 'номер заказ': 'orderNumber', 'номер заказа': 'orderNumber',
  'потенциал': 'potential', 'сумма заказа': 'amount', 'срок реализации': 'deadline', 'срок': 'deadline',
  'клиент': 'client', 'менеджер рс': 'manager', 'менеджер дистрибьютора': 'manager', 'менеджер дистрибутора': 'manager', 'менеджер': 'manager', 'комментарий': 'comment',
  'филиал': 'branch', 'направление': 'direction', 'дистрибьютор': 'direction'
};
// Суммирует все числа в ячейке: «298 585 198 345,75 210 228,82» — это три заказа, а не одно склеенное число.
// Одиночное число вида «1 234 567,89» парсится как есть; при нескольких суммах числа разделяются
// по десятичной части (запятая) или когда накопленная целая часть уже ≥ 6 цифр.
function parseProjectMoneyFE(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Math.round(v);
  const s = String(v).replace(/\u00A0/g, ' ').trim();
  if (!s) return 0;
  if (/^-?\d{1,3}( \d{3})*(,\d{1,2})?$/.test(s)) {
    const n = parseFloat(s.replace(/ /g, '').replace(',', '.'));
    return isNaN(n) ? 0 : Math.round(n);
  }
  let total = 0, cur = '';
  const intDigits = x => String(x).replace(/[^0-9]/g, '').length;
  const flush = () => { if (cur !== '') { const n = parseFloat(String(cur).replace(',', '.')); if (!isNaN(n)) total += n; cur = ''; } };
  for (const t of s.split(/ +/)) {
    const clean = String(t).replace(/[^0-9,.-]/g, '');
    if (/^-?\d+$/.test(clean)) {
      if (cur === '') cur = clean;
      else if (clean.length === 3 && intDigits(cur) < 6) cur += clean;
      else { flush(); cur = clean; }
    } else if (/^-?\d+,\d+$/.test(clean)) {
      if (cur === '') { const n = parseFloat(clean.replace(',', '.')); if (!isNaN(n)) total += n; }
      else { cur += clean; flush(); }
    } else flush();
  }
  flush();
  return Math.round(total);
}
function parseProjectDateFE(v) {
  if (v instanceof Date && !isNaN(v)) {
    return ('0' + v.getDate()).slice(-2) + '.' + ('0' + (v.getMonth() + 1)).slice(-2) + '.' + v.getFullYear();
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return ('0' + d.getUTCDate()).slice(-2) + '.' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '.' + d.getUTCFullYear();
  }
  const s = String(v || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[3] + '.' + m[2] + '.' + m[1];
  return s;
}
async function handleProjectImport(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (typeof XLSX === 'undefined') await window.ensureXLSX();
    let wb;
    if (/\.csv$/i.test(file.name)) wb = XLSX.read(await file.text(), { type: 'string', cellDates: true });
    else wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
    // Дистрибьютор берём по имени листа: «ЭТМ» → ЭТМ, «РС»/«ФСК» → РС, прочие листы → РС.
    // Обрабатываем ВСЕ листы с данными; лист «Проекты» (штатная выгрузка) идёт первым.
    const mapped = [];
    const prSheetNames = wb.SheetNames.slice().sort((a, b) => {
      const pa = String(a || '').trim().toLowerCase() === 'проекты';
      const pb = String(b || '').trim().toLowerCase() === 'проекты';
      return pa === pb ? 0 : (pa ? -1 : 1);
    });
    prSheetNames.forEach(sheetName => {
      const sheetRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
      if (!sheetRows.length) return;
      const snUp = String(sheetName || '').trim().toUpperCase();
      const sheetDist = snUp.includes('ЭТМ') ? 'ЭТМ' : 'РС';
      sheetRows.forEach(raw => {
        const out = {};
        Object.keys(raw).forEach(k => {
          const field = PROJECT_COL_MAP[String(k).toLowerCase().replace(/\s+/g, ' ').trim()];
          if (field) out[field] = raw[k];
        });
        const cleanName = String(out.name || '').trim();
        if (!cleanName) return;
        let dir = String(out.direction || '').trim().toUpperCase();
        if (dir.includes('ЭТМ')) dir = 'ЭТМ';
        else if (dir.includes('РС')) dir = 'РС';
        else dir = sheetDist;
        mapped.push({
          employee: String(out.employee || '').trim(),
          number: String(out.number || '').trim(),
          name: cleanName,
          status: String(out.status || '').trim(),
          orderNumber: String(out.orderNumber || '').trim(),
          potential: parseProjectMoneyFE(out.potential),
          amount: parseProjectMoneyFE(out.amount),
          deadline: parseProjectDateFE(out.deadline),
          client: String(out.client || '').trim(),
          manager: String(out.manager || '').trim(),
          comment: String(out.comment || '').trim(),
          branch: String(out.branch || '').trim(),
          direction: dir
        });
      });
    });
    if (!mapped.length) throw new Error('Не найдены строки с заполненной колонкой «Наименование проекта»');
    const r = await apiPost({ action: 'project.import', token: state.token, rows: mapped });
    if (!r.ok) throw new Error(r.error || 'Ошибка импорта');
    uiAlert(`✅ Импортировано новых: ${r.imported}${r.deleted ? ', удалено старых по направлению: ' + r.deleted : ''}`);
    await loadProjects(true);
  } catch (e) { uiAlert('Ошибка импорта: ' + e.message); }
  event.target.value = '';
}

/* ---------- Выгрузка в Excel ---------- */
function exportProjects() {
  const list = prVisibleList();
  if (!list.length) { uiAlert('Нет данных для выгрузки'); return; }
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const head = ['Сотрудник','Номер проекта','Наименование проекта','Статус','Номер заказа','Потенциал','Сумма заказа','Срок реализации','Клиент','Менеджер дистрибьютора','Комментарий','Филиал','Направление'];
  const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>` +
    list.map(p => `<tr><td>${esc(p.employee)}</td><td>${esc(p.number)}</td><td>${esc(p.name)}</td><td>${esc(p.status)}</td><td>${esc(p.orderNumber)}</td><td>${p.potential || ''}</td><td>${p.amount || ''}</td><td>${esc(p.deadline)}</td><td>${esc(p.client)}</td><td>${esc(p.manager)}</td><td>${esc(p.comment)}</td><td>${esc(p.branch)}</td><td>${esc(p.direction)}</td></tr>`).join('') +
    `</table></body></html>`;
  const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Учет_проектов_' + new Date().toISOString().slice(0, 10) + '.xls';
  a.click();
  URL.revokeObjectURL(a.href);
}


