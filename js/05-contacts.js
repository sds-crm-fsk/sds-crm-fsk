/* ================= КОНТАКТЫ (клиент / менеджер) ================= */
const contactStore = { client: [], manager: [] };
function normalizePhoneDigits(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 10) d = '7' + d;
  if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1);
  return d;
}
function isMaxPhone(v) {
  const d = normalizePhoneDigits(v);
  return d.length === 11 && d[0] === '7';
}
function contactRowHtml(kind, idx, c) {
  const showMax = isMaxPhone(c.phone);
  return `<div class="contact-row" data-kind="${kind}" data-idx="${idx}">
    <input type="text" placeholder="ФИО" value="${escapeHtml(c.fio || '')}" oninput="updateContactField('${kind}', ${idx}, 'fio', this.value)">
    <input type="tel" placeholder="Телефон" value="${escapeHtml(c.phone || '')}" oninput="updateContactField('${kind}', ${idx}, 'phone', this.value)">
    <input type="email" placeholder="Email" value="${escapeHtml(c.email || '')}" oninput="updateContactField('${kind}', ${idx}, 'email', this.value)">
        <div class="contact-actions">
      <button type="button" class="max-contact-btn${showMax ? '' : ' hidden'}" onclick="openMaxForPhone(contactStore['${kind}'][${idx}].phone)"><span class="max-mark">MAX</span></button>
      <button type="button" class="row-x" title="Удалить" onclick="removeContactRow('${kind}', ${idx})">✕</button>
    </div>
  </div>`;
}
function renderContacts(kind) {
  const block = document.getElementById(kind === 'client' ? 'clientContactsBlock' : 'managerContactsBlock');
  if (!block) return;
  const list = contactStore[kind] || [];
  block.innerHTML = list.length === 0
    ? '<div style="font-size:12px;color:var(--text-muted);">Контактов пока нет. Нажмите «Добавить контакт».</div>'
    : list.map((c, i) => contactRowHtml(kind, i, c)).join('');
}
function addContactRow(kind, data) {
  if (!contactStore[kind]) contactStore[kind] = [];
  contactStore[kind].push(data || { fio:'', phone:'', email:'' });
  renderContacts(kind);
}
function updateContactField(kind, idx, field, value) {
  if (!contactStore[kind] || !contactStore[kind][idx]) return;
  contactStore[kind][idx][field] = value;
  if (field === 'phone') {
    const row = document.querySelector(`.contact-row[data-kind="${kind}"][data-idx="${idx}"]`);
    if (row) {
      const btn = row.querySelector('.max-contact-btn');
      if (btn) btn.classList.toggle('hidden', !isMaxPhone(value));
    }
  }
}
function removeContactRow(kind, idx) {
  if (!contactStore[kind]) return;
  contactStore[kind].splice(idx, 1);
  renderContacts(kind);
}
function setContacts(kind, list) {
  contactStore[kind] = (Array.isArray(list) ? list : []).map(c => ({ fio: c.fio || '', phone: c.phone || '', email: c.email || '' }));
  renderContacts(kind);
}
function collectContacts(kind) {
  return (contactStore[kind] || [])
    .map(c => ({ fio: String(c.fio || '').trim(), phone: String(c.phone || '').trim(), email: String(c.email || '').trim() }))
    .filter(c => c.fio || c.phone || c.email);
}
function parseContacts(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  const s = String(raw).trim();
  if (!s || s === '[]') return [];
  try { const a = JSON.parse(s); return Array.isArray(a) ? a : []; } catch (e) {}
  // человекочитаемый формат из таблицы: "ФИО | телефон | email; ФИО2 | ..."
  return s.split(';').map(part => {
    const p = part.split('|').map(x => x.trim());
    return { fio: p[0] || '', phone: p[1] || '', email: p[2] || '' };
  }).filter(c => c.fio || c.phone || c.email);
}

/* ================= ТЕЛЕФОН / MAX ================= */
function onClientPhoneInput(input) {
  const btn = document.getElementById('crmPhoneMaxBtn');
  if (btn) btn.classList.toggle('hidden', !isMaxPhone(input.value));
}
function callClientPhone() {
  const raw = document.getElementById('crmPhone') ? document.getElementById('crmPhone').value : '';
  const d = normalizePhoneDigits(raw);
  if (d.length < 11) { uiAlert('Проверьте номер телефона.'); return; }
  window.location.href = 'tel:+' + d;
}
async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    const tmp = document.createElement('textarea');
    tmp.value = text; tmp.style.position = 'fixed'; tmp.style.opacity = '0';
    document.body.appendChild(tmp); tmp.select(); document.execCommand('copy'); tmp.remove();
    return true;
  } catch (e) { return false; }
}
async function openMaxForPhone(phone) {
  const d = normalizePhoneDigits(phone);
  if (d.length < 11) { uiAlert('Для MAX нужен номер из 11 цифр (+7…).'); return; }
  await copyToClipboard('+' + d);
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  if (isMobile) {
    const start = Date.now();
    const timer = setTimeout(() => {
      if (Date.now() - start < 1500 && !document.hidden) window.open('https://max.ru/', '_blank');
    }, 1200);
    window.location.href = 'max://';
    setTimeout(() => clearTimeout(timer), 3000);
    uiAlert('Номер +' + d + ' скопирован. Найдите контакт в MAX и вставьте из буфера.');
  } else {
    window.open('https://max.ru/', '_blank');
    uiAlert('Номер +' + d + ' скопирован. Вставьте его в поиске контакта MAX.');
  }
}
function openMaxContact() {
  const raw = document.getElementById('crmPhone') ? document.getElementById('crmPhone').value : '';
  openMaxForPhone(raw);
}

