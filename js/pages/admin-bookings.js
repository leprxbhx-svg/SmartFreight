/* ==========================================================================
   SmartFreight — admin: booking management & lifecycle audit
   ========================================================================== */
(function (SF) {
  'use strict';

  function rowFor(b) {
    const freight = SF.Store.find('freights', b.freightId);
    const vehicle = SF.Store.find('vehicles', b.vehicleId);
    return Object.assign({}, b, {
      freightTitle: freight ? freight.title : 'Freight removed',
      freightRoute: freight ? `${freight.pickupCity} → ${freight.deliveryCity}` : '—',
      businessName: SF.userName(b.businessId),
      operatorName: SF.userName(b.operatorId),
      vehicleReg: vehicle ? vehicle.reg : 'Vehicle removed',
      vehicleType: vehicle ? vehicle.type : '',
      amount: freight ? Number(freight.budget) || 0 : 0
    });
  }

  function exportBookings(bookings) {
    if (!bookings.length) {
      SF.toast('Nothing to export', 'No bookings match the current view.', 'info');
      return;
    }
    const rows = bookings.map((b) => {
      const f = SF.Store.find('freights', b.freightId);
      const v = SF.Store.find('vehicles', b.vehicleId);
      return [
        b.id, b.trackingId, f ? f.id : '', f ? f.title : '',
        f ? f.pickupCity : '', f ? f.deliveryCity : '',
        SF.userName(b.businessId), SF.userName(b.operatorId),
        v ? v.reg : '', v ? v.type : '', b.driverName || '', b.driverPhone || '',
        b.score, SF.statusMeta(b.status).label, b.isReturnLoad ? 'Yes' : 'No',
        f ? Number(f.budget) || 0 : 0, SF.fmtDate(b.createdAt),
        b.deliveredAt ? SF.fmtDate(b.deliveredAt) : '',
        b.cancellationReason || b.rejectionReason || ''
      ];
    });
    SF.downloadCSV(`smartfreight-bookings-${SF.toISODate(new Date())}.csv`, [
      'Booking', 'Tracking ID', 'Freight ID', 'Freight title', 'Pickup city', 'Delivery city',
      'Owner', 'Driver', 'Vehicle', 'Vehicle type', 'Driver', 'Driver phone', 'Match score',
      'Status', 'Return load', 'Freight value (INR)', 'Created', 'Delivered', 'Cancellation / decline reason'
    ], rows);
    SF.toast('CSV exported', `${rows.length} booking record${rows.length === 1 ? '' : 's'} downloaded.`, 'success');
  }

  function openCancel(b, viewer, api) {
    const freight = SF.Store.find('freights', b.freightId);
    const isApplication = b.status === 'requested';
    const modal = SF.modal({
      title: `Cancel booking ${b.id}?`,
      subtitle: `${b.trackingId} · ${freight ? freight.title : b.freightId}`,
      narrow: true,
      body: `
        <div class="notice warning">${SF.icon('alert-triangle')}<div>${isApplication
          ? 'Cancelling this application removes it from the owner review queue. The driver and owner will be notified.'
          : 'Cancelling a confirmed booking before pickup notifies both parties. The freight may return to the open pool if no other booking remains.'}
          <br><b>Administrator action — this cannot be undone in this installation.</b></div></div>
        <div class="field mt-16">
          <label class="label" for="adminCancelReason">Reason <span class="hint">recorded in the audit log</span></label>
          <textarea class="textarea" id="adminCancelReason" maxlength="180" placeholder="e.g. Duplicate booking identified during moderation."></textarea>
          <div class="field-error" role="alert"></div>
        </div>
        <p class="inline-note">${SF.icon('info')} Shipments already picked up, in transit or delivered cannot be cancelled here.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Keep booking</button>
        <button type="button" class="btn btn-danger" data-confirm>${SF.icon('x-circle')} Cancel booking</button>`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-confirm]').addEventListener('click', () => {
      const field = modal.el.querySelector('#adminCancelReason');
      const reason = field.value.trim();
      if (!reason) {
        SF.fieldError(field.closest('.field'), 'Enter a short reason so the cancellation is auditable.');
        field.focus();
        return;
      }
      const res = SF.Booking.cancel(b.id, viewer, reason);
      modal.close();
      if (!res.ok) {
        SF.toast('Could not cancel booking', res.error, 'error');
        return;
      }
      SF.toast('Booking cancelled', `${b.id} was cancelled and both owners were notified.`, 'success');
      api.render();
    });
  }

  function openBooking(b, viewer, api) {
    const freight = SF.Store.find('freights', b.freightId);
    const vehicle = SF.Store.find('vehicles', b.vehicleId);
    const business = SF.Store.find('users', b.businessId);
    const operator = SF.Store.find('users', b.operatorId);
    const cancellable = ['requested', 'confirmed', 'vehicle_assigned'].includes(b.status);

    const modal = SF.modal({
      title: 'Booking details',
      subtitle: `${b.id} · ${b.trackingId}`,
      wide: true,
      body: `
        <div class="detail-hero">
          <div class="dh-main">
            <b>${SF.escapeHtml(b.id)} · ${SF.escapeHtml(b.trackingId)}</b>
            <h3>${SF.escapeHtml(freight ? freight.title : 'Freight record removed')}</h3>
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
            ${SF.detailItem('Freight', SF.escapeHtml(b.freightId), 'mono')}
            ${SF.detailItem('Freight value', freight ? SF.money(freight.budget) : '—')}
            ${SF.detailItem('Cargo', freight ? SF.escapeHtml(freight.cargoType) : '—')}
            ${SF.detailItem('Owner', SF.escapeHtml(business ? business.company : '—'))}
            ${SF.detailItem('Owner contact', SF.escapeHtml(business ? business.phone : '—'))}
            ${SF.detailItem('Driver', SF.escapeHtml(operator ? operator.company : '—'))}
            ${SF.detailItem('Driver contact', SF.escapeHtml(operator ? operator.phone : '—'))}
            ${SF.detailItem('Vehicle', SF.escapeHtml(vehicle ? vehicle.reg + ' · ' + vehicle.type : 'Removed'))}
            ${SF.detailItem('Driver', SF.escapeHtml(b.driverName || 'Not assigned'))}
          </div>
          ${b.notes ? `<div class="info-panel mt-16"><h4>Driver application note</h4><p class="small" style="margin:0">${SF.escapeHtml(b.notes)}</p></div>` : ''}
          ${b.cancellationReason ? `<div class="notice warning mt-12">${SF.icon('x-circle')}<div><b>Cancellation reason:</b> ${SF.escapeHtml(b.cancellationReason)}</div></div>` : ''}
          ${b.rejectionReason ? `<div class="notice warning mt-12">${SF.icon('x-circle')}<div><b>Declined:</b> ${SF.escapeHtml(b.rejectionReason)}</div></div>` : ''}
          ${b.isReturnLoad ? `<div class="notice success mt-12">${SF.icon('repeat')}<div>Return-load booking · ${b.returnDistanceKm || 0} km of empty travel avoided in this illustrative estimate.</div></div>` : ''}
        </div>

        <div class="detail-section">
          <h4>${SF.icon('activity')} Lifecycle</h4>
          ${SF.Tracking.timelineHtml(b)}
        </div>

        <p class="inline-note">${SF.icon('flask-conical')} Milestone timestamps and vehicle positions are simulated, not live GPS.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Close</button>
        <a class="btn btn-secondary" href="${SF.basePath()}admin/freight.html?q=${encodeURIComponent(b.freightId)}">${SF.icon('package')} Freight record</a>
        ${cancellable ? `<button type="button" class="btn btn-outline-danger" data-cancel>${SF.icon('x-circle')} Cancel booking</button>` : ''}`
    });

    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-cancel]')?.addEventListener('click', () => {
      modal.close();
      openCancel(b, viewer, api);
    });
  }

  function render(viewer, api) {
    const bookings = SF.sortBy(SF.Store.all('bookings'), (b) => new Date(b.createdAt).getTime(), 'desc');
    const rows = bookings.map(rowFor);
    const requested = bookings.filter((b) => b.status === 'requested');
    const active = bookings.filter((b) => SF.Booking.ACTIVE.includes(b.status));
    const delivered = bookings.filter((b) => b.status === 'delivered');
    const closed = bookings.filter((b) => ['cancelled', 'rejected'].includes(b.status));
    const value = rows.filter((b) => !['cancelled', 'rejected'].includes(b.status)).reduce((s, b) => s + b.amount, 0);
    const operators = SF.unique(rows.map((b) => b.operatorId))
      .map((id) => SF.Store.find('users', id))
      .filter(Boolean)
      .sort((a, b) => String(a.company || a.name).localeCompare(String(b.company || b.name)));

    const html = `
      ${SF.pageHead({
        title: 'Booking management',
        subtitle: 'Audit the full booking lifecycle, inspect match scores and intervene in cancellations before pickup.',
        icon: 'clipboard-list',
        actions: `<button type="button" class="btn btn-secondary" id="exportBookingsBtn">${SF.icon('download')} Export bookings</button>
                  <a class="btn" href="${SF.basePath()}admin/freight.html">${SF.icon('package')} Freight register</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Total bookings', value: SF.num(bookings.length), icon: 'clipboard-list', foot: `${SF.icon('wallet')} ${SF.moneyShort(value)} illustrative value` }),
        SF.statCard({ label: 'Pending applications', value: SF.num(requested.length), icon: 'clock', tone: 'amber', feature: requested.length > 0, foot: `${SF.icon('bell')} Awaiting owner decisions` }),
        SF.statCard({ label: 'Active shipments', value: SF.num(active.length), icon: 'truck', tone: 'blue', foot: `${SF.icon('navigation')} Confirmed to in transit` }),
        SF.statCard({ label: 'Delivered / closed', value: `${SF.num(delivered.length)} / ${SF.num(closed.length)}`, icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('history')} Completed and cancelled records` })
      ])}

      <section class="card mt-16">
        <div class="card-head">
          <div><h3>Booking register</h3><p>Search by booking, tracking ID, freight, company or driver. Click a row to inspect the lifecycle.</p></div>
          <span class="badge badge-outline">${SF.icon('flask-conical')} Bookings</span>
        </div>
        <div id="adminBookingsTable"></div>
      </section>

      
    `;

    setTimeout(() => {
      const mount = document.getElementById('adminBookingsTable');
      if (!mount) return;

      const table = SF.table({
        mount,
        rows,
        pageSize: 9,
        search: { placeholder: 'Search booking, tracking ID, freight, business, operator, driver…', fields: ['id', 'trackingId', 'freightId', 'freightTitle', 'businessName', 'operatorName', 'vehicleReg', 'driverName', 'status'] },
        filters: [
          {
            key: 'status', label: 'Status',
            options: [
              { value: '', label: 'All statuses' },
              { value: 'requested', label: 'Booking Requested' },
              { value: 'confirmed', label: 'Booking Confirmed' },
              { value: 'vehicle_assigned', label: 'Vehicle Assigned' },
              { value: 'picked_up', label: 'Picked Up' },
              { value: 'in_transit', label: 'In Transit' },
              { value: 'delivered', label: 'Delivered' },
              { value: 'cancelled', label: 'Cancelled' },
              { value: 'rejected', label: 'Declined' }
            ],
            apply: (row, value) => row.status === value
          },
          {
            key: 'operatorId', label: 'Driver',
            options: [{ value: '', label: 'All drivers' }].concat(operators.map((u) => ({ value: u.id, label: u.company || u.name }))),
            apply: (row, value) => row.operatorId === value
          },
          {
            key: 'returnLoad', label: 'Return load',
            options: [
              { value: '', label: 'All trip types' },
              { value: 'yes', label: 'Return loads only' },
              { value: 'no', label: 'Standard trips only' }
            ],
            apply: (row, value) => (value === 'yes' ? !!row.isReturnLoad : !row.isReturnLoad)
          }
        ],
        columns: [
          {
            label: 'Booking', key: 'id', sortable: true,
            render: (b) => `<div><b class="small mono">${SF.escapeHtml(b.id)}</b><div class="mono-id">${SF.escapeHtml(b.trackingId)}</div></div>`
          },
          {
            label: 'Freight & route', key: 'freightTitle',
            render: (b) => `<div><span class="small">${SF.escapeHtml(b.freightTitle)}</span><div class="tiny muted">${SF.escapeHtml(b.freightRoute)}</div></div>`
          },
          {
            label: 'Owner', key: 'businessName',
            render: (b) => `<span class="small">${SF.escapeHtml(b.businessName)}</span>`
          },
          {
            label: 'Driver', key: 'operatorName',
            render: (b) => `<div><span class="small">${SF.escapeHtml(b.operatorName)}</span><div class="tiny muted">${SF.escapeHtml(b.vehicleReg)}${b.isReturnLoad ? ' · return load' : ''}</div></div>`
          },
          { label: 'Score', key: 'score', sortable: true, align: 'right', render: (b) => `<span class="badge ${b.score >= 85 ? 'badge-success' : b.score >= 70 ? 'badge-burgundy' : 'badge-warning'}">${b.score}%</span>` },
          { label: 'Status', key: 'status', sortable: true, render: (b) => SF.statusBadge(b.status) },
          { label: 'Created', key: 'createdAt', sortable: true, render: (b) => `<span class="small">${SF.fmtDate(b.createdAt)}</span><div class="tiny muted">${SF.relTime(b.createdAt)}</div>` },
          {
            label: '', key: 'actions', align: 'right',
            render: (b) => `<div class="flex gap-4 justify-end flex-wrap">
              <button type="button" class="btn btn-secondary btn-sm" data-bact="view" data-id="${SF.attr(b.id)}">Details</button>
              ${['requested', 'confirmed', 'vehicle_assigned'].includes(b.status) ? `<button type="button" class="btn btn-outline-danger btn-sm" data-bact="cancel" data-id="${SF.attr(b.id)}">Cancel</button>` : ''}
            </div>`
          }
        ],
        empty: { icon: 'clipboard-list', title: 'No bookings found', text: 'Try a different search, status, driver or trip-type filter.' },
        onRowClick: (b) => openBooking(b, viewer, api)
      });

      mount.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-bact]');
        if (!btn) return;
        e.stopPropagation();
        const b = SF.Store.find('bookings', btn.getAttribute('data-id'));
        if (!b) return;
        if (btn.getAttribute('data-bact') === 'view') openBooking(b, viewer, api);
        if (btn.getAttribute('data-bact') === 'cancel') openCancel(b, viewer, api);
      });

      document.getElementById('exportBookingsBtn')?.addEventListener('click', () => exportBookings(table ? table.filtered() : rows));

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
