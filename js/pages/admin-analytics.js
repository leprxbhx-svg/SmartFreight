/* ==========================================================================
   SmartFreight — admin: analytics with exactly five illustrative charts
   All figures come from records stored on the local server.
   ========================================================================== */
(function (SF) {
  'use strict';

  function monthlyOperatorSeries(bookings) {
    const map = {};
    bookings.filter((b) => b.status === 'delivered').forEach((b) => {
      const operator = SF.Store.find('users', b.operatorId);
      const freight = SF.Store.find('freights', b.freightId);
      const key = b.operatorId;
      map[key] = map[key] || {
        operatorId: key,
        name: operator ? (operator.company || operator.name) : 'Driver removed',
        trips: 0,
        value: 0
      };
      map[key].trips += 1;
      map[key].value += freight ? Number(freight.budget) || 0 : 0;
    });
    return Object.values(map).sort((a, b) => b.trips - a.trips || b.value - a.value).slice(0, 7);
  }

  function drawCharts(freights, bookings, vehicles) {
    const requestSeries = SF.Analytics.monthlyFreights(freights, 6);
    const deliverySeries = SF.Analytics.monthlyDeliveries(bookings, 6);

    SF.chart('admVolumeChart', {
      type: 'bar',
      data: {
        labels: requestSeries.labels,
        datasets: [
          {
            label: 'Freight requests posted',
            data: requestSeries.values,
            backgroundColor: 'rgba(128,0,32,0.82)',
            borderRadius: 5,
            maxBarThickness: 30
          },
          {
            label: 'Bookings delivered',
            data: deliverySeries.values,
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
    SF.chart('admStatusChart', {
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

    const routes = SF.Analytics.topRoutes(freights, 7);
    SF.chart('admRoutesChart', {
      type: 'bar',
      data: {
        labels: routes.map((r) => r.route),
        datasets: [{
          label: 'Freight requests',
          data: routes.map((r) => r.count),
          backgroundColor: ['#800020', '#A52A45', '#B44A66', '#C98B9B', '#D9AAB5', '#16865C', '#E6A23C'],
          borderRadius: 5,
          maxBarThickness: 22
        }]
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const r = routes[ctx.dataIndex];
                return `${SF.moneyShort(r.revenue)} illustrative value · ${r.km} km`;
              }
            }
          }
        },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#F1F1F5' } },
          y: { grid: { display: false } }
        }
      }
    });

    const fleet = SF.Analytics.vehicleTypeDistribution(vehicles);
    SF.chart('admFleetChart', {
      type: 'doughnut',
      data: {
        labels: fleet.length ? fleet.map((t) => t.type) : ['No vehicles'],
        datasets: [{
          data: fleet.length ? fleet.map((t) => t.total) : [0],
          backgroundColor: ['#800020', '#A52A45', '#C98B9B', '#16865C', '#E6A23C', '#2563EB', '#9AA0A6', '#4D0013'],
          borderWidth: 2,
          borderColor: '#fff',
          hoverOffset: 5
        }]
      },
      options: {
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom' },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const t = fleet[ctx.dataIndex];
                return t ? `${t.available} available · ${t.capacity.toFixed(1)} t combined` : '';
              }
            }
          }
        }
      }
    });

    const operatorSeries = monthlyOperatorSeries(bookings);
    SF.chart('admOperatorChart', {
      type: 'bar',
      data: {
        labels: operatorSeries.length ? operatorSeries.map((o) => o.name) : ['No delivered bookings'],
        datasets: [{
          label: 'Delivered bookings',
          data: operatorSeries.length ? operatorSeries.map((o) => o.trips) : [0],
          backgroundColor: ['#800020', '#A52A45', '#B44A66', '#C98B9B', '#16865C', '#E6A23C', '#2563EB'],
          borderRadius: 5,
          maxBarThickness: 24
        }]
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const o = operatorSeries[ctx.dataIndex];
                return o ? `${SF.moneyShort(o.value)} illustrative value` : '';
              }
            }
          }
        },
        scales: {
          x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#F1F1F5' } },
          y: { grid: { display: false } }
        }
      }
    });
  }

  function render(user, api) {
    const freights = SF.Store.all('freights');
    const bookings = SF.Store.all('bookings');
    const vehicles = SF.Store.all('vehicles');
    const users = SF.Store.all('users');
    const summary = SF.Analytics.summary({ freights, bookings, vehicles });
    const sustainability = SF.Analytics.sustainability(bookings);
    const routes = SF.Analytics.topRoutes(freights, 6);
    const assumptions = SF.Analytics.ASSUMPTIONS;

    const html = `
      ${SF.pageHead({
        title: 'Analytics',
        subtitle: 'Five charts built entirely from platform records. Every estimate is illustrative and the assumptions below are stated explicitly.',
        icon: 'bar-chart-3',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}admin/reports.html">${SF.icon('file-text')} Reports & exports</a>
                  <a class="btn" href="${SF.basePath()}admin/dashboard.html">${SF.icon('layout-dashboard')} Overview</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Freight requests', value: SF.num(summary.totalFreights), icon: 'package', foot: `${SF.icon('circle-dot')} ${summary.openFreights} open · ${SF.num(freights.filter((f) => f.status === 'delivered').length)} delivered` }),
        SF.statCard({ label: 'Successful matches', value: SF.num(summary.successfulMatches), icon: 'sparkles', tone: 'green', foot: `${SF.icon('percent')} ${summary.matchRate}% of freight requests` }),
        SF.statCard({ label: 'Completed deliveries', value: SF.num(summary.completedDeliveries), icon: 'check-circle-2', tone: 'blue', foot: `${SF.icon('truck')} ${summary.activeShipments} active shipments` }),
        SF.statCard({ label: 'Illustrative GMV', value: SF.moneyShort(summary.revenue), icon: 'wallet', tone: 'amber', foot: `${SF.icon('info')} Sum of freight budgets, not payments` })
      ])}

      ${SF.Page.kpiStrip([
        { label: 'Average match score', value: summary.averageScore + '%' },
        { label: 'Utilisation (30d)', value: summary.utilisationRate + '%', small: `${summary.vehiclesUsed}/${summary.totalVehicles} vehicles` },
        { label: 'Return-load trips', value: SF.num(summary.returnLoads) },
        { label: 'Est. CO₂ avoided', value: SF.num(summary.co2SavedKg) + ' kg', small: 'illustrative estimate' }
      ])}

      <div class="grid-main mt-16">
        <section class="card">
          <div class="card-head">
            <div><h3>Freight and delivery trend</h3><p>Requests posted vs bookings delivered, last six months</p></div>
            <span class="badge badge-outline">${SF.icon('chart-no-axes-combined')} Chart 1 of 5</span>
          </div>
          <div class="card-body"><div class="chart-box lg"><canvas id="admVolumeChart" role="img" aria-label="Monthly freight requests and deliveries"></canvas></div></div>
        </section>

        <section class="card">
          <div class="card-head">
            <div><h3>Booking status mix</h3><p>All bookings by current stage</p></div>
            <span class="badge badge-outline">${SF.icon('chart-pie')} Chart 2 of 5</span>
          </div>
          <div class="card-body"><div class="chart-box lg"><canvas id="admStatusChart" role="img" aria-label="Booking status distribution"></canvas></div></div>
        </section>
      </div>

      <div class="grid-even mt-16">
        <section class="card">
          <div class="card-head">
            <div><h3>Top freight routes</h3><p>Request count by pickup → delivery pair</p></div>
            <span class="badge badge-outline">${SF.icon('route')} Chart 3 of 5</span>
          </div>
          <div class="card-body"><div class="chart-box"><canvas id="admRoutesChart" role="img" aria-label="Top freight routes by request count"></canvas></div></div>
        </section>

        <section class="card">
          <div class="card-head">
            <div><h3>Fleet composition</h3><p>Registered vehicles grouped by class</p></div>
            <span class="badge badge-outline">${SF.icon('container')} Chart 4 of 5</span>
          </div>
          <div class="card-body"><div class="chart-box"><canvas id="admFleetChart" role="img" aria-label="Vehicle type distribution"></canvas></div></div>
        </section>
      </div>

      <div class="grid-main mt-16">
        <section class="card">
          <div class="card-head">
            <div><h3>Delivered bookings by driver</h3><p>Completed trips per driver</p></div>
            <span class="badge badge-outline">${SF.icon('truck')} Chart 5 of 5</span>
          </div>
          <div class="card-body"><div class="chart-box"><canvas id="admOperatorChart" role="img" aria-label="Delivered bookings by driver"></canvas></div></div>
        </section>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Sustainability estimate</h3><p>Derived from confirmed return-load bookings</p></div><span class="badge badge-warning">${SF.icon('leaf')} Illustrative</span></div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Return-load trips', SF.num(sustainability.trips))}
                ${SF.detailItem('Empty km avoided', SF.num(sustainability.km) + ' km')}
                ${SF.detailItem('Fuel avoided', SF.num(sustainability.litres) + ' L')}
                ${SF.detailItem('CO₂ avoided', SF.num(sustainability.co2Kg) + ' kg')}
              </div>
              <div class="divider"></div>
              <p class="inline-note" style="margin:0">${SF.icon('calculator')} km × ${assumptions.fuelLitresPerKm} L/km × ${assumptions.dieselCo2KgPerLitre} kg CO₂/L</p>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Stated assumptions</h3><p>Explicit estimates</p></div></div>
            <div class="card-body stack-sm">
              <div class="setting-row" style="padding-top:0">
                <div><p class="sr-title">Diesel consumption</p><p class="sr-desc">Used for fuel and CO₂ estimates only.</p></div>
                <b class="small">${assumptions.fuelLitresPerKm} L/km</b>
              </div>
              <div class="setting-row">
                <div><p class="sr-title">Diesel emissions factor</p><p class="sr-desc">Applied to estimated avoided litres.</p></div>
                <b class="small">${assumptions.dieselCo2KgPerLitre} kg/L</b>
              </div>
              <div class="setting-row">
                <div><p class="sr-title">Average speed</p><p class="sr-desc">Used for ETA and duration estimates.</p></div>
                <b class="small">${assumptions.averageSpeedKmph} km/h</b>
              </div>
              <div class="setting-row">
                <div><p class="sr-title">Utilisation window</p><p class="sr-desc">Distinct vehicles booked in this period.</p></div>
                <b class="small">${assumptions.utilisationWindowDays} days</b>
              </div>
              <p class="inline-note">${SF.icon('info')} Empty trips avoided are counted as confirmed return-load matches in the dataset.</p>
            </div>
          </section>
        </div>
      </div>

      <section class="card mt-16">
        <div class="card-head">
          <div><h3>Route performance reference</h3><p>Freight request counts and illustrative budget values behind chart 3</p></div>
          <span class="badge badge-outline">${SF.icon('table')} Records</span>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Route</th><th>Freight requests</th><th>Reference distance</th><th class="text-right">Illustrative value</th></tr></thead>
            <tbody>
              ${routes.map((r) => `<tr><td><b class="small">${SF.escapeHtml(r.route)}</b></td><td>${SF.num(r.count)}</td>
                <td>${r.km} km</td><td class="text-right">${SF.money(r.revenue)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </section>

      ${SF.demoNote(`All five charts use ${SF.num(freights.length)} freight records, ${SF.num(bookings.length)} bookings and ${SF.num(vehicles.length)} vehicles stored on this computer. Estimates are illustrative and are not audited environmental or financial metrics.`)}
    `;

    setTimeout(() => drawCharts(freights, bookings, vehicles), 40);
    return html;
  }

  SF.Page.boot('admin', render);
})(window.SF);
