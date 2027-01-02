
/* ================= ИНТРО-РОЛИК ================= */
/* Показывается один раз за сессию сразу после скрытия сплэша.
   Пытаемся запустить сразу СО ЗВУКОМ; если политика браузера
   запрещает автовоспроизведение со звуком — переходим на беззвучный
   режим: кнопка «Включить звук» или тап по ролику включают звук.
   Тап при уже включённом звуке — пропустить ролик. Если intro.mp4
   недоступен — слой убирается, интерфейс не блокируется. */
window.showIntroOnce = function () {
  var wrap = document.getElementById('introVideoWrap');
  if (!wrap || wrap.dataset.started) return;
  var seen = false;
  try { seen = sessionStorage.getItem('sds_intro_shown') === '1'; } catch (e) {}
  if (seen) return;
  try { sessionStorage.setItem('sds_intro_shown', '1'); } catch (e2) {}
  wrap.dataset.started = '1';
  var v = document.getElementById('introVideo');
  var btn = document.getElementById('introSoundBtn');
  var hint = document.getElementById('introSkipHint');
  var done = false;
  var lastTap = 0;
  function hideIntro() {
    if (done) return;
    done = true;
    wrap.classList.add('hide');
    setTimeout(function () { wrap.style.display = 'none'; }, 450);
  }
  if (!v) { hideIntro(); return; }
  var srcEl = v.querySelector('source');
  if (srcEl) srcEl.addEventListener('error', hideIntro);
  v.addEventListener('error', hideIntro);
  v.addEventListener('ended', hideIntro);
  function unmuteNow() {
    if (done || !v.muted) return false;
    v.muted = false;
    v.volume = 1;
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
    if (btn) btn.style.display = 'none';
    if (hint) hint.textContent = 'тап — пропустить';
    return true;
  }
  function handleTap(e) {
    if (e && e.target === btn) return;
    var now = Date.now();
    if (now - lastTap < 700) return; /* touchstart + click от одного тапа */
    lastTap = now;
    if (unmuteNow()) return;
    hideIntro();
  }
  wrap.addEventListener('click', handleTap);
  wrap.addEventListener('touchstart', handleTap, { passive: true });
  setTimeout(hideIntro, 8000);
  if (btn) btn.addEventListener('click', function (e) {
    e.stopPropagation();
    unmuteNow();
  });
  wrap.classList.add('show');
  /* Шаг 1: пробуем играть СО ЗВУКОМ */
  v.muted = false;
  var p2 = v.play();
  if (p2 && p2.then) {
    p2.then(function () {
      if (btn) btn.style.display = 'none';
    }).catch(function () {
      /* Шаг 2: звук запрещён — беззвучный fallback */
      v.muted = true;
      var p3 = v.play();
      if (p3 && p3.catch) p3.catch(function () { hideIntro(); });
      if (btn) btn.style.display = 'block';
      if (hint) hint.textContent = 'тап — включить звук';
    });
  }
};

/* ================= СТРАХОВКА СПЛЭША ================= */
/* Экран загрузки убирается независимо от остального кода приложения:
   по таймеру 3 с и по любой необработанной ошибке скрипта — чтобы
   страница никогда не оставалась «висеть» на логотипе. */
(function () {
  function hideSplashSafe() {
    try {
      const s = document.getElementById('splashScreen');
      if (s) s.classList.add('hidden');
      try { window.showIntroOnce(); } catch (e) {}
    } catch (e) {}
    try {
      const a = document.getElementById('authScreen');
      const p = document.getElementById('app');
      const sel = document.getElementById('selectionScreen');
      if (a && p && a.classList.contains('hidden') && p.classList.contains('hidden') &&
          !(sel && !sel.classList.contains('hidden'))) {
        if (typeof showScreen === 'function' && typeof switchAuthTab === 'function') {
          showScreen('authScreen'); switchAuthTab('login');
        }
      }
    } catch (e) {}
  }
  setTimeout(hideSplashSafe, 3000);
  window.addEventListener('error', hideSplashSafe);
  window.addEventListener('unhandledrejection', hideSplashSafe);
})();

