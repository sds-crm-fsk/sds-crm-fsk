/* ================= ОБЩИЕ ФУНКЦИИ ГРАФИКОВ (используются в карточках РП) ================= */
  function parseSum(str) { return parseFloat(String(str).replace(/\s/g,'').replace(',','.')); }
function formatMln(val) { return (val / 1000000).toLocaleString('ru-RU', { maximumFractionDigits:1 }) + ' млн ₽'; }
function formatShortMln(val) { return (val / 1000000).toLocaleString('ru-RU', { maximumFractionDigits:1 }) + ' млн'; }
function renderBarChart(container, data) {
  if (!container) return;
  const W = 900, H = 320, pad = { l:70, r:20, t:34, b:40 };
  const innerW = W - pad.l - pad.r, innerH = H - pad.t - pad.b;
  const allVals = [...data.y2025, ...data.y2026, ...data.y2027];
  const max = Math.max(...allVals) * 1.1 || 1;
  const groupW = innerW / data.labels.length;
  const barW = groupW * 0.2, gap = groupW * 0.05;
  const colors = ['#94a3b8','#0070C0','#10b981'];
  const series = [data.y2025, data.y2026, data.y2027];
  const legendNames = ['2025', '2026', 'План 2027'];
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" style="display:block;max-width:100%;height:auto;">`;
  let lx = W - pad.r;
  for (let s = legendNames.length - 1; s >= 0; s--) {
    lx -= (legendNames[s].length * 7 + 16);
    svg += `<rect x="${lx}" y="10" width="10" height="10" rx="2" fill="${colors[s]}"/>`;
    svg += `<text x="${lx + 13}" y="19" font-size="11" fill="#475569" font-weight="600">${legendNames[s]}</text>`;
    lx -= 14;
  }
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (innerH * i) / 4;
    const val = max - (max * i) / 4;
    svg += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="4"/>`;
    svg += `<text x="${pad.l - 10}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${formatShortMln(val)}</text>`;
  }
  data.labels.forEach((label, i) => {
    const groupX = pad.l + i * groupW;
    const startX = groupX + (groupW - (3 * barW + 2 * gap)) / 2;
    series.forEach((arr, sIdx) => {
      const val = arr[i];
      const barH = (val / max) * innerH;
      const x = startX + sIdx * (barW + gap);
      const y = pad.t + innerH - barH;
      svg += `<rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="3" fill="${colors[sIdx]}"><title>${legendNames[sIdx]} · ${label}: ${Math.round(val).toLocaleString('ru-RU')} ₽</title></rect>`;
      if (val > 0) svg += `<text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="9" font-weight="600" fill="${colors[sIdx]}" paint-order="stroke" stroke="#ffffff" stroke-width="2">${(val / 1000000).toLocaleString('ru-RU', { maximumFractionDigits:1 })}</text>`;
    });
    svg += `<text x="${groupX + groupW / 2}" y="${H - 15}" text-anchor="middle" font-size="12" fill="#475569" font-weight="500">${label}</text>`;
  });
  svg += `<line x1="${pad.l}" y1="${pad.t + innerH}" x2="${W - pad.r}" y2="${pad.t + innerH}" stroke="#cbd5e1"/></svg>`;
  container.innerHTML = svg;
}
function renderLineChart(container, data) {
  if (!container) return;
  const W = 900, H = 320, pad = { l:70, r:30, t:38, b:40 };
  const innerW = W - pad.l - pad.r, innerH = H - pad.t - pad.b;
  const allVals = [...data.y2025, ...data.y2026, ...data.y2027];
  const max = Math.max(...allVals) * 1.1 || 1;
  const stepX = innerW / (data.labels.length - 1);
  const getX = i => pad.l + i * stepX;
  const getY = v => pad.t + innerH - (v / max) * innerH;
  const legendNames = ['2025', '2026', 'План 2027'];
  const legendColors = ['#94a3b8', '#0070C0', '#10b981'];
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet" style="display:block;max-width:100%;height:auto;">`;
  let lx = W - pad.r;
  for (let s = legendNames.length - 1; s >= 0; s--) {
    lx -= (legendNames[s].length * 7 + 16);
    svg += `<rect x="${lx}" y="10" width="10" height="10" rx="2" fill="${legendColors[s]}"/>`;
    svg += `<text x="${lx + 13}" y="19" font-size="11" fill="#475569" font-weight="600">${legendNames[s]}</text>`;
    lx -= 14;
  }
  for (let i = 0; i <= 4; i++) {
    const y = pad.t + (innerH * i) / 4;
    const val = max - (max * i) / 4;
    svg += `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="4"/>`;
    svg += `<text x="${pad.l - 10}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${formatShortMln(val)}</text>`;
  }
  for (let i = 0; i < data.labels.length; i++) {
    svg += `<text x="${getX(i)}" y="${H - 15}" text-anchor="middle" font-size="12" fill="#475569" font-weight="500">${data.labels[i]}</text>`;
  }
  let area = getX(0) + ',' + (pad.t + innerH) + ' ';
  for (let i = 0; i < data.y2027.length; i++) area += getX(i) + ',' + getY(data.y2027[i]) + ' ';
  area += getX(data.labels.length - 1) + ',' + (pad.t + innerH);
  svg += `<polygon points="${area}" fill="rgba(16,185,129,0.1)"/>`;
  const series = [
    { data:data.y2025, color:'#94a3b8', name:'2025' },
    { data:data.y2026, color:'#0070C0', name:'2026' },
    { data:data.y2027, color:'#10b981', name:'План 2027' }
  ];
  series.forEach(sObj => {
    let pts = '';
    for (let i = 0; i < sObj.data.length; i++) pts += getX(i) + ',' + getY(sObj.data[i]) + ' ';
    svg += `<polyline points="${pts.trim()}" fill="none" stroke="${sObj.color}" stroke-width="3" stroke-linejoin="round"/>`;
    for (let i = 0; i < sObj.data.length; i++) {
      svg += `<circle cx="${getX(i)}" cy="${getY(sObj.data[i])}" r="5" fill="#fff" stroke="${sObj.color}" stroke-width="2"><title>${sObj.name} · ${data.labels[i]}: ${Math.round(sObj.data[i]).toLocaleString('ru-RU')} ₽</title></circle>`;
      if (sObj.data[i] > 0) svg += `<text x="${getX(i)}" y="${getY(sObj.data[i]) - 11}" text-anchor="middle" font-size="9" font-weight="600" fill="${sObj.color}" paint-order="stroke" stroke="#ffffff" stroke-width="3">${(sObj.data[i] / 1000000).toLocaleString('ru-RU', { maximumFractionDigits:1 })}</text>`;
    }
  });
  svg += '</svg>';
  container.innerHTML = svg;
}

