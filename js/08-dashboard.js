/* ================= ДАШБОРД ================= */
async function loadDashboard() {
  const status = document.getElementById('dashboardStatus');
  const period = document.getElementById('dashPeriod').value;
  status.className = 'status-badge loading'; status.textContent = '⏳ Загрузка...';
  if (!isOnline()) {
    status.className = 'status-badge offline';
    if (crmCache.length > 0) { status.textContent = '📴 Офлайн · ' + crmCache.length; renderDashboard(crmCache); }
    return;
  }
  try {
        const data = applyAccessToRecords(await apiGet({ token: state.token }));
    if (!Array.isArray(data)) throw new Error('Не удалось загрузить данные');
    const t = new Date(); let filtered = data;
    if (period === 'month') { const s = new Date(t.getFullYear(), t.getMonth(), 1); filtered = data.filter(r => r.updatedAt && new Date(r.updatedAt) >= s); }
    else if (period === 'quarter') { const q = Math.floor(t.getMonth() / 3); const s = new Date(t.getFullYear(), q * 3, 1); filtered = data.filter(r => r.updatedAt && new Date(r.updatedAt) >= s); }
    else if (period === 'year') { const s = new Date(t.getFullYear(), 0, 1); filtered = data.filter(r => r.updatedAt && new Date(r.updatedAt) >= s); }
    status.className = 'status-badge online'; status.textContent = '✅ Записей: ' + filtered.length;
    renderDashboard(filtered);
  } catch (e) { status.className = 'status-badge offline'; status.textContent = '❌ ' + e.message; }
}
function renderDashboard(data) {
  dashClientsData = data || [];
  const abcCount = { A:0, B:0, C:0, '—':0 };
  data.forEach(r => { abcCount[r.abc || '—'] = (abcCount[r.abc || '—'] || 0) + 1; });
  const abcPick = { 'A (крупные)': r => r.abc === 'A', 'B (средние)': r => r.abc === 'B', 'C (мелкие)': r => r.abc === 'C', 'Без ABC': r => !r.abc };
  renderPieChart('dashAbcChart', [
    { label:'A (крупные)', value: abcCount.A, color:'#10b981' },
    { label:'B (средние)', value: abcCount.B, color:'#f59e0b' },
    { label:'C (мелкие)', value: abcCount.C, color:'#ef4444' },
    { label:'Без ABC', value: abcCount['—'], color:'#94a3b8' }
  ], item => openDashClients(item.label, abcPick[item.label] || (() => false)));
  const distCount = { 'ЭТМ':0, 'РС':0 };
  data.forEach(r => { distCount[r.distributor] = (distCount[r.distributor] || 0) + 1; });
  renderBarChartSimple('dashDistChart', [
    { label:'ЭТМ', value: distCount['ЭТМ'] || 0, color:'#0055a5' },
    { label:'РС', value: distCount['РС'] || 0, color:'#E31837' }
  ], {
    onHover: item => (dashClientsData || []).filter(r => (r.distributor || 'Не указан') === item.label),
    onPick: label => openDashClients('Дистрибьютор: ' + label, r => (r.distributor || 'Не указан') === label)
  });
  const regionCount = {};
  data.forEach(r => { const reg = r.region || 'Не указан'; regionCount[reg] = (regionCount[reg] || 0) + 1; });
  const regionSorted = Object.entries(regionCount).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const regionColors = ['#0070C0','#10b981','#f59e0b','#ef4444','#6366f1','#8b5cf6','#ec4899','#14b8a6','#f97316','#64748b'];
  renderBarChartSimple('dashRegionChart', regionSorted.map(([label, value], i) => ({ label, value, color: regionColors[i % regionColors.length] })), {
    onHover: item => (dashClientsData || []).filter(r => (r.region || 'Не указан') === item.label),
    onPick: label => openDashClients('Регион: ' + label, r => (r.region || 'Не указан') === label)
  });
  const statusCount = {};
  data.forEach(r => { const s = r.clientStatus || 'Не указан'; statusCount[s] = (statusCount[s] || 0) + 1; });
  const palette = { 'Новый':'#1d4ed8', 'В работе':'#0369a1', 'Переговоры':'#92400e', 'Клиент':'#166534', 'Отказ':'#991b1b', 'Неактивен':'#475569' };
  renderPieChart('dashStatusChart', Object.entries(statusCount).map(([label, value]) => ({ label, value, color: palette[label] || '#6366f1' })), item => openDashClients(item.label, r => (r.clientStatus || 'Не указан') === item.label));

  const top = [...data].sort((a, b) => (b.amount || 0) - (a.amount || 0)).slice(0, 10);
  document.getElementById('dashTopClientsBody').innerHTML = top.map(r => `
    <tr>
      <td style="text-align:left;font-weight:600;">${escapeHtml(r.client)}</td>
      <td>${escapeHtml(r.region || '—')}</td>
      <td><span style="background:${r.distributor === 'ЭТМ' ? '#e0f2fe' : '#fee2e2'};color:${r.distributor === 'ЭТМ' ? '#0369a1' : '#b91c1c'};padding:4px 8px;border-radius:4px;font-size:12px;font-weight:600;">${escapeHtml(r.distributor || '—')}</span></td>
      <td class="num" style="font-weight:700;color:var(--primary);">${formatRub(r.amount)}</td>
    </tr>`).join('');

  const totalAmount = data.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  document.getElementById('dashboardTotals').innerHTML = `
    <div class="item"><span class="label">Всего записей</span><span class="value">${data.length}</span></div>
    <div class="item"><span class="label">Общий потенциал</span><span class="value" style="color:var(--primary);">${formatRub(totalAmount)}</span></div>
        ${state.role === 'kam_rs' ? '' : `<div class="item"><span class="label">ЭТМ</span><span class="value" style="color:var(--etm-color);">${distCount['ЭТМ'] || 0}</span></div>`}
    ${state.role === 'kam_etm' ? '' : `<div class="item"><span class="label">РС</span><span class="value" style="color:var(--rs-color);">${distCount['РС'] || 0}</span></div>`}`;
}
function openDashClients(title, predicate) {
  dashClientRows = (dashClientsData || []).filter(predicate).sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
  dashClientPage = 1;
  document.getElementById('dashClientsTitle').textContent = title + ' — клиентов: ' + dashClientRows.length;
  renderDashClientsPage();
  document.getElementById('dashClientsModal').classList.remove('hidden');
}
function renderDashClientsPage() {
  const pages = Math.max(1, Math.ceil(dashClientRows.length / DASH_CLIENTS_PER_PAGE));
  window.dashClientsPagerPages = pages;
  if (dashClientPage > pages) dashClientPage = pages;
  if (dashClientPage < 1) dashClientPage = 1;
  const start = (dashClientPage - 1) * DASH_CLIENTS_PER_PAGE;
  const slice = dashClientRows.slice(start, start + DASH_CLIENTS_PER_PAGE);
  document.getElementById('dashClientsInfo').textContent = dashClientRows.length
    ? ('Показаны ' + (start + 1) + '–' + Math.min(start + DASH_CLIENTS_PER_PAGE, dashClientRows.length) + ' из ' + dashClientRows.length + ' · отсортированы по потенциалу')
    : 'Клиентов в этой категории нет';
  document.getElementById('dashClientsBody').innerHTML = slice.map(r => {
    const abcColor = r.abc === 'A' ? '#10b981' : r.abc === 'B' ? '#f59e0b' : r.abc === 'C' ? '#ef4444' : 'inherit';
    return `<tr>
      <td style="text-align:left;font-weight:600;">${escapeHtml(r.client || '—')}</td>
      <td style="text-align:left;">${escapeHtml(r.region || '—')}</td>
      <td>${escapeHtml(r.distributor || '—')}</td>
      <td>${escapeHtml(r.clientStatus || '—')}</td>
      <td style="font-weight:700;color:${abcColor};">${escapeHtml(r.abc || '—')}</td>
      <td class="num" style="font-weight:600;color:var(--primary);">${Number(r.amount) ? formatRub(r.amount) : '—'}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">Нет данных</td></tr>';
  document.getElementById('dashClientsPager').innerHTML = pages > 1
    ? `<button class="btn btn-outline btn-sm" onclick="dashClientsPageNav(-1)"${dashClientPage <= 1 ? ' disabled' : ''}>← Назад</button>
       <span style="font-size:13px;color:var(--text-muted);display:inline-flex;align-items:center;gap:6px;">Страница
       <input id="dashClientsPageInput" class="dash-page-input" type="number" min="1" max="${pages}" value="${dashClientPage}"
         onkeydown="if(event.key==='Enter'){event.preventDefault();dashClientsPageGo(this.value);}"
         onchange="dashClientsPageGo(this.value);" inputmode="numeric"> из ${pages}</span>
       <button class="btn btn-outline btn-sm" onclick="dashClientsPageNav(1)"${dashClientPage >= pages ? ' disabled' : ''}>Вперёд →</button>`
    : '';
}
function dashClientsPageNav(delta) { dashClientPage += delta; renderDashClientsPage(); }
function dashClientsPageGo(v) {
  let p = parseInt(v, 10);
  if (!isFinite(p)) p = 1;
  p = Math.min(Math.max(p, 1), Math.max(1, window.dashClientsPagerPages || 1));
  dashClientPage = p;
  renderDashClientsPage();
  const inp = document.getElementById('dashClientsPageInput');
  if (inp) inp.focus(), inp.select();
}
function closeDashClients() { document.getElementById('dashClientsModal').classList.add('hidden'); }
function renderPieChart(containerId, items, onPick) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const total = items.reduce((s, i) => s + i.value, 0);
  if (total === 0) { container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);">Нет данных</div>'; return; }
  const size = 240, cx = size/2, cy = size/2, r = 90, innerR = 50;
  let svg = `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="display:block;margin:0 auto;">`;
  let angle = -Math.PI / 2;
  items.forEach(item => {
    if (item.value === 0) return;
    const slice = (item.value / total) * 2 * Math.PI;
    const x1 = cx + r * Math.cos(angle), y1 = cy + r * Math.sin(angle);
    const x2 = cx + r * Math.cos(angle + slice), y2 = cy + r * Math.sin(angle + slice);
    const x3 = cx + innerR * Math.cos(angle + slice), y3 = cy + innerR * Math.sin(angle + slice);
    const x4 = cx + innerR * Math.cos(angle), y4 = cy + innerR * Math.sin(angle);
    const large = slice > Math.PI ? 1 : 0;
    svg += `<path d="M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${innerR} ${innerR} 0 ${large} 0 ${x4} ${y4} Z" fill="${item.color}" stroke="#fff" stroke-width="2"><title>${escapeHtml(item.label)}: ${item.value}</title></path>`;
    angle += slice;
  });
  svg += `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="20" font-weight="800" fill="#1e293b">${total}</text>`;
  svg += `<text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="10" fill="#64748b">всего</text></svg>`;
  const legend = items.filter(i => i.value > 0).map(i => `<div class="pie-legend-item"><span class="dot" style="background:${i.color};"></span><span>${escapeHtml(i.label)}: <b>${i.value}</b></span></div>`).join('');
  const hintHtml = onPick ? `<div style="text-align:center;margin-top:8px;font-size:12px;color:var(--text-muted);">👆 Нажмите на сегмент или подпись — откроется список клиентов</div>` : '';
  container.innerHTML = svg + `<div class="pie-legend">${legend}</div>` + hintHtml;
  if (onPick) {
    const visible = items.filter(i => i.value > 0);
    container.querySelectorAll('path').forEach((p, i) => {
      p.classList.add('pie-slice');
      p.addEventListener('click', () => onPick(visible[i]));
    });
    container.querySelectorAll('.pie-legend-item').forEach((el, i) => {
      el.classList.add('clickable');
      el.addEventListener('click', () => onPick(visible[i]));
    });
  }
}
function renderBarChartSimple(containerId, items, opts) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!items || items.length === 0) { container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);">Нет данных</div>'; return; }
  const max = Math.max(...items.map(i => i.value)) || 1;
  container.innerHTML = items.map((item, idx) => {
    const pct = (item.value / max) * 100;
    const cls = ['dash-bar-row'];
    if (opts && opts.onHover) cls.push('hoverable');
    if (opts && opts.onPick) cls.push('clickable');
    return `<div class="${cls.join(' ')}" data-idx="${idx}" style="margin-bottom:12px;"><div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:4px;"><span>${escapeHtml(item.label)}</span><span style="color:${item.color};">${item.value}</span></div><div style="height:10px;background:#e2e8f0;border-radius:5px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:${item.color};border-radius:5px;transition:width .6s;"></div></div></div>`;
  }).join('');
  if (opts && opts.onHover) {
    container.querySelectorAll('.dash-bar-row.hoverable').forEach(row => {
      row.addEventListener('mouseenter', e => showDashHoverList(e, items[Number(row.dataset.idx)], opts.onHover));
      row.addEventListener('mousemove', e => positionDashHoverTip(e));
      row.addEventListener('mouseleave', scheduleDashHoverHide);
    });
  }
  if (opts && opts.onPick) {
    container.querySelectorAll('.dash-bar-row.clickable').forEach(row => {
      row.addEventListener('click', () => { hideDashHoverNow(); opts.onPick(items[Number(row.dataset.idx)].label); });
    });
  }
}
let dashHoverHideTimer = null;
function ensureDashHoverTip() {
  let el = document.getElementById('dashHoverTip');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dashHoverTip';
    el.className = 'dash-hover-tip hidden';
    document.body.appendChild(el);
  }
  return el;
}
function showDashHoverList(evt, item, provider) {
  clearTimeout(dashHoverHideTimer);
  const tip = ensureDashHoverTip();
  const rows = (provider(item) || []).sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
  const shown = rows.slice(0, 20);
  tip.innerHTML = `<div class="dht-title">${escapeHtml(item.label)} — клиентов: ${rows.length}</div>`
    + (rows.length
      ? shown.map(r => `<div class="dht-row"><span>${escapeHtml(r.client || '—')}</span><span class="dht-amt">${Number(r.amount) ? formatRub(r.amount) : '—'}</span></div>`).join('')
        + (rows.length > shown.length ? `<div class="dht-more">…и ещё ${rows.length - shown.length} · клик — полный список</div>` : `<div class="dht-more">клик — полный список</div>`)
      : '<div class="dht-empty">Нет клиентов</div>');
  tip.classList.remove('hidden');
  positionDashHoverTip(evt);
}
function positionDashHoverTip(evt) {
  const tip = ensureDashHoverTip();
  const pad = 12;
  let x = (evt && typeof evt.clientX === 'number' ? evt.clientX : window.innerWidth / 2) + pad;
  let y = (evt && typeof evt.clientY === 'number' ? evt.clientY : window.innerHeight / 2) + pad;
  const rect = tip.getBoundingClientRect();
  if (x + rect.width + pad > window.innerWidth) x = window.innerWidth - rect.width - pad;
  if (y + rect.height + pad > window.innerHeight) y = (evt && typeof evt.clientY === 'number' ? evt.clientY : y) - rect.height - pad;
  if (x < pad) x = pad;
  if (y < pad) y = pad;
  tip.style.left = Math.max(pad, x) + 'px';
  tip.style.top = Math.max(pad, y) + 'px';
}
function scheduleDashHoverHide() {
  clearTimeout(dashHoverHideTimer);
  dashHoverHideTimer = setTimeout(() => ensureDashHoverTip().classList.add('hidden'), 250);
}
function hideDashHoverNow() {
  clearTimeout(dashHoverHideTimer);
  ensureDashHoverTip().classList.add('hidden');
}

