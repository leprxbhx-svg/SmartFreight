/* ==========================================================================
   SmartFreight — admin: reports, CSV exports, JSON backup and print summary
   ========================================================================== */
(function (SF) {
  'use strict';

  function downloadJSON() {
    const data = SF.Store.exportAll();
    data.note = 'SmartFreight platform backup. Starter records are sample content; live records are stored in SQLite on this computer.';
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartfreight-backup-${SF.toISODate(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    SF.Store.log({
      type: 'system', icon: 'database-backup', actorName: SF.Store.currentUser()?.company || 'Administrator',
      role: 'admin', message: 'downloaded a full JSON backup of the dataset.'
    });
    SF.toast('JSON backup downloaded', 'The complete platform dataset was exported to your downloads folder.', 'success');
  }

  function csvReport(type) {
    const users = SF.Store.all('users');
    const freights = SF.Store.all('freights');
    const vehicles = SF.Store.all('vehicles');
    const bookings = SF.Store.all('bookings');
    const activities = SF.sortBy(SF.Store.all('activities'), (a) => new Date(a.ts || a.createdAt).getTime(), 'desc');
    const date = SF.toISODate(new Date());

    if (type === 'summary') {
      const stats = SF.Store.stats();
      const summary = SF.Analytics.summary();
      const sustainability = SF.Analytics.sustainability(bookings);
      SF.downloadCSV(`smartfreight-summary-${date}.csv`, ['Metric', 'Value', 'Notes'], [
        ['Registered users', stats.totalUsers, `${stats.businesses} owners, ${stats.operators} drivers, ${stats.admins} admins`],
        ['Freight requests', stats.totalFreights, `${stats.openFreights} open for matching`],
        ['Bookings', stats.totalBookings, `${stats.pendingBookings} pending, ${stats.activeShipments} active`],
        ['Completed deliveries', stats.completedDeliveries, 'Bookings with Delivered status'],
        ['Cancelled bookings', stats.cancelledBookings, 'Excludes declined applications'],
        ['Vehicles', stats.totalVehicles, `${stats.availableVehicles} marked available`],
        ['Successful matches', summary.successfulMatches, 'Confirmed, assigned, picked up, in transit or delivered'],
        ['Match rate', summary.matchRate + '%', 'Successful matches divided by freight requests'],
        ['Average match score', summary.averageScore + '%', 'Mean score of successful matches'],
        ['Utilisation', summary.utilisationRate + '%', 'Distinct vehicles booked in the last 30 days / total vehicles'],
        ['Return-load trips', summary.returnLoads, 'Confirmed return-load matches'],
        ['Estimated empty km avoided', sustainability.km + ' km', 'Illustrative'],
        ['Estimated fuel avoided', sustainability.litres + ' L', 'Assumes 0.28 L/km'],
        ['Estimated CO2 avoided', sustainability.co2Kg + ' kg', 'Assumes 2.68 kg CO2 per litre'],
        ['Illustrative GMV (INR)', summary.revenue, 'Sum of freight budgets, not settled payments']
      ]);
      SF.toast('Summary CSV downloaded', 'The platform summary includes stated calculation notes.', 'success');
      return;
    }

    if (type === 'users') {
      SF.downloadCSV(`smartfreight-users-${date}.csv`, ['User ID', 'Company', 'Contact', 'Email', 'Phone', 'Role', 'City', 'Status', 'Joined'], users.map((u) => [
        u.id, u.company || '', u.name, u.email, u.phone || '', SF.ROLES[u.role] ? SF.ROLES[u.role].label : u.role,
        u.city || '', u.active === false ? 'Deactivated' : 'Active', SF.fmtDate(u.createdAt)
      ]));
    } else if (type === 'freight') {
      SF.downloadCSV(`smartfreight-freight-${date}.csv`, ['Freight ID', 'Title', 'Owner', 'Pickup', 'Delivery', 'Pickup date', 'Deadline', 'Cargo', 'Weight (t)', 'Vehicle type', 'Budget (INR)', 'Status', 'Applications', 'Created'], freights.map((f) => [
        f.id, f.title, SF.userName(f.businessId), f.pickupCity, f.deliveryCity, f.pickupDate, f.deadline,
        f.cargoType, f.weight, f.vehicleType, f.budget, SF.statusMeta(f.status).label,
        SF.Store.freightBookings(f.id).length, SF.fmtDate(f.createdAt)
      ]));
    } else if (type === 'vehicles') {
      SF.downloadCSV(`smartfreight-vehicles-${date}.csv`, ['Vehicle ID', 'Registration', 'Type', 'Capacity (t)', 'Base city', 'Driver', 'Driver email', 'Availability', 'Notes', 'Added'], vehicles.map((v) => {
        const o = SF.Store.find('users', v.operatorId);
        return [v.id, v.reg, v.type, v.capacity, v.location, o ? (o.company || o.name) : v.operatorId, o ? o.email : '', v.available ? 'Available' : 'Unavailable', v.notes || '', SF.fmtDate(v.createdAt)];
      }));
    } else if (type === 'bookings') {
      SF.downloadCSV(`smartfreight-bookings-${date}.csv`, ['Booking', 'Tracking ID', 'Freight ID', 'Freight title', 'Owner', 'Driver', 'Vehicle', 'Driver', 'Score', 'Status', 'Return load', 'Freight value (INR)', 'Created', 'Delivered'], bookings.map((b) => {
        const f = SF.Store.find('freights', b.freightId);
        const v = SF.Store.find('vehicles', b.vehicleId);
        return [b.id, b.trackingId, b.freightId, f ? f.title : '', SF.userName(b.businessId), SF.userName(b.operatorId), v ? v.reg : '', b.driverName || '', b.score, SF.statusMeta(b.status).label, b.isReturnLoad ? 'Yes' : 'No', f ? Number(f.budget) || 0 : 0, SF.fmtDate(b.createdAt), b.deliveredAt ? SF.fmtDate(b.deliveredAt) : ''];
      }));
    } else if (type === 'activity') {
      SF.downloadCSV(`smartfreight-activity-${date}.csv`, ['Timestamp', 'Actor', 'Role', 'Type', 'Message', 'Reference'], activities.map((a) => [
        SF.fmtDateTime(a.ts || a.createdAt), a.actorName || 'SmartFreight', a.role || 'system', a.type || 'system', a.message || '', a.ref || ''
      ]));
    } else {
      SF.toast('Unknown report', 'This report type is not available in this installation.', 'error');
      return;
    }

    const labels = { users: 'User accounts', freight: 'Freight records', vehicles: 'Vehicle records', bookings: 'Booking records', activity: 'Activity entries' };
    SF.Store.log({
      type: 'system', icon: 'download', actorName: SF.Store.currentUser()?.company || 'Administrator',
      role: 'admin', message: `exported the ${labels[type] || type} CSV report.`
    });
    SF.toast('CSV downloaded', `${labels[type] || 'Report'} exported with the current sample data.`, 'success');
  }

  function printSummary() {
    const host = document.getElementById('printSummary');
    if (!host) return;
    const stats = SF.Store.stats();
    const summary = SF.Analytics.summary();
    const sustainability = SF.Analytics.sustainability(SF.Store.all('bookings'));
    const status = SF.Analytics.statusDistribution(SF.Store.all('bookings'));
    const routes = SF.Analytics.topRoutes(SF.Store.all('freights'), 8);
    const activities = SF.sortBy(SF.Store.all('activities'), (a) => new Date(a.ts || a.createdAt).getTime(), 'desc').slice(0, 20);

    host.innerHTML = `
      <div class="print-head">
        <div>
          <h1>SmartFreight platform summary</h1>
          <p>Illustrative platform report · generated ${SF.fmtDateTime(new Date())}</p>
        </div>
        <span>LOCAL</span>
      </div>
      <p class="print-note">The starter records are sample content; live records are stored in SQLite on this computer. Financial and sustainability figures are illustrative estimates, not audited metrics. Authentication is not production-grade.</p>

      <h2>Platform snapshot</h2>
      <table class="print-table">
        <tbody>
          <tr><th>Registered users</th><td>${SF.num(stats.totalUsers)} (${stats.businesses} owners, ${stats.operators} drivers, ${stats.admins} admins)</td></tr>
          <tr><th>Freight requests</th><td>${SF.num(stats.totalFreights)} (${stats.openFreights} open for matching)</td></tr>
          <tr><th>Bookings</th><td>${SF.num(stats.totalBookings)} (${stats.pendingBookings} pending, ${stats.activeShipments} active, ${stats.completedDeliveries} delivered)</td></tr>
          <tr><th>Vehicles</th><td>${SF.num(stats.totalVehicles)} (${stats.availableVehicles} available)</td></tr>
          <tr><th>Successful matches</th><td>${SF.num(summary.successfulMatches)} · ${summary.matchRate}% match rate · ${summary.averageScore}% average score</td></tr>
          <tr><th>Utilisation</th><td>${summary.utilisationRate}% of vehicles booked in the last 30 days</td></tr>
          <tr><th>Illustrative GMV</th><td>${SF.money(summary.revenue)} (sum of freight budgets, not settled payments)</td></tr>
        </tbody>
      </table>

      <h2>Booking status mix</h2>
      <table class="print-table">
        <thead><tr><th>Status</th><th>Bookings</th></tr></thead>
        <tbody>${status.map((s) => `<tr><td>${SF.escapeHtml(s.label)}</td><td>${SF.num(s.value)}</td></tr>`).join('')}</tbody>
      </table>

      <h2>Top simulated routes</h2>
      <table class="print-table">
        <thead><tr><th>Route</th><th>Requests</th><th>Distance</th><th>Illustrative value</th></tr></thead>
        <tbody>${routes.map((r) => `<tr><td>${SF.escapeHtml(r.route)}</td><td>${SF.num(r.count)}</td><td>${r.km} km</td><td>${SF.money(r.revenue)}</td></tr>`).join('')}</tbody>
      </table>

      <h2>Sustainability assumptions</h2>
      <p class="print-note">Return-load trips are counted as confirmed return-load matches in this installation data. Estimates assume 0.28 L/km diesel consumption, 2.68 kg CO₂ per litre and a 30-day utilisation window.</p>
      <table class="print-table">
        <tbody>
          <tr><th>Return-load trips</th><td>${SF.num(sustainability.trips)}</td></tr>
          <tr><th>Empty km avoided</th><td>${SF.num(sustainability.km)} km</td></tr>
          <tr><th>Fuel avoided</th><td>${SF.num(sustainability.litres)} L</td></tr>
          <tr><th>CO₂ avoided</th><td>${SF.num(sustainability.co2Kg)} kg</td></tr>
        </tbody>
      </table>

      <h2>Recent activity log (last 20 entries)</h2>
      <table class="print-table">
        <thead><tr><th>Time</th><th>Actor</th><th>Role</th><th>Action</th></tr></thead>
        <tbody>${activities.map((a) => `<tr><td>${SF.fmtDateTime(a.ts || a.createdAt)}</td><td>${SF.escapeHtml(a.actorName || 'SmartFreight')}</td><td>${SF.escapeHtml(a.role || 'system')}</td><td>${SF.escapeHtml(a.message || '')}</td></tr>`).join('')}</tbody>
      </table>

      <p class="print-foot">SmartFreight local freight marketplace · platform data only · ${SF.CREDIT}</p>
    `;

    document.body.classList.add('sf-printing');
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('sf-printing');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 60);
  }

  function render(user, api) {
    const users = SF.Store.all('users');
    const freights = SF.Store.all('freights');
    const vehicles = SF.Store.all('vehicles');
    const bookings = SF.Store.all('bookings');
    const activities = SF.sortBy(SF.Store.all('activities'), (a) => new Date(a.ts || a.createdAt).getTime(), 'desc');
    const data = SF.Store.data();
    const payloadKb = Math.max(1, Math.round(JSON.stringify(data).length / 1024));

    const html = `
      ${SF.pageHead({
        title: 'Reports & exports',
        subtitle: 'Download platform data as CSV or JSON, print a platform summary and review the complete activity log.',
        icon: 'file-text',
        actions: `<button type="button" class="btn btn-secondary" id="printSummaryBtn">${SF.icon('printer')} Print summary</button>
                  <button type="button" class="btn" id="jsonBackupBtn">${SF.icon('database-backup')} JSON backup</button>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'User accounts', value: SF.num(users.length), icon: 'users', foot: `${SF.icon('check-circle-2')} ${users.filter((u) => u.active !== false).length} active` }),
        SF.statCard({ label: 'Freight requests', value: SF.num(freights.length), icon: 'package', tone: 'blue', foot: `${SF.icon('clipboard-list')} ${bookings.length} bookings` }),
        SF.statCard({ label: 'Vehicle records', value: SF.num(vehicles.length), icon: 'container', tone: 'green', foot: `${SF.icon('check-circle-2')} ${vehicles.filter((v) => v.available).length} available` }),
        SF.statCard({ label: 'Activity entries', value: SF.num(activities.length), icon: 'activity', tone: 'amber', foot: `${SF.icon('database')} ${payloadKb} KB dataset` })
      ])}

      <section class="card mt-16">
        <div class="card-head">
          <div><h3>Report library</h3><p>Each CSV contains the current records on this computer, including any changes you have made.</p></div>
          <span class="badge badge-outline">${SF.icon('download')} One click exports</span>
        </div>
        <div class="card-body">
          <div class="quick-grid">
            <button type="button" class="quick-action" data-report="summary">
              <span class="qa-icon">${SF.icon('gauge')}</span><b>Platform summary CSV</b><span>Key metrics, match rates and stated estimate assumptions</span>
            </button>
            <button type="button" class="quick-action" data-report="users">
              <span class="qa-icon">${SF.icon('users')}</span><b>User accounts CSV</b><span>${users.length} accounts with role, contact and status</span>
            </button>
            <button type="button" class="quick-action" data-report="freight">
              <span class="qa-icon">${SF.icon('package')}</span><b>Freight register CSV</b><span>${freights.length} requests with routes, budgets and status</span>
            </button>
            <button type="button" class="quick-action" data-report="vehicles">
              <span class="qa-icon">${SF.icon('container')}</span><b>Vehicle fleet CSV</b><span>${vehicles.length} vehicles with driver and availability</span>
            </button>
            <button type="button" class="quick-action" data-report="bookings">
              <span class="qa-icon">${SF.icon('clipboard-list')}</span><b>Booking register CSV</b><span>${bookings.length} applications and trips with lifecycle status</span>
            </button>
            <button type="button" class="quick-action" data-report="activity">
              <span class="qa-icon">${SF.icon('activity')}</span><b>Activity log CSV</b><span>${activities.length} audit entries across the platform</span>
            </button>
            <button type="button" class="quick-action" data-report="json">
              <span class="qa-icon">${SF.icon('database-backup')}</span><b>Full JSON backup</b><span>Every collection in a single restorable JSON file</span>
            </button>
            <button type="button" class="quick-action" data-report="print">
              <span class="qa-icon">${SF.icon('printer')}</span><b>Printable summary</b><span>One-page platform snapshot without charts</span>
            </button>
          </div>
        </div>
      </section>

      <div class="grid-main mt-16">
        <section class="card" id="activityLogCard">
          <div class="card-head">
            <div><h3>Activity log</h3><p>Audit trail of sign-ins, freight, bookings, vehicles and admin actions</p></div>
            <button type="button" class="btn btn-secondary btn-sm" data-report="activity">${SF.icon('download')} Export log</button>
          </div>
          <div id="adminActivityTable"></div>
        </section>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Dataset snapshot</h3><p>What is stored on this computer</p></div></div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Dataset version', String(data.version || 1))}
                ${SF.detailItem('Seeded', SF.fmtDate(data.meta && data.meta.seededAt))}
                ${SF.detailItem('Storage key', SF.escapeHtml(SF.Store.DB_KEY), 'mono')}
                ${SF.detailItem('Approx. size', payloadKb + ' KB')}
                ${SF.detailItem('Notifications', SF.num(SF.Store.all('notifications').length))}
                ${SF.detailItem('Signed in as', SF.escapeHtml(user.company || user.name))}
              </div>
              <div class="divider"></div>
              <p class="inline-note" style="margin:0">${SF.icon('database')} Backups are plain JSON exports of platform data and do not include password hashes. Store them securely.</p>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Export notes</h3><p>How these reports should be read</p></div></div>
            <div class="card-body stack-sm">
              <p class="small muted" style="margin:0">${SF.icon('check-circle-2')} CSV files include all records, not only the currently filtered page.</p>
              <p class="small muted" style="margin:0">${SF.icon('check-circle-2')} Freight value is the owner budget, not a settled payment or profit.</p>
              <p class="small muted" style="margin:0">${SF.icon('check-circle-2')} Sustainability and utilisation figures are illustrative.</p>
              <div class="divider"></div>
              <button type="button" class="btn btn-secondary btn-block" data-report="json">${SF.icon('database-backup')} Download JSON backup</button>
            </div>
          </section>
        </div>
      </div>

      <section class="print-summary" id="printSummary" aria-hidden="true"></section>

      
    `;

    setTimeout(() => {
      const mount = document.getElementById('adminActivityTable');
      if (!mount) return;
      const types = SF.unique(activities.map((a) => a.type || 'system')).sort();
      const table = SF.table({
        mount,
        rows: activities,
        pageSize: 9,
        search: { placeholder: 'Search actor, message, role or reference…', fields: ['actorName', 'message', 'role', 'type', 'ref'] },
        filters: [
          {
            key: 'type', label: 'Activity type',
            options: [{ value: '', label: 'All activity types' }].concat(types.map((t) => ({ value: t, label: SF.capitalize(t) }))),
            apply: (row, value) => (row.type || 'system') === value
          },
          {
            key: 'role', label: 'Actor role',
            options: [
              { value: '', label: 'All roles' },
              { value: 'business', label: 'Owner' },
              { value: 'operator', label: 'Driver' },
              { value: 'admin', label: 'Administrator' },
              { value: 'system', label: 'System' }
            ],
            apply: (row, value) => (row.role || 'system') === value
          }
        ],
        columns: [
          {
            label: 'Time', key: 'ts', sortable: true,
            render: (a) => `<span class="small">${SF.fmtDateTime(a.ts || a.createdAt)}</span><div class="tiny muted">${SF.relTime(a.ts || a.createdAt)}</div>`
          },
          {
            label: 'Actor', key: 'actorName',
            render: (a) => `<div class="flex items-center gap-8"><span class="lr-icon" style="width:27px;height:27px;background:var(--burgundy-tint);color:var(--burgundy);border-radius:7px;display:grid;place-items:center;flex:none">${SF.icon(a.icon || 'activity')}</span>
              <span class="small">${SF.escapeHtml(a.actorName || 'SmartFreight')}</span></div>`
          },
          {
            label: 'Role', key: 'role',
            render: (a) => `<span class="badge ${a.role === 'admin' ? 'badge-burgundy' : a.role === 'operator' ? 'badge-info' : a.role === 'business' ? 'badge-outline' : 'badge-dark'}">${SF.escapeHtml(SF.capitalize(a.role || 'system'))}</span>`
          },
          {
            label: 'Action', key: 'message',
            render: (a) => `<span class="small">${SF.escapeHtml(a.message || '')}</span>${a.ref ? `<div class="tiny muted mono-id">${SF.escapeHtml(a.ref)}</div>` : ''}`
          }
        ],
        empty: { icon: 'activity', title: 'No activity found', text: 'Try a different search, activity type or actor role.' },
        onRowClick: null
      });

      document.querySelectorAll('[data-report]').forEach((btn) => {
        if (btn.dataset.bound) return;
        btn.dataset.bound = '1';
        btn.addEventListener('click', () => {
          const type = btn.getAttribute('data-report');
          if (type === 'json') downloadJSON();
          else if (type === 'print') printSummary();
          else csvReport(type);
        });
      });

      document.getElementById('jsonBackupBtn')?.addEventListener('click', downloadJSON);
      document.getElementById('printSummaryBtn')?.addEventListener('click', printSummary);

      const q = SF.param('q');
      if (q) {
        const input = mount.querySelector('[data-table-search]');
        if (input) { input.value = q; input.dispatchEvent(new Event('input')); }
      }

      if (location.hash === '#activity') {
        setTimeout(() => document.getElementById('activityLogCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
      }

      // Keep the activity table usable after any export that writes a log entry.
      SF.Store.on(() => {
        const latest = SF.sortBy(SF.Store.all('activities'), (a) => new Date(a.ts || a.createdAt).getTime(), 'desc');
        table.refresh(latest);
      });
    }, 0);

    return html;
  }

  SF.Page.boot('admin', render);
})(window.SF);
