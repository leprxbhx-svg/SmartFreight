/* ==========================================================================
   SmartFreight — shared utilities, geography reference, formatters
   Loaded first on every page.
   ========================================================================== */
window.SF = window.SF || {};

(function (SF) {
  'use strict';

  /* ------------------------------ Geography ------------------------------ */
  // Demo city reference. Coordinates are approximate city centres.
  SF.CITIES = {
    'Coimbatore': { lat: 11.0168, lng: 76.9558, code: 'CBE' },
    'Chennai': { lat: 13.0827, lng: 80.2707, code: 'MAA' },
    'Bengaluru': { lat: 12.9716, lng: 77.5946, code: 'BLR' },
    'Madurai': { lat: 9.9252, lng: 78.1198, code: 'IXM' },
    'Salem': { lat: 11.6643, lng: 78.1460, code: 'SXV' },
    'Erode': { lat: 11.3410, lng: 77.7172, code: 'ERD' },
    'Tiruppur': { lat: 11.1085, lng: 77.3411, code: 'TUP' },
    'Tiruchirappalli': { lat: 10.7905, lng: 78.7047, code: 'TRZ' }
  };
  SF.cityNames = Object.keys(SF.CITIES);

  // Approximate road distances (km) used only for this installation. Symmetric lookup.
  const ROAD_KM = {
    'Coimbatore|Chennai': 505, 'Coimbatore|Bengaluru': 360, 'Coimbatore|Madurai': 215,
    'Coimbatore|Salem': 160, 'Coimbatore|Erode': 100, 'Coimbatore|Tiruppur': 55,
    'Coimbatore|Tiruchirappalli': 340, 'Chennai|Bengaluru': 350, 'Chennai|Madurai': 460,
    'Chennai|Salem': 340, 'Chennai|Tiruchirappalli': 330, 'Bengaluru|Madurai': 430,
    'Bengaluru|Salem': 200, 'Bengaluru|Tiruchirappalli': 340, 'Madurai|Salem': 160,
    'Madurai|Tiruchirappalli': 140, 'Salem|Erode': 65, 'Salem|Tiruppur': 110,
    'Salem|Tiruchirappalli': 180, 'Erode|Tiruppur': 50, 'Erode|Bengaluru': 270,
    'Erode|Chennai': 400, 'Erode|Madurai': 260, 'Tiruppur|Chennai': 470, 'Tiruppur|Bengaluru': 320
  };
  SF.roadKey = (a, b) => [a, b].sort().join('|');

  SF.haversineKm = function (a, b) {
    const A = SF.CITIES[a], B = SF.CITIES[b];
    if (!A || !B) return 0;
    const R = 6371, toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(B.lat - A.lat), dLng = toRad(B.lng - A.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(A.lat)) * Math.cos(toRad(B.lat)) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(h)));
  };

  /**
   * Route reference between two demo cities.
   * verified=false means straight-line demonstration, never a claimed road distance.
   */
  SF.routeInfo = function (from, to) {
    if (!from || !to) return { from, to, km: 0, straightKm: 0, verified: false, label: 'Unavailable' };
    if (from === to) return { from, to, km: 0, straightKm: 0, verified: true, label: 'Same city' };
    const straightKm = SF.haversineKm(from, to);
    const known = ROAD_KM[SF.roadKey(from, to)];
    if (known) {
      return { from, to, km: known, straightKm, verified: true, label: 'Reference road distance' };
    }
    return {
      from, to,
      km: Math.round(straightKm * 1.22),
      straightKm,
      verified: false,
      label: 'Straight-line estimate (×1.22 road factor) — not a verified road distance'
    };
  };

  SF.routeDistance = (from, to) => SF.routeInfo(from, to).km;
  SF.citiesNear = function (a, b, toleranceKm) {
    if (!SF.CITIES[a] || !SF.CITIES[b]) return false;
    return a === b || SF.haversineKm(a, b) <= (toleranceKm || 80);
  };

  /* ------------------------------ Reference data ------------------------- */
  SF.ROLES = {
    business: { label: 'Owner', icon: 'briefcase', desc: 'Post freight and book transport' },
    operator: { label: 'Driver', icon: 'truck', desc: 'List vehicles and win freight' },
    admin: { label: 'Administrator', icon: 'shield-check', desc: 'Monitor the marketplace' }
  };

  SF.VEHICLE_TYPES = [
    { name: 'Mini Truck', capacity: 1.5, icon: 'truck', desc: 'Up to 1.5 t · city runs' },
    { name: 'Pickup Truck', capacity: 2, icon: 'truck', desc: 'Up to 2 t · small loads' },
    { name: 'Light Commercial Vehicle', capacity: 4, icon: 'truck', desc: 'Up to 4 t · regional' },
    { name: 'Medium Truck', capacity: 12, icon: 'truck', desc: 'Up to 12 t · intercity' },
    { name: 'Heavy Truck', capacity: 25, icon: 'container', desc: 'Up to 25 t · bulk freight' },
    { name: 'Container Truck', capacity: 30, icon: 'container', desc: 'Up to 30 t · containers' }
  ];
  SF.vehicleTypeNames = SF.VEHICLE_TYPES.map((v) => v.name);
  SF.vehicleMaxCapacity = (type) => {
    const v = SF.VEHICLE_TYPES.find((x) => x.name === type);
    return v ? v.capacity : 10;
  };
  SF.vehicleFamily = function (type) {
    if (type === 'Mini Truck' || type === 'Pickup Truck' || type === 'Light Commercial Vehicle') return 'light';
    if (type === 'Medium Truck') return 'medium';
    if (type === 'Heavy Truck' || type === 'Container Truck') return 'heavy';
    return 'other';
  };

  SF.CARGO_TYPES = [
    'Textiles & Apparel', 'FMCG Goods', 'Auto Parts', 'Perishables & Cold Chain',
    'Electronics', 'Construction Material', 'Paper & Packaging', 'Containers',
    'Machinery', 'Pharmaceuticals', 'Other'
  ];

  SF.STATUS = {
    open: { label: 'Open for matching', badge: 'badge-burgundy', icon: 'circle-dot' },
    booked: { label: 'Booked', badge: 'badge-info', icon: 'calendar-check' },
    in_transit: { label: 'In Transit', badge: 'badge-warning', icon: 'truck' },
    delivered: { label: 'Delivered', badge: 'badge-success', icon: 'check-circle-2' },
    cancelled: { label: 'Cancelled', badge: 'badge-error', icon: 'x-circle' },
    requested: { label: 'Booking Requested', badge: 'badge-warning', icon: 'clock' },
    confirmed: { label: 'Booking Confirmed', badge: 'badge-info', icon: 'check' },
    vehicle_assigned: { label: 'Vehicle Assigned', badge: 'badge-info', icon: 'truck' },
    picked_up: { label: 'Picked Up', badge: 'badge-info', icon: 'package-check' },
    rejected: { label: 'Declined', badge: 'badge-error', icon: 'x-circle' },
    available: { label: 'Available', badge: 'badge-success', icon: 'check-circle-2' },
    unavailable: { label: 'Unavailable', badge: 'badge-outline', icon: 'pause-circle' },
    active: { label: 'Active', badge: 'badge-success', icon: 'user-check' },
    inactive: { label: 'Deactivated', badge: 'badge-error', icon: 'user-x' }
  };

  SF.STAGES = [
    { key: 'requested', label: 'Booking Requested', icon: 'send' },
    { key: 'confirmed', label: 'Booking Confirmed', icon: 'check' },
    { key: 'vehicle_assigned', label: 'Vehicle Assigned', icon: 'truck' },
    { key: 'picked_up', label: 'Picked Up', icon: 'package-check' },
    { key: 'in_transit', label: 'In Transit', icon: 'navigation' },
    { key: 'delivered', label: 'Delivered', icon: 'check-circle-2' }
  ];
  SF.stageIndex = (status) => SF.STAGES.findIndex((s) => s.key === status);

  SF.statusMeta = (status) => SF.STATUS[status] || { label: status, badge: 'badge-dark', icon: 'circle' };
  SF.statusBadge = function (status) {
    const m = SF.statusMeta(status);
    return `<span class="badge ${m.badge}"><span class="dot"></span>${SF.escapeHtml(m.label)}</span>`;
  };

  /* ------------------------------ Formatters ----------------------------- */
  const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  SF.money = (n) => '₹' + inr.format(Math.round(Number(n) || 0));
  SF.moneyShort = function (n) {
    n = Number(n) || 0;
    if (n >= 10000000) return '₹' + (n / 10000000).toFixed(2).replace(/\.00$/, '') + ' Cr';
    if (n >= 100000) return '₹' + (n / 100000).toFixed(2).replace(/\.00$/, '') + ' L';
    if (n >= 1000) return '₹' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return '₹' + inr.format(n);
  };
  SF.num = (n) => inr.format(Number(n) || 0);
  SF.decimal = (n, d = 1) => (Number(n) || 0).toFixed(d);

  SF.parseDate = function (d) {
    if (!d) return null;
    if (d instanceof Date) return d;
    const x = new Date(d);
    return isNaN(x.getTime()) ? null : x;
  };
  SF.fmtDate = function (d, opts) {
    const x = SF.parseDate(d);
    if (!x) return '—';
    return x.toLocaleDateString('en-IN', opts || { day: '2-digit', month: 'short', year: 'numeric' });
  };
  SF.fmtDateShort = function (d) {
    const x = SF.parseDate(d);
    return x ? x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—';
  };
  SF.fmtTime = function (d) {
    const x = SF.parseDate(d);
    return x ? x.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';
  };
  SF.fmtDateTime = function (d) {
    const x = SF.parseDate(d);
    return x ? `${SF.fmtDate(x)}, ${SF.fmtTime(x)}` : '—';
  };
  SF.relTime = function (d) {
    const x = SF.parseDate(d);
    if (!x) return '—';
    const diff = Date.now() - x.getTime();
    const mins = Math.round(diff / 60000);
    if (Math.abs(mins) < 1) return 'just now';
    if (mins > 0) {
      if (mins < 60) return `${mins} min ago`;
      if (mins < 1440) return `${Math.floor(mins / 60)} h ago`;
      if (mins < 43200) return `${Math.floor(mins / 1440)} d ago`;
      return SF.fmtDate(x);
    }
    const ahead = Math.abs(mins);
    if (ahead < 60) return `in ${ahead} min`;
    if (ahead < 1440) return `in ${Math.floor(ahead / 60)} h`;
    return `in ${Math.floor(ahead / 1440)} d`;
  };
  SF.toISODate = function (d) {
    const x = SF.parseDate(d) || new Date();
    const off = x.getTimezoneOffset();
    return new Date(x.getTime() - off * 60000).toISOString().slice(0, 10);
  };
  SF.addDays = function (d, days) {
    const x = new Date(SF.parseDate(d) || new Date());
    x.setDate(x.getDate() + days);
    return x;
  };
  SF.daysBetween = function (a, b) {
    const A = SF.parseDate(a), B = SF.parseDate(b);
    if (!A || !B) return 0;
    return Math.round((B - A) / 86400000);
  };
  SF.timeAgoShort = (d) => SF.relTime(d);

  /* ------------------------------ Strings / DOM -------------------------- */
  SF.escapeHtml = function (str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  };
  SF.attr = (s) => SF.escapeHtml(s).replace(/"/g, '&quot;');
  SF.initials = function (name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  };
  SF.capitalize = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
  SF.slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  SF.truncate = (s, n = 60) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));

  SF.$ = (sel, root) => (root || document).querySelector(sel);
  SF.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  SF.uid = function (prefix, len) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    const n = len || 6;
    const bytes = new Uint32Array(n);
    (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(bytes) : bytes.forEach((_, i) => (bytes[i] = Math.random() * 1e9));
    for (let i = 0; i < n; i++) out += chars[bytes[i] % chars.length];
    return `${prefix}-${out}`;
  };
  SF.debounce = function (fn, wait) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait || 250);
    };
  };
  SF.clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  SF.sum = (arr, fn) => arr.reduce((a, b) => a + (fn ? fn(b) : b), 0);
  SF.avg = (arr, fn) => (arr.length ? SF.sum(arr, fn) / arr.length : 0);
  SF.pct = (part, total) => (total ? Math.round((part / total) * 100) : 0);
  SF.unique = (arr) => Array.from(new Set(arr));
  SF.groupBy = function (arr, fn) {
    return arr.reduce((acc, item) => {
      const key = typeof fn === 'function' ? fn(item) : item[fn];
      (acc[key] = acc[key] || []).push(item);
      return acc;
    }, {});
  };
  SF.sortBy = (arr, fn, dir = 'asc') =>
    [...arr].sort((a, b) => {
      const A = fn(a), B = fn(b);
      if (A == null) return 1;
      if (B == null) return -1;
      if (typeof A === 'number' && typeof B === 'number') return dir === 'asc' ? A - B : B - A;
      return dir === 'asc' ? String(A).localeCompare(String(B)) : String(B).localeCompare(String(A));
    });
  SF.matches = function (obj, term, fields) {
    const t = String(term || '').trim().toLowerCase();
    if (!t) return true;
    const hay = fields.map((f) => {
      const v = typeof f === 'function' ? f(obj) : obj[f];
      return v == null ? '' : String(v).toLowerCase();
    }).join(' ');
    return t.split(/\s+/).every((w) => hay.includes(w));
  };
  SF.param = (key) => new URLSearchParams(location.search).get(key);
  SF.scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  /* ------------------------------ Icons ---------------------------------- */
  SF.icon = (name, cls) => `<i data-lucide="${name}"${cls ? ` class="${cls}"` : ''} aria-hidden="true"></i>`;
  SF.icons = function () {
    const pending = document.querySelectorAll('[data-lucide]');
    if (!pending.length) return;
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons({ attrs: { 'stroke-width': 1.8, 'aria-hidden': 'true' } });
    } else {
      // Graceful fallback: keeps layout intact if the icon bundle is unavailable.
      pending.forEach((node) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.8');
        svg.setAttribute('stroke-linecap', 'round');
        svg.innerHTML = '<circle cx="12" cy="12" r="9"/><path d="M12 8v4l2 2"/>';
        node.replaceWith(svg);
      });
    }
  };
  SF.bootIcons = function () {
    let queued = false;
    const run = () => {
      queued = false;
      if (document.querySelector('[data-lucide]')) SF.icons();
    };
    SF.icons();
    new MutationObserver(() => {
      if (!queued) {
        queued = true;
        setTimeout(run, 20);
      }
    }).observe(document.body, { childList: true, subtree: true });
  };

  /* ------------------------------ UI helpers ------------------------------ */
  SF.setBusy = function (btn, busy) {
    if (!btn) return;
    if (busy) { btn.setAttribute('aria-busy', 'true'); btn.disabled = true; }
    else { btn.removeAttribute('aria-busy'); btn.disabled = false; }
  };
  SF.fieldError = function (fieldEl, msg) {
    if (!fieldEl) return;
    fieldEl.classList.add('invalid');
    const err = fieldEl.querySelector('.field-error');
    if (err) err.innerHTML = `${SF.icon('alert-circle')}<span>${SF.escapeHtml(msg)}</span>`;
    const input = fieldEl.querySelector('input, select, textarea');
    if (input) input.setAttribute('aria-invalid', 'true');
  };
  SF.clearFieldError = function (fieldEl) {
    if (!fieldEl) return;
    fieldEl.classList.remove('invalid');
    const input = fieldEl.querySelector('input, select, textarea');
    if (input) input.removeAttribute('aria-invalid');
  };
  SF.clearErrors = function (formEl) {
    SF.$$('.field.invalid', formEl).forEach((f) => SF.clearFieldError(f));
  };
  SF.formData = function (formEl) {
    const data = {};
    new FormData(formEl).forEach((v, k) => {
      if (Object.prototype.hasOwnProperty.call(data, k)) {
        data[k] = [].concat(data[k], v);
      } else data[k] = typeof v === 'string' ? v.trim() : v;
    });
    return data;
  };
  SF.emailOk = (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(v || '').trim());
  SF.phoneOk = (v) => /^[+]?[\d][\d\s-]{7,14}$/.test(String(v || '').trim());
  SF.debounceInput = (input, fn, wait) => {
    if (!input) return;
    input.addEventListener('input', SF.debounce(fn, wait || 220));
  };

  /* ------------------------------ CSV ------------------------------------ */
  SF.csvEscape = function (value) {
    if (value == null) return '';
    const s = String(value);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  SF.downloadCSV = function (filename, headers, rows) {
    const lines = [headers.map(SF.csvEscape).join(',')];
    rows.forEach((r) => lines.push(r.map(SF.csvEscape).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.csv') ? filename : filename + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    return rows.length;
  };

  /* ------------------------------ Charts --------------------------------- */
  SF._charts = {};
  SF.chart = function (canvasId, config) {
    const canvas = typeof canvasId === 'string' ? document.getElementById(canvasId) : canvasId;
    if (!canvas) return null;
    if (!window.Chart) {
      const holder = canvas.parentElement;
      if (holder) holder.innerHTML = '<div class="loading-block">Chart library could not be loaded. Data remains available in tables and CSV exports.</div>';
      return null;
    }
    if (SF._charts[canvasId]) {
      try { SF._charts[canvasId].destroy(); } catch (e) { /* noop */ }
    }
    const C = window.Chart;
    C.defaults.font.family = getComputedStyle(document.body).fontFamily;
    C.defaults.font.size = 11;
    C.defaults.color = '#777777';
    C.defaults.plugins.legend.labels.usePointStyle = true;
    C.defaults.plugins.legend.labels.boxWidth = 7;
    C.defaults.plugins.legend.labels.padding = 14;
    C.defaults.plugins.tooltip.backgroundColor = '#202124';
    C.defaults.plugins.tooltip.titleFont = { size: 11, weight: '700' };
    C.defaults.plugins.tooltip.bodyFont = { size: 11 };
    C.defaults.plugins.tooltip.padding = 9;
    C.defaults.plugins.tooltip.cornerRadius = 7;
    C.defaults.plugins.tooltip.displayColors = true;
    C.defaults.plugins.tooltip.boxPadding = 3;
    const merged = Object.assign({}, config);
    merged.options = Object.assign({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: true, position: 'bottom' },
        tooltip: {}
      },
      scales: {}
    }, config.options || {});
    merged.options.plugins = Object.assign({ legend: { display: true, position: 'bottom' } }, (config.options && config.options.plugins) || {});
    const chart = new C(canvas, merged);
    SF._charts[canvasId] = chart;
    return chart;
  };
  SF.BRAND = { burgundy: '#800020', dark: '#4D0013', accent: '#A52A45', success: '#16865C', warning: '#E6A23C', error: '#DC3545', muted: '#9AA0A6', grid: '#EFEFF4', info: '#2563EB' };

  /* ------------------------------ Misc ----------------------------------- */
  SF.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  SF.copyToClipboard = async function (text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      return ok;
    }
  };
  SF.emptyState = function ({ icon = 'inbox', title = 'Nothing here yet', text = '', action = '' } = {}) {
    return `<div class="empty-state">
      <div class="es-icon">${SF.icon(icon)}</div>
      <h4>${SF.escapeHtml(title)}</h4>
      <p>${SF.escapeHtml(text)}</p>
      ${action}
    </div>`;
  };
  SF.CREDIT = 'SmartFreight is a local freight marketplace. Starter records and planning estimates are illustrative.';
})(window.SF);
