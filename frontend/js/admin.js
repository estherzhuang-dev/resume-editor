// Admin backend: categories / jobs (JD library) / users / AI records.

const API_BASE = location.protocol === 'file:' ? 'http://localhost:8000' : '';
const token = localStorage.getItem('resumeup_token');
const content = document.getElementById('admin-content');
let currentJobId = null;

const hg = () => ({ 'Authorization': `Bearer ${token}` });
const hd = () => ({ 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' });

async function api(url, opts = {}) {
  const res = await fetch(API_BASE + url, opts);
  if (res.status === 401) {
    content.innerHTML = '<p class="muted">Session expired. <a href="login.html?next=admin.html">Sign in</a></p>';
    throw new Error('unauthorized');
  }
  return res;
}

async function init() {
  if (!token) {
    content.innerHTML = '<p class="muted">Please sign in first. <a href="login.html?next=admin.html">Sign in</a></p>';
    return;
  }
  try {
    const res = await api('/api/auth/me', { headers: hg() });
    const me = await res.json();
    if (me.role !== 'admin') {
      content.innerHTML = '<p class="muted">Access denied — admin only.</p>';
      return;
    }
    document.getElementById('admin-user').textContent = me.username;
    renderCategories();
  } catch (e) { /* handled in api() */ }
}

const VIEWS = { categories: renderCategories, jobs: renderJobs, users: renderUsers, records: renderRecords };
document.querySelectorAll('.admin-nav').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.admin-nav').forEach(x => x.classList.remove('is-active'));
  b.classList.add('is-active');
  VIEWS[b.dataset.view]();
}));

/* ---------- categories ---------- */
async function renderCategories() {
  const res = await api('/api/admin/categories', { headers: hg() });
  const cats = await res.json();
  const domains = cats.filter(c => c.parent_id === null);
  const subs = cats.filter(c => c.parent_id !== null);
  content.innerHTML = `
    <div class="admin-head"><h2>Categories</h2><button class="btn btn--sm" id="add-domain">+ Add domain</button></div>
    ${domains.map(d => `
      <div class="cat-group">
        <div class="cat-group__head">
          <span>${d.name}</span>
          <span class="admin-actions">
            <button class="icon-btn" data-rename="${d.id}" title="Rename">✎</button>
            <button class="icon-btn" data-addsub="${d.id}" title="Add sub-category">+</button>
            <button class="icon-btn" data-del="${d.id}" title="Delete">✕</button>
          </span>
        </div>
        ${subs.filter(s => s.parent_id === d.id).map(s => `
          <div class="cat-sub">
            <span>${s.name} <span class="muted">(${s.job_count})</span></span>
            <span class="admin-actions">
              <button class="icon-btn" data-rename="${s.id}" title="Rename">✎</button>
              <button class="icon-btn" data-del="${s.id}" title="Delete">✕</button>
            </span>
          </div>`).join('')}
      </div>`).join('')}`;

  content.querySelector('#add-domain').onclick = async () => {
    const n = prompt('Domain name:');
    if (!n) return;
    await api('/api/admin/categories', { method: 'POST', headers: hd(), body: JSON.stringify({ name: n }) });
    renderCategories();
  };
  content.querySelectorAll('[data-addsub]').forEach(b => b.onclick = async () => {
    const n = prompt('Sub-category name:');
    if (!n) return;
    await api('/api/admin/categories', { method: 'POST', headers: hd(), body: JSON.stringify({ name: n, parent_id: parseInt(b.dataset.addsub) }) });
    renderCategories();
  });
  content.querySelectorAll('[data-rename]').forEach(b => b.onclick = async () => {
    const n = prompt('New name:');
    if (!n) return;
    await api(`/api/admin/categories/${b.dataset.rename}`, { method: 'PUT', headers: hd(), body: JSON.stringify({ name: n }) });
    renderCategories();
  });
  content.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Delete this category?')) return;
    const r = await api(`/api/admin/categories/${b.dataset.del}`, { method: 'DELETE', headers: hg() });
    if (!r.ok) alert((await r.json()).detail || 'cannot delete');
    renderCategories();
  });
}

