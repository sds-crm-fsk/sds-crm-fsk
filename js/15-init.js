/* ================= ИНИЦИАЛИЗАЦИЯ ================= */
window.addEventListener('DOMContentLoaded', async () => {
  setTimeout(() => {
    const splash = document.getElementById('splashScreen');
    if (splash && !splash.classList.contains('hidden')) {
      splash.classList.add('hidden');
      try { window.showIntroOnce(); } catch (e) {}
      if (document.getElementById('authScreen').classList.contains('hidden') && document.getElementById('app').classList.contains('hidden')) {
        showScreen('authScreen'); switchAuthTab('login');
      }
    }
  }, 3000);

  try { await openSyncDB(); } catch (e) { console.warn('IndexedDB недоступен:', e); }
  setupNetworkListeners();
  checkAppVersion();
  await updateSyncBadge();

  // Picker-виджеты
  createPickerWidget({ key:'assignees', inputId:'assigneesInput', chipsId:'assigneesChips', dropdownId:'assigneesDropdown', containerId:'assigneesWidget', getOptions: () => taskAssigneeOptions });
  createPickerWidget({ key:'observers', inputId:'observersInput', chipsId:'observersChips', dropdownId:'observersDropdown', containerId:'observersWidget', getOptions: () => taskAssigneeOptions });
  createPickerWidget({ key:'crmObservers', inputId:'crmObserversInput', chipsId:'crmObserversChips', dropdownId:'crmObserversDropdown', containerId:'crmObserversWidget', getOptions: () => taskAssigneeOptions });
  createPickerWidget({ key:'crmAuthor', inputId:'crmAuthorInput', chipsId:'crmAuthorChips', dropdownId:'crmAuthorDropdown', containerId:'crmAuthorWidget', getOptions: () => taskAssigneeOptions, allowSelf: true, single: true });
  createPickerWidget({ key:'reassignTaskAuthor', inputId:'reassignTaskAuthorInput', chipsId:'reassignTaskAuthorChips', dropdownId:'reassignTaskAuthorDropdown', containerId:'reassignTaskAuthorWidget', getOptions: () => taskAssigneeOptions, allowSelf: true, single: true });
  createPickerWidget({ key:'massAssignees', inputId:'massAssigneesInput', chipsId:'massAssigneesChips', dropdownId:'massAssigneesDropdown', containerId:'massAssigneesWidget', getOptions: () => taskAssigneeOptions });
  createPickerWidget({ key:'rpEmail', inputId:'rpEmailInput', chipsId:'rpEmailChips', dropdownId:'rpEmailDropdown', containerId:'rpEmailWidget', getOptions: () => taskAssigneeOptions, allowSelf: true, single: true });

  // Мультиселект-фильтры
  initMsfFilters();

  // Контакты — пустые блоки при старте
  setContacts('client', []); setContacts('manager', []);

  // Слушатель ввода поиска RP-карточек и Sell out
  const rpSearch = document.getElementById('rpCardSearch');
  if (rpSearch) rpSearch.addEventListener('input', renderRpCards);
  const soSearch = document.getElementById('soSearch');
  if (soSearch) soSearch.addEventListener('input', renderSellout);

  // Проверка сохранённой сессии
  if (state.token) {
    try {
      const r = await apiPost({ action:'checkSession', token: state.token });
      if (r.ok) {
        state.email = r.email; state.role = r.role;
        state.firstName = r.firstName || ''; state.lastName = r.lastName || '';
        state.region = r.region || '';
        state.access = parseAccess(state.region);
        localStorage.setItem('sds_region', state.region);
        localStorage.setItem('sds_firstName', state.firstName);
        localStorage.setItem('sds_lastName', state.lastName);
        enterApp();
        return;
      }
    } catch (e) {}
    state.token = null; state.email = null; state.role = null;
    state.firstName = ''; state.lastName = ''; state.region = ''; state.access = null;
        ['sds_token','sds_email','sds_role','sds_firstName','sds_lastName','sds_region','sds_sellout_cache'].forEach(k => localStorage.removeItem(k));
  }
  showScreen('authScreen'); switchAuthTab('login');
  const splash = document.getElementById('splashScreen');
  if (splash) splash.classList.add('hidden');
  try { window.showIntroOnce(); } catch (e) {}
});

