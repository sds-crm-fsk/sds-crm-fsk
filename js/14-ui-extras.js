/* ================= ПРОЧЕЕ ================= */
function toggleCrmHelp() {
  const c = document.getElementById('crmHelpContent');
  if (c) c.classList.toggle('hidden');
}

/* ================= ТЕМЫ ОФОРМЛЕНИЯ ================= */
function applyTheme(mode) {
  const themes = ['light','dark','daisy','violet','lilac','haki'];
  const m = themes.includes(mode) ? mode : 'light';
  document.body.classList.remove('dark-theme','theme-daisy','theme-violet','theme-lilac','theme-haki');
  if (m === 'dark') document.body.classList.add('dark-theme');
  else if (m === 'daisy') document.body.classList.add('theme-daisy');
  else if (m === 'violet') document.body.classList.add('theme-violet');
  else if (m === 'lilac') document.body.classList.add('theme-lilac');
  else if (m === 'haki') document.body.classList.add('theme-haki');
    document.querySelectorAll('.theme-select').forEach(sel => { sel.value = m; });
}
function toggleTheme() {
  const cur = localStorage.getItem('sds_theme') || 'light';
  applyTheme(cur === 'dark' ? 'light' : 'dark');
}
try { applyTheme(localStorage.getItem('sds_theme') || 'light'); } catch (e) { applyTheme('light'); }

/* ================= БАННЕР ОБНОВЛЕНИЯ PWA ================= */
function showUpdateBanner() {
  if (document.getElementById('pwaUpdateBanner')) return;
  const b = document.createElement('div');
  b.id = 'pwaUpdateBanner';
  b.innerHTML = '🔄 Доступна новая версия приложения <button class="btn btn-sm" id="pwaUpdateBtn">Обновить</button>';
  document.body.appendChild(b);
  document.getElementById('pwaUpdateBtn').onclick = async () => {
    try {
      if ('caches' in window) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.update().catch(() => {})));
      }
    } catch (e) {}
    localStorage.setItem('sds_app_version', APP_VERSION);
    location.reload();
  };
}
function checkAppVersion() {
  const saved = localStorage.getItem('sds_app_version');
  if (saved === null) { localStorage.setItem('sds_app_version', APP_VERSION); return; }
  if (saved !== APP_VERSION) showUpdateBanner();
}

/* ================= МОДАЛЬНЫЕ ДИАЛОГИ (замена alert/confirm/prompt) ================= */
function uiShowModal(opts) {
  return new Promise(resolve => {
    let ov = document.getElementById('uiModalOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'uiModalOverlay';
      ov.innerHTML = '<div id="uiModalBox"><div id="uiModalTitle"></div><div id="uiModalMsg"></div>' +
        '<input id="uiModalInput" autocomplete="off"><div id="uiModalBtns"></div></div>';
      document.body.appendChild(ov);
    }
    document.getElementById('uiModalTitle').textContent = opts.title || '';
    document.getElementById('uiModalMsg').textContent = opts.message || '';
    const input = document.getElementById('uiModalInput');
    input.classList.toggle('hidden', !opts.input);
    if (opts.input) input.value = opts.defaultValue || '';
    const btns = document.getElementById('uiModalBtns');
    btns.innerHTML = '';
    const close = (val) => {
      ov.style.display = 'none';
      document.removeEventListener('keydown', onKey);
      resolve(typeof val === 'function' ? val(input.value) : val);
    };
    (opts.buttons || []).forEach(b => {
      const btn = document.createElement('button');
      btn.className = 'btn ' + (b.kind || 'btn-primary');
      btn.textContent = b.label;
      btn.onclick = () => close(b.value);
      if (b.esc !== undefined) opts.escValue = b.esc;
      if (b.enter !== undefined) opts.enterValue = b.enter;
      btns.appendChild(btn);
    });
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close(opts.escValue); }
      else if (e.key === 'Enter') { e.preventDefault(); close(opts.enterValue); }
    }
    ov.style.display = 'flex';
    document.addEventListener('keydown', onKey);
    if (opts.input) setTimeout(() => input.focus(), 60);
  });
}
async function uiAlert(message, title) {
  if (typeof message === 'undefined') message = '';
  await uiShowModal({
    title: title || 'Уведомление', message: String(message),
    buttons: [{ label: 'ОК', kind: 'btn-primary', value: true, esc: true, enter: true }]
  });
}
async function uiConfirm(message, title) {
  return await uiShowModal({
    title: title || 'Подтверждение', message: String(message),
    buttons: [
      { label: 'Отмена', kind: 'btn-outline', value: false, esc: false },
      { label: 'Подтвердить', kind: 'btn-primary', value: true, enter: true }
    ]
  });
}
async function uiPrompt(message, defaultValue, title) {
  return await uiShowModal({
    title: title || 'Ввод', message: String(message), input: true, defaultValue: defaultValue || '',
    buttons: [
      { label: 'Отмена', kind: 'btn-outline', value: () => null, esc: null },
      { label: 'ОК', kind: 'btn-primary', value: (v) => v, enter: (v) => v }
    ]
  });
}

