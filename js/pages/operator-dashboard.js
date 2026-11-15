/* ==========================================================================
   SmartFreight — operator overview
   ========================================================================== */
(function (SF) {
  'use strict';

  function drawCharts(earnings, bookings) {
    SF.chart('opEarningsChart', {
      type: 'bar',
      data: {
        labels: earnings.monthly.map((m) => m.label),
        datasets: [{
          label: 'Delivered revenue (₹)',
          data: earnings.monthly.map((m) => m.value),
          backgroundColor: 'rgba(128,0,32,0.82)',
          borderRadius: 5,
          maxBarThickness: 28
        }]
      },
      options: {
        plugins: { legend: { display: false } },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: '#F1F1F5' },
            ticks: { callback: (v) => SF.moneyShort(v) }
          },
          x: { grid: { display: false } }
        }
      }
    });

    const active = bookings.filter((b) => SF.Booking.ACTIVE.includes(b.status)).length;
    const delivered = bookings.filter((b) => b.status === 'delivered').length;
    const requested = bookings.filter((b) => b.status === 'requested').length;
    const closed = bookings.filter((b) => ['cancelled', 'rejected'].includes(b.status)).length;
    SF.chart('opBookingsChart', {
      type: 'doughnut',
      data: {
        labels: ['Pending applications', 'Active trips', 'Delivered', 'Closed'],
        datasets: [{
          data: [requested, active, delivered, closed],
          backgroundColor: ['#E6A23C', '#800020', '#16865C', '#C9C9D4'],
          borderWidth: 2,
          borderColor: '#fff',
          hoverOffset: 5
        }]
      },
      options: {
        cutout: '64%',
        plugins: { legend: { position: 'bottom' } }
      }
    });
  }

  function drawFleetMap(vehicles, openFreights) {
    const map = SF.Maps.init('opFleetMap', { zoom: 7 });
    if (!map) return;
    vehicles.forEach((v) => {
      const m = SF.Maps.vehicleMarker(map, v);
      if (m) m.bindPopup(`<strong>${SF.escapeHtml(v.reg)}</strong><br>${SF.escapeHtml(v.type)} · ${v.capacity} t<br>${SF.escapeHtml(v.location)}<br><span style="color:${v.available ? '#16865C' : '#DC3545'}">${v.available ? 'Available' : 'Unavailable'}</span>`);
    });
    openFreights.slice(0, 5).forEach((f) => {
      const c = SF.CITIES[f.pickupCity];
      if (!c) return;
      const m = SF.Maps.marker(map, [c.lat, c.lng], 'pickup', 'Pickup: ' + f.pickupCity);
      m.bindPopup(`<strong>${SF.escapeHtml(f.id)}</strong><br>${SF.escapeHtml(f.title)}<br>${SF.escapeHtml(f.pickupCity)} → ${SF.escapeHtml(f.deliveryCity)}<br>${f.weight} t · ${SF.money(f.budget)}`);
    });
    if (vehicles.length || openFreights.length) SF.Maps.fitCities(map);
  }

  function render(user) {
    const vehicles = SF.Vehicles.forOperator(user.id);
    const counts = SF.Vehicles.countsFor(user.id);
    const bookings = SF.Booking.forOperator(user.id);
    const earnings = SF.Booking.earnings(user.id);
    const active = bookings.filter((b) => SF.Booking.ACTIVE.includes(b.status));
    const requested = bookings.filter((b) => b.status === 'requested');
    const openFreights = SF.Freight.open();
    const suggestions = SF.Matching.suggestionsForOperator(user.id)
      .filter((m) => !m.existingBooking)
      .slice(0, 3);
    const returnLoads = SF.Matching.returnLoadSuggestions(user.id).slice(0, 3);
    const notifications = SF.Store.userNotifications(user.id).slice(0, 5);

    const html = `
      ${SF.pageHead({
        title: `Welcome back, ${String(user.name).split(' ')[0]}`,
        subtitle: `Fleet and delivery snapshot for <strong>${SF.escapeHtml(user.company || user.name)}</strong>. All figures are illustrative sample data.`,
        icon: 'layout-dashboard',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}operator/available-freight.html">${SF.icon('package-search')} Find freight</a>
                  <a class="btn" href="${SF.basePath()}operator/vehicles.html">${SF.icon('plus')} Add vehicle</a>`
      })}

      ${requested.length ? `<div class="alert-bar">${SF.icon('clock')}<div><b>${requested.length} application${requested.length === 1 ? '' : 's'} awaiting an owner decision.</b> Keep an eye on My Bookings for confirmations. <a href="${SF.basePath()}operator/bookings.html?tab=tab-requests">Review applications</a></div></div>` : ''}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Fleet size', value: SF.num(counts.total), icon: 'container', foot: `${SF.icon('check-circle-2')} ${counts.available} available · ${counts.total - counts.available} unavailable` }),
        SF.statCard({ label: 'Active trips', value: SF.num(counts.activeBookings), icon: 'truck', tone: 'blue', foot: `${SF.icon('route')} Confirmed to in transit` }),
        SF.statCard({ label: 'Pending applications', value: SF.num(counts.requests), icon: 'clock', tone: 'amber', feature: counts.requests > 0, foot: counts.requests ? `${SF.icon('bell')} Waiting on owners` : `${SF.icon('check')} No pending applications` }),
        SF.statCard({ label: 'Earned this month', value: SF.moneyShort(earnings.thisMonth), icon: 'wallet', tone: 'green', foot: `${SF.icon('trending-up')} ${SF.moneyShort(earnings.pipelineValue)} in pipeline` })
      ])}

      <div class="grid-main mt-16">
        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>Earnings trend</h3><p>Delivered booking value over the last six months</p></div>
              <a class="btn btn-secondary btn-sm" href="${SF.basePath()}operator/earnings.html">Full earnings ${SF.icon('arrow-right')}</a>
            </div>
            <div class="card-body"><div class="chart-box"><canvas id="opEarningsChart" role="img" aria-label="Monthly delivered revenue"></canvas></div></div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Active deliveries</h3><p>Trips that need driver assignment or stage updates</p></div>
              <a class="btn btn-secondary btn-sm" href="${SF.basePath()}operator/deliveries.html">Manage ${SF.icon('arrow-right')}</a>
            </div>
            <div class="card-body" style="padding-top:6px;padding-bottom:10px">
              ${active.length ? active.slice(0, 4).map((b) => {
                const f = SF.Store.find('freights', b.freightId);
                const v = SF.Store.find('vehicles', b.vehicleId);
                return `<div class="list-row">
                  <span class="lr-icon" style="background:var(--burgundy-tint);color:var(--burgundy)">${SF.icon('truck')}</span>
                  <div class="lr-main">
                    <b>${SF.escapeHtml(f ? f.pickupCity + ' → ' + f.deliveryCity : b.trackingId)}</b>
                    <span>${SF.escapeHtml(b.id)} · ${SF.escapeHtml(v ? v.reg : 'Vehicle')} · ${SF.escapeHtml(b.driverName || 'Driver not assigned')}</span>
                    <div style="margin-top:6px">${SF.progress(SF.Booking.progress(b).percent)}</div>
                  </div>
                  <div class="lr-right">
                    ${SF.statusBadge(b.status)}
                    <div class="mt-4"><a class="btn-link tiny" href="${SF.basePath()}operator/deliveries.html?q=${encodeURIComponent(b.id)}">Manage ${SF.icon('arrow-right')}</a></div>
                  </div>
                </div>`;
              }).join('') : SF.emptyState({
                icon: 'truck', title: 'No active deliveries',
                text: 'Once an owner confirms one of your applications you can assign a driver here.',
                action: `<a class="btn btn-secondary btn-sm" href="${SF.basePath()}operator/bookings.html">View applications</a>`
              })}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Recommended freight</h3><p>Highest-scoring open requests for your fleet</p></div>
              <a class="btn btn-secondary btn-sm" href="${SF.basePath()}operator/matching.html">Smart matching ${SF.icon('arrow-right')}</a>
            </div>
            <div class="card-body" style="padding-top:6px;padding-bottom:10px">
              ${suggestions.length ? suggestions.map((m) => {
                const f = m.freight;
                return `<div class="list-row">
                  <span class="lr-icon" style="background:var(--success-soft);color:var(--success)">${SF.icon('sparkles')}</span>
                  <div class="lr-main">
                    <b>${SF.escapeHtml(f.title)}</b>
                    <span>${SF.escapeHtml(f.id)} · ${SF.escapeHtml(f.pickupCity)} → ${SF.escapeHtml(f.deliveryCity)} · ${f.weight} t · ${SF.money(f.budget)}</span>
                    <span>Best with ${SF.escapeHtml(m.vehicle.reg)} · ${SF.escapeHtml(m.categoryLabel)}</span>
                  </div>
                  <div class="lr-right">
                    <b class="score-${SF.Page.scoreClass(m.category)}" style="font-family:var(--font-display);font-size:17px">${m.score}%</b>
                    <div class="mt-4"><a class="btn-link tiny" href="${SF.basePath()}operator/available-freight.html?q=${encodeURIComponent(f.id)}">Review</a></div>
                  </div>
                </div>`;
              }).join('') : SF.emptyState({
                icon: 'package-search', title: 'No strong matches right now',
                text: 'New freight requests appear here as owners post them. You can still browse every open request.',
                action: `<a class="btn btn-secondary btn-sm" href="${SF.basePath()}operator/available-freight.html">Browse available freight</a>`
              })}
            </div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Booking mix</h3><p>All applications and trips</p></div></div>
            <div class="card-body"><div class="chart-box sm"><canvas id="opBookingsChart" role="img" aria-label="Booking status distribution"></canvas></div></div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Return-load suggestions</h3><p>Geographic compatibility only</p></div>
              <a class="btn-link tiny" href="${SF.basePath()}operator/available-freight.html?return=1">All ${SF.icon('arrow-right')}</a>
            </div>
            <div class="card-body" style="padding-top:6px;padding-bottom:10px">
              ${returnLoads.length ? returnLoads.map((r) => `
                <div class="list-row">
                  <span class="lr-icon" style="background:var(--warning-soft);color:var(--warning)">${SF.icon('repeat')}</span>
                  <div class="lr-main">
                    <b>${SF.escapeHtml(r.freight.pickupCity)} → ${SF.escapeHtml(r.freight.deliveryCity)}</b>
                    <span>${SF.escapeHtml(r.freight.id)} · pickup ${r.pickupKm} km from your delivery point</span>
                    <span class="badge ${r.backhaulAligned ? 'badge-success' : 'badge-outline'} badge-sm mt-4">${SF.escapeHtml(r.compatibility)}</span>
                  </div>
                  <div class="lr-right">
                    <a class="btn btn-secondary btn-sm" href="${SF.basePath()}operator/available-freight.html?q=${encodeURIComponent(r.freight.id)}">View</a>
                  </div>
                </div>`).join('') : `<p class="small muted" style="padding:10px 0">Return-load ideas appear after you have confirmed or completed a trip.</p>`}
              <p class="inline-note mt-8">${SF.icon('info')} Compatibility is geographic only — the route is not optimised or road-verified.</p>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Quick actions</h3><p>Shortcuts for your fleet desk</p></div></div>
            <div class="card-body">
              <div class="quick-grid">
                <a class="quick-action" href="${SF.basePath()}operator/vehicles.html">
                  <span class="qa-icon">${SF.icon('container')}</span><b>Manage fleet</b><span>Add or edit vehicles</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}operator/available-freight.html">
                  <span class="qa-icon">${SF.icon('package-search')}</span><b>Find freight</b><span>${openFreights.length} open requests</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}operator/deliveries.html">
                  <span class="qa-icon">${SF.icon('route')}</span><b>Update delivery</b><span>Assign driver & stages</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}operator/earnings.html">
                  <span class="qa-icon">${SF.icon('wallet')}</span><b>Earnings</b><span>${SF.moneyShort(earnings.gross)} delivered</span>
                </a>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Fleet map</h3><p>Vehicle bases and open pickup points</p></div>
              <span class="badge badge-outline">${SF.icon('map')} Simulated map</span>
            </div>
            <div class="card-body" style="padding:12px">
              <div class="map-shell" style="position:relative">
                <div class="map-badge">${SF.icon('container')} <span>Vehicle bases — <b>not live GPS</b></span></div>
                <div class="map-canvas small" id="opFleetMap" role="img" aria-label="Map of fleet bases and open freight pickups"></div>
              </div>
              <p class="inline-note mt-8">${SF.icon('info')} Markers show city centres. Vehicle movement is never tracked in real time.</p>
            </div>
          </section>
        </div>
      </div>

      <div class="grid-even mt-16">
        <section class="card">
          <div class="card-head"><div><h3>Fleet snapshot</h3><p>Capacity by vehicle</p></div></div>
          <div class="card-body" style="padding-top:6px">
            ${vehicles.length ? vehicles.slice(0, 5).map((v) => `
              <div class="list-row">
                <span class="lr-icon" style="background:${v.available ? 'var(--success-soft)' : 'var(--bg)'};color:${v.available ? 'var(--success)' : 'var(--muted)'}">${SF.icon('truck')}</span>
                <div class="lr-main"><b>${SF.escapeHtml(v.reg)}</b><span>${SF.escapeHtml(v.type)} · ${v.capacity} t · ${SF.escapeHtml(v.location)}</span></div>
                <div class="lr-right">${v.available ? '<span class="badge badge-success">Available</span>' : '<span class="badge badge-outline">Unavailable</span>'}</div>
              </div>`).join('') : SF.emptyState({ icon: 'container', title: 'No vehicles yet', text: 'Add your first vehicle to start matching freight.', action: `<a class="btn btn-sm mt-8" href="${SF.basePath()}operator/vehicles.html">Add vehicle</a>` })}
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div><h3>Latest updates</h3><p>Notifications from your workspace</p></div>
            <a class="btn-link tiny" href="${SF.basePath()}operator/bookings.html">Bookings</a>
          </div>
          <div class="card-body" style="padding-top:4px">
            ${notifications.length ? `<div class="activity-list">${notifications.map((n) => `
              <div class="activity-item">
                <span class="ai-icon">${SF.icon(n.icon || 'bell')}</span>
                <div class="ai-body"><p>${SF.escapeHtml(n.message)}</p><span>${SF.relTime(n.ts)}</span></div>
              </div>`).join('')}</div>` : SF.emptyState({ icon: 'bell-off', title: 'No updates yet', text: 'New freight matches and booking decisions will appear here.' })}
          </div>
        </section>
      </div>

      
    `;

    setTimeout(() => {
      drawCharts(earnings, bookings);
      drawFleetMap(vehicles, openFreights);
    }, 30);

    return html;
  }

  SF.Page.boot('operator', render);
})(window.SF);
