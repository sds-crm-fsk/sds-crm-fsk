/* ================= АВТОРИЗАЦИЯ ================= */
let currentAuthTab = 'login';
function toggleAuthHowto() {
  const c = document.getElementById('authHowtoContent');
  const t = document.getElementById('authHowtoToggle');
  const willShow = c.classList.contains('hidden');
  c.classList.toggle('hidden');
  t.classList.toggle('open', willShow);
}
function switchAuthTab(tab) {
  currentAuthTab = tab;
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
  document.getElementById('authTitle').textContent = tab === 'login' ? 'Вход' : 'Регистрация';
  document.getElementById('authSubtitle').textContent = tab === 'login' ? 'Введите логин и пароль' : 'Заполните данные и подтвердите email';
  renderAuthForm();
}
function renderAuthForm() {
  const c = document.getElementById('authForm');
  if (currentAuthTab === 'login') {
    c.innerHTML = `
      <div class="form-group"><label>Логин (email)</label><input type="text" id="authEmail" placeholder="Введите логин" autocomplete="username"></div>
      <div class="form-group"><label>Пароль</label><input type="password" id="authPassword" placeholder="••••" autocomplete="current-password"></div>
      <button class="btn btn-primary" id="authSubmit" onclick="doLogin()" style="width:100%;margin-top:8px;">Войти</button>
      <div style="text-align:center;margin-top:12px;">
        <button class="auth-link-btn" onclick="openForgotPassword()">Забыли пароль?</button>
      </div>`;
    const p = document.getElementById('authPassword');
    if (p) p.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
  } else {
    c.innerHTML = `
      <div class="form-row-2">
        <div class="form-group"><label>Имя *</label><input type="text" id="authFirstName" placeholder="Иван" autocomplete="given-name"></div>
        <div class="form-group"><label>Фамилия *</label><input type="text" id="authLastName" placeholder="Иванов" autocomplete="family-name"></div>
      </div>
      <div class="form-group"><label>Логин (email)</label><input type="email" id="authEmail" placeholder="Введите email" autocomplete="username"></div>
      <div class="form-group"><label>Пароль</label><input type="password" id="authPassword" placeholder="Минимум 8 символов и цифра" autocomplete="new-password"></div>
      <div class="form-group"><label>Повторите пароль</label><input type="password" id="authPassword2" placeholder="Ещё раз" autocomplete="new-password"></div>
      <button class="btn btn-outline" id="sendCodeBtn" onclick="doRequestEmailCode()" style="width:100%;margin-top:8px;">📧 Отправить код на почту</button>
      <div id="codeStep" class="hidden" style="margin-top:14px;border-top:1px solid var(--border);padding-top:14px;">
        <div class="form-group"><label>Код из письма</label><input type="text" id="authCode" placeholder="6 цифр" maxlength="6"></div>
        <button class="btn btn-primary" onclick="doRegisterWithCode()" style="width:100%;">Зарегистрироваться</button>
      </div>`;
  }
  const msg = document.getElementById('authMsg');
  msg.className = 'auth-message'; msg.textContent = '';
}
function showAuthMsg(type, text) {
  const m = document.getElementById('authMsg');
  m.className = 'auth-message ' + type; m.textContent = text;
}
async function doLogin() {
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  if (!email || !password) return showAuthMsg('error', 'Введите логин и пароль');
  try {
    const r = await apiPost({ action: 'login', email, password });
    if (!r.ok) return showAuthMsg('error', r.error || 'Ошибка входа');
    state.token = r.token; state.email = r.email; state.role = r.role;
    state.firstName = r.firstName || ''; state.lastName = r.lastName || '';
    localStorage.setItem('sds_token', r.token); localStorage.setItem('sds_email', r.email);
    localStorage.setItem('sds_role', r.role); localStorage.setItem('sds_firstName', state.firstName);
    localStorage.setItem('sds_lastName', state.lastName);
    state.region = r.region || '';
    state.access = parseAccess(state.region);
    localStorage.setItem('sds_region', state.region);
    // Серверная фильтрация Sell out: кэш предыдущего пользователя сбрасываем,
    // иначе бейдж показывает чужие строки, а таблица — пустая
    selloutCache = [];
    try { localStorage.removeItem('sds_sellout_cache'); } catch (e) {}
    enterApp();


  } catch (e) { showAuthMsg('error', 'Ошибка сети: ' + e.message); }
}
async function doRequestEmailCode() {
  const firstName = document.getElementById('authFirstName').value.trim();
  const lastName = document.getElementById('authLastName').value.trim();
  const email = document.getElementById('authEmail').value.trim();
  const pwd = document.getElementById('authPassword').value;
  const pwd2 = document.getElementById('authPassword2').value;
  if (!firstName) return showAuthMsg('error', 'Введите имя');
  if (!lastName) return showAuthMsg('error', 'Введите фамилию');
  if (!email || !pwd) return showAuthMsg('error', 'Введите email и пароль');
  if (pwd !== pwd2) return showAuthMsg('error', 'Пароли не совпадают');
  const pwdErr = passwordProblem(pwd); if (pwdErr) return showAuthMsg('error', pwdErr);
  const btn = document.getElementById('sendCodeBtn'); btn.disabled = true; btn.textContent = '⏳ Отправка...';
  try {
    const r = await apiPost({ action: 'requestEmailCode', email });
    if (!r.ok) { showAuthMsg('error', r.error || 'Ошибка отправки кода'); return; }
    document.getElementById('codeStep').classList.remove('hidden');
    showAuthMsg('success', r.message || 'Код отправлен на почту');
  } catch (e) { showAuthMsg('error', 'Ошибка сети: ' + e.message); }
  finally { btn.disabled = false; btn.textContent = '📧 Отправить код на почту'; }
}
async function doRegisterWithCode() {
  const firstName = document.getElementById('authFirstName').value.trim();
  const lastName = document.getElementById('authLastName').value.trim();
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const code = document.getElementById('authCode').value.trim();
  if (!firstName) return showAuthMsg('error', 'Введите имя');
  if (!lastName) return showAuthMsg('error', 'Введите фамилию');
  if (!code) return showAuthMsg('error', 'Введите код из письма');
  try {
    const r = await apiPost({ action: 'register', email, password, code, firstName, lastName });
    if (!r.ok) return showAuthMsg('error', r.error || 'Ошибка регистрации');
    showAuthMsg('success', '✅ Регистрация успешна! Ожидайте подтверждения администратора.');
    switchAuthTab('login');
    setTimeout(() => { const el = document.getElementById('authEmail'); if (el) el.value = email; }, 100);
  } catch (e) { showAuthMsg('error', 'Ошибка сети: ' + e.message); }
}
async function logout() {
  try { if (state.token) await apiPost({ action: 'logout', token: state.token }); } catch (e) {}
  state.token = null; state.email = null; state.role = null; state.firstName = ''; state.lastName = ''; state.region = ''; state.access = null;
  ['sds_token','sds_email','sds_role','sds_firstName','sds_lastName','sds_region','sds_sellout_cache'].forEach(k => localStorage.removeItem(k));
  if (autoRefreshTimer) { clearInterval(autoRefreshTimer); autoRefreshTimer = null; }
  lastJournalSig = null;
  showScreen('authScreen'); switchAuthTab('login');
}
async function enterApp() {
  if (typeof buildAssigneeOptions === 'function') buildAssigneeOptions();
  showScreen('selectionScreen'); showSelectionCards();
  await updateSyncBadge();
  loadCrmData();
  loadProjects();
  const splash = document.getElementById('splashScreen');
  if (splash) splash.classList.add('hidden');
  try { window.showIntroOnce(); } catch (e) {}
  if (state.role === 'rp') {
    document.querySelectorAll('#selloutView button').forEach(b => {
      const oc = b.getAttribute('onclick') || '';
      if (oc.includes('handleSelloutImport') || oc.includes('clearSellout')) b.style.display = 'none';
    });
  }
}

