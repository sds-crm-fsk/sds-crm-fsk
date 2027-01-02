/* ================= СОТРУДНИКИ ================= */
async function loadContacts(forceReload) {
  const status = document.getElementById('contactsStatus');
  status.className = 'status-badge loading'; status.textContent = '⏳ Загрузка...';
  if (!isOnline()) {
    status.className = 'status-badge offline'; status.textContent = '📴 Офлайн';
    if (taskAssigneeOptions.length > 0) renderContactsTable();
    return;
  }
  try {
    await loadAssignees(forceReload);
    status.className = 'status-badge online'; status.textContent = '✅ Сотрудников: ' + taskAssigneeOptions.length;
    renderContactsTable();
  } catch (e) { status.className = 'status-badge offline'; status.textContent = '❌ Ошибка'; }
}
function renderContactsTable() {
  const tbody = document.getElementById('contactsTableBody');
  const empty = document.getElementById('contactsEmpty');
  const q = (document.getElementById('contactsSearch').value || '').toLowerCase().trim();
  const filtered = taskAssigneeOptions.filter(u => {
    if (!q) return true;
    const full = `${u.lastName || ''} ${u.firstName || ''}`.toLowerCase();
    return full.includes(q) || String(u.email || '').toLowerCase().includes(q);
  }).sort((a, b) => `${a.lastName || ''} ${a.firstName || ''}`.localeCompare(`${b.lastName || ''} ${b.firstName || ''}`, 'ru'));
  if (filtered.length === 0) { tbody.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  tbody.innerHTML = filtered.map(u => {
    const full = `${u.lastName || ''} ${u.firstName || ''}`.trim() || '—';
    const role = roleLabel(u.role);
    let badge = '';
    if (u.role === 'admin') badge = `<span style="background:#e0e7ff;color:#4338ca;padding:4px 10px;border-radius:20px;font-size:12px;font-weight:600;">${role}</span>`;
    else if (u.role === 'kam_etm') badge = `<span style="background:#e0f2fe;color:#0369a1;padding:4px 10px;border-radius:20px;font-size:12px;font-weight:600;">${role}</span>`;
    else if (u.role === 'kam_rs') badge = `<span style="background:#fee2e2;color:#b91c1c;padding:4px 10px;border-radius:20px;font-size:12px;font-weight:600;">${role}</span>`;
    else badge = `<span style="background:#f1f5f9;color:#475569;padding:4px 10px;border-radius:20px;font-size:12px;font-weight:600;">${role}</span>`;
    return `<tr>
      <td style="text-align:left;font-weight:600;">${escapeHtml(full)}</td>
      <td style="text-align:left;"><a href="mailto:${escapeHtml(u.email)}" style="color:var(--primary);text-decoration:none;">${escapeHtml(u.email)}</a></td>
      <td style="text-align:left;">${badge}</td>
    </tr>`;
  }).join('');
}

/* ================= АДМИНКА ================= */
async function loadAdminUsers() {
  const status = document.getElementById('adminStatus');
  status.className = 'status-badge loading'; status.textContent = '⏳ Загрузка...';
  if (!isOnline()) { status.className = 'status-badge offline'; status.textContent = '📴 Офлайн — админка недоступна'; return; }
  try {
    const r = await apiPost({ action:'admin.listUsers', token: state.token });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    status.className = 'status-badge online'; status.textContent = '✅ Пользователей: ' + r.users.length;
     renderAdminTable(r.users);
    _adminUsersCache = r.users;

  } catch (e) { status.className = 'status-badge offline'; status.textContent = '❌ ' + e.message; }
}
function renderAdminTable(users) {
  const tbody = document.getElementById('adminTableBody');
  const empty = document.getElementById('adminEmpty');
  if (users.length === 0) { tbody.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  tbody.innerHTML = users.map(u => {
    const isMe = u.email === state.email;
    const reg = u.registered ? new Date(u.registered).toLocaleDateString('ru-RU') : '—';
    const full = `${u.lastName || ''} ${u.firstName || ''}`.trim() || '<span style="color:var(--text-muted);">—</span>';
    let statusHtml = '';
    if (u.status === 'active') statusHtml = '<span style="padding:3px 10px;border-radius:20px;font-size:12px;font-weight:600;background:var(--success-bg);color:var(--success);">Активен</span>';
    else if (u.status === 'pending') statusHtml = '<span style="padding:3px 10px;border-radius:20px;font-size:12px;font-weight:600;background:var(--warning-bg);color:#92400e;">Ожидает</span>';
    else statusHtml = '<span style="padding:3px 10px;border-radius:20px;font-size:12px;font-weight:600;background:var(--error-bg);color:var(--error);">Заблокирован</span>';
    let actions = '';
    if (u.status === 'pending') {
      actions = `<button class="btn btn-success" onclick="adminSetStatus('${escapeHtml(u.email)}','active')">✅ Подтвердить</button>
                 <button class="btn btn-danger" onclick="adminDeleteUser('${escapeHtml(u.email)}')">Удалить</button>`;
    } else {
      actions = `<button class="btn btn-outline" onclick="openResetPassword('${escapeHtml(u.email)}')">Сменить пароль</button>
        <button class="btn ${u.status === 'active' ? 'btn-danger' : 'btn-success'}" onclick="adminSetStatus('${escapeHtml(u.email)}','${u.status === 'active' ? 'blocked' : 'active'}')" ${isMe ? 'disabled' : ''}>${u.status === 'active' ? 'Заблокировать' : 'Разблокировать'}</button>
        <button class="btn btn-danger" onclick="adminDeleteUser('${escapeHtml(u.email)}')" ${isMe ? 'disabled' : ''}>Удалить</button>`;
    }
    return `<tr>
      <td>${full}</td>
      <td>${escapeHtml(u.email)}${isMe ? ' <span style="color:var(--primary);font-size:11px;">(вы)</span>' : ''}</td>
      <td><select onchange="adminSetRole('${escapeHtml(u.email)}', this.value)" ${isMe ? 'disabled' : ''}>
        <option value="rp" ${u.role === 'rp' ? 'selected' : ''}>РП</option>
        <option value="kam_etm" ${u.role === 'kam_etm' ? 'selected' : ''}>KAM ЭТМ</option>
        <option value="kam_rs" ${u.role === 'kam_rs' ? 'selected' : ''}>KAM РС</option>
        <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Администратор</option>
      </select></td>
            <td><button class="btn btn-outline btn-sm" style="max-width:240px;white-space:normal;height:auto;" onclick="openAccessModal('${escapeHtml(u.email)}')">${accessCellLabel(u)}</button></td>
      <td>${statusHtml}</td>
      <td>${reg}</td>
      <td><div class="row-actions">${actions}</div></td>
    </tr>`;
  }).join('');
}
async function adminSetRole(email, role) {
  try { const r = await apiPost({ action:'admin.setRole', token: state.token, email, role }); if (!r.ok) throw new Error(r.error || 'Ошибка'); await loadAdminUsers(); }
  catch (e) { uiAlert('Ошибка: ' + e.message); }
}
async function adminSetRegion(email, region) {
  try { const r = await apiPost({ action:'admin.setRegion', token: state.token, email, region }); if (!r.ok) throw new Error(r.error || 'Ошибка'); await loadAdminUsers(); }
  catch (e) { uiAlert('Ошибка: ' + e.message); }
}
async function adminSetStatus(email, status) {
  try { const r = await apiPost({ action:'admin.setStatus', token: state.token, email, status }); if (!r.ok) throw new Error(r.error || 'Ошибка'); await loadAdminUsers(); }
  catch (e) { uiAlert('Ошибка: ' + e.message); }
}
async function adminDeleteUser(email) {
  if (!(await uiConfirm('Удалить пользователя ' + email + '?'))) return;
  try { const r = await apiPost({ action:'admin.deleteUser', token: state.token, email }); if (!r.ok) throw new Error(r.error || 'Ошибка'); await loadAdminUsers(); }
  catch (e) { uiAlert('Ошибка: ' + e.message); }
}

/* ================= МОДАЛКА ДОСТУПА ================= */
let _adminUsersCache = [];
let accessModalState = null;
function openAccessModal(email) {
  if (String(email || '').toLowerCase() === PROTECTED_ADMIN) { uiAlert('🔒 Этот аккаунт защищён системой — доступ администратора изменить нельзя'); return; }
  const u = (_adminUsersCache || []).find(x => x.email === email);
  if (!u) return uiAlert('Пользователь не найден');
  const a = parseAccess(u.region);
  accessModalState = { email, role: u.role, regions: new Set(a.regions), cities: new Set(a.cities) };
  ensureAccessModal();
  document.getElementById('accUserName').textContent = ((u.firstName||'')+' '+(u.lastName||'')).trim() + ' — ' + roleLabel(u.role);
  document.getElementById('accCitySearch').value = '';
  renderAccessModal();
  document.getElementById('accessModalOverlay').style.display = 'flex';
}
function closeAccessModal() {
  document.getElementById('accessModalOverlay').style.display = 'none';
  accessModalState = null;
}
function ensureAccessModal() {
  if (document.getElementById('accessModalOverlay')) return;
  const ov = document.createElement('div');
  ov.id = 'accessModalOverlay'; ov.className = 'modal-overlay';
  ov.style.cssText = 'display:none;z-index:3000;';
  ov.innerHTML = `
  <div class="acc-modal">
    <h3 style="margin:0 0 4px;">🗺 Настройка доступа</h3>
    <div style="font-size:13px;color:var(--text-muted);margin-bottom:10px;" id="accUserName"></div>
    <div class="acc-hint">Отметьте регионы — пользователь увидит записи и продажи этих регионов; города выбранных регионов входят в доступ автоматически. Чтобы добавить отдельный город из другого региона (например, Вологду при доступе к СЗФО и Уралу), отметьте его в списке городов ниже. Пустая настройка = доступ не ограничен.</div>
    <div class="acc-regionhead">Регионы <span id="accRegCount" style="color:var(--text-muted);font-weight:400;"></span></div>
    <div class="acc-chips" id="accRegionList"></div>
    <div class="acc-regionhead">Дополнительные города <span id="accCityCount" style="color:var(--text-muted);font-weight:400;"></span></div>
    <input id="accCitySearch" type="text" placeholder="🔍 Поиск города…" oninput="renderAccessCityList()" style="width:100%;padding:8px 12px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px;font-size:13px;background:var(--card-bg);color:var(--text-main);">
    <div id="accCityList" style="max-height:260px;overflow:auto;border:1px solid var(--border);border-radius:8px;padding:8px;"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;gap:8px;">
      <div style="display:flex;gap:8px;">
        <button class="btn btn-outline btn-sm" onclick="accessSelectAll()">Выбрать всё</button>
        <button class="btn btn-outline btn-sm" onclick="accessClearAll()">Снять всё</button>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-outline btn-sm" onclick="closeAccessModal()">Отмена</button>
        <button class="btn btn-primary btn-sm" onclick="saveAccess()">💾 Сохранить</button>
      </div>
    </div>
  </div>`;
  document.body.appendChild(ov);
}
function toggleAccRegion(reg, on) {
  if (on) accessModalState.regions.add(reg); else accessModalState.regions.delete(reg);
  renderAccessModal();
}
function toggleAccCity(city, on) {
  if (on) accessModalState.cities.add(city); else accessModalState.cities.delete(city);
  renderAccessModal();
}
function accessClearAll() {
  accessModalState.regions.clear(); accessModalState.cities.clear();
  document.getElementById('accCitySearch').value = '';
  renderAccessModal();
}
function accessSelectAll() {
  if (!accessModalState) return;
  REGIONS.forEach(r => accessModalState.regions.add(r));
  ETM_ACCESS_REGIONS.forEach(r => accessModalState.regions.add(r));
  renderAccessModal();
}
const ETM_ACCESS_REGIONS = ['Поволжье','Северо-Запад','Сибирь','Урал ЭТМ','Центр','Юг'];
function renderAccessModal() {
  const st = accessModalState; if (!st) return;
  document.getElementById('accRegCount').textContent = st.regions.size ? '(' + st.regions.size + ' выбрано)' : '(пусто — доступ не ограничен)';
  document.getElementById('accCityCount').textContent = st.cities.size ? '(' + st.cities.size + ' доп.)' : '';
  const chip = reg =>
    `<label class="acc-region"><input type="checkbox" ${st.regions.has(reg) ? 'checked' : ''} onchange="toggleAccRegion('${reg}', this.checked)"> ${escapeHtml(reg)}</label>`;
  const group = (title, regs) =>
    `<div class="acc-regionhead" style="margin:12px 0 6px;">${title}</div>` +
    `<div style="display:flex;flex-wrap:wrap;gap:8px;">` + regs.map(chip).join('') + `</div>`;
  document.getElementById('accRegionList').innerHTML =
    group('Регионы РС', REGIONS.filter(r => !ETM_ACCESS_REGIONS.includes(r))) +
    group('Регионы ЭТМ', ETM_ACCESS_REGIONS);
  renderAccessCityList();
}

function renderAccessCityList() {
  const st = accessModalState; if (!st) return;
  const q = (document.getElementById('accCitySearch').value || '').toLowerCase().trim();
  const cityBlock = (reg) => {
    const cities = (REGION_CITIES[reg] || []).filter(c => !q || c.toLowerCase().includes(q));
    if (!cities.length) return '';
    const whole = st.regions.has(reg);
    let h = `<div class="acc-regionhead" style="margin:8px 0 2px;">${escapeHtml(reg)}${whole ? ' <span style="font-weight:400;color:var(--text-muted);">— весь регион</span>' : ''}</div>`;
    cities.forEach(c => {
      if (whole) h += `<div class="acc-city acc-city-inc">✅ ${escapeHtml(c)}</div>`;
      else h += `<label class="acc-city"><input type="checkbox" ${st.cities.has(c) ? 'checked' : ''} onchange="toggleAccCity('${c}', this.checked)"> ${escapeHtml(c)}</label>`;
    });
    return h;
  };
  const groupBlock = (title, regs) => {
    const inner = regs.map(cityBlock).join('');
    return inner ? `<div class="acc-regionhead" style="margin:12px 0 2px;font-size:14px;">${title}</div>` + inner : '';
  };
  let html = groupBlock('Регионы РС', REGIONS.filter(r => !ETM_ACCESS_REGIONS.includes(r))) +
             groupBlock('Регионы ЭТМ', ETM_ACCESS_REGIONS);
  if (!html) html = '<div style="color:var(--text-muted);padding:8px;font-size:13px;">Ничего не найдено</div>';
  document.getElementById('accCityList').innerHTML = html;
}

async function saveAccess() {
  const st = accessModalState; if (!st) return;
  try {
    const r = await apiPost({ action:'admin.setRegion', token: state.token, email: st.email, region: buildAccessString([...st.regions], [...st.cities]) });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    closeAccessModal();
    await loadAdminUsers();
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}
function accessCellLabel(u) {
  if (String(u.email || '').toLowerCase() === PROTECTED_ADMIN) return '🔒 Не ограничен';
  const a = parseAccess(u.region);
  if (a.empty) return '⚙️ Не ограничен';
  let s = [];
  if (a.regions.size) s.push(a.regions.size + ' рег.');
  if (a.cities.size) s.push('+' + a.cities.size + ' гор.');
  return '🗺 ' + s.join(' + ');
}

