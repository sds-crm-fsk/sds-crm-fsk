

/* ================= PUSH • ПЛАН-ФАКТ • ПРОГНОЗ (v21) ================= */
(function () {
'use strict';

var SDS_VAPID_PUBLIC = 'BJ2xyfjYLKKDcDqEWCADxO-Qs813qxMg-gmb93ag27sCTCtrk8UveoaWVH-1cCKIEg__wNFsfWEG2yR1MbEZ7EE';
var SDS_PF_MONTHS = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];

/* ---------- стили ---------- */
var css = document.createElement('style');
css.textContent = [
'.sds-bell{font-size:14px;line-height:1;padding:8px 10px !important;position:relative;white-space:nowrap;}',
'.sds-bell.on{color:#059669;border-color:#6ee7b7;background:#ecfdf5;}',
'.sds-bell.off{color:#b45309;border-color:#fcd34d;background:#fffbeb;}',
'.pf-cell{white-space:nowrap;text-align:right;}','.pf-cell .pf-p{color:#94a3b8;font-size:11px;}',
'.pf-cell .pf-pct{font-weight:700;margin-left:4px;}',
'.pf-cell.ok .pf-pct{color:#10b981;}','.pf-cell.mid .pf-pct{color:#d97706;}','.pf-cell.bad .pf-pct{color:#ef4444;}',
'.pf-noplan{color:#94a3b8;}',
'.pf-editor{margin-top:14px;padding:14px;border:1px solid var(--border);border-radius:12px;background:#f8fafc;}',
'.pf-editor-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(86px,1fr));gap:8px;margin:10px 0;}',
'.pf-editor-grid label{font-size:11px;color:var(--text-muted);display:block;margin-bottom:2px;}',
'.pf-editor-grid input{width:100%;padding:8px;border:1px solid var(--border);border-radius:6px;font:inherit;font-size:13px;}',
'.fc-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:14px 0;}',
'.fc-card{background:#f8fafc;border:1px solid var(--border);border-radius:12px;padding:14px;text-align:center;}',
'.fc-card .fc-name{font-size:12px;color:var(--text-muted);font-weight:600;}',
'.fc-card .fc-val{font-size:22px;font-weight:800;margin-top:4px;}',
'.fc-card .fc-sub{font-size:11px;color:var(--text-muted);margin-top:2px;}',
'.fc-bars{display:flex;align-items:flex-end;gap:8px;height:120px;padding:8px 4px 0;}',
'.fc-bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;height:100%;min-width:0;}',
'.fc-bar .fc-barcol{background:linear-gradient(180deg,#0070C0,#005a9c);border-radius:4px 4px 0 0;min-height:3px;}',
'.fc-bar .fc-lbl{font-size:10px;color:var(--text-muted);text-align:center;margin-top:4px;white-space:nowrap;}',
'.fc-note{font-size:12px;color:var(--text-muted);margin-top:8px;}'
].join('\n');
document.head.appendChild(css);

/* ---------- IndexedDB для токена сервис-воркера ---------- */
function sdsDb() {
  return new Promise(function (res, rej) {
    var r = indexedDB.open('sds-push', 1);
    r.onupgradeneeded = function (e) { e.target.result.createObjectStore('kv'); };
    r.onsuccess = function (e) { res(e.target.result); };
    r.onerror = function () { rej(r.error); };
  });
}
function sdbSet(k, v) {
  return sdsDb().then(function (db) {
    return new Promise(function (res, rej) {
      var tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(v, k);
      tx.oncomplete = res; tx.onerror = function () { rej(tx.error); };
    });
  });
}

/* ---------- подписка на push ---------- */
function sdsB64ToU8(b64) {
  var pad = ''; for (var i = 0; i < (4 - (b64.length % 4)) % 4; i++) pad += '=';
  var s = (b64 + pad).replace(/-/g, '+').replace(/_/g, '/');
  var raw = atob(s); var out = new Uint8Array(raw.length);
  for (var j = 0; j < raw.length; j++) out[j] = raw.charCodeAt(j);
  return out;
}
async function sdsSubscribePush() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    if (!window.Notification || Notification.permission === 'denied') return;
    var reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return;
    var token = (typeof localStorage !== 'undefined') ? localStorage.getItem('sds_token') : null;
    if (!token) return;
    var sub = await reg.pushManager.getSubscription();
    if (!sub) {
      if (Notification.permission !== 'granted') return; // без навязчивого запроса разрешения
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: sdsB64ToU8(SDS_VAPID_PUBLIC) });
    }
    var j = sub.toJSON();
    if (!j || !j.keys) return;
    await apiPost({ action: 'push.subscribe', token: token, endpoint: sub.endpoint, keys: j.keys });
    await sdbSet('token', token);
  } catch (e) { try { console.warn('[push]', e && e.message); } catch (e2) {} }
}
async function sdsUnsubscribePush() {
  try {
    var token = (typeof localStorage !== 'undefined') ? localStorage.getItem('sds_token') : null;
    var reg = await navigator.serviceWorker.getRegistration();
    if (reg) {
      var sub = await reg.pushManager.getSubscription();
      if (sub) {
        try { await apiPost({ action: 'push.unsubscribe', token: token || '', endpoint: sub.endpoint }); } catch (e) {}
        try { await sub.unsubscribe(); } catch (e) {}
      }
    }
    await sdbSet('token', null);
  } catch (e) {}
}
async function sdsPushToggle() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) { if (typeof uiAlert === 'function') uiAlert('Пуш-уведомления не поддерживаются этим браузером'); else alert('Пуш-уведомления не поддерживаются этим браузером'); return; }
  if (Notification.permission === 'denied') { alert('Уведомления запрещены. Разрешите их в настройках браузера для этого сайта.'); return; }
  var reg = await navigator.serviceWorker.getRegistration();
  if (reg) {
    var sub = await reg.pushManager.getSubscription();
    if (sub) {
      if (confirm('Отключить уведомления на телефоне?')) { try { localStorage.setItem('sds_push_optout', '1'); } catch (eO2) {} await sdsUnsubscribePush(); sdsRefreshBellState(); }
      return;
    }
  }
  var p = await Notification.requestPermission();
  if (p === 'granted') { try { localStorage.removeItem('sds_push_optout'); } catch (eO3) {} await sdsSubscribePush(); sdsRefreshBellState(); }
}
window.sdsPushToggle = sdsPushToggle;