/* ================= КОНСТАНТЫ ================= */
const API_URL = 'https://script.google.com/macros/s/AKfycbyXJtbZTrE5Z1eO63vdXJBpujPNbsNHAw_-ow6VOTn3i_ZsUrXjuNeGW3JEK5KaFEPm/exec';
const EMAIL_RECIPIENT = '79188954824@yandex.ru';
const MAX_FILE_SIZE_KB = 2048;
const APP_VERSION = 'v61';
const AUTOREFRESH_MS = 30000;

// Политика паролей — зеркальна серверной validatePassword (минимум 8 символов + цифра)
function passwordProblem(pw) {
  const p = String(pw || '');
  if (p.length < 8) return 'Пароль не короче 8 символов';
  if (!/\d/.test(p)) return 'Пароль должен содержать хотя бы одну цифру';
  return '';
}
const SYNC_POLL_MS = 30000;
const REGIONS = ['Московский регион','Поволжский регион','Нижегородский регион','Регион Верхняя Волга','Регион Средняя Волга','Северо-Западный регион','Сибирский регион','Уральский регион','Центрально-Черноземный регион','Центральный регион','Южный регион','Поволжье','Северо-Запад','Сибирь','Урал ЭТМ','Центр','Юг'];
const CLIENT_STATUSES = ['Новый','В работе','Переговоры','Клиент','Отказ','Неактивен'];
const CLIENT_STATUS_VIEW = {
  'Новый':['🆕 Новый','#eff6ff','#1d4ed8'],
  'В работе':['🔄 В работе','#e0f2fe','#0369a1'],
  'Переговоры':['🤝 Переговоры','#fef3c7','#92400e'],
  'Клиент':['✅ Клиент','#dcfce7','#166534'],
  'Отказ':['❌ Отказ','#fee2e2','#991b1b'],
  'Неактивен':['💤 Неактивен','#f1f5f9','#475569']
};

/* ================= PWA ================= */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e;
  document.querySelectorAll('.install-btn').forEach(b => b.classList.remove('hidden'));
});
async function installPWA() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  if (outcome === 'accepted') document.querySelectorAll('.install-btn').forEach(b => b.classList.add('hidden'));
  deferredPrompt = null;
}
window.addEventListener('appinstalled', () => {
  document.querySelectorAll('.install-btn').forEach(b => b.classList.add('hidden'));
  deferredPrompt = null;
});

/* ================= СОСТОЯНИЕ ================= */
let state = {
  token: localStorage.getItem('sds_token') || null,
  email: localStorage.getItem('sds_email') || null,
  role: localStorage.getItem('sds_role') || null,
  firstName: localStorage.getItem('sds_firstName') || '',
  lastName: localStorage.getItem('sds_lastName') || '',
    region: localStorage.getItem('sds_region') || '',
  access: null
};



let editingId = null;
let duplicateSourceId = '';
const selectedIds = new Set();
let pendingImport = null;
let crmCache = [];
let tasksCache = [];
let rpCardsCache = [];
let selloutCache = [];
let dashClientsData = [];
let dashClientRows = [];
let dashClientPage = 1;
const DASH_CLIENTS_PER_PAGE = 20;
let projectsCache = [];
let currentProjectId = null;
let currentPhotos = [];
let viewerPhotos = [];
let viewerIndex = 0;
let autoRefreshTimer = null;
let resetPasswordTarget = null;
let currentHistoryRecordId = null;
let currentHistoryStageId = null;
let currentClientHistoryRows = [];
let currentDiscussionTaskId = null;
let taskModalMode = 'create';
let currentTaskId = null;
let taskAssigneeOptions = [];
let currentResultTaskId = null;
let currentReassignTaskId = null;
let crmViewMode = 'table';
let crmPage = 1;
let crmFilterSignature = '';
// На мобильных — меньше строк на страницу: меньше DOM, плавнее скролл
const CRM_PAGE_SIZE = (window.innerWidth && window.innerWidth < 768) ? 20 : 50;
let prPage = 1;
const PR_PAGE_SIZE = 30;
let currentRpCardId = null;
let currentRpHalf = '1';
let currentViewRecordId = null;
let _autoHistoryPending = null;
const pickerWidgets = {};

