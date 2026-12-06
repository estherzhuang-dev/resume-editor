// ResumeUp workshop — three functions wired to the backend.

const API_BASE = location.protocol === 'file:' ? 'http://localhost:8000' : '';

const params = new URLSearchParams(location.search);
const role = JOBS.find(j => j.id === params.get('role'));
document.getElementById('role-title').textContent = role ? role.title : 'Manual JD upload';

const tabs = document.querySelectorAll('.fn-tab');
const panels = {
  parse: document.getElementById('panel-parse'),
  generate: document.getElementById('panel-generate'),
  optimize: document.getElementById('panel-optimize'),
};

function switchFn(name) {
  tabs.forEach(t => t.classList.toggle('is-active', t.dataset.fn === name));
  Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== name; });
}
tabs.forEach(t => t.addEventListener('click', () => switchFn(t.dataset.fn)));

/* ---------- shared: file upload → extract text ---------- */
function bindUpload(btnId, statusId, textareaId) {
  const btn = document.getElementById(btnId);
  const status = document.getElementById(statusId);
  const ta = document.getElementById(textareaId);
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.pdf,.txt,.md,.png,.jpg,.jpeg,.webp,.bmp';
  input.style.display = 'none';
  document.body.appendChild(input);

  btn.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    btn.disabled = true;
    status.textContent = 'Uploading…';
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_BASE}/api/upload/extract`, { method: 'POST', body: fd });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.detail || 'HTTP ' + res.status);
      }
      const data = await res.json();
      ta.value = data.text;
      status.textContent = `Loaded: ${file.name}`;
    } catch (e) {
      alert('Upload failed: ' + e.message);
      status.textContent = '';
    } finally {
      btn.disabled = false;
      input.value = '';
    }
  });
}

/* ---------- shared: resume preview ---------- */
async function getProfile() {
  const token = localStorage.getItem('resumeup_token');
  if (!token) return {};
  try {
    const res = await fetch(`${API_BASE}/api/auth/me`, { headers: { 'Authorization': `Bearer ${token}` } });
    if (res.ok) return await res.json();
  } catch (e) { /* ignore */ }
  return {};
}

/* ---------- shared: save + mark applied ---------- */
let lastResult = null;
let lastSource = null;

function actionsHTML() {
  return `
    <div class="result-actions">
      <button class="btn" id="save-btn">Save to account</button>
      ${saveMenuHTML()}
      <span class="upload-note" id="save-status"></span>
    </div>`;
}

function missingNote(data) {
  const mf = (data && data.missing_fields) || [];
  if (!mf.length) return '';
  return `<div class="upload-note" style="color:#8a3b33;margin-top:12px;">Missing info: ${mf.join(', ')} — please add these in your experiences.</div>`;
}

function bindSave(container) {
  const btn = container.querySelector('#save-btn');
  if (btn) btn.addEventListener('click', () => saveResume(btn));
  bindSaveMenu(container);
}

async function saveResume(btn) {
  const token = localStorage.getItem('resumeup_token');
  if (!token) {
    const back = 'workshop.html' + (role ? `?role=${encodeURIComponent(role.id)}` : '');
    location.href = 'login.html?next=' + encodeURIComponent(back);
    return;
  }
  const status = document.getElementById('save-status');
  btn.disabled = true;
  status.textContent = 'Saving…';
  try {
    const title = (role ? role.title : 'Resume') + ' — ' + new Date().toLocaleDateString('en-US');
    const res = await fetch(`${API_BASE}/api/resumes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ job_id: role ? role.id : null, title, content: lastResult, source: lastSource }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'HTTP ' + res.status); }
    const data = await res.json();
    status.textContent = 'Saved ✓';
    btn.textContent = 'Mark as Applied';
    btn.onclick = () => markApplied(status, data.id);
    btn.disabled = false;
  } catch (e) {
    status.textContent = 'Save failed: ' + e.message;
    btn.disabled = false;
  }
}

