// 简历导出工具：Save as PDF / Word（下载到本地，A4 自适应）

function getResumeEl() {
  return document.getElementById('resume-preview');
}

function escapeHtml(s) {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function extractResumeData(el) {
  const name = (el.querySelector('.rp-name') || {}).textContent || '';
  const contact = (el.querySelector('.rp-contact') || {}).textContent || '';
  const sections = [];
  el.querySelectorAll('.rp-section').forEach(sec => {
    const title = (sec.querySelector('.rp-title') || {}).textContent || '';
    const items = Array.from(sec.querySelectorAll('.rp-item')).map(it => it.textContent || '').filter(Boolean);
    sections.push({ title, items });
  });
  return { name, contact, sections };
}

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

// 临时缩放简历字体（让内容刚好放进一页 A4）
function setResumeFontScale(scale) {
  const id = 'resume-font-scale';
  let s = document.getElementById(id);
  if (!s) { s = document.createElement('style'); s.id = id; document.head.appendChild(s); }
  const px = (v) => Math.max(1, Math.round(v * scale)) + 'px';
  s.textContent = `
    #resume-preview .rp-name { font-size: ${px(26)} !important; }
    #resume-preview .rp-contact { font-size: ${px(13)} !important; margin-bottom: ${px(20)} !important; }
    #resume-preview .rp-section { margin-bottom: ${px(16)} !important; }
    #resume-preview .rp-title { font-size: ${px(13)} !important; padding-bottom: ${px(4)} !important; margin-bottom: ${px(8)} !important; }
    #resume-preview .rp-item { font-size: ${px(14)} !important; margin-bottom: ${px(5)} !important; }
  `;
}

async function saveAsPDF() {
  const el = getResumeEl();
  if (!el) { alert('No resume to save.'); return; }
  try {
    await ensurePDFLibs();
    const A4_RATIO = 297 / 210;
    const { jsPDF } = window.jspdf;

    // 逐步缩小字体，直到内容能放进一页（保比例，不上下压缩）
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
    if (h > ph) { const s = ph / h; w = pw * s; h = ph; } // 兜底：整体等比缩小，绝不拉伸
    pdf.addImage(img, 'PNG', (pw - w) / 2, 0, w, h);
    pdf.save('resume.pdf');
  } catch (e) {
    alert('PDF export failed: ' + e.message);
  } finally {
    setResumeFontScale(1.0); // 还原字体
  }
}

function saveAsWord() {
  const el = getResumeEl();
  if (!el) { alert('No resume to save.'); return; }
  const d = extractResumeData(el);
  const sections = d.sections.map(s => `
    <div class="section">
      <div class="title">${escapeHtml(s.title)}</div>
      ${s.items.map(it => `<div class="item">• ${escapeHtml(it)}</div>`).join('')}
    </div>`).join('');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 20mm 18mm; }
    html, body { margin: 0; padding: 0; }
    body { font-family: Calibri, Arial, 'Microsoft YaHei', sans-serif; font-size: 11pt; color: #1F1F1F; line-height: 1.3; }
    .name { font-size: 18pt; font-weight: bold; text-align: center; }
    .contact { text-align: center; font-size: 10pt; color: #666; margin: 2pt 0 14pt; }
    .section { margin-bottom: 10pt; }
    .title { font-size: 11pt; font-weight: bold; text-transform: uppercase; border-bottom: 1pt solid #1F1F1F; padding-bottom: 2pt; margin-bottom: 5pt; }
    .item { font-size: 10.5pt; margin-bottom: 3pt; }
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