/* ---------- колокольчики в шапках ---------- */
function sdsAddBells() {
  document.querySelectorAll('.app-header .install-btn').forEach(function (b) {
    if (b.previousElementSibling && b.previousElementSibling.getAttribute('data-sds-bell')) return;
    var bell = document.createElement('button');
    bell.setAttribute('data-sds-bell', '1');
    bell.className = 'btn btn-outline btn-sm sds-bell off';
    bell.title = 'Пуш-уведомления выключены. Нажмите, чтобы получать уведомления о новых письмах';
    bell.textContent = '\uD83D\uDD14';
    bell.onclick = function () { sdsPushToggle(); };
    b.parentNode.insertBefore(bell, b);
    var dup = document.createElement('button');
    dup.setAttribute('data-sds-dup', '1');
    dup.className = 'btn btn-outline btn-sm sds-bell off';
    dup.title = 'Дублирование писем пушами выключено. Нажмите, чтобы получать копию каждого письма в виде пуша';
    dup.textContent = '\u2709\uFE0F';
    dup.onclick = function () { sdsDupToggle(); };
    bell.parentNode.insertBefore(dup, bell);
  });
  sdsRefreshBellState();
  sdsRefreshDupState();
}
// Состояние колокольчика: зелёный — пуш включён, жёлтый — выключен
async function sdsRefreshBellState() {
  try {
    var reg = await navigator.serviceWorker.getRegistration();
    var sub = reg ? await reg.pushManager.getSubscription() : null;
    document.querySelectorAll('[data-sds-bell]').forEach(function (btn) {
      btn.classList.remove('on', 'off');
      btn.classList.add(sub ? 'on' : 'off');
      btn.title = sub ? 'Пуш-уведомления включены. Нажмите, чтобы отключить уведомления о новых письмах' : 'Пуш-уведомления выключены. Нажмите, чтобы получать уведомления о новых письмах';
    });
  } catch (e) {}
}
// Состояние кнопки дублей: зелёная — дублирование включено, жёлтая — нет
function sdsSetDupButtons(enabled) {
  document.querySelectorAll('[data-sds-dup]').forEach(function (btn) {
    btn.classList.remove('on', 'off');
    btn.classList.add(enabled ? 'on' : 'off');
    btn.title = enabled ? 'Дублирование писем пушами включено. Нажмите, чтобы отключить пуш-копии писем' : 'Дублирование писем пушами выключено. Нажмите, чтобы получать копию каждого письма в виде пуша';
  });
}
async function sdsRefreshDupState() {
  try {
    var token = (typeof localStorage !== 'undefined') ? localStorage.getItem('sds_token') : null;
    if (!token) return;
    var res = await apiPost({ action: 'push.settings', token: token });
    if (res && res.ok) sdsSetDupButtons(!!res.dupEnabled);
  } catch (e) {}
}
async function sdsDupToggle() {
  var token = (typeof localStorage !== 'undefined') ? localStorage.getItem('sds_token') : null;
  if (!token) { if (typeof uiAlert === 'function') uiAlert('Войдите в систему, чтобы управлять дублированием'); else alert('Войдите в систему, чтобы управлять дублированием'); return; }
  var res;
  try { res = await apiPost({ action: 'push.settings', token: token }); } catch (e) { return; }
  if (!res || !res.ok) return;
  var enable = !res.dupEnabled;
  try { res = await apiPost({ action: 'push.setDup', token: token, enabled: enable }); } catch (e) { return; }
  if (res && res.ok) {
    sdsSetDupButtons(!!res.dupEnabled);
    var msg = res.dupEnabled ? 'Дублирование писем пушами включено' : 'Дублирование писем пушами отключено';
    if (typeof uiAlert === 'function') uiAlert(msg); else alert(msg);
  }
}
window.sdsDupToggle = sdsDupToggle;
sdsAddBells();