let _crmCacheSaveLast = 0;
let _crmCachePending = null;
function saveCrmCacheThrottled(data) {
  _crmCachePending = data;
  const now = Date.now();
  if (now - _crmCacheSaveLast < 300000) return; /* не чаще раза в 5 минут */
  _crmCacheSaveLast = now;
  _crmCachePending = null;
  try { localStorage.setItem('sds_crm_cache', JSON.stringify(data)); } catch (e) {}
}
if (typeof window !== 'undefined' && !window.__crmCacheFlushBound) {
  window.__crmCacheFlushBound = true;
  window.addEventListener('beforeunload', () => {
    if (_crmCachePending) {
      try { localStorage.setItem('sds_crm_cache', JSON.stringify(_crmCachePending)); } catch (e) {}
      _crmCachePending = null;
    }
  });
}
/* ================= ЗАГРУЗКА ЛОКАЛЬНОГО КЭША ================= */
try {
  const savedCrm = localStorage.getItem('sds_crm_cache');
    if (savedCrm) crmCache = applyAccessToRecords(JSON.parse(savedCrm) || []);
  const savedTasks = localStorage.getItem('sds_tasks_cache');
  if (savedTasks) tasksCache = JSON.parse(savedTasks) || [];
  const savedRp = localStorage.getItem('sds_rpcards_cache');
  if (savedRp) rpCardsCache = JSON.parse(savedRp) || [];
  const savedSo = localStorage.getItem('sds_sellout_cache');
  if (savedSo) selloutCache = JSON.parse(savedSo) || [];
  const savedPending = localStorage.getItem('sds_pending_crm');
  if (savedPending) {
    JSON.parse(savedPending).forEach(p => { if (!crmCache.find(x => String(x.id) === String(p.id))) crmCache.push(p); });
  }
} catch (e) { console.warn('Ошибка загрузки локального кэша:', e); }

/* ================= УТИЛИТЫ ================= */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}
function formatRub(val) { return Math.round(Number(val) || 0).toLocaleString('ru-RU') + ' ₽'; }
function roleLabel(role) { return { admin:'Администратор', kam_etm:'KAM ЭТМ', kam_rs:'KAM РС', rp:'РП' }[role] || role || '—'; }
function normalizeStatus(s) { return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); }
function isTaskDone(s) { return normalizeStatus(s) === 'выполнена'; }
function isTaskPending(s) { return normalizeStatus(s) === 'на согласовании'; }
function isOnline() { return navigator.onLine !== false; }
function todayStart() { const d = new Date(); d.setHours(0,0,0,0); return d; }
function weekBounds() {
  const t = todayStart();
  const dow = t.getDay() || 7;
  const start = new Date(t); start.setDate(t.getDate() - dow + 1); start.setHours(0,0,0,0);
  const end = new Date(start); end.setDate(start.getDate() + 6); end.setHours(23,59,59,999);
  return { start, end };
}
function monthBounds() {
  const t = new Date();
  const start = new Date(t.getFullYear(), t.getMonth(), 1); start.setHours(0,0,0,0);
  const end = new Date(t.getFullYear(), t.getMonth() + 1, 0); end.setHours(23,59,59,999);
  return { start, end };
}
function parseDeadline(v) {
  if (!v || v === '—') return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  d.setHours(0,0,0,0);
  return d;
}

