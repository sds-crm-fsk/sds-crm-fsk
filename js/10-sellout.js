/* ================= SELL OUT ================= */
async function loadSellout(silent) {
  const status = document.getElementById('selloutStatus');
  status.className = 'status-badge loading'; status.textContent = '⏳ Загрузка...';
  if (!isOnline()) {
    status.className = 'status-badge offline';
    status.textContent = '📴 Офлайн · строк: ' + selloutCache.length;
    renderSellout();
  if (window.soActiveTab === 'planfact' && window.renderPlanFact) window.renderPlanFact();
  if (window.soActiveTab === 'forecast' && window.renderForecast) window.renderForecast();
 return;
  }
  try {
    const r = await apiPost({ action:'sellout.list', token: state.token });
    if (!r.ok) throw new Error(r.error || 'Ошибка');
    selloutCache = (r.rows || []).map(x => {
      const reg = String(x.region || '');
      if (soDeptIsFree(x.department) || reg === 'Не определено') return Object.assign({}, x, { region: SO_FREE_REGION });
      return x;
    });
    try { localStorage.setItem('sds_sellout_cache', JSON.stringify(selloutCache)); } catch (e) {}
    status.className = 'status-badge online'; status.textContent = '✅ Строк: ' + selloutCache.length + (r.serverFiltered ? ' · сервер' : '');
    renderSellout();
  } catch (e) {
    status.className = 'status-badge offline'; status.textContent = '❌ ' + e.message;
    renderSellout();
  }
}
function selloutVisible(row) {
  const r = state.role;
  if (r === 'admin') return true;
  if (r === 'kam_etm' || r === 'kam_rs') {
    // КАМ — свой дистрибутор; если в доступе настроены регионы, ограничен ими
    const a = state.access;
    if (a && !a.empty && !accessOkSellout(row)) return false;
    return canonicalDistributor(row.distributor) === (r === 'kam_etm' ? 'ЭТМ' : 'РС');
  }
    if (r === 'rp') {
    const a = state.access;
    if (a && !a.empty) {
      if (accessOkSellout(row)) return true;
    }
    const rg = String(state.region || '').trim();
    if (!rg) return false;
    return soRegionMatch(new Set([rg]), row.region);
  }

  return false;
}