/* ---------- jobs ---------- */
async function renderJobs() {
  const res = await api('/api/admin/jobs', { headers: hg() });
  const jobs = await res.json();
  content.innerHTML = `
    <div class="admin-head"><h2>Jobs (JD library)</h2><button class="btn btn--sm" id="add-job">+ Add job</button></div>
    <table class="table"><thead><tr><th>ID</th><th>Title</th><th>Domain</th><th>Function</th><th></th></tr></thead>
    <tbody>${jobs.map(j => `<tr>
      <td class="muted">${j.job_id}</td>
      <td>${j.title}</td>
      <td>${j.domain}</td>
      <td>${j.function_family}</td>
      <td><span class="admin-actions">
        <button class="icon-btn" data-edit="${j.id}" title="Edit">✎</button>
        <button class="icon-btn" data-del="${j.id}" title="Delete">✕</button>
      </span></td>
    </tr>`).join('')}</tbody></table>`;

  content.querySelector('#add-job').onclick = () => openJobModal(null);
  content.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openJobModal(jobs.find(j => j.id == b.dataset.edit)));
  content.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Delete this job?')) return;
    await api(`/api/admin/jobs/${b.dataset.del}`, { method: 'DELETE', headers: hg() });
    renderJobs();
  });
}

function openJobModal(job) {
  currentJobId = job ? job.id : null;
  document.getElementById('modal-title').textContent = job ? 'Edit job' : 'Add job';
  document.getElementById('j-title').value = job ? job.title : '';
  document.getElementById('j-domain').value = job ? job.domain : '';
  document.getElementById('j-function').value = job ? job.function_family : '';
  document.getElementById('j-basejd').value = job ? (job.base_jd || '') : '';
  document.getElementById('job-modal').classList.add('is-open');
}

document.getElementById('job-save').onclick = async () => {
  const payload = {
    title: document.getElementById('j-title').value.trim(),
    domain: document.getElementById('j-domain').value.trim(),
    function_family: document.getElementById('j-function').value.trim(),
    base_jd: document.getElementById('j-basejd').value,
  };
  if (currentJobId) {
    await api(`/api/admin/jobs/${currentJobId}`, { method: 'PUT', headers: hd(), body: JSON.stringify(payload) });
  } else {
    const jobId = prompt('job_id (e.g. FIN-XX-01):');
    if (!jobId) return;
    await api('/api/admin/jobs', { method: 'POST', headers: hd(), body: JSON.stringify({ ...payload, job_id: jobId }) });
  }
  document.getElementById('job-modal').classList.remove('is-open');
  renderJobs();
};
document.getElementById('job-cancel').onclick = () => { document.getElementById('job-modal').classList.remove('is-open'); };

/* ---------- users ---------- */
async function renderUsers() {
  const res = await api('/api/admin/users', { headers: hg() });
  const users = await res.json();
  content.innerHTML = `
    <div class="admin-head"><h2>Users</h2></div>
    <table class="table"><thead><tr><th>ID</th><th>Username</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
    <tbody>${users.map(u => `<tr>
      <td class="muted">${u.id}</td>
      <td>${u.username}</td>
      <td class="muted">${u.email || ''}</td>
      <td><span class="badge badge--${u.role}">${u.role}</span></td>
      <td><span class="badge ${u.disabled ? 'badge--disabled' : 'badge--user'}">${u.disabled ? 'disabled' : 'active'}</span></td>
      <td><button class="btn btn--ghost btn--sm" data-toggle="${u.id}" data-disabled="${u.disabled}">${u.disabled ? 'Enable' : 'Disable'}</button></td>
    </tr>`).join('')}</tbody></table>`;

  content.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
    await api(`/api/admin/users/${b.dataset.toggle}`, { method: 'PUT', headers: hd(), body: JSON.stringify({ disabled: b.dataset.disabled === 'false' }) });
    renderUsers();
  });
}

/* ---------- records ---------- */
async function renderRecords() {
  const res = await api('/api/records?limit=100', { headers: hg() });
  const recs = await res.json();
  content.innerHTML = `
    <div class="admin-head"><h2>AI Records</h2></div>
    <table class="table"><thead><tr><th>ID</th><th>Task</th><th>Model</th><th>Status</th><th>Time</th></tr></thead>
    <tbody>${recs.map(r => `<tr>
      <td class="muted">${r.id}</td>
      <td>${r.task_type}</td>
      <td class="muted">${r.model || ''}</td>
      <td><span class="badge ${r.status === 'success' ? 'badge--admin' : 'badge--disabled'}">${r.status}</span></td>
      <td class="muted">${(r.created_at || '').slice(0, 19)}</td>
    </tr>`).join('')}</tbody></table>`;
}

init();
