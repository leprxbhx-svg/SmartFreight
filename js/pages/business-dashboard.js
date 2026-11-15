/* ==========================================================================
   SmartFreight — business overview
   ========================================================================== */
(function (SF) {
  'use strict';

  function bookingFreight(b) { return SF.Store.find('freights', b.freightId); }

  function drawChart(freights, bookings) {
    const req = SF.Analytics.monthlyFreights(freights, 6);
    const del = SF.Analytics.monthlyDeliveries(bookings, 6);
    SF.chart('bizActivityChart', {
      type: 'bar',
      data: {
        labels: req.labels,
        datasets: [
          {
            label: 'Freight requests posted',
            data: req.values,
            backgroundColor: 'rgba(128,0,32,0.82)',
            borderRadius: 5,
            maxBarThickness: 26
          },
          {
            label: 'Shipments delivered',
            data: del.values,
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
  }

  function drawMap(freights) {
    const canvas = document.getElementById('bizNetworkMap');
    if (!canvas) return;
    const map = SF.Maps.init(canvas, { zoom: 6 });
    if (!map) return;
    const seen = new Set();
    freights.slice(0, 6).forEach((f) => {
      SF.Maps.drawDemoRoute(map, f.pickupCity, f.deliveryCity);
      [f.pickupCity, f.deliveryCity].forEach((city) => {
        if (seen.has(city)) return;
        seen.add(city);
        const c = SF.CITIES[city];
        if (!c) return;
        const m = SF.Maps.marker(map, [c.lat, c.lng], city === f.deliveryCity ? 'dest' : 'pickup', city);
        m.bindPopup(`<strong>${SF.escapeHtml(city)}</strong><br>${SF.escapeHtml(f.id)} · ${SF.escapeHtml(f.title)}`);
      });
    });
    if (seen.size) SF.Maps.fitCities(map);
  }

  function shipmentRow(b) {
    const f = bookingFreight(b);
    if (!f) return '';
    const progress = SF.Booking.progress(b);
    return `<div class="list-row">
      <span class="lr-icon" style="background:var(--burgundy-tint);color:var(--burgundy)">${SF.icon('truck')}</span>
      <div class="lr-main">
        <b>${SF.escapeHtml(f.pickupCity)} → ${SF.escapeHtml(f.deliveryCity)}</b>
        <span>${SF.escapeHtml(b.trackingId)} · ${SF.escapeHtml(f.title)}</span>
        <div style="margin-top:6px">${SF.progress(progress.percent)}</div>
      </div>
      <div class="lr-right">
        ${SF.statusBadge(b.status)}
        <div class="mt-4"><a class="btn-link tiny" href="${SF.basePath()}business/tracking.html?id=${encodeURIComponent(b.id)}">Track ${SF.icon('arrow-right')}</a></div>
      </div>
    </div>`;
  }

  function render(user) {
    const freights = SF.Freight.forBusiness(user.id);
    const bookings = SF.Booking.forBusiness(user.id);
    const open = freights.filter((f) => f.status === 'open');
    const active = bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status));
    const requested = bookings.filter((b) => b.status === 'requested');
    const delivered = bookings.filter((b) => b.status === 'delivered');
    const spend = bookings
      .filter((b) => !['cancelled', 'rejected'].includes(b.status))
      .reduce((sum, b) => { const f = bookingFreight(b); return sum + (f ? Number(f.budget) || 0 : 0); }, 0);

    const matches = [];
    open.forEach((f) => {
      const best = SF.Matching.forFreight(f.id).matches.find((m) => m.suitable && m.score >= 50);
      if (best) matches.push({ freight: f, match: best });
    });
    matches.sort((a, b) => b.match.score - a.match.score);
    const notifications = SF.Store.userNotifications(user.id).slice(0, 5);

    const html = `
      ${SF.pageHead({
        title: `Good to see you, ${user.name.split(' ')[0]}`,
        subtitle: `Here is the live state of freight for <strong>${SF.escapeHtml(user.company || user.name)}</strong>. Everything below is illustrative sample data.`,
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}business/matching.html">${SF.icon('sparkles')} Run matching</a>
                  <a class="btn" href="${SF.basePath()}business/create-freight.html">${SF.icon('package-plus')} Create freight</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({
          label: 'Open freight requests', value: SF.num(open.length), icon: 'package-search',
          foot: `${SF.icon('circle-dot')} ${open.length ? 'Awaiting driver applications' : 'Post your first request'}`
        }),
        SF.statCard({
          label: 'Active shipments', value: SF.num(active.length), icon: 'truck', tone: 'amber',
          foot: `${SF.icon('navigation')} ${active.length ? 'In the delivery pipeline' : 'No shipments in motion'}`
        }),
        SF.statCard({
          label: 'Completed deliveries', value: SF.num(delivered.length), icon: 'check-circle-2', tone: 'green',
          foot: `${SF.icon('history')} Includes historical records`
        }),
        SF.statCard({
          label: 'Requested bookings', value: SF.num(requested.length), icon: 'clipboard-list', tone: 'blue', feature: requested.length > 0,
          foot: requested.length ? `${SF.icon('bell')} ${requested.length} driver${requested.length === 1 ? '' : 's'} waiting for review` : `${SF.icon('check')} Nothing waiting for review`
        })
      ])}

      <div class="grid-main mt-16">
        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>Freight & delivery activity</h3><p>Last six months of your platform records</p></div>
              <span class="badge badge-outline">${SF.icon('chart-no-axes-combined')} Illustrative</span>
            </div>
            <div class="card-body"><div class="chart-box"><canvas id="bizActivityChart" aria-label="Freight requests and deliveries by month" role="img"></canvas></div></div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Shipments in motion</h3><p>Confirmed, assigned, picked up and in-transit bookings</p></div>
              <a class="btn btn-secondary btn-sm" href="${SF.basePath()}business/bookings.html?tab=tab-active">View all ${SF.icon('arrow-right')}</a>
            </div>
            <div class="card-body" style="padding-top:6px;padding-bottom:10px">
              ${active.length ? active.slice(0, 4).map(shipmentRow).join('') : SF.emptyState({
                icon: 'truck', title: 'No active shipments',
                text: 'Once you confirm a driver application, shipment milestones appear here and on the tracking page.',
                action: `<a class="btn btn-secondary btn-sm" href="${SF.basePath()}business/bookings.html">Review bookings</a>`
              })}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Best available matches</h3><p>Highest-scoring available vehicle for each open request</p></div>
              <a class="btn btn-secondary btn-sm" href="${SF.basePath()}business/matching.html">Match freight ${SF.icon('arrow-right')}</a>
            </div>
            <div class="card-body" style="padding-top:6px;padding-bottom:10px">
              ${matches.length ? matches.slice(0, 4).map(({ freight, match }) => `
                <div class="list-row">
                  <span class="lr-icon" style="background:var(--success-soft);color:var(--success)">${SF.icon('truck')}</span>
                  <div class="lr-main">
                    <b>${SF.escapeHtml(match.vehicle.reg)} · ${SF.escapeHtml(match.vehicle.type)}</b>
                    <span>${SF.escapeHtml(freight.id)} · ${SF.escapeHtml(freight.pickupCity)} → ${SF.escapeHtml(freight.deliveryCity)} · ${SF.escapeHtml(match.operatorName)}</span>
                  </div>
                  <div class="lr-right">
                    <b class="score-${SF.Page.scoreClass(match.category)}" style="font-family:var(--font-display);font-size:16px">${match.score}%</b>
                    <span class="badge ${match.category === 'excellent' ? 'badge-success' : match.category === 'good' ? 'badge-burgundy' : 'badge-warning'} badge-sm">${SF.escapeHtml(match.categoryLabel)}</span>
                    <div class="mt-4"><a class="btn-link tiny" href="${SF.basePath()}business/matching.html?freight=${encodeURIComponent(freight.id)}">Review</a></div>
                  </div>
                </div>`).join('') : SF.emptyState({
                icon: 'sparkles', title: 'No open freight to match',
                text: 'Create a freight request, then SmartFreight will compare every registered vehicle on capacity, type, route and availability.',
                action: `<a class="btn btn-sm" href="${SF.basePath()}business/create-freight.html">Create freight</a>`
              })}
            </div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Quick actions</h3><p>Shortcuts for your freight desk</p></div></div>
            <div class="card-body">
              <div class="quick-grid">
                <a class="quick-action" href="${SF.basePath()}business/create-freight.html">
                  <span class="qa-icon">${SF.icon('package-plus')}</span><b>Post freight</b><span>Route, cargo and budget</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}business/providers.html">
                  <span class="qa-icon">${SF.icon('truck')}</span><b>Find providers</b><span>Browse driver fleets</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}business/tracking.html">
                  <span class="qa-icon">${SF.icon('map-pin')}</span><b>Track shipment</b><span>Simulated route map</span>
                </a>
                <a class="quick-action" href="${SF.basePath()}business/bookings.html?tab=tab-requests">
                  <span class="qa-icon">${SF.icon('clipboard-list')}</span><b>Review requests${requested.length ? ` (${requested.length})` : ''}</b><span>Confirm or decline</span>
                </a>
              </div>
              <div class="divider"></div>
              <div class="flex justify-between items-center">
                <div><span class="tiny muted">Committed freight value</span><b class="mono" style="display:block;font-size:18px">${SF.money(spend)}</b></div>
                <span class="badge badge-burgundy">${SF.icon('wallet')} Estimate</span>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Latest updates</h3><p>Notifications from your workspace</p></div>
              <a class="btn-link tiny" href="${SF.basePath()}business/bookings.html">History</a>
            </div>
            <div class="card-body" style="padding-top:4px">
              ${notifications.length ? `<div class="activity-list">${notifications.map((n) => `
                <div class="activity-item">
                  <span class="ai-icon">${SF.icon(n.icon || 'bell')}</span>
                  <div class="ai-body"><p>${SF.escapeHtml(n.message)}</p><span>${SF.relTime(n.ts)}</span></div>
                </div>`).join('')}</div>` : SF.emptyState({ icon: 'bell-off', title: 'No updates yet', text: 'Booking and tracking notifications will appear here.' })}
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Network snapshot</h3><p>Your open freight routes</p></div>
              <span class="badge badge-outline">${SF.icon('map')} Simulated map</span>
            </div>
            <div class="card-body" style="padding:12px">
              <div class="map-shell" style="position:relative">
                <div class="map-badge">${SF.icon('route')} <span>Dashed route lines — <b>not a live route or GPS feed</b></span></div>
                <div class="map-canvas small" id="bizNetworkMap" role="img" aria-label="Map of your open freight routes"></div>
              </div>
              <p class="inline-note mt-8">${SF.icon('info')} Map tiles by OpenStreetMap. Distances use the platform reference table or a labelled estimate.</p>
            </div>
          </section>
        </div>
      </div>

      
    `;

    setTimeout(() => {
      drawChart(freights, bookings);
      drawMap(open.concat(active.map(bookingFreight).filter(Boolean)));
    }, 30);

    return html;
  }

  SF.Page.boot('business', render);
})(window.SF);
