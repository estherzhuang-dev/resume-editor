// Login / Register page.

const API_BASE = location.protocol === 'file:' ? 'http://localhost:8000' : '';

const form = document.getElementById('auth-form');
const usernameEl = document.getElementById('username');
const passwordEl = document.getElementById('password');
const emailEl = document.getElementById('email');
const emailField = document.getElementById('email-field');
const errorEl = document.getElementById('auth-error');
const submitBtn = document.getElementById('submit-btn');

let mode = 'login';

document.querySelectorAll('.auth-tab').forEach(t => {
  t.addEventListener('click', () => {
    document.querySelectorAll('.auth-tab').forEach(x => x.classList.remove('is-active'));
    t.classList.add('is-active');
    mode = t.dataset.mode;
    const isRegister = mode === 'register';
    emailField.hidden = !isRegister;
    submitBtn.textContent = isRegister ? 'Create account' : 'Sign in';
    errorEl.hidden = true;
  });
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  const username = usernameEl.value.trim();
  const password = passwordEl.value;
  const email = emailEl.value.trim() || null;
  if (!username || !password) return;

  submitBtn.disabled = true;
  errorEl.hidden = true;
  try {
    const path = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const body = mode === 'register' ? { username, password, email } : { username, password };
    const res = await fetch(API_BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Something went wrong');

    localStorage.setItem('resumeup_token', data.token);
    localStorage.setItem('resumeup_username', data.username);
    const next = new URLSearchParams(location.search).get('next') || 'app.html';
    location.href = next;
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.hidden = false;
    submitBtn.disabled = false;
  }
});
