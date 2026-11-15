/* ==========================================================================
   SmartFreight — admin: platform overview
   ========================================================================== */
(function (SF) {
  'use strict';

  function drawCharts(freights, bookings) {
    const requests = SF.Analytics.monthlyFreights(freights, 6);
    const deliveries = SF.Analytics.monthlyDeliveries(bookings, 6);

    SF.chart('adminGrowthChart', {
      type: 'bar',
      data: {
        labels: requests.labels,
        datasets: [
          {
            label: 'Freight requests posted',
            data: requests.values,
            backgroundColor: 'rgba(128,0,32,0.82)',
            borderRadius: 5,
            maxBarThickness: 28
          },
          {
            label: 'Deliveries completed',
            data: deliveries.values,
            type: 'line',
            borderColor: '#16865C',
            backgroundColor: 'rgba(22,134,92,0.12)',
            borderWidth: 2.4,
            pointRadius: 3,
            pointBackgroundColor: '#16865C',
            tension: 0.35,
            fill: true
          }
        ]
      },
      options: {
        plugins: { legend: { position: 'bottom' } },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#F1F1F5' } },
          x: { grid: { display: false } }
        }
      }
    });

    const status = SF.Analytics.statusDistribution(bookings);
    SF.chart('adminStatusChart', {
      type: 'doughnut',
      data: {
        labels: status.map((s) => s.label),
        datasets: [{
          data: status.map((s) => s.value),
          backgroundColor: SF.Analytics.donutColors,
          borderWidth: 2,
          borderColor: '#fff',
          hoverOffset: 5
        }]
      },
      options: { cutout: '62%', plugins: { legend: { position: 'bottom' } } }
    });
  }

  function render(user, api) {
    const users = SF.Store.all('users');
    const vehicles = SF.Store.all('vehicles');
    const freights = SF.Store.all('freights');
    const bookings = SF.Store.all('bookings');
    const stats = SF.Store.stats();
    const summary = SF.Analytics.summary();
    const pending = bookings.filter((b) => b.status === 'requested');
    const inactive = users.filter((u) => u.active === false);
    const activities = SF.sortBy(SF.Store.all('activities'), (a) => new Date(a.ts || a.createdAt).getTime(), 'desc').slice(0, 8);
    const recentUsers = SF.sortBy(users, (u) => new Date(u.createdAt).getTime(), 'desc').slice(0, 5);

    const html = `
      ${SF.pageHead({
        title: 'Platform overview',
        subtitle: 'Marketplace health, moderation queue and recent activity across the SmartFreight local environment.',
        icon: 'layout-dashboard',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}admin/analytics.html">${SF.icon('bar-chart-3')} Analytics</a>
                  <a class="btn" href="${SF.basePath()}admin/reports.html">${SF.icon('file-text')} Reports</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Registered users', value: SF.num(stats.totalUsers), icon: 'users', foot: `${SF.icon('briefcase')} ${stats.businesses} owner · ${SF.icon('truck')} ${stats.operators} driver${stats.operators === 1 ? '' : 's'}` }),
        SF.statCard({ label: 'Freight requests', value: SF.num(stats.totalFreights), icon: 'package', foot: `${SF.icon('circle-dot')} ${stats.openFreights} open for matching` }),
        SF.statCard({ label: 'Bookings', value: SF.num(stats.totalBookings), icon: 'clipboard-list', tone: 'blue', foot: `${SF.icon('clock')} ${stats.pendingBookings} pending · ${stats.activeShipments} active` }),
        SF.statCard({ label: 'Illustrative GMV', value: SF.moneyShort(stats.revenue), icon: 'wallet', tone: 'green', foot: `${SF.icon('check-circle-2')} ${stats.completedDeliveries} delivered bookings` })
      ])}

      ${SF.Page.kpiStrip([
        { label: 'Available vehicles', value: `${stats.availableVehicles}/${stats.totalVehicles}` },
        { label: 'Match rate', value: summary.matchRate + '%' },
        { label: 'Avg. match score', value: summary.averageScore + '%' },
        { label: 'Utilisation', value: summary.utilisationRate + '%', small: 'last 30 days' },
        { label: 'Return-load trips', value: SF.num(summary.returnLoads) },
        { label: 'Est. CO₂ avoided', value: SF.num(summary.co2SavedKg) + ' kg', small: 'illustrative' }
      ])}

      <div class="grid-main mt-16">
        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>Freight & delivery trend</h3><p>Last six months of records</p></div>
              <span class="badge badge-outline">${SF.icon('chart-no-axes-combined')} Illustrative</span>
            </div>
            <div class="card-body"><div class="chart-box"><canvas id="adminGrowthChart" role="img" aria-label="Monthly freight requests and deliveries"></canvas></div></div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Moderation queue</h3><p>Items that may need an administrator’s attention</p></div>
              <span class="badge ${pending.length + inactive.length ? 'badge-warning' : 'badge-success'}">${pending.length + inactive.length} open item${pending.length + inactive.length === 1 ? '' : 's'}</span>
            </div>
            <div class="card-body" style="padding-top:6px;padding-bottom:10px">
              ${pending.length + inactive.length ? `
                ${pending.slice(0, 4).map((b) => {
                  const f = SF.Store.find('freights', b.freightId);
                  return `<div class="list-row">
                    <span class="lr-icon" style="background:var(--warning-soft);color:var(--warning)">${SF.icon('clock')}</span>
                    <div class="lr-main"><b>Booking request ${SF.escapeHtml(b.id)}</b>
                      <span>${SF.escapeHtml(SF.userName(b.operatorId))} applied for ${SF.escapeHtml(f ? f.title : b.freightId)} · ${b.score}% match</span></div>
                    <div class="lr-right"><a class="btn btn-secondary btn-sm" href="${SF.basePath()}admin/bookings.html?q=${encodeURIComponent(b.id)}">Review</a></div>
                  </div>`;
                }).join('')}
                ${inactive.slice(0, 4).map((u) => `<div class="list-row">
                  <span class="lr-icon" style="background:var(--error-soft, #FDECEE);color:var(--error)">${SF.icon('user-x')}</span>
                  <div class="lr-main"><b>Deactivated account · ${SF.escapeHtml(u.company || u.name)}</b>
                    <span>${SF.escapeHtml(u.email)} · ${SF.ROLES[u.role].label}</span></div>
                  <div class="lr-right"><a class="btn btn-secondary btn-sm" href="${SF.basePath()}admin/users.html?q=${encodeURIComponent(u.email)}">Review</a></div>
                </div>`).join('')}
              ` : SF.emptyState({ icon: 'shield-check', title: 'Queue is clear', text: 'No pending booking applications or deactivated accounts need attention.' })}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Recent platform activity</h3><p>Newest activity log entries</p></div>
              <a class="btn-link tiny" href="${SF.basePath()}admin/reports.html#activity">Full log</a>
            </div>
            <div class="card-body" style="padding-top:4px">
              ${activities.length ? `<div class="activity-list">${activities.map((a) => `
                <div class="activity-item">
                  <span class="ai-icon">${SF.icon(a.icon || 'activity')}</span>
                  <div class="ai-body"><p><b>${SF.escapeHtml(a.actorName || 'SmartFreight')}</b> ${SF.escapeHtml(a.message || '')}</p><span>${SF.relTime(a.ts || a.createdAt)} · ${SF.escapeHtml(a.role || 'system')}</span></div>
                </div>`).join('')}</div>` : SF.emptyState({ icon: 'activity', title: 'No activity yet', text: 'Platform actions will appear here as platform users work.' })}
            </div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Booking status mix</h3><p>All bookings</p></div></div>
            <div class="card-body"><div class="chart-box sm"><canvas id="adminStatusChart" role="img" aria-label="Booking status distribution"></canvas></div></div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Quick actions</h3><p>Common admin tasks</p></div></div>
            <div class="card-body">
              <div class="quick-grid">
                <a class="quick-action" href="${SF.basePath()}admin/users.html">
                  <span class="qa-icon">${SF.icon('users')}</span><b>Manage users</b><span>Roles and access</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}admin/freight.html">
                  <span class="qa-icon">${SF.icon('package')}</span><b>Freight</b><span>${freights.length} requests</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}admin/bookings.html">
                  <span class="qa-icon">${SF.icon('clipboard-list')}</span><b>Bookings</b><span>${pending.length} pending</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}admin/settings.html">
                  <span class="qa-icon">${SF.icon('settings')}</span><b>Data settings</b><span>Reset platform data</span>
                </a>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Newest accounts</h3><p>Registrations in the dataset</p></div>
              <a class="btn-link tiny" href="${SF.basePath()}admin/users.html">All users</a>
            </div>
            <div class="card-body" style="padding-top:6px;padding-bottom:10px">
              ${recentUsers.map((u) => `<div class="list-row">
                <span class="lr-icon" style="background:var(--burgundy-tint);color:var(--burgundy);font-weight:700;font-size:11px">${SF.escapeHtml(SF.initials(u.company || u.name))}</span>
                <div class="lr-main"><b>${SF.escapeHtml(u.company || u.name)}</b><span>${SF.escapeHtml(u.email)} · ${SF.ROLES[u.role].label}</span></div>
                <div class="lr-right">${u.active === false ? '<span class="badge badge-error">Inactive</span>' : '<span class="badge badge-success">Active</span>'}</div>
              </div>`).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Platform totals</h3><p>At a glance</p></div></div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Owners', stats.businesses)}
                ${SF.detailItem('Drivers', stats.operators)}
                ${SF.detailItem('Vehicles', stats.totalVehicles)}
                ${SF.detailItem('Available', stats.availableVehicles)}
                ${SF.detailItem('Freight requests', stats.totalFreights)}
                ${SF.detailItem('Cancelled bookings', stats.cancelledBookings)}
              </div>
              <div class="divider"></div>
              <p class="inline-note" style="margin:0">${SF.icon('flask-conical')} All records are fictional and stored on this computer.</p>
            </div>
          </section>
        </div>
      </div>

      
    `;

    setTimeout(() => drawCharts(freights, bookings), 30);
    return html;
  }

  SF.Page.boot('admin', render);
})(window.SF);
