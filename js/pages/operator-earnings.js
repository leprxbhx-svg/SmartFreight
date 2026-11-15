/* ==========================================================================
   SmartFreight — operator: illustrative earnings & route performance
   ========================================================================== */
(function (SF) {
  'use strict';

  function monthKey(d) {
    const x = new Date(d);
    return `${x.getFullYear()}-${x.getMonth()}`;
  }

  function deliveredRows(bookings) {
    return bookings.filter((b) => b.status === 'delivered')
      .sort((a, b) => new Date(b.deliveredAt || b.updatedAt || b.createdAt) - new Date(a.deliveredAt || a.updatedAt || a.createdAt));
  }

  function amountOf(b) {
    const f = SF.Store.find('freights', b.freightId);
    return f ? Number(f.budget) || 0 : 0;
  }

  function exportCsv(delivered) {
    if (!delivered.length) {
      SF.toast('Nothing to export', 'No delivered bookings are recorded for this driver yet.', 'info');
      return;
    }
    const rows = delivered.map((b) => {
      const f = SF.Store.find('freights', b.freightId);
      const v = SF.Store.find('vehicles', b.vehicleId);
      return [
        b.id, b.trackingId, f ? f.id : '', f ? f.title : '',
        f ? f.pickupCity + ' → ' + f.deliveryCity : '',
        v ? v.reg : '', b.driverName || '',
        SF.fmtDate(b.deliveredAt || b.updatedAt || b.createdAt),
        amountOf(b), b.isReturnLoad ? 'Yes' : 'No'
      ];
    });
    SF.downloadCSV(`smartfreight-earnings-${SF.toISODate(new Date())}.csv`, [
      'Booking', 'Tracking ID', 'Freight ID', 'Freight title', 'Route', 'Vehicle', 'Driver', 'Delivered', 'Freight value (INR)', 'Return load'
    ], rows);
    SF.toast('CSV exported', `${rows.length} delivered booking${rows.length === 1 ? '' : 's'} downloaded.`, 'success');
  }

  function exportRoutes(routes) {
    if (!routes.length) {
      SF.toast('Nothing to export', 'No completed routes are recorded yet.', 'info');
      return;
    }
    SF.downloadCSV(`smartfreight-routes-${SF.toISODate(new Date())}.csv`, ['Route', 'Trips', 'Revenue (INR)'],
      routes.map((r) => [r.route, r.trips, r.revenue]));
    SF.toast('Route CSV exported', `${routes.length} route${routes.length === 1 ? '' : 's'} downloaded.`, 'success');
  }

  function drawCharts(earnings) {
    SF.chart('opEarningsChart', {
      type: 'bar',
      data: {
        labels: earnings.monthly.map((m) => m.label),
        datasets: [{
          label: 'Delivered freight value (₹)',
          data: earnings.monthly.map((m) => m.value),
          backgroundColor: 'rgba(128,0,32,0.82)',
          borderRadius: 5,
          maxBarThickness: 30
        }]
      },
      options: {
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, grid: { color: '#F1F1F5' }, ticks: { callback: (v) => SF.moneyShort(v) } },
          x: { grid: { display: false } }
        }
      }
    });

    const routes = earnings.routes.slice(0, 7);
    SF.chart('opRouteChart', {
      type: 'bar',
      data: {
        labels: routes.length ? routes.map((r) => r.route) : ['No completed routes'],
        datasets: [{
          label: 'Freight value (₹)',
          data: routes.length ? routes.map((r) => r.revenue) : [0],
          backgroundColor: ['#800020', '#A52A45', '#B44A66', '#C98B9B', '#D9AAB5', '#16865C', '#E6A23C'],
          borderRadius: 5,
          maxBarThickness: 22
        }]
      },
      options: {
        indexAxis: 'y',
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, grid: { color: '#F1F1F5' }, ticks: { callback: (v) => SF.moneyShort(v) } },
          y: { grid: { display: false } }
        }
      }
    });

    const requestedValue = earnings.bookings.filter((b) => b.status === 'requested').reduce((s, b) => s + amountOf(b), 0);
    SF.chart('opValueMixChart', {
      type: 'doughnut',
      data: {
        labels: ['Delivered value', 'Active pipeline', 'Pending applications'],
        datasets: [{
          data: [earnings.gross, earnings.pipelineValue, requestedValue],
          backgroundColor: ['#16865C', '#800020', '#E6A23C'],
          borderWidth: 2,
          borderColor: '#fff',
          hoverOffset: 5
        }]
      },
      options: {
        cutout: '64%',
        plugins: {
          legend: { position: 'bottom' },
          tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${SF.money(ctx.raw)}` } }
        }
      }
    });
  }

  function openDelivered(b, user) {
    const f = SF.Store.find('freights', b.freightId);
    const v = SF.Store.find('vehicles', b.vehicleId);
    const modal = SF.modal({
      title: 'Delivered booking',
      subtitle: `${b.id} · ${b.trackingId}`,
      wide: true,
      body: `<div class="detail-hero">
          <div class="dh-main"><b>${SF.escapeHtml(b.id)}</b><h3>${SF.escapeHtml(f ? f.title : 'Freight record')}</h3>
          <span class="tiny muted">Delivered ${SF.fmtDate(b.deliveredAt || b.updatedAt || b.createdAt)}</span></div>
          <div class="text-right">${SF.statusBadge(b.status)}<div class="tiny muted mt-4">${SF.money(amountOf(b))} freight value</div></div>
        </div>
        ${f ? `<div class="detail-section"><h4>${SF.icon('route')} Route</h4>${SF.Page.routeBlock(f, { addresses: true })}</div>` : ''}
        <div class="detail-section">
          <h4>${SF.icon('clipboard-list')} Trip summary</h4>
          <div class="detail-grid three">
            ${SF.detailItem('Freight', f ? SF.escapeHtml(f.id) : '—', 'mono')}
            ${SF.detailItem('Cargo', f ? SF.escapeHtml(f.cargoType) : '—')}
            ${SF.detailItem('Weight', f ? f.weight + ' t' : '—')}
            ${SF.detailItem('Vehicle', SF.escapeHtml(v ? v.reg + ' · ' + v.type : 'Removed'))}
            ${SF.detailItem('Driver', SF.escapeHtml(b.driverName || '—'))}
            ${SF.detailItem('Return load', b.isReturnLoad ? 'Yes · ' + (b.returnDistanceKm || 0) + ' km avoided' : 'No')}
            ${SF.detailItem('Freight value', SF.money(amountOf(b)))}
            ${SF.detailItem('Match score', b.score + '%')}
            ${SF.detailItem('Owner', SF.escapeHtml(SF.userName(b.businessId)))}
          </div>
        </div>
        <div class="detail-section"><h4>${SF.icon('activity')} Lifecycle</h4>${SF.Tracking.timelineHtml(b)}</div>
        <p class="inline-note">${SF.icon('flask-conical')} Freight value is the owner budget recorded in this installation, not a settled payment.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Close</button>`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
  }

  function render(user, api) {
    const earnings = SF.Booking.earnings(user.id);
    const delivered = deliveredRows(earnings.bookings);
    const deliveries = SF.Analytics.monthlyDeliveries(earnings.bookings, 6);
    const monthlyRows = earnings.monthly.map((m, i) => ({ label: m.label, value: m.value, count: deliveries.values[i] || 0 }));
    const routes = earnings.routes;
    const allBookings = earnings.bookings;
    const requestedValue = allBookings.filter((b) => b.status === 'requested').reduce((s, b) => s + amountOf(b), 0);
    const bestRoute = routes[0] || null;

    const html = `
      ${SF.pageHead({
        title: 'Earnings overview',
        subtitle: 'Illustrative freight value, route performance and pipeline for your fleet. These are not settled payments.',
        icon: 'wallet',
        actions: `<button type="button" class="btn btn-secondary" id="exportEarningsTop">${SF.icon('download')} Export earnings CSV</button>
                  <a class="btn" href="${SF.basePath()}operator/available-freight.html">${SF.icon('package-search')} Find freight</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Delivered value', value: SF.moneyShort(earnings.gross), icon: 'wallet', tone: 'green', foot: `${SF.icon('check-circle-2')} ${SF.num(earnings.completed)} completed trip${earnings.completed === 1 ? '' : 's'}` }),
        SF.statCard({ label: 'This month', value: SF.moneyShort(earnings.thisMonth), icon: 'calendar', tone: 'blue', foot: `${SF.icon('trending-up')} Delivered in the current month` }),
        SF.statCard({ label: 'Active pipeline', value: SF.moneyShort(earnings.pipelineValue), icon: 'truck', tone: 'amber', foot: `${SF.icon('clock')} Confirmed to in transit` }),
        SF.statCard({ label: 'Pending applications', value: SF.moneyShort(requestedValue), icon: 'send', tone: 'grey', foot: `${SF.icon('clipboard-list')} Not yet confirmed by an owner` })
      ])}

      <div class="grid-main mt-16">
        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>Monthly delivered value</h3><p>Freight budgets on bookings delivered in the last six months</p></div>
              <span class="badge badge-outline">${SF.icon('chart-no-axes-combined')} Illustrative</span>
            </div>
            <div class="card-body"><div class="chart-box"><canvas id="opEarningsChart" role="img" aria-label="Monthly delivered freight value"></canvas></div></div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Route performance</h3><p>Completed trips grouped by lane</p></div>
              <button type="button" class="btn btn-secondary btn-sm" id="exportRoutes">${SF.icon('download')} Route CSV</button>
            </div>
            <div class="card-body">
              <div class="chart-box"><canvas id="opRouteChart" role="img" aria-label="Revenue by route"></canvas></div>
              <div class="table-wrap mt-16">
                <table class="data">
                  <thead><tr><th>Route</th><th class="text-right">Trips</th><th class="text-right">Freight value</th></tr></thead>
                  <tbody>
                    ${routes.length ? routes.map((r) => `<tr><td>${SF.escapeHtml(r.route)}</td><td class="text-right">${r.trips}</td><td class="text-right mono">${SF.money(r.revenue)}</td></tr>`).join('') : `<tr><td colspan="3">${SF.emptyState({ icon: 'route', title: 'No completed routes', text: 'Deliver your first shipment to populate route performance.' })}</td></tr>`}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Delivered bookings</h3><p>Every completed trip with its illustrative freight value</p></div>
              <button type="button" class="btn btn-secondary btn-sm" id="exportEarningsTable">${SF.icon('download')} CSV</button>
            </div>
            ${delivered.length ? '<div id="earningsTable"></div>' : SF.emptyState({
              icon: 'wallet', title: 'No delivered bookings yet',
              text: 'Earnings are calculated from delivered bookings only. Pending applications and active trips are shown as pipeline instead.',
              action: `<a class="btn btn-secondary btn-sm mt-8" href="${SF.basePath()}operator/deliveries.html">Manage deliveries</a>`
            })}
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Value by stage</h3><p>Freight value, not net profit</p></div></div>
            <div class="card-body"><div class="chart-box sm"><canvas id="opValueMixChart" role="img" aria-label="Freight value by booking stage"></canvas></div></div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Earnings snapshot</h3><p>Estimates from booking records</p></div></div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Completed trips', earnings.completed)}
                ${SF.detailItem('Average per trip', SF.money(earnings.average))}
                ${SF.detailItem('Best lane', bestRoute ? SF.escapeHtml(bestRoute.route) : '—')}
                ${SF.detailItem('Best lane value', bestRoute ? SF.money(bestRoute.revenue) : '—')}
                ${SF.detailItem('Total bookings', allBookings.length)}
                ${SF.detailItem('Delivered share', SF.pct(earnings.completed, allBookings.length) + '%')}
              </div>
              <div class="divider"></div>
              <div class="notice warning" style="margin:0">${SF.icon('info')}<div><b>Illustrative only.</b> Figures use the freight budget recorded on each booking. Fuel, driver wages, maintenance, tolls, taxes and platform fees are not deducted, so this is not profit.</div></div>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Return-load impact</h3><p>Geographic compatibility in this installation</p></div></div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Return-load trips', allBookings.filter((b) => b.isReturnLoad && b.status !== 'cancelled').length)}
                ${SF.detailItem('Empty km avoided', SF.num(allBookings.filter((b) => b.isReturnLoad).reduce((s, b) => s + (Number(b.returnDistanceKm) || 0), 0)) + ' km')}
              </div>
              <p class="inline-note mt-12">${SF.icon('info')} Return-load figures are based on confirmed return-load matches in the records, not live telematics or an optimised backhaul plan.</p>
              <a class="btn btn-secondary btn-block mt-12" href="${SF.basePath()}operator/available-freight.html?return=1">${SF.icon('repeat')} View return-load suggestions</a>
            </div>
          </section>
        </div>
      </div>

      
    `;

    setTimeout(() => {
      drawCharts(earnings);

      const open = (b) => openDelivered(b, user);
      if (delivered.length) {
        SF.table({
          mount: '#earningsTable',
          rows: delivered,
          pageSize: 6,
          search: { placeholder: 'Search booking, freight, route or vehicle…', fields: ['id', 'trackingId', 'freightId', 'vehicleId', 'driverName'] },
          columns: [
            {
              label: 'Booking', key: 'id', sortable: true,
              render: (b) => `<div><b class="small mono">${SF.escapeHtml(b.id)}</b><div class="mono-id">${SF.escapeHtml(b.trackingId)}</div></div>`
            },
            {
              label: 'Route', key: 'freightId', sortable: true,
              render: (b) => {
                const f = SF.Store.find('freights', b.freightId);
                return f ? `<div><b class="small">${SF.escapeHtml(f.pickupCity)} → ${SF.escapeHtml(f.deliveryCity)}</b><div class="tiny muted">${SF.escapeHtml(f.title)}</div></div>` : '<span class="muted">Freight removed</span>';
              }
            },
            {
              label: 'Delivered', key: 'deliveredAt', sortable: true,
              render: (b) => `<span class="small">${SF.fmtDate(b.deliveredAt || b.updatedAt || b.createdAt)}</span>`
            },
            {
              label: 'Value', key: 'score', align: 'right', sortable: true,
              sortValue: (b) => amountOf(b),
              render: (b) => `<b class="mono">${SF.money(amountOf(b))}</b>${b.isReturnLoad ? '<div class="tiny" style="color:var(--warning)">Return load</div>' : ''}`
            }
          ],
          empty: { icon: 'wallet', title: 'No delivered bookings', text: 'Completed trips will appear here with their illustrative freight value.' },
          onRowClick: open
        });
      }

      document.getElementById('exportEarningsTop')?.addEventListener('click', () => exportCsv(delivered));
      document.getElementById('exportEarningsTable')?.addEventListener('click', () => exportCsv(delivered));
      document.getElementById('exportRoutes')?.addEventListener('click', () => exportRoutes(routes));
    }, 30);

    return html;
  }

  SF.Page.boot('operator', render);
})(window.SF);
