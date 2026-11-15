/* Generates the 24 dashboard HTML shells from one consistent template. */
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const BASE = '../';

const PAGES = [
  /* -------------------------------- Owner ------------------------------- */
  { dir: 'business', file: 'dashboard', role: 'business', title: 'Overview', icon: 'layout-dashboard', script: 'business-dashboard', chart: true, map: true, desc: 'Owner freight overview, active shipments and matching snapshot.' },
  { dir: 'business', file: 'create-freight', role: 'business', title: 'Create Freight', icon: 'package-plus', script: 'business-create-freight', desc: 'Post a new freight request with route, capacity and budget details.' },
  { dir: 'business', file: 'shipments', role: 'business', title: 'My Shipments', icon: 'package', script: 'business-shipments', desc: 'Manage every freight request posted by your organisation.' },
  { dir: 'business', file: 'providers', role: 'business', title: 'Transport Partners', icon: 'truck', script: 'business-providers', map: true, desc: 'Browse registered drivers, fleet capacity and availability.' },
  { dir: 'business', file: 'matching', role: 'business', title: 'Freight Matching', icon: 'sparkles', script: 'business-matching', desc: 'Explainable freight-to-vehicle matching with weighted scores.' },
  { dir: 'business', file: 'tracking', role: 'business', title: 'Shipment Tracking', icon: 'map-pin', script: 'business-tracking', map: true, desc: 'Follow shipment milestones on a simulated map.' },
  { dir: 'business', file: 'bookings', role: 'business', title: 'Booking History', icon: 'history', script: 'business-bookings', desc: 'Review requests, confirm drivers and view historical bookings.' },
  { dir: 'business', file: 'profile', role: 'business', title: 'Owner Profile', icon: 'building-2', script: 'business-profile', desc: 'Manage your owner profile and account preferences.' },

  /* --------------------------------- Driver --------------------------------- */
  { dir: 'operator', file: 'dashboard', role: 'operator', title: 'Overview', icon: 'layout-dashboard', script: 'operator-dashboard', chart: true, map: true, desc: 'Driver overview of fleet availability, matches and active deliveries.' },
  { dir: 'operator', file: 'vehicles', role: 'operator', title: 'My Vehicles', icon: 'container', script: 'operator-vehicles', desc: 'Add, edit and manage the vehicles in your fleet.' },
  { dir: 'operator', file: 'available-freight', role: 'operator', title: 'Available Freight', icon: 'package-search', script: 'operator-available-freight', desc: 'Browse open freight and return-load opportunities.' },
  { dir: 'operator', file: 'matching', role: 'operator', title: 'Smart Matching', icon: 'sparkles', script: 'operator-matching', desc: 'Ranked, explainable matches between your fleet and open freight.' },
  { dir: 'operator', file: 'bookings', role: 'operator', title: 'My Bookings', icon: 'clipboard-list', script: 'operator-bookings', desc: 'Track applications, confirmed bookings and completed trips.' },
  { dir: 'operator', file: 'deliveries', role: 'operator', title: 'Delivery Management', icon: 'route', script: 'operator-deliveries', map: true, desc: 'Assign drivers and advance shipment milestones in order.' },
  { dir: 'operator', file: 'earnings', role: 'operator', title: 'Earnings Overview', icon: 'wallet', script: 'operator-earnings', chart: true, desc: 'Illustrative earnings, route performance and pipeline value.' },
  { dir: 'operator', file: 'profile', role: 'operator', title: 'Driver Profile', icon: 'user-round', script: 'operator-profile', desc: 'Manage your driver profile and account preferences.' },

  /* --------------------------------- Admin --------------------------------- */
  { dir: 'admin', file: 'dashboard', role: 'admin', title: 'Platform Overview', icon: 'layout-dashboard', script: 'admin-dashboard', chart: true, desc: 'Platform-wide metrics, activity and moderation queue.' },
  { dir: 'admin', file: 'users', role: 'admin', title: 'User Management', icon: 'users', script: 'admin-users', desc: 'Search, inspect and moderate owner and driver accounts.' },
  { dir: 'admin', file: 'freight', role: 'admin', title: 'Freight Management', icon: 'package', script: 'admin-freight', desc: 'Monitor every freight request on the platform.' },
  { dir: 'admin', file: 'vehicles', role: 'admin', title: 'Vehicle Management', icon: 'container', script: 'admin-vehicles', desc: 'Review driver fleets, availability and capacity.' },
  { dir: 'admin', file: 'bookings', role: 'admin', title: 'Booking Management', icon: 'clipboard-list', script: 'admin-bookings', desc: 'Audit booking lifecycle, cancellations and tracking IDs.' },
  { dir: 'admin', file: 'analytics', role: 'admin', title: 'Analytics', icon: 'bar-chart-3', script: 'admin-analytics', chart: true, desc: 'Five charts with stated assumptions.' },
  { dir: 'admin', file: 'reports', role: 'admin', title: 'Reports', icon: 'file-text', script: 'admin-reports', desc: 'CSV exports and a full JSON backup of platform data.' },
  { dir: 'admin', file: 'settings', role: 'admin', title: 'Settings', icon: 'settings', script: 'admin-settings', desc: 'Platform settings and sample-data reset controls.' }
];

