/* ==========================================================================
   SmartFreight — Leaflet + OpenStreetMap map helpers
   Routing: public OSRM demo server when reachable, otherwise a clearly
   labelled straight-line demonstration (never presented as verified roads).
   ========================================================================== */
(function (SF) {
  'use strict';

  const CACHE_KEY = 'smartfreight.routecache.v1';
  const memory = {};

  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch (e) { return {}; }
  }
  function writeCache(obj) {
    try {
      const keys = Object.keys(obj).slice(-40);
      const trimmed = {};
      keys.forEach((k) => { trimmed[k] = obj[k]; });
      localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
    } catch (e) { /* quota — ignore */ }
  }

  function cityLatLng(name) {
    const c = SF.CITIES[name];
    return c ? [c.lat, c.lng] : [11.0168, 76.9558];
  }

  const Maps = {
    _maps: [],

    init(el, options) {
      const target = typeof el === 'string' ? document.getElementById(el) : el;
      if (!target) return null;
      if (!window.L) {
        target.innerHTML = `<div class="notice warning" style="margin:12px">${SF.icon('map-off')}<div>Leaflet could not be loaded from the local vendor bundle, so the interactive map is unavailable. Route distances below still use the reference distance.</div></div>`;
        SF.icons();
        return null;
      }
      if (target._sfMap) {
        target._sfMap.remove();
      }
      const o = Object.assign({ zoom: 7, scrollWheelZoom: false }, options || {});
      const map = L.map(target, {
        center: o.center || [11.4, 78.2],
        zoom: o.zoom,
        scrollWheelZoom: o.scrollWheelZoom,
        zoomControl: true,
        attributionControl: true
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
      }).addTo(map);
      target._sfMap = map;
      this._maps.push(map);
      setTimeout(() => map.invalidateSize(), 200);
      return map;
    },

    marker(map, latlng, type, label) {
      if (!map) return null;
      const kind = type === 'dest' ? 'dest' : type === 'truck' ? 'truck' : '';
      const icon = L.divIcon({
        className: '',
        html: `<div class="sf-marker ${kind}" title="${SF.attr(label || '')}">${kind === 'truck' ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17h4V5H2v12h3"/><path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5v8h1"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>' : '<span class="dot"></span>'}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -16]
      });
      return L.marker(latlng, { icon, title: label || '' }).addTo(map);
    },

    drawDemoRoute(map, from, to) {
      const a = cityLatLng(from), b = cityLatLng(to);
      return L.polyline([a, b], {
        color: '#800020', weight: 3, opacity: 0.65, dashArray: '7 8'
      }).addTo(map);
    },

    routeCacheKey(from, to) { return `${from}|${to}`; },

    /**
     * Fetch a road route from the free OSRM demo service. Never a paid API.
     * Returns { source: 'osrm' | 'demo', km, minutes, geometry }.
     */
    async roadRoute(from, to) {
      const key = this.routeCacheKey(from, to);
      if (memory[key]) return memory[key];
      const cache = readCache();
      if (cache[key]) { memory[key] = cache[key]; return cache[key]; }
      const A = SF.CITIES[from], B = SF.CITIES[to];
      if (!A || !B) return null;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${A.lng},${A.lat};${B.lng},${B.lat}?overview=full&geometries=geojson`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error('Routing service returned ' + res.status);
        const data = await res.json();
        if (!data.routes || !data.routes.length) throw new Error('No route returned');
        const r = data.routes[0];
        const result = {
          source: 'osrm',
          km: Math.round(r.distance / 1000),
          minutes: Math.round(r.duration / 60),
          geometry: r.geometry.coordinates.map(([lng, lat]) => [lat, lng])
        };
        memory[key] = result;
        Object.assign(cache, { [key]: result });
        writeCache(cache);
        return result;
      } catch (e) {
        const fallback = this.demoRoute(from, to);
        memory[key] = fallback;
        return fallback;
      } finally {
        clearTimeout(timer);
      }
    },

    demoRoute(from, to) {
      const info = SF.routeInfo(from, to);
      const A = cityLatLng(from), B = cityLatLng(to);
      // Slight curve so the platformnstration line is visibly not a road route.
      const mid = [(A[0] + B[0]) / 2 + 0.12, (A[1] + B[1]) / 2 - 0.12];
      return {
        source: 'demo',
        km: info.km,
        minutes: Math.round((info.km / SF.Analytics.ASSUMPTIONS.averageSpeedKmph) * 60),
        geometry: [A, mid, B],
        verified: info.verified,
        label: info.verified ? 'Reference road distance' : 'Straight-line demonstration'
      };
    },

    async drawShipment(map, freight, booking, options) {
      if (!map || !freight) return null;
      const o = options || {};
      const from = freight.pickupCity, to = freight.deliveryCity;
      const pickup = this.marker(map, cityLatLng(from), 'pickup', `Pickup: ${from}`);
      pickup.bindPopup(`<strong>Pickup</strong><br>${SF.escapeHtml(freight.pickupAddress || from)}<br><span style="color:#777">${SF.fmtDate(freight.pickupDate)}</span>`);
      const dest = this.marker(map, cityLatLng(to), 'dest', `Delivery: ${to}`);
      dest.bindPopup(`<strong>Delivery</strong><br>${SF.escapeHtml(freight.deliveryAddress || to)}<br><span style="color:#777">Due ${SF.fmtDate(freight.deadline)}</span>`);
      const bounds = L.latLngBounds([cityLatLng(from), cityLatLng(to)]);
      const route = await this.roadRoute(from, to);
      let line;
      if (route && route.geometry && route.source === 'osrm') {
        line = L.polyline(route.geometry, { color: '#800020', weight: 4, opacity: 0.8 }).addTo(map);
      } else if (route) {
        line = L.polyline(route.geometry, { color: '#800020', weight: 3, opacity: 0.7, dashArray: '7 8' }).addTo(map);
      }
      bounds.extend(cityLatLng(from)).extend(cityLatLng(to));
      map.fitBounds(bounds.pad(0.28), { animate: false });

      let truckMarker = null;
      if (booking) {
        const pos = SF.Tracking.simulatedPosition(booking, freight);
        if (pos) {
          truckMarker = this.marker(map, [pos.lat, pos.lng], 'truck', 'Simulated vehicle position');
          truckMarker.bindPopup(`<strong>${SF.escapeHtml(booking.driverName || 'Driver')}</strong><br>${SF.escapeHtml(booking.trackingId)}<br><span style="color:#B45309">${SF.escapeHtml(pos.label)}</span><br><span style="color:#777">Simulated for demonstration — not live GPS.</span>`);
          bounds.extend([pos.lat, pos.lng]);
          map.fitBounds(bounds.pad(0.28), { animate: false });
        }
      }
      return { route, line, pickup, dest, truckMarker };
    },

    vehicleMarker(map, vehicle) {
      if (!map || !vehicle) return null;
      const pos = cityLatLng(vehicle.location);
      const m = this.marker(map, pos, 'truck', vehicle.reg);
      m.bindPopup(`<strong>${SF.escapeHtml(vehicle.reg)}</strong><br>${SF.escapeHtml(vehicle.type)} · ${vehicle.capacity} t<br>${SF.escapeHtml(vehicle.location)}<br><span style="color:${vehicle.available ? '#16865C' : '#DC3545'}">${vehicle.available ? 'Available' : 'Unavailable'}</span>`);
      return m;
    },

    fitCities(map) {
      if (!map) return;
      const pts = SF.cityNames.map((c) => cityLatLng(c));
      map.fitBounds(L.latLngBounds(pts).pad(0.2), { animate: false });
    },

    invalidateAll() {
      this._maps.forEach((m) => { try { m.invalidateSize(); } catch (e) { /* noop */ } });
    }
  };

  SF.Maps = Maps;
})(window.SF);