/* ================= SERVICE WORKER ================= */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('Service Worker зарегистрирован!', reg))
      .catch(err => console.log('Ошибка Service Worker:', err));
  });
}

/* ================= ГОЛОСОВОЙ ВВОД ================= */
(function initVoiceInput() {
  const voiceFieldIds = [
    'crmActions','crmPlan','crmComment',
    'taskText','taskResult','massTaskText',
    'addHistoryAction','addHistoryComment','taskDiscussionInput'
  ];
  const voiceCss = `
    .voice-input-row{display:flex;align-items:stretch;gap:6px;width:100%}
    .voice-input-row>input,.voice-input-row>textarea{flex:1;min-width:0}
    .voice-input-btn{flex:0 0 42px;width:42px;min-height:38px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#2563eb;cursor:pointer;font-size:19px;line-height:1}
    .voice-input-btn:hover{background:#eff6ff;border-color:#60a5fa}
    .voice-input-btn.is-listening{background:#fee2e2;color:#b91c1c;border-color:#ef4444;animation:voicePulse 1s infinite}
    .voice-input-btn:disabled{opacity:.55;cursor:not-allowed}
    @keyframes voicePulse{50%{box-shadow:0 0 0 4px rgba(239,68,68,.18)}}
    body.dark-theme .voice-input-btn{background:#1e293b;color:#93c5fd;border-color:#475569}
    body.dark-theme .voice-input-btn.is-listening{background:#7f1d1d;color:#fecaca;border-color:#ef4444}
  `;
  function setup() {
    if (!document.getElementById('voiceInputStyles')) {
      const style = document.createElement('style');
      style.id = 'voiceInputStyles'; style.textContent = voiceCss;
      document.head.appendChild(style);
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    voiceFieldIds.forEach(id => {
      const field = document.getElementById(id);
      if (!field || field.dataset.voiceReady === '1') return;
      field.dataset.voiceReady = '1';
      const row = document.createElement('div');
      row.className = 'voice-input-row';
      field.parentNode.insertBefore(row, field);
      row.appendChild(field);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'voice-input-btn';
      btn.title = 'Голосовой ввод';
      btn.setAttribute('aria-label', 'Начать голосовой ввод');
      btn.textContent = '🎤';
      row.appendChild(btn);
      if (!SR) btn.title = 'Голосовой ввод не поддерживается этим браузером';
      let recognition = null, listening = false;
      btn.addEventListener('click', () => {
        const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Speech) {
          uiAlert('Голосовой ввод не поддерживается этим браузером. Откройте приложение в актуальном Chrome или Edge.');
          return;
        }
        if (listening) { try { recognition.stop(); } catch (e) {} return; }
        try {
          recognition = new Speech();
          recognition.lang = 'ru-RU';
          recognition.interimResults = false;
          recognition.continuous = false;
          recognition.maxAlternatives = 1;
          recognition.onstart = () => {
            listening = true;
            btn.classList.add('is-listening');
            btn.textContent = '⏹️';
            btn.title = 'Остановить голосовой ввод';
          };
          recognition.onresult = (event) => {
            const transcript = Array.from(event.results).map(r => r[0].transcript).join(' ').trim();
            if (!transcript) return;
            const start = Number.isInteger(field.selectionStart) ? field.selectionStart : field.value.length;
            const end = Number.isInteger(field.selectionEnd) ? field.selectionEnd : field.value.length;
            const before = field.value.slice(0, start), after = field.value.slice(end);
            const spacer = before && !/\s$/.test(before) ? ' ' : '';
            field.value = before + spacer + transcript + after;
            const pos = (before + spacer + transcript).length;
            try { field.setSelectionRange(pos, pos); } catch (e) {}
            field.dispatchEvent(new Event('input', { bubbles: true }));
            field.dispatchEvent(new Event('change', { bubbles: true }));
          };
          recognition.onerror = (event) => {
            if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
              uiAlert('Разрешите доступ к микрофону для сайта в настройках браузера.');
            } else if (event.error === 'network') {
              uiAlert('Для распознавания речи требуется подключение к интернету.');
            }
          };
          recognition.onend = () => {
            listening = false;
            btn.classList.remove('is-listening');
            btn.textContent = '🎤';
            btn.title = 'Голосовой ввод';
          };
          recognition.start();
        } catch (err) {
          listening = false;
          btn.classList.remove('is-listening');
          btn.textContent = '🎤';
          uiAlert('Не удалось запустить микрофон. Проверьте разрешение браузера и откройте приложение по HTTPS.');
        }
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, { once: true });
  else setup();
})();

/* ================= АВТОИСТОРИЯ ================= */
function openAutoHistoryModal(oldText, newText, record, resolve) {
  _autoHistoryPending = { oldText, newText, recordId: String(record.id), record, resolve };
  document.getElementById('autoHistoryClient').textContent = record.client || '—';
  document.getElementById('autoHistoryOld').textContent = oldText || '—';
  document.getElementById('autoHistoryNew').textContent = newText || '—';
  document.getElementById('autoHistoryDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('autoHistoryAction').value = newText || '';
  document.getElementById('autoHistoryComment').value = 'Автоматически из редактирования записи';
  const m = document.getElementById('autoHistoryMsg');
  m.className = 'auth-message'; m.textContent = '';
  document.getElementById('autoHistoryModal').classList.remove('hidden');
}
function closeAutoHistoryModal() {
  document.getElementById('autoHistoryModal').classList.add('hidden');
  if (_autoHistoryPending) { try { _autoHistoryPending.resolve('skip'); } catch (e) {} }
  _autoHistoryPending = null;
}
function skipAutoHistory() {
  document.getElementById('autoHistoryModal').classList.add('hidden');
  if (_autoHistoryPending) { try { _autoHistoryPending.resolve('skip'); } catch (e) {} }
  _autoHistoryPending = null;
}
async function confirmAutoHistory() {
  if (!_autoHistoryPending) return;
  const date = document.getElementById('autoHistoryDate').value;
  const stageAction = document.getElementById('autoHistoryAction').value.trim();
  const comment = document.getElementById('autoHistoryComment').value.trim();
  const m = document.getElementById('autoHistoryMsg');
  if (!stageAction) { m.className = 'auth-message error'; m.textContent = 'Введите действие'; return; }
  const btn = document.querySelector('#autoHistoryModal .btn-primary');
  btn.disabled = true; btn.textContent = '⏳ Сохранение...';
  const pending = _autoHistoryPending;
  try {
    const r = await apiPost({ action:'history.add', token: state.token, recordId: pending.recordId, date, stageAction, comment });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    if (r.actions) {
      const i = crmCache.findIndex(x => String(x.id) === pending.recordId);
      if (i >= 0) crmCache[i].actions = r.actions;
    }
    document.getElementById('autoHistoryModal').classList.add('hidden');
    _autoHistoryPending = null;
    try { pending.resolve('added'); } catch (e) {}
  } catch (e) { m.className = 'auth-message error'; m.textContent = e.message; }
  finally { btn.disabled = false; btn.textContent = '✅ Добавить в историю'; }
}

