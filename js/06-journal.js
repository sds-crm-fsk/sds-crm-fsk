/* ================= ЗАГРУЗКА ЖУРНАЛА ================= */
function setCrmStatus(type, text) {
  const el = document.getElementById('crmStatus');
  if (!el) return;
  el.className = 'status-badge ' + type; el.textContent = text;
}
async function loadCrmData(silent) {
  if (!isOnline()) {
    setCrmStatus('offline', '📴 Офлайн · локальных записей: ' + crmCache.length);
    renderCrmTable(); return;
  }
  if (!silent) setCrmStatus('loading', '⏳ Загрузка...');
  try {
    const data = await apiGet({ token: state.token });
    if (Array.isArray(data)) {
      crmRaw = data; // сырые данные для дельты
      lastJournalSyncTime = journalMaxUpdated(data);
      crmCache = applyAccessToRecords(data);
      saveCrmCacheThrottled(data);
      setCrmStatus('online', '✅ Подключено · записей: ' + data.length);
      renderCrmTable();
    } else if (data && data.needLogin) { logout(); }
    else if (data && data.error) { setCrmStatus('offline', '❌ ' + data.error); renderCrmTable(); }
  } catch (e) {
    setCrmStatus('offline', '❌ Сеть: ' + e.message);
    renderCrmTable();
  }
}
async function refreshCrmData() { await loadCrmData(true); }
let lastJournalSig = null;

// ================= ДЕЛЬТА-СИНХРОНИЗАЦИЯ ЖУРНАЛА =================
// Быстрый путь: сервер отдаёт только записи, изменённые позже lastJournalSyncTime.
// Полная загрузка — только при расхождении количества записей (удаления)
// или недоступности маршрута (needFull). Совместимо с backend_v15 (sync.delta).
let crmRaw = []; // сырой массив с сервера (уже отфильтрован по ролям на сервере)
let lastJournalSyncTime = ''; // maxUpdated с последней полной загрузки

function journalMaxUpdated(list) {
  let maxMs = 0;
  for (const r of (list || [])) {
    const t = r && r.updatedAt ? new Date(r.updatedAt).getTime() : 0;
    if (t > maxMs) maxMs = t;
  }
  return maxMs ? new Date(maxMs).toISOString() : '';
}

async function applyJournalDelta() {
  try {
    if (!Array.isArray(crmRaw)) crmRaw = [];
    const res = await apiPost({ token: state.token, action: 'sync.delta', since: lastJournalSyncTime || '', count: crmRaw.length });
    if (!res || !res.ok || res.needFull) return false;
    if (Array.isArray(res.changed) && res.changed.length > 0) {
      const map = new Map(crmRaw.map(r => [String(r.id), r]));
      res.changed.forEach(r => map.set(String(r.id), r));
      crmRaw = Array.from(map.values());
      crmCache = applyAccessToRecords(crmRaw);
      saveCrmCacheThrottled(crmRaw);
      renderCrmTable();
    }
    lastJournalSyncTime = res.maxUpdated || lastJournalSyncTime;
    return true;
  } catch (e) { return false; }
}

