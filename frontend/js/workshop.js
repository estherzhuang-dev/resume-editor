// Workshop: three-function tabs + a mock "Parse JD" flow (real AI comes after backend).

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

// 选中的岗位（从工作台带过来）
const params = new URLSearchParams(location.search);
const role = JOBS.find(j => j.id === params.get('role'));
roleTitle.textContent = role ? `${role.title}` : 'Manual JD upload';

// 示例解析结果（真实 AI 接入后替换）
function sampleResult() {
  return {
    summary: role ? `This ${role.function} role is built around detail, modelling and follow-through.` : 'This role centres on detail, analysis and ownership.',
    groups: [
      { key: 'hard', label: 'Hard requirements', items: [
        { text: 'Excel financial modelling (3-statement / DCF)', why: 'Core deliverable named in the JD' },
        { text: 'Financial statement analysis', why: 'Level 3 requirement' },
        { text: 'Attention to detail in deliverables', why: 'Most-weighted behaviour' },
      ]},
      { key: 'soft', label: 'Soft qualities', items: [
        { text: 'Written communication', why: 'Client-facing output' },
        { text: 'Ownership & follow-through', why: 'Works under tight deadlines' },
        { text: 'Teamwork under pressure', why: 'Cross-functional handoffs' },
      ]},
      { key: 'plus', label: 'Bonus points', items: [
        { text: 'Bloomberg / Wind terminal experience', why: 'Market data tooling' },
        { text: 'Prior internship in the same function', why: 'Shorter ramp-up' },
      ]},
    ],
  };
}

function renderResult() {
  const r = sampleResult();
  result.innerHTML = `
    <div class="result__head">
      <div>
        <div class="result__title">What this role is really looking for</div>
        <div class="muted" style="font-size:14px;margin-top:4px;">${r.summary}</div>
      </div>
      <span class="sample-badge">Sample output — AI integration coming</span>
    </div>
    ${r.groups.map(g => `
      <div class="req-group" data-key="${g.key}">
        <div class="req-group__title">
          <span><span class="dot dot--${g.key}"></span>${g.label}</span>
        </div>
        ${g.items.map(it => cardHTML(it.text, it.why)).join('')}
        <button class="add-btn" data-add="${g.key}">+ Add requirement</button>
      </div>
    `).join('')}
    <button class="btn btn--ghost" id="regen-btn">Regenerate</button>
  `;
  result.hidden = false;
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

function switchFn(name) {
  tabs.forEach(t => t.classList.toggle('is-active', t.dataset.fn === name));
  Object.entries(panels).forEach(([k, p]) => { p.hidden = k !== name; });
}

tabs.forEach(t => t.addEventListener('click', () => switchFn(t.dataset.fn)));

parseBtn.addEventListener('click', () => {
  if (!jdInput.value.trim()) { jdInput.focus(); return; }
  renderResult();
});

result.addEventListener('click', e => {
  if (e.target.closest('[data-del]')) {
    e.target.closest('.req-card').remove();
  }
  const add = e.target.closest('[data-add]');
  if (add) {
    const group = result.querySelector(`.req-group[data-key="${add.dataset.add}"]`);
    const holder = document.createElement('div');
    holder.innerHTML = cardHTML('New requirement', 'Add your reasoning');
    group.insertBefore(holder.firstElementChild, add);
  }
  if (e.target.closest('#regen-btn')) renderResult();
});
