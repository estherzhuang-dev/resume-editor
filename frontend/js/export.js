// 简历渲染 + 导出工具。格式固定在这里（渲染层），模型只给结构化 JSON。

function getResumeEl() {
  return document.getElementById('resume-preview');
}

function escapeHtml(s) {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ---------- 渲染层 ----------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDate(ym) {
  if (!ym) return '';
  if (ym === 'Present') return 'Present';
  const parts = String(ym).split('-');
  if (parts.length < 2) return String(ym);
  const mi = parseInt(parts[1], 10) - 1;
  if (mi < 0 || mi > 11) return String(ym);
  return MONTHS[mi] + ' ' + parts[0];
}

// 版头：只从用户资料字段读取，模板写死
function renderHeader(profile) {
  const p = profile || {};
  const name = (p.name || '').trim();
  const city = (p.city || '').trim();
  const phone = (p.phone || '').trim() || '+86 13xxxxxxxxx';
  const email = (p.email || '').trim() || 'yourname@example.com';
  const linkedin = (p.linkedin || '').trim();
  const parts = [city, phone, email, linkedin].filter(Boolean);
  const nameHTML = name ? `<div class="rp-name">${escapeHtml(name)}</div>` : '';
  const contactHTML = parts.length ? `<div class="rp-contact">${escapeHtml(parts.join(' | '))}</div>` : '';
  return nameHTML + contactHTML;
}

function dateRange(item, heading) {
  const s = fmtDate(item.start);
  const e = fmtDate(item.end);
  if (!s && !e) return '';
  let range = [s, e].filter(Boolean).join(' – ');
  if (heading === 'EDUCATION' && e && e !== 'Present') range += ' (Expected)';
  return range;
}

function renderResumeHTML(data, profile) {
  const sections = (data && data.sections) || [];
  const body = sections.map(s => {
    const items = (s.items || []).map(it => `
      <div class="rp-entry">
        <div class="rp-entry-head">
          <span class="rp-org">${escapeHtml(it.org || '')}</span>
          <span class="rp-dates">${escapeHtml(dateRange(it, s.heading))}</span>
        </div>
        ${it.role ? `<div class="rp-role">${escapeHtml(it.role)}</div>` : ''}
        <ul class="rp-bullets">${(it.bullets || []).map(b => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
      </div>`).join('');
    return `<div class="rp-section"><div class="rp-heading">${escapeHtml(s.heading)}</div>${items}</div>`;
  }).join('');
  return `<div class="resume-preview" id="resume-preview">${renderHeader(profile)}${body}</div>`;
}

function extractResumeData(el) {
  const name = (el.querySelector('.rp-name') || {}).textContent || '';
  const contact = (el.querySelector('.rp-contact') || {}).textContent || '';
  const sections = [];
  el.querySelectorAll('.rp-section').forEach(sec => {
    const heading = (sec.querySelector('.rp-heading') || {}).textContent || '';
    const entries = [];
    sec.querySelectorAll('.rp-entry').forEach(entry => {
      entries.push({
        org: (entry.querySelector('.rp-org') || {}).textContent || '',
        dates: (entry.querySelector('.rp-dates') || {}).textContent || '',
        role: (entry.querySelector('.rp-role') || {}).textContent || '',
        bullets: Array.from(entry.querySelectorAll('.rp-bullets li')).map(li => li.textContent || ''),
      });
    });
    sections.push({ heading, entries });
  });
  return { name, contact, sections };
}

// ---------- 导出 ----------

function downloadFile(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}

async function ensurePDFLibs() {
  if (!window.jspdf) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  if (!window.html2canvas) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
}

function setResumeFontScale(scale) {
  const id = 'resume-font-scale';
  let s = document.getElementById(id);
  if (!s) { s = document.createElement('style'); s.id = id; document.head.appendChild(s); }
  const px = (v) => Math.max(1, Math.round(v * scale)) + 'px';
  s.textContent = `
    #resume-preview .rp-name { font-size: ${px(26)} !important; }
    #resume-preview .rp-contact { font-size: ${px(12)} !important; margin-bottom: ${px(16)} !important; }
    #resume-preview .rp-section { margin-bottom: ${px(12)} !important; }
    #resume-preview .rp-heading { font-size: ${px(13)} !important; padding-bottom: ${px(3)} !important; margin-bottom: ${px(6)} !important; }
    #resume-preview .rp-org { font-size: ${px(13)} !important; }
    #resume-preview .rp-dates { font-size: ${px(12)} !important; }
    #resume-preview .rp-role { font-size: ${px(12)} !important; }
    #resume-preview .rp-bullets li { font-size: ${px(12)} !important; margin-bottom: ${px(3)} !important; }
  `;
}

async function saveAsPDF() {
  const el = getResumeEl();
  if (!el) { alert('No resume to save.'); return; }
  try {
    await ensurePDFLibs();
    const A4_RATIO = 297 / 210;
    const { jsPDF } = window.jspdf;
    let scale = 1.0;
    let canvas = null;
    for (let i = 0; i < 15; i++) {
      setResumeFontScale(scale);
      canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff' });
      const ratio = canvas.height / canvas.width;
      if (ratio <= A4_RATIO || scale <= 0.6) break;
      scale -= 0.03;
    }
    const img = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const ratio = canvas.height / canvas.width;
    let w = pw, h = pw * ratio;
    if (h > ph) { const s = ph / h; w = pw * s; h = ph; }
    pdf.addImage(img, 'PNG', (pw - w) / 2, 0, w, h);
    pdf.save('resume.pdf');
  } catch (e) {
    alert('PDF export failed: ' + e.message);
  } finally {
    setResumeFontScale(1.0);
  }
}

function saveAsWord() {
  const el = getResumeEl();
  if (!el) { alert('No resume to save.'); return; }
  const d = extractResumeData(el);
  const sections = d.sections.map(s => `
    <div class="section">
      <div class="title">${escapeHtml(s.heading)}</div>
      ${s.entries.map(en => `
        <table style="width:100%; border-collapse:collapse; margin-top:6pt;">
          <tr>
            <td style="text-align:left; font-weight:bold; font-size:11pt; padding:0;">${escapeHtml(en.org)}</td>
            <td style="text-align:right; font-size:10pt; padding:0;">${escapeHtml(en.dates)}</td>
          </tr>
        </table>
        ${en.role ? `<div class="role">${escapeHtml(en.role)}</div>` : ''}
        ${en.bullets.map(b => `<div class="item">• ${escapeHtml(b)}</div>`).join('')}
      `).join('')}
    </div>`).join('');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 20mm 18mm; }
    html, body { margin: 0; padding: 0; }
    body { font-family: Calibri, Arial, 'Microsoft YaHei', sans-serif; font-size: 11pt; color: #1F1F1F; line-height: 1.3; }
    .name { font-size: 20pt; font-weight: bold; text-align: center; }
    .contact { text-align: center; font-size: 9pt; color: #666; margin: 2pt 0 14pt; }
    .section { margin-bottom: 9pt; }
    .title { font-size: 11pt; font-weight: bold; text-transform: uppercase; border-bottom: 1pt solid #1F1F1F; padding-bottom: 2pt; margin-bottom: 4pt; }
    .role { font-style: italic; color: #666; font-size: 10pt; margin-top: 1pt; }
    .item { font-size: 10.5pt; margin: 2pt 0 3pt 8pt; }
  </style></head><body>
    ${d.name ? `<div class="name">${escapeHtml(d.name)}</div>` : ''}
    ${d.contact ? `<div class="contact">${escapeHtml(d.contact)}</div>` : ''}
    ${sections}
  </body></html>`;
  downloadFile(html, 'resume.doc', 'application/msword');
}

function saveMenuHTML() {
  return `
    <div class="save-menu">
      <button class="btn save-menu__toggle">Save ▾</button>
      <div class="save-menu__options" hidden>
        <button class="save-menu__option" data-save="pdf">Save as PDF</button>
        <button class="save-menu__option" data-save="word">Save as Word (.doc)</button>
      </div>
    </div>`;
}

function bindSaveMenu(container) {
  const menu = container.querySelector('.save-menu');
  if (!menu) return;
  const toggle = menu.querySelector('.save-menu__toggle');
  const options = menu.querySelector('.save-menu__options');
  toggle.addEventListener('click', (e) => { e.stopPropagation(); options.hidden = !options.hidden; });
  document.addEventListener('click', () => { options.hidden = true; });
  options.querySelectorAll('[data-save]').forEach(btn => {
    btn.addEventListener('click', () => {
      options.hidden = true;
      if (btn.dataset.save === 'pdf') saveAsPDF();
      else saveAsWord();
    });
  });
}
