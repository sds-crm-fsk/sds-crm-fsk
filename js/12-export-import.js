/* ================= ЭКСПОРТ / ИМПОРТ ЖУРНАЛА ================= */

function exportCRMJson() {
  if (crmCache.length === 0) { uiAlert('Журнал пуст'); return; }
  const blob = new Blob([JSON.stringify(crmCache, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'crm_backup_' + new Date().toISOString().slice(0,10) + '.json'; a.click();
  URL.revokeObjectURL(url);
}
function buildExcelHtml(data) {
  const headers = ['Регион','Город','Офис продаж','Контрагент','ИНН','Код клиента','ФИО клиента','Email клиента','Телефон','ABC','Действия','Потенциал, руб/год','Дистрибьютор','Статус клиента','План','Комментарий','Дедлайн','Наблюдатели','Контакты клиента','Контакты менеджера','Кол-во файлов','Ссылки'];
  let html = '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"><style>th{background:#0070C0;color:#fff;padding:8px;}td{padding:6px;border:1px solid #ddd;}</style></head><body><table border="1"><tr>' + headers.map(h => '<th>' + h + '</th>').join('') + '</tr>';
  data.forEach(r => {
    const links = (r.photos || []).map(p => p.full || p.url || '').filter(Boolean).join(', ');
    const cc = parseContacts(r.clientContacts).map(c => [c.fio, c.phone, c.email].filter(Boolean).join(' / ')).join('; ');
    const mc = parseContacts(r.managerContacts).map(c => [c.fio, c.phone, c.email].filter(Boolean).join(' / ')).join('; ');
    html += `<tr>
      <td>${escapeHtml(r.region || '')}</td><td>${escapeHtml(r.city || '')}</td><td>${escapeHtml(r.office || '')}</td>
      <td>${escapeHtml(r.client)}</td><td>${escapeHtml(r.inn || '')}</td><td>${escapeHtml(r.clientCode || '')}</td>
      <td>${escapeHtml(r.clientFio || '')}</td><td>${escapeHtml(r.clientEmail || '')}</td><td>${escapeHtml(r.phone || '')}</td>
      <td>${escapeHtml(r.abc || '')}</td><td>${escapeHtml(r.actions)}</td><td>${Number(r.amount) || 0}</td>
      <td>${escapeHtml(r.distributor)}</td><td>${escapeHtml(r.clientStatus || '')}</td>
      <td>${escapeHtml(r.plan)}</td><td>${escapeHtml(r.comment || '')}</td>
      <td>${r.deadline && r.deadline !== '—' ? r.deadline : ''}</td><td>${escapeHtml(r.observers || '')}</td>
      <td>${escapeHtml(cc)}</td><td>${escapeHtml(mc)}</td>
      <td>${(r.photos || []).length}</td><td>${escapeHtml(links)}</td></tr>`;
  });
  html += '</table></body></html>';
  return html;
}
function exportCRMExcel() {
  if (crmCache.length === 0) { uiAlert('Журнал пуст'); return; }
  const blob = new Blob(['\uFEFF' + buildExcelHtml(crmCache)], { type:'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'CRM_журнал_' + new Date().toISOString().slice(0,10) + '.xls';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
function normalizeDate(val) {
  if (!val || val === '—' || val === '') return '—';
  if (val instanceof Date) { const y = val.getFullYear(), m = String(val.getMonth()+1).padStart(2,'0'), d = String(val.getDate()).padStart(2,'0'); return `${y}-${m}-${d}`; }
  if (typeof val === 'number') { const utcDays = val - 25569; const dt = new Date(utcDays * 86400 * 1000); if (!isNaN(dt.getTime())) return dt.toISOString().slice(0,10); }
  const s = String(val).trim();
  const m = s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})$/);
  if (m) { let y = m[3]; if (y.length === 2) y = '20' + y; return `${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`; }
  const d = new Date(s); if (!isNaN(d.getTime())) return d.toISOString().slice(0,10);
  return s;
}
function clientKey(r) { return String(r.client || '').trim().toLowerCase(); }
const HEADER_MAP = {
  'регион':'region','region':'region','город':'city','city':'city','офис':'office','офис продаж':'office','office':'office',
  'контрагент':'client','клиент':'client','компания':'client','наименование':'client',
  'инн':'inn','inn':'inn','код клиента':'clientCode','код':'clientCode',
  'фио клиента':'clientFio','фио':'clientFio','email клиента':'clientEmail','email':'clientEmail','почта':'clientEmail',
  'телефон':'phone','тел':'phone','abc':'abc',
  'действия':'actions','выполненные действия':'actions','сумма':'amount','потенциал':'amount','потенциал, руб/год':'amount','продажи':'amount',
  'дистрибьютор':'distributor','проработка':'distributor','канал':'distributor',
  'план':'plan','план мероприятий':'plan','мероприятия':'plan',
  'комментарий':'comment','примечание':'comment',
  'дедлайн':'deadline','срок':'deadline','дата':'deadline',
  'наблюдатели':'observers',
  'статус клиента':'clientStatus','статус':'clientStatus',
  'контакты клиента':'clientContacts','контакты менеджера':'managerContacts'
};
function normalizeHeader(h) { return String(h || '').trim().toLowerCase().replace(/\s+/g,' '); }
function mapHeaders(headerRow) {
  const map = {};
  headerRow.forEach((h, idx) => { const key = HEADER_MAP[normalizeHeader(h)]; if (key && map[key] === undefined) map[key] = idx; });
  return map;
}
function rowsToRecords(rows) {
  if (!rows || rows.length < 2) throw new Error('Файл пуст');
  const map = mapHeaders(rows[0]);
  if (map.client === undefined) throw new Error('Нет колонки «Контрагент»');
  const records = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const rawClient = row[map.client];
    if (rawClient === undefined || String(rawClient).trim() === '') { records.push({ _empty:true }); continue; }
    const distRaw = map.distributor !== undefined ? String(row[map.distributor] || 'ЭТМ').trim() : 'ЭТМ';
    const distributor = (distRaw === 'РС' || distRaw.toLowerCase().includes('рус')) ? 'РС' : 'ЭТМ';
    const cs = map.clientStatus !== undefined ? String(row[map.clientStatus] || '').trim() : '';
    records.push({
      id: String(Date.now()) + '_' + i,
      region: map.region !== undefined ? String(row[map.region] || '').trim() : '',
      city: map.city !== undefined ? String(row[map.city] || '').trim() : '',
      office: map.office !== undefined ? String(row[map.office] || '').trim() : '',
      client: String(rawClient).trim(),
      inn: map.inn !== undefined ? String(row[map.inn] || '').trim() : '',
      clientCode: map.clientCode !== undefined ? String(row[map.clientCode] || '').trim() : '',
      clientFio: map.clientFio !== undefined ? String(row[map.clientFio] || '').trim() : '',
      clientEmail: map.clientEmail !== undefined ? String(row[map.clientEmail] || '').trim() : '',
      phone: map.phone !== undefined ? String(row[map.phone] || '').trim() : '',
      clientStatus: CLIENT_STATUSES.includes(cs) ? cs : 'Новый',
      actions: map.actions !== undefined ? (String(row[map.actions] || '').trim() || '—') : '—',
      amount: map.amount !== undefined ? (parseFloat(String(row[map.amount] || '0').replace(/\s/g,'').replace(',','.')) || 0) : 0,
      distributor,
      plan: map.plan !== undefined ? (String(row[map.plan] || '').trim() || '—') : '—',
      comment: map.comment !== undefined ? String(row[map.comment] || '').trim() : '',
      deadline: map.deadline !== undefined ? normalizeDate(row[map.deadline]) : '—',
      observers: map.observers !== undefined ? String(row[map.observers] || '').trim() : '',
      clientContacts: [], managerContacts: [], photos: []
    });
  }
  return records;
}
function showImportPreview(records) {
  const existing = new Set(crmCache.map(clientKey));
  const seen = new Set();
  const items = records.map(rec => {
    if (rec._empty) return { ...rec, status:'empty' };
    const key = clientKey(rec);
    if (existing.has(key)) return { ...rec, status:'skip' };
    if (seen.has(key)) return { ...rec, status:'skip' };
    seen.add(key);
    return { ...rec, status:'add' };
  });
  pendingImport = items;
  const added = items.filter(x => x.status === 'add').length;
  const skipped = items.filter(x => x.status === 'skip').length;
  const emptyCount = items.filter(x => x.status === 'empty').length;
  document.getElementById('importPreviewSummary').innerHTML = `
    <span class="chip add" style="padding:6px 12px;border-radius:20px;font-size:12px;font-weight:600;background:var(--success-bg);color:var(--success);">✅ Добавить: ${added}</span>
    <span class="chip skip" style="padding:6px 12px;border-radius:20px;font-size:12px;font-weight:600;background:var(--error-bg);color:var(--error);">🚫 Дубликаты: ${skipped}</span>
    <span class="chip empty" style="padding:6px 12px;border-radius:20px;font-size:12px;font-weight:600;background:#f1f5f9;color:var(--text-muted);">⭕ Пустые: ${emptyCount}</span>`;
  document.getElementById('importPreviewBody').innerHTML = items.map((it, i) => {
    if (it._empty || it.status === 'empty') return `<tr style="opacity:.5;"><td>${i+1}</td><td>пусто</td><td colspan="9">(пустая строка)</td></tr>`;
    const dateFmt = it.deadline && it.deadline !== '—' ? new Date(it.deadline).toLocaleDateString('ru-RU') : '—';
    return `<tr><td>${i+1}</td><td>${it.status === 'add' ? '✅' : '🚫'}</td>
      <td>${escapeHtml(it.region || '—')}</td><td>${escapeHtml(it.city || '—')}</td>
      <td>${escapeHtml(it.office || '—')}</td><td>${escapeHtml(it.client)}</td>
      <td>${escapeHtml(it.actions)}</td><td class="num">${(Number(it.amount) || 0).toLocaleString('ru-RU')} ₽</td>
      <td>${escapeHtml(it.distributor)}</td><td>${escapeHtml(it.plan)}</td><td>${dateFmt}</td></tr>`;
  }).join('');
  const applyBtn = document.getElementById('applyImportBtn');
  applyBtn.disabled = added === 0;
  applyBtn.textContent = added > 0 ? `✅ Применить (${added})` : 'Нет новых';
  document.getElementById('importPreviewModal').classList.remove('hidden');
}
function closeImportPreview() { document.getElementById('importPreviewModal').classList.add('hidden'); pendingImport = null; }
async function applyImportPreview() {
  if (!pendingImport) return;
  const toAdd = pendingImport.filter(x => x.status === 'add');
  if (toAdd.length === 0) { closeImportPreview(); return; }
  const btn = document.getElementById('applyImportBtn');
  btn.disabled = true; btn.textContent = '⏳ Импорт...';
  let ok = 0, fail = 0;
  try {
    for (const rec of toAdd) {
      const r = await apiPostQueuedable({ action:'add', token: state.token, record: rec }, rec.client);
      if (r.ok) ok++; else fail++;
    }
    closeImportPreview();
    if (isOnline()) await loadCrmData(true);
    uiAlert(`✅ Импортировано: ${ok}${fail ? ', ошибок: ' + fail : ''}`);
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
  finally { btn.disabled = false; }
}
async function handleImport(event) {
  const file = event.target.files[0];
  if (!file) return;
  const ext = file.name.split('.').pop().toLowerCase();
  try {
    if (ext === 'json') {
      const imported = JSON.parse(await file.text());
      if (!Array.isArray(imported)) throw new Error('JSON должен быть массивом');
      const records = imported.map((r, i) => {
        if (!r || !r.client || String(r.client).trim() === '') return { _empty:true };
        return {
          id: String(Date.now()) + '_' + i,
          region: String(r.region || '').trim(), city: String(r.city || '').trim(), office: String(r.office || '').trim(),
          client: String(r.client).trim(), inn: String(r.inn || '').trim(),
          clientCode: String(r.clientCode || '').trim(), clientFio: String(r.clientFio || '').trim(),
          clientEmail: String(r.clientEmail || '').trim(), phone: String(r.phone || '').trim(),
          clientStatus: CLIENT_STATUSES.includes(String(r.clientStatus || '')) ? r.clientStatus : 'Новый',
          actions: String(r.actions || '—').trim() || '—', amount: Number(r.amount) || 0,
          distributor: String(r.distributor || 'ЭТМ').trim(),
          plan: String(r.plan || '—').trim() || '—', comment: String(r.comment || '').trim(),
          deadline: normalizeDate(r.deadline), observers: String(r.observers || '').trim(),
          clientContacts: parseContacts(r.clientContacts), managerContacts: parseContacts(r.managerContacts), photos: []
        };
      });
      showImportPreview(records);
    } else {
      const buf = await file.arrayBuffer();
      let rows;
      try {
        if (typeof XLSX === 'undefined') { try { await window.ensureXLSX(); } catch (eX) {} if (typeof XLSX === 'undefined') throw new Error('Библиотека Excel не загружена'); }
        const wb = XLSX.read(new Uint8Array(buf), { type:'array', cellDates:true });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(sheet, { header:1, raw:true, defval:'' });
      } catch (e) {
        const text = new TextDecoder('utf-8').decode(buf);
        const doc = new DOMParser().parseFromString(text, 'text/html');
        const table = doc.querySelector('table');
        if (!table) throw new Error('Не удалось распознать файл');
        rows = [];
        table.querySelectorAll('tr').forEach(tr => {
          const cells = [];
          tr.querySelectorAll('td,th').forEach(td => cells.push(td.textContent.trim()));
          if (cells.length) rows.push(cells);
        });
      }
      showImportPreview(rowsToRecords(rows));
    }
  } catch (err) { uiAlert('Ошибка импорта: ' + err.message); }
  event.target.value = '';
}
async function sendCRMToEmail() {
  if (crmCache.length === 0) { uiAlert('Журнал пуст'); return; }
  const blob = new Blob(['\uFEFF' + buildExcelHtml(crmCache)], { type:'application/vnd.ms-excel;charset=utf-8' });
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const base64 = String(reader.result).split(',')[1];
      const fileName = 'CRM_журнал_' + new Date().toISOString().slice(0,10) + '.xls';
      const r = await apiPost({ action:'email.sendJournal', token: state.token, fileName, base64 });
      if (r.ok) uiAlert('✅ Отправлено на ' + r.sentTo);
      else uiAlert('Ошибка: ' + (r.error || 'не удалось отправить'));
    } catch (e) { uiAlert('Ошибка: ' + e.message); }
  };
  reader.readAsDataURL(blob);
}

  