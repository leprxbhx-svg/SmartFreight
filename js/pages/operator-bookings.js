/* ==========================================================================
   SmartFreight — operator: applications, active bookings & trip history
   ========================================================================== */
(function (SF) {
  'use strict';

  const TABS = [
    { id: 'tab-requests', label: 'Applications', icon: 'clock', match: (b) => b.status === 'requested' },
    { id: 'tab-active', label: 'Active bookings', icon: 'truck', match: (b) => SF.Booking.ACTIVE.includes(b.status) },
    { id: 'tab-completed', label: 'Completed', icon: 'check-circle-2', match: (b) => b.status === 'delivered' },
    { id: 'tab-closed', label: 'Declined & cancelled', icon: 'x-circle', match: (b) => ['cancelled', 'rejected'].includes(b.status) },
    { id: 'tab-all', label: 'All bookings', icon: 'history', match: () => true }
  ];

  function tabFromQuery() {
    const q = SF.param('tab');
    return TABS.some((t) => t.id === q) ? q : 'tab-requests';
  }

  function render(user, api) {
    const bookings = SF.Booking.forOperator(user.id);
    const requested = bookings.filter((b) => b.status === 'requested');
    const active = bookings.filter((b) => SF.Booking.ACTIVE.includes(b.status));
    const delivered = bookings.filter((b) => b.status === 'delivered');
    const closed = bookings.filter((b) => ['cancelled', 'rejected'].includes(b.status));
    const earnings = SF.Booking.earnings(user.id);

    const html = `
      ${SF.pageHead({
        title: 'My bookings',
        subtitle: 'Follow every application from submission to delivery. Applications are not bookings until an owner confirms one of them.',
        icon: 'clipboard-list',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}operator/available-freight.html">${SF.icon('package-search')} Find freight</a>
                  <a class="btn" href="${SF.basePath()}operator/deliveries.html">${SF.icon('route')} Manage deliveries</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Pending applications', value: SF.num(requested.length), icon: 'clock', tone: 'amber', feature: requested.length > 0, foot: requested.length ? `${SF.icon('bell')} Waiting on owner decisions` : `${SF.icon('check')} Nothing pending` }),
        SF.statCard({ label: 'Active bookings', value: SF.num(active.length), icon: 'truck', tone: 'blue', foot: `${SF.icon('navigation')} Confirmed to in transit` }),
        SF.statCard({ label: 'Delivered trips', value: SF.num(delivered.length), icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('wallet')} ${SF.moneyShort(earnings.gross)} illustrative value` }),
        SF.statCard({ label: 'Declined / cancelled', value: SF.num(closed.length), icon: 'x-circle', tone: 'grey', foot: `${SF.icon('archive')} Closed without delivery` })
      ])}

      <div class="tabs" role="tablist" aria-label="Booking groups">
        ${TABS.map((t) => {
          const count = bookings.filter(t.match).length;
          return `<button type="button" class="tab" role="tab" data-otab="${t.id}" aria-selected="false">
            ${SF.icon(t.icon)} ${SF.escapeHtml(t.label)} <span class="tab-count">${count}</span>
          </button>`;
        }).join('')}
      </div>

      <section class="card">
        <div class="card-head">
          <div><h3 id="operatorBookingTitle">Applications</h3><p id="operatorBookingSub">Requests you have sent to owners</p></div>
          <span class="badge badge-outline">${SF.icon('flask-conical')} Bookings</span>
        </div>
        <div id="operatorBookingsTable"></div>
      </section>

      
    `;

    setTimeout(() => {
      const mount = document.getElementById('operatorBookingsTable');
      if (!mount) return;
      let currentTab = tabFromQuery();
      let table = null;

      const rowsFor = (tabId) => {
        const def = TABS.find((t) => t.id === tabId) || TABS[0];
        return bookings.filter(def.match);
      };

      const setHeading = (tabId) => {
        const copy = {
          'tab-requests': ['Applications', 'Requests you have sent to owners'],
          'tab-active': ['Active bookings', 'Confirmed trips moving through the delivery stages'],
          'tab-completed': ['Completed trips', 'Delivered bookings and historical records'],
          'tab-closed': ['Declined & cancelled', 'Applications and bookings that did not proceed'],
          'tab-all': ['All bookings', 'Every application, active trip and historical record']
        }[tabId] || ['Applications', 'Requests you have sent to owners'];
        const title = document.getElementById('operatorBookingTitle');
        const sub = document.getElementById('operatorBookingSub');
        if (title) title.textContent = copy[0];
        if (sub) sub.textContent = copy[1];
      };

      const setActiveTab = (tabId) => {
        currentTab = tabId;
        SF.$$('[data-otab]').forEach((btn) => {
          const on = btn.getAttribute('data-otab') === tabId;
          btn.classList.toggle('active', on);
          btn.setAttribute('aria-selected', String(on));
        });
        const url = new URL(location.href);
        url.searchParams.set('tab', tabId);
        history.replaceState(null, '', url.pathname + url.search + url.hash);
        setHeading(tabId);
        if (table) table.refresh(rowsFor(tabId));
      };

      const columns = [
        {
          label: 'Booking', key: 'id', sortable: true,
          render: (b) => `<div><b class="small mono">${SF.escapeHtml(b.id)}</b><div class="mono-id">${SF.escapeHtml(b.trackingId)}</div></div>`
        },
        {
          label: 'Freight & route', key: 'freightId', sortable: true,
          render: (b) => {
            const f = SF.Store.find('freights', b.freightId);
            if (!f) return '<span class="muted">Freight removed</span>';
            return `<div><b class="small">${SF.escapeHtml(f.title)}</b>
              <div class="tiny muted">${SF.escapeHtml(f.id)} · ${SF.escapeHtml(f.pickupCity)} → ${SF.escapeHtml(f.deliveryCity)}</div></div>`;
          }
        },
        {
          label: 'Owner', key: 'businessId',
          render: (b) => `<div><b class="small">${SF.escapeHtml(SF.userName(b.businessId))}</b>
            <div class="tiny muted">${SF.escapeHtml((SF.Store.find('users', b.businessId) || {}).city || '')}</div></div>`
        },
        {
          label: 'Vehicle & driver', key: 'vehicleId',
          render: (b) => {
            const v = SF.Store.find('vehicles', b.vehicleId);
            return `<div><b class="small mono">${SF.escapeHtml(v ? v.reg : 'Vehicle removed')}</b>
              <div class="tiny muted">${SF.escapeHtml(b.driverName || 'Driver not assigned')}</div></div>`;
          }
        },
        {
          label: 'Score', key: 'score', sortable: true, align: 'right',
          render: (b) => `<span class="badge ${b.score >= 85 ? 'badge-success' : b.score >= 70 ? 'badge-burgundy' : 'badge-warning'}">${b.score}%</span>`
        },
        { label: 'Status', key: 'status', sortable: true, render: (b) => SF.statusBadge(b.status) },
        {
          label: 'Created', key: 'createdAt', sortable: true,
          render: (b) => `<span class="small">${SF.fmtDate(b.createdAt)}</span><div class="tiny muted">${SF.relTime(b.createdAt)}</div>`
        },
        {
          label: '', key: 'actions', align: 'right',
          render: (b) => `<div class="flex gap-4 justify-end flex-wrap">
            <button type="button" class="btn btn-secondary btn-sm" data-act="view" data-id="${SF.attr(b.id)}">Details</button>
            ${b.status === 'requested' ? `<button type="button" class="btn btn-secondary btn-sm" data-act="withdraw" data-id="${SF.attr(b.id)}">Withdraw</button>` : ''}
            ${['confirmed', 'vehicle_assigned'].includes(b.status) ? `<button type="button" class="btn btn-outline-danger btn-sm" data-act="cancel" data-id="${SF.attr(b.id)}">Cancel</button>` : ''}
            ${SF.Booking.ACTIVE.includes(b.status) ? `<a class="btn btn-sm" href="${SF.basePath()}operator/deliveries.html?q=${encodeURIComponent(b.id)}">${SF.icon('route')} Manage</a>` : ''}
          </div>`
        }
      ];

      setActiveTab(currentTab);

      table = SF.table({
        mount,
        rows: rowsFor(currentTab),
        pageSize: 8,
        search: { placeholder: 'Search booking, tracking ID, freight, business, driver…', fields: ['id', 'trackingId', 'freightId', 'businessId', 'driverName', 'status'] },
        columns,
        empty: {
          icon: 'clipboard-list', title: 'No bookings in this group',
          text: 'Apply for open freight and your applications will appear here for tracking.',
          action: `<a class="btn btn-secondary btn-sm mt-8" href="${SF.basePath()}operator/available-freight.html">Find freight</a>`
        },
        onRowClick: (b) => openBooking(b, user, api)
      });

      SF.$$('[data-otab]').forEach((btn) => {
        btn.addEventListener('click', () => setActiveTab(btn.getAttribute('data-otab')));
      });

      mount.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        e.stopPropagation();
        const b = SF.Store.find('bookings', btn.getAttribute('data-id'));
        if (!b) return;
        const act = btn.getAttribute('data-act');
        if (act === 'view') openBooking(b, user, api);
        if (act === 'withdraw') openCancel(b, user, api, 'withdraw');
        if (act === 'cancel') openCancel(b, user, api, 'cancel');
      });

      const q = SF.param('q');
      if (q) {
        const input = mount.querySelector('[data-table-search]');
        if (input) { input.value = q; input.dispatchEvent(new Event('input')); }
      }
    }, 0);

    return html;
  }

  function openCancel(b, user, api, kind) {
    const withdraw = kind === 'withdraw';
    const modal = SF.modal({
      title: withdraw ? `Withdraw ${b.id}?` : `Cancel ${b.id}?`,
      subtitle: `${b.trackingId} · ${withdraw ? 'application not yet confirmed' : 'cancellation before pickup'}`,
      narrow: true,
      body: `<div class="notice warning">${SF.icon('alert-triangle')}<div>${withdraw
        ? 'Withdrawing removes your application from the owner review queue. You can apply again later if the freight is still open.'
        : 'Cancelling a confirmed booking notifies the owner and may return the freight to the open pool. This cannot be undone in this installation.'}</div></div>
        <div class="field mt-16">
          <label class="label" for="operatorCancelReason">Reason <span class="hint">optional</span></label>
          <textarea class="textarea" id="operatorCancelReason" maxlength="160" placeholder="${withdraw ? 'e.g. Vehicle reassigned to another trip.' : 'e.g. Driver unavailable for the pickup window.'}"></textarea>
        </div>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Keep ${withdraw ? 'application' : 'booking'}</button>
        <button type="button" class="btn btn-danger" data-confirm>${SF.icon('x-circle')} ${withdraw ? 'Withdraw application' : 'Cancel booking'}</button>`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-confirm]').addEventListener('click', () => {
      const reason = modal.el.querySelector('#operatorCancelReason').value.trim();
      const res = SF.Booking.cancel(b.id, user, reason || (withdraw ? 'Withdrawn by driver' : 'Cancelled by driver'));
      modal.close();
      if (!res.ok) { SF.toast('Could not update booking', res.error, 'error'); return; }
      SF.toast(withdraw ? 'Application withdrawn' : 'Booking cancelled', `${b.id} was ${withdraw ? 'withdrawn' : 'cancelled'} and the owner was notified.`, 'success');
      api.render();
    });
  }

  function openBooking(b, user, api) {
    const freight = SF.Store.find('freights', b.freightId);
    const vehicle = SF.Store.find('vehicles', b.vehicleId);
    const business = SF.Store.find('users', b.businessId);
    const cancellable = ['requested', 'confirmed', 'vehicle_assigned'].includes(b.status);
    const footer = [
      `<button type="button" class="btn btn-secondary" data-close>Close</button>`,
      cancellable ? `<button type="button" class="btn btn-outline-danger" data-cancel>${SF.icon('x-circle')} ${b.status === 'requested' ? 'Withdraw' : 'Cancel booking'}</button>` : '',
      SF.Booking.ACTIVE.includes(b.status) ? `<a class="btn" href="${SF.basePath()}operator/deliveries.html?q=${encodeURIComponent(b.id)}">${SF.icon('route')} Manage delivery</a>` : ''
    ].filter(Boolean).join('');

    const modal = SF.modal({
      title: 'Booking details',
      subtitle: `${b.id} · ${b.trackingId}`,
      wide: true,
      body: `
        <div class="detail-hero">
          <div class="dh-main">
            <b>${SF.escapeHtml(b.id)}</b>
            <h3>${SF.escapeHtml(freight ? freight.title : 'Freight record')}</h3>
            <span class="tiny muted">${SF.escapeHtml(business ? business.company : 'Owner')} · created ${SF.fmtDate(b.createdAt)}</span>
          </div>
          <div class="text-right">${SF.statusBadge(b.status)}<div class="tiny muted mt-4">Match score ${b.score}%</div></div>
        </div>
        ${freight ? `<div class="detail-section">
          <h4>${SF.icon('route')} Route & schedule</h4>
          ${SF.Page.routeBlock(freight, { addresses: true })}
        </div>` : ''}
        <div class="detail-section">
          <h4>${SF.icon('clipboard-list')} Commercial summary</h4>
          <div class="detail-grid three">
            ${SF.detailItem('Freight', freight ? SF.escapeHtml(freight.id) : '—', 'mono')}
            ${SF.detailItem('Cargo', freight ? SF.escapeHtml(freight.cargoType) : '—')}
            ${SF.detailItem('Weight', freight ? freight.weight + ' t' : '—')}
            ${SF.detailItem('Budget', freight ? SF.money(freight.budget) : '—')}
            ${SF.detailItem('Owner', SF.escapeHtml(business ? business.company : '—'))}
            ${SF.detailItem('Owner contact', SF.escapeHtml(business ? business.phone : '—'))}
            ${SF.detailItem('Vehicle', SF.escapeHtml(vehicle ? vehicle.reg + ' · ' + vehicle.type : 'Removed'))}
            ${SF.detailItem('Driver', SF.escapeHtml(b.driverName || 'Not assigned'))}
            ${SF.detailItem('Tracking ID', SF.escapeHtml(b.trackingId), 'mono')}
          </div>
          ${b.notes ? `<div class="info-panel mt-16"><h4>Your application note</h4><p class="small" style="margin:0">${SF.escapeHtml(b.notes)}</p></div>` : ''}
          ${b.cancellationReason ? `<div class="notice warning mt-12">${SF.icon('x-circle')}<div><b>Cancellation reason:</b> ${SF.escapeHtml(b.cancellationReason)}</div></div>` : ''}
          ${b.rejectionReason ? `<div class="notice warning mt-12">${SF.icon('x-circle')}<div><b>Declined:</b> ${SF.escapeHtml(b.rejectionReason)}</div></div>` : ''}
        </div>
        <div class="detail-section">
          <h4>${SF.icon('activity')} Lifecycle</h4>
          ${SF.Tracking.timelineHtml(b)}
        </div>
        <p class="inline-note">${SF.icon('flask-conical')} Milestone timestamps and map positions are simulated.</p>`,
      footer
    });

    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-cancel]')?.addEventListener('click', () => {
      modal.close();
      openCancel(b, user, api, b.status === 'requested' ? 'withdraw' : 'cancel');
    });
  }

  SF.Page.boot('operator', render);
})(window.SF);
