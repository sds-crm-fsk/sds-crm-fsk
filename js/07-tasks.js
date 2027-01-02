/* ================= ЗАДАЧИ ================= */
async function loadTasks() {
  const status = document.getElementById('tasksStatus');
  status.className = 'status-badge loading'; status.textContent = '⏳ Загрузка...';
  if (!isOnline()) {
    status.className = 'status-badge offline';
    status.textContent = '📴 Офлайн · локальных задач: ' + tasksCache.length;
    renderTasksTable(); return;
  }
  try {
    const r = await apiPost({ action: 'task.list', token: state.token });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    tasksCache = r.tasks || [];
    try { localStorage.setItem('sds_tasks_cache', JSON.stringify(tasksCache)); } catch (e) {}
    const authors = new Set(), assignees = new Set();
    tasksCache.forEach(t => {
      if (t.author) authors.add(t.author);
      String(t.assignee || '').split(',').forEach(e => { if (e.trim()) assignees.add(e.trim()); });
    });
    const authorSel = document.getElementById('taskFilterAuthor');
    const assigneeSel = document.getElementById('taskFilterAssignee');
    const curAuthor = authorSel.value, curAssignee = assigneeSel.value;
    authorSel.innerHTML = '<option value="">Все авторы</option>' + [...authors].sort().map(e => `<option value="${escapeHtml(e)}"${e === curAuthor ? ' selected' : ''}>${escapeHtml(getUserDisplayName(e))}</option>`).join('');
    assigneeSel.innerHTML = '<option value="">Все исполнители</option>' + [...assignees].sort().map(e => `<option value="${escapeHtml(e)}"${e === curAssignee ? ' selected' : ''}>${escapeHtml(getUserDisplayName(e))}</option>`).join('');
    status.className = 'status-badge online'; status.textContent = '✅ Задач: ' + tasksCache.length;
    renderTasksTable();
  } catch (e) {
    status.className = 'status-badge offline'; status.textContent = '❌ ' + e.message;
    renderTasksTable();
  }
}
async function loadAssignees(forceReload) {
  if (taskAssigneeOptions.length > 0 && !forceReload) return taskAssigneeOptions;
  if (!isOnline()) return taskAssigneeOptions;
  try {
    const r = await apiPost({ action: 'users.listRP', token: state.token });
    if (r.ok) taskAssigneeOptions = (r.users || []).map(u => ({ email: u.email, firstName: u.firstName || '', lastName: u.lastName || '', role: u.role || '' }));
  } catch (e) {}
  return taskAssigneeOptions;
}
function renderTasksTable() {
  const tbody = document.getElementById('tasksTableBody');
  const empty = document.getElementById('tasksEmpty');
  if (tasksCache.length === 0) { tbody.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  const statusF = document.getElementById('taskFilterStatus').value;
  const deadlineF = document.getElementById('taskFilterDeadline').value;
  const authorF = document.getElementById('taskFilterAuthor').value;
  const assigneeF = document.getElementById('taskFilterAssignee').value;
  const q = (document.getElementById('taskSearch').value || '').toLowerCase().trim();
  const t = todayStart(); const wb = weekBounds(); const mb = monthBounds();
  const isAdmin = state.role === 'admin';
  const myEmail = String(state.email || '').toLowerCase();

  const list = tasksCache.filter(x => {
    if (statusF && normalizeStatus(x.status) !== normalizeStatus(statusF)) return false;
    if (authorF && x.author !== authorF) return false;
    if (assigneeF && !String(x.assignee || '').split(',').map(s => s.trim()).includes(assigneeF)) return false;
    if (q && !(String(x.text || '').toLowerCase().includes(q) || String(x.assignee || '').toLowerCase().includes(q) || String(x.author || '').toLowerCase().includes(q) || String(x.result || '').toLowerCase().includes(q))) return false;
    if (deadlineF) {
      const d = parseDeadline(x.deadline);
      if (deadlineF === 'none') return !d;
      if (!d) return false;
      if (deadlineF === 'overdue' && !(d < t)) return false;
      if (deadlineF === 'today' && d.getTime() !== t.getTime()) return false;
      if (deadlineF === 'week' && !(d >= wb.start && d <= wb.end)) return false;
      if (deadlineF === 'month' && !(d >= mb.start && d <= mb.end)) return false;
    }
    return true;
  });

  if (list.length === 0) { tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--text-muted);">По фильтру ничего нет</td></tr>'; return; }

  tbody.innerHTML = list.map(x => {
    const isPending = isTaskPending(x.status);
    const isDone = isTaskDone(x.status);
    const d = parseDeadline(x.deadline);
    const isOverdue = !isDone && !isPending && d && d < t;
    const isAuthor = String(x.author || '').toLowerCase() === myEmail;
    const assigneesArr = String(x.assignee || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    const canEdit = isAdmin || ((state.role === 'kam_etm' || state.role === 'kam_rs') && isAuthor && !isDone && !isPending);
    const canComplete = (isAdmin || assigneesArr.includes(myEmail)) && !isDone && !isPending;
    const deadlineFmt = d ? d.toLocaleDateString('ru-RU') : '—';
    const assigneesList = String(x.assignee || '').split(',').map(s => s.trim()).filter(Boolean);
    const assigneesHTML = assigneesList.length ? assigneesList.map(e => escapeHtml(getUserDisplayName(e))).join('<br>') : '—';
    let statusBadge = '';
    if (isPending) statusBadge = '<span class="task-status" style="background:#fef3c7;color:#92400e;">на согласовании</span>';
    else if (isDone) statusBadge = '<span class="task-status done">выполнена</span>';
    else statusBadge = '<span class="task-status open">открыта</span>';
    let historyHTML = '—';
    const updatedBy = x.updatedBy || '', updatedAt = x.updatedAt || '';
    if (updatedBy || updatedAt) {
      const dt = updatedAt ? new Date(updatedAt).toLocaleString('ru-RU', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '';
      historyHTML = `<div class="history-block">${updatedBy ? `<b>${escapeHtml(getUserDisplayName(updatedBy))}</b>` : ''}${updatedBy && dt ? '<br>' : ''}${dt ? `<span>${dt}</span>` : ''}</div>`;
    } else if (x.author) {
      historyHTML = `<div class="history-block"><span>создал(а)</span><br><b>${escapeHtml(getUserDisplayName(x.author))}</b></div>`;
    }
    const resultHTML = x.result ? `<div style="font-size:13px;white-space:normal;min-width:120px;">${escapeHtml(x.result)}</div>` : '<span style="color:var(--text-muted);font-size:12px;">—</span>';
    let actionsHTML = '';
    if (isPending && isAdmin) actionsHTML += `<button class="btn btn-primary btn-sm" style="margin-bottom:4px;" onclick="confirmTask('${x.id}')">✅ Подтвердить</button><br>`;
    if (!isDone && (isAdmin || assigneesArr.includes(myEmail))) actionsHTML += `<button class="btn btn-outline btn-sm" style="margin-bottom:4px;" onclick="openResultModal('${x.id}')">📝 Результат</button><br>`;
    if (canComplete) actionsHTML += `<button class="btn btn-success btn-sm" style="margin-bottom:4px;" onclick="completeTask('${x.id}')">✅ Выполнено</button><br>`;
    if (canEdit) actionsHTML += `<button class="btn btn-outline btn-sm" style="margin-bottom:4px;" onclick="openTaskModal(null, null, '${x.id}')">✏️ Ред.</button><br>`;
    if (isAdmin) actionsHTML += `<button class="btn btn-outline btn-sm" style="margin-bottom:4px;" onclick="openReassignTaskModal('${x.id}')">🔄 Автор</button><br>`;
    if (canOpenTaskDiscussion(x)) actionsHTML += `<button class="btn btn-outline btn-sm" style="margin-bottom:4px;" onclick="openTaskDiscussion('${x.id}')">💬 Обсуждение</button><br>`;
    if (['admin','kam_etm','kam_rs','rp'].includes(state.role)) actionsHTML += `<button class="btn btn-outline btn-sm" onclick="duplicateTaskById('${x.id}')">📋 Дублировать</button>`;
    if (!actionsHTML) actionsHTML = '<span style="color:var(--text-muted);font-size:12px;">—</span>';
    return `<tr class="task-row ${isOverdue ? 'overdue' : ''} ${isDone ? 'done' : ''}" style="${isPending ? 'background:#fffdf5;' : ''}">
      <td style="text-align:left;font-weight:400;white-space:normal;min-width:200px;">${escapeHtml(x.text)}${x.recordId ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px;">Запись: ${escapeHtml(x.recordId)}</div>` : ''}</td>
      <td style="text-align:left;font-size:12px;line-height:1.5;">${assigneesHTML}</td>
      <td>${escapeHtml(getUserDisplayName(x.author))}</td>
      <td>${deadlineFmt} ${isOverdue ? '⚠️' : ''}</td>
      <td>${statusBadge}</td>
      <td style="text-align:left;">${historyHTML}</td>
      <td style="text-align:left;">${resultHTML}</td>
      <td style="text-align:right;">${actionsHTML}</td>
    </tr>`;
  }).join('');
}
function canOpenTaskDiscussion(x) {
  if (!x || !state.email) return false;
  const me = String(state.email).toLowerCase();
  if (state.role === 'admin') return true;
  if (String(x.author || '').toLowerCase() === me) return true;
  if (String(x.assignee || '').split(',').some(v => v.trim().toLowerCase() === me)) return true;
  if (String(x.observers || '').split(',').some(v => v.trim().toLowerCase() === me)) return true;
  if (state.role === 'kam_etm' && canonicalDistributor(x.distributor) === 'ЭТМ') return true;
  if (state.role === 'kam_rs' && canonicalDistributor(x.distributor) === 'РС') return true;
  return false;
}
async function duplicateTaskById(taskId) {
  const t = tasksCache.find(x => String(x.id) === String(taskId));
  if (!t) return uiAlert('Задача не найдена.');
  if (!['admin','kam_etm','kam_rs','rp'].includes(state.role)) return uiAlert('Нет прав на создание задачи.');
  await openTaskModal(t.recordId || '', null);
  taskModalMode = 'create'; currentTaskId = null;
  document.getElementById('taskModalTitle').textContent = '📋 Дублирование задачи';
  document.getElementById('taskText').value = t.text || '';
  document.getElementById('taskResult').value = '';
  document.getElementById('taskDeadline').value = t.deadline && t.deadline !== '—' ? t.deadline : '';
  if (t.recordId) document.getElementById('taskText').dataset.recordId = t.recordId; else delete document.getElementById('taskText').dataset.recordId;
  if (pickerWidgets.assignees) pickerWidgets.assignees.setSelected(String(t.assignee || '').split(',').map(v => v.trim()).filter(Boolean));
  if (pickerWidgets.observers) pickerWidgets.observers.setSelected(String(t.observers || '').split(',').map(v => v.trim()).filter(Boolean));
  if (!t.recordId && (state.role === 'admin' || state.role === 'rp')) {
    const d = document.getElementById('taskDistributor'); if (d) d.value = t.distributor || d.value;
  }
  document.getElementById('taskDeleteBtn').style.display = 'none';
}
async function openTaskDiscussion(taskId) {
  const t = tasksCache.find(x => String(x.id) === String(taskId));
  if (!t) return uiAlert('Задача не найдена.');
  currentDiscussionTaskId = String(t.id);
  document.getElementById('taskDiscussionTitle').textContent = '💬 Обсуждение: ' + (t.text || 'Задача');
  document.getElementById('taskDiscussionInput').value = '';
  const m = document.getElementById('taskDiscussionMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('taskDiscussionMessages').innerHTML = '<div style="padding:16px;color:var(--text-muted);">⏳ Загружаем обсуждение…</div>';
  document.getElementById('taskDiscussionModal').classList.remove('hidden');
  await loadTaskDiscussionMessages();
}
function closeTaskDiscussion() {
  document.getElementById('taskDiscussionModal').classList.add('hidden');
  currentDiscussionTaskId = null;
}
async function loadTaskDiscussionMessages() {
  const box = document.getElementById('taskDiscussionMessages');
  if (!currentDiscussionTaskId) return;
  try {
    const r = await apiPost({ action:'task.comments.list', token: state.token, taskId: currentDiscussionTaskId });
    if (!r.ok) throw new Error(r.error || 'Не удалось загрузить обсуждение');
    const comments = r.comments || [];
    if (comments.length === 0) { box.innerHTML = '<div style="padding:18px;text-align:center;color:var(--text-muted);">Сообщений пока нет. Начните обсуждение.</div>'; return; }
    const groups = {};
    comments.forEach(c => { const k = String(c.parentId || ''); (groups[k] || (groups[k] = [])).push(c); });
    const me = String(state.email || '').toLowerCase();
    const draw = (parent, depth) => (groups[String(parent || '')] || []).map(c => {
      const canEdit = String(c.author || '').toLowerCase() === me || state.role === 'admin';
      const buttons = (canEdit ? `<button class="btn btn-outline btn-sm" onclick="editTaskComment('${escapeHtml(c.id)}')">✏️</button>` : '') +
        `<button class="btn btn-outline btn-sm" onclick="replyTaskComment('${escapeHtml(c.id)}')">↩️ Ответить</button>`;
      const msg = escapeHtml(c.text || '').replace(/\n/g, '<br>');
      return `<div class="disc-msg" style="margin-left:${Math.min(depth,4) * 16}px;">
        <div class="disc-head"><div><b>${escapeHtml(getUserDisplayName(c.author) || c.author || 'Пользователь')}</b> <small style="color:var(--text-muted)">${formatDiscussionDate(c.createdAt)}</small></div>
        <div style="display:flex;gap:4px;">${buttons}</div></div>
        <div class="disc-text">${msg}</div>
      </div>${draw(c.id, depth + 1)}`;
    }).join('');
    box.innerHTML = draw('', 0);
  } catch (e) {
    box.innerHTML = `<div class="auth-message error">${escapeHtml(e.message || e)}</div>`;
  }
}
function formatDiscussionDate(v) { const d = new Date(v); return v && !isNaN(d.getTime()) ? d.toLocaleString('ru-RU') : ''; }
function showTaskDiscussionMessage(type, text) { const e = document.getElementById('taskDiscussionMsg'); e.className = 'auth-message ' + type; e.textContent = text; }
async function sendTaskDiscussionMessage(parentId) {
  const input = document.getElementById('taskDiscussionInput');
  const text = input.value.trim();
  if (!text) return showTaskDiscussionMessage('error', 'Введите текст сообщения.');
  const btn = document.getElementById('taskDiscussionSendBtn'); btn.disabled = true;
  try {
    const r = await apiPost({ action:'task.comments.add', token: state.token, taskId: currentDiscussionTaskId, parentId: parentId || '', text });
    if (!r.ok) throw new Error(r.error || 'Не удалось отправить сообщение');
    input.value = '';
    showTaskDiscussionMessage('success', r.notificationSent ? 'Сообщение сохранено; email-уведомление отправлено.' : 'Сообщение сохранено.');
    await loadTaskDiscussionMessages();
  } catch (e) { showTaskDiscussionMessage('error', e.message); }
  finally { btn.disabled = false; }
}
async function replyTaskComment(id) {
  const text = await uiPrompt('Введите ответ:');
  if (text && text.trim()) { document.getElementById('taskDiscussionInput').value = text.trim(); sendTaskDiscussionMessage(id); }
}
async function editTaskComment(id) {
  const text = await uiPrompt('Введите исправленный текст комментария:');
  if (text === null || !text.trim()) return;
  try {
    const r = await apiPost({ action:'task.comments.update', token: state.token, commentId: id, text: text.trim() });
    if (!r.ok) throw new Error(r.error || 'Не удалось изменить комментарий');
    await loadTaskDiscussionMessages();
  } catch (e) { showTaskDiscussionMessage('error', e.message); }
}
async function confirmTask(taskId) {
  try {
    const r = await apiPost({ action:'task.update', token: state.token, taskId, changes: { status: 'открыта' } });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    await loadTasks();
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}
async function completeTask(taskId) {
  try {
    const r = await apiPost({ action:'task.update', token: state.token, taskId, changes: { status: 'выполнена' } });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    await loadTasks();
    if (r.notifiedUsers && r.notifiedUsers.length) {
      const fresh = tasksCache.find(x => String(x.id) === String(taskId));
      showTaskSuccessModal(fresh ? fresh.result : '', r.notifiedUsers);
    }
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}
async function openTaskModal(recordId, clientName, editTaskId) {
  await loadAssignees(true);
  if (recordId && !clientName) {
    const rec = crmCache.find(r => String(r.id) === String(recordId));
    if (rec) clientName = rec.client;
  }
  const m = document.getElementById('taskMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('taskDeleteBtn').style.display = 'none';
  document.getElementById('taskDistributorGroup').style.display = 'none';
  const assigneesInput = document.getElementById('assigneesInput');
  if (assigneesInput) assigneesInput.disabled = false;
  if (pickerWidgets.assignees) pickerWidgets.assignees.setSelected([]);
  if (pickerWidgets.observers) pickerWidgets.observers.setSelected([]);

  if (editTaskId) {
    const t = tasksCache.find(x => String(x.id) === String(editTaskId));
    if (!t) return;
    taskModalMode = 'edit'; currentTaskId = t.id;
    document.getElementById('taskModalTitle').textContent = 'Редактирование задачи';
    document.getElementById('taskText').value = t.text || '';
    document.getElementById('taskResult').value = t.result || '';
    document.getElementById('taskDeadline').value = t.deadline === '—' ? '' : (t.deadline || '');
    if (pickerWidgets.assignees) pickerWidgets.assignees.setSelected(String(t.assignee || '').split(',').map(s => s.trim()).filter(Boolean));
    if (pickerWidgets.observers) pickerWidgets.observers.setSelected(String(t.observers || '').split(',').map(s => s.trim()).filter(Boolean));
    if (state.role !== 'admin') { if (assigneesInput) assigneesInput.disabled = true; }
    else { document.getElementById('taskDeleteBtn').style.display = ''; }
  } else {
    taskModalMode = 'create'; currentTaskId = null;
    document.getElementById('taskModalTitle').textContent = recordId ? `Новая задача по записи «${clientName || ''}»` : 'Новая задача';
    document.getElementById('taskText').value = '';
    document.getElementById('taskResult').value = '';
    document.getElementById('taskDeadline').value = '';
    if (recordId) document.getElementById('taskText').dataset.recordId = recordId;
    else delete document.getElementById('taskText').dataset.recordId;
    if ((state.role === 'admin' || state.role === 'rp') && !recordId) {
      document.getElementById('taskDistributorGroup').style.display = '';
      document.getElementById('taskDistributor').value = 'ЭТМ';
    }
    if (state.role === 'rp' && pickerWidgets.assignees && state.email) pickerWidgets.assignees.pick(state.email);
  }
  document.getElementById('taskModal').classList.remove('hidden');
}
function closeTaskModal() {
  document.getElementById('taskModal').classList.add('hidden');
  currentTaskId = null; taskModalMode = 'create';
  if (pickerWidgets.assignees) pickerWidgets.assignees.setSelected([]);
  if (pickerWidgets.observers) pickerWidgets.observers.setSelected([]);
}
function showTaskMsg(type, text) { const m = document.getElementById('taskMsg'); m.className = 'auth-message ' + type; m.textContent = text; }
async function submitTask() {
  const assigneeList = pickerWidgets.assignees ? pickerWidgets.assignees.getSelected() : [];
  const assignee = assigneeList.join(',');
  const text = document.getElementById('taskText').value.trim();
  const result = document.getElementById('taskResult').value.trim();
  const deadline = document.getElementById('taskDeadline').value;
  const observers = pickerWidgets.observers ? pickerWidgets.observers.getSelected().join(',') : '';
  if (assigneeList.length === 0) return showTaskMsg('error', 'Выберите хотя бы одного исполнителя');
  if (!text) return showTaskMsg('error', 'Введите текст задачи');
  if (!isOnline()) return showTaskMsg('error', 'Нет интернета — задачи нельзя создавать офлайн');
  const btn = document.getElementById('taskSaveBtn'); btn.disabled = true;
  try {
    if (taskModalMode === 'create') {
      const recordId = document.getElementById('taskText').dataset.recordId || '';
      let distributor = '';
      if (state.role === 'kam_etm') distributor = 'ЭТМ';
      else if (state.role === 'kam_rs') distributor = 'РС';
      else if ((state.role === 'admin' || state.role === 'rp') && !recordId) distributor = document.getElementById('taskDistributor').value;
      const r = await apiPost({ action:'task.create', token: state.token, task: { assignee, text, result, deadline, recordId, distributor, observers } });
      if (!r.ok) throw new Error(r.error || 'Ошибка');
    } else {
      const r = await apiPost({ action:'task.update', token: state.token, taskId: currentTaskId, changes: { text, result, deadline, assignee, observers } });
      if (!r.ok) throw new Error(r.error || 'Ошибка');
    }
    closeTaskModal();
    if (!document.getElementById('tasksView').classList.contains('hidden')) await loadTasks();
  } catch (e) { showTaskMsg('error', e.message); }
  finally { btn.disabled = false; }
}
async function deleteCurrentTask() {
  if (!currentTaskId) return;
  if (!(await uiConfirm('Удалить задачу?'))) return;
  try {
    const r = await apiPost({ action:'task.delete', token: state.token, taskId: currentTaskId });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    closeTaskModal(); await loadTasks();
  } catch (e) { uiAlert('Ошибка: ' + e.message); }
}
async function openMassTaskModal() {
  if (selectedIds.size === 0) return;
  await loadAssignees(true);
  document.getElementById('massTaskCount').textContent = selectedIds.size;
  document.getElementById('massTaskText').value = '';
  document.getElementById('massTaskDeadline').value = '';
  const m = document.getElementById('massTaskMsg'); m.className = 'auth-message'; m.textContent = '';
  if (pickerWidgets.massAssignees) pickerWidgets.massAssignees.setSelected([]);
  document.getElementById('massTaskModal').classList.remove('hidden');
}
function closeMassTaskModal() { document.getElementById('massTaskModal').classList.add('hidden'); }
async function submitMassTask() {
  const assigneeList = pickerWidgets.massAssignees ? pickerWidgets.massAssignees.getSelected() : [];
  const text = document.getElementById('massTaskText').value.trim();
  const deadline = document.getElementById('massTaskDeadline').value;
  const m = document.getElementById('massTaskMsg');
  if (assigneeList.length === 0) { m.className = 'auth-message error'; m.textContent = 'Выберите исполнителя'; return; }
  if (!text) { m.className = 'auth-message error'; m.textContent = 'Введите текст задачи'; return; }
  const btn = document.querySelector('#massTaskModal .btn-primary');
  btn.disabled = true; btn.textContent = '⏳ Создание...';
  let okCount = 0;
  try {
    for (const recordId of selectedIds) {
      const rec = crmCache.find(r => String(r.id) === String(recordId));
      const distributor = rec ? rec.distributor : 'ЭТМ';
      const r = await apiPost({ action:'task.create', token: state.token, task: { assignee: assigneeList.join(','), text, deadline, recordId, distributor } });
      if (r.ok) okCount++;
    }
    closeMassTaskModal();
    uiAlert('✅ Создано задач: ' + okCount);
    if (!document.getElementById('tasksView').classList.contains('hidden')) await loadTasks();
    clearSelection();
  } catch (e) { m.className = 'auth-message error'; m.textContent = e.message; }
  finally { btn.disabled = false; btn.textContent = 'Создать задачи'; }
}
function openResultModal(taskId) {
  const t = tasksCache.find(x => String(x.id) === String(taskId));
  if (!t) return;
  currentResultTaskId = t.id;
  document.getElementById('resultTaskText').textContent = t.text;
  document.getElementById('resultInput').value = t.result || '';
  const m = document.getElementById('resultMsg'); m.className = 'auth-message'; m.textContent = '';
  document.getElementById('resultModal').classList.remove('hidden');
}
function closeResultModal() { document.getElementById('resultModal').classList.add('hidden'); currentResultTaskId = null; }
async function saveResult() {
  if (!currentResultTaskId) return;
  const resultText = document.getElementById('resultInput').value.trim();
  const m = document.getElementById('resultMsg');
  if (!resultText) { m.className = 'auth-message error'; m.textContent = 'Введите текст результата'; return; }
  const btn = document.querySelector('#resultModal .btn-primary');
  btn.disabled = true; btn.textContent = '⏳ Сохранение...';
  try {
    const r = await apiPost({ action:'task.update', token: state.token, taskId: currentResultTaskId, changes: { result: resultText } });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    closeResultModal(); await loadTasks();
  } catch (e) { m.className = 'auth-message error'; m.textContent = e.message; }
  finally { btn.disabled = false; btn.textContent = '💾 Сохранить результат'; }
}
async function openReassignTaskModal(taskId) {
  await loadAssignees(true);
  const t = tasksCache.find(x => String(x.id) === String(taskId));
  if (!t) return;
  currentReassignTaskId = t.id;
  document.getElementById('reassignTaskText').textContent = t.text;
  document.getElementById('reassignTaskCurrentAuthor').textContent = getUserDisplayName(t.author);
  const m = document.getElementById('reassignTaskMsg'); m.className = 'auth-message'; m.textContent = '';
  if (pickerWidgets.reassignTaskAuthor) pickerWidgets.reassignTaskAuthor.setSelected([]);
  document.getElementById('reassignTaskModal').classList.remove('hidden');
}
function closeReassignTaskModal() { document.getElementById('reassignTaskModal').classList.add('hidden'); currentReassignTaskId = null; }
async function submitReassignTask() {
  if (!currentReassignTaskId) return;
  const selected = pickerWidgets.reassignTaskAuthor ? pickerWidgets.reassignTaskAuthor.getSelected() : [];
  const m = document.getElementById('reassignTaskMsg');
  if (selected.length === 0) { m.className = 'auth-message error'; m.textContent = 'Выберите нового автора'; return; }
  if (selected.length > 1) { m.className = 'auth-message error'; m.textContent = 'Можно выбрать только одного автора'; return; }
  const newAuthor = selected[0];
  if (!(await uiConfirm('Переназначить задачу на ' + getUserDisplayName(newAuthor) + '?'))) return;
  const btn = document.querySelector('#reassignTaskModal .btn-primary');
  btn.disabled = true; btn.textContent = '⏳ Сохранение...';
  try {
    const r = await apiPost({ action:'reassignTaskAuthor', token: state.token, taskId: currentReassignTaskId, newAuthor });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    closeReassignTaskModal(); await loadTasks();
    uiAlert('✅ Задача переназначена на ' + getUserDisplayName(r.author));
  } catch (e) { m.className = 'auth-message error'; m.textContent = e.message; }
  finally { btn.disabled = false; btn.textContent = '💾 Переназначить'; }
}
function showTaskSuccessModal(resultText, notifiedUsers) {
  document.getElementById('taskSuccessResultText').textContent = resultText || '';
  document.getElementById('taskSuccessResultBlock').style.display = resultText ? 'block' : 'none';
  const emailBlock = document.getElementById('taskSuccessEmailBlock');
  const recList = document.getElementById('taskSuccessRecipients');
  if (notifiedUsers && notifiedUsers.length) {
    emailBlock.style.display = 'block';
    recList.innerHTML = notifiedUsers.map(u => `<li><b>${escapeHtml(u.displayName)}</b></li>`).join('');
  } else emailBlock.style.display = 'none';
  document.getElementById('taskSuccessModal').classList.remove('hidden');
}
function closeTaskSuccessModal() { document.getElementById('taskSuccessModal').classList.add('hidden'); }

