/* ==========================================================================
   SmartFreight — sign-in, registration, admin setup page behaviour
   ========================================================================== */
(function (SF) {
  'use strict';

  function bindPasswordToggles() {
    SF.$$('.toggle-pass').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.getAttribute('data-target'));
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.innerHTML = SF.icon(show ? 'eye-off' : 'eye');
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        SF.icons();
      });
    });
  }

  function existingSession(user) {
    const box = document.getElementById('sessionNotice');
    if (!box || !user) return;
    box.hidden = false;
    box.innerHTML = `<div class="notice success">${SF.icon('check-circle-2')}
      <div>You are already signed in as <strong>${SF.escapeHtml(user.name)}</strong> (${SF.ROLES[user.role].label}).
      <a href="${SF.Auth.roleHome(user.role)}">Go to your dashboard →</a></div></div>`;
    SF.icons();
  }

  function safeNext(next) {
    if (!next) return null;
    const clean = String(next).replace(/^\/+/, '');
    return /^(business|operator|admin)\/[a-z-]+\.html(\?.*)?$/.test(clean) ? clean : null;
  }

  /* --------------------------------- Login -------------------------------- */
  function initLogin() {
    const form = document.getElementById('loginForm');
    if (!form) return;
    const user = SF.Auth.current();
    existingSession(user);
    bindPasswordToggles();

    const fillDemo = async (email, password) => {
      const emailInput = document.getElementById('email');
      const passInput = document.getElementById('password');
      if (emailInput) emailInput.value = email;
      if (passInput) passInput.value = password;
      form.requestSubmit();
    };

    const ownerBtn = document.getElementById('demoOwnerBtn');
    const driverBtn = document.getElementById('demoDriverBtn');
    if (ownerBtn) ownerBtn.addEventListener('click', () => fillDemo('owner@smartfreight.demo', 'owner123'));
    if (driverBtn) driverBtn.addEventListener('click', () => fillDemo('driver@smartfreight.demo', 'driver123'));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const check = SF.validateForm(form);
      if (!check.valid) {
        SF.toast('Sign in blocked', 'Enter a valid email and password to continue.', 'error');
        return;
      }
      const btn = document.getElementById('loginBtn');
      SF.setBusy(btn, true);
      const res = await SF.Auth.login(check.data.email, check.data.password, !!form.querySelector('#remember')?.checked);
      SF.setBusy(btn, false);
      if (!res.ok) {
        SF.fieldError(document.getElementById('password').closest('.field'), res.error);
        SF.toast('Sign in failed', res.error, 'error');
        return;
      }
      SF.toast('Welcome back, ' + res.user.name.split(' ')[0], `Signed in as ${SF.ROLES[res.user.role].label}.`, 'success');
      const target = safeNext(SF.param('next')) || SF.Auth.roleHome(res.user.role);
      setTimeout(() => { location.href = target.startsWith('http') || target.startsWith('..') ? target : SF.basePath() + target; }, 400);
    });
  }

  /* ------------------------------- Register ------------------------------- */
  function initRegister() {
    const form = document.getElementById('registerForm');
    if (!form) return;
    const user = SF.Auth.current();
    existingSession(user);
    bindPasswordToggles();

    const roleCards = SF.$$('input[name="role"]', form);
    const companyField = document.getElementById('companyField');
    const companyInput = document.getElementById('company');
    const companyHint = document.getElementById('companyHint');
    const city = document.getElementById('city');
    if (city) {
      city.innerHTML = `<option value="" disabled selected>Select city</option>` +
        SF.cityNames.map((c) => `<option value="${c}">${c}</option>`).join('');
    }
    const syncRole = () => {
      const role = (form.querySelector('input[name="role"]:checked') || {}).value || 'business';
      const isOwner = role === 'business';
      if (companyField) companyField.classList.toggle('hidden', false);
      if (companyInput) companyInput.setAttribute('data-validate', 'required|min:2');
      if (companyHint) {
        companyHint.textContent = isOwner
          ? 'Registered owner name shown to drivers and transport partners.'
          : 'Your transport or fleet name shown to freight owners.';
      }
      const roleHint = document.getElementById('roleHint');
      if (roleHint) {
        const hint = isOwner
          ? { icon: 'briefcase', text: 'Owner accounts can post freight, compare matches and confirm drivers.' }
          : { icon: 'truck', text: 'Driver accounts can register vehicles, apply for freight and manage deliveries.' };
        roleHint.innerHTML = `${SF.icon(hint.icon)}<span>${hint.text}</span>`;
        SF.icons();
      }
    };
    roleCards.forEach((r) => r.addEventListener('change', syncRole));
    const requestedRole = SF.param('role');
    if (requestedRole && SF.ROLES[requestedRole] && requestedRole !== 'admin') {
      const radio = form.querySelector(`input[name="role"][value="${requestedRole}"]`);
      if (radio) radio.checked = true;
    }
    syncRole();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const check = SF.validateForm(form, (f) => {
        const errors = {};
        const pass = (f.querySelector('#password') || {}).value || '';
        const confirm = (f.querySelector('#confirmPassword') || {}).value || '';
        if (pass && pass.length < 4) {
          errors.password = 'Use at least 4 characters for this demo.';
        }
        if (pass && confirm && pass !== confirm) errors.confirmPassword = 'Passwords do not match.';
        if (!(f.querySelector('#terms') || {}).checked) errors.terms = 'Please accept the notice to continue.';
        return errors;
      });
      if (!check.valid) {
        SF.toast('Registration incomplete', 'Please fix the highlighted fields and try again.', 'error');
        return;
      }
      const btn = document.getElementById('registerBtn');
      SF.setBusy(btn, true);
      const res = await SF.Auth.register({
        name: check.data.name,
        email: check.data.email,
        phone: check.data.phone,
        password: check.data.password,
        role: check.data.role || 'business',
        company: check.data.company,
        city: check.data.city,
        details: check.data.details || ''
      });
      SF.setBusy(btn, false);
      if (!res.ok) {
        SF.fieldError(document.getElementById('email').closest('.field'), res.error);
        SF.toast('Registration failed', res.error, 'error');
        return;
      }
      SF.toast('Account created', `Welcome to SmartFreight, ${res.user.name.split(' ')[0]}!`, 'success');
      setTimeout(() => { location.href = SF.Auth.roleHome(res.user.role); }, 500);
    });
  }

  async function boot() {
    SF.bootIcons();
    const page = document.body.getAttribute('data-page');
    try {
      await SF.Api.ready();
    } catch (err) {
      SF.Api.showConnectionError(document.querySelector('.auth-card') || null, err);
      return;
    }
    if (page === 'login') initLogin();
    if (page === 'register') initRegister();
    SF.Auth.noticeFromQuery();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.SF);
