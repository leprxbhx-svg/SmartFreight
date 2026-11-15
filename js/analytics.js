/* ==========================================================================
   SmartFreight — analytics & sustainability estimates
   All sustainability figures are planning estimates based
   on explicit assumptions — they are not verified environmental impact.
   ========================================================================== */
(function (SF) {
  'use strict';

  const ASSUMPTIONS = {
    fuelLitresPerKm: 0.28,      // ≈3.6 km per litre for a laden medium truck
    dieselCo2KgPerLitre: 2.68,
    averageSpeedKmph: 45,
    utilisationWindowDays: 30,
    note: 'Estimates assume 0.28 L/km diesel consumption, 2.68 kg CO₂ per litre and a 30-day utilisation window.'
  };

  function lastMonths(count) {
    const out = [];
    const now = new Date();
    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        label: d.toLocaleDateString('en-IN', { month: 'short' }),
        full: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
        date: d
      });
    }
    return out;
  }

  const Analytics = {
    ASSUMPTIONS,

    summary(scope) {
      const freights = scope && scope.freights ? scope.freights : SF.Store.all('freights');
      const bookings = scope && scope.bookings ? scope.bookings : SF.Store.all('bookings');
      const vehicles = scope && scope.vehicles ? scope.vehicles : SF.Store.all('vehicles');
      const valid = bookings.filter((b) => !['cancelled', 'rejected'].includes(b.status));
      const matched = bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'].includes(b.status));
      const delivered = bookings.filter((b) => b.status === 'delivered');
      const returnLoads = matched.filter((b) => b.isReturnLoad);
      const distanceSavedKm = returnLoads.reduce((sum, b) => {
        if (b.returnDistanceKm) return sum + Number(b.returnDistanceKm);
        const f = SF.Store.find('freights', b.freightId);
        return sum + (f ? SF.routeDistance(f.deliveryCity, f.pickupCity) : 0);
      }, 0);
      const fuelSaved = distanceSavedKm * ASSUMPTIONS.fuelLitresPerKm;
      const co2Saved = fuelSaved * ASSUMPTIONS.dieselCo2KgPerLitre;
      const since = Date.now() - ASSUMPTIONS.utilisationWindowDays * 86400000;
      const usedVehicles = new Set(
        bookings.filter((b) => new Date(b.createdAt).getTime() >= since && b.status !== 'rejected')
          .map((b) => b.vehicleId)
      );
      const utilisationRate = vehicles.length ? Math.round((usedVehicles.size / vehicles.length) * 100) : 0;
      const revenue = matched.reduce((sum, b) => {
        const f = SF.Store.find('freights', b.freightId);
        return sum + (f ? Number(f.budget) || 0 : 0);
      }, 0);
      return {
        totalFreights: freights.length,
        openFreights: freights.filter((f) => f.status === 'open').length,
        totalBookings: bookings.length,
        validBookings: valid.length,
        successfulMatches: matched.length,
        completedDeliveries: delivered.length,
        activeShipments: bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status)).length,
        cancelled: bookings.filter((b) => b.status === 'cancelled').length,
        matchRate: bookings.length ? Math.round((matched.length / Math.max(1, freights.length)) * 100) : 0,
        utilisationRate,
        vehiclesUsed: usedVehicles.size,
        totalVehicles: vehicles.length,
        availableVehicles: vehicles.filter((v) => v.available).length,
        returnLoads: returnLoads.length,
        distanceSavedKm: Math.round(distanceSavedKm),
        fuelSavedLitres: Math.round(fuelSaved),
        co2SavedKg: Math.round(co2Saved),
        revenue,
        averageScore: matched.length ? Math.round(SF.avg(matched, (b) => Number(b.score) || 0)) : 0
      };
    },

    monthlyFreights(freights, months) {
      const range = lastMonths(months || 6);
      return {
        labels: range.map((m) => m.label),
        values: range.map((m) => freights.filter((f) => {
          const d = new Date(f.createdAt);
          return d.getMonth() === m.date.getMonth() && d.getFullYear() === m.date.getFullYear();
        }).length),
        range
      };
    },

    monthlyDeliveries(bookings, months) {
      const range = lastMonths(months || 6);
      return {
        labels: range.map((m) => m.label),
        values: range.map((m) => bookings.filter((b) => {
          if (b.status !== 'delivered') return false;
          const d = new Date(b.deliveredAt || b.updatedAt || b.createdAt);
          return d.getMonth() === m.date.getMonth() && d.getFullYear() === m.date.getFullYear();
        }).length),
        range
      };
    },

    statusDistribution(bookings) {
      const order = ['requested', 'confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered', 'cancelled', 'rejected'];
      const counts = {};
      order.forEach((s) => { counts[s] = 0; });
      bookings.forEach((b) => { counts[b.status] = (counts[b.status] || 0) + 1; });
      return order.filter((s) => counts[s] > 0).map((s) => ({
        key: s, label: SF.statusMeta(s).label, value: counts[s]
      }));
    },

    topRoutes(freights, limit) {
      const map = {};
      freights.forEach((f) => {
        const key = `${f.pickupCity} → ${f.deliveryCity}`;
        map[key] = map[key] || { route: key, count: 0, revenue: 0, km: SF.routeDistance(f.pickupCity, f.deliveryCity) };
        map[key].count += 1;
        map[key].revenue += Number(f.budget) || 0;
      });
      return Object.values(map).sort((a, b) => b.count - a.count || b.revenue - a.revenue).slice(0, limit || 5);
    },

    vehicleTypeDistribution(vehicles) {
      const map = {};
      vehicles.forEach((v) => {
        map[v.type] = map[v.type] || { type: v.type, total: 0, available: 0, capacity: 0 };
        map[v.type].total += 1;
        map[v.type].capacity += Number(v.capacity) || 0;
        if (v.available) map[v.type].available += 1;
      });
      return Object.values(map).sort((a, b) => b.total - a.total);
    },

    utilisationByVehicle(vehicles, bookings) {
      return vehicles.map((v) => {
        const trips = bookings.filter((b) => b.vehicleId === v.id && ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'].includes(b.status));
        const revenue = trips.reduce((s, b) => {
          const f = SF.Store.find('freights', b.freightId);
          return s + (f ? Number(f.budget) || 0 : 0);
        }, 0);
        return {
          vehicle: v, trips: trips.length, revenue,
          utilisation: SF.clamp(trips.length * 22, 0, 100)
        };
      }).sort((a, b) => b.trips - a.trips);
    },

    sustainability(bookings) {
      const matched = bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'].includes(b.status));
      const returnLoads = matched.filter((b) => b.isReturnLoad);
      const km = returnLoads.reduce((sum, b) => {
        if (b.returnDistanceKm) return sum + Number(b.returnDistanceKm);
        const f = SF.Store.find('freights', b.freightId);
        return sum + (f ? SF.routeDistance(f.deliveryCity, f.pickupCity) : 0);
      }, 0);
      const litres = km * ASSUMPTIONS.fuelLitresPerKm;
      return {
        trips: returnLoads.length,
        km: Math.round(km),
        litres: Math.round(litres),
        co2Kg: Math.round(litres * ASSUMPTIONS.dieselCo2KgPerLitre),
        assumptions: ASSUMPTIONS
      };
    },

    scopeFor(role, userId) {
      if (role === 'business') {
        return {
          freights: SF.Store.where('freights', (f) => f.businessId === userId),
          bookings: SF.Store.where('bookings', (b) => b.businessId === userId),
          vehicles: SF.Store.all('vehicles')
        };
      }
      if (role === 'operator') {
        const vehicles = SF.Store.where('vehicles', (v) => v.operatorId === userId);
        return {
          freightIds: new Set(SF.Store.where('bookings', (b) => b.operatorId === userId).map((b) => b.freightId)),
          vehicles,
          bookings: SF.Store.where('bookings', (b) => b.operatorId === userId),
          freights: SF.Store.where('freights', (f) => f.status === 'open' || f.businessId)
        };
      }
      return { freights: SF.Store.all('freights'), bookings: SF.Store.all('bookings'), vehicles: SF.Store.all('vehicles') };
    },

    donutColors: ['#800020', '#A52A45', '#C98B9B', '#16865C', '#E6A23C', '#DC3545', '#9AA0A6', '#4D0013']
  };

  SF.Analytics = Analytics;
})(window.SF);
