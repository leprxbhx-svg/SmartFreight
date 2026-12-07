/* ==========================================================================
   SmartFreight — public site bootstrap, nav, contact form, counters
   ========================================================================== */
(function (SF) {
  'use strict';

  function setYear() {
    SF.$$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
  }

  function mobileNav() {
    const toggle = document.getElementById('navToggle');
    const nav = document.getElementById('mobileNav');
    if (!toggle || !nav) return;
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }));
  }

  function authNav() {
    const slot = document.querySelector('[data-auth-slot]');
    if (!slot) return;
    const user = SF.Auth.current();
    if (user) {
      slot.innerHTML = `
        <a class="btn btn-secondary" href="${SF.Auth.roleHome(user.role)}">${SF.icon('layout-dashboard')} Dashboard</a>
        <button type="button" class="btn btn-ghost" data-public-logout>${SF.icon('log-out')} Sign out</button>`;
      slot.querySelector('[data-public-logout]')?.addEventListener('click', async () => {
        const ok = await SF.confirm({ title: 'Sign out?', message: 'You will return to the public site as a guest.', confirmText: 'Sign out', icon: 'log-out' });
        if (ok) SF.Auth.logout();
      });
    } else {
      slot.innerHTML = `
        <a class="btn btn-ghost" href="${SF.basePath()}login.html">Login</a>
        <a class="btn" href="${SF.basePath()}register.html">Get Started ${SF.icon('arrow-right')}</a>`;
    }
    SF.icons();
  }

  function activePublicNav() {
    const file = location.pathname.split('/').pop() || 'index.html';
    SF.$$('[data-public-nav]').forEach((a) => {
      const target = a.getAttribute('href') || '';
      if (target.split('#')[0].split('/').pop() === file) a.classList.add('active');
    });
  }

  function countUp() {
    const nodes = SF.$$('[data-count]');
    if (!nodes.length) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = Number(el.getAttribute('data-count'));
        const suffix = el.getAttribute('data-suffix') || '';
        const duration = 1100;
        const start = performance.now();
        const step = (now) => {
          const p = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(target * eased).toLocaleString('en-IN') + suffix;
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
        io.unobserve(el);
      });
    }, { threshold: 0.4 });
    nodes.forEach((n) => io.observe(n));
  }

  function contactForm() {
    const form = document.getElementById('contactForm');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const result = SF.validateForm(form);
      if (!result.valid) {
        SF.toast('Check the form', 'Please correct the highlighted fields.', 'error');
        return;
      }
      const btn = form.querySelector('[type="submit"]');
      SF.setBusy(btn, true);
      try {
        await SF.Api.contact(result.data);
        SF.setBusy(btn, false);
        form.reset();
        SF.clearErrors(form);
        SF.toast('Message sent', 'The message was saved in this browser’s administrator activity feed.', 'success');
        const success = document.getElementById('contactSuccess');
        if (success) {
          success.hidden = false;
          success.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } catch (err) {
        SF.setBusy(btn, false);
        SF.toast('Message not sent', err.message || 'Please try again.', 'error');
      }
    });
  }

  function init() {
    SF.bootIcons();
    setYear();
    mobileNav();
    countUp();
    contactForm();
    SF.$$('[data-scroll-to]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const target = document.getElementById(a.getAttribute('data-scroll-to'));
        if (target) { e.preventDefault(); target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      });
    });
    SF.Api.ready()
      .catch(() => null)
      .then(() => {
        authNav();
        activePublicNav();
        SF.Auth.noticeFromQuery();
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.SF);
