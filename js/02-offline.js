/* ================= ОФЛАЙН-ОЧЕРЕДЬ (IndexedDB) ================= */
const SYNC_DB_NAME = 'sds_offline_queue';
const SYNC_DB_VERSION = 1;
const SYNC_STORE = 'ops';
let syncDb = null;
let isProcessingQueue = false;
let syncCheckTimer = null;
const SYNC_MAX_ATTEMPTS = 5; // после 5 неудач операция ждёт ручного повтора

function openSyncDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB не поддерживается'));
    const req = indexedDB.open(SYNC_DB_NAME, SYNC_DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(SYNC_STORE)) {
        const store = db.createObjectStore(SYNC_STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('created', 'created', { unique: false });
      }
    };
    req.onsuccess = (e) => { syncDb = e.target.result; resolve(syncDb); };
    req.onerror = (e) => reject(e.target.error);
  });
}
async function enqueueOp(payload, label) {
  if (!syncDb) await openSyncDB();
  return new Promise((resolve, reject) => {
    const tx = syncDb.transaction(SYNC_STORE, 'readwrite');
    const op = { payload, created: Date.now(), label: label || payload.action, status: 'pending' };
    const req = tx.objectStore(SYNC_STORE).add(op);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function getQueue() {
  if (!syncDb) await openSyncDB();
  return new Promise((resolve, reject) => {
    const tx = syncDb.transaction(SYNC_STORE, 'readonly');
    const req = tx.objectStore(SYNC_STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}
async function deleteOp(id) {
  if (!syncDb) await openSyncDB();
  return new Promise((resolve, reject) => {
    const tx = syncDb.transaction(SYNC_STORE, 'readwrite');
    const req = tx.objectStore(SYNC_STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
async function updateOp(id, patch) {
  if (!syncDb) await openSyncDB();
  return new Promise((resolve, reject) => {
    const tx = syncDb.transaction(SYNC_STORE, 'readwrite');
    const req = tx.objectStore(SYNC_STORE).get(id);
    req.onsuccess = () => {
      const rec = req.result;
      if (rec) { Object.assign(rec, patch); tx.objectStore(SYNC_STORE).put(rec); }
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}
async function updateSyncBadge() {
  const badge = document.getElementById('syncBadge');
  if (!badge) return;
  let pending = 0, failed = 0;
  try {
    const q = await getQueue();
    failed = q.filter(o => o.status === 'failed').length;
    pending = q.length - failed;
  } catch (e) {}
  const online = isOnline();
  badge.className = 'sync-badge';
  if (!online) {
    badge.classList.add('offline');
    badge.textContent = pending > 0 ? `📴 Офлайн · ${pending} в очереди` : (failed > 0 ? `⚠️ Не доставлено: ${failed}` : '📴 Офлайн');
  } else if (failed > 0) {
    badge.classList.add('pending');
    badge.textContent = pending > 0 ? `⚠️ Не доставлено: ${failed} · ${pending} в очереди` : `⚠️ Не доставлено: ${failed}`;
  } else if (pending > 0) { badge.classList.add('pending'); badge.textContent = `⏳ ${pending} в очереди`; }
  else { badge.classList.add('online'); badge.textContent = '🟢 Онлайн'; }
  renderSyncQueuePanel();
}
async function processSyncQueue(manual) {
  if (isProcessingQueue) return;
  if (!isOnline()) { if (manual) uiAlert('Нет интернета.'); return; }
  isProcessingQueue = true;
  const badge = document.getElementById('syncBadge');
  if (badge) { badge.className = 'sync-badge syncing'; badge.textContent = '🔄 Синхронизация...'; }
  let okCount = 0, errCount = 0;
  try {
    const queue = await getQueue();
    const failedBefore = queue.filter(o => o.status === 'failed').length;
    const retryable = queue.filter(o => o.status !== 'failed');
    if (retryable.length === 0) {
      if (manual && failedBefore > 0) uiAlert('⚠️ Операций в очереди нет, но есть недоставленные. Откройте панель и нажмите «↻» у нужной операции.');
      return;
    }
    for (const op of retryable) {
      try {
        const res = await apiPost({ ...op.payload, token: state.token });
        if (res && res.ok) { await deleteOp(op.id); okCount++; }
        else if (res && (res.needLogin || res.error === 'Требуется вход')) { break; }
        else {
          // Сервер ответил ошибкой: фиксируем результат и причину
          const attempts = (Number(op.attempts) || 0) + 1;
          const msg = String((res && res.error) || 'Ошибка сервера');
          const fatal = /не найден|нет доступа|прав|удал|недействител|отмен/i.test(msg);
          const failed = fatal || attempts >= SYNC_MAX_ATTEMPTS;
          await updateOp(op.id, { status: failed ? 'failed' : 'pending', attempts: attempts, lastError: msg, lastTry: Date.now() });
          if (failed) errCount++;
        }
      } catch (e) {
        // Сеть недоступна: записываем причину, остальные остаются ждать
        const attempts = (Number(op.attempts) || 0) + 1;
        await updateOp(op.id, { status: 'pending', attempts: attempts, lastError: 'Сеть: ' + e.message, lastTry: Date.now() }).catch(() => {});
        break;
      }
    }
    const stillPending = (await getQueue()).filter(o => o.status !== 'failed').length;
    if (manual) {
      if (okCount > 0 && stillPending === 0) uiAlert(`✅ Синхронизировано: ${okCount}`);
      else if (okCount > 0) uiAlert(`⚠️ Успешно: ${okCount}. Осталось в очереди: ${stillPending}`);
      else if (stillPending > 0) uiAlert(`❌ Не удалось синхронизировать. Причины — в панели очереди.`);
    }
    if (stillPending === 0 && okCount > 0) { try { localStorage.removeItem('sds_pending_crm'); } catch (e) {} }
    if (okCount > 0) {
      const crm = document.getElementById('crmView');
      if (crm && !crm.classList.contains('hidden')) { try { await loadCrmData(true); } catch (e) {} }
    }
  } finally {
    isProcessingQueue = false;
    await updateSyncBadge();
  }
}
function toggleSyncPanel() {
  const p = document.getElementById('syncPanel');
  if (!p) return;
  p.classList.toggle('hidden');
  if (!p.classList.contains('hidden')) renderSyncQueuePanel();
}
async function renderSyncQueuePanel() {
  const list = document.getElementById('syncQueueList');
  if (!list) return;
  let queue = [];
  try { queue = await getQueue(); } catch (e) {}
  if (queue.length === 0) { list.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:13px;">Очередь пуста ✅</div>'; return; }
  list.innerHTML = queue.map(op => {
    const label = escapeHtml(op.label || op.payload.action);
    const time = new Date(op.created).toLocaleString('ru-RU');
    const st = op.status || 'pending';
    const err = op.lastError ? `<div style="font-size:11px;color:var(--error);margin-top:2px;">⚠️ ${escapeHtml(String(op.lastError))}${op.attempts ? ' · попыток: ' + op.attempts : ''}</div>` : '';
    const badge = st === 'failed' ? '<span style="font-size:11px;color:var(--warning);font-weight:700;">не доставлено</span>' : '';
    const retry = st === 'failed' ? `<button onclick="retryQueueItem(${op.id})" title="Повторить">↻</button>` : '';
    return `<div class="queue-item"><div style="flex:1;min-width:0;"><div style="font-weight:600;">📤 ${label} ${badge}</div><div style="font-size:11px;color:var(--text-muted);">${time}</div>${err}</div><div class="q-actions">${retry}<button onclick="removeQueueItem(${op.id})">✕</button></div></div>`;
  }).join('');
}
async function removeQueueItem(id) {
  if (!(await uiConfirm('Удалить операцию из очереди?'))) return;
  await deleteOp(id);
  await updateSyncBadge();
}
async function retryQueueItem(id) {
  try { await updateOp(id, { status: 'pending', attempts: 0, lastError: '' }); } catch (e) {}
  await updateSyncBadge();
  processSyncQueue(false);
}
function setupNetworkListeners() {
  window.addEventListener('online', async () => { await updateSyncBadge(); setTimeout(() => processSyncQueue(false), 1000); });
  window.addEventListener('offline', () => { updateSyncBadge(); });
  if (syncCheckTimer) clearInterval(syncCheckTimer);
  syncCheckTimer = setInterval(async () => {
    if (isOnline() && !isProcessingQueue) {
      try { const q = await getQueue(); if (q.length > 0) processSyncQueue(false); } catch (e) {}
    }
  }, SYNC_POLL_MS);
}
async function apiPostQueuedable(payload, label) {
  const QUEUEABLE = ['add','update','delete','clear'];
  if (!QUEUEABLE.includes(payload.action)) return await apiPost(payload);
  if (!isOnline()) { await enqueueOp(payload, label); await updateSyncBadge(); return { ok: true, queued: true }; }
  try {
    const res = await apiPost(payload);
    if (res && res.error && /network|failed to fetch|networkerror/i.test(String(res.error))) throw new Error(res.error);
    return res;
  } catch (e) { await enqueueOp(payload, label); await updateSyncBadge(); return { ok: true, queued: true }; }
}

