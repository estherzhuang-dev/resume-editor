// Workbench: domain grid <-> role list, then hand off to workshop.html.
// Also handles the auth state + dashboard (stats / history / applied).

const API_BASE = location.protocol === 'file:' ? 'http://localhost:8000' : '';

const domainGrid = document.getElementById('domain-grid');
const roleGrid = document.getElementById('role-grid');
const viewDomains = document.getElementById('view-domains');
const viewRoles = document.getElementById('view-roles');
const rolesTitle = document.getElementById('roles-title');
const backLink = document.getElementById('back-link');

function renderDomains() {
  domainGrid.innerHTML = DOMAINS.map(d => `
    <button class="domain-card" data-domain="${d.id}">
      <div class="domain-card__label">${d.label}</div>
      <div class="domain-card__count">${d.count} role${d.count === 1 ? '' : 's'}</div>
    </button>
  `).join('');
}

function renderRoles(domain) {
  const jobs = JOBS.filter(j => j.domain === domain);
  const d = DOMAINS.find(x => x.id === domain);
  rolesTitle.textContent = `${d.label} · Roles`;
  roleGrid.innerHTML = jobs.map(j => `
    <button class="role-card" data-id="${j.id}">
      <div class="role-card__title">${j.title}</div>
      <div class="role-card__function">${j.function}</div>
      <div class="role-card__meta">
        <span>Difficulty ${'●'.repeat(j.difficulty)}${'○'.repeat(5 - j.difficulty)}</span>
        <span>Competition ${'●'.repeat(j.competition)}${'○'.repeat(5 - j.competition)}</span>
      </div>
    </button>
  `).join('');
}

function showRoles(domain) {
  renderRoles(domain);
  viewDomains.hidden = true;
  viewRoles.hidden = false;
}

function showDomains() {
  viewRoles.hidden = true;
  viewDomains.hidden = false;
}

domainGrid.addEventListener('click', e => {
  const card = e.target.closest('.domain-card');
  if (card) showRoles(card.dataset.domain);
});

roleGrid.addEventListener('click', e => {
  const card = e.target.closest('.role-card');
  if (card) location.href = `workshop.html?role=${encodeURIComponent(card.dataset.id)}`;
});

backLink.addEventListener('click', showDomains);

/* ---------- auth state ---------- */
const loggedOut = document.getElementById('panel-logged-out');
const loggedIn = document.getElementById('panel-logged-in');
const signoutBtn = document.getElementById('signout-btn');

async function initAuth() {
  const token = localStorage.getItem('resumeup_token');
  if (!token) { loggedOut.hidden = false; loggedIn.hidden = true; return; }
  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      headers: { 'Authorization': `Bearer ${token}` },
    });
    if (res.ok) {
      const user = await res.json();
      document.getElementById('panel-username').textContent = user.username;
      document.getElementById('panel-avatar').textContent = (user.username[0] || '?').toUpperCase();
      const adminLink = document.getElementById('admin-link');
      if (adminLink) adminLink.style.display = (user.role === 'admin') ? '' : 'none';
      loggedOut.hidden = true;
      loggedIn.hidden = false;
      loadDashboard();
    } else {
      localStorage.removeItem('resumeup_token');
      loggedOut.hidden = false;
      loggedIn.hidden = true;
    }
  } catch (e) {
    loggedOut.hidden = false;
    loggedIn.hidden = true;
  }
}

/* ---------- dashboard: stats / history / applied ---------- */
async function loadDashboard() {
  const token = localStorage.getItem('resumeup_token');
  const headers = { 'Authorization': `Bearer ${token}` };
  try {
    const [stats, resumes, apps] = await Promise.all([
      fetch(`${API_BASE}/api/stats`, { headers }).then(r => r.ok ? r.json() : { resumes: 0, applied: 0 }),
      fetch(`${API_BASE}/api/resumes`, { headers }).then(r => r.ok ? r.json() : []),
      fetch(`${API_BASE}/api/applications`, { headers }).then(r => r.ok ? r.json() : []),
    ]);
    document.getElementById('stat-resumes').textContent = stats.resumes;
    document.getElementById('stat-applied').textContent = stats.applied;
    renderHistory(resumes);
    renderApplied(apps);
  } catch (e) { /* backend unreachable */ }
}

function renderHistory(resumes) {
  const el = document.getElementById('history-list');
  if (!resumes.length) {
    el.innerHTML = '<div class="history-empty">No saved resumes yet.</div>';
    return;
  }
  el.innerHTML = resumes.map(r => `
    <div class="history-item" onclick="location.href='view.html?id=${r.id}'">
      <div class="history-item__title">${r.title}</div>
      <div class="history-item__meta">${r.job_title || 'Manual JD'} · ${(r.created_at || '').slice(0, 10)}</div>
    </div>`).join('');
}