/* ================= ПАРОЛИ ================= */
function openChangePassword() {
  ['cpEmail','cpOldPassword','cpNewPassword','cpNewPassword2'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const m = document.getElementById('cpMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('changePasswordModal').classList.remove('hidden');
}
function closeChangePassword() { document.getElementById('changePasswordModal').classList.add('hidden'); }
function showCpMsg(t, x) { const m = document.getElementById('cpMsg'); m.className = 'auth-message ' + t; m.textContent = x; }
async function submitChangePassword() {
  const email = document.getElementById('cpEmail').value.trim();
  const oldPassword = document.getElementById('cpOldPassword').value;
  const newPassword = document.getElementById('cpNewPassword').value;
  const newPassword2 = document.getElementById('cpNewPassword2').value;
  if (!email || !oldPassword || !newPassword) return showCpMsg('error', 'Заполните все поля');
  if (newPassword !== newPassword2) return showCpMsg('error', 'Пароли не совпадают');
  const cpPwErr = passwordProblem(newPassword); if (cpPwErr) return showCpMsg('error', cpPwErr);
  const btn = document.getElementById('cpSubmitBtn'); btn.disabled = true;
  try {
    const r = await apiPost({ action: 'changePassword', email, oldPassword, newPassword });
    if (!r.ok) { showCpMsg('error', r.error || 'Ошибка'); return; }
    showCpMsg('success', 'Пароль изменён.');
    setTimeout(closeChangePassword, 1400);
  } catch (e) { showCpMsg('error', 'Ошибка сети: ' + e.message); }
  finally { btn.disabled = false; }
}
function openForgotPassword() {
  document.getElementById('fpStep1').classList.remove('hidden');
  document.getElementById('fpStep2').classList.add('hidden');
  ['fpEmail','fpCode','fpNewPassword','fpNewPassword2'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  const m = document.getElementById('fpMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('forgotPasswordModal').classList.remove('hidden');
}
function closeForgotPassword() { document.getElementById('forgotPasswordModal').classList.add('hidden'); }
function showFpMsg(t, x) { const m = document.getElementById('fpMsg'); m.className = 'auth-message ' + t; m.textContent = x; }
async function requestPasswordReset() {
  const email = document.getElementById('fpEmail').value.trim();
  if (!email) return showFpMsg('error', 'Введите email');
  const btn = document.getElementById('fpSendBtn'); btn.disabled = true; btn.textContent = '⏳ Отправка...';
  try {
    const r = await apiPost({ action: 'requestPasswordReset', email });
    if (!r.ok) { showFpMsg('error', r.error || 'Ошибка'); return; }
    showFpMsg('success', r.message || 'Код отправлен');
    document.getElementById('fpStep1').classList.add('hidden');
    document.getElementById('fpStep2').classList.remove('hidden');
  } catch (e) { showFpMsg('error', 'Ошибка сети: ' + e.message); }
  finally { btn.disabled = false; btn.textContent = '📧 Отправить код'; }
}
async function confirmPasswordReset() {
  const email = document.getElementById('fpEmail').value.trim();
  const code = document.getElementById('fpCode').value.trim();
  const newPassword = document.getElementById('fpNewPassword').value;
  const newPassword2 = document.getElementById('fpNewPassword2').value;
  if (!code) return showFpMsg('error', 'Введите код');
  const fpPwErr = passwordProblem(newPassword); if (fpPwErr) return showFpMsg('error', fpPwErr);
  if (newPassword !== newPassword2) return showFpMsg('error', 'Пароли не совпадают');
  const btn = document.getElementById('fpResetBtn'); btn.disabled = true; btn.textContent = '⏳ Сохранение...';
  try {
    const r = await apiPost({ action: 'resetPasswordWithCode', email, code, newPassword });
    if (!r.ok) { showFpMsg('error', r.error || 'Ошибка'); return; }
    showFpMsg('success', 'Пароль изменён. Войдите.');
    setTimeout(() => { closeForgotPassword(); const el = document.getElementById('authEmail'); if (el) el.value = email; }, 1500);
  } catch (e) { showFpMsg('error', 'Ошибка сети: ' + e.message); }
  finally { btn.disabled = false; btn.textContent = '💾 Сохранить пароль'; }
}
function openResetPassword(email) {
  resetPasswordTarget = email;
  document.getElementById('resetPasswordEmail').textContent = email;
  document.getElementById('resetPasswordInput').value = '';
  document.getElementById('resetPasswordModal').classList.remove('hidden');
}
function closeResetPassword() { document.getElementById('resetPasswordModal').classList.add('hidden'); resetPasswordTarget = null; }
async function confirmResetPassword() {
  const pwd = document.getElementById('resetPasswordInput').value;
  const admPwErr = passwordProblem(pwd); if (admPwErr) { uiAlert(admPwErr); return; }
  try {
    const r = await apiPost({ action: 'admin.resetPassword', token: state.token, email: resetPasswordTarget, newPassword: pwd });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    closeResetPassword(); uiAlert('Пароль изменён');
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}

