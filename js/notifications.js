/* ==========================================================================
   SmartFreight — toast notifications & notification centre
   ========================================================================== */
(function (SF) {
  'use strict';

  const ICONS = { success: 'check-circle-2', error: 'alert-circle', warning: 'alert-triangle', info: 'info', default: 'bell' };

  function stack() {
    let el = document.querySelector('.toast-stack');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast-stack';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    return el;
  }

  SF.toast = function (title, message, type, opts) {
    const options = opts || {};
    const kind = ICONS[type] ? type : 'default';
    const el = document.createElement('div');
    el.className = 'toast ' + (kind === 'default' ? '' : kind);
    el.innerHTML = `
      ${SF.icon(ICONS[kind], 'toast-icon')}
      <div class="flex-1">
        <p class="toast-title">${SF.escapeHtml(title || '')}</p>
        ${message ? `<div class="toast-msg">${SF.escapeHtml(message)}</div>` : ''}
      </div>
      <button type="button" class="toast-close" aria-label="Dismiss notification">${SF.icon('x')}</button>`;
    const host = stack();
    host.appendChild(el);
    const close = () => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    };
    el.querySelector('.toast-close').addEventListener('click', close);
    const timeout = options.persist ? 0 : (options.duration || 4600);
    if (timeout) setTimeout(close, timeout);
    while (host.children.length > 4) host.firstElementChild.remove();
    SF.icons();
    return close;
  };

  SF.toastSuccess = (t, m) => SF.toast(t, m, 'success');
  SF.toastError = (t, m) => SF.toast(t, m, 'error');
  SF.toastInfo = (t, m) => SF.toast(t, m, 'info');
  SF.toastWarning = (t, m) => SF.toast(t, m, 'warning');

  const Notifications = {
    menu(user) {
      if (!user) return '';
      const items = SF.Store.userNotifications(user.id);
      const unread = items.filter((n) => !n.read).length;
      return `
        <div class="dropdown" data-dropdown="notifications">
          <button type="button" class="icon-btn" id="notifToggle" aria-label="Notifications${unread ? ` (${unread} unread)` : ''}" aria-expanded="false" aria-haspopup="true">
            ${SF.icon('bell')}
            ${unread ? '<span class="badge-dot"></span>' : ''}
          </button>
          <div class="dropdown-menu wide" id="notifMenu" hidden>
            <div class="dropdown-head">
              <b>Notifications ${unread ? `<span class="badge badge-burgundy badge-sm">${unread} new</span>` : ''}</b>
              ${unread ? '<button type="button" class="btn-link small" id="markAllRead">Mark all read</button>' : ''}
            </div>
            <div class="notif-list">
              ${items.length ? items.map((n) => `
                <button type="button" class="notif-item ${n.read ? '' : 'unread'}" data-notif="${n.id}" data-link="${SF.attr(n.link || '')}">
                  <span class="ni-ic">${SF.icon(n.icon || 'bell')}</span>
                  <span class="ni-body">
                    <p><strong>${SF.escapeHtml(n.title)}</strong> — ${SF.escapeHtml(n.message)}</p>
                    <span>${SF.relTime(n.ts)}</span>
                  </span>
                  ${n.read ? '' : '<span class="ni-dot"></span>'}
                </button>`).join('') : `<div class="empty-state" style="padding:24px 16px">
                  <div class="es-icon">${SF.icon('bell-off')}</div>
                  <h4>You're all caught up</h4>
                  <p>New booking and tracking updates will appear here.</p>
                </div>`}
            </div>
            <div class="dropdown-foot">Latest 20 updates · simulated notifications</div>
          </div>
        </div>`;
    },

    bind(user) {
      if (!user) return;
      const toggle = document.getElementById('notifToggle');
      const menu = document.getElementById('notifMenu');
      if (!toggle || !menu) return;
      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = !menu.hidden;
        document.querySelectorAll('.dropdown-menu').forEach((m) => { if (m !== menu) m.hidden = true; });
        menu.hidden = isOpen;
        toggle.setAttribute('aria-expanded', String(!isOpen));
      });
      menu.addEventListener('click', (e) => e.stopPropagation());
      const markAll = document.getElementById('markAllRead');
      if (markAll) {
        markAll.addEventListener('click', () => {
          SF.Store.markNotificationsRead(user.id);
          SF.toast('Notifications cleared', 'All notifications marked as read.', 'success');
          SFLayout.refreshTopbar();
        });
      }
      menu.querySelectorAll('[data-notif]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-notif');
          const link = btn.getAttribute('data-link');
          const n = SF.Store.find('notifications', id);
          if (n && !n.read) SF.Store.update('notifications', id, { read: true });
          if (link && link !== '#') {
            location.href = link;
          } else {
            SFLayout.refreshTopbar();
            SF.toast('Notification opened', n ? n.message : '', 'info');
          }
        });
      });
      document.addEventListener('click', () => {
        if (!menu.hidden) {
          menu.hidden = true;
          toggle.setAttribute('aria-expanded', 'false');
        }
      });
    }
  };

  SF.Notifications = Notifications;
})(window.SF);
