/* ==========================================================================
   SmartFreight — business: my shipments
   ========================================================================== */
(function (SF) {
  'use strict';

  function render(user, api) {
    const freights = SF.Freight.forBusiness(user.id);
    const bookings = SF.Booking.forBusiness(user.id);
    const active = bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status));
    const delivered = bookings.filter((b) => b.status === 'delivered');
    const spend = bookings
      .filter((b) => !['cancelled', 'rejected'].includes(b.status))
      .reduce((sum, b) => {
        const f = SF.Store.find('freights', b.freightId);
        return sum + (f ? Number(f.budget) || 0 : 0);
      }, 0);

    const html = `
      ${SF.pageHead({
        title: 'My shipments',
        subtitle: 'Every freight request your owner has posted, including live applications and historical records.',
        icon: 'package',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}business/matching.html">${SF.icon('sparkles')} Freight matching</a>
                  <a class="btn" href="${SF.basePath()}business/create-freight.html">${SF.icon('package-plus')} Create freight</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Total freight requests', value: SF.num(freights.length), icon: 'package', foot: `${SF.icon('database')} Includes historical records` }),
        SF.statCard({ label: 'Open for matching', value: SF.num(freights.filter((f) => f.status === 'open').length), icon: 'circle-dot', tone: 'amber', foot: `${SF.icon('sparkles')} Drivers can apply` }),
        SF.statCard({ label: 'Active shipments', value: SF.num(active.length), icon: 'truck', tone: 'blue', foot: `${SF.icon('navigation')} Confirmed or in transit` }),
        SF.statCard({ label: 'Delivered', value: SF.num(delivered.length), icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('wallet')} ${SF.money(spend)} freight value` })
      ])}

      <section class="card mt-16">
        <div class="card-head">
          <div><h3>Shipment register</h3><p>Search or filter by status and pickup city. Click a row for the full record.</p></div>
          <span class="badge badge-outline">${SF.icon('flask-conical')} Records</span>
        </div>
        <div id="shipmentsTable"></div>
      </section>

      
    `;

    setTimeout(() => {
      const mount = document.getElementById('shipmentsTable');
      if (!mount) return;

      const openDetail = (f) => {
        const footerMap = {
          open: `<a class="btn btn-secondary" href="${SF.basePath()}business/matching.html?freight=${encodeURIComponent(f.id)}">${SF.icon('sparkles')} Find transport</a>
                 <button class="btn btn-outline-danger" data-cancel-freight="${SF.attr(f.id)}">${SF.icon('x-circle')} Cancel request</button>`,
          booked: `<a class="btn btn-secondary" href="${SF.basePath()}business/bookings.html">${SF.icon('clipboard-list')} View bookings</a>`,
          in_transit: `<a class="btn btn-secondary" href="${SF.basePath()}business/bookings.html">${SF.icon('clipboard-list')} View bookings</a>`,
          delivered: `<a class="btn btn-secondary" href="${SF.basePath()}business/bookings.html?tab=tab-completed">${SF.icon('check-circle-2')} Completed bookings</a>`,
          cancelled: ''
        };
        const modal = SF.Page.detailModal(f, { footer: footerMap[f.status] || '' });
        if (!modal) return;
        modal.el.querySelector('[data-close]')?.addEventListener('click', () => modal.close());
        modal.el.querySelector('[data-cancel-freight]')?.addEventListener('click', async () => {
          modal.close();
          cancelFreight(f);
        });
      };

      const cancelFreight = async (f) => {
        const ok = await SF.confirm({
          title: `Cancel ${f.id}?`,
          message: `This will cancel “${SF.escapeHtml(f.title)}” and any open applications from drivers.`,
          confirmText: 'Cancel freight', cancelText: 'Keep request', danger: true, icon: 'x-circle',
          note: 'The record stays in your history with a Cancelled status.'
        });
        if (!ok) return;
        const res = SF.Freight.cancel(f.id, user);
        if (!res.ok) { SF.toast('Could not cancel', res.error, 'error'); return; }
        SF.toast('Freight cancelled', `${f.id} cancelled${res.cancelledBookings ? ` with ${res.cancelledBookings} application${res.cancelledBookings === 1 ? '' : 's'}` : ''}.`, 'success');
        api.render();
      };

      const table = SF.table({
        mount,
        rows: freights,
        pageSize: 8,
        search: { placeholder: 'Search freight ID, title, city or cargo…', fields: ['id', 'title', 'pickupCity', 'deliveryCity', 'cargoType', 'vehicleType'] },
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
            label: 'Freight', sortable: true, key: 'title',
            render: (f) => `<div><b class="small">${SF.escapeHtml(f.title)}</b><div class="mono-id">${SF.escapeHtml(f.id)}</div></div>`
          },
          {
            label: 'Route', key: 'pickupCity',
            render: (f) => `<span class="small">${SF.escapeHtml(f.pickupCity)} <span class="muted">→</span> ${SF.escapeHtml(f.deliveryCity)}</span>
              <div class="tiny muted">${SF.routeInfo(f.pickupCity, f.deliveryCity).km} km · ${SF.escapeHtml(f.cargoType)}</div>`
          },
          {
            label: 'Pickup / weight', key: 'pickupDate', sortable: true,
            render: (f) => `<span class="small">${SF.fmtDate(f.pickupDate)}</span><div class="tiny muted">${f.weight} t · ${SF.escapeHtml(f.vehicleType)}</div>`
          },
          { label: 'Budget', key: 'budget', sortable: true, align: 'right', render: (f) => `<b class="small">${SF.money(f.budget)}</b>` },
          { label: 'Status', key: 'status', sortable: true, render: (f) => SF.statusBadge(f.status) },
          {
            label: '', key: 'actions', align: 'right',
            render: (f) => `<div class="flex gap-4 justify-end">
              <button class="btn btn-secondary btn-sm" data-act="view" data-id="${SF.attr(f.id)}">View</button>
              ${f.status === 'open' ? `<a class="btn btn-sm" href="${SF.basePath()}business/matching.html?freight=${encodeURIComponent(f.id)}">Match</a>` : ''}
              ${['open', 'booked'].includes(f.status) ? `<button class="btn btn-outline-danger btn-sm" data-act="cancel" data-id="${SF.attr(f.id)}" aria-label="Cancel ${SF.attr(f.id)}">${SF.icon('x')}</button>` : ''}
            </div>`
          }
        ],
        empty: { icon: 'package', title: 'No freight requests found', text: 'Adjust the filters, or post your first freight request.', action: `<a class="btn btn-sm mt-8" href="${SF.basePath()}business/create-freight.html">Create freight</a>` },
        onRowClick: openDetail
      });

      mount.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        e.stopPropagation();
        const f = SF.Store.find('freights', btn.getAttribute('data-id'));
        if (!f) return;
        if (btn.getAttribute('data-act') === 'view') openDetail(f);
        if (btn.getAttribute('data-act') === 'cancel') cancelFreight(f);
      });

      const q = SF.param('q');
      if (q && table) {
        const input = mount.querySelector('[data-table-search]');
        if (input) { input.value = q; input.dispatchEvent(new Event('input')); }
      }
    }, 0);

    return html;
  }

  SF.Page.boot('business', render);
})(window.SF);
