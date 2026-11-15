/* ==========================================================================
   SmartFreight — weighted freight ↔ vehicle matching engine
   Capacity 35 · Vehicle type 25 · Route 20 · Availability 20 = 100 points
   A vehicle that cannot safely carry the weight is never recommended.
   ========================================================================== */
(function (SF) {
  'use strict';

  const W = { capacity: 35, type: 25, route: 20, availability: 20 };

  function capacityScore(freight, vehicle) {
    const weight = Number(freight.weight) || 0;
    const cap = Number(vehicle.capacity) || 0;
    if (!weight || !cap || cap < weight) {
      return {
        points: 0, max: W.capacity, ok: false,
        detail: `Capacity ${cap} t is below the ${weight} t requirement — this vehicle cannot safely carry the load.`
      };
    }
    const ratio = cap / weight;
    let points, note;
    if (ratio <= 1.4) { points = 35; note = 'well matched capacity with limited unused space'; }
    else if (ratio <= 2) { points = 31; note = 'good capacity headroom'; }
    else if (ratio <= 3) { points = 25; note = 'vehicle is significantly larger than required'; }
    else if (ratio <= 5) { points = 18; note = 'oversized vehicle — higher cost per tonne'; }
    else { points = 12; note = 'heavily oversized vehicle for this load'; }
    return {
      points, max: W.capacity, ok: true,
      detail: `${cap} t vehicle covers the ${weight} t load — ${note}.`
    };
  }

  function typeScore(freight, vehicle) {
    const required = freight.vehicleType;
    const actual = vehicle.type;
    if (!required) return { points: 25, max: W.type, ok: true, detail: 'No specific vehicle type requested.' };
    if (required === actual) return { points: 25, max: W.type, ok: true, detail: `Exact vehicle type match for ${required}.` };
    const same = SF.vehicleFamily(required) === SF.vehicleFamily(actual);
    if (same) {
      return {
        points: 14, max: W.type, ok: true,
        detail: `Different type (${actual}) but within the same ${SF.vehicleFamily(actual)} vehicle class as the requested ${required}.`
      };
    }
    return {
      points: 5, max: W.type, ok: true,
      detail: `Vehicle type ${actual} differs from the requested ${required} — confirm suitability before booking.`
    };
  }

  function routeScore(freight, vehicle) {
    if (!vehicle.location || !freight.pickupCity) return { points: 10, max: W.route, ok: true, km: 0, detail: 'Vehicle base location not provided — route compatibility estimated.' };
    const km = SF.haversineKm(vehicle.location, freight.pickupCity);
    let points;
    if (km <= 20) points = 20;
    else if (km <= 60) points = 17;
    else if (km <= 120) points = 14;
    else if (km <= 200) points = 10;
    else if (km <= 320) points = 6;
    else points = 2;
    const detail = km === 0
      ? `Vehicle is based in the pickup city (${freight.pickupCity}), so no empty positioning trip is needed.`
      : `Vehicle is based in ${vehicle.location}, about ${km} km straight-line from the ${freight.pickupCity} pickup point.`;
    return { points, max: W.route, ok: true, km, detail };
  }

  function availabilityScore(freight, vehicle) {
    if (vehicle.available === false) {
      return { points: 0, max: W.availability, ok: false, detail: 'Driver has marked this vehicle as unavailable.' };
    }
    const conflict = SF.Store.activeBookingFor(vehicle.id);
    if (conflict) {
      return {
        points: 0, max: W.availability, ok: false, conflict: conflict.id,
        detail: `Vehicle is committed to ${conflict.id}, which is currently ${SF.statusMeta(conflict.status).label.toLowerCase()}.`
      };
    }
    return {
      points: 20, max: W.availability, ok: true,
      detail: `Vehicle is available and not committed to another trip on ${SF.fmtDate(freight.pickupDate)}.`
    };
  }

  function categoryFor(score, suitable) {
    if (!suitable) return 'none';
    if (score >= 85) return 'excellent';
    if (score >= 70) return 'good';
    if (score >= 50) return 'possible';
    return 'none';
  }

  const CATEGORY_LABEL = {
    excellent: 'Excellent Match',
    good: 'Good Match',
    possible: 'Possible Match',
    none: 'Not Suitable'
  };

  function score(freight, vehicle) {
    const cap = capacityScore(freight, vehicle);
    const type = typeScore(freight, vehicle);
    const route = routeScore(freight, vehicle);
    const avail = availabilityScore(freight, vehicle);
    const points = cap.points + type.points + route.points + avail.points;
    const suitable = cap.ok && type.points >= 5;
    const total = suitable ? Math.round(points) : 0;
    let category = categoryFor(total, suitable);
    if (suitable && avail.points === 0) category = total >= 50 ? 'possible' : 'none';
    const operator = SF.Store.find('users', vehicle.operatorId);
    const existing = SF.Store.freightBookings(freight.id).find((b) => b.vehicleId === vehicle.id) || null;

    const reasons = [];
    if (cap.ok) reasons.push(cap.detail);
    reasons.push(type.detail);
    reasons.push(route.detail);
    reasons.push(avail.detail);

    const warnings = [];
    if (!cap.ok) warnings.push('Cannot carry the requested freight weight.');
    if (avail.points === 0) warnings.push(avail.detail);
    if (type.points < 25) warnings.push('Vehicle type is not an exact match — verify body type and loading needs.');
    if (route.km > 120) warnings.push(`Vehicle is ${route.km} km from the pickup city; positioning cost should be confirmed.`);
    if (existing) warnings.push(`This vehicle already has application ${existing.id} for this freight.`);

    return {
      freightId: freight.id,
      vehicleId: vehicle.id,
      operatorId: vehicle.operatorId,
      operatorName: operator ? operator.company : 'Unknown operator',
      operatorContact: operator ? { name: operator.name, phone: operator.phone, email: operator.email } : null,
      score: total,
      rawPoints: Math.round(points),
      suitable,
      category,
      categoryLabel: CATEGORY_LABEL[category],
      factors: { capacity: cap, type, route, availability: avail },
      reasons,
      warnings,
      existingBooking: existing,
      canApply: suitable && avail.points > 0 && !existing && freight.status === 'open',
      route: SF.routeInfo(freight.pickupCity, freight.deliveryCity)
    };
  }

  const Matching = {
    WEIGHTS: W,
    CATEGORY_LABEL,
    score,

    forFreight(freightId, opts) {
      const freight = SF.Store.find('freights', freightId);
      if (!freight) return { freight: null, matches: [] };
      // Capacity is a hard safety gate: under-capacity vehicles are never
      // included in a match list, not even as "not suitable" results.
      const weight = Number(freight.weight) || 0;
      const vehicles = SF.Store.all('vehicles').filter((v) => weight > 0 && Number(v.capacity) >= weight);
      const matches = vehicles.map((v) => Object.assign(score(freight, v), { vehicle: v }))
        .sort((a, b) => b.score - a.score || a.factors.route.km - b.factors.route.km);
      return { freight, matches, options: opts || {} };
    },

    forVehicle(vehicle) {
      const operator = SF.Store.find('users', vehicle.operatorId);
      return SF.Store.where('freights', (f) => f.status === 'open' && Number(f.weight) <= Number(vehicle.capacity))
        .map((f) => Object.assign(score(f, vehicle), { freight: f, operator }))
        .sort((a, b) => b.score - a.score);
    },

    canApply(freight, vehicle) {
      if (!freight) return { ok: false, reason: 'Freight request not found.' };
      if (!vehicle) return { ok: false, reason: 'Select a vehicle before applying.' };
      if (freight.status !== 'open') return { ok: false, reason: 'This freight is no longer open for applications.' };
      if (Number(vehicle.capacity) < Number(freight.weight)) {
        return { ok: false, reason: `Your ${vehicle.type} (${vehicle.capacity} t) cannot safely carry this ${freight.weight} t consignment.` };
      }
      if (vehicle.available === false) return { ok: false, reason: 'This vehicle is marked unavailable. Set it available in My Vehicles first.' };
      const active = SF.Store.activeBookingFor(vehicle.id);
      if (active) return { ok: false, reason: `This vehicle is currently committed to ${active.id}.` };
      const duplicate = SF.Store.freightBookings(freight.id).find((b) => b.vehicleId === vehicle.id);
      if (duplicate) return { ok: false, reason: `You already applied to this freight with ${vehicle.reg} (${duplicate.id}).` };
      return { ok: true };
    },

    /**
     * Return-load suggestions.
     * Geographic compatibility only — no live route optimisation is claimed.
     */
    returnLoadSuggestions(operatorId, options) {
      const opts = Object.assign({ pickupToleranceKm: 80, backhaulToleranceKm: 150 }, options || {});
      const bookings = SF.Store.where('bookings', (b) =>
        b.operatorId === operatorId &&
        ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'].includes(b.status)
      );
      const openFreights = SF.Store.where('freights', (f) => f.status === 'open');
      const seen = new Set();
      const out = [];
      bookings.forEach((b) => {
        const trip = SF.Store.find('freights', b.freightId);
        const vehicle = SF.Store.find('vehicles', b.vehicleId);
        if (!trip || !vehicle) return;
        openFreights.forEach((f) => {
          if (f.id === trip.id) return;
          const key = b.id + '|' + f.id;
          if (seen.has(key)) return;
          const pickupKm = SF.haversineKm(trip.deliveryCity, f.pickupCity);
          const comesBack = SF.citiesNear(f.deliveryCity, trip.pickupCity, opts.backhaulToleranceKm) ||
            SF.citiesNear(f.deliveryCity, vehicle.location, opts.backhaulToleranceKm);
          if (pickupKm > opts.pickupToleranceKm) return;
          if (Number(vehicle.capacity) < Number(f.weight)) return;
          const s = score(f, vehicle);
          if (!s.suitable) return;
          seen.add(key);
          out.push({
            freight: f,
            vehicle,
            trip: { booking: b, freight: trip },
            pickupKm,
            backhaulAligned: comesBack,
            emptyKmAvoided: pickupKm,
            compatibility: comesBack ? 'Geographically compatible round trip' : 'Pickup near delivery point',
            score: s.score,
            note: 'Geographic compatibility only — the route has not been optimised or road-verified.'
          });
        });
      });
      return out.sort((a, b) => Number(b.backhaulAligned) - Number(a.backhaulAligned) || a.pickupKm - b.pickupKm);
    },

    suggestionsForOperator(operatorId) {
      const vehicles = SF.Store.operatorVehicles(operatorId);
      const open = SF.Store.where('freights', (f) => f.status === 'open');
      const out = [];
      vehicles.forEach((v) => {
        open.forEach((f) => {
          const s = score(f, v);
          if (s.suitable && s.score >= 70) out.push(Object.assign({}, s, { freight: f, vehicle: v }));
        });
      });
      return out.sort((a, b) => b.score - a.score);
    }
  };

  SF.Matching = Matching;
})(window.SF);
