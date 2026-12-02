// 简历导出工具：Save as PDF / Word（下载到用户本地）

function getResumeEl() {
  return document.getElementById('resume-preview');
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

async function saveAsPDF() {
  const el = getResumeEl();
  if (!el) { alert('No resume to save.'); return; }
  try {
    await ensurePDFLibs();
    const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff' });
    const img = canvas.toDataURL('image/png');
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pw = pdf.internal.pageSize.getWidth();
    let ih = pw * canvas.height / canvas.width;
    const ph = pdf.internal.pageSize.getHeight();
    if (ih > ph) ih = ph;
    pdf.addImage(img, 'PNG', 0, 0, pw, ih);
    pdf.save('resume.pdf');
  } catch (e) {
    alert('PDF export failed: ' + e.message);
  }
}

function saveAsWord() {
  const el = getResumeEl();
  if (!el) { alert('No resume to save.'); return; }
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body { font-family: Georgia, 'Times New Roman', serif; font-size: 12pt; color: #1F1F1F; }
    .rp-name { font-size: 22pt; font-weight: bold; text-align: center; }
    .rp-contact { text-align: center; font-size: 11pt; color: #6E6A60; margin-bottom: 16pt; }
    .rp-section { margin-bottom: 12pt; }
    .rp-title { font-size: 12pt; font-weight: bold; text-transform: uppercase; border-bottom: 1pt solid #1F1F1F; padding-bottom: 4pt; margin-bottom: 6pt; }
    .rp-item { font-size: 11pt; margin-bottom: 4pt; padding-left: 10pt; }
  </style></head><body>${el.innerHTML}</body></html>`;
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
