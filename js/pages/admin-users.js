/* ==========================================================================
   SmartFreight — admin: user management & moderation
   ========================================================================== */
(function (SF) {
  'use strict';

  const TABS = [
    { id: 'tab-all', label: 'All accounts', icon: 'users', match: () => true },
    { id: 'tab-business', label: 'Owners', icon: 'briefcase', match: (u) => u.role === 'business' },
    { id: 'tab-operator', label: 'Drivers', icon: 'truck', match: (u) => u.role === 'operator' },
    { id: 'tab-admin', label: 'Administrators', icon: 'shield-check', match: (u) => u.role === 'admin' },
    { id: 'tab-inactive', label: 'Deactivated', icon: 'user-x', match: (u) => u.active === false }
  ];

  function tabFromQuery() {
    const q = SF.param('tab');
    return TABS.some((t) => t.id === q) ? q : 'tab-all';
  }

  function relatedCounts(u) {
    if (u.role === 'business') {
      const freights = SF.Store.where('freights', (f) => f.businessId === u.id);
      const bookings = SF.Store.where('bookings', (b) => b.businessId === u.id);
      return { primary: freights.length, primaryLabel: 'Freight requests', secondary: bookings.length, secondaryLabel: 'Bookings' };
    }
    if (u.role === 'operator') {
      const vehicles = SF.Store.where('vehicles', (v) => v.operatorId === u.id);
      const bookings = SF.Store.where('bookings', (b) => b.operatorId === u.id);
      return { primary: vehicles.length, primaryLabel: 'Vehicles', secondary: bookings.length, secondaryLabel: 'Bookings' };
    }
    return { primary: 0, primaryLabel: 'Records', secondary: 0, secondaryLabel: 'Records' };
  }

  function exportUsers(users) {
    if (!users.length) {
      SF.toast('Nothing to export', 'No user accounts match the current view.', 'info');
      return;
    }
    const rows = users.map((u) => [
      u.id, u.company || '', u.name, u.email, u.phone || '',
      SF.ROLES[u.role] ? SF.ROLES[u.role].label : u.role,
      u.city || '', u.active === false ? 'Deactivated' : 'Active',
      SF.fmtDate(u.createdAt)
    ]);
    SF.downloadCSV(`smartfreight-users-${SF.toISODate(new Date())}.csv`, [
      'User ID', 'Company', 'Contact name', 'Email', 'Phone', 'Role', 'City', 'Status', 'Joined'
    ], rows);
    SF.toast('CSV exported', `${rows.length} user account${rows.length === 1 ? '' : 's'} downloaded.`, 'success');
  }

  async function toggleUser(u, viewer, api) {
    const isActive = u.active !== false;
    if (isActive && u.id === viewer.id) {
      SF.toast('Not allowed', 'You cannot deactivate the administrator account you are signed in with.', 'error');
      return;
    }
    if (isActive && u.role === 'admin') {
      const activeAdmins = SF.Store.where('users', (x) => x.role === 'admin' && x.active !== false);
      if (activeAdmins.length <= 1) {
        SF.toast('Not allowed', 'At least one active administrator must remain on the platform.', 'error');
        return;
      }
    }

    const activeBookings = u.role === 'operator'
      ? SF.Store.where('bookings', (b) => b.operatorId === u.id && SF.Booking.ACTIVE.includes(b.status))
      : u.role === 'business'
        ? SF.Store.where('bookings', (b) => b.businessId === u.id && SF.Booking.ACTIVE.includes(b.status))
        : [];

    const ok = await SF.confirm({
      title: isActive ? `Deactivate ${u.company || u.name}?` : `Reactivate ${u.company || u.name}?`,
      message: isActive
        ? 'This account will be blocked from signing in. Existing records stay visible to administrators.'
        : 'This account will be able to sign in again with its existing password.',
      confirmText: isActive ? 'Deactivate account' : 'Reactivate account',
      cancelText: isActive ? 'Keep active' : 'Leave deactivated',
      danger: isActive,
      icon: isActive ? 'user-x' : 'user-check',
      note: isActive && u.role === 'operator'
        ? 'Their vehicles will be marked unavailable. Any active bookings remain visible in Booking Management so an administrator can review them.'
        : activeBookings.length
          ? `${activeBookings.length} active booking${activeBookings.length === 1 ? '' : 's'} will remain in the platform records for review.`
          : 'The account history is retained for this application.'
    });
    if (!ok) return;

    if (isActive) {
      SF.Store.update('users', u.id, { active: false, deactivatedAt: new Date().toISOString() });
      if (u.role === 'operator') {
        SF.Store.where('vehicles', (v) => v.operatorId === u.id && v.available)
          .forEach((v) => SF.Store.update('vehicles', v.id, { available: false }));
      }
    } else {
      SF.Store.update('users', u.id, { active: true, activatedAt: new Date().toISOString() });
    }

    SF.Store.log({
      type: 'user',
      icon: isActive ? 'user-x' : 'user-check',
      actorName: viewer.company || viewer.name,
      role: 'admin',
      message: `${isActive ? 'deactivated' : 'reactivated'} the account for ${u.company || u.name}.`,
      ref: u.id
    });

    SF.toast(
      isActive ? 'Account deactivated' : 'Account reactivated',
      `${u.company || u.name} is now ${isActive ? 'blocked from signing in' : 'able to sign in'} in this installation.`,
      'success'
    );
    api.render();
  }

  function openUser(u, viewer, api) {
    const counts = relatedCounts(u);
    const bookings = u.role === 'business'
      ? SF.Store.where('bookings', (b) => b.businessId === u.id)
      : u.role === 'operator'
        ? SF.Store.where('bookings', (b) => b.operatorId === u.id)
        : [];
    const recent = SF.sortBy(bookings, (b) => new Date(b.createdAt).getTime(), 'desc').slice(0, 5);
    const activities = SF.sortBy(
      SF.Store.all('activities').filter((a) => a.ref === u.id || (u.company && a.actorName === u.company)),
      (a) => new Date(a.ts || a.createdAt).getTime(),
      'desc'
    ).slice(0, 4);
    const isActive = u.active !== false;
    const isSelf = u.id === viewer.id;

    const modal = SF.modal({
      title: 'Account details',
      subtitle: `${u.id} · ${SF.ROLES[u.role] ? SF.ROLES[u.role].label : u.role}`,
      wide: true,
      body: `
        <div class="detail-hero">
          <div class="dh-main">
            <b>${SF.escapeHtml(u.email)}</b>
            <h3>${SF.escapeHtml(u.company || u.name)}</h3>
            <span class="tiny muted">${SF.escapeHtml(u.name)} · joined ${SF.fmtDate(u.createdAt)}</span>
          </div>
          <div class="text-right">
            ${isActive ? '<span class="badge badge-success"><span class="dot"></span>Active</span>' : '<span class="badge badge-error"><span class="dot"></span>Deactivated</span>'}
            <div class="tiny muted mt-4">${SF.escapeHtml(SF.ROLES[u.role] ? SF.ROLES[u.role].label : u.role)}</div>
          </div>
        </div>

        <div class="detail-section">
          <h4>${SF.icon('contact')} Contact & account</h4>
          <div class="detail-grid three">
            ${SF.detailItem('Contact name', SF.escapeHtml(u.name))}
            ${SF.detailItem('Company', SF.escapeHtml(u.company || '—'))}
            ${SF.detailItem('Email', SF.escapeHtml(u.email))}
            ${SF.detailItem('Phone', SF.escapeHtml(u.phone || '—'))}
            ${SF.detailItem('City', SF.escapeHtml(u.city || '—'))}
            ${SF.detailItem('Account ID', SF.escapeHtml(u.id), 'mono')}
          </div>
          ${u.details ? `<div class="info-panel mt-16"><h4>Profile note</h4><p class="small" style="margin:0">${SF.escapeHtml(u.details)}</p></div>` : ''}
          ${u.prefs ? `<p class="inline-note mt-12">${SF.icon('settings-2')} Notification preferences recorded: ${Object.keys(u.prefs).filter((k) => u.prefs[k]).length} enabled.</p>` : ''}
        </div>

        <div class="detail-section">
          <h4>${SF.icon('activity')} Platform footprint</h4>
          <div class="detail-grid three">
            ${SF.detailItem(counts.primaryLabel, SF.num(counts.primary))}
            ${SF.detailItem(counts.secondaryLabel, SF.num(counts.secondary))}
            ${SF.detailItem('Status', isActive ? 'Active' : 'Deactivated')}
          </div>
        </div>

        ${recent.length ? `<div class="detail-section">
          <h4>${SF.icon('clipboard-list')} Recent bookings</h4>
          <div class="table-wrap"><table class="data"><thead><tr><th>Booking</th><th>Freight</th><th>Route</th><th>Status</th></tr></thead><tbody>
            ${recent.map((b) => {
              const f = SF.Store.find('freights', b.freightId);
              return `<tr><td class="mono">${SF.escapeHtml(b.id)}</td><td>${SF.escapeHtml(f ? f.title : b.freightId)}</td>
                <td>${f ? SF.escapeHtml(f.pickupCity + ' → ' + f.deliveryCity) : '—'}</td><td>${SF.statusBadge(b.status)}</td></tr>`;
            }).join('')}
          </tbody></table></div>
        </div>` : ''}

        ${activities.length ? `<div class="detail-section">
          <h4>${SF.icon('history')} Recent activity</h4>
          <div class="activity-list">${activities.map((a) => `
            <div class="activity-item">
              <span class="ai-icon">${SF.icon(a.icon || 'activity')}</span>
              <div class="ai-body"><p>${SF.escapeHtml(a.message || '')}</p><span>${SF.relTime(a.ts || a.createdAt)} · ${SF.escapeHtml(a.role || 'system')}</span></div>
            </div>`).join('')}</div>
        </div>` : ''}

        <div class="notice ${isActive ? 'warning' : 'success'}">
          ${SF.icon(isActive ? 'shield-alert' : 'shield-check')}
          <div>${isActive
            ? 'Deactivation is enforced by the sign-in guard. Passwords and sessions are stored on this computer and are not production-grade security.'
            : 'This account is currently blocked from signing in. Reactivating restores access with the existing password.'}</div>
        </div>
        <p class="inline-note mt-12">${SF.icon('flask-conical')} Account record.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Close</button>
        ${isSelf ? '<span class="badge badge-outline">Signed in as this administrator</span>' : `<button type="button" class="btn ${isActive ? 'btn-outline-danger' : ''}" data-toggle-user>${SF.icon(isActive ? 'user-x' : 'user-check')} ${isActive ? 'Deactivate' : 'Reactivate'} account</button>`}`
    });

    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-toggle-user]')?.addEventListener('click', () => {
      modal.close();
      toggleUser(u, viewer, api);
    });
  }

  function render(viewer, api) {
    const users = SF.sortBy(SF.Store.all('users'), (u) => new Date(u.createdAt).getTime(), 'desc');
    const active = users.filter((u) => u.active !== false);
    const businesses = users.filter((u) => u.role === 'business');
    const operators = users.filter((u) => u.role === 'operator');
    const admins = users.filter((u) => u.role === 'admin');
    const inactive = users.filter((u) => u.active === false);

    const html = `
      ${SF.pageHead({
        title: 'User management',
        subtitle: 'Search accounts, review platform activity and moderate access. Deactivation is enforced by the sign-in guard.',
        icon: 'users',
        actions: `<button type="button" class="btn btn-secondary" id="exportUsersBtn">${SF.icon('download')} Export users</button>
                  <a class="btn" href="${SF.basePath()}admin/dashboard.html">${SF.icon('layout-dashboard')} Overview</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Registered accounts', value: SF.num(users.length), icon: 'users', foot: `${SF.icon('check-circle-2')} ${active.length} active · ${inactive.length} deactivated` }),
        SF.statCard({ label: 'Owner accounts', value: SF.num(businesses.length), icon: 'briefcase', tone: 'blue', foot: `${SF.icon('package')} ${SF.Store.where('freights', (f) => businesses.some((u) => u.id === f.businessId)).length} freight records` }),
        SF.statCard({ label: 'Driver accounts', value: SF.num(operators.length), icon: 'truck', tone: 'green', foot: `${SF.icon('container')} ${SF.Store.where('vehicles', (v) => operators.some((u) => u.id === v.operatorId)).length} listed vehicles` }),
        SF.statCard({ label: 'Administrators', value: SF.num(admins.length), icon: 'shield-check', tone: 'amber', foot: `${SF.icon('user-x')} ${inactive.length} account${inactive.length === 1 ? '' : 's'} blocked` })
      ])}

      <div class="tabs" role="tablist" aria-label="Account groups">
        ${TABS.map((t) => `<button type="button" class="tab" role="tab" data-utab="${t.id}" aria-selected="false">
          ${SF.icon(t.icon)} ${SF.escapeHtml(t.label)} <span class="tab-count">${users.filter(t.match).length}</span>
        </button>`).join('')}
      </div>

      <section class="card">
        <div class="card-head">
          <div><h3 id="userTableTitle">All accounts</h3><p id="userTableSub">Every owner, driver and administrator in the dataset</p></div>
          <span class="badge badge-outline">${SF.icon('shield-check')} Admin console</span>
        </div>
        <div id="adminUsersTable"></div>
      </section>

      
    `;

    setTimeout(() => {
      const mount = document.getElementById('adminUsersTable');
      if (!mount) return;
      let currentTab = tabFromQuery();
      let table = null;

      const rowsFor = (tabId) => {
        const def = TABS.find((t) => t.id === tabId) || TABS[0];
        return users.filter(def.match);
      };

      const heading = {
        'tab-all': ['All accounts', 'Every owner, driver and administrator in the dataset'],
        'tab-business': ['Owner accounts', 'Freight owners who post requests and confirm bookings'],
        'tab-operator': ['Drivers', 'Drivers who list vehicles, apply for freight and deliver shipments'],
        'tab-admin': ['Administrators', 'Platform moderators with access to this console'],
        'tab-inactive': ['Deactivated accounts', 'Accounts blocked from signing in until reactivated']
      };

      const setActiveTab = (tabId) => {
        currentTab = tabId;
        SF.$$('[data-utab]').forEach((btn) => {
          const on = btn.getAttribute('data-utab') === tabId;
          btn.classList.toggle('active', on);
          btn.setAttribute('aria-selected', String(on));
        });
        const url = new URL(location.href);
        url.searchParams.set('tab', tabId);
        history.replaceState(null, '', url.pathname + url.search + url.hash);
        const copy = heading[tabId] || heading['tab-all'];
        const title = document.getElementById('userTableTitle');
        const sub = document.getElementById('userTableSub');
        if (title) title.textContent = copy[0];
        if (sub) sub.textContent = copy[1];
        if (table) table.refresh(rowsFor(tabId));
      };

      const columns = [
        {
          label: 'Account', key: 'company', sortable: true,
          render: (u) => `<div class="flex items-center gap-8">
            <span class="lr-icon" style="width:31px;height:31px;background:var(--burgundy-tint);color:var(--burgundy);font-weight:700;font-size:10.5px;border-radius:8px;display:grid;place-items:center;flex:none">${SF.escapeHtml(SF.initials(u.company || u.name))}</span>
            <div><b class="small">${SF.escapeHtml(u.company || u.name)}</b><div class="tiny muted">${SF.escapeHtml(u.name)} · <span class="mono-id">${SF.escapeHtml(u.id)}</span></div></div>
          </div>`
        },
        {
          label: 'Role', key: 'role', sortable: true,
          render: (u) => `<span class="badge ${u.role === 'admin' ? 'badge-burgundy' : u.role === 'operator' ? 'badge-info' : 'badge-outline'}">${SF.icon(SF.ROLES[u.role] ? SF.ROLES[u.role].icon : 'user')} ${SF.escapeHtml(SF.ROLES[u.role] ? SF.ROLES[u.role].label : u.role)}</span>`
        },
        {
          label: 'Contact', key: 'email',
          render: (u) => `<div><span class="small">${SF.escapeHtml(u.email)}</span><div class="tiny muted">${SF.escapeHtml(u.phone || 'No phone')} · ${SF.escapeHtml(u.city || 'City not set')}</div></div>`
        },
        {
          label: 'Records', key: 'records', align: 'right',
          render: (u) => {
            const c = relatedCounts(u);
            return u.role === 'admin'
              ? '<span class="tiny muted">Platform access</span>'
              : `<div class="small"><b>${c.primary}</b> ${SF.escapeHtml(c.primaryLabel.toLowerCase())}</div><div class="tiny muted">${c.secondary} ${SF.escapeHtml(c.secondaryLabel.toLowerCase())}</div>`;
          }
        },
        { label: 'Joined', key: 'createdAt', sortable: true, render: (u) => `<span class="small">${SF.fmtDate(u.createdAt)}</span><div class="tiny muted">${SF.relTime(u.createdAt)}</div>` },
        { label: 'Status', key: 'active', sortable: true, render: (u) => u.active === false ? '<span class="badge badge-error"><span class="dot"></span>Deactivated</span>' : '<span class="badge badge-success"><span class="dot"></span>Active</span>' },
        {
          label: '', key: 'actions', align: 'right',
          render: (u) => {
            const self = u.id === viewer.id;
            return `<div class="flex gap-4 justify-end flex-wrap">
              <button type="button" class="btn btn-secondary btn-sm" data-uact="view" data-id="${SF.attr(u.id)}">Details</button>
              ${self ? '<span class="badge badge-outline">You</span>' : `<button type="button" class="btn ${u.active === false ? '' : 'btn-outline-danger'} btn-sm" data-uact="toggle" data-id="${SF.attr(u.id)}">${u.active === false ? 'Reactivate' : 'Deactivate'}</button>`}
            </div>`;
          }
        }
      ];

      setActiveTab(currentTab);

      table = SF.table({
        mount,
        rows: rowsFor(currentTab),
        pageSize: 8,
        search: { placeholder: 'Search company, name, email, role or city…', fields: ['company', 'name', 'email', 'phone', 'role', 'city', 'id'] },
        filters: [
          {
            key: 'status', label: 'Account status',
            options: [
              { value: '', label: 'All statuses' },
              { value: 'active', label: 'Active only' },
              { value: 'inactive', label: 'Deactivated only' }
            ],
            apply: (row, value) => (value === 'active' ? row.active !== false : row.active === false)
          },
          {
            key: 'city', label: 'City',
            options: [{ value: '', label: 'All cities' }].concat(SF.unique(SF.Store.all('users').map((u) => u.city).filter(Boolean)).sort().map((c) => ({ value: c, label: c }))),
            apply: (row, value) => row.city === value
          }
        ],
        columns,
        empty: {
          icon: 'users', title: 'No accounts in this view',
          text: 'Try a different search, status or city filter.'
        },
        onRowClick: (u) => openUser(u, viewer, api)
      });

      SF.$$('[data-utab]').forEach((btn) => {
        btn.addEventListener('click', () => setActiveTab(btn.getAttribute('data-utab')));
      });

      mount.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-uact]');
        if (!btn) return;
        e.stopPropagation();
        const u = SF.Store.find('users', btn.getAttribute('data-id'));
        if (!u) return;
        if (btn.getAttribute('data-uact') === 'view') openUser(u, viewer, api);
        if (btn.getAttribute('data-uact') === 'toggle') toggleUser(u, viewer, api);
      });

      document.getElementById('exportUsersBtn')?.addEventListener('click', () => exportUsers(table ? table.filtered() : users));

      const q = SF.param('q');
      if (q) {
        const input = mount.querySelector('[data-table-search]');
        if (input) { input.value = q; input.dispatchEvent(new Event('input')); }
      }
    }, 0);

    return html;
  }

  SF.Page.boot('admin', render);
})(window.SF);