async function markApplied(status, resumeId) {
  const token = localStorage.getItem('resumeup_token');
  const res = await fetch(`${API_BASE}/api/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ job_id: role ? role.id : null, resume_id: resumeId }),
  });
  if (res.ok) status.textContent = 'Saved ✓ · Marked as applied ✓';
  else status.textContent = 'Saved ✓ · (could not mark applied)';
}

/* ---------- ① Parse JD ---------- */
const jdInput = document.getElementById('jd-input');
const parseBtn = document.getElementById('parse-btn');
const result = document.getElementById('result');

const GROUPS = [
  { key: 'hard', label: 'Hard requirements' },
  { key: 'soft', label: 'Soft qualities' },
  { key: 'plus', label: 'Bonus points' },
];

function sampleResult() {
  return {
    matched_jobs: [],
    summary: role ? `This ${role.function} role centres on detail, modelling and follow-through.` : 'This role centres on detail, analysis and ownership.',
    requirements: {
      hard: [{ item: 'Excel financial modelling (3-statement / DCF)', level: 3, source: 'T02', justification: 'Core deliverable named in the JD' }],
      soft: [{ item: 'Written communication', level: 3, source: 'B04', justification: 'Client-facing output' }],
      plus: [{ item: 'Bloomberg / Wind experience', source: 'T10', justification: 'Market data tooling' }],
    },
  };
}

function cardHTML(text, why) {
  return `<div class="req-card">
    <div class="req-card__body">
      <div class="req-card__text" contenteditable="true">${text}</div>
      <div class="req-card__why">${why}</div>
    </div>
    <div class="req-card__tools"><button class="icon-btn" data-del title="Delete">✕</button></div>
  </div>`;
}

function renderResult(data, isSample) {
  const req = data.requirements || {};
  const best = (data.matched_jobs && data.matched_jobs[0]) || null;
  result.innerHTML = `
    <div class="result__head">
      <div>
        <div class="result__title">What this role is really looking for</div>
        ${best ? `<div class="muted" style="font-size:13px;margin-top:4px;">Best match: ${best.title} (${Math.round((best.confidence || 0) * 100)}%)</div>` : ''}
        ${data.summary ? `<div class="muted" style="font-size:14px;margin-top:4px;">${data.summary}</div>` : ''}
      </div>
      ${isSample ? '<span class="sample-badge">Sample — start the backend for real AI</span>' : ''}
    </div>
    ${GROUPS.map(g => {
      const items = req[g.key] || [];
      return `<div class="req-group" data-key="${g.key}">
        <div class="req-group__title"><span><span class="dot dot--${g.key}"></span>${g.label}</span></div>
        ${items.map(it => cardHTML(it.item || it.text || '', it.justification || it.why || '')).join('')}
        <button class="add-btn" data-add="${g.key}">+ Add requirement</button>
      </div>`;
    }).join('')}
    <button class="btn btn--ghost" id="regen-btn">Regenerate</button>
  `;
  result.hidden = false;
}

async function parseJD() {
  const text = jdInput.value.trim();
  if (!text) { jdInput.focus(); return; }
  parseBtn.disabled = true;
  parseBtn.textContent = 'Parsing…';
  try {
    const res = await fetch(`${API_BASE}/api/ai/jd_parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jd_text: text }),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    renderResult(data, false);
  } catch (e) {
    renderResult(sampleResult(), true);
  } finally {
    parseBtn.disabled = false;
    parseBtn.textContent = 'Parse JD';
  }
}

parseBtn.addEventListener('click', parseJD);
result.addEventListener('click', e => {
  if (e.target.closest('[data-del]')) { e.target.closest('.req-card').remove(); return; }
  const add = e.target.closest('[data-add]');
  if (add) {
    const group = result.querySelector(`.req-group[data-key="${add.dataset.add}"]`);
    const holder = document.createElement('div');
    holder.innerHTML = cardHTML('New requirement', 'Add your reasoning');
    group.insertBefore(holder.firstElementChild, add);
    return;
  }
  if (e.target.closest('#regen-btn')) parseJD();
});