function template(p) {
  const brand = p.role === 'business' ? 'Owner' : p.role === 'operator' ? 'Driver' : 'Admin';
  const css = [
    `${BASE}css/style.css`,
    `${BASE}css/dashboard.css`,
    `${BASE}css/responsive.css`
  ];
  if (p.map) css.push(`${BASE}assets/vendor/leaflet.css`);
  const headVendor = [];
  if (p.map) headVendor.push(`  <link rel="stylesheet" href="${BASE}assets/vendor/leaflet.css">`);
  const scripts = [
    `<script src="${BASE}assets/vendor/lucide.min.js"></script>`
  ];
  if (p.chart) scripts.push(`<script src="${BASE}assets/vendor/chart.umd.min.js"></script>`);
  if (p.map) scripts.push(`<script src="${BASE}assets/vendor/leaflet.js"></script>`);
  scripts.push(
    `<script>window.SF_BASE = '${BASE}';</script>`,
    `<script src="${BASE}js/utils.js"></script>`,
    `<script src="${BASE}js/api.js"></script>`,
    `<script src="${BASE}js/storage.js"></script>`,
    `<script src="${BASE}js/auth.js"></script>`,
    `<script src="${BASE}js/notifications.js"></script>`,
    `<script src="${BASE}js/ui.js"></script>`,
    `<script src="${BASE}js/layout.js"></script>`,
    `<script src="${BASE}js/matching.js"></script>`,
    `<script src="${BASE}js/booking.js"></script>`,
    `<script src="${BASE}js/freight.js"></script>`,
    `<script src="${BASE}js/vehicles.js"></script>`,
    `<script src="${BASE}js/tracking.js"></script>`,
    `<script src="${BASE}js/analytics.js"></script>`,
    `<script src="${BASE}js/maps.js"></script>`,
    `<script src="${BASE}js/pages/common.js"></script>`,
    `<script src="${BASE}js/pages/${p.script}.js"></script>`
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${p.title} — SmartFreight ${brand}</title>
  <meta name="description" content="${p.desc}">
  <meta name="theme-color" content="#800020">
  <meta name="robots" content="noindex">
  <link rel="icon" href="${BASE}assets/icons/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${BASE}css/style.css">
  <link rel="stylesheet" href="${BASE}css/dashboard.css">
  <link rel="stylesheet" href="${BASE}css/responsive.css">
${headVendor.join('\n')}
</head>
<body class="is-app" data-page="${p.role}-${p.file}" data-role="${p.role}">
  <a class="skip-link" href="#pageContent">Skip to page content</a>
  <div id="sf-shell">
    <div class="loading-block" style="min-height:60vh"><span class="spinner"></span> Loading SmartFreight…</div>
  </div>
  <noscript>
    <div style="padding:40px;font-family:Inter,sans-serif">
      <h1>JavaScript is required</h1>
      <p>SmartFreight is a local web application. Enable JavaScript to use your workspace.</p>
    </div>
  </noscript>

${scripts.join('\n')}
</body>
</html>
`;
}

PAGES.forEach((p) => {
  const dir = path.join(root, p.dir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, p.file + '.html'), template(p), 'utf8');
});

console.log(`Generated ${PAGES.length} dashboard pages.`);
