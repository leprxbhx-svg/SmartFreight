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

  function showSetupLink(bootstrap) {
    const box = document.getElementById('setupNotice');
    if (!box) return;
    if (bootstrap && bootstrap.needsAdmin) {
      box.hidden = false;
      box.innerHTML = `<div class="notice warning">${SF.icon('shield-alert')}
        <div><b>No administrator yet.</b> Create the first administrator account to manage users, analytics and sample data.
        <a href="${SF.basePath()}admin-setup.html">Set up administrator →</a></div></div>`;
    }
  }

  /* --------------------------------- Login -------------------------------- */
  function initLogin(bootstrap) {
    const form = document.getElementById('loginForm');
    if (!form) return;
    const user = SF.Auth.current();
    existingSession(user);
    showSetupLink(bootstrap);
    bindPasswordToggles();

    const forgot = document.getElementById('forgotBtn');
    if (forgot) {
      forgot.addEventListener('click', () => {
        const m = SF.modal({
          title: 'Account help',
          subtitle: 'This SmartFreight install is local to this computer.',
          narrow: true,
          body: `<div class="notice">${SF.icon('info')}<div>Passwords are stored securely on the local server. This install does not send email resets. If you are the administrator, sign in and use <b>Settings → Change password</b>; otherwise ask the administrator to create an account for you.</div></div>`,
          footer: `<button type="button" class="btn" data-close-modal>Got it</button>`
        });
        m.el.querySelector('[data-close-modal]').addEventListener('click', () => m.close());
      });
    }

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
      setTimeout(() => { location.href = target.startsWith('http') || target.startsWith('..') ? target : SF.basePath() + target; }, 500);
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
        if (pass && !/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(pass)) {
          errors.password = 'Use at least 8 characters including one letter and one number.';
        }
        if (pass && confirm && pass !== confirm) errors.confirmPassword = 'Passwords do not match.';
        if (!(f.querySelector('#terms') || {}).checked) errors.terms = 'Please accept the data notice to continue.';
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
      setTimeout(() => { location.href = SF.Auth.roleHome(res.user.role); }, 700);
    });
  }

  /* ----------------------------- Admin setup ------------------------------ */
  function initAdminSetup(bootstrap) {
    const form = document.getElementById('adminSetupForm');
    if (!form) return;
    bindPasswordToggles();
    if (bootstrap && !bootstrap.needsAdmin) {
      form.hidden = true;
      const host = document.getElementById('adminSetupHost');
      if (host) {
        host.innerHTML = `<div class="notice success">${SF.icon('check-circle-2')}<div>An administrator account already exists. <a href="${SF.basePath()}login.html">Sign in instead →</a></div></div>`;
        SF.icons();
      }
      return;
    }
    if (bootstrap && bootstrap.user) {
      form.hidden = true;
      const host = document.getElementById('adminSetupHost');
      if (host) {
        host.innerHTML = `<div class="notice">${SF.icon('check-circle-2')}<div>You are signed in as ${SF.escapeHtml(bootstrap.user.name)}. <a href="${SF.Auth.roleHome(bootstrap.user.role)}">Open your dashboard →</a></div></div>`;
        SF.icons();
      }
      return;
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const check = SF.validateForm(form, (f) => {
        const errors = {};
        const pass = (f.querySelector('#adminPassword') || {}).value || '';
        const confirm = (f.querySelector('#adminConfirm') || {}).value || '';
        if (pass && !/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(pass)) {
          errors.adminPassword = 'Use at least 8 characters including one letter and one number.';
        }
        if (pass && confirm && pass !== confirm) errors.adminConfirm = 'Passwords do not match.';
        return errors;
      });
      if (!check.valid) {
        SF.toast('Setup incomplete', 'Please fix the highlighted fields.', 'error');
        return;
      }
      const btn = document.getElementById('adminSetupBtn');
      SF.setBusy(btn, true);
      const res = await SF.Auth.adminSetup({
        name: check.data.adminName,
        company: 'SmartFreight Platform',
        email: check.data.adminEmail,
        password: check.data.adminPassword
      });
      SF.setBusy(btn, false);
      if (!res.ok) {
        SF.toast('Administrator not created', res.error, 'error');
        return;
      }
      SF.toast('Administrator created', 'You are signed in to the admin console.', 'success');
      setTimeout(() => { location.href = SF.Auth.roleHome('admin'); }, 700);
    });
  }

  async function boot() {
    SF.bootIcons();
    const page = document.body.getAttribute('data-page');
    let bootstrap = null;
    try {
      bootstrap = await SF.Api.ready();
    } catch (err) {
      SF.Api.showConnectionError(document.querySelector('.auth-card') || null, err);
      return;
    }
    if (page === 'login') initLogin(bootstrap);
    if (page === 'register') initRegister(bootstrap);
    if (page === 'admin-setup') initAdminSetup(bootstrap);
    SF.Auth.noticeFromQuery();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window.SF);
