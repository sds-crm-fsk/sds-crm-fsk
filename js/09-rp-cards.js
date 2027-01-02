/* ================= КАРТОЧКИ РП ================= */
function setRpHalf(half) {
  currentRpHalf = String(half);
  document.querySelectorAll('#rpHalfTabs .half-tab').forEach(b => b.classList.toggle('active', String(b.dataset.half) === currentRpHalf));
  renderRpCards();
}
async function loadRpCards(silent) {
  const status = document.getElementById('rpCardsStatus');
  status.className = 'status-badge loading'; status.textContent = '⏳ Загрузка...';
  if (!isOnline()) {
    status.className = 'status-badge offline';
    status.textContent = '📴 Офлайн · карточек: ' + rpCardsCache.length;
    renderRpCards(); return;
  }
  try {
    const r = await apiPost({ action:'rpcard.list', token: state.token });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    rpCardsCache = r.cards || [];
    try { localStorage.setItem('sds_rpcards_cache', JSON.stringify(rpCardsCache)); } catch (e) {}
    status.className = 'status-badge online'; status.textContent = '✅ Карточек: ' + rpCardsCache.length;
    renderRpCards();
  } catch (e) {
    status.className = 'status-badge offline'; status.textContent = '❌ ' + e.message;
    renderRpCards();
  }
}
function rpCardVisible(card) {
  const r = state.role;
  if (r === 'admin') return true;
  const me = String(state.email || '').toLowerCase();
  if (r === 'kam_etm') return canonicalDistributor(card.distributor) === 'ЭТМ';
  if (r === 'kam_rs') return canonicalDistributor(card.distributor) === 'РС';
  if (r === 'rp') return String(card.rpEmail || '').toLowerCase() === me;
  return false;
}
function renderRpCards() {
  const content = document.getElementById('rpCardsContent');
  const empty = document.getElementById('rpCardsEmpty');
  if (!content) return;
  ['rpDist','rpEmail'].forEach(renderMsf);
  const q = (document.getElementById('rpCardSearch').value || '').toLowerCase().trim();
  const half = currentRpHalf;
  const list = rpCardsCache.filter(card => {
    if (!rpCardVisible(card)) return false;
    if (String(card.half || '1') !== half) return false;
    if (!msfMatch('rpDist', card.distributor)) return false;
    if (!msfMatch('rpEmail', card.rpEmail)) return false;
    if (q) {
      const hay = [card.rpFio, card.rpEmail, card.title, card.period].map(v => String(v || '')).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (list.length === 0) { content.innerHTML = ''; empty.style.display = 'block'; document.getElementById('rpCardsTotals').classList.add('hidden'); return; }
  empty.style.display = 'none';
  content.innerHTML = list.map(card => {
  const plan27 = (card.months || []).reduce((s, m) => s + (Number(m.y2027) || 0), 0);
  const fact26 = (card.months || []).reduce((s, m) => s + (Number(m.y2026) || 0), 0);
  const fact25 = (card.months || []).reduce((s, m) => s + (Number(m.y2025) || 0), 0);
  const growth = fact26 > 0 ? (((plan27 - fact26) / fact26) * 100).toFixed(1) + '%' : '-';
  const kpisHtml = (card.kpis || []).slice(0, 4).map(k =>
    `<div class="rp-kpi"><div class="l">${escapeHtml(k.label || '')}</div><div class="v">${escapeHtml(k.value || '-')}</div></div>`).join('');
  const canEdit = state.role === 'admin' || String(card.rpEmail || '').toLowerCase() === String(state.email || '').toLowerCase();

  const actionsHtml = (card.actions || []).length ? `
    <div style="margin-bottom:12px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;">🛠 Действия</div>
      <ul style="margin:0;padding-left:18px;font-size:13px;">
        ${(card.actions || []).map(a => `<li>${escapeHtml(String(a))}</li>`).join('')}
      </ul>
    </div>` : '';

  const clientsHtml = (card.clients || []).length ? `
    <div style="margin-bottom:12px;">
      <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;">🤝 Ключевые клиенты</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${(card.clients || []).map(c => `<span style="background:#f8fafc;border:1px solid var(--border);border-radius:20px;padding:4px 10px;font-size:12px;">${escapeHtml(c.name || '')}${c.amount ? ' · ' + formatRub(c.amount) : ''}</span>`).join('')}
      </div>
    </div>` : '';

    return `<div class="rp-card">
    <div class="rp-card-head">
      <div class="rp-card-headgroup">
        ${distEmblem(card.distributor)}
        <div>
          <div class="rp-card-name">${escapeHtml(card.rpFio || getUserDisplayName(card.rpEmail))}</div>
          <div class="rp-card-sub">${escapeHtml(card.distributor || '-')} · ${escapeHtml(card.period || '')} · ${escapeHtml(card.goal || '')}</div>
        </div>
      </div>
      ${canEdit ? `<button class="btn btn-outline btn-sm" onclick="openRpCardEditor('${card.id}')">✏️ Редактировать</button>` : ''}
    </div>

    <div class="rp-kpis">${kpisHtml || '<div class="rp-kpi"><div class="l">Данные</div><div class="v">—</div></div>'}</div>
    ${actionsHtml}
    ${clientsHtml}
    <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:var(--text-muted);margin-bottom:12px;">
      <span>План 2027: <b style="color:var(--text-main);">${formatRub(plan27)}</b></span>
      <span>Факт 2026: <b style="color:var(--text-main);">${formatRub(fact26)}</b></span>
      <span>Факт 2025: <b style="color:var(--text-main);">${formatRub(fact25)}</b></span>
      <span>Рост: <b style="color:var(--primary);">${growth}</b></span>
    </div>
    <div class="chart-wrapper" id="rpChart_${card.id}"></div>
  </div>`;
}).join('');


  list.forEach(card => {
    const host = document.getElementById('rpChart_' + card.id);
    if (host) renderRpCardChart(host, card);
  });

  const tot = document.getElementById('rpCardsTotals');
  const totalPlan = list.reduce((s, c) => s + (c.months || []).reduce((x, m) => x + (Number(m.y2027) || 0), 0), 0);
  const totalF26 = list.reduce((s, c) => s + (c.months || []).reduce((x, m) => x + (Number(m.y2026) || 0), 0), 0);
  const totalF25 = list.reduce((s, c) => s + (c.months || []).reduce((x, m) => x + (Number(m.y2025) || 0), 0), 0);
  tot.classList.remove('hidden');
  tot.innerHTML = `
    <div class="item"><span class="label">Карточек</span><span class="value">${list.length}</span></div>
    <div class="item"><span class="label">План 2027</span><span class="value" style="color:var(--primary);">${formatRub(totalPlan)}</span></div>
    <div class="item"><span class="label">Факт 2026</span><span class="value">${formatRub(totalF26)}</span></div>
    <div class="item"><span class="label">Факт 2025</span><span class="value">${formatRub(totalF25)}</span></div>`;
}
function renderRpCardChart(container, card) {
  const months = card.months || [];
  if (months.length === 0) { container.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:13px;">Нет данных по месяцам</div>'; return; }
  const labels = months.map(m => m.month || '');
  const y2025 = months.map(m => Number(m.y2025) || 0);
  const y2026 = months.map(m => Number(m.y2026) || 0);
  const y2027 = months.map(m => Number(m.y2027) || 0);
      container.classList.add('zoomable');
  renderBarChart(container, { labels, y2025, y2026, y2027 });
  let lineWrap = container.nextElementSibling;
  if (!lineWrap || !lineWrap.classList.contains('rp-line-wrap')) {
    lineWrap = document.createElement('div');
    lineWrap.className = 'chart-wrapper rp-line-wrap zoomable';
    lineWrap.style.marginTop = '8px';
    container.parentNode.insertBefore(lineWrap, container.nextSibling);
  }
  renderLineChart(lineWrap, { labels, y2025, y2026, y2027 });
}
function openRpCardEditor(cardId) {
  currentRpCardId = cardId || null;
  const isEdit = !!cardId;
  const card = isEdit ? rpCardsCache.find(c => String(c.id) === String(cardId)) : null;
  document.getElementById('rpCardModalTitle').textContent = isEdit ? 'Редактирование карточки РП' : 'Новая карточка РП';
const rpEmailGroup = document.getElementById('rpEmailWidget');
if (rpEmailGroup && rpEmailGroup.closest('.form-group')) {
  rpEmailGroup.closest('.form-group').style.display = (state.role === 'rp') ? 'none' : '';
}
  document.getElementById('rpCardDeleteBtn').classList.toggle('hidden', !isEdit || state.role !== 'admin');
  const m = document.getElementById('rpCardMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('rpDist').value = card ? card.distributor || 'ЭТМ' : 'ЭТМ';
  document.getElementById('rpFio').value = card ? card.rpFio || '' : '';
  document.getElementById('rpYear').value = card ? card.year || '' : new Date().getFullYear() + 1;
  document.getElementById('rpTitle').value = card ? card.title || '' : '';
  document.getElementById('rpPeriod').value = card ? card.period || '' : '';
  document.getElementById('rpGoal').value = card ? card.goal || '' : '';
  if (pickerWidgets.rpEmail) {
    pickerWidgets.rpEmail.setSelected(card && card.rpEmail ? [card.rpEmail] : []);
    const input = document.getElementById('rpEmailInput');
    if (input) input.disabled = state.role === 'rp';
  }
  document.getElementById('rpKpisBlock').innerHTML = '';
  document.getElementById('rpActionsBlock').innerHTML = '';
  document.getElementById('rpMonthsBlock').innerHTML = '';
  document.getElementById('rpClientsBlock').innerHTML = '';
  if (card) {
    (card.kpis || []).forEach(k => addRpKpiRow(k));
    (card.actions || []).forEach(a => addRpActionRow(a));
    (card.months || []).forEach(m2 => addRpMonthRow(m2));
    (card.clients || []).forEach(c => addRpClientRow(c));
  } else {
    addRpKpiRow(); addRpActionRow(); addRpMonthRow();
  }
  updateRpCardPreview();
  document.getElementById('rpCardModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeRpCardEditor() {
  document.getElementById('rpCardModal').classList.add('hidden');
  document.body.style.overflow = '';
  currentRpCardId = null;
}
function addRpKpiRow(data) {
  const block = document.getElementById('rpKpisBlock');
  if (!block) return;
  const div = document.createElement('div');
  div.className = 'kpi-row';
  div.innerHTML = `
    <input type="text" placeholder="Показатель" value="${escapeHtml(data && data.label || '')}" oninput="updateRpCardPreview()">
    <input type="text" placeholder="Значение" value="${escapeHtml(data && data.value || '')}" oninput="markRpKpiManual(this); updateRpCardPreview()" onchange="applyRpGoalFromKpi(this)">
    <input type="text" placeholder="Подсказка" value="${escapeHtml(data && data.hint || '')}" oninput="updateRpCardPreview()">
    <button type="button" class="row-x" onclick="this.parentElement.remove(); updateRpCardPreview();">✕</button>`;
  if (data && data.value) div.dataset.manual = '1';
block.appendChild(div);
}

function markRpKpiManual(input) {
  const row = input.closest('.kpi-row');
  if (!row) return;
  row.dataset.manual = '1';
}

function applyRpGoalFromKpi(input) {
  const row = input.closest('.kpi-row');
  if (!row) return;
  const label = row.querySelector('input');
  if (label && /цель/i.test(label.value)) applyRpGoalToPlan();
}


function autoRecalcRpKpi() {
  const data = collectRpCardEditor();
  const months = data.months || [];
  const sum = key => months.reduce((s, m) => s + (Number(m[key]) || 0), 0);
  const f25 = sum('y2025'), f26 = sum('y2026'), p27 = sum('y2027');
  const pct = (a, b) => b ? ((a / b - 1) * 100).toLocaleString('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + '%' : '—';
  const n = months.length;
  const fill = [
    ['📊 План 2027' + (n ? ', ' + n + ' мес.' : ''), formatRub(p27), p27.toLocaleString('ru-RU') + ' ₽'],
    ['📈 Факт 2026' + (n ? ', ' + n + ' мес.' : ''), formatRub(f26), f26.toLocaleString('ru-RU') + ' ₽'],
    ['🚀 Прирост 2026/2025', pct(f26, f25), 'по внесённым месяцам'],
    ['🎯 Цель 2027/2026', pct(p27, f26), 'к факту 2026']
  ];
  fill.forEach((v, i) => {
    let row = document.querySelectorAll('#rpKpisBlock .kpi-row')[i];
    if (!row) { addRpKpiRow(); row = document.querySelectorAll('#rpKpisBlock .kpi-row')[i]; }
    if (row.dataset.manual === '1') return;
    const inputs = row.querySelectorAll('input');
    inputs[0].value = v[0]; inputs[1].value = v[1]; inputs[2].value = v[2];
  });
}

async function applyRpGoalToPlan() {
  const kpiRows = document.querySelectorAll('#rpKpisBlock .kpi-row');
  let goalRow = null;
  kpiRows.forEach(r => {
    const inp = r.querySelectorAll('input');
    if (inp[0] && /цель/i.test(inp[0].value)) goalRow = r;
  });
  if (!goalRow) return;
  const val = (goalRow.querySelectorAll('input')[1].value || '').trim();
  const m = val.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!m) return;
  const k = 1 + parseFloat(m[0]) / 100;

  const factInputs = Array.from(document.querySelectorAll('#rpMonthsBlock input[placeholder="2026"]'));
  const planInputs = Array.from(document.querySelectorAll('#rpMonthsBlock input[placeholder="2027"]'));
  if (!factInputs.length || factInputs.length !== planInputs.length) return;

  const f26 = factInputs.reduce((s, i) => s + (Number(i.value) || 0), 0);
  if (!f26) return;

  const curSum = planInputs.reduce((s, i) => s + (Number(i.value) || 0), 0);
  if (curSum > 0 && !(await uiConfirm('Пересчитать план по факту 2026? Текущие значения плана будут заменены (перераспределение по месяцам придётся править заново).'))) return;

  factInputs.forEach((inp, i) => {
    const f = Number(inp.value) || 0;
    planInputs[i].value = f ? Math.round(f * k) : '';
  });
  autoRecalcRpKpi();
}


function calcRpKpiFromMonths() {
  const data = collectRpCardEditor();
  const months = data.months || [];
  const sum = key => months.reduce((s, m) => s + (Number(m[key]) || 0), 0);
  const f25 = sum('y2025'), f26 = sum('y2026'), p27 = sum('y2027');
  const pct = (a, b) => b ? ((a / b - 1) * 100).toLocaleString('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + '%' : '—';
  const n = months.length || 6;
  const fill = [
    ['📊 План 2027, ' + n + ' мес.', formatRub(p27), p27.toLocaleString('ru-RU') + ' ₽'],
    ['📈 Факт 2026, ' + n + ' мес.', formatRub(f26), f26.toLocaleString('ru-RU') + ' ₽'],
    ['🚀 Прирост 2026/2025', pct(f26, f25), 'по внесённым месяцам'],
    ['🎯 Цель 2027/2026', pct(p27, f26), 'к факту 2026']
  ];
  const rows = document.querySelectorAll('#rpKpisBlock .kpi-row');
    fill.forEach((v, i) => {
    if (!rows[i]) addRpKpiRow();
    const r = document.querySelectorAll('#rpKpisBlock .kpi-row')[i];
    delete r.dataset.manual;
    const inputs = r.querySelectorAll('input');
    inputs[0].value = v[0]; inputs[1].value = v[1]; inputs[2].value = v[2];
  });

  updateRpCardPreview();
}


function addRpActionRow(text) {
  const block = document.getElementById('rpActionsBlock');
  if (!block) return;
  const div = document.createElement('div');
  div.className = 'contact-row';
  div.style.gridTemplateColumns = '1fr auto';
  div.innerHTML = `
    <input type="text" placeholder="Действие" value="${escapeHtml(text || '')}" oninput="updateRpCardPreview()">
    <button type="button" class="row-x" onclick="this.parentElement.remove(); updateRpCardPreview();">✕</button>`;
  block.appendChild(div);
}
function addRpMonthRow(data) {
  const block = document.getElementById('rpMonthsBlock');
  if (!block) return;
  const div = document.createElement('div');
  div.className = 'month-row';
  div.innerHTML = `
    <input type="text" placeholder="Месяц" value="${escapeHtml(data && data.month || '')}" oninput="updateRpCardPreview()">
    <input type="number" placeholder="2025" value="${data && data.y2025 !== undefined ? data.y2025 : ''}" oninput="updateRpCardPreview(); autoRecalcRpKpi()">
    <input type="number" placeholder="2026" value="${data && data.y2026 !== undefined ? data.y2026 : ''}" oninput="updateRpCardPreview(); autoRecalcRpKpi()">
    <input type="number" placeholder="2027" value="${data && data.y2027 !== undefined ? data.y2027 : ''}" oninput="updateRpCardPreview(); autoRecalcRpKpi()">
    <button type="button" class="row-x" onclick="this.parentElement.remove(); updateRpCardPreview();">✕</button>`;
  block.appendChild(div);
}
function addRpClientRow(data) {
  const block = document.getElementById('rpClientsBlock');
  if (!block) return;
  const div = document.createElement('div');
  div.className = 'client-row';
  div.innerHTML = `
    <input type="text" placeholder="Клиент" value="${escapeHtml(data && data.name || '')}" oninput="updateRpCardPreview()">
    <input type="number" placeholder="Сумма, ₽" value="${data && data.amount !== undefined ? data.amount : ''}" oninput="updateRpCardPreview()">
    <button type="button" class="row-x" onclick="this.parentElement.remove(); updateRpCardPreview();">✕</button>`;
  block.appendChild(div);
}
function collectRpCardEditor() {
  const kpis = [...document.querySelectorAll('#rpKpisBlock .kpi-row')].map(row => {
    const inputs = row.querySelectorAll('input');
    return { label: inputs[0].value.trim(), value: inputs[1].value.trim(), hint: inputs[2].value.trim() };
  }).filter(k => k.label || k.value);
  const actions = [...document.querySelectorAll('#rpActionsBlock input')].map(i => i.value.trim()).filter(Boolean);
  const months = [...document.querySelectorAll('#rpMonthsBlock .month-row')].map(row => {
    const inputs = row.querySelectorAll('input');
    return { month: inputs[0].value.trim(), y2025: Number(inputs[1].value) || 0, y2026: Number(inputs[2].value) || 0, y2027: Number(inputs[3].value) || 0 };
  }).filter(m => m.month || m.y2025 || m.y2026 || m.y2027);
  const clients = [...document.querySelectorAll('#rpClientsBlock .client-row')].map(row => {
    const inputs = row.querySelectorAll('input');
    return { name: inputs[0].value.trim(), amount: Number(inputs[1].value) || 0 };
  }).filter(c => c.name || c.amount);
  const rpSel = pickerWidgets.rpEmail ? pickerWidgets.rpEmail.getSelected() : [];
  return {
    id: currentRpCardId || ('rpc_' + Date.now() + '_' + Math.floor(Math.random() * 1000)),
    rpEmail: rpSel[0] || (state.role === 'rp' ? String(state.email || '').trim().toLowerCase() : ''),
    rpFio: document.getElementById('rpFio').value.trim(),
    distributor: document.getElementById('rpDist').value,
    year: Number(document.getElementById('rpYear').value) || new Date().getFullYear() + 1,
    half: currentRpHalf,
    title: document.getElementById('rpTitle').value.trim(),
    period: document.getElementById('rpPeriod').value.trim(),
    goal: document.getElementById('rpGoal').value.trim(),
    kpis, actions, months, clients
  };
}
function updateRpCardPreview() {
  const data = collectRpCardEditor();
  const host = document.getElementById('rpCardPreviewChart');
  if (host) renderRpCardChart(host, data);
}
async function saveRpCardFromEditor() {
  const card = collectRpCardEditor();
  const m = document.getElementById('rpCardMsg');
  if (!card.rpEmail) { m.className = 'auth-message error'; m.textContent = 'Выберите РП'; return; }
  if (!card.distributor) { m.className = 'auth-message error'; m.textContent = 'Выберите дистрибьютора'; return; }
  try {
    const r = await apiPost({ action:'rpcard.save', token: state.token, card });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    m.className = 'auth-message success'; m.textContent = 'Сохранено';
    closeRpCardEditor();
    await loadRpCards(true);
  } catch (e) { m.className = 'auth-message error'; m.textContent = e.message; }
}
async function deleteCurrentRpCard() {
  if (!currentRpCardId) return;
  if (!(await uiConfirm('Удалить карточку?'))) return;
  try {
    const r = await apiPost({ action:'rpcard.delete', token: state.token, cardId: currentRpCardId });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    closeRpCardEditor(); await loadRpCards(true);
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}
function exportRpCards() {
  if (rpCardsCache.length === 0) { uiAlert('Карточек нет'); return; }
  const MONTHS = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
  const YEARS = ['y2025','y2026','y2027'];
  const header = ['РП','Дистрибьютор','Полугодие','Год','Цель'];
  MONTHS.forEach(mn => YEARS.forEach(y => header.push(mn + ' ' + y.slice(1))));
  header.push('План 2027','Факт 2026','Факт 2025');
  const rows = [header];
  rpCardsCache.forEach(c => {
    const months = c.months || [];
    const get = (mn, y) => {
      const m = months.find(x => String(x.month || '').toLowerCase().slice(0, 3) === mn.toLowerCase());
      return m ? (Number(m[y]) || 0) : 0;
    };
    const p27 = months.reduce((s, m) => s + (Number(m.y2027) || 0), 0);
    const f26 = months.reduce((s, m) => s + (Number(m.y2026) || 0), 0);
    const f25 = months.reduce((s, m) => s + (Number(m.y2025) || 0), 0);
    const row = [c.rpFio || c.rpEmail, c.distributor, c.half || '1', c.year || '', c.goal || ''];
    MONTHS.forEach(mn => YEARS.forEach(y => row.push(get(mn, y))));
    row.push(p27, f26, f25);
    rows.push(row);
  });
  let html = '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><table border="1">';
  rows.forEach(r => { html += '<tr>' + r.map(c => `<td>${escapeHtml(c)}</td>`).join('') + '</tr>'; });
  html += '</table></body></html>';
  const blob = new Blob(['\uFEFF' + html], { type:'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = 'rp_cards_' + new Date().toISOString().slice(0,10) + '.xls';
  a.click(); URL.revokeObjectURL(url);
}

async function handleRpCardsImport(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (typeof XLSX === 'undefined') { await window.ensureXLSX().catch(function(){}); }
  try {
    const buf = await file.arrayBuffer();
let rows;
if (typeof XLSX !== 'undefined') {
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
} else {
  const text = new TextDecoder('utf-8').decode(buf);
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const table = doc.querySelector('table');
  if (table) {
    rows = [];
    table.querySelectorAll('tr').forEach(tr => {
      const cells = [];
      tr.querySelectorAll('td,th').forEach(td => cells.push(td.textContent.trim()));
      if (cells.length) rows.push(cells);
    });
  } else {
    rows = parseCsvRows(text);
  }
}

    if (rows.length < 2) throw new Error('Файл пуст');
    const header = rows[0].map(h => String(h || '').trim().toLowerCase());
    const colEmail = header.findIndex(h => h.includes('email') || h.includes('почт') || h.includes('логин'));
    const colFio = header.findIndex(h => h.includes('фио'));
    const colDist = header.findIndex(h => h.includes('дистриб'));
    const colHalf = header.findIndex(h => h.includes('полугод'));
    const colYear = header.findIndex(h => h === 'год');
    const monthCols = [];
    header.forEach((h, i) => {
      const m = h.match(/^([а-яё]+)\s*(\d{4})?$/i);
if (m) monthCols.push({ idx: i, name: m[1], year: m[2] || null });
});

    const cards = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const rpEmail = String(colEmail >= 0 ? row[colEmail] : '').trim().toLowerCase();
      if (!rpEmail) continue;
      const rawDist = String(colDist >= 0 ? row[colDist] : '').toLowerCase();
      const distributor = (rawDist.includes('рс') || rawDist.includes('рус')) ? 'РС' : 'ЭТМ';
      const rawHalf = String(colHalf >= 0 ? row[colHalf] : '');
      const half = rawHalf.includes('2') ? '2' : '1';
      const year = Number(colYear >= 0 ? row[colYear] : 0) || new Date().getFullYear() + 1;
     const MONTH_NUM = { 'янв':1,'фев':2,'мар':3,'апр':4,'май':5,'июн':6,'июл':7,'авг':8,'сен':9,'окт':10,'ноя':11,'дек':12 };
const halfNum = half === '2' ? 2 : 1;
const months = [];
for (const mc of monthCols) {
  const mnum = MONTH_NUM[String(mc.name).toLowerCase().slice(0, 3)];
  if (!mnum) continue;
  const useYear = mc.year || year;
  if (halfNum === 1 && mnum > 6) continue;
  if (halfNum === 2 && mnum < 7) continue;
  const v = Number(String(row[mc.idx]).replace(/\s/g, '').replace(',', '.')) || 0;
  const ex = months.find(m => m.month.toLowerCase() === mc.name);
  if (ex) ex['y' + useYear] = v;
  else months.push({ month: mc.name.charAt(0).toUpperCase() + mc.name.slice(1), ['y' + useYear]: v });
}

      cards.push({
        id: 'rpc_imp_' + Date.now() + '_' + i,
        rpEmail, distributor, half, year, months,
        rpFio: String(colFio >= 0 ? row[colFio] : '').trim(),
        kpis: [], actions: [], clients: []
      });
    }
    if (cards.length === 0) throw new Error('Нет данных');
    const r = await apiPost({ action: 'rpcard.import', token: state.token, cards });
    if (!r.ok) throw new Error(r.error || 'Ошибка импорта');
    uiAlert('✅ Сохранено карточек: ' + (r.imported ?? 0) + ' из ' + cards.length);
    await loadRpCards(true);
  } catch (e) { uiAlert('Ошибка импорта: ' + e.message); }
  event.target.value = '';
}

function parseCsvRows(text) {
  text = String(text || '').replace(/^\uFEFF/, '');
  const first = (text.split(/\r?\n/)[0] || '');
  const delim = (first.split(';').length > first.split(',').length) ? ';' : ',';
  const rows = []; let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === delim) { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.some(c => c !== '')) rows.push(row);
        row = [];
      } else field += ch;
    }
  }
  if (field !== '' || row.length) { row.push(field); if (row.some(c => c !== '')) rows.push(row); }
  return rows;
}


async function emailRpCards() {
  if (rpCardsCache.length === 0) { uiAlert('Карточек нет'); return; }
  try {
    const r = await apiPost({ action:'rpcard.email', token: state.token, cards: rpCardsCache });
    if (r.ok) uiAlert('✅ Отправлено на ' + r.sentTo);
    else uiAlert('Ошибка: ' + (r.error || 'не удалось отправить'));
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}