function getUserDisplayName(email) {
  if (!email) return '—';
  const clean = String(email).trim().toLowerCase();
  const found = taskAssigneeOptions.find(u => u && u.email && u.email.toLowerCase() === clean);
  if (found) {
    const full = `${found.lastName || ''} ${found.firstName || ''}`.trim();
    return full || found.email;
  }
  return email;
}
function isValidInnClient(inn) {
  const clean = String(inn || '').trim();
  if (!/^\d{10}$|^\d{12}$/.test(clean)) return false;
  const d = clean.split('').map(Number);
  if (clean.length === 10) {
    const w = [2,4,10,3,5,9,4,6,8];
    let s = 0; for (let i = 0; i < 9; i++) s += d[i] * w[i];
    return ((s % 11) % 10) === d[9];
  }
  const w1 = [7,2,4,10,3,5,9,4,6,8];
  const w2 = [3,7,2,4,10,3,5,9,4,6,8];
  let s1 = 0, s2 = 0;
  for (let i = 0; i < 10; i++) s1 += d[i] * w1[i];
  for (let i = 0; i < 11; i++) s2 += d[i] * w2[i];
  return ((s1 % 11) % 10) === d[10] && ((s2 % 11) % 10) === d[11];
}
function validateInnOnInput(input) {
  const group = document.getElementById('crmInnGroup');
  if (!group) return;
  const val = String(input.value || '').trim();
  if (!val) { group.classList.remove('has-error'); input.classList.remove('input-error'); return; }
  if (isValidInnClient(val)) { group.classList.remove('has-error'); input.classList.remove('input-error'); }
  else { group.classList.add('has-error'); input.classList.add('input-error'); }
}
function canonicalDistributor(value) {
  const s = String(value || '').trim().toLowerCase();
  if (s.includes('этм') || s === 'etm') return 'ЭТМ';
  if (s.includes('рс') || s.includes('русский свет')) return 'РС';
  return '';
}

function distEmblem(dist) {
  const d = canonicalDistributor(dist);
  if (d === 'ЭТМ') return '<div class="logo-etm-card rp-emblem">ЭТМ</div>';
  if (d === 'РС') return `<svg class="logo-rs-card rp-emblem" viewBox="0 0 300 120">
    <path d="M 150 10 C 205 10 235 32 235 55 C 235 78 205 100 150 100 C 95 100 65 78 65 55 C 65 32 95 10 150 10 Z M 150 20 C 108 20 82 37 82 55 C 82 73 108 90 150 90 C 192 90 218 73 218 55 C 218 37 192 20 150 20 Z" fill="#E31837"/>
    <path d="M 138 82 L 138 25 Q 138 18 158 18 L 158 72 C 158 78 148 82 138 82 Z" fill="#004A99"/>
    <text x="150" y="115" font-family="Arial,sans-serif" font-size="22" font-weight="900" fill="#004A99" text-anchor="middle">Русский Свет</text>
  </svg>`;
  return '';
}

function clientStatusBadge(status) {
  const item = CLIENT_STATUS_VIEW[String(status || '').trim()] || ['⚪ Не указан','#f1f5f9','#475569'];
  return `<span class="client-status-badge" style="background:${item[1]};color:${item[2]}">${item[0]}</span>`;
}

/* ================= ЭКРАНЫ ================= */
const ALL_VIEWS = ['#authScreen','#selectionScreen','#crmView','#adminView','#tasksView','#helpView','#dashboardView','#contactsView','#rpCardsView','#selloutView','#projectsView'];
function showScreen(id) {
  ALL_VIEWS.forEach(sel => { const el = document.querySelector(sel); if (el) el.classList.add('hidden'); });
  const target = document.getElementById(id);
  if (target) target.classList.remove('hidden');
  const app = document.getElementById('app');
  if (id === 'authScreen') app.classList.add('hidden'); else app.classList.remove('hidden');
  if (id === 'tasksView') {
  const s = document.getElementById('taskFilterStatus');
  if (s) s.value = (state.role === 'admin') ? 'на согласовании' : 'открыта';
  }
}

function showSelection() {
  showScreen('selectionScreen');
  showSelectionCards();
  if (autoRefreshTimer) { clearInterval(autoRefreshTimer); autoRefreshTimer = null; }
}
function backToSelection() { showSelection(); window.scrollTo(0,0); }
function getDisplayName() {
  const full = ((state.firstName || '') + ' ' + (state.lastName || '')).trim();
  return full || state.email || '';
}