/* ================= ФАЙЛЫ ================= */
function fileIconByMime(mime, name) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  if (mime && mime.startsWith('image/')) return '🖼️';
  if (mime === 'application/pdf' || ext === 'pdf') return '📕';
  if (['doc','docx'].includes(ext)) return '📘';
  if (['xls','xlsx','csv'].includes(ext)) return '📗';
  if (ext === 'zip') return '🗜️';
  if (ext === 'txt') return '📄';
  return '📎';
}
async function handlePhotoUpload(event) {
  const files = Array.from(event.target.files || []);
  if (files.length === 0) return;
  let processed = 0;
  for (const file of files) {
    const sizeKB = Math.round(file.size / 1024);
    if (sizeKB > MAX_FILE_SIZE_KB && !(await uiConfirm(`Файл "${file.name}" — ${sizeKB} КБ, больше ${MAX_FILE_SIZE_KB} КБ. Всё равно добавить?`, 'Файл слишком большой'))) {
      processed++; if (processed === files.length) event.target.value = ''; continue;
    }
    // Читаем файл последовательно: модальный вопрос ждёт ответа пользователя
    await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = (e) => {
        currentPhotos.push({ data: e.target.result, name: file.name, mime: file.type || '' });
        renderPhotoPreview(); resolve();
      };
      reader.onerror = () => resolve();
      reader.readAsDataURL(file);
    });
    processed++;
    if (processed === files.length) event.target.value = '';
  }
}
function renderPhotoPreview() {
  const list = document.getElementById('photoPreviewList');
  if (!list) return;
  if (currentPhotos.length === 0) { list.innerHTML = ''; return; }
  list.innerHTML = currentPhotos.map((p, i) => {
    const isImage = (p.data && String(p.data).startsWith('data:image/')) || (p.url && /\.(jpg|jpeg|png|gif|webp)/i.test(p.url));
    const name = p.name || 'файл';
    if (isImage) {
      const src = p.data || p.url || '';
      return `<div class="photo-preview-item"><img src="${src}" alt=""><button class="remove-btn" type="button" onclick="removePhoto(${i})">×</button></div>`;
    }
    return `<div class="file-preview-item"><div class="file-icon">${fileIconByMime(p.mime, name)}</div><div class="file-name">${escapeHtml(name)}</div><button class="remove-btn" type="button" onclick="removePhoto(${i})">×</button></div>`;
  }).join('');
}
function removePhoto(i) { currentPhotos.splice(i, 1); renderPhotoPreview(); }
function viewRecordPhoto(recordId, idx) {
  const record = crmCache.find(r => String(r.id) === String(recordId));
  if (!record || !record.photos || !record.photos[idx]) return;
  const p = record.photos[idx];
  const isImage = (p.url && /\.(jpg|jpeg|png|gif|webp)/i.test(p.url)) || /\.(jpg|jpeg|png|gif|webp)$/i.test(String(p.name || '')) || (p.url && p.url.includes('thumbnail'));
  if (!isImage) { window.open(p.full || p.url, '_blank'); return; }
  viewerPhotos = record.photos; viewerIndex = idx; openPhotoViewer();
}
function openPhotoViewer() {
  const v = document.getElementById('photoViewer');
  const img = document.getElementById('photoViewerImg');
  const counter = document.getElementById('photoCounter');
  const prevBtn = document.getElementById('photoPrevBtn');
  const nextBtn = document.getElementById('photoNextBtn');
  const dl = document.getElementById('photoDownloadBtn');
  if (!v || viewerPhotos.length === 0) return;
  const p = viewerPhotos[viewerIndex];
  img.src = p.url ? p.url.replace(/sz=w\d+/, 'sz=w2000') : (p.data || p.full || '');
  dl.href = p.id ? `https://drive.google.com/uc?export=download&id=${p.id}` : '#';
  counter.textContent = `${viewerIndex + 1} / ${viewerPhotos.length}`;
  prevBtn.style.display = viewerPhotos.length > 1 ? 'flex' : 'none';
  nextBtn.style.display = viewerPhotos.length > 1 ? 'flex' : 'none';
  v.classList.remove('hidden');
}
function closePhotoViewer() {
  const v = document.getElementById('photoViewer');
  v.classList.add('hidden');
  document.getElementById('photoViewerImg').src = '';
}
function navPhoto(delta) {
  if (viewerPhotos.length < 2) return;
  viewerIndex = (viewerIndex + delta + viewerPhotos.length) % viewerPhotos.length;
  const p = viewerPhotos[viewerIndex];
  document.getElementById('photoViewerImg').src = p.url ? p.url.replace(/sz=w\d+/, 'sz=w2000') : (p.data || p.full || '');
  document.getElementById('photoCounter').textContent = `${viewerIndex + 1} / \${viewerPhotos.length}`;
}
document.addEventListener('keydown', (e) => {
  const v = document.getElementById('photoViewer');
  if (!v || v.classList.contains('hidden')) return;
  if (e.key === 'Escape') closePhotoViewer();
  else if (e.key === 'ArrowLeft') navPhoto(-1);
  else if (e.key === 'ArrowRight') navPhoto(1);
});