// Лёгкая проверка изменений: сервер отдаёт только сигнатуру видимых строк.
// Полная загрузка — только если сигнатура изменилась.
async function checkJournalChanges(force) {
  if (!isOnline() || !state || !state.token) return;
  if (!force && document.hidden) return; // вкладка скрыта — не дёргаем сервер
  try {
    const ch = await apiPost({ token: state.token, action: 'sync.changes' });
    if (ch && ch.ok && ch.sig) {
      if (lastJournalSig === null) { lastJournalSig = ch.sig; return; }
      if (ch.sig !== lastJournalSig) {
        lastJournalSig = ch.sig;
        // Быстрый путь: дельта. Если недоступна — полная загрузка.
        const deltaOk = await applyJournalDelta();
        if (!deltaOk) await loadCrmData(true);
        setCrmStatus('online', '✅ Автообновление · ' + new Date().toLocaleTimeString('ru-RU'));
      }
    } else if (ch && ch.needLogin) { logout(); }
  } catch (e) {}
}
function startAutoRefresh() {
  if (autoRefreshTimer) clearInterval(autoRefreshTimer);
  lastJournalSig = null; // сигнатура запрашивается при первом тике
  autoRefreshTimer = setInterval(() => checkJournalChanges(false), AUTOREFRESH_MS);
  checkJournalChanges(false);
}
// Вернулись на вкладку — проверяем изменения сразу
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state && state.token) checkJournalChanges(false);
});
function setupTableScroll() {
  const inner = document.getElementById('tableScrollInner');
  const top = document.getElementById('tableScrollTop');
  if (!inner || !top) return;
  const topInner = top.firstElementChild;
  const syncWidth = () => { const t = inner.querySelector('table'); if (t) topInner.style.width = t.scrollWidth + 'px'; };
  syncWidth();
  inner.onscroll = () => { top.scrollLeft = inner.scrollLeft; };
  top.onscroll = () => { inner.scrollLeft = top.scrollLeft; };
  inner.onwheel = (e) => {
    if (e.shiftKey) return;
    if (inner.scrollWidth <= inner.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { inner.scrollLeft += e.deltaY; e.preventDefault(); }
  };
}
function scrollTableHorizontal(dir) {
  const inner = document.getElementById('tableScrollInner');
  if (inner) inner.scrollLeft += dir * 400;
}

/* ================= ФИЛЬТРАЦИЯ ЖУРНАЛА ================= */
function validateClientPair(inn, distributor, excludeId) {
  const cleanInn = String(inn || '').trim();
  const wanted = canonicalDistributor(distributor);
  if (!cleanInn || !wanted) return { ok: true };
  const matches = crmCache.filter(r => String(r.inn || '').trim() === cleanInn && String(r.id) !== String(excludeId || ''));
  if (matches.some(r => canonicalDistributor(r.distributor) === wanted)) {
    return { ok:false, error:`У клиента с ИНН ${cleanInn} уже есть запись по этому дистрибьютору. Повторные записи запрещены.` };
  }
  if (matches.length > 0) {
    const validPair = matches.length === 1 && ['ЭТМ','РС'].includes(canonicalDistributor(matches[0].distributor)) &&
      canonicalDistributor(matches[0].distributor) !== wanted;
    if (!validPair) return { ok:false, error:`Для ИНН ${cleanInn} разрешены только две записи: одна ЭТМ и одна РС.` };
  }
  return { ok: true };
}
function canCreateOppositeDistributor(record) {
  if (!record || !String(record.inn || '').trim()) return false;
  const current = canonicalDistributor(record.distributor);
  if (!['ЭТМ','РС'].includes(current)) return false;
  const others = crmCache.filter(r => String(r.inn || '').trim() === String(record.inn).trim());
  return others.length === 1 && String(others[0].id) === String(record.id);
}
function getFilteredAndSortedData() {
  const q = (document.getElementById('crmSearch').value || '').toLowerCase().trim();
  const sort = document.getElementById('crmSort').value;
  let list = crmCache.filter(r => {
    if (q) {
      const hay = [r.region,r.city,r.office,r.client,r.inn,r.actions,r.plan,r.comment,r.observers,r.clientCode,r.clientFio,r.clientEmail,r.phone]
        .map(x => String(x || '')).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (!msfMatch('region', r.region)) return false;
    if (!msfMatch('city', r.city)) return false;
    if (!msfMatch('office', r.office)) return false;
    if (!msfMatch('distributor', r.distributor)) return false;
    if (!msfMatch('author', r.author)) return false;
    if (!msfMatch('clientStatus', r.clientStatus || '')) return false;
    if (!msfDeadlineMatch(r.deadline)) return false;
    return true;
  });
  list.sort((a, b) => {
    const idA = Number(String(a.id).split('_')[0]) || 0;
    const idB = Number(String(b.id).split('_')[0]) || 0;
    switch (sort) {
      case 'created_asc': return idA - idB;
      case 'deadline_asc': {
        const da = parseDeadline(a.deadline); const db = parseDeadline(b.deadline);
        return (da ? da.getTime() : Infinity) - (db ? db.getTime() : Infinity);
      }
      case 'amount_desc': return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      case 'client_asc': return String(a.client || '').localeCompare(String(b.client || ''), 'ru');
      default: return idB - idA;
    }
  });
  return list;
}

/* ================= РЕНДЕР ЖУРНАЛА ================= */
/* ================= ДЕБАУНС ПОИСКА ================= */
const _renderDebounceTimers = {};
function debouncedRender(fnName, delay) {
  clearTimeout(_renderDebounceTimers[fnName]);
  _renderDebounceTimers[fnName] = setTimeout(() => {
    try { (window[fnName] || function(){})(); } catch (e) {}
  }, delay || 250);
}

function renderCrmTable() {
  ['region','city','office','distributor','author','clientStatus','deadline'].forEach(renderMsf);
  const tbody = document.getElementById('crmTableBody');
  const empty = document.getElementById('crmEmpty');
  const totals = document.getElementById('crmTotals');
  const banner = document.getElementById('deadlineBanner');
  if (!tbody) return;
  const isAdmin = state.role === 'admin';
  const isKam = ['admin','kam_etm','kam_rs'].includes(state.role);
  const myEmail = String(state.email || '').toLowerCase();

  if (crmCache.length > 0) {
    const t = todayStart(); const wb = weekBounds(); const mb = monthBounds();
    let overdue = 0, week = 0, month = 0, none = 0;
    crmCache.forEach(r => {
      const d = parseDeadline(r.deadline);
      if (!d) { none++; return; }
      if (d < t) overdue++;
      else if (d >= wb.start && d <= wb.end) week++;
      else if (d >= mb.start && d <= mb.end) month++;
    });
    const act = msfState.deadline;
    const isAct = k => act.size === 1 && act.has(k);
    banner.classList.remove('hidden');
    banner.innerHTML = `<strong style="font-size:14px;">⏰ Дедлайны:</strong>
      ${overdue ? `<span class="item overdue ${isAct('overdue') ? 'active' : ''}" onclick="applyDeadlineFilter('overdue')">⚠️ Просрочено: ${overdue}</span>` : ''}
      ${week ? `<span class="item week ${isAct('week') ? 'active' : ''}" onclick="applyDeadlineFilter('week')">📅 На этой неделе: ${week}</span>` : ''}
      ${month ? `<span class="item month ${isAct('month') ? 'active' : ''}" onclick="applyDeadlineFilter('month')">📆 В этом месяце: ${month}</span>` : ''}
      ${none ? `<span class="item none ${isAct('none') ? 'active' : ''}" onclick="applyDeadlineFilter('none')">Без дедлайна: ${none}</span>` : ''}
      ${!overdue && !week && !month ? '<span class="item none">Всё под контролем ✅</span>' : ''}`;
  } else banner.classList.add('hidden');

  if (crmCache.length === 0) {
    tbody.innerHTML = '';
    empty.style.display = 'block';
    totals.classList.add('hidden');
    document.getElementById('mobileCardContainer').innerHTML = '';
    renderCrmPager(0);
    updateSelectionBar();
    return;
  }
  empty.style.display = 'none';
  const filtered = getFilteredAndSortedData();

  // ===== ПАГИНАЦИЯ: 50 записей на страницу =====
  const sig = JSON.stringify([
    document.getElementById('crmSearch') ? document.getElementById('crmSearch').value : '',
    document.getElementById('crmSort') ? document.getElementById('crmSort').value : '',
    crmViewMode,
    Object.keys(msfState).sort().map(k => k + '=' + Array.from(msfState[k] || []).sort().join(',')).join(';')
  ]);
  if (sig !== crmFilterSignature) { crmPage = 1; crmFilterSignature = sig; }
  let pageRows = filtered;
  if (crmViewMode !== 'kanban') {
    const totalPages = Math.ceil(filtered.length / CRM_PAGE_SIZE) || 1;
    if (crmPage > totalPages) crmPage = totalPages;
    if (crmPage < 1) crmPage = 1;
    pageRows = filtered.slice((crmPage - 1) * CRM_PAGE_SIZE, crmPage * CRM_PAGE_SIZE);
  }
  renderCrmPager(filtered.length);

  const t = todayStart();
  const colCount = (isAdmin ? 1 : 0) + 15 + 1 + (isAdmin ? 1 : 0) + 1;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${colCount}" style="text-align:center;padding:30px;color:var(--text-muted);">По фильтру ничего нет</td></tr>`;
    document.getElementById('mobileCardContainer').innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-muted);">По фильтру ничего нет</div>';
  } else {
    tbody.innerHTML = pageRows.map(r => {
      const d = parseDeadline(r.deadline);
      const isOverdue = d ? d <= t : false;
      const dateFmt = d ? d.toLocaleDateString('ru-RU') : '—';
      const amount = Number(r.amount) > 0 ? Number(r.amount).toLocaleString('ru-RU') + ' ₽' : '—';
      const sid = String(r.id);
      const isSelected = selectedIds.has(sid);
      const photos = r.photos || [];
      let photosHTML = '—';
      if (photos.length > 0) {
        photosHTML = `<div class="photo-thumbs">${photos.slice(0,3).map((p, i) =>
          `<img class="photo-thumb" src="${p.url || p.data || ''}" alt="" onclick="event.stopPropagation(); viewRecordPhoto('${sid}', ${i})">`).join('')}
          ${photos.length > 3 ? `<div class="photo-more" onclick="event.stopPropagation(); viewRecordPhoto('${sid}', 0)">+${photos.length - 3}</div>` : ''}</div>`;
      }
      const abcColor = r.abc === 'A' ? '#10b981' : r.abc === 'B' ? '#f59e0b' : r.abc === 'C' ? '#ef4444' : 'inherit';
      const obsArr = String(r.observers || '').split(',').map(s => s.trim()).filter(Boolean);
      const obsHTML = obsArr.length ? obsArr.map(e => escapeHtml(getUserDisplayName(e))).join('<br>') : '—';
      const updatedBy = r.updatedBy || '', updatedAt = r.updatedAt || '';
      let histHTML = '—';
      if (updatedBy || updatedAt) {
        const dt = updatedAt ? new Date(updatedAt).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '';
        histHTML = `<div class="history-block">${updatedBy ? `<b>${escapeHtml(getUserDisplayName(updatedBy))}</b>` : ''}${updatedBy && dt ? '<br>' : ''}${dt ? `<span>${dt}</span>` : ''}</div>`;
      } else if (r.author) {
        histHTML = `<div class="history-block"><span>создал(а)</span><br><b>${escapeHtml(getUserDisplayName(r.author))}</b></div>`;
      }
      const canEdit = isAdmin || String(r.author || '').toLowerCase() === myEmail;
      const clientCell = `${escapeHtml(r.client)}
        <div style="font-size:11px;color:var(--text-muted);font-weight:400;">ИНН: ${escapeHtml(r.inn || '—')}${r.clientCode ? ' · Код: ' + escapeHtml(r.clientCode) : ''}</div>
        <button class="btn-hist" onclick="event.stopPropagation(); showClientHistory('${sid}')">📜 История</button>`;
      return `<tr class="crm-table-row ${isOverdue ? 'overdue' : ''} ${isSelected ? 'selected' : ''}" ${canEdit ? `ondblclick="editRowById('${sid}')"` : ''}>
        ${isAdmin ? `<td style="text-align:left;"><input type="checkbox" class="crm-checkbox crm-row-checkbox" data-id="${sid}" ${isSelected ? 'checked' : ''} onchange="toggleRowSelect('${sid}', this.checked)"></td>` : ''}
        <td style="text-align:left;">${escapeHtml(r.region || '—')}</td>
        <td style="text-align:left;">${escapeHtml(r.city || '—')}</td>
        <td style="text-align:left;">${escapeHtml(r.office || '—')}</td>
        <td style="text-align:left;">${clientCell}</td>
        <td><span style="font-weight:700;color:${abcColor};">${r.abc || '—'}</span></td>
        <td style="text-align:left;font-weight:400;white-space:normal;min-width:150px;">${escapeHtml(r.actions)}</td>
        <td class="num">${amount}</td>
        <td><span style="background:${r.distributor === 'ЭТМ' ? '#e0f2fe' : '#fee2e2'};color:${r.distributor === 'ЭТМ' ? '#0369a1' : '#b91c1c'};padding:4px 8px;border-radius:4px;font-size:12px;font-weight:600;">${escapeHtml(r.distributor || '—')}</span></td>
        <td>${clientStatusBadge(r.clientStatus)}</td>
        <td style="text-align:left;font-weight:400;white-space:normal;min-width:150px;">${escapeHtml(r.plan)}</td>
        <td style="text-align:left;font-weight:400;white-space:normal;min-width:150px;font-size:13px;">${r.comment ? escapeHtml(r.comment) : '—'}</td>
        <td>${dateFmt} ${isOverdue ? '⚠️' : ''}</td>
        <td style="text-align:left;font-size:12px;line-height:1.5;">${obsHTML}</td>
        <td style="text-align:left;">${photosHTML}</td>
        <td style="text-align:left;">
          <button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); openTaskModal('${sid}')">➕ Задача</button>
          ${canCreateOppositeDistributor(r) ? `<button class="btn btn-outline btn-sm duplicate-record-btn" onclick="event.stopPropagation(); duplicateRecordById('${sid}')">📋 Дублировать</button>` : ''}
        </td>
        <td style="text-align:left;">${histHTML}</td>
        ${isAdmin ? `<td style="text-align:left;"><button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); reassignAuthor('${sid}')">🔄 Автор</button></td>` : ''}
        <td style="text-align:left;">${canEdit ? `<button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); editRowById('${sid}')">✏️</button>` : '<span style="color:var(--text-muted);font-size:12px;">—</span>'}</td>
      </tr>`;
    }).join('');

    document.getElementById('mobileCardContainer').innerHTML = pageRows.map(r => {
      const d = parseDeadline(r.deadline);
      const isOverdue = d ? d <= t : false;
      const amount = Number(r.amount) > 0 ? Number(r.amount).toLocaleString('ru-RU') + ' ₽' : '—';
      const sid = String(r.id);
      const canEdit = isAdmin || String(r.author || '').toLowerCase() === myEmail;
      return `<div class="mobile-card" onclick="openViewRecord('${sid}')">
        <div class="mobile-card-header">
          <div>
            <div class="mobile-card-title">${escapeHtml(r.client)}</div>
            <div class="mobile-card-inn">ИНН: ${escapeHtml(r.inn || '—')}${r.clientCode ? ' · ' + escapeHtml(r.clientCode) : ''}</div>
            <div style="margin-top:5px;">${clientStatusBadge(r.clientStatus)}</div>
          </div>
          <div class="mobile-card-status ${isOverdue ? 'overdue' : 'normal'}">${isOverdue ? '⚠️ Просрочено' : '✅ В норме'}</div>
        </div>
        <div class="mobile-card-body">
          <div><div class="amount-label">Потенциал</div><div class="amount-value">${amount}</div></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); openViewRecord('${sid}')">Подробнее</button>
            ${canEdit ? `<button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); editRowById('${sid}')">✏️</button>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');
  }

  const sumAll = filtered.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const sumEtm = filtered.filter(r => r.distributor === 'ЭТМ').reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const sumRs = filtered.filter(r => r.distributor === 'РС').reduce((s, r) => s + (Number(r.amount) || 0), 0);
  totals.classList.remove('hidden');
  totals.innerHTML = `<div class="item"><span class="label">Всего записей</span><span class="value">${filtered.length} из ${crmCache.length}</span></div>
    <div class="item"><span class="label">Потенциал</span><span class="value" style="color:var(--primary);">${formatRub(sumAll)}</span></div>
    ${state.role === 'kam_rs' ? '' : `<div class="item"><span class="label">ЭТМ</span><span class="value" style="color:var(--etm-color);">${formatRub(sumEtm)}</span></div>`}
    ${state.role === 'kam_etm' ? '' : `<div class="item"><span class="label">Русский Свет</span><span class="value" style="color:var(--rs-color);">${formatRub(sumRs)}</span></div>`}`;


  updateSelectionBar();
  setTimeout(setupTableScroll, 0);
  if (crmViewMode === 'kanban') renderKanban();
}

/* ================= ПАГИНАЦИЯ ЖУРНАЛА ================= */
function renderCrmPager(total) {
  const pager = document.getElementById('crmPager');
  if (!pager) return;
  if (crmViewMode === 'kanban' || total <= CRM_PAGE_SIZE) { pager.innerHTML = ''; pager.classList.add('hidden'); return; }
  const totalPages = Math.ceil(total / CRM_PAGE_SIZE);
  const from = (crmPage - 1) * CRM_PAGE_SIZE + 1;
  const to = Math.min(total, crmPage * CRM_PAGE_SIZE);
  const seen = new Set();
  const pages = [];
  const push = p => { if (p >= 1 && p <= totalPages && !seen.has(p)) { seen.add(p); pages.push(p); } };
  push(1);
  for (let p = crmPage - 1; p <= crmPage + 1; p++) push(p);
  push(totalPages);
  pages.sort((a, b) => a - b);
  const chip = (label, page, active) => active
    ? `<span style="min-width:36px;padding:7px 10px;text-align:center;border-radius:8px;background:var(--primary);color:#fff;font-weight:700;">${label}</span>`
    : `<span onclick="crmGoToPage(${page})" style="min-width:36px;padding:7px 10px;text-align:center;border-radius:8px;background:#f8fafc;border:1px solid var(--border);cursor:pointer;font-weight:600;color:var(--text-main);">${label}</span>`;
  let nums = '';
  let prev = 0;
  pages.forEach(p => {
    if (prev && p - prev > 1) nums += '<span style="color:#94a3b8;padding:0 2px;">…</span>';
    nums += chip(String(p), p, p === crmPage);
    prev = p;
  });
  pager.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
    <span style="font-size:13px;color:var(--text-muted);">Показаны ${from}–${to} из ${total}</span>
    <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
      ${chip('‹', Math.max(1, crmPage - 1), false)}
      ${nums}
      ${chip('›', Math.min(totalPages, crmPage + 1), false)}
    </div>
  </div>`;
  pager.classList.remove('hidden');
}
function crmGoToPage(p) {
  crmPage = p;
  renderCrmTable();
  const el = document.getElementById('crmFiltersBar') || document.getElementById('crmView');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ================= КАНБАН ================= */
function switchCrmView(mode) {
  crmViewMode = mode;
  document.querySelectorAll('#crmViewTabs .half-tab').forEach(b => b.classList.toggle('active', b.dataset.view === mode));
  const sel = document.getElementById('crmKanbanGroupBy');
  if (sel) sel.style.display = mode === 'kanban' ? '' : 'none';
  const kanban = document.getElementById('kanbanContainer');
  const tableWrap = document.querySelector('#crmView .table-scroll-outer');
  const cards = document.getElementById('mobileCardContainer');
  const scrollNav = document.querySelector('#crmView .scroll-nav');
  const crmRoot = document.getElementById('crmView');
  if (mode === 'kanban') {
    if (kanban) kanban.classList.remove('hidden');
    if (tableWrap) tableWrap.style.display = 'none';
    if (cards) { cards.style.display = 'none'; cards.classList.add('kanban-mode'); }
    if (scrollNav) scrollNav.style.display = 'none';
    if (crmRoot) crmRoot.classList.add('kanban-mode');
    renderKanban();
  } else {
    if (kanban) kanban.classList.add('hidden');
    if (tableWrap) tableWrap.style.display = '';
    if (cards) { cards.style.display = ''; cards.classList.remove('kanban-mode'); }
    if (scrollNav) scrollNav.style.display = '';
    if (crmRoot) crmRoot.classList.remove('kanban-mode');
    renderCrmTable();
  }
}
function renderKanban() {
  const board = document.getElementById('kanbanBoard');
  const sel = document.getElementById('crmKanbanGroupBy');
  if (!board || !sel) return;
  const groupBy = sel.value;
  const data = getFilteredAndSortedData();
  const groups = {};
  data.forEach(r => {
    let key = '—';
    if (groupBy === 'clientStatus') key = r.clientStatus || 'Не указан';
    else if (groupBy === 'status') key = r.status || 'Новый';
    else if (groupBy === 'distributor') key = r.distributor || '—';
    else if (groupBy === 'region') key = r.region || 'Не указан';
    if (!groups[key]) groups[key] = [];
    groups[key].push(r);
  });
  const keys = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'ru'));
  if (keys.length === 0) { board.innerHTML = '<div style="padding:30px;color:var(--text-muted);">Нет записей</div>'; return; }
  const KANBAN_MAX_CARDS = 100;
  board.innerHTML = keys.map(key => {
    const items = groups[key];
    const sum = items.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const visible = items.slice(0, KANBAN_MAX_CARDS);
    const extra = items.length - visible.length;
    const cards = visible.map(r => {
      const amount = Number(r.amount) > 0 ? Number(r.amount).toLocaleString('ru-RU') + ' ₽' : '—';
      return `<div class="kanban-card" onclick="openViewRecord('${r.id}')">
        <div class="kc-title">${escapeHtml(r.client || '—')}</div>
        <div class="kc-sub">ИНН: ${escapeHtml(r.inn || '—')} · ${escapeHtml(r.city || '—')}</div>
        <div class="kc-row"><span>${escapeHtml(r.distributor || '—')}</span><span class="kc-amount">${amount}</span></div>
      </div>`;
    }).join('') + (extra > 0 ? `<div class="kanban-card" style="justify-content:center;color:var(--text-muted);cursor:default;">… ещё ${extra} записей</div>` : '');
    return `<div class="kanban-col">
      <div class="kanban-col-header"><span>${escapeHtml(key)}</span><span class="count">${items.length} · ${sum.toLocaleString('ru-RU')} ₽</span></div>
      <div class="kanban-col-body">${cards}</div>
    </div>`;
  }).join('');
}

/* ================= ВЫДЕЛЕНИЕ ================= */
function clearSelection() {
  selectedIds.clear();
  document.querySelectorAll('.crm-row-checkbox').forEach(cb => {
    cb.checked = false;
    const tr = cb.closest('tr'); if (tr) tr.classList.remove('selected');
  });
  const all = document.getElementById('selectAllCheckbox'); if (all) all.checked = false;
  updateSelectionBar();
}
function toggleSelectAll(cb) {
  document.querySelectorAll('.crm-row-checkbox').forEach(ch => {
    ch.checked = cb.checked;
    const id = String(ch.dataset.id);
    if (cb.checked) selectedIds.add(id); else selectedIds.delete(id);
    const tr = ch.closest('tr'); if (tr) tr.classList.toggle('selected', cb.checked);
  });
  updateSelectionBar();
}
function toggleRowSelect(id, checked) {
  const sid = String(id);
  if (checked) selectedIds.add(sid); else selectedIds.delete(sid);
  const cb = document.querySelector(`.crm-row-checkbox[data-id="${sid}"]`);
  if (cb) { const tr = cb.closest('tr'); if (tr) tr.classList.toggle('selected', checked); }
  updateSelectionBar();
}
function updateSelectionBar() {
  const bar = document.getElementById('selectionBar');
  const count = selectedIds.size;
  const cnt = document.getElementById('selectedCount'); if (cnt) cnt.textContent = count;
  const editBtn = document.getElementById('editSelectedBtn'); if (editBtn) editBtn.disabled = count !== 1;
  if (bar) bar.classList.toggle('hidden', count === 0);
  const all = document.querySelectorAll('.crm-row-checkbox');
  const selAll = document.getElementById('selectAllCheckbox');
  if (selAll) selAll.checked = all.length > 0 && count === all.length;
}
function editSelectedCRM() {
  if (selectedIds.size !== 1) { uiAlert('Выберите одну запись'); return; }
  editRowById([...selectedIds][0]);
}
async function deleteSelectedCRM() {
  if (selectedIds.size === 0) return;
  if (state.role !== 'admin') { uiAlert('Только администратор может удалять записи'); return; }
  if (!(await uiConfirm(`Удалить ${selectedIds.size} записей?`))) return;
  try {
    const r = await apiPostQueuedable({ action:'delete', token: state.token, ids: [...selectedIds] }, `Удаление: ${selectedIds.size}`);
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    if (r.queued) { uiAlert('📴 Удаление отложено.'); selectedIds.clear(); updateSelectionBar(); return; }
    selectedIds.clear(); await loadCrmData(true);
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}
function openClearConfirm() {
  document.getElementById('clearConfirmInput').value = '';
  const m = document.getElementById('clearConfirmMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('clearConfirmBtn').disabled = true;
  document.getElementById('clearConfirmModal').classList.remove('hidden');
}
function closeClearConfirm() { document.getElementById('clearConfirmModal').classList.add('hidden'); }
async function confirmClearJournal() {
  const input = document.getElementById('clearConfirmInput').value.trim();
  if (input !== 'УДАЛИТЬ') {
    const m = document.getElementById('clearConfirmMsg'); m.className = 'auth-message error'; m.textContent = 'Слово введено неверно.'; return;
  }
  const btn = document.getElementById('clearConfirmBtn');
  btn.disabled = true; btn.textContent = '⏳ Удаление...';
  try {
    const r = await apiPostQueuedable({ action:'clear', token: state.token }, 'Очистка журнала');
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    if (r.queued) { uiAlert('📴 Очистка отложена.'); closeClearConfirm(); updateSyncBadge(); return; }
    closeClearConfirm(); await loadCrmData(true);
  } catch (e) {
    uiAlert('Ошибка: ' + e.message);
    btn.disabled = false; btn.textContent = '🧹 Удалить всё';
  }
}

/* ================= ПРОСМОТР ЗАПИСИ ================= */
function openViewRecord(id) {
  const r = crmCache.find(x => String(x.id) === String(id));
  if (!r) return;
  currentViewRecordId = String(r.id);
  document.getElementById('viewRecordTitle').textContent = r.client || 'Запись';
  const d = parseDeadline(r.deadline);
  const rows = [
    ['Регион', r.region], ['Город', r.city], ['Офис продаж', r.office],
    ['Контрагент', r.client], ['ИНН', r.inn], ['Код клиента', r.clientCode],
    ['ФИО клиента', r.clientFio], ['Email клиента', r.clientEmail], ['Телефон клиента', r.phone],
    ['Дистрибьютор', r.distributor], ['Статус клиента', r.clientStatus], ['ABC', r.abc],
    ['Потенциал', Number(r.amount) > 0 ? formatRub(r.amount) : '—'],
    ['Дедлайн', d ? d.toLocaleDateString('ru-RU') : '—'],
    ['Выполненные действия', r.actions], ['План мероприятий', r.plan], ['Комментарий', r.comment],
    ['Наблюдатели', String(r.observers || '').split(',').map(s => s.trim()).filter(Boolean).map(e => getUserDisplayName(e)).join(', ') || '—'],
    ['Автор', getUserDisplayName(r.author)]
  ];
  const contactsHtml = (title, list) => {
    const arr = parseContacts(list);
    if (arr.length === 0) return '';
    return `<div style="margin-top:16px;"><div style="font-weight:700;margin-bottom:8px;">${title}</div>
      ${arr.map(c => `<div style="background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:6px;font-size:13px;">
        <div><b>${escapeHtml(c.fio || '—')}</b></div>
        <div style="color:var(--text-muted);">${escapeHtml(c.phone || '')} ${c.email ? '· ' + escapeHtml(c.email) : ''}</div>
      </div>`).join('')}</div>`;
  };
  const photos = r.photos || [];
  const photosHtml = photos.length ? `<div style="margin-top:16px;"><div style="font-weight:700;margin-bottom:8px;">📎 Файлы (${photos.length})</div>
    <div class="photo-thumbs">${photos.map((p, i) => `<img class="photo-thumb" src="${p.url || p.data || ''}" alt="" onclick="viewRecordPhoto('${r.id}', ${i})">`).join('')}</div></div>` : '';
  document.getElementById('viewRecordBody').innerHTML = `
    <div class="table-container"><table style="min-width:100%;">
      <tbody>${rows.filter(x => x[1] !== undefined && x[1] !== null && String(x[1]) !== '').map(x =>
        `<tr><td style="text-align:left;font-weight:600;width:40%;">${escapeHtml(x[0])}</td><td style="text-align:left;font-weight:400;white-space:normal;">${escapeHtml(x[1])}</td></tr>`).join('')}</tbody>
    </table></div>
    ${contactsHtml('📇 Контакты клиента', r.clientContacts)}
    ${contactsHtml('🧑‍💼 Контакты менеджера', r.managerContacts)}
    ${photosHtml}`;
  const isAdmin = state.role === 'admin';
  const canEdit = isAdmin || String(r.author || '').toLowerCase() === String(state.email || '').toLowerCase();
  const editBtn = document.getElementById('viewRecordEditBtn');
  editBtn.style.display = canEdit ? '' : 'none';
  document.getElementById('viewRecordModal').classList.remove('hidden');
}
function closeViewRecord() {
  document.getElementById('viewRecordModal').classList.add('hidden');
  currentViewRecordId = null;
}
function editFromViewRecord() {
  const id = currentViewRecordId;
  closeViewRecord();
  if (id) editRowById(id);
}

/* ================= МОДАЛКА ЗАПИСИ ================= */
function openCrmModal() {
  editingId = null; duplicateSourceId = '';
  document.getElementById('crmModalTitle').textContent = 'Новая запись';
  document.getElementById('crmForm').classList.remove('editing');
  document.getElementById('editBanner').style.display = 'none';
  document.getElementById('authorGroup').style.display = 'none';
  document.getElementById('addHistoryGroup').style.display = 'none';
  document.getElementById('crmCurrentAuthor').textContent = '—';
  if (pickerWidgets.crmAuthor) pickerWidgets.crmAuthor.setSelected([]);
  clearForm();
  const sb = document.getElementById('submitBtn');
  sb.textContent = '➕ Добавить запись';
  sb.classList.remove('btn-success'); sb.classList.add('btn-primary');
  document.getElementById('crmModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeCrmModal() {
  document.getElementById('crmModal').classList.add('hidden');
  document.body.style.overflow = '';
  editingId = null; duplicateSourceId = '';
  clearForm();
}
function clearForm() {
  duplicateSourceId = '';
  ['crmCity','crmOffice','crmClient','crmInn','crmClientCode','crmClientFio','crmClientEmail','crmPhone','crmActions','crmAmount','crmPlan','crmDeadline','crmComment']
    .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const region = document.getElementById('crmRegion'); if (region) region.value = '';
  const dist = document.getElementById('crmDistributor'); if (dist) dist.value = 'ЭТМ';
  const cs = document.getElementById('crmClientStatus'); if (cs) cs.value = '';
  const innGroup = document.getElementById('crmInnGroup'); if (innGroup) innGroup.classList.remove('has-error');
  const inn = document.getElementById('crmInn'); if (inn) inn.classList.remove('input-error');
  const maxBtn = document.getElementById('crmPhoneMaxBtn'); if (maxBtn) maxBtn.classList.add('hidden');
  currentPhotos = []; renderPhotoPreview();
  setContacts('client', []); setContacts('manager', []);
  if (pickerWidgets.crmObservers) pickerWidgets.crmObservers.setSelected([]);
  if (pickerWidgets.crmAuthor) pickerWidgets.crmAuthor.setSelected([]);
}
function editRowById(id) {
  const record = crmCache.find(r => String(r.id) === String(id));
  if (!record) return;
  const isAdmin = state.role === 'admin';
  const isAuthor = String(record.author || '').toLowerCase() === String(state.email || '').toLowerCase();
  if (!isAdmin && !isAuthor) { uiAlert('Вы можете редактировать только свои записи'); return; }

  editingId = String(record.id); duplicateSourceId = '';
  document.getElementById('crmModalTitle').textContent = 'Редактирование записи';
  document.getElementById('crmRegion').value = record.region || '';
  document.getElementById('crmCity').value = record.city || '';
  document.getElementById('crmOffice').value = record.office || '';
  document.getElementById('crmClient').value = record.client || '';
  document.getElementById('crmInn').value = record.inn || '';
  document.getElementById('crmClientCode').value = record.clientCode || '';
  document.getElementById('crmClientFio').value = record.clientFio || '';
  document.getElementById('crmClientEmail').value = record.clientEmail || '';
  document.getElementById('crmPhone').value = record.phone || '';
  document.getElementById('crmClientStatus').value = record.clientStatus || '';
  document.getElementById('crmDistributor').value = record.distributor || 'ЭТМ';
  document.getElementById('crmActions').value = record.actions === '—' ? '' : (record.actions || '');
  document.getElementById('crmAmount').value = record.amount || '';
  document.getElementById('crmPlan').value = record.plan === '—' ? '' : (record.plan || '');
  document.getElementById('crmDeadline').value = record.deadline && record.deadline !== '—' ? record.deadline : '';
  document.getElementById('crmComment').value = record.comment || '';
  validateInnOnInput(document.getElementById('crmInn'));
  onClientPhoneInput(document.getElementById('crmPhone'));
  currentPhotos = (record.photos || []).map(p => ({ id: p.id, url: p.url, full: p.full, name: p.name || '' }));
  renderPhotoPreview();
  setContacts('client', parseContacts(record.clientContacts));
  setContacts('manager', parseContacts(record.managerContacts));
  if (pickerWidgets.crmObservers) {
    pickerWidgets.crmObservers.setSelected(String(record.observers || '').split(',').map(s => s.trim()).filter(Boolean));
  }
  if (isAdmin) {
    document.getElementById('authorGroup').style.display = '';
    document.getElementById('crmCurrentAuthor').textContent = record.author || '—';
    if (pickerWidgets.crmAuthor) pickerWidgets.crmAuthor.setSelected([]);
    loadAssignees();
  } else document.getElementById('authorGroup').style.display = 'none';

  document.getElementById('addHistoryGroup').style.display = '';
  document.getElementById('crmForm').classList.add('editing');
  document.getElementById('editBanner').style.display = 'flex';
  document.getElementById('editClientName').textContent = record.client;
  const sb = document.getElementById('submitBtn');
  sb.textContent = '💾 Сохранить изменения';
  sb.classList.remove('btn-primary'); sb.classList.add('btn-success');
  document.getElementById('crmModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function cancelEdit() {
  editingId = null; duplicateSourceId = '';
  document.getElementById('crmForm').classList.remove('editing');
  document.getElementById('editBanner').style.display = 'none';
  document.getElementById('authorGroup').style.display = 'none';
  document.getElementById('addHistoryGroup').style.display = 'none';
  document.getElementById('crmCurrentAuthor').textContent = '—';
  if (pickerWidgets.crmAuthor) pickerWidgets.crmAuthor.setSelected([]);
  const sb = document.getElementById('submitBtn');
  sb.textContent = '➕ Добавить запись';
  sb.classList.remove('btn-success'); sb.classList.add('btn-primary');
  clearForm();
}
async function submitCRM() {
  const client = document.getElementById('crmClient').value.trim();
  const inn = document.getElementById('crmInn').value.trim();
  const city = document.getElementById('crmCity').value.trim();
  const office = document.getElementById('crmOffice').value.trim();
  const region = document.getElementById('crmRegion').value;
  const distributor = document.getElementById('crmDistributor').value;
  const clientStatus = document.getElementById('crmClientStatus').value;

  if (!client) { uiAlert('Введите название контрагента'); return; }
  if (!inn) { uiAlert('Введите ИНН'); return; }
  if (!isValidInnClient(inn)) {
    document.getElementById('crmInnGroup').classList.add('has-error');
    document.getElementById('crmInn').classList.add('input-error');
    uiAlert('Неверный ИНН. Проверьте формат (10 или 12 цифр) и контрольную сумму.'); return;
  }
  if (!city) { uiAlert('Введите город'); return; }
  if (!office) { uiAlert('Введите офис продаж'); return; }
  if (!region) { uiAlert('Выберите регион'); document.getElementById('crmRegion').focus(); return; }
  if (!clientStatus) { uiAlert('Выберите статус клиента'); document.getElementById('crmClientStatus').focus(); return; }

  if (editingId) {
    const existing = crmCache.find(x => String(x.id) === String(editingId));
    if (existing && state.role !== 'admin' && String(existing.author || '').toLowerCase() !== String(state.email || '').toLowerCase()) {
      uiAlert('Вы можете редактировать только свои записи'); return;
    }
    if (existing) {
      const oldActions = String(existing.actions || '').trim();
      const newActions = document.getElementById('crmActions').value.trim();
      if (oldActions !== newActions && (oldActions || newActions)) {
        await new Promise((resolve) => { openAutoHistoryModal(oldActions, newActions, existing, resolve); });
      }
    }
  }

  const pairCheck = validateClientPair(inn, distributor, editingId);
  if (!pairCheck.ok) { uiAlert(pairCheck.error); return; }

  const recordId = editingId || (String(Date.now()) + '_' + Math.floor(Math.random() * 1000));
  const record = {
    id: recordId, region, city, office, client, inn,
    clientCode: document.getElementById('crmClientCode').value.trim(),
    clientFio: document.getElementById('crmClientFio').value.trim(),
    clientEmail: document.getElementById('crmClientEmail').value.trim(),
    phone: document.getElementById('crmPhone').value.trim(),
    clientStatus,
    clientContacts: collectContacts('client'),
    managerContacts: collectContacts('manager'),
    ...(duplicateSourceId ? { duplicateSourceId } : {}),
    actions: document.getElementById('crmActions').value.trim() || '—',
    amount: parseFloat(document.getElementById('crmAmount').value) || 0,
    distributor,
    plan: document.getElementById('crmPlan').value.trim() || '—',
    deadline: document.getElementById('crmDeadline').value || '—',
    comment: document.getElementById('crmComment').value.trim(),
    observers: pickerWidgets.crmObservers ? pickerWidgets.crmObservers.getSelected().join(',') : '',
    photos: currentPhotos.map(p => (p.id && !p.data) ? { id: p.id, name: p.name || '' } : { data: p.data, name: p.name || 'file', mime: p.mime || '' })
  };

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  try {
    const action = editingId ? 'update' : 'add';
    const r = await apiPostQueuedable({ action, token: state.token, record }, record.client);
    if (!r.ok) throw new Error(r.error || 'Ошибка сохранения');
    if (r.queued) {
      const localRec = { ...record, abc:'', author: state.email, photos: [], updatedBy: state.email, updatedAt: new Date().toISOString() };
      if (action === 'add') crmCache.push(localRec);
      else { const i = crmCache.findIndex(x => String(x.id) === String(record.id)); if (i >= 0) crmCache[i] = { ...crmCache[i], ...localRec }; }
      try {
        const pending = JSON.parse(localStorage.getItem('sds_pending_crm') || '[]');
        const idx = pending.findIndex(p => String(p.id) === String(localRec.id));
        if (idx >= 0) pending[idx] = localRec; else pending.push(localRec);
        localStorage.setItem('sds_pending_crm', JSON.stringify(pending));
      } catch (e) {}
      renderCrmTable();
      uiAlert('📴 Нет сети. Запись сохранена локально.');
      editingId = null; duplicateSourceId = '';
      closeCrmModal(); clearSelection();
      return;
    }
    editingId = null; duplicateSourceId = '';
    closeCrmModal(); await loadCrmData(true); clearSelection();
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
  finally { btn.disabled = false; }
}
function duplicateRecordById(id) {
  const record = crmCache.find(r => String(r.id) === String(id));
  if (!record) return uiAlert('Запись не найдена.');
  if (!canCreateOppositeDistributor(record)) return uiAlert('Дублирование недоступно: для этого ИНН разрешена только одна запись ЭТМ и одна запись РС.');
  const sourceDist = canonicalDistributor(record.distributor);
  const targetDist = sourceDist === 'ЭТМ' ? 'РС' : 'ЭТМ';
  const pair = validateClientPair(record.inn, targetDist, null);
  if (!pair.ok) return uiAlert(pair.error);
  openCrmModal();
  duplicateSourceId = String(record.id);
  document.getElementById('crmModalTitle').textContent = 'Дублирование записи';
  document.getElementById('crmRegion').value = record.region || '';
  document.getElementById('crmCity').value = record.city || '';
  document.getElementById('crmOffice').value = record.office || '';
  document.getElementById('crmClient').value = record.client || '';
  document.getElementById('crmInn').value = record.inn || '';
  document.getElementById('crmClientCode').value = '';
  document.getElementById('crmClientFio').value = record.clientFio || '';
  document.getElementById('crmClientEmail').value = record.clientEmail || '';
  document.getElementById('crmPhone').value = record.phone || '';
  document.getElementById('crmClientStatus').value = record.clientStatus || '';
  document.getElementById('crmDistributor').value = targetDist;
  document.getElementById('crmActions').value = record.actions === '—' ? '' : (record.actions || '');
  document.getElementById('crmAmount').value = record.amount || '';
  document.getElementById('crmPlan').value = record.plan === '—' ? '' : (record.plan || '');
  document.getElementById('crmDeadline').value = record.deadline && record.deadline !== '—' ? record.deadline : '';
  document.getElementById('crmComment').value = record.comment || '';
  setContacts('client', parseContacts(record.clientContacts));
  setContacts('manager', parseContacts(record.managerContacts));
  if (pickerWidgets.crmObservers) pickerWidgets.crmObservers.setSelected(String(record.observers || '').split(',').map(s => s.trim()).filter(Boolean));
  currentPhotos = (record.photos || []).map(p => ({ id: p.id, url: p.url, full: p.full, name: p.name || '' }));
  renderPhotoPreview();
  document.getElementById('submitBtn').textContent = '📋 Создать запись для ' + targetDist;
  validateInnOnInput(document.getElementById('crmInn'));
}

/* ================= ПЕРЕНАЗНАЧЕНИЕ АВТОРА ЗАПИСИ ================= */
async function reassignAuthor(recordId) {
  if (state.role !== 'admin') { uiAlert('Только администратор'); return; }
  const id = recordId || editingId;
  if (!id) { uiAlert('Сначала выберите запись'); return; }
  await loadAssignees(true);
  if (recordId && !editingId) { editRowById(recordId); return; }
  const chosen = pickerWidgets.crmAuthor ? pickerWidgets.crmAuthor.getSelected() : [];
  if (chosen.length === 0) { uiAlert('Выберите email нового автора'); return; }
  if (chosen.length > 1) { uiAlert('Только один автор'); return; }
  const newAuthor = chosen[0];
  if (!(await uiConfirm(`Переназначить на ${getUserDisplayName(newAuthor)}?`))) return;
  try {
    const r = await apiPost({ action:'reassignAuthor', token: state.token, recordId: id, newAuthor });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    uiAlert('✅ Переназначено на ' + getUserDisplayName(r.author));
    if (editingId) cancelEdit();
    await loadCrmData(true);
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}

/* ================= ИСТОРИЯ КЛИЕНТА ================= */
function showClientHistory(recordId) {
  const rec = crmCache.find(r => String(r.id) === String(recordId));
  if (!rec) return;
  currentHistoryRecordId = String(recordId);
  document.getElementById('clientHistoryTitle').textContent = `История: ${rec.client}`;
  document.getElementById('clientHistoryBody').innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-muted);">⏳ Загрузка...</td></tr>';
  document.getElementById('clientHistoryModal').classList.remove('hidden');
  apiPost({ action:'history.list', token: state.token, recordId })
    .then(r => {
      if (!r.ok) {
        document.getElementById('clientHistoryBody').innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--error);">Ошибка: ${escapeHtml(r.error)}</td></tr>`;
        return;
      }
      currentClientHistoryRows = r.history || [];
      if (currentClientHistoryRows.length === 0) {
        document.getElementById('clientHistoryBody').innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;color:var(--text-muted);">Этапов пока нет.</td></tr>';
        return;
      }
      const me = String(state.email || '').toLowerCase();
      const owner = String(rec.author || '').toLowerCase();
      document.getElementById('clientHistoryBody').innerHTML = currentClientHistoryRows.map(h => {
        const allowed = state.role === 'admin' || owner === me || String(h.author || '').toLowerCase() === me;
        const edit = allowed ? `<button class="btn btn-outline btn-sm" onclick="editHistoryStage('${escapeHtml(h.stageId)}')">✏️ Изменить</button>` : '—';
        return `<tr>
          <td>${escapeHtml(h.date || '—')}</td>
          <td style="text-align:left;">${escapeHtml(h.action || '—')}</td>
          <td style="text-align:left;">${escapeHtml(h.comment || '—')}</td>
          <td style="font-size:11px;">${escapeHtml(getUserDisplayName(h.author) || '—')}</td>
          <td>${edit}</td>
        </tr>`;
      }).join('');
    })
    .catch(e => {
      document.getElementById('clientHistoryBody').innerHTML = `<tr><td colspan="5" style="color:var(--error);">Ошибка: ${escapeHtml(e.message || e)}</td></tr>`;
    });
}
function closeClientHistory() { document.getElementById('clientHistoryModal').classList.add('hidden'); }
function openAddHistory() {
  if (!editingId) { uiAlert('Сначала откройте запись на редактирование'); return; }
  const rec = crmCache.find(r => String(r.id) === String(editingId));
  if (!rec) return;
  currentHistoryRecordId = String(rec.id);
  currentHistoryStageId = null;
  document.getElementById('historyEditorTitle').textContent = '📜 Добавить этап в историю';
  document.getElementById('addHistorySaveBtn').textContent = '💾 Добавить';
  document.getElementById('addHistoryDeleteBtn').classList.add('hidden');
  document.getElementById('addHistoryClient').textContent = `${rec.client} (ИНН ${rec.inn || '—'})`;
  document.getElementById('addHistoryDate').value = new Date().toISOString().slice(0,10);
  document.getElementById('addHistoryAction').value = '';
  document.getElementById('addHistoryComment').value = '';
  const m = document.getElementById('addHistoryMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('addHistoryModal').classList.remove('hidden');
}
function closeAddHistory() {
  document.getElementById('addHistoryModal').classList.add('hidden');
  currentHistoryStageId = null;
}
function editHistoryStage(stageId) {
  const s = currentClientHistoryRows.find(x => String(x.stageId) === String(stageId));
  if (!s) return uiAlert('Этап не найден.');
  currentHistoryStageId = String(s.stageId);
  document.getElementById('addHistoryClient').textContent = document.getElementById('clientHistoryTitle').textContent.replace(/^История:\s*/, '');
  let dateVal = String(s.date || '');
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(dateVal)) {
    const [dd, mm, yy] = dateVal.split('.'); dateVal = `${yy}-${mm}-${dd}`;
  } else if (dateVal.includes('T')) dateVal = dateVal.slice(0,10);
  document.getElementById('addHistoryDate').value = dateVal;
  document.getElementById('addHistoryAction').value = s.action || '';
  document.getElementById('addHistoryComment').value = s.comment || '';
  document.getElementById('historyEditorTitle').textContent = '✏️ Редактировать этап истории';
  document.getElementById('addHistorySaveBtn').textContent = '💾 Сохранить';
  document.getElementById('addHistoryDeleteBtn').classList.remove('hidden');
  const m = document.getElementById('addHistoryMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('addHistoryModal').classList.remove('hidden');
}
async function submitAddHistory() {
  const date = document.getElementById('addHistoryDate').value;
  const actionText = document.getElementById('addHistoryAction').value.trim();
  const comment = document.getElementById('addHistoryComment').value.trim();
  const m = document.getElementById('addHistoryMsg');
  if (!actionText) { m.className = 'auth-message error'; m.textContent = 'Введите действие'; return; }
  const btn = document.getElementById('addHistorySaveBtn');
  btn.disabled = true;
  const stageId = currentHistoryStageId;
  try {
    const payload = stageId
      ? { action:'history.update', token: state.token, stageId, date, stageAction: actionText, comment }
      : { action:'history.add', token: state.token, recordId: currentHistoryRecordId, date, stageAction: actionText, comment };
    const r = await apiPost(payload);
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    const recId = currentHistoryRecordId;
    closeAddHistory();
    if (r.actions) {
      const i = crmCache.findIndex(x => String(x.id) === String(recId));
      if (i >= 0) crmCache[i].actions = r.actions;
      renderCrmTable();
    }
    if (stageId && !document.getElementById('clientHistoryModal').classList.contains('hidden')) showClientHistory(recId);
    uiAlert(stageId ? '✅ Этап истории обновлён' : '✅ Этап добавлен в историю');
  } catch (e) { m.className = 'auth-message error'; m.textContent = e.message; }
  finally { btn.disabled = false; }
}
async function deleteHistoryStage() {
  if (!currentHistoryStageId) return;
  if (!(await uiConfirm('Удалить этот этап истории?'))) return;
  const btn = document.getElementById('addHistoryDeleteBtn');
  btn.disabled = true;
  try {
    const r = await apiPost({ action:'history.delete', token: state.token, stageId: currentHistoryStageId });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    const recId = currentHistoryRecordId;
    closeAddHistory();
    if (r.actions !== undefined) {
      const i = crmCache.findIndex(x => String(x.id) === String(recId));
      if (i >= 0) crmCache[i].actions = r.actions;
      renderCrmTable();
    }
    if (!document.getElementById('clientHistoryModal').classList.contains('hidden')) showClientHistory(recId);
    uiAlert('✅ Этап удалён');
  } catch (e) {
    const m = document.getElementById('addHistoryMsg'); m.className = 'auth-message error'; m.textContent = e.message;
  }
  finally { btn.disabled = false; }
}