async function exportSellout() {
  if (window.soActiveTab === 'planfact' && typeof window.exportPlanFact === 'function') return window.exportPlanFact();
  if (window.soActiveTab === 'forecast' && typeof window.exportForecast === 'function') return window.exportForecast();
  if (!selloutCache || !selloutCache.length) { uiAlert('Нет данных для выгрузки'); return; }
  if (typeof XLSX === 'undefined') { try { await window.ensureXLSX(); } catch (eX) { uiAlert('Библиотека Excel не загрузилась'); return; } }
  const q = (document.getElementById('soSearch').value || '').toLowerCase().trim();
  const list = selloutCache.filter(row => {
    if (!selloutVisible(row)) return false;
    if (!msfMatch('soDist', row.distributor)) return false;
    if (!msfMatch('soYear', String(row.year || ''))) return false;
    if (!msfMatch('soMonth', String(row.month || ''))) return false;
        if (!msfMatch('soDDist', row.distributor)) return false;
    if (!msfMatch('soRegion', row.region)) return false;
    if (!msfMatch('soDept', row.department)) return false;
    if (!msfMatch('soDYear', String(row.year || ''))) return false;
    if (!msfMatch('soDMonth', String(row.month || ''))) return false;
    if (q) {
      const hay = [row.region, row.department, row.distributor].map(v => String(v || '')).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (!list.length) { uiAlert('Нет данных для выгрузки с учётом текущих фильтров'); return; }
  const data = list.map(r => ({
    'Дистрибьютор': r.distributor || '',
    'Регион': r.region || '',
    'Отдел': r.department || '',
    'Год': r.year || '',
    'Месяц': r.month || '',
    'Сумма': Math.round((Number(r.amount) || 0) * 100) / 100
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  ws['!cols'] = [{ wch: 14 }, { wch: 30 }, { wch: 24 }, { wch: 8 }, { wch: 8 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sell out');
  const d = new Date();
  const fname = `sellout_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.xlsx`;
  XLSX.writeFile(wb, fname);
}

function switchSoTab(view) {
  document.querySelectorAll('#soViewTabs .half-tab').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  window.soActiveTab = view;
  const tabs = { summary: 'soTabSummary', detail: 'soTabDetail', matrix: 'soTabMatrix', builder: 'soTabBuilder', planfact: 'soTabPlanfact', forecast: 'soTabForecast' };
  Object.keys(tabs).forEach(k => {
    const el = document.getElementById(tabs[k]);
    if (el) el.classList.toggle('hidden', k !== view);
  });
  if (view === 'builder' && typeof renderSoBuilder === 'function') renderSoBuilder();
  if (view === 'planfact' && typeof window.renderPlanFact === 'function') window.renderPlanFact();
  if (view === 'forecast' && typeof window.renderForecast === 'function') window.renderForecast();
  if (typeof renderSellout === 'function') renderSellout();
  window.scrollTo({ top: 0 });
}
function renderSellout() {
     ['soDist','soYear','soMonth','soDDist','soRegion','soDept','soDYear','soDMonth','soMxRegion','soMxDept'].forEach(renderMsf);
  const q = (document.getElementById('soSearch').value || '').toLowerCase().trim();
  const list = selloutCache.filter(row => {
    if (!selloutVisible(row)) return false;
    if (!msfMatch('soDist', row.distributor)) return false;
    if (!msfMatch('soYear', String(row.year || ''))) return false;
    if (!msfMatch('soMonth', String(row.month || ''))) return false;
    if (q) {
      const hay = [row.region, row.department, row.distributor].map(v => String(v || '')).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const byDist = { 'ЭТМ': [], 'РС': [] };
  list.forEach(row => { const d = canonicalDistributor(row.distributor); if (byDist[d]) byDist[d].push(row); });
  const cards = document.getElementById('selloutCards');
  cards.innerHTML = ['ЭТМ','РС'].map(d => {
    const rows = byDist[d] || [];
    if (rows.length === 0) return '';
    const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const byRegion = {};
    rows.forEach(r => { const key = r.region || 'Не указан'; byRegion[key] = (byRegion[key] || 0) + (Number(r.amount) || 0); });
    const regions = Object.entries(byRegion).sort((a, b) => b[1] - a[1]);
    return `<div class="so-card ${d === 'ЭТМ' ? 'etm' : 'rs'}">
      <div style="font-weight:800;font-size:16px;">${d}</div>
      <div class="so-total">${formatRub(total)}</div>
      <div class="so-sub">Строк: ${rows.length}</div>
      <div style="margin-top:12px;">${regions.map(([region, sum]) => `
        <div style="display:flex;justify-content:space-between;font-size:13px;padding:4px 0;border-bottom:1px dashed var(--border);">
          <span>${escapeHtml(region)}</span><b>${formatRub(sum)}</b>
        </div>`).join('')}
      </div>
    </div>`;
  }).join('');
        const soDetailEl = document.getElementById('soDetailSearch');
  const qd = ((soDetailEl && soDetailEl.value) || '').toLowerCase().trim();
  const detail = list.filter(row => {
    if (!msfMatch('soDDist', row.distributor)) return false;
    if (!msfMatch('soRegion', row.region)) return false;
    if (!msfMatch('soDept', row.department)) return false;
    if (!msfMatch('soDYear', String(row.year || ''))) return false;
    if (!msfMatch('soDMonth', String(row.month || ''))) return false;
    if (qd) {
      const hay = [row.distributor, row.region, row.department, String(row.year || ''), soMonthName(row.month), String(row.amount || ''), formatRub(row.amount)]
        .map(v => String(v || '')).join(' ').toLowerCase();
      if (!hay.includes(qd)) return false;
    }
    return true;
  });
  const tbody = document.getElementById('selloutBody');
  tbody.innerHTML = detail.length === 0
    ? '<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--text-muted);">Нет данных</td></tr>'
    : detail.map(r => `<tr>
        <td style="text-align:left;">${escapeHtml(r.distributor || '—')}</td>
        <td style="text-align:left;">${escapeHtml(r.region || '—')}</td>
        <td style="text-align:left;">${escapeHtml(r.department || '—')}</td>
        <td>${escapeHtml(String(r.year || ''))}</td>
        <td>${escapeHtml(soMonthName(r.month) || '—')}</td>
        <td class="num">${formatRub(r.amount)}</td>
      </tr>`).join('');
  renderSelloutMatrix();
}

function renderSelloutMatrix() {
  const head = document.getElementById('soMatrixHead'), body = document.getElementById('soMatrixBody');
  if (!head || !body) return;
  const q = (document.getElementById('soSearch').value || '').toLowerCase().trim();
  const base = selloutCache.filter(row => {
    if (!selloutVisible(row)) return false;
    if (!msfMatch('soDist', row.distributor)) return false;
    if (!msfMatch('soYear', String(row.year || ''))) return false;
    if (!msfMatch('soMonth', String(row.month || ''))) return false;
    if (!msfMatch('soMxDept', row.department)) return false;
    if (q) { const hay = [row.region, row.department, row.distributor].map(v => String(v || '')).join(' ').toLowerCase(); if (!hay.includes(q)) return false; }
    return true;
  });
  const list = base.filter(row => msfMatch('soMxRegion', row.region));
  const regTotalsEl = document.getElementById('soMxRegionTotals');
  if (regTotalsEl) {
    const byReg = {};
    base.forEach(r => { const rg = r.region || 'Не указан'; byReg[rg] = (byReg[rg] || 0) + (Number(r.amount) || 0); });
    regTotalsEl.innerHTML = Object.entries(byReg).sort((a, b) => b[1] - a[1]).map(([rg, sum]) =>
      '<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;margin:0 6px 6px 0;border:1px solid var(--border);border-radius:8px;font-size:13px;"><span>' + escapeHtml(rg) + '</span><b>' + formatRub(sum) + '</b></span>').join('');
  }

  const MONS = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
  const cells = {}, deps = new Set(), cols = new Set();
  list.forEach(r => {
    const dep = r.department || '—';
    const col = MONS[(Number(r.month) || 1) - 1] + ' ' + r.year;
    deps.add(dep); cols.add(col);
    const k = dep + '|' + col;
    cells[k] = (cells[k] || 0) + (Number(r.amount) || 0);
  });
  const colList = [...cols].sort((a, b) => {
    const [ma, ya] = a.split(' '), [mb, yb] = b.split(' ');
    return (Number(ya) - Number(yb)) || (MONS.indexOf(ma) - MONS.indexOf(mb));
  });
  head.innerHTML = '<th>Отдел</th>' + colList.map(c => '<th>' + escapeHtml(c) + '</th>').join('') + '<th>Итого</th>';
  const depList = [...deps].sort((a, b) => a.localeCompare(b, 'ru'));
  const totals = colList.map(() => 0);
  body.innerHTML = depList.map(dep => {
    let rowTotal = 0;
    const tds = colList.map((c, j) => {
      const v = cells[dep + '|' + c] || 0;
      totals[j] += v; rowTotal += v;
      return '<td style="text-align:right;">' + (v ? Math.round(v).toLocaleString('ru-RU') : '—') + '</td>';
    }).join('')
      + '<td style="text-align:right;font-weight:700;">' + Math.round(rowTotal).toLocaleString('ru-RU') + '</td>';
    return '<tr><td><b>' + escapeHtml(dep) + '</b></td>' + tds + '</tr>';
  }).join('')
    + '<tr style="font-weight:800;background:rgba(0,112,192,.06);"><td>ИТОГО</td>'
    + totals.map(v => '<td style="text-align:right;">' + Math.round(v).toLocaleString('ru-RU') + '</td>').join('')
    + '<td style="text-align:right;">' + Math.round(totals.reduce((s, v) => s + v, 0)).toLocaleString('ru-RU') + '</td></tr>';
}

// ===== Регионы и города (канонические названия — по файлу «Регион РС.xlsx») =====
const REGION_CITIES = {
  'Московский регион': [
    'Зеленоград','Клин','Коломна','Москва','Одинцово','Орехово-Зуево','Подольск',
    'Раменское','Сергиев-Посад','Сергиев Посад','Серпухов','Щелково','Щёлково',
    'Троицк','Балашиха','Химки','Мытищи','Королёв','Люберцы','Красногорск','Домодедово',
    'Реутов','Долгопрудный','Жуковский','Пушкино','Наро-Фоминск','Волоколамск',
    'Электросталь','Воскресенск','Ступино','Егорьевск','Павловский Посад','Дмитров',
    'Истра','Дубна','Лобня','Котельники','Видное','Солнечногорск','Звенигород','Можайск','Чехов'
  ],
  'Поволжский регион': [
    'Ижевск','Казань','Киров','Набережные Челны','Оренбург','Пенза','Самара','Саранск',
    'Саратов','Стерлитамак','Тольятти','Ульяновск','Уфа','Чебоксары','Сызрань','Энгельс',
    'Балаково','Кузнецк','Димитровград','Новочебоксарск','Йошкар-Ола','Нефтекамск','Орск',
    'Альметьевск','Дзержинск','Нижнекамск'
  ],
  'Нижегородский регион': [
    'Дзержинск','Арзамас','Бор','Кстово','Выкса','Саров','Балахна','Семёнов','Павлово','Шахунья'
  ],
  'Регион Верхняя Волга': [],
  
'Регион Средняя Волга': [],
  'Поволжье': ['Самара','Тольятти','Саратов','Энгельс','Казань','Ульяновск','Пенза','Волгоград','Астрахань','Ижевск','Оренбург','Альметьевск','Дзержинск','Нижнекамск'],
  'Северо-Запад': ['Санкт-Петербург','Калининград','Великий Новгород','Вологда','Череповец','Архангельск','Мурманск','Псков','Сыктывкар','Петрозаводск','Выборг','Тосно','Сосновый Бор','Кириши'],
  'Сибирь': ['Новосибирск','Красноярск','Омск','Иркутск','Томск','Кемерово','Новокузнецк','Барнаул','Абакан','Чита','Хабаровск'],
  'Урал ЭТМ': ['Екатеринбург','Челябинск','Пермь','Тюмень','Магнитогорск','Нижний Тагил','Сургут','Курган','Уфа'],
  'Центр': ['Москва','Воронеж','Ярославль','Тверь','Владимир','Иваново','Кострома','Рязань','Тула','Брянск','Смоленск','Липецк','Курск','Белгород','Орёл','Белый Раст','Малоярославец','Чехов'],
  'Юг': ['Ростов-на-Дону','Краснодар','Ставрополь','Астрахань','Волгоград','Сочи','Новороссийск','Таганрог','Элиста','Майкоп','Грозный','Кропоткин','Тихорецк','Волгодонск','Новочеркасск','Адлер'],

  'Сибирский регион': [
    'Барнаул','Владивосток','Иркутск','Кемерово','Красноярск','Новокузнецк','Новосибирск',
    'Омск','Томск','Бердск','Норильск','Северск','Прокопьевск','Ленинск-Кузнецкий','Бийск',
    'Рубцовск','Братск','Ангарск','Чита','Улан-Удэ','Абакан','Кызыл','Хабаровск'
  ],
  'Уральский регион': [
    'Екатеринбург','Каменск-Уральский','Курган','Магнитогорск','Миасс','Нижний Тагил',
    'Пермь','Сургут','Тюмень','Челябинск','Тобольск','Ханты-Мансийск','Нижневартовск',
    'Нефтеюганск','Новый Уренгой','Ноябрьск','Салехард','Златоуст','Копейск','Первоуральск',
    'Серов','Березники','Соликамск','Шадринск'
  ],
  'Центрально-Черноземный регион': [
    'Белгород','Брянск','Воронеж','Калуга','Курск','Липецк','Обнинск','Орел','Орёл',
    'Рязань','Старый Оскол','Тамбов','Тула','Елец','Мичуринск','Губкин','Ливны','Мценск',
    'Новомосковск','Алексин'
  ],
  'Центральный регион': [
    'Владимир','Вологда','Иваново','Кострома','Нижний Новгород','Смоленск','Тверь',
    'Череповец','Ярославль','Торжок','Ржев','Рыбинск','Переславль-Залесский','Ковров',
    'Муром','Вязьма','Ярцево'
  ],
  'Южный регион': [
    'Армавир','Астрахань','Волгоград','Волжский','Донецк','Краснодар','Новороссийск',
    'Пятигорск','Ростов','Ростов-на-Дону','Симферополь','Сочи','Ставрополь','Таганрог',
    'Шахты','Азов','Батайск','Новочеркасск','Волгодонск','Ейск','Элиста','Камышин',
    'Кисловодск','Ессентуки','Невинномысск','Михайловск','Будённовск'
  ],
  'Не определено': []
};
const CITY_REGION = {};
for (const reg in REGION_CITIES) REGION_CITIES[reg].forEach(c => CITY_REGION[c] = reg);

/* Исключения: в файле импорта у РС и ЭТМ одни и те же города лежат в разных
   регионах — эта таблица перекрывает CITY_REGION для конкретного дистрибьютора. */
const CITY_REGION_DIST = {
  'РС': {
    'Санкт-Петербург':'Северо-Западный регион','Калининград':'Северо-Западный регион',
    'Великий Новгород':'Северо-Западный регион','Архангельск':'Северо-Западный регион',
    'Мурманск':'Северо-Западный регион','Псков':'Северо-Западный регион',
    'Петрозаводск':'Северо-Западный регион','Сыктывкар':'Северо-Западный регион',
    'Тихвин':'Северо-Западный регион','Выборг':'Северо-Западный регион','Тосно':'Северо-Западный регион',
    'Сосновый Бор':'Северо-Западный регион','Кириши':'Северо-Западный регион',
    'Барнаул':'Сибирский регион','Владивосток':'Сибирский регион','Иркутск':'Сибирский регион',
    'Кемерово':'Сибирский регион','Красноярск':'Сибирский регион','Новокузнецк':'Сибирский регион',
    'Новосибирск':'Сибирский регион','Омск':'Сибирский регион','Томск':'Сибирский регион',
    'Хабаровск':'Сибирский регион',
    'Екатеринбург':'Уральский регион','Челябинск':'Уральский регион','Пермь':'Уральский регион',
    'Тюмень':'Уральский регион','Магнитогорск':'Уральский регион','Нижний Тагил':'Уральский регион',
    'Сургут':'Уральский регион','Курган':'Уральский регион',
    'Белгород':'Центрально-Черноземный регион','Брянск':'Центрально-Черноземный регион',
    'Воронеж':'Центрально-Черноземный регион','Калуга':'Центрально-Черноземный регион',
    'Курск':'Центрально-Черноземный регион','Липецк':'Центрально-Черноземный регион',
    'Обнинск':'Центрально-Черноземный регион','Орел':'Центрально-Черноземный регион',
    'Орёл':'Центрально-Черноземный регион','Рязань':'Центрально-Черноземный регион',
    'Тула':'Центрально-Черноземный регион','Тульский':'Центрально-Черноземный регион',
    'Владимир':'Центральный регион','Иваново':'Центральный регион','Кострома':'Центральный регион',
    'Смоленск':'Центральный регион','Тверь':'Центральный регион','Ярославль':'Центральный регион',
    'Вологда':'Центральный регион','Череповец':'Центральный регион',
    'Краснодар':'Южный регион','Ставрополь':'Южный регион','Астрахань':'Южный регион',
    'Волгоград':'Южный регион','Сочи':'Южный регион','Новороссийск':'Южный регион',
    'Таганрог':'Южный регион','Элиста':'Южный регион','Майкоп':'Южный регион',
    'Новочеркасск':'Южный регион','Волгодонск':'Южный регион','Москва':'Московский регион'
  },
  'ЭТМ': {
    'Ижевск':'Поволжье','Казань':'Поволжье','Киров':'Поволжье','Набережные Челны':'Поволжье',
    'Оренбург':'Поволжье','Пенза':'Поволжье','Самара':'Поволжье','Саранск':'Поволжье',
    'Саратов':'Поволжье','Стерлитамак':'Поволжье','Тольятти':'Поволжье','Ульяновск':'Поволжье',
    'Уфа':'Поволжье','Чебоксары':'Поволжье','Сызрань':'Поволжье','Энгельс':'Поволжье',
    'Балаково':'Поволжье','Йошкар-Ола':'Поволжье','Орск':'Поволжье',
    'Альметьевск':'Поволжье','Дзержинск':'Поволжье','Нижнекамск':'Поволжье',
    'Сыктывкар':'Поволжье','Нижний Новгород':'Поволжье',
    'Москва':'Центр','Жуковский':'Центр','Коломна':'Центр','Сергиев-Посад':'Центр',
    'Сергиев Посад':'Центр','Серпухов':'Центр','Владимир':'Центр','Иваново':'Центр',
    'Кострома':'Центр','Смоленск':'Центр','Тверь':'Центр','Ярославль':'Центр',
    'Калуга':'Центр','Обнинск':'Центр','Рязань':'Центр','Тула':'Центр','Брянск':'Центр','Чехов':'Центр',
    'Ростов':'Юг','Краснодар':'Юг','Астрахань':'Юг','Волгоград':'Юг','Сочи':'Юг',
    'Новороссийск':'Юг','Таганрог':'Юг','Армавир':'Юг','Волжский':'Юг','Пятигорск':'Юг',
    'Ессентуки':'Юг','Шахты':'Юг','Симферополь':'Юг','Ставрополь':'Юг',
    'Елец':'Юг','Белгород':'Юг','Воронеж':'Юг','Курск':'Юг','Липецк':'Юг',
    'Орел':'Юг','Орёл':'Юг','Старый Оскол':'Юг','Тамбов':'Юг','Владивосток':'Сибирь',
    'Каменск-Уральский':'Урал ЭТМ','Златоуст':'Урал ЭТМ','Тобольск':'Урал ЭТМ',
    'Нижневартовск':'Урал ЭТМ'
  }
};
function normName(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
}

/* Сокращения городов по дистрибьютору (регионы — те же, что в REGION_MAP) */
const CITY_ALIASES = {
  'РС': {
    'спб':'Северо-Западный регион','санктпетербург':'Северо-Западный регион','питер':'Северо-Западный регион',
    'кингисепп':'Северо-Западный регион',
    'мск':'Московский регион','москва':'Московский регион',
    'екб':'Уральский регион','екатеринбург':'Уральский регион',
    'нн':'Центральный регион',
    'челны':'Поволжский регион','тагил':'Уральский регион',
    'тульский':'Центрально-Черноземный регион'
  },
  'ЭТМ': {
    'спб':'Северо-Запад','санктпетербург':'Северо-Запад','питер':'Северо-Запад',
    'кингисепп':'Северо-Запад',
    'мск':'Центр','москва':'Центр',
    'екб':'Урал ЭТМ','екатеринбург':'Урал ЭТМ',
    'нн':'Поволжье',
    'челны':'Поволжье','тагил':'Урал ЭТМ','белыйраст':'Центр'
  }
};

// нормализованный словарь городов: полные названия из CITY_REGION + алиасы дистрибьютора
function normCityDict(dist) {
  const dict = {};
  for (const c in CITY_REGION) {
    const k = normName(c);
    if (k && !dict[k]) dict[k] = CITY_REGION[c];
  }
  const distOv = CITY_REGION_DIST[dist] || {};   // раскладка файла импорта для этого дистрибьютора
  for (const c in distOv) {
    const k = normName(c);
    if (k) dict[k] = distOv[c];
  }
  for (const d in CITY_ALIASES) {
    if (d !== dist) continue;              // алиасы своего дистрибьютора имеют приоритет
    for (const a in CITY_ALIASES[d]) dict[a] = CITY_ALIASES[d][a];
  }
  return dict;
}

/* Определяет регион по названию отдела: город в любом месте строки —
   в начале, в скобках, приклеенный к коду ("СПбВТЦ20(Кингисепп)", "г. Екб РЦ07"). */
function regionOf(name, dist) {
  const raw = String(name || '').trim();
  if (!raw) return '';
  const nl = normName(raw);
  const dict = normCityDict(dist);

  // 1) название целиком — это город ("Кингисепп")
  if (dict[nl]) return dict[nl];

  // 2) город отдельным токеном внутри названия ("СПбВТЦ20(Кингисепп)", "г. Кингисепп")
  const tokens = raw.toLowerCase().split(/[^a-zа-яё0-9]+/).map(normName).filter(Boolean);
  for (const t of tokens) if (dict[t]) return dict[t];

  // 3) самое длинное совпадение подстрокой ("СПбВТЦ20", "ЕкбРЦ07", "НижнийТагилРЦ3")
  //    алиасы короче 3 символов ("нн") подстрокой не ищем — только точным токеном
  let best = '';
  for (const city in dict) {
    if (city.length < 3) continue;
    if (city.length > best.length && nl.includes(city)) best = city;
  }
  return best ? dict[best] : '';
}

/* ================= ДОСТУП ПО РЕГИОНАМ/ГОРОДАМ ================= */
const PROTECTED_ADMIN = '79188954824@yandex.ru';
// Нормализация названия: без ё, в нижнем регистре, без лишних пробелов
function normRegionName(s) {
  return String(s || '').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');
}
// Группы эквивалентности: любые названия из одной группы означают один регион/зону.
// Нужно, чтобы галочки доступа («Поволжье», «Урал ЭТМ», «Центр»…) совпадали
// с названиями регионов в записях журнала («Поволжский регион», «Уральский регион», «Центральный регион»…).
const REGION_EQUIV_GROUPS = [
  ['московский регион', 'москва', 'мо', 'московская область', 'подмосковье', 'московский'],
  ['пфо', 'поволжье', 'поволжский регион', 'поволжский', 'средняя волга', 'регион средняя волга', 'нижегородский регион', 'регион верхняя волга'],
  ['сзфо', 'северо-запад', 'северо-западный регион', 'северо-западный'],
  ['сибирский регион', 'сибирь', 'сибирский'],
  ['урал', 'урал этм', 'уральский регион', 'уральский'],
  ['центральный регион', 'центр', 'цфо', 'центральный'],
  ['центрально-черноземный регион', 'черноземье', 'цчр', 'центрально-черноземный'],
  ['юфо', 'южный регион', 'юг', 'южный']
];
const REGION_EQ_MAP = {};
REGION_EQUIV_GROUPS.forEach(group => {
  group.forEach(name => {
    REGION_EQ_MAP[name] = (REGION_EQ_MAP[name] || []).concat(group.filter(x => x !== name));
  });
});
// Совпадение двух названий региона с учётом групп эквивалентности
function regionEquivMatch(a, b) {
  const x = normRegionName(a), y = normRegionName(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return (REGION_EQ_MAP[x] || []).indexOf(y) !== -1;
}
// Совпадает ли название региона записи с одним из разрешённых в доступе
function accessRegionMatchList(regionsList, regionValue) {
  const reg = normRegionName(regionValue);
  if (!reg) return false;
  if (regionsList.indexOf(reg) !== -1) return true;
  return regionsList.some(r => regionEquivMatch(r, reg));
}
function parseAccess(raw) {
  const acc = { regions: new Set(), cities: new Set(), all: false, empty: true };
  String(raw || '').trim().split(/[;,]/).forEach(part => {
    const p = part.trim(); if (!p) return;
    if (p.charAt(0) === '+') { const c = p.slice(1).trim(); if (c) { acc.cities.add(c); acc.empty = false; } }
    else {
      const n = normRegionName(p);
      if (n === 'все' || n === '*' || n === 'all') { acc.all = true; acc.empty = false; }
      else { acc.regions.add(p); acc.empty = false; }
    }
  });
  return acc;
}
function buildAccessString(regions, cities) {
  return regions.concat(cities.map(c => '+' + c)).join(';');
}
function accessOk(region, city) {
  if (state.role === 'admin') return true;
  const a = state.access;
  if (!a || a.empty) return true;
  if (a.all) return true;
  if (accessRegionMatchList(Array.from(a.regions), region)) return true;
  const c = normRegionName(city);
  if (c) for (const x of a.cities) if (normRegionName(x) === c) return true;
  return false;
}
/* ==== Sell out: автосопоставление названий регионов ЭТМ и РС ==== */
const SO_REGION_ALIASES = {
  'Поволжье':                        ['Поволжский регион', 'Регион Средняя Волга', 'Нижегородский регион', 'Регион Верхняя Волга'],
  'Северо-Запад':                    ['Северо-Западный регион'],
  'Сибирь':                          ['Сибирский регион'],
  'Урал ЭТМ':                        ['Уральский регион'],
  'Центр':                           ['Центральный регион'],
  'Юг':                              ['Южный регион']
};
const SO_REGION_EQ = {};
Object.entries(SO_REGION_ALIASES).forEach(([base, list]) => {
  list.forEach(x => {
    (SO_REGION_EQ[base] = SO_REGION_EQ[base] || new Set()).add(x);
    (SO_REGION_EQ[x] = SO_REGION_EQ[x] || new Set()).add(base);
  });
});
function soRegionMatch(regSet, rowRegion) {
  return accessRegionMatchList(regSet ? Array.from(regSet) : [], rowRegion);
}
function accessOkSellout(row) {
  if (state.role === 'admin') return true;
  const a = state.access;
  if (!a || a.empty) return true;
    if (soRegionMatch(a.regions, row.region)) return true;
  const dep = String(row.department || '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!dep) return false;
  for (const x of a.cities) {
    const cx = String(x).trim().toUpperCase().replace(/\s+/g, ' ');
    if (dep.startsWith(cx) || dep.includes(cx)) return true;
  }
  return false;
}

function applyAccessToRecords(list) {
  if (state.role === 'admin' || state.role === 'rp') return list;
  if (!state.access || state.access.empty) return list;
  return list.filter(r => accessOk(r.region, r.city));
}

function parseSelloutMonth(v) {
  const s = String(v || '').trim().toLowerCase().replace(/\./g, '');
  if (/^\d+$/.test(s)) { const n = Number(s); return (n >= 1 && n <= 12) ? n : 0; }
  const names = {
    'январь':1,'янв':1,'февраль':2,'фев':2,'март':3,'мар':3,'апрель':4,'апр':4,
    'май':5,'июнь':6,'июн':6,'июль':7,'июл':7,'август':8,'авг':8,
    'сентябрь':9,'сент':9,'сен':9,'октябрь':10,'окт':10,
    'ноябрь':11,'ноя':11,'декабрь':12,'дек':12
  };
  return names[s] || 0;
}


// Отделы без привязки к региону: при импорте получают отдельный регион
const SO_FREE_REGION = 'Не привязан к региону';
const soDeptIsFree = name => {
  const n = String(name || '').trim().toUpperCase().replace(/\s+/g, ' ');
  return n === 'НЕ ОПРЕДЕЛЕНО' || n === 'НЕОПРЕДЕЛЕНО' || n.includes('ПОДДЕРЖКИ ПРОДАЖ');
};

async function handleSelloutImport(event) {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (typeof XLSX === 'undefined') await window.ensureXLSX();
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: true });
    const MON = { 'янв':1,'фев':2,'мар':3,'апр':4,'май':5,'июн':6,'июл':7,'авг':8,'сен':9,'окт':10,'ноя':11,'дек':12,
                  'jan':1,'feb':2,'mar':3,'apr':4,'may':5,'jun':6,'jul':7,'aug':8,'sep':9,'oct':10,'nov':11,'dec':12 };
    const DAY = 86400000;
    // даты из Excel могут приходить с ошибкой округления (на 1 мс до полуночи) —
    // притягиваем к ближайшей полночи, иначе «1 октября» распознаётся как «30 сентября»
    const snapDate = d => {
      if (!(d instanceof Date) || isNaN(d)) return d;
      const off = ((d.getTime() % DAY) + DAY) % DAY;
      if (off < 4 * 3600000) return new Date(d.getTime() - off);
      if (off > DAY - 4 * 3600000) return new Date(d.getTime() - off + DAY);
      return d;
    };
    const serialToDate = n => snapDate(new Date(Math.round((n - 25569) * DAY)));
    const monOf = c => {
      if (c instanceof Date && !isNaN(c)) return snapDate(c).getMonth() + 1;
      const s = String(c || '').trim().toLowerCase();
      if (!s) return 0;
      if (/^\d+(\.\d+)?$/.test(s)) {
        const n = Number(s);
        if (n > 20000 && n < 80000) { const d = serialToDate(n); return isNaN(d) ? 0 : d.getMonth() + 1; }
        return 0;
      }
      let m = s.match(/^(\d{1,2})\s*[/.\-]\s*\d{2,4}$/);
      if (m) { const n = Number(m[1]); return (n >= 1 && n <= 12) ? n : 0; }
      m = s.match(/^\d{4}\s*[/.\-]\s*(\d{1,2})$/);
      if (m) { const n = Number(m[1]); return (n >= 1 && n <= 12) ? n : 0; }
      return MON[s.slice(0, 3)] || 0;
    };
    const yearOf = c => {
      if (c instanceof Date && !isNaN(c)) return snapDate(c).getFullYear();
      const s = String(c || '').trim();
      if (/^\d+(\.\d+)?$/.test(s)) {
        const n = Number(s);
        if (n > 20000 && n < 80000) { const d = serialToDate(n); return isNaN(d) ? 0 : d.getFullYear(); }
        return 0;
      }
      let m = s.match(/(\d{4})/); if (m) return Number(m[1]);
      m = s.match(/(\d{2})\s*\.?\s*$/);
      if (m) { const y = Number(m[1]); return y < 100 ? 2000 + y : y; }
      return 0;
    };
    const isMonthCell = c => {
      if (c instanceof Date) return !isNaN(c);
      const s = String(c || '').trim();
      if (!s || !/\d/.test(s)) return false;
      return monOf(c) > 0;
    };
    const rows = [];
    const REGION_ALIASES = [
      ['МОСКОВСКИЙ РЕГИОН','Московский регион'],
      ['ПОВОЛЖСКИЙ РЕГИОН','Поволжский регион'],
      ['РЕГИОН СРЕДНЯЯ ВОЛГА','Регион Средняя Волга'],
      ['СРЕДНЯЯ ВОЛГА','Регион Средняя Волга'],
      ['НИЖЕГОРОДСКИЙ РЕГИОН','Нижегородский регион'],
      ['РЕГИОН ВЕРХНЯЯ ВОЛГА','Регион Верхняя Волга'],
      ['ВЕРХНЯЯ ВОЛГА','Регион Верхняя Волга'],
      ['СЕВЕРО-ЗАПАДНЫЙ РЕГИОН','Северо-Западный регион'],
      ['СЗФО','Северо-Западный регион'],
      ['СИБИРСКИЙ РЕГИОН','Сибирский регион'],
      ['УРАЛЬСКИЙ РЕГИОН','Уральский регион'],
      ['УРАЛ','Уральский регион'],
      ['ЦЕНТРАЛЬНО-ЧЕРНОЗЕМНЫЙ РЕГИОН','Центрально-Черноземный регион'],
      ['ЦЧР','Центрально-Черноземный регион'],
      ['ЦЕНТРАЛЬНЫЙ РЕГИОН','Центральный регион'],
      ['ЮЖНЫЙ РЕГИОН','Южный регион'],
      ['ЮФО','Южный регион'],
      ['УПРАВЛЕНИЕ РЕГИОНАЛЬНОГО СБЫТА','Не определено'],
      ['УПРАВЛЕНИЕ ТЕНДЕРНЫХ ПРОДАЖ','Не определено'],
      ['НЕ ОПРЕДЕЛЕНО','Не определено']
    ];
    const canonRegion = s => {
      const t = String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
      const hit = REGION_ALIASES.find(a => a[0] === t);
      return hit ? hit[1] : '';
    };
    const REGION_MAP = {
      'РС': {
        'ЦЕНТРАЛЬНЫЙ РЕГИОН РЦ':            'Центральный регион',
        'ЦЕНТРАЛЬНЫЙ РЕГИОН':               'Центральный регион',
        'МОСКОВСКИЙ РЕГИОН РЦ':             'Московский регион',
        'МОСКОВСКИЙ РЕГИОН':                'Московский регион',
        'ПОВОЛЖСКИЙ РЕГИОН РЦ':             'Поволжский регион',
        'ПОВОЛЖСКИЙ РЕГИОН':                'Поволжский регион',
        'РЕГИОН СРЕДНЯЯ ВОЛГА РЦ':          'Регион Средняя Волга',
        'РЕГИОН СРЕДНЯЯ ВОЛГА':             'Регион Средняя Волга',
        'РЕГИОН СРЕДНЯЯ ВОЛГА РЦП':         'Регион Средняя Волга',
        'СРЕДНЯЯ ВОЛГА РЦ':                 'Регион Средняя Волга',
        'СРЕДНЯЯ ВОЛГА':                    'Регион Средняя Волга',
        'НИЖЕГОРОДСКИЙ РЕГИОН РЦ':          'Нижегородский регион',
        'НИЖЕГОРОДСКИЙ РЕГИОН':             'Нижегородский регион',
        'НИЖЕГОРОДСКИЙ РЦП':                'Нижегородский регион',
        'РЕГИОН ВЕРХНЯЯ ВОЛГА РЦ':          'Регион Верхняя Волга',
        'РЕГИОН ВЕРХНЯЯ ВОЛГА РЦП':         'Регион Верхняя Волга',
        'РЕГИОН ВЕРХНЯЯ ВОЛГА':             'Регион Верхняя Волга',
        'ВЕРХНЯЯ ВОЛГА РЦ':                 'Регион Верхняя Волга',
        'ВЕРХНЯЯ ВОЛГА':                    'Регион Верхняя Волга',
        'СЕВЕРО-ЗАПАДНЫЙ РЕГИОН РЦ':        'Северо-Западный регион',
        'СЕВЕРО-ЗАПАДНЫЙ РЕГИОН':           'Северо-Западный регион',
        'СЗФО РЦ':                          'Северо-Западный регион',
        'СЗФО':                             'Северо-Западный регион',
        'СИБИРСКИЙ РЕГИОН РЦ':              'Сибирский регион',
        'СИБИРСКИЙ РЕГИОН':                 'Сибирский регион',
        'УРАЛЬСКИЙ РЕГИОН РЦ':              'Уральский регион',
        'УРАЛЬСКИЙ РЕГИОН':                 'Уральский регион',
        'УРАЛ РЦ':                          'Уральский регион',
        'УРАЛ':                             'Уральский регион',
        'ЦЕНТРАЛЬНО-ЧЕРНОЗЕМНЫЙ РЕГИОН РЦ': 'Центрально-Черноземный регион',
        'ЦЕНТРАЛЬНО-ЧЕРНОЗЕМНЫЙ РЕГИОН':    'Центрально-Черноземный регион',
        'ЦЕНТРАЛЬНО-ЧЕРНОЗЕМНЫЙ РЕГИОНРЦ':  'Центрально-Черноземный регион',
        'ЦЧР РЦ':                           'Центрально-Черноземный регион',
        'ЦЧР':                              'Центрально-Черноземный регион',
        'ЮЖНЫЙ РЕГИОН РЦ':                  'Южный регион',
        'ЮЖНЫЙ РЕГИОН':                     'Южный регион',
        'ЮФО РЦ':                           'Южный регион',
        'ЮФО':                              'Южный регион',
        'СЕВЕРО-ЗАПАДНЫЙ РЦП':              'Северо-Западный регион',
        'МОСКОВСКИЙ РЦП':                   'Московский регион',
        'ПОВОЛЖСКИЙ РЦП':                   'Поволжский регион',
        'РЕГИОН СРЕДНЯЯ ВОЛГА РЦП':         'Регион Средняя Волга',
        'СИБИРСКИЙ РЦП':                    'Сибирский регион',
        'ТУЛЬСКИЙ РЦП':                     'Центрально-Черноземный регион',
        'УРАЛЬСКИЙ РЦП':                    'Уральский регион',
        'ЮЖНЫЙ РЦП':                        'Южный регион',
      },
      'ЭТМ': {
        'ПОВОЛЖЬЕ':                         'Поволжье',
        'СЕВЕРО-ЗАПАД':                     'Северо-Запад',
        'СИБИРЬ':                           'Сибирь',
        'УРАЛ':                             'Урал ЭТМ',
        'ЦЕНТР':                            'Центр',
        'ЮГ':                               'Юг',
      }
    };
    const BRANCHLESS = ['ОТДЕЛ ПРОДАЖ БЕЛАРУСЬ','ОТДЕЛ ПРОДАЖ ВОСТОК','ОТДЕЛ ПРОДАЖ КАЗАХСТАН','ОТДЕЛ ПРОДАЖ СЕВЕР'];

    wb.SheetNames.forEach(sn => {
      const arr = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
      if (!arr.length) return;
      const snUp = sn.toUpperCase();
      let dist = (snUp.includes('РС') || snUp.includes('ФСК')) ? 'РС' : (snUp.includes('ЭТМ') ? 'ЭТМ' : '');
      if (!dist) dist = (state.role === 'kam_rs') ? 'РС' : 'ЭТМ';
      let headerRow = -1, firstIdx = 1;
      for (let i = 0; i < Math.min(arr.length, 10); i++) {
        const r = arr[i] || [];
        let hits = 0, fi = -1;
        for (let k = 0; k < r.length; k++) {
          if (isMonthCell(r[k])) { hits++; if (fi === -1) fi = k; }
        }
        if (hits >= 3) { headerRow = i; firstIdx = Math.max(fi, 1); break; }
      }
      if (headerRow === -1) return;
      // месяцы привязаны к АБСОЛЮТНЫМ индексам колонок: каждый столбец данных
      // читается со своей ячейкой шапки — сдвиг «шапка ↔ данные» невозможен
      const colLabels = (arr[headerRow] || []).map(c => ({ m: monOf(c), y: yearOf(c) }));
      for (let k = 0; k < colLabels.length; k++) {          // дырки между месяцами закрываем по соседям
        if (colLabels[k].m) continue;
        const prev = colLabels[k - 1], next = colLabels[k + 1];
        if (!prev || !prev.m || !next || !next.m) continue;
        if (next.y * 12 + next.m - (prev.y * 12 + prev.m) === 2)
          colLabels[k] = { m: prev.m === 12 ? 1 : prev.m + 1, y: prev.m === 12 ? prev.y + 1 : prev.y };
      }
      const months = [];
      for (let k = firstIdx; k < colLabels.length; k++) if (colLabels[k].m) months.push({ m: colLabels[k].m, y: colLabels[k].y, col: k });
      const map = REGION_MAP[dist] || {};
const etmRegion = up => {
  if (up.includes('СЕВЕРО-ЗАПАД') || up.includes('СЗФО')) return 'Северо-Запад';
  if (up.includes('ПОВОЛЖ')) return 'Поволжье';
  if (up.includes('СИБИР')) return 'Сибирь';
  if (up.includes('УРАЛ')) return 'Урал ЭТМ';
  if (up.includes('ЦЕНТР') || up.includes('ЦФО')) return 'Центр';
  if (up.includes('ЮГ') || up.includes('ЮФО')) return 'Юг';
  return '';
};

      const norm = s => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');
      const keywordRegion = nm => {
        const up = norm(nm);
        if (up.includes('ЦФО')) return 'Центральный регион';
        if (up.includes('ЮФО')) return 'Южный регион';
        return '';
      };
      const num = c => {
        const s = String(c === null || c === undefined ? '' : c).trim().replace(/\s/g, '').replace(',', '.');
        if (!s) return 0;
        const n = Number(s);
        return isNaN(n) ? 0 : n;
      };
      const hasValues = r => r.slice(firstIdx).some(c => String(c).trim() !== '' && num(c) !== 0);
      // «Киров/Набережные Челны → Средняя Волга» только когда у отдела нет шапки региона;
      // при наличии шапки регион берётся из файла (иначе Поволжский терял Киров и Челны,
      // а «Регион Средняя Волга» раздувался — должно быть 56 873,59)
      const regFor = (nm, region) => {
        if (soDeptIsFree(nm) || BRANCHLESS.includes(norm(nm))) return SO_FREE_REGION;
        if (dist === 'РС' && !region) {
          const up = norm(nm);
          if (up.includes('КИРОВ') || up.includes('НАБЕРЕЖНЫЕ')) return 'Регион Средняя Волга';
          if (up.includes('ТОЛЕДО')) return 'Нижегородский регион';
          if (/САМАРА[-_ ]?3/.test(up)) return 'Регион Верхняя Волга';
          if (up.includes('ВЕРХНЯЯ ВОЛГА')) return 'Регион Верхняя Волга';
          if (/КАЗАНЬ[-_ ]?2|КИРОВ[-_ ]?2|ЧЕБОКСАРЫ[-_ ]?2/.test(up)) return 'Регион Средняя Волга';
        }
        if (dist === 'ЭТМ') {
  if (region) return region;          // регион из шапки файла — приоритет
  return etmRegion(norm(nm)) || 'Не определено';  // «Отдел продаж Сибирь» и т.п.
}
return keywordRegion(nm) || region || regionOf(nm, dist) || '';
      };
      const isSumName = nm => /^(итог|всего|общий\s+итог|итого\b)/i.test(String(nm).trim());
      // служебные строки-группировки: их суммы НЕ импортируются (они дублируют суммы
      // отделов ниже), сама строка «Управление…» остаётся маркером свободной зоны
      const isSkipRow = nm => {
        const n = norm(nm);
        return n === 'УПРАВЛЕНИЕ РЕГИОНАЛЬНОГО СБЫТА' || n === 'НЕ ОПРЕДЕЛЕНО' || n === 'НЕОПРЕДЕЛЕНО';
      };
      const isTwoCol = firstIdx >= 2;
      let curRegion = '';
      let pending = [];
      const rcTotals = new Map();        // помесячные итоги строк регионов (для «Без отдела»)
      const flush = region => {
        pending.forEach(p => {
          if (isSkipRow(p.name)) return;
          const reg = regFor(p.name, region);
          months.forEach(mm => {
            const val = num(p.r[mm.col]);
            if (val) rows.push({ distributor: dist, region: reg, department: p.name, year: mm.y, month: mm.m, amount: val });
          });
        });
        pending = [];
      };
      for (let i = headerRow + 1; i < arr.length; i++) {
        const r = arr[i] || [];
        if (isTwoCol) {
          const regCell = String(r[0] || '').trim();
          const dept = String(r[firstIdx - 1] || '').trim();
          if (regCell) curRegion = map[norm(regCell)] || (dist === 'ЭТМ' ? etmRegion(norm(regCell)) : canonRegion(regCell)) || '';
          if (!dept) continue;
          if (!hasValues(r)) continue;
          if (isSkipRow(dept)) continue;
          const reg = regFor(dept, curRegion);
          months.forEach(mm => {
            const val = num(r[mm.col]);
            if (val) rows.push({ distributor: dist, region: reg, department: dept, year: mm.y, month: mm.m, amount: val });
          });
          continue;
        }
        const name = String(r[0] || '').trim();
        if (!name) continue;
        const regHit = map[norm(name)];
        const isRc  = /рц$/i.test(name) && !/управлен/i.test(name);
        const hasV  = hasValues(r);
        if (/управлен/i.test(name)) {
          if (pending.length) flush('');
          curRegion = SO_FREE_REGION;
          if (isSkipRow(name)) continue;   // «Управление РС» — только маркер зоны, без сумм
        } else if (regHit || isRc) {
          let oldLayout = false;
          if (pending.length && hasV) {
            const regVals = months.map(mm => num(r[mm.col]));
            const pendSum = months.map(mm => pending.reduce((s, p) => s + num(p.r[mm.col]), 0));
            oldLayout = regVals.some((v, j) => Math.abs(v) > 0.01) &&
              regVals.every((v, j) => Math.abs(v) <= 0.01 || Math.abs(pendSum[j] - v) <= Math.max(1, Math.abs(v) * 0.01));
          }
          if (oldLayout) flush(regHit);
          else { flush(''); curRegion = regHit || ''; }
          if (regHit) for (const mm of months) {          // запоминаем итог строки региона
            const v = num(r[mm.col]);
            if (v) { const key = regHit + '|' + mm.y + '-' + mm.m; rcTotals.set(key, (rcTotals.get(key) || 0) + v); }
          }
          continue;
        }
        if (isSumName(name)) continue;
        if (!hasV) continue;
        if (isSkipRow(name)) continue;     // «Не определено» и т.п. — не импортируются
        if (curRegion) {
          const reg = regFor(name, curRegion);
          months.forEach(mm => {
            const val = num(r[mm.col]);
            if (val) rows.push({ distributor: dist, region: reg, department: name, year: mm.y, month: mm.m, amount: val });
          });
        } else if (!isSkipRow(name)) {
          pending.push({ name, r });
        }
      }
      if (pending.length) flush('');
      // разница между итогом строки региона и суммой отделов → строка «Без отдела»
      // (только РС, только положительная разница; для ЭТМ итоговых строк нет)
      if (dist === 'РС') {
        const deptSum = new Map();
        for (const row of rows) if (row.distributor === dist) {
          const k2 = row.region + '|' + row.year + '-' + row.month;
          deptSum.set(k2, (deptSum.get(k2) || 0) + row.amount);
        }
        for (const [key, total] of rcTotals) {
          const diff = Math.round((total - (deptSum.get(key) || 0)) * 100) / 100;
          if (diff > 0.01) {
            const parts = key.split('|');
            const ys = parts[1].split('-');
            rows.push({ distributor: dist, region: parts[0], department: 'Без отдела', year: Number(ys[0]), month: Number(ys[1]), amount: diff });
          }
        }
      }
    });

    // защита от дублей в файле: одинаковые дистрибьютор+регион+отдел+месяц+сумма —
    // вторая копия пропускается (повторные строки отделов в шаблоне задваивали суммы)
    const seenRow = new Set();
    for (let i = rows.length - 1; i >= 0; i--) {
      const rw = rows[i];
      const k = rw.distributor + '|' + rw.region + '|' + rw.department + '|' + rw.year + '|' + rw.month + '|' + rw.amount;
      if (seenRow.has(k)) rows.splice(i, 1); else seenRow.add(k);
    }
    if (!rows.length) throw new Error('Данные не найдены: нужна шапка с месяцами («июнь 2024», «Jan22», «01/2019»…) и строки отделов');
    if (!(await uiConfirm('Импорт ЗАМЕНИТ все существующие данные по дистрибьюторам из файла (' + [...new Set(rows.map(x => x.distributor))].join(', ') + '). Продолжить?'))) { event.target.value = ''; return; }
    const r = await apiPost({ action: 'sellout.import', token: state.token, rows });
    if (!r.ok) throw new Error(r.error || 'Ошибка импорта');
    uiAlert('✅ Данные заменены: удалено старых строк — ' + (r.deleted ?? 0) + ', добавлено новых — ' + (r.imported ?? 0));
    await loadSellout(true);
  } catch (e) { uiAlert('Ошибка импорта: ' + e.message); }
  event.target.value = '';
}