/* ---------- ② Experiences → Resume ---------- */
const EXP_SECTIONS = [
  { key: 'Education', label: 'Education', hint: 'Degree, major, GPA / rank, relevant coursework, honours', placeholder: 'e.g. Finance major at X University, GPA 3.7/4.0; coursework: Financial Reporting, Valuation' },
  { key: 'Internships', label: 'Internships / Work', hint: 'What you did, the tools / skills you used, the result (with numbers), and your role', placeholder: 'e.g. Big 4 audit intern: vouched 200+ transactions, made 15 working papers, found 5 discrepancies in reconciliation' },
  { key: 'Projects', label: 'Projects & Research', hint: 'What you built or researched, your method, and the outcome / who used it', placeholder: 'e.g. built a financial model for a course project, analysed 3 years of data' },
  { key: 'Competitions', label: 'Competitions & Awards', hint: 'Which competition / award, your part, the scale and result', placeholder: 'e.g. business case competition, regional top 3 out of 40 teams' },
  { key: 'Leadership', label: 'Leadership & Activities', hint: 'What you led or organized, how many people, and what changed', placeholder: 'e.g. publicity minister of student union, organized 3 events of ~200 people each' },
  { key: 'Skills', label: 'Skills & Certifications', hint: 'Tools and languages you actually use, certifications with level', placeholder: 'e.g. Excel (VLOOKUP, pivot tables), Python, CPA / ACCA in progress' },
  { key: 'Other', label: 'Other / Everything else', hint: 'Anything that doesn\'t fit above — upload a screenshot and the text appears here', placeholder: 'e.g. other experiences, awards, volunteer work…' },
];

function renderExpSections() {
  document.getElementById('exp-sections').innerHTML = EXP_SECTIONS.map(s => `
    <details class="exp-section" open>
      <summary>${s.label}</summary>
      <p class="exp-hint">${s.hint}</p>
      <textarea data-exp="${s.key}" placeholder="${s.placeholder}"></textarea>
    </details>
  `).join('');
}

function gatherExperiences() {
  const parts = [];
  EXP_SECTIONS.forEach(s => {
    const ta = document.querySelector(`textarea[data-exp="${s.key}"]`);
    const v = ta ? ta.value.trim() : '';
    if (v) parts.push(`[${s.label}]\n${v}`);
  });
  return parts.join('\n\n');
}

async function generateResume() {
  const jd = document.getElementById('gen-jd').value.trim();
  const exp = gatherExperiences();
  if (!jd) { alert('Please paste or upload a JD first.'); return; }
  if (!exp) { alert('Please write at least one experience.'); return; }

  const btn = document.getElementById('gen-btn');
  const out = document.getElementById('gen-result');
  btn.disabled = true;
  btn.textContent = 'Generating… (takes ~15s)';
  try {
    const res = await fetch(`${API_BASE}/api/resume/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jd_text: jd, experiences: exp }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'HTTP ' + res.status); }
    const data = await res.json();
    lastResult = data;
    lastSource = 'generated';
    const profile = await getProfile();
    out.innerHTML = '<h4>Your resume</h4>' + renderResumeHTML(data, profile) + missingNote(data) + actionsHTML();
    out.hidden = false;
    out.scrollIntoView({ behavior: 'smooth' });
    bindSave(out);
  } catch (e) {
    alert('Generation failed: ' + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Generate Resume';
  }
}

/* ---------- ③ Optimize Resume ---------- */
async function optimizeResume() {
  const resume = document.getElementById('opt-resume').value.trim();
  const jd = document.getElementById('opt-jd').value.trim();
  if (!resume) { alert('Please upload or paste your resume first.'); return; }
  if (!jd) { alert('Please paste or upload the JD first.'); return; }

  const btn = document.getElementById('opt-btn');
  const out = document.getElementById('opt-result');
  btn.disabled = true;
  btn.textContent = 'Optimizing… (takes ~20s)';
  try {
    const res = await fetch(`${API_BASE}/api/resume/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resume_text: resume, jd_text: jd }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'HTTP ' + res.status); }
    const data = await res.json();
    lastResult = data;
    lastSource = 'optimized';
    const profile = await getProfile();

    const issues = (data.issues || []).map(i => `
      <div class="issue">
        <div class="issue__head">
          <span class="sev sev--${i.severity || 'medium'}">${i.severity || 'medium'}</span>
          ${i.location ? `<span class="muted" style="font-size:12px;">${i.location}</span>` : ''}
        </div>
        <div class="issue__problem">${i.problem}</div>
        ${i.fix ? `<div class="issue__fix">→ ${i.fix}</div>` : ''}
      </div>`).join('');

    const gaps = (data.gaps || []).map(g => `<li>${g}</li>`).join('');

    out.innerHTML = `
      <h4>Issues found (${(data.issues || []).length})</h4>
      ${issues || '<p class="muted">No issues found.</p>'}
      ${gaps ? `<h4 style="margin-top:24px;">Missing from your resume</h4><ul class="gap-list">${gaps}</ul>` : ''}
      ${data.revised_resume ? '<h4 style="margin-top:24px;">Revised resume</h4>' + renderResumeHTML(data.revised_resume, profile) : ''}
      ${missingNote(data)}
      ${actionsHTML()}
    `;
    out.hidden = false;
    out.scrollIntoView({ behavior: 'smooth' });
    bindSave(out);
  } catch (e) {
    alert('Optimization failed: ' + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Optimize Resume';
  }
}