/* ---------- обёртки входа/выхода ---------- */
try {
  if (typeof window.enterApp === 'function' && !window.enterApp.__sdsWrapped) {
    var _enter = window.enterApp;
    var wrappedEnter = function () {
      var r = _enter.apply(this, arguments);
      try { setTimeout(function () { var _optout = false; try { _optout = (typeof localStorage !== 'undefined') && localStorage.getItem('sds_push_optout') === '1'; } catch (eO1) {} if (!_optout) sdsSubscribePush(); sdsRefreshBellState(); sdsRefreshDupState(); }, 2000); } catch (e) {}
      return r;
    };
    wrappedEnter.__sdsWrapped = true;
    window.enterApp = wrappedEnter;
  }
  if (typeof window.logout === 'function' && !window.logout.__sdsWrapped) {
    var _logout = window.logout;
    var wrappedLogout = function () {
      try { sdsUnsubscribePush(); setTimeout(sdsRefreshBellState, 1000); } catch (e) {}
      return _logout.apply(this, arguments);
    };
    wrappedLogout.__sdsWrapped = true;
    window.logout = wrappedLogout;
  }
} catch (e) {}

/* ---------- приём сообщений от сервис-воркера ---------- */
try {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function (ev) {
      var d = ev.data || {};
      if (d.type === 'sds-open-section' && d.section && typeof showScreen === 'function') {
        try { showScreen(d.section); } catch (e) {}
      }
    });
  }
} catch (e) {}

