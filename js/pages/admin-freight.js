/* ==========================================================================
   SmartFreight — admin: freight management
   ========================================================================== */
(function (SF) {
  'use strict';

  function exportFreights(freights) {
    if (!freights.length) {
      SF.toast('Nothing to export', 'No freight requests match the current view.', 'info');
      return;
    }
    const rows = freights.map((f) => {
      const bookings = SF.Store.freightBookings(f.id);
      return [
        f.id, f.title, SF.userName(f.businessId), f.pickupCity, f.deliveryCity,
        f.pickupDate, f.deadline, f.cargoType, f.weight, f.vehicleType, f.budget,
        SF.routeInfo(f.pickupCity, f.deliveryCity).km, bookings.length,
        bookings.filter((b) => SF.Booking.ACTIVE.includes(b.status)).length,
        SF.statusMeta(f.status).label, SF.fmtDate(f.createdAt)
      ];
    });
    SF.downloadCSV(`smartfreight-freight-${SF.toISODate(new Date())}.csv`, [
      'Freight ID', 'Title', 'Owner', 'Pickup city', 'Delivery city', 'Pickup date', 'Deadline',
      'Cargo type', 'Weight (t)', 'Vehicle requested', 'Budget (INR)', 'Reference distance (km)',
      'Applications', 'Active bookings', 'Status', 'Created'
    ], rows);
    SF.toast('CSV exported', `${rows.length} freight record${rows.length === 1 ? '' : 's'} downloaded.`, 'success');
  }

  async function cancelFreight(f, viewer, api) {
    if (f.status === 'cancelled') {
      SF.toast('Already cancelled', `${f.id} is already cancelled.`, 'info');
      return;
    }
    if (['delivered', 'in_transit'].includes(f.status)) {
      SF.toast('Cannot cancel', `${f.id} is ${SF.statusMeta(f.status).label.toLowerCase()} and cannot be cancelled online.`, 'error');
      return;
    }
    const applications = SF.Store.freightBookings(f.id).length;
    const ok = await SF.confirm({
      title: `Cancel freight ${f.id}?`,
      message: `This administrator action cancels “${SF.escapeHtml(f.title)}” and any open applications or confirmed bookings linked to it.`,
      confirmText: 'Cancel freight',
      cancelText: 'Keep request',
      danger: true,
      icon: 'x-circle',
      note: applications
        ? `${applications} linked booking record${applications === 1 ? '' : 's'} will be cancelled and the driver will be notified. The freight record stays in analytics history.`
        : 'No drivers have applied yet. The record stays in analytics history with a Cancelled status.'
    });
    if (!ok) return;
    const res = SF.Freight.cancel(f.id, viewer, 'Cancelled by administrator');
    if (!res.ok) {
      SF.toast('Could not cancel', res.error, 'error');
      return;
    }
    SF.toast('Freight cancelled', `${f.id} was cancelled${res.cancelledBookings ? ` with ${res.cancelledBookings} booking${res.cancelledBookings === 1 ? '' : 's'}` : ''}.`, 'success');
    api.render();
  }

  function openFreight(f, viewer, api) {
    const bookings = SF.Store.freightBookings(f.id);
    const cancellable = !['delivered', 'in_transit', 'cancelled'].includes(f.status);
    const modal = SF.Page.detailModal(f, {
      footer: `<a class="btn btn-secondary" href="${SF.basePath()}admin/bookings.html?q=${encodeURIComponent(f.id)}">${SF.icon('clipboard-list')} Booking records</a>
        ${cancellable ? `<button type="button" class="btn btn-outline-danger" data-admin-cancel>${SF.icon('x-circle')} Cancel freight</button>` : ''}`
    });
    if (!modal) return;
    modal.el.querySelector('[data-close]')?.addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-admin-cancel]')?.addEventListener('click', () => {
      modal.close();
      cancelFreight(f, viewer, api);
    });
    return modal;
  }

  function render(viewer, api) {
    const freights = SF.sortBy(SF.Store.all('freights'), (f) => new Date(f.createdAt).getTime(), 'desc');
    const rows = freights.map((f) => {
      const bookings = SF.Store.freightBookings(f.id);
      const route = SF.routeInfo(f.pickupCity, f.deliveryCity);
      return Object.assign({}, f, {
        businessName: SF.userName(f.businessId),
        applications: bookings.length,
        activeBookings: bookings.filter((b) => SF.Booking.ACTIVE.includes(b.status)).length,
        km: route.km
      });
    });
    const open = freights.filter((f) => f.status === 'open');
    const committed = freights.filter((f) => ['booked', 'in_transit'].includes(f.status));
    const delivered = freights.filter((f) => f.status === 'delivered');
    const cancelled = freights.filter((f) => f.status === 'cancelled');
    const budget = freights.filter((f) => f.status !== 'cancelled').reduce((s, f) => s + (Number(f.budget) || 0), 0);

    const html = `
      ${SF.pageHead({
        title: 'Freight management',
        subtitle: 'Monitor every freight request on the platform marketplace, inspect applications and intervene when a request needs moderation.',
        icon: 'package',
        actions: `<button type="button" class="btn btn-secondary" id="exportFreightBtn">${SF.icon('download')} Export freight</button>
                  <a class="btn" href="${SF.basePath()}admin/analytics.html">${SF.icon('bar-chart-3')} Analytics</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Freight requests', value: SF.num(freights.length), icon: 'package', foot: `${SF.icon('database')} Includes historical records` }),
        SF.statCard({ label: 'Open for matching', value: SF.num(open.length), icon: 'circle-dot', tone: 'amber', foot: `${SF.icon('sparkles')} Drivers may apply` }),
        SF.statCard({ label: 'Committed or in transit', value: SF.num(committed.length), icon: 'truck', tone: 'blue', foot: `${SF.icon('wallet')} ${SF.moneyShort(budget)} illustrative budget` }),
        SF.statCard({ label: 'Delivered / cancelled', value: `${SF.num(delivered.length)} / ${SF.num(cancelled.length)}`, icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('history')} Closed freight records` })
      ])}

      <section class="card mt-16">
        <div class="card-head">
          <div><h3>Freight register</h3><p>Search or filter every request. Click a row to inspect the route, applications and historic records.</p></div>
          <span class="badge badge-outline">${SF.icon('flask-conical')} Platform data</span>
        </div>
        <div id="adminFreightTable"></div>
      </section>

      
    `;

    setTimeout(() => {
      const mount = document.getElementById('adminFreightTable');
      if (!mount) return;
      const businesses = SF.unique(rows.map((f) => f.businessId))
        .map((id) => SF.Store.find('users', id))
        .filter(Boolean)
        .sort((a, b) => String(a.company || a.name).localeCompare(String(b.company || b.name)));

      const table = SF.table({
        mount,
        rows,
        pageSize: 9,
        search: { placeholder: 'Search freight ID, title, business, city, cargo…', fields: ['id', 'title', 'businessName', 'pickupCity', 'deliveryCity', 'cargoType', 'vehicleType', 'status'] },
        filters: [
          {
            key: 'status', label: 'Status',
            options: [
              { value: '', label: 'All statuses' },
              { value: 'open', label: 'Open for matching' },
              { value: 'booked', label: 'Booked' },
              { value: 'in_transit', label: 'In transit' },
              { value: 'delivered', label: 'Delivered' },
              { value: 'cancelled', label: 'Cancelled' }
            ],
            apply: (row, value) => row.status === value
          },
          {
            key: 'businessId', label: 'Owner',
            options: [{ value: '', label: 'All owners' }].concat(businesses.map((u) => ({ value: u.id, label: u.company || u.name }))),
            apply: (row, value) => row.businessId === value
          },
          {
            key: 'pickupCity', label: 'Pickup city',
            options: [{ value: '', label: 'All pickup cities' }].concat(SF.cityNames.map((c) => ({ value: c, label: c }))),
            apply: (row, value) => row.pickupCity === value
          },
          {
            key: 'vehicleType', label: 'Vehicle type',
            options: [{ value: '', label: 'All vehicle types' }].concat(SF.vehicleTypeNames.map((v) => ({ value: v, label: v }))),
            apply: (row, value) => row.vehicleType === value
          }
        ],
        columns: [
          {
            label: 'Freight', key: 'title', sortable: true,
            render: (f) => `<div><b class="small">${SF.escapeHtml(f.title)}</b><div class="mono-id">${SF.escapeHtml(f.id)} · ${SF.escapeHtml(f.cargoType)}</div></div>`
          },
          {
            label: 'Owner', key: 'businessName',
            render: (f) => `<div><span class="small">${SF.escapeHtml(f.businessName)}</span><div class="tiny muted">Posted ${SF.relTime(f.createdAt)}</div></div>`
          },
          {
            label: 'Route', key: 'pickupCity',
            render: (f) => `<span class="small">${SF.escapeHtml(f.pickupCity)} <span class="muted">→</span> ${SF.escapeHtml(f.deliveryCity)}</span>
              <div class="tiny muted">${f.km} km · ${f.weight} t · ${SF.escapeHtml(f.vehicleType)}</div>`
          },
          {
            label: 'Schedule', key: 'pickupDate', sortable: true,
            render: (f) => `<span class="small">Pickup ${SF.fmtDate(f.pickupDate)}</span><div class="tiny muted">Due ${SF.fmtDate(f.deadline)}</div>`
          },
          { label: 'Budget', key: 'budget', sortable: true, align: 'right', render: (f) => `<b class="small">${SF.money(f.budget)}</b>` },
          {
            label: 'Applications', key: 'applications', sortable: true, align: 'right',
            render: (f) => `<div class="small"><b>${f.applications}</b> total</div><div class="tiny ${f.activeBookings ? 'text-success' : 'muted'}">${f.activeBookings} active</div>`
          },
          { label: 'Status', key: 'status', sortable: true, render: (f) => SF.statusBadge(f.status) },
          {
            label: '', key: 'actions', align: 'right',
            render: (f) => `<div class="flex gap-4 justify-end flex-wrap">
              <button type="button" class="btn btn-secondary btn-sm" data-fact="view" data-id="${SF.attr(f.id)}">Details</button>
              ${!['delivered', 'in_transit', 'cancelled'].includes(f.status) ? `<button type="button" class="btn btn-outline-danger btn-sm" data-fact="cancel" data-id="${SF.attr(f.id)}" aria-label="Cancel ${SF.attr(f.id)}">${SF.icon('x')}</button>` : ''}
            </div>`
          }
        ],
        empty: { icon: 'package', title: 'No freight requests found', text: 'Try a different search or filter combination.' },
        onRowClick: (f) => openFreight(f, viewer, api)
      });

      mount.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-fact]');
        if (!btn) return;
        e.stopPropagation();
        const f = SF.Store.find('freights', btn.getAttribute('data-id'));
        if (!f) return;
        if (btn.getAttribute('data-fact') === 'view') openFreight(f, viewer, api);
        if (btn.getAttribute('data-fact') === 'cancel') cancelFreight(f, viewer, api);
      });

      document.getElementById('exportFreightBtn')?.addEventListener('click', () => exportFreights(table ? table.filtered() : rows));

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
