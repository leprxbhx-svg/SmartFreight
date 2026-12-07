/* ==========================================================================
   SmartFreight — dashboard shell (sidebar, topbar, navigation, global search)
   ========================================================================== */
(function (SF) {
  'use strict';

  const NAV = {
    business: [
      {
        label: 'Freight workspace', items: [
          { key: 'overview', href: 'business/dashboard.html', label: 'Overview', icon: 'layout-dashboard' },
          { key: 'create-freight', href: 'business/create-freight.html', label: 'Create Freight', icon: 'package-plus' },
          { key: 'shipments', href: 'business/shipments.html', label: 'My Shipments', icon: 'package' },
          { key: 'matching', href: 'business/matching.html', label: 'Freight Matching', icon: 'sparkles', badge: () => SF.Store.stats().openFreights || null }
        ]
      },
      {
        label: 'Network', items: [
          { key: 'providers', href: 'business/providers.html', label: 'Transport Partners', icon: 'truck' },
          { key: 'tracking', href: 'business/tracking.html', label: 'Shipment Tracking', icon: 'map-pin' },
          { key: 'bookings', href: 'business/bookings.html', label: 'Booking History', icon: 'history', badge: () => SF.Store.stats().pendingBookings || null }
        ]
      },
      {
        label: 'Account', items: [
          { key: 'profile', href: 'business/profile.html', label: 'Owner Profile', icon: 'building-2' },
          { key: 'support', href: 'contact.html', label: 'Support & Contact', icon: 'life-buoy' }
        ]
      }
    ],
    operator: [
      {
        label: 'Fleet workspace', items: [
          { key: 'overview', href: 'operator/dashboard.html', label: 'Overview', icon: 'layout-dashboard' },
          { key: 'vehicles', href: 'operator/vehicles.html', label: 'My Vehicles', icon: 'container' },
          { key: 'available-freight', href: 'operator/available-freight.html', label: 'Available Freight', icon: 'package-search', badge: () => SF.Store.stats().openFreights || null },
          { key: 'matching', href: 'operator/matching.html', label: 'Smart Matching', icon: 'sparkles' }
        ]
      },
      {
        label: 'Operations', items: [
          { key: 'bookings', href: 'operator/bookings.html', label: 'My Bookings', icon: 'clipboard-list', badge: () => {
            const u = SF.Store.currentUser();
            return u ? SF.Store.where('bookings', (b) => b.operatorId === u.id && b.status === 'requested').length || null : null;
          } },
          { key: 'deliveries', href: 'operator/deliveries.html', label: 'Delivery Management', icon: 'route' },
          { key: 'earnings', href: 'operator/earnings.html', label: 'Earnings Overview', icon: 'wallet' }
        ]
      },
      {
        label: 'Account', items: [
          { key: 'profile', href: 'operator/profile.html', label: 'Driver Profile', icon: 'user-round' },
          { key: 'support', href: 'contact.html', label: 'Support & Contact', icon: 'life-buoy' }
        ]
      }
    ],
    admin: [
      {
        label: 'Platform', items: [
          { key: 'overview', href: 'admin/dashboard.html', label: 'Platform Overview', icon: 'layout-dashboard' },
          { key: 'users', href: 'admin/users.html', label: 'User Management', icon: 'users' },
          { key: 'freight', href: 'admin/freight.html', label: 'Freight Management', icon: 'package' },
          { key: 'vehicles', href: 'admin/vehicles.html', label: 'Vehicle Management', icon: 'container' },
          { key: 'bookings', href: 'admin/bookings.html', label: 'Booking Management', icon: 'clipboard-list' }
        ]
      },
      {
        label: 'Insights', items: [
          { key: 'analytics', href: 'admin/analytics.html', label: 'Analytics', icon: 'bar-chart-3' },
          { key: 'reports', href: 'admin/reports.html', label: 'Reports', icon: 'file-text' }
        ]
      },
      {
        label: 'System', items: [
          { key: 'settings', href: 'admin/settings.html', label: 'Settings', icon: 'settings' }
        ]
      }
    ]
  };

  const PROMO = {
    business: {
      tag: 'Smart matching', icon: 'sparkles',
      title: 'Better vehicle utilisation',
      text: 'Compare route, capacity and availability before you book.',
      link: 'business/matching.html', linkText: 'Run a match'
    },
    operator: {
      tag: 'Return loads', icon: 'repeat',
      title: 'Avoid empty return trips',
      text: 'Find geographically compatible freight for your return journey.',
      link: 'operator/available-freight.html?return=1', linkText: 'View suggestions'
    },
    admin: {
      tag: 'Local storage', icon: 'database',
      title: 'Browser dataset',
      text: 'Sample records can be restored from platform settings.',
      link: 'admin/settings.html', linkText: 'Data settings'
    }
  };

  function currentFile() {
    const parts = location.pathname.split('/').filter(Boolean);
    return parts.slice(-2).join('/');
  }

  function userInitials(user) { return SF.initials(user.company || user.name); }

  function navMarkup(role) {
    return NAV[role].map((group) => `
      <div class="nav-group">
        <div class="nav-group-label">${SF.escapeHtml(group.label)}</div>
        ${group.items.map((item) => {
          const href = SF.basePath() + item.href;
          const active = currentFile() === item.href;
          let badge = '';
          if (item.badge) {
            try {
              const n = item.badge();
              if (n) badge = `<span class="nav-count">${n}</span>`;
            } catch (e) { /* ignore badge errors */ }
          }
          return `<a class="nav-item ${active ? 'active' : ''}" href="${href}" data-nav-key="${item.key}" ${active ? 'aria-current="page"' : ''}>
            ${SF.icon(item.icon)}<span class="nav-label">${SF.escapeHtml(item.label)}</span>${badge}
          </a>`;
        }).join('')}
      </div>`).join('');
  }

  function promoMarkup(role) {
    const p = PROMO[role];
    return `<div class="sidebar-promo">
      <span class="sp-tag">${SF.icon(p.icon)} ${SF.escapeHtml(p.tag)}</span>
      <b>${SF.escapeHtml(p.title)}</b>
      <span>${SF.escapeHtml(p.text)}</span>
      <a href="${SF.basePath() + p.link}">${SF.escapeHtml(p.linkText)} ${SF.icon('arrow-right')}</a>
    </div>`;
  }

  function roleSwitchMarkup(role) {
    if (role === 'admin') return '';
    const target = role === 'business' ? 'operator' : 'business';
    const targetLabel = target === 'operator' ? 'Driver' : 'Owner';
    const icon = target === 'operator' ? 'truck' : 'briefcase';
    return `<button type="button" class="btn btn-secondary btn-sm role-switch" data-switch-role="${target}" title="Switch this browser between owner and driver workspaces">${SF.icon(icon)}<span class="rs-label">Switch to ${targetLabel}</span></button>`;
  }

  function topbarMarkup(user) {
    return `
      <button type="button" class="icon-btn topbar-toggle" id="sidebarToggle" aria-label="Collapse or expand navigation" aria-expanded="false" title="Collapse or expand navigation">${SF.icon('menu')}</button>
      <a class="brand brand-mini" href="${SF.Auth.roleHome(user.role)}" style="display:none;font-size:14px">
        <span class="brand-mark" aria-hidden="true">${SF.icon('truck')}</span>
        <span class="brand-text">SmartFreight</span>
      </a>
      <div class="topbar-search">
        ${SF.icon('search')}
        <input type="search" id="globalSearch" placeholder="Search freight, bookings, vehicles…" aria-label="Search SmartFreight" autocomplete="off">
        <kbd>Ctrl K</kbd>
        <div class="dropdown-menu" id="searchResults" hidden style="left:0;right:auto;width:100%;max-height:360px;overflow-y:auto"></div>
      </div>
      <div class="topbar-right">
        ${roleSwitchMarkup(user.role)}
        <span class="badge badge-outline role-badge" title="Data is stored in this browser">${SF.icon('server')} Browser app</span>
        ${SF.Notifications.menu(user)}
        <span class="topbar-divider"></span>
        <div class="dropdown" data-dropdown="user">
          <button type="button" class="topbar-user" id="userMenuToggle" aria-haspopup="true" aria-expanded="false">
            <span class="tu-av">${userInitials(user)}</span>
            <span class="tu-meta">
              <b>${SF.escapeHtml(user.company || user.name)}</b>
              <span>${SF.ROLES[user.role].label}</span>
            </span>
            ${SF.icon('chevron-down')}
          </button>
          <div class="dropdown-menu sm" id="userMenu" hidden>
            <div class="menu-label">${SF.escapeHtml(user.name)}</div>
            <a class="menu-item" href="${roleProfile(user.role)}">${SF.icon('user-round')} Account profile</a>
            <a class="menu-item" href="${SF.basePath()}about.html">${SF.icon('info')} About SmartFreight</a>
            ${user.role === 'admin' ? `<a class="menu-item" href="${SF.basePath()}admin/settings.html">${SF.icon('settings')} Platform settings</a>` : ''}
            <a class="menu-item" href="${SF.basePath()}contact.html">${SF.icon('life-buoy')} Help & support</a>
            <div class="menu-sep"></div>
            <button type="button" class="menu-item danger" data-logout>${SF.icon('log-out')} Sign out</button>
          </div>
        </div>
      </div>`;
  }

  function roleProfile(role) {
    return `${SF.basePath()}${role}/${role === 'admin' ? 'settings' : 'profile'}.html`;
  }

  const SFLayout = {
    NAV,
    user: null,

    init() {
      const role = document.body.getAttribute('data-role');
      const user = SF.Auth.current();
      if (!role || !user) return null;
      this.user = user;
      const main = document.getElementById('sf-shell');
      if (!main) return null;
      const collapsed = localStorage.getItem('sf.sidebar.collapsed') === '1';
      if (collapsed) document.body.classList.add('sidebar-collapsed');

      main.innerHTML = `
        <div class="app-shell">
          <aside class="sidebar" id="sfSidebar" aria-label="Main navigation">
            <div class="sidebar-head">
              <a class="brand" href="${SF.Auth.roleHome(role)}">
                <span class="brand-mark" aria-hidden="true">${SF.icon('truck')}</span>
                <span class="brand-text">SmartFreight<small>${role === 'admin' ? 'Platform console' : 'Logistics platform'}</small></span>
              </a>
              <button type="button" class="sidebar-close" id="sidebarClose" aria-label="Close navigation">${SF.icon('x')}</button>
            </div>
            ${role === 'admin' ? '' : `<div class="sidebar-switch">${roleSwitchMarkup(role)}<span class="sidebar-switch-hint">${role === 'business' ? 'Viewing as Owner' : 'Viewing as Driver'} · same browser data</span></div>`}
            <div class="sidebar-scroll">${navMarkup(role)}</div>
            <div class="sidebar-foot">
              ${promoMarkup(role)}
              <div class="sidebar-user">
                <span class="su-av">${userInitials(user)}</span>
                <div class="su-meta">
                  <b>${SF.escapeHtml(user.name)}</b>
                  <span>${SF.escapeHtml(user.company || SF.ROLES[user.role].label)}</span>
                </div>
                <button type="button" class="su-logout" data-logout aria-label="Sign out" title="Sign out">${SF.icon('log-out')}</button>
              </div>
            </div>
          </aside>
          <div class="sidebar-overlay" id="sidebarOverlay"></div>
          <div class="main">
            <header class="topbar">${topbarMarkup(user)}</header>
            <main class="page" id="pageContent"></main>
            <footer class="footer-bottom no-print" style="border-top:1px solid var(--border);padding:14px 26px;background:#fff">
              <span>SmartFreight · ${new Date().getFullYear()} · Data stored in this browser</span>
              <span class="fb-links"><a href="${SF.basePath()}about.html">About</a><a href="${SF.basePath()}contact.html">Contact</a><a href="${SF.basePath()}index.html">Public site</a></span>
            </footer>
          </div>
        </div>`;

      this.bind(user);
      SF.icons();
      SF.Auth.noticeFromQuery();
      return user;
    },

    bind(user) {
      const toggle = document.getElementById('sidebarToggle');
      const overlay = document.getElementById('sidebarOverlay');
      const sidebar = document.getElementById('sfSidebar');
      const closeBtn = document.getElementById('sidebarClose');

      const openSidebar = (open) => {
        document.body.classList.toggle('sidebar-open', open);
        toggle?.setAttribute('aria-expanded', String(open));
      };
      toggle?.addEventListener('click', () => {
        if (window.innerWidth <= 1024) openSidebar(!document.body.classList.contains('sidebar-open'));
        else {
          document.body.classList.toggle('sidebar-collapsed');
          localStorage.setItem('sf.sidebar.collapsed', document.body.classList.contains('sidebar-collapsed') ? '1' : '0');
        }
      });
      closeBtn?.addEventListener('click', () => openSidebar(false));
      overlay?.addEventListener('click', () => openSidebar(false));
      window.addEventListener('resize', () => { if (window.innerWidth > 1024) openSidebar(false); });

      /* user menu */
      const userToggle = document.getElementById('userMenuToggle');
      const userMenu = document.getElementById('userMenu');
      userToggle?.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = userMenu.hidden;
        document.querySelectorAll('.dropdown-menu').forEach((m) => { m.hidden = true; });
        userMenu.hidden = !open;
        userToggle.setAttribute('aria-expanded', String(open));
      });
      userMenu?.addEventListener('click', (e) => e.stopPropagation());
      document.addEventListener('click', () => {
        if (userMenu && !userMenu.hidden) {
          userMenu.hidden = true;
          userToggle?.setAttribute('aria-expanded', 'false');
        }
      });

      SF.$$('[data-logout]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.preventDefault();
          const ok = await SF.confirm({
            title: 'Sign out of SmartFreight?',
            message: 'You will be returned to the sign-in page. Your data stays saved in this browser.',
            confirmText: 'Sign out', icon: 'log-out'
          });
          if (ok) SF.Auth.logout();
        });
      });

      SF.Notifications.bind(user);

      /* global search */
      const input = document.getElementById('globalSearch');
      const results = document.getElementById('searchResults');
      if (input && results) {
        const go = (href) => { location.href = href; };
        const render = (term) => {
          if (!term.trim()) { results.hidden = true; return; }
          const items = this.search(term, user);
          results.innerHTML = items.length ? `
            <div class="menu-label">Results for “${SF.escapeHtml(SF.truncate(term, 28))}”</div>
            ${items.map((it) => `<a class="menu-item" href="${it.href}">
              ${SF.icon(it.icon)}
              <span class="flex-1" style="min-width:0"><span style="display:block;font-weight:600;font-size:12px">${SF.escapeHtml(it.label)}</span>
              <span style="display:block;font-size:10.5px;color:var(--muted)">${SF.escapeHtml(it.sub)}</span></span>
            </a>`).join('')}`
            : `<div class="empty-state" style="padding:22px 16px"><div class="es-icon">${SF.icon('search-x')}</div><h4>No matches</h4><p>Try a freight ID, city, company or registration number.</p></div>`;
          results.hidden = false;
          SF.icons();
        };
        input.addEventListener('input', SF.debounce(() => render(input.value), 220));
        input.addEventListener('focus', () => { if (input.value.trim()) render(input.value); });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const first = results.querySelector('a');
            if (first) go(first.getAttribute('href'));
          }
          if (e.key === 'Escape') { results.hidden = true; input.blur(); }
        });
        input.addEventListener('click', (e) => e.stopPropagation());
        results.addEventListener('click', (e) => e.stopPropagation());
        document.addEventListener('click', () => { results.hidden = true; });
        document.addEventListener('keydown', (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            input.focus();
            input.select();
          }
        });
      }

      this.bindRoleSwitch();
      SF.Store.on(() => this.refreshNav());
    },

    bindRoleSwitch() {
      SF.$$('[data-switch-role]').forEach((btn) => {
        if (btn.dataset.switchBound) return;
        btn.dataset.switchBound = '1';
        btn.addEventListener('click', async (e) => {
          e.preventDefault();
          const target = btn.getAttribute('data-switch-role');
          if (!target) return;
          const original = btn.innerHTML;
          btn.disabled = true;
          btn.innerHTML = `${SF.icon('loader')}<span class="rs-label">Switching…</span>`;
          SF.icons();
          try {
            await SF.Api.switchToRole(target);
            location.href = SF.Auth.roleHome(target);
          } catch (err) {
            btn.disabled = false;
            btn.innerHTML = original;
            SF.icons();
            SF.toast('Switch failed', (err && err.message) || 'Unable to switch role.', 'error');
          }
        });
      });
    },

    search(term, user) {
      const items = [];
      const base = SF.basePath();
      const t = term.toLowerCase();
      const add = (label, sub, href, icon) => items.push({ label, sub, href: base + href, icon });

      const freights = SF.Store.userFreights(user.id, user.role);
      freights.forEach((f) => {
        if (`${f.id} ${f.title} ${f.pickupCity} ${f.deliveryCity} ${f.cargoType}`.toLowerCase().includes(t)) {
          add(`${f.id} · ${f.title}`, `${f.pickupCity} → ${f.deliveryCity} · ${SF.money(f.budget)}`,
            user.role === 'business' ? 'business/shipments.html?q=' + encodeURIComponent(f.id)
              : user.role === 'admin' ? 'admin/freight.html?q=' + encodeURIComponent(f.id)
                : 'operator/available-freight.html?q=' + encodeURIComponent(f.id), 'package');
        }
      });
      const bookings = SF.Store.userBookings(user.id, user.role);
      bookings.slice(0, 60).forEach((b) => {
        if (`${b.id} ${b.trackingId} ${b.status} ${b.driverName || ''}`.toLowerCase().includes(t)) {
          add(`${b.id} · ${b.trackingId}`, `${SF.statusMeta(b.status).label} · ${b.driverName || 'Driver pending'}`,
            user.role === 'business' ? 'business/tracking.html?id=' + b.id
              : user.role === 'admin' ? 'admin/bookings.html?q=' + encodeURIComponent(b.id)
                : 'operator/deliveries.html?q=' + encodeURIComponent(b.id), 'clipboard-list');
        }
      });
      if (user.role !== 'business') {
        const vehicles = user.role === 'admin' ? SF.Store.all('vehicles') : SF.Store.operatorVehicles(user.id);
        vehicles.forEach((v) => {
          if (`${v.reg} ${v.type} ${v.location}`.toLowerCase().includes(t)) {
            add(`${v.reg} · ${v.type}`, `${v.capacity} t · ${v.location} · ${v.available ? 'Available' : 'Unavailable'}`,
              user.role === 'admin' ? 'admin/vehicles.html?q=' + encodeURIComponent(v.reg) : 'operator/vehicles.html?q=' + encodeURIComponent(v.reg), 'container');
          }
        });
      }
      if (user.role === 'admin') {
        SF.Store.all('users').forEach((u) => {
          if (`${u.name} ${u.company} ${u.email} ${u.role}`.toLowerCase().includes(t)) {
            add(u.company || u.name, `${SF.ROLES[u.role].label} · ${u.email}`, 'admin/users.html?q=' + encodeURIComponent(u.email), 'users');
          }
        });
      }
      return items.slice(0, 8);
    },

    refreshTopbar() {
      if (!this.user) return;
      const right = document.querySelector('.topbar-right');
      if (!right) return;
      const user = SF.Store.find('users', this.user.id) || this.user;
      right.innerHTML = `
        ${roleSwitchMarkup(user.role)}
        <span class="badge badge-outline role-badge" title="Data is stored in this browser">${SF.icon('server')} Browser app</span>
        ${SF.Notifications.menu(user)}
        <span class="topbar-divider"></span>
        <div class="dropdown" data-dropdown="user">
          <button type="button" class="topbar-user" id="userMenuToggle" aria-haspopup="true" aria-expanded="false">
            <span class="tu-av">${userInitials(user)}</span>
            <span class="tu-meta"><b>${SF.escapeHtml(user.company || user.name)}</b><span>${SF.ROLES[user.role].label}</span></span>
            ${SF.icon('chevron-down')}
          </button>
          <div class="dropdown-menu sm" id="userMenu" hidden>
            <div class="menu-label">${SF.escapeHtml(user.name)}</div>
            <a class="menu-item" href="${roleProfile(user.role)}">${SF.icon('user-round')} Account profile</a>
            <a class="menu-item" href="${SF.basePath()}about.html">${SF.icon('info')} About SmartFreight</a>
            <a class="menu-item" href="${SF.basePath()}contact.html">${SF.icon('life-buoy')} Help & support</a>
            <div class="menu-sep"></div>
            <button type="button" class="menu-item danger" data-logout>${SF.icon('log-out')} Sign out</button>
          </div>
        </div>`;
      const toggle = document.getElementById('userMenuToggle');
      const menu = document.getElementById('userMenu');
      toggle?.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = menu.hidden;
        document.querySelectorAll('.dropdown-menu').forEach((m) => { m.hidden = true; });
        menu.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
      });
      menu?.addEventListener('click', (e) => e.stopPropagation());
      SF.$$('[data-logout]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.preventDefault();
          const ok = await SF.confirm({ title: 'Sign out of SmartFreight?', message: 'You will be returned to the sign-in page.', confirmText: 'Sign out', icon: 'log-out' });
          if (ok) SF.Auth.logout();
        });
      });
      SF.Notifications.bind(user);
      this.bindRoleSwitch();
      this.refreshNav();
      SF.icons();
    },

    refreshNav() {
      const role = document.body.getAttribute('data-role');
      if (!role) return;
      const host = document.querySelector('.sidebar-scroll');
      if (!host) return;
      const scrollTop = host.scrollTop;
      host.innerHTML = navMarkup(role);
      host.scrollTop = scrollTop;
      SF.icons();
    }
  };

  /* ------------------------------ Page header ----------------------------- */
  SF.pageHead = function ({ title, subtitle, actions, crumbs, icon }) {
    const base = SF.basePath();
    const trail = (crumbs && crumbs.length ? crumbs : [{ label: 'Dashboard', href: SF.Auth.roleHome(document.body.getAttribute('data-role')) }]);
    return `<div class="page-head">
      <div class="ph-left">
        <nav class="page-breadcrumb" aria-label="Breadcrumb">
          <a href="${base}index.html">SmartFreight</a>
          ${trail.map((c) => `${SF.icon('chevron-right')}${c.href ? `<a href="${c.href}">${SF.escapeHtml(c.label)}</a>` : `<span>${SF.escapeHtml(c.label)}</span>`}`).join('')}
        </nav>
        <h1>${icon ? SF.icon(icon) + ' ' : ''}${SF.escapeHtml(title)}</h1>
        ${subtitle ? `<p>${subtitle}</p>` : ''}
      </div>
      ${actions ? `<div class="page-actions">${actions}</div>` : ''}
    </div>`;
  };

  SF.demoNote = function (text) {
    return `<div class="notice mt-16">${SF.icon('info')}<div>${text || 'Records are stored in this browser. Scores and distance estimates are decision aids, not guarantees.'}</div></div>`;
  };

  window.SFLayout = SFLayout;
  SF.Layout = SFLayout;
})(window.SF);