/* ================= НАВИГАЦИЯ ПО КАРТОЧКАМ ================= */
document.querySelectorAll('.plan-card').forEach(card => {
  card.addEventListener('click', () => {
    const plan = card.dataset.plan;
    if (plan === 'admin') { showScreen('adminView'); showSelectionCards(); loadAdminUsers(); return; }
    if (plan === 'contacts') { showScreen('contactsView'); showSelectionCards(); loadContacts(true); return; }
    if (plan === 'crm') {
      showScreen('crmView'); showSelectionCards();
      loadAssignees().then(() => loadCrmData(true));
      startAutoRefresh(); setupTableScroll(); updateSyncBadge(); return;
    }
    if (plan === 'dashboard') { showScreen('dashboardView'); showSelectionCards(); loadDashboard(); return; }
    if (plan === 'tasks') { showScreen('tasksView'); showSelectionCards(); loadAssignees(true).then(loadTasks); return; }
    if (plan === 'rpcards') { showScreen('rpCardsView'); showSelectionCards(); loadRpCards(); return; }
    if (plan === 'sellout') { showScreen('selloutView'); showSelectionCards(); loadSellout(); return; }
    if (plan === 'projects') { showScreen('projectsView'); showSelectionCards(); loadProjects(); return; }
    if (plan === 'help') { showScreen('helpView'); showSelectionCards(); return; }
  });
});


/* ================= КНОПКИ ЗАКРЫТИЯ МОДАЛОК ПО КЛИКУ НА ФОН ================= */
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target !== overlay) return;
    if (overlay.id === 'crmModal') closeCrmModal();
    else if (overlay.id === 'viewRecordModal') closeViewRecord();
    else if (overlay.id === 'taskModal') closeTaskModal();
    else if (overlay.id === 'rpCardModal') closeRpCardEditor();
    else if (overlay.id === 'clientHistoryModal') closeClientHistory();
    else if (overlay.id === 'addHistoryModal') closeAddHistory();
    else if (overlay.id === 'taskDiscussionModal') closeTaskDiscussion();
    else if (overlay.id === 'resultModal') closeResultModal();
    else if (overlay.id === 'reassignTaskModal') closeReassignTaskModal();
    else if (overlay.id === 'massTaskModal') closeMassTaskModal();
    else if (overlay.id === 'importPreviewModal') closeImportPreview();
    else if (overlay.id === 'taskSuccessModal') closeTaskSuccessModal();
    else if (overlay.id === 'autoHistoryModal') closeAutoHistoryModal();
    else if (overlay.id === 'clearConfirmModal') closeClearConfirm();
    else if (overlay.id === 'changePasswordModal') closeChangePassword();
    else if (overlay.id === 'forgotPasswordModal') closeForgotPassword();
    else if (overlay.id === 'resetPasswordModal') closeResetPassword();
  });
});

/* ================= ESC = ЗАКРЫТЬ ВЕРХНЮЮ МОДАЛКУ ================= */
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const opened = [...document.querySelectorAll('.modal-overlay')].filter(m => !m.classList.contains('hidden'));
  if (opened.length === 0) return;
  const top = opened[opened.length - 1];
  if (top.id === 'crmModal') closeCrmModal();
  else if (top.id === 'viewRecordModal') closeViewRecord();
  else if (top.id === 'taskModal') closeTaskModal();
  else if (top.id === 'rpCardModal') closeRpCardEditor();
  else if (top.id === 'clientHistoryModal') closeClientHistory();
  else if (top.id === 'addHistoryModal') closeAddHistory();
  else if (top.id === 'taskDiscussionModal') closeTaskDiscussion();
  else if (top.id === 'resultModal') closeResultModal();
  else if (top.id === 'reassignTaskModal') closeReassignTaskModal();
  else if (top.id === 'massTaskModal') closeMassTaskModal();
  else if (top.id === 'importPreviewModal') closeImportPreview();
  else if (top.id === 'taskSuccessModal') closeTaskSuccessModal();
  else if (top.id === 'autoHistoryModal') closeAutoHistoryModal();
  else if (top.id === 'clearConfirmModal') closeClearConfirm();
  else if (top.id === 'changePasswordModal') closeChangePassword();
  else if (top.id === 'forgotPasswordModal') closeForgotPassword();
  else if (top.id === 'resetPasswordModal') closeResetPassword();
});

