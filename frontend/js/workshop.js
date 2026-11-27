// Workshop: three-function tabs + "Parse JD" (calls backend; falls back to sample).

const tabs = document.querySelectorAll('.fn-tab');
const panels = {
  parse: document.getElementById('panel-parse'),
  generate: document.getElementById('panel-generate'),
  optimize: document.getElementById('panel-optimize'),
};
const jdInput = document.getElementById('jd-input');
const parseBtn = document.getElementById('parse-btn');
const result = document.getElementById('result');
const roleTitle = document.getElementById('role-title');

// 前端若以 file:// 打开，则指向本地后端；否则用相对路径（由后端托管时）。
const API_BASE = location.protocol === 'file:' ? 'http://localhost:8000' : '';

const params = new URLSearchParams(location.search);
const role = JOBS.find(j => j.id === params.get('role'));
roleTitle.textContent = role ? role.title : 'Manual JD upload';

const GROUPS = [
  { key: 'hard', label: 'Hard requirements' },
  { key: 'soft', label: 'Soft qualities' },
  { key: 'plus', label: 'Bonus points' },
];

// 示例结果（后端未启动时的兜底展示）
function sampleResult() {
  return {
    matched_jobs: [],
    summary: role
      ? `This ${role.function} role centres on detail, modelling and follow-through.`
      : 'This role centres on detail, analysis and ownership.',
    requirements: {
      hard: [
        { item: 'Excel financial modelling (3-statement / DCF)', level: 3, source: 'T02', justification: 'Core deliverable named in the JD' },
        { item: 'Financial statement analysis', level: 3, source: 'T15', justification: 'Level 3 requirement' },
      ],
      soft: [
        { item: 'Written communication', level: 3, source: 'B04', justification: 'Client-facing output' },
        { item: 'Ownership & follow-through', level: 3, source: 'B03', justification: 'Works under tight deadlines' },
      ],
      plus: [
        { item: 'Bloomberg / Wind terminal experience', source: 'T10', justification: 'Market data tooling' },
      ],
    },
  };
}

function cardHTML(text, why) {
  return `
    <div class="req-card">
      <div class="req-card__body">
        <div class="req-card__text" contenteditable="true">${text}</div>
        <div class="req-card__why">${why}</div>
      </div>
      <div class="req-card__tools">
        <button class="icon-btn" data-del title="Delete">✕</button>
      </div>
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
    renderResult(sampleResult(), true); // 后端未启动 → 展示示例
  } finally {
    parseBtn.disabled = false;
    parseBtn.textContent = 'Parse JD';
  }
}

function switchFn(name) {
  tabs.forEach(t => t.classList.toggle('is-active', t.dataset.fn === name));
  Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== name; });
}

tabs.forEach(t => t.addEventListener('click', () => switchFn(t.dataset.fn)));
parseBtn.addEventListener('click', parseJD);

result.addEventListener('click', e => {
  if (e.target.closest('[data-del]')) {
    e.target.closest('.req-card').remove();
    return;
  }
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
