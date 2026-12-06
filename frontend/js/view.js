// View a saved resume (history item).

const API_BASE = location.protocol === 'file:' ? 'http://localhost:8000' : '';
const id = new URLSearchParams(location.search).get('id');
const token = localStorage.getItem('resumeup_token');
const el = document.getElementById('container');

async function getProfile() {
  if (!token) return {};
  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, { headers: { 'Authorization': `Bearer ${token}` } });
    if (res.ok) return await res.json();
  } catch (e) { /* ignore */ }
  return {};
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
    const profile = await getProfile();
    el.innerHTML = renderResumeHTML(content, profile);
  } catch (e) {
    el.innerHTML = '<p class="muted">Could not load this resume.</p>';
  }
}

load();
bindSaveMenu(document);