/* ================= ЭМБЛЕМА ДИСТРИБЬЮТОРА В ШАПКЕ (по роли) ================= */
const RS_HEADER_SVG = '<svg class="header-emblem rs" viewBox="0 0 300 120" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"><path d="M 150 10 C 205 10 235 32 235 55 C 235 78 205 100 150 100 C 95 100 65 78 65 55 C 65 32 95 10 150 10 Z M 150 20 C 108 20 82 37 82 55 C 82 73 108 90 150 90 C 192 90 218 73 218 55 C 218 37 192 20 150 20 Z" fill="#E31837"/><path d="M 138 82 L 138 25 Q 138 18 158 18 L 158 72 C 158 78 148 82 138 82 Z" fill="#004A99"/><text x="150" y="115" font-family="Arial,sans-serif" font-size="22" font-weight="900" fill="#004A99" text-anchor="middle">Русский Свет</text></svg>';
let LC_HEADER_HTML = '';
function applyHeaderBranding() {
  const role = (typeof state !== 'undefined' && state) ? state.role : '';
  document.querySelectorAll('.app-header .brand-logos').forEach(el => {
    if (!el.dataset.origHtml) el.dataset.origHtml = el.innerHTML;
    if (!LC_HEADER_HTML) { const m = el.dataset.origHtml.match(/<svg class="lc-logo[\s\S]*?<\/svg>/); LC_HEADER_HTML = m ? m[0] : ''; }
    const base = el.dataset.origHtml.replace(/<svg class="lc-logo[\s\S]*?<\/svg>/, '');
    if (role === 'kam_etm') el.innerHTML = '<div class="header-emblem etm">ЭТМ</div>' + LC_HEADER_HTML;
    else if (role === 'kam_rs') el.innerHTML = RS_HEADER_SVG + LC_HEADER_HTML;
    else el.innerHTML = base + LC_HEADER_HTML;
  });
}
function showSelectionCards() {
  applyHeaderBranding();
  const dn = getDisplayName();
  ['headerEmail','headerEmail2','headerEmail3','headerEmail4','headerEmail5','headerEmailHelp','headerEmailDash','headerEmailCont','headerEmailRpC','headerEmailSo','headerEmailProj']
    .forEach(id => { const el = document.getElementById(id); if (el) { el.textContent = dn; el.title = state.email || ''; } });
  ['headerRole','headerRole2','headerRole3','headerRole4','headerRole5','headerRoleHelp','headerRoleDash','headerRoleCont','headerRoleRpC','headerRoleSo','headerRoleProj']
    .forEach(id => { const el = document.getElementById(id); if (el) el.textContent = roleLabel(state.role); });

  const r = state.role;
  const isAdmin = r === 'admin';
  const setDisp = (id, show) => { const el = document.getElementById(id); if (el) el.style.display = show ? '' : 'none'; };

  setDisp('cardTasks', ['admin','kam_etm','kam_rs','rp'].includes(r));
  setDisp('cardRpCards', ['admin','kam_etm','kam_rs','rp'].includes(r));
  setDisp('cardSellout', ['admin','kam_etm','kam_rs','rp'].includes(r));
  setDisp('cardAdmin', isAdmin);

  setDisp('clearJournalBtn', isAdmin);
  setDisp('checkColHeader', isAdmin);
  setDisp('reassignColHeader', isAdmin);
  setDisp('massTaskBtn', isAdmin);
  setDisp('newTaskBtn', ['admin','kam_etm','kam_rs','rp'].includes(r));
  setDisp('msfAuthorWrap', isAdmin || r === 'kam_etm' || r === 'kam_rs');
  const delBtn = document.getElementById('deleteSelectedBtn');
  if (delBtn) delBtn.style.display = isAdmin ? '' : 'none';
}

/* ================= API ================= */
async function apiPost(payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 35000); // таймаут 35 сек — сервер не «висит» вечно
  try {
    const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: ctrl.signal });
    return await res.json();
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('Сервер не отвечает. Проверьте интернет и попробуйте ещё раз.');
    throw e;
  } finally { clearTimeout(timer); }
}
async function apiGet(params) {
  const url = API_URL + '?' + new URLSearchParams(params).toString() + '&t=' + Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 35000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    return await res.json();
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('Сервер не отвечает. Проверьте интернет и попробуйте ещё раз.');
    throw e;
  } finally { clearTimeout(timer); }
}

