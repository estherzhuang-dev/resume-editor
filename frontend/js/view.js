// View a saved resume (history item).

const API_BASE = location.protocol === 'file:' ? 'http://localhost:8000' : '';
const id = new URLSearchParams(location.search).get('id');
const token = localStorage.getItem('resumeup_token');
const el = document.getElementById('container');

function renderResume(data) {
  const h = data.header || {};
  const sections = data.sections || [];
  const headerHTML = (h.name || h.contact)
    ? `<div class="rp-name">${h.name || ''}</div><div class="rp-contact">${h.contact || ''}</div>`
    : '';
  return `<div class="resume-preview" id="resume-preview">
    ${headerHTML}
    ${sections.map(s => `<div class="rp-section"><div class="rp-title">${s.title}</div>${(s.items || []).map(it => `<div class="rp-item">${it}</div>`).join('')}</div>`).join('')}
  </div>`;
}

async function load() {
  if (!token) {
    el.innerHTML = '<p class="muted">Please sign in to view your resume.</p>';
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/resumes/${id}`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('not found');
    const data = await res.json();
    let content = data.content || {};
    if (content.revised_resume) content = content.revised_resume; // 功能③ 存的是优化结果
    el.innerHTML = renderResume(content);
  } catch (e) {
    el.innerHTML = '<p class="muted">Could not load this resume.</p>';
  }
}

load();
bindSaveMenu(document);