/* ================= ПОЛНОЭКРАННЫЙ ВЫБОР ТЕМЫ ================= */
function initThemeSelect() {
  document.querySelectorAll('.app-header .header-user').forEach(headerUser => {
    if (headerUser.querySelector('.theme-select')) return;
    const sel = document.createElement('select');
    sel.className = 'theme-select';
    sel.setAttribute('aria-label', 'Выбор темы');
    sel.style.cssText = 'padding:6px 10px;border:1px solid var(--border);border-radius:8px;font-size:12px;background:var(--card-bg);color:var(--text-main);cursor:pointer;';
    sel.innerHTML = `
      <option value="light">☀️ Светлая</option>
      <option value="dark">🌙 Тёмная</option>
      <option value="daisy">🌼 Ромашки</option>
      <option value="violet">🟣 Фиолетовая</option>
      <option value="lilac">💜 Сиреневая</option>
      <option value="haki">⚔️ Хаки</option>`;
    sel.value = localStorage.getItem('sds_theme') || 'light';

    sel.addEventListener('change', () => {
      try { localStorage.setItem('sds_theme', sel.value); } catch (e) {}
      applyTheme(sel.value);
    });
    const logoutBtn = headerUser.querySelector('.btn-logout');
    if (logoutBtn) headerUser.insertBefore(sel, logoutBtn);
    else headerUser.appendChild(sel);
  });
}
window.addEventListener('DOMContentLoaded', initThemeSelect);


/* ================= УВЕЛИЧЕНИЕ ГРАФИКА ПО КЛИКУ (лайтбокс) ================= */
function ensureChartZoomOverlay() {
  if (document.getElementById('chartZoomOverlay')) return;
  const ov = document.createElement('div');
  ov.id = 'chartZoomOverlay';
  ov.className = 'chart-zoom-overlay';
  ov.innerHTML = `
    <div class="chart-zoom-box">
      <div class="chart-zoom-head">
        <div class="chart-zoom-title" id="chartZoomTitle"></div>
        <button type="button" class="btn btn-outline btn-sm" onclick="closeChartZoom()">✕</button>
      </div>
      <div class="chart-zoom-body" id="chartZoomBody"></div>
    </div>`;
  ov.addEventListener('click', e => { if (e.target === ov) closeChartZoom(); });
  document.body.appendChild(ov);
}
function openChartZoom(src) {
  if (!src || !src.querySelector('svg')) return;
  ensureChartZoomOverlay();
  const ov = document.getElementById('chartZoomOverlay');
  const card = src.closest('.rp-card');
  const nameEl = card ? card.querySelector('.rp-card-name') : null;
  document.getElementById('chartZoomTitle').textContent = nameEl ? ('📈 ' + nameEl.textContent) : '📈 Предпросмотр графика';
  const body = document.getElementById('chartZoomBody');
  body.innerHTML = '';
  body.appendChild(src.querySelector('svg').cloneNode(true));
  ov.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeChartZoom() {
  const ov = document.getElementById('chartZoomOverlay');
  if (ov) ov.classList.remove('open');
  const anyModalOpen = [...document.querySelectorAll('.modal-overlay')].some(m => !m.classList.contains('hidden'));
  if (!anyModalOpen) document.body.style.overflow = '';
}
document.addEventListener('click', function (e) {
  const t = e.target.closest('.zoomable');
  if (!t || !t.querySelector('svg')) return;
  openChartZoom(t);
});
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Escape') return;
  const ov = document.getElementById('chartZoomOverlay');
  if (ov && ov.classList.contains('open')) { e.stopPropagation(); closeChartZoom(); }
}, true);
