/* ==========================================================================
   SmartFreight — business: booking history & application review
   ========================================================================== */
(function (SF) {
  'use strict';

  const TABS = [
    { id: 'tab-all', label: 'All bookings', icon: 'history', match: () => true },
    { id: 'tab-requests', label: 'Requests', icon: 'clock', match: (b) => b.status === 'requested' },
    { id: 'tab-active', label: 'Active', icon: 'truck', match: (b) => SF.Booking.ACTIVE.includes(b.status) },
    { id: 'tab-completed', label: 'Completed', icon: 'check-circle-2', match: (b) => b.status === 'delivered' },
    { id: 'tab-cancelled', label: 'Cancelled & declined', icon: 'x-circle', match: (b) => ['cancelled', 'rejected'].includes(b.status) }
  ];

  function tabFromQuery() {
    const q = SF.param('tab');
    return TABS.some((t) => t.id === q) ? q : 'tab-requests';
  }

  function render(user, api) {
    const bookings = SF.Booking.forBusiness(user.id);
    const requested = bookings.filter((b) => b.status === 'requested');
    const active = bookings.filter((b) => SF.Booking.ACTIVE.includes(b.status));
    const delivered = bookings.filter((b) => b.status === 'delivered');
    const closed = bookings.filter((b) => ['cancelled', 'rejected'].includes(b.status));

    const tabMarkup = `<div class="tabs" role="tablist" aria-label="Booking groups">
      ${TABS.map((t) => {
        const count = bookings.filter(t.match).length;
        return `<button type="button" class="tab" role="tab" data-btab="${t.id}" aria-selected="false">
          ${SF.icon(t.icon)} ${SF.escapeHtml(t.label)} <span class="tab-count">${count}</span>
        </button>`;
      }).join('')}
    </div>`;

    const html = `
      ${SF.pageHead({
        title: 'Booking history',
        subtitle: 'Review driver applications, confirm one vehicle per freight, and follow every shipment through its lifecycle.',
        icon: 'history',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}business/matching.html">${SF.icon('sparkles')} Freight matching</a>
                  <a class="btn" href="${SF.basePath()}business/create-freight.html">${SF.icon('package-plus')} Create freight</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Awaiting your review', value: SF.num(requested.length), icon: 'clock', tone: 'amber', feature: requested.length > 0, foot: requested.length ? `${SF.icon('bell')} Confirm or decline applications` : `${SF.icon('check')} No pending requests` }),
        SF.statCard({ label: 'Active shipments', value: SF.num(active.length), icon: 'truck', tone: 'blue', foot: `${SF.icon('navigation')} Confirmed to in-transit` }),
        SF.statCard({ label: 'Delivered', value: SF.num(delivered.length), icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('database')} Includes historical records` }),
        SF.statCard({ label: 'Cancelled / declined', value: SF.num(closed.length), icon: 'x-circle', tone: 'grey', foot: `${SF.icon('archive')} Closed without delivery` })
      ])}

      ${tabMarkup}

      <section class="card">
        <div class="card-head">
          <div><h3 id="bookingTableTitle">Booking requests</h3><p id="bookingTableSub">Applications waiting for your decision</p></div>
          <span class="badge badge-outline">${SF.icon('flask-conical')} Bookings</span>
        </div>
        <div id="bookingsTable"></div>
      </section>

      
    `;

    setTimeout(() => {
      const mount = document.getElementById('bookingsTable');
      if (!mount) return;
      let currentTab = tabFromQuery();
      let table = null;

      const rowsFor = (tabId) => {
        const def = TABS.find((t) => t.id === tabId) || TABS[1];
        return bookings.filter(def.match);
      };

      const setHeading = (tabId) => {
        const def = TABS.find((t) => t.id === tabId) || TABS[1];
        const title = document.getElementById('bookingTableTitle');
        const sub = document.getElementById('bookingTableSub');
        const copy = {
          'tab-all': ['All bookings', 'Every application, active shipment and historical trip'],
          'tab-requests': ['Booking requests', 'Applications waiting for your decision'],
          'tab-active': ['Active shipments', 'Confirmed bookings moving through the delivery stages'],
          'tab-completed': ['Completed bookings', 'Delivered shipments and historical records'],
          'tab-cancelled': ['Cancelled & declined', 'Applications and shipments that did not proceed']
        }[def.id];
        if (title) title.textContent = copy[0];
        if (sub) sub.textContent = copy[1];
      };

      const setActiveTab = (tabId) => {
        currentTab = tabId;
        SF.$$('[data-btab]', document).forEach((btn) => {
          const on = btn.getAttribute('data-btab') === tabId;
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
          label: 'Driver & vehicle', key: 'operatorId',
          render: (b) => {
            const v = SF.Store.find('vehicles', b.vehicleId);
            return `<div><b class="small">${SF.escapeHtml(SF.userName(b.operatorId))}</b>
              <div class="tiny muted">${SF.escapeHtml(v ? v.reg + ' · ' + v.type : 'Vehicle removed')}</div></div>`;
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
            ${b.status === 'requested' ? `
              <button type="button" class="btn btn-sm" data-act="confirm" data-id="${SF.attr(b.id)}">${SF.icon('check')} Confirm</button>
              <button type="button" class="btn btn-secondary btn-sm" data-act="decline" data-id="${SF.attr(b.id)}">Decline</button>` : ''}
            ${SF.Booking.ACTIVE.includes(b.status) || b.status === 'delivered' ? `<a class="btn btn-secondary btn-sm" href="${SF.basePath()}business/tracking.html?id=${encodeURIComponent(b.id)}">${SF.icon('map-pin')} Track</a>` : ''}
          </div>`
        }
      ];

      setActiveTab(currentTab);

      table = SF.table({
        mount,
        rows: rowsFor(currentTab),
        pageSize: 8,
        search: { placeholder: 'Search booking, tracking ID, freight, operator, driver…', fields: ['id', 'trackingId', 'freightId', 'operatorId', 'driverName', 'status'] },
        columns,
        empty: {
          icon: 'clipboard-list', title: 'No bookings in this group',
          text: 'Applications appear here when a driver applies for one of your open freight requests.',
          action: `<a class="btn btn-secondary btn-sm mt-8" href="${SF.basePath()}business/matching.html">Review matching</a>`
        },
        onRowClick: (b) => openBooking(b, user, api)
      });

      SF.$$('[data-btab]').forEach((btn) => {
        btn.addEventListener('click', () => setActiveTab(btn.getAttribute('data-btab')));
      });

      mount.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        e.stopPropagation();
        const b = SF.Store.find('bookings', btn.getAttribute('data-id'));
        if (!b) return;
        const act = btn.getAttribute('data-act');
        if (act === 'view') openBooking(b, user, api);
        if (act === 'confirm') openConfirm(b, user, api);
        if (act === 'decline') openDecline(b, user, api);
      });

      const q = SF.param('q');
      if (q) {
        const input = mount.querySelector('[data-table-search]');
        if (input) { input.value = q; input.dispatchEvent(new Event('input')); }
      }
    }, 0);

    return html;
  }

  function openConfirm(b, user, api) {
    const f = SF.Store.find('freights', b.freightId);
    const v = SF.Store.find('vehicles', b.vehicleId);
    const others = SF.Store.freightBookings(b.freightId).filter((x) => x.id !== b.id && x.status === 'requested');
    const modal = SF.modal({
      title: `Confirm ${b.id}?`,
      subtitle: `${f ? f.id + ' · ' + f.pickupCity + ' → ' + f.deliveryCity : ''}`,
      narrow: true,
      body: `<div class="notice">${SF.icon('check-circle-2')}<div><b>${SF.escapeHtml(SF.userName(b.operatorId))}</b> will be confirmed with ${SF.escapeHtml(v ? v.reg + ' · ' + v.type : 'the selected vehicle')} at a <b>${b.score}% match score</b>.</div></div>
        ${others.length ? `<div class="notice warning mt-12">${SF.icon('alert-triangle')}<div>${others.length} other application${others.length === 1 ? '' : 's'} for this freight will be declined automatically. This cannot be undone.</div></div>` : ''}
        <p class="inline-note mt-12">${SF.icon('info')} The driver will be asked to assign a driver before the shipment can advance.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Keep reviewing</button>
        <button type="button" class="btn" data-confirm>${SF.icon('check')} Confirm booking</button>`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-confirm]').addEventListener('click', () => {
      const res = SF.Booking.confirm(b.id, user);
      modal.close();
      if (!res.ok) { SF.toast('Could not confirm', res.error, 'error'); return; }
      SF.toast('Booking confirmed', `${b.id} confirmed. The driver can now assign a driver.`, 'success');
      api.render();
    });
  }

  function openDecline(b, user, api) {
    const modal = SF.modal({
      title: `Decline ${b.id}?`,
      subtitle: 'The driver will be notified',
      narrow: true,
      body: `<div class="notice warning">${SF.icon('info')}<div>Declining removes this application from your review queue. The freight stays open for other drivers.</div></div>
        <div class="field mt-16">
          <label class="label" for="declineReason">Reason <span class="hint">optional</span></label>
          <textarea class="textarea" id="declineReason" maxlength="160" placeholder="e.g. Vehicle type does not suit the loading dock."></textarea>
        </div>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Keep application</button>
        <button type="button" class="btn btn-danger" data-confirm>Decline application</button>`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-confirm]').addEventListener('click', () => {
      const reason = modal.el.querySelector('#declineReason').value.trim();
      const res = SF.Booking.decline(b.id, user, reason);
      modal.close();
      if (!res.ok) { SF.toast('Could not decline', res.error, 'error'); return; }
      SF.toast('Application declined', `${b.id} was declined and the driver was notified.`, 'success');
      api.render();
    });
  }

  function openCancel(b, user, api) {
    const modal = SF.modal({
      title: `Cancel ${b.id}?`,
      subtitle: `${b.trackingId} · cancellation before pickup`,
      narrow: true,
      body: `<div class="notice warning">${SF.icon('alert-triangle')}<div>Cancellation is only possible before pickup. The driver will be notified and the freight may return to the open pool. This cannot be undone in this installation.</div></div>
        <div class="field mt-16">
          <label class="label" for="cancelReason">Reason <span class="hint">optional</span></label>
          <textarea class="textarea" id="cancelReason" maxlength="160" placeholder="e.g. Production schedule changed."></textarea>
        </div>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Keep booking</button>
        <button type="button" class="btn btn-danger" data-confirm>${SF.icon('x-circle')} Cancel booking</button>`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-confirm]').addEventListener('click', () => {
      const reason = modal.el.querySelector('#cancelReason').value.trim();
      const res = SF.Booking.cancel(b.id, user, reason || 'Cancelled by owner');
      modal.close();
      if (!res.ok) { SF.toast('Could not cancel', res.error, 'error'); return; }
      SF.toast('Booking cancelled', `${b.id} was cancelled and the driver was notified.`, 'success');
      api.render();
    });
  }

  function openBooking(b, user, api) {
    const freight = SF.Store.find('freights', b.freightId);
    const vehicle = SF.Store.find('vehicles', b.vehicleId);
    const operator = SF.Store.find('users', b.operatorId);
    const cancellable = ['requested', 'confirmed', 'vehicle_assigned'].includes(b.status);
    const footer = [
      `<button type="button" class="btn btn-secondary" data-close>Close</button>`,
      cancellable ? `<button type="button" class="btn btn-outline-danger" data-cancel>${SF.icon('x-circle')} Cancel booking</button>` : '',
      b.status === 'requested' ? `<button type="button" class="btn" data-confirm>${SF.icon('check')} Confirm booking</button>` : '',
      SF.Booking.ACTIVE.includes(b.status) || b.status === 'delivered'
        ? `<a class="btn" href="${SF.basePath()}business/tracking.html?id=${encodeURIComponent(b.id)}">${SF.icon('map-pin')} Open tracking</a>` : ''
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
            <span class="tiny muted">${SF.escapeHtml(operator ? operator.company : 'Driver')} · created ${SF.fmtDate(b.createdAt)}</span>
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
            ${SF.detailItem('Driver', SF.escapeHtml(operator ? operator.company : '—'))}
            ${SF.detailItem('Vehicle', SF.escapeHtml(vehicle ? vehicle.reg + ' · ' + vehicle.type : '—'), 'mono')}
            ${SF.detailItem('Driver', SF.escapeHtml(b.driverName || 'Not assigned'))}
            ${SF.detailItem('Driver phone', SF.escapeHtml(b.driverPhone || '—'))}
            ${SF.detailItem('Tracking ID', SF.escapeHtml(b.trackingId), 'mono')}
          </div>
          ${b.notes ? `<div class="info-panel mt-16"><h4>Driver note</h4><p class="small" style="margin:0">${SF.escapeHtml(b.notes)}</p></div>` : ''}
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
    modal.el.querySelector('[data-confirm]')?.addEventListener('click', () => {
      modal.close();
      openConfirm(b, user, api);
    });
    modal.el.querySelector('[data-cancel]')?.addEventListener('click', () => {
      modal.close();
      openCancel(b, user, api);
    });
  }

  SF.Page.boot('business', render);
})(window.SF);