function renderApplied(apps) {
  const el = document.getElementById('applied-list');
  if (!apps.length) {
    el.innerHTML = '<div class="history-empty">No applications yet.</div>';
    return;
  }
  el.innerHTML = apps.map(a => `
    <div class="history-item" data-job-id="${a.job_id || ''}">
      <div class="history-item__title">${a.job_title || 'Manual JD'}</div>
      <div class="history-item__meta">Applied ${(a.applied_at || '').slice(0, 10)} · Click to view JD</div>
    </div>`).join('');
  el.querySelectorAll('.history-item[data-job-id]').forEach(card => {
    card.addEventListener('click', () => showJobDetail(card.dataset.jobId));
  });
}

async function showJobDetail(jobCode) {
  if (!jobCode) { alert('This application used a manually uploaded JD — no preset job to show.'); return; }
  try {
    const res = await fetch(`${API_BASE}/api/jobs/${encodeURIComponent(jobCode)}`);
    if (!res.ok) throw new Error('not found');
    const j = await res.json();
    document.getElementById('job-modal-title').textContent = j.title || '';
    document.getElementById('job-modal-domain').textContent = `${j.domain || ''}${j.function_family ? ' · ' + j.function_family : ''}`;
    document.getElementById('job-modal-body').innerHTML = `
      ${j.engagement_levels ? `<p><strong>Engagement:</strong> ${j.engagement_levels}</p>` : ''}
      ${j.key_behaviours_top3 ? `<p><strong>Key behaviours:</strong> ${j.key_behaviours_top3}</p>` : ''}
      ${j.key_skills_top3 ? `<p><strong>Key skills:</strong> ${j.key_skills_top3}</p>` : ''}
      ${j.core_deliverables ? `<p><strong>What you'll do:</strong> ${j.core_deliverables}</p>` : ''}
      ${j.jd_signals ? `<p><strong>JD keywords:</strong> ${j.jd_signals}</p>` : ''}
      <p><strong>Difficulty:</strong> ${j.entry_difficulty ?? '-'} / 5 &nbsp;·&nbsp; <strong>Competition:</strong> ${j.competition ?? '-'} / 5</p>
    `;
    document.getElementById('job-modal').classList.add('is-open');
  } catch (e) {
    alert('Could not load job details.');
  }
}

const appliedToggle = document.getElementById('applied-toggle');
const appliedList = document.getElementById('applied-list');
const appliedCard = document.getElementById('stat-applied-card');

function toggleApplied() { appliedList.hidden = !appliedList.hidden; }
appliedToggle.addEventListener('click', toggleApplied);
appliedCard.addEventListener('click', toggleApplied);

signoutBtn.addEventListener('click', () => {
  localStorage.removeItem('resumeup_token');
  localStorage.removeItem('resumeup_username');
  location.reload();
});

const jobModal = document.getElementById('job-modal');
document.getElementById('job-modal-close').addEventListener('click', () => { jobModal.classList.remove('is-open'); });
jobModal.addEventListener('click', (e) => { if (e.target === jobModal) jobModal.classList.remove('is-open'); });

// 用户资料编辑
const profileModal = document.getElementById('profile-modal');
document.getElementById('edit-profile-btn').addEventListener('click', async () => {
  const token = localStorage.getItem('resumeup_token');
  if (!token) return;
  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, { headers: { 'Authorization': `Bearer ${token}` } });
    const u = res.ok ? await res.json() : {};
    document.getElementById('p-name').value = u.name || '';
    document.getElementById('p-city').value = u.city || '';
    document.getElementById('p-phone').value = u.phone || '';
    document.getElementById('p-linkedin').value = u.linkedin || '';
    profileModal.classList.add('is-open');
  } catch (e) { /* ignore */ }
});
document.getElementById('profile-cancel').addEventListener('click', () => { profileModal.classList.remove('is-open'); });
profileModal.addEventListener('click', (e) => { if (e.target === profileModal) profileModal.classList.remove('is-open'); });
document.getElementById('profile-save').addEventListener('click', async () => {
  const token = localStorage.getItem('resumeup_token');
  const body = {
    name: document.getElementById('p-name').value.trim(),
    city: document.getElementById('p-city').value.trim(),
    phone: document.getElementById('p-phone').value.trim(),
    linkedin: document.getElementById('p-linkedin').value.trim(),
  };
  const res = await fetch(`${API_BASE}/api/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    alert('Could not save profile: ' + (e.detail || res.status));
    return;
  }
  profileModal.classList.remove('is-open');
});

renderDomains();
initAuth();
