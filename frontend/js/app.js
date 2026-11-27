// Workbench: domain grid <-> role list, then hand off to workshop.html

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

renderDomains();