/* ---------- init ---------- */
renderExpSections();
document.getElementById('gen-btn').addEventListener('click', generateResume);
document.getElementById('opt-btn').addEventListener('click', optimizeResume);
bindUpload('jd-upload-btn', 'jd-upload-status', 'jd-input');
bindUpload('gen-jd-upload', 'gen-jd-status', 'gen-jd');
bindUpload('opt-resume-upload', 'opt-resume-status', 'opt-resume');
bindUpload('opt-jd-upload', 'opt-jd-status', 'opt-jd');

// 经历截图上传 → OCR 后填到 "Other" 板块
(function () {
  const btn = document.getElementById('exp-upload');
  const status = document.getElementById('exp-upload-status');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.png,.jpg,.jpeg,.webp,.bmp,.pdf';
  input.style.display = 'none';
  document.body.appendChild(input);
  btn.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    btn.disabled = true; status.textContent = 'Uploading…';
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_BASE}/api/upload/extract`, { method: 'POST', body: fd });
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'HTTP ' + res.status); }
      const data = await res.json();
      const ta = document.querySelector('textarea[data-exp="Other"]');
      if (ta) ta.value = (ta.value ? ta.value + '\n' : '') + data.text;
      status.textContent = `Loaded: ${file.name}`;
    } catch (e) {
      alert('Upload failed: ' + e.message);
      status.textContent = '';
    } finally {
      btn.disabled = false; input.value = '';
    }
  });
})();

// 「预填表」：把大框里的一整段经历，自动分类填进下面各板块
document.getElementById('prefill-btn').addEventListener('click', prefill);

async function prefill() {
  const blob = document.getElementById('dump-input').value.trim();
  if (!blob) { document.getElementById('dump-input').focus(); return; }
  const btn = document.getElementById('prefill-btn');
  const status = document.getElementById('prefill-status');
  btn.disabled = true;
  btn.textContent = 'Classifying…';
  status.textContent = '';
  try {
    const res = await fetch(`${API_BASE}/api/ai/classify_experiences`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ experiences: blob }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail || 'HTTP ' + res.status); }
    const data = await res.json();
    const sections = data.sections || {};
    let filled = 0;
    EXP_SECTIONS.forEach(s => {
      const items = sections[s.key] || [];
      if (!items.length) return;
      const ta = document.querySelector(`textarea[data-exp="${s.key}"]`);
      if (!ta) return;
      ta.value = ta.value.trim() ? ta.value + '\n' + items.join('\n') : items.join('\n');
      filled++;
    });
    status.textContent = filled ? `✓ Filled ${filled} sections` : 'No experiences recognized';
  } catch (e) {
    status.textContent = 'Failed: ' + e.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Pre-fill';
  }
}
