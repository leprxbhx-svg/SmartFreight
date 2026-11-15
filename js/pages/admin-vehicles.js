/* ==========================================================================
   SmartFreight — admin: vehicle & fleet management
   ========================================================================== */
(function (SF) {
  'use strict';

  function vehicleBookings(vehicleId) {
    return SF.Store.where('bookings', (b) => b.vehicleId === vehicleId && !['cancelled', 'rejected'].includes(b.status));
  }

  function vehicleRevenue(vehicleId) {
    return vehicleBookings(vehicleId)
      .filter((b) => b.status === 'delivered')
      .reduce((sum, b) => {
        const f = SF.Store.find('freights', b.freightId);
        return sum + (f ? Number(f.budget) || 0 : 0);
      }, 0);
  }

  function exportVehicles(vehicles) {
    if (!vehicles.length) {
      SF.toast('Nothing to export', 'No vehicles match the current view.', 'info');
      return;
    }
    const rows = vehicles.map((v) => {
      const operator = SF.Store.find('users', v.operatorId);
      const bookings = vehicleBookings(v.id);
      return [
        v.id, v.reg, v.type, v.capacity, v.location,
        operator ? (operator.company || operator.name) : v.operatorId,
        operator ? operator.email : '', operator ? operator.phone : '',
        v.available ? 'Available' : 'Unavailable',
        bookings.filter((b) => b.status === 'delivered').length,
        vehicleRevenue(v.id),
        v.notes || '', SF.fmtDate(v.createdAt)
      ];
    });
    SF.downloadCSV(`smartfreight-vehicles-${SF.toISODate(new Date())}.csv`, [
      'Vehicle ID', 'Registration', 'Type', 'Capacity (t)', 'Base city', 'Driver', 'Driver email',
      'Driver phone', 'Availability', 'Completed trips', 'Delivered value (INR)', 'Notes', 'Added'
    ], rows);
    SF.toast('CSV exported', `${rows.length} vehicle record${rows.length === 1 ? '' : 's'} downloaded.`, 'success');
  }

  async function toggleAvailability(v, viewer, api) {
    const active = SF.Store.activeBookingFor(v.id);
    if (v.available && active) {
      SF.toast('Cannot mark unavailable', `${v.reg} is committed to ${active.id} (${SF.statusMeta(active.status).label}).`, 'error');
      return;
    }
    const ok = await SF.confirm({
      title: v.available ? `Mark ${v.reg} unavailable?` : `Mark ${v.reg} available?`,
      message: v.available
        ? 'The vehicle will stop appearing as an available option in freight matching.'
        : 'The vehicle will be offered in freight matching again if its capacity and type fit.',
      confirmText: v.available ? 'Mark unavailable' : 'Mark available',
      cancelText: 'Keep current status',
      danger: false,
      icon: v.available ? 'pause-circle' : 'check-circle-2'
    });
    if (!ok) return;
    const res = SF.Vehicles.toggleAvailability(v.id, viewer);
    if (!res.ok) {
      SF.toast('Could not update vehicle', res.error, 'error');
      return;
    }
    SF.toast('Vehicle updated', `${v.reg} is now ${res.vehicle.available ? 'available' : 'unavailable'} in this installation fleet.`, 'success');
    api.render();
  }

  function openVehicle(v, viewer, api) {
    const operator = SF.Store.find('users', v.operatorId);
    const bookings = vehicleBookings(v.id);
    const delivered = bookings.filter((b) => b.status === 'delivered');
    const active = SF.Store.activeBookingFor(v.id);
    const matches = SF.Matching.forVehicle(v);
    const compatible = matches.filter((m) => m.suitable);

    const modal = SF.modal({
      title: 'Vehicle details',
      subtitle: `${v.id} · ${v.reg}`,
      wide: true,
      body: `
        <div class="detail-hero">
          <div class="dh-main">
            <b>${SF.escapeHtml(v.reg)}</b>
            <h3>${SF.escapeHtml(v.type)}</h3>
            <span class="tiny muted">${SF.escapeHtml(operator ? (operator.company || operator.name) : 'Driver removed')} · based in ${SF.escapeHtml(v.location)}</span>
          </div>
          <div class="text-right">
            ${v.available ? '<span class="badge badge-success"><span class="dot"></span>Available</span>' : '<span class="badge badge-outline"><span class="dot"></span>Unavailable</span>'}
            <div class="tiny muted mt-4">${v.capacity} t capacity</div>
          </div>
        </div>

        <div class="detail-section">
          <h4>${SF.icon('container')} Fleet record</h4>
          <div class="detail-grid three">
            ${SF.detailItem('Registration', SF.escapeHtml(v.reg), 'mono')}
            ${SF.detailItem('Vehicle type', SF.escapeHtml(v.type))}
            ${SF.detailItem('Capacity', v.capacity + ' tonnes')}
            ${SF.detailItem('Base city', SF.escapeHtml(v.location))}
            ${SF.detailItem('Added', SF.fmtDate(v.createdAt))}
            ${SF.detailItem('Availability', v.available ? 'Available' : 'Unavailable')}
          </div>
          ${v.notes ? `<div class="info-panel mt-16"><h4>Fleet note</h4><p class="small" style="margin:0">${SF.escapeHtml(v.notes)}</p></div>` : ''}
        </div>

        <div class="detail-section">
          <h4>${SF.icon('briefcase')} Driver account</h4>
          <div class="detail-grid three">
            ${SF.detailItem('Company', SF.escapeHtml(operator ? (operator.company || operator.name) : '—'))}
            ${SF.detailItem('Contact', SF.escapeHtml(operator ? operator.name : '—'))}
            ${SF.detailItem('Phone', SF.escapeHtml(operator ? operator.phone : '—'))}
            ${SF.detailItem('Email', SF.escapeHtml(operator ? operator.email : '—'))}
            ${SF.detailItem('Driver city', SF.escapeHtml(operator ? operator.city : '—'))}
            ${SF.detailItem('Account status', operator ? (operator.active === false ? 'Deactivated' : 'Active') : '—')}
          </div>
        </div>

        <div class="detail-section">
          <h4>${SF.icon('activity')} Utilisation snapshot</h4>
          <div class="detail-grid three">
            ${SF.detailItem('Completed trips', SF.num(delivered.length))}
            ${SF.detailItem('Open applications', SF.num(bookings.filter((b) => b.status === 'requested').length))}
            ${SF.detailItem('Active booking', active ? SF.escapeHtml(active.id) : 'None', active ? 'mono' : '')}
            ${SF.detailItem('Delivered value', SF.money(vehicleRevenue(v.id)))}
            ${SF.detailItem('Compatible open freight', SF.num(compatible.length))}
            ${SF.detailItem('Best match', compatible.length ? compatible[0].score + '%' : '—')}
          </div>
        </div>

        ${bookings.length ? `<div class="detail-section">
          <h4>${SF.icon('clipboard-list')} Recent booking records</h4>
          <div class="table-wrap"><table class="data"><thead><tr><th>Booking</th><th>Route</th><th>Driver</th><th>Status</th></tr></thead><tbody>
            ${SF.sortBy(bookings, (b) => new Date(b.createdAt).getTime(), 'desc').slice(0, 5).map((b) => {
              const f = SF.Store.find('freights', b.freightId);
              return `<tr><td class="mono">${SF.escapeHtml(b.id)}</td><td>${f ? SF.escapeHtml(f.pickupCity + ' → ' + f.deliveryCity) : '—'}</td>
                <td>${SF.escapeHtml(b.driverName || 'Not assigned')}</td><td>${SF.statusBadge(b.status)}</td></tr>`;
            }).join('')}
          </tbody></table></div>
        </div>` : ''}

        <p class="inline-note">${SF.icon('flask-conical')} Availability, bookings and revenue are records stored on this computer.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Close</button>
        <button type="button" class="btn ${v.available ? 'btn-outline-danger' : ''}" data-toggle-vehicle>${SF.icon(v.available ? 'pause-circle' : 'check-circle-2')} Mark ${v.available ? 'unavailable' : 'available'}</button>`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-toggle-vehicle]').addEventListener('click', () => {
      modal.close();
      toggleAvailability(v, viewer, api);
    });
  }

  function render(viewer, api) {
    const vehicles = SF.sortBy(SF.Store.all('vehicles'), (v) => new Date(v.createdAt).getTime(), 'desc');
    const rows = vehicles.map((v) => {
      const operator = SF.Store.find('users', v.operatorId);
      const bookings = vehicleBookings(v.id);
      return Object.assign({}, v, {
        operatorName: operator ? (operator.company || operator.name) : 'Driver removed',
        operatorId: v.operatorId,
        trips: bookings.filter((b) => b.status === 'delivered').length,
        revenue: vehicleRevenue(v.id),
        activeBooking: SF.Store.activeBookingFor(v.id)
      });
    });
    const available = vehicles.filter((v) => v.available);
    const busy = vehicles.filter((v) => SF.Store.activeBookingFor(v.id));
    const fleetCapacity = vehicles.reduce((s, v) => s + (Number(v.capacity) || 0), 0);
    const operatorCount = SF.unique(vehicles.map((v) => v.operatorId)).length;
    const operators = SF.unique(rows.map((v) => v.operatorId))
      .map((id) => SF.Store.find('users', id))
      .filter(Boolean)
      .sort((a, b) => String(a.company || a.name).localeCompare(String(b.company || b.name)));

    const html = `
      ${SF.pageHead({
        title: 'Vehicle management',
        subtitle: 'Review driver fleets, capacity, availability and utilisation across the platform.',
        icon: 'container',
        actions: `<button type="button" class="btn btn-secondary" id="exportVehiclesBtn">${SF.icon('download')} Export vehicles</button>
                  <a class="btn" href="${SF.basePath()}admin/bookings.html">${SF.icon('clipboard-list')} Bookings</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Registered vehicles', value: SF.num(vehicles.length), icon: 'container', foot: `${SF.icon('users')} ${operatorCount} driver${operatorCount === 1 ? '' : 's'} listed` }),
        SF.statCard({ label: 'Available now', value: `${SF.num(available.length)}/${SF.num(vehicles.length)}`, icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('sparkles')} Eligible for matching` }),
        SF.statCard({ label: 'Fleet capacity', value: SF.num(fleetCapacity) + ' t', icon: 'weight', tone: 'blue', foot: `${SF.icon('route')} Combined fleet capacity` }),
        SF.statCard({ label: 'Committed vehicles', value: SF.num(busy.length), icon: 'truck', tone: 'amber', foot: `${SF.icon('navigation')} Active booking assignment` })
      ])}

      <section class="card mt-16">
        <div class="card-head">
          <div><h3>Fleet register</h3><p>Search by registration, driver or city. Click a row for full vehicle and utilisation details.</p></div>
          <span class="badge badge-outline">${SF.icon('flask-conical')} Fleet</span>
        </div>
        <div id="adminVehiclesTable"></div>
      </section>

      
    `;

    setTimeout(() => {
      const mount = document.getElementById('adminVehiclesTable');
      if (!mount) return;

      const table = SF.table({
        mount,
        rows,
        pageSize: 9,
        search: { placeholder: 'Search registration, type, driver or city…', fields: ['reg', 'type', 'operatorName', 'location', 'notes', 'id'] },
        filters: [
          {
            key: 'type', label: 'Vehicle type',
            options: [{ value: '', label: 'All vehicle types' }].concat(SF.vehicleTypeNames.map((t) => ({ value: t, label: t }))),
            apply: (row, value) => row.type === value
          },
          {
            key: 'available', label: 'Availability',
            options: [
              { value: '', label: 'All availability' },
              { value: 'available', label: 'Available only' },
              { value: 'unavailable', label: 'Unavailable only' },
              { value: 'committed', label: 'Committed to booking' }
            ],
            apply: (row, value) => {
              if (value === 'available') return row.available === true && !row.activeBooking;
              if (value === 'unavailable') return row.available === false;
              if (value === 'committed') return !!row.activeBooking;
              return true;
            }
          },
          {
            key: 'location', label: 'Base city',
            options: [{ value: '', label: 'All base cities' }].concat(SF.unique(vehicles.map((v) => v.location)).sort().map((c) => ({ value: c, label: c }))),
            apply: (row, value) => row.location === value
          },
          {
            key: 'operatorId', label: 'Driver',
            options: [{ value: '', label: 'All drivers' }].concat(operators.map((u) => ({ value: u.id, label: u.company || u.name }))),
            apply: (row, value) => row.operatorId === value
          }
        ],
        columns: [
          {
            label: 'Vehicle', key: 'reg', sortable: true,
            render: (v) => `<div><b class="small mono">${SF.escapeHtml(v.reg)}</b><div class="tiny muted">${SF.escapeHtml(v.type)} · ${v.capacity} t</div></div>`
          },
          {
            label: 'Driver', key: 'operatorName',
            render: (v) => `<div><span class="small">${SF.escapeHtml(v.operatorName)}</span><div class="tiny muted">${SF.escapeHtml(v.location)} base</div></div>`
          },
          {
            label: 'Utilisation', key: 'trips', sortable: true, align: 'right',
            render: (v) => `<div class="small"><b>${v.trips}</b> delivered</div><div class="tiny muted">${SF.moneyShort(v.revenue)} value</div>`
          },
          {
            label: 'Current status', key: 'available', sortable: true,
            render: (v) => v.activeBooking
              ? `<span class="badge badge-info">${SF.icon('truck')} ${SF.escapeHtml(v.activeBooking.id)}</span>`
              : v.available
                ? '<span class="badge badge-success"><span class="dot"></span>Available</span>'
                : '<span class="badge badge-outline"><span class="dot"></span>Unavailable</span>'
          },
          {
            label: 'Notes', key: 'notes',
            render: (v) => `<span class="tiny muted">${SF.escapeHtml(SF.truncate(v.notes || 'No fleet note', 48))}</span>`
          },
          {
            label: '', key: 'actions', align: 'right',
            render: (v) => `<div class="flex gap-4 justify-end flex-wrap">
              <button type="button" class="btn btn-secondary btn-sm" data-vact="view" data-id="${SF.attr(v.id)}">Details</button>
              <button type="button" class="btn ${v.available ? 'btn-outline-danger' : ''} btn-sm" data-vact="toggle" data-id="${SF.attr(v.id)}" ${v.activeBooking ? 'disabled title="Committed to an active booking"' : ''}>${v.available ? 'Unavailable' : 'Available'}</button>
            </div>`
          }
        ],
        empty: { icon: 'container', title: 'No vehicles found', text: 'Try a different search, type, availability or driver filter.' },
        onRowClick: (v) => openVehicle(v, viewer, api)
      });

      mount.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-vact]');
        if (!btn || btn.disabled) return;
        e.stopPropagation();
        const v = SF.Store.find('vehicles', btn.getAttribute('data-id'));
        if (!v) return;
        if (btn.getAttribute('data-vact') === 'view') openVehicle(v, viewer, api);
        if (btn.getAttribute('data-vact') === 'toggle') toggleAvailability(v, viewer, api);
      });

      document.getElementById('exportVehiclesBtn')?.addEventListener('click', () => exportVehicles(table ? table.filtered() : rows));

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
