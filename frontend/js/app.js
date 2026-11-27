// Workbench: domain grid <-> role list, then hand off to workshop.html.
// Also handles the auth state of the left panel.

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
      loggedOut.hidden = true;
      loggedIn.hidden = false;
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

signoutBtn.addEventListener('click', () => {
  localStorage.removeItem('resumeup_token');
  localStorage.removeItem('resumeup_username');
  location.reload();
});

renderDomains();
initAuth();
