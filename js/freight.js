/* ==========================================================================
   SmartFreight — freight request service
   ========================================================================== */
(function (SF) {
  'use strict';

  function nextNumber(collection, prefix) {
    const nums = SF.Store.all(collection)
      .filter((r) => String(r.id).startsWith(prefix + '-'))
      .map((r) => parseInt(String(r.id).split('-')[1], 10))
      .filter((n) => !isNaN(n));
    return (nums.length ? Math.max.apply(null, nums) : 1000) + 1;
  }

  const Freight = {
    nextId: () => SF.uid('FR'),

    forBusiness(businessId) {
      return SF.sortBy(SF.Store.where('freights', (f) => f.businessId === businessId), (f) => f.createdAt, 'desc');
    },

    open() {
      return SF.sortBy(SF.Store.where('freights', (f) => f.status === 'open'), (f) => f.pickupDate, 'asc');
    },

    bookingFor(freightId) {
      return SF.Store.freightBookings(freightId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] || null;
    },

    create(data, user) {
      if (!user || user.role !== 'business') return { ok: false, error: 'Only owner accounts can post freight requests.' };
      const duplicate = SF.Store.all('freights').find((f) =>
        f.businessId === user.id && f.title.toLowerCase() === String(data.title).toLowerCase() &&
        f.pickupDate === data.pickupDate && f.status === 'open'
      );
      if (duplicate) return { ok: false, error: `An open request with the same title and pickup date already exists (${duplicate.id}).` };
      const id = this.nextId();
      const record = SF.Store.insert('freights', {
        id,
        businessId: user.id,
        title: data.title,
        pickupCity: data.pickupCity,
        deliveryCity: data.deliveryCity,
        pickupAddress: data.pickupAddress || (data.pickupCity + ' Industrial Area'),
        deliveryAddress: data.deliveryAddress || (data.deliveryCity + ' Industrial Area'),
        pickupDate: data.pickupDate,
        deadline: data.deadline,
        cargoType: data.cargoType,
        weight: Number(data.weight),
        vehicleType: data.vehicleType,
        instructions: data.instructions || '',
        budget: Number(data.budget),
        status: 'open',
        createdAt: new Date().toISOString(),
        returnLoadEligible: true
      });
      SF.Store.log({
        type: 'freight', icon: 'package-plus', actorName: user.company || user.name,
        role: 'business', message: `posted a new freight request ${id} (${record.pickupCity} → ${record.deliveryCity}).`, ref: id
      });

      // Notify operators with a strong match (deduplicated per driver).
      const results = SF.Matching.forFreight(id).matches.filter((m) => m.suitable && m.score >= 85);
      const notified = new Set();
      results.forEach((m) => {
        if (notified.has(m.operatorId)) return;
        notified.add(m.operatorId);
        SF.Store.notify(m.operatorId, {
          title: 'New freight matches your fleet',
          message: `${record.title} (${record.pickupCity} → ${record.deliveryCity}) is a ${m.score}% match for ${m.vehicle.reg}.`,
          icon: 'sparkles', link: '../operator/available-freight.html?q=' + encodeURIComponent(id)
        });
      });
      return { ok: true, freight: record, notifiedOperators: notified.size };
    },

    cancel(freightId, user, reason) {
      const f = SF.Store.find('freights', freightId);
      if (!f) return { ok: false, error: 'Freight request not found.' };
      if (user.role === 'business' && f.businessId !== user.id) return { ok: false, error: 'You can only cancel your own freight requests.' };
      if (f.status === 'delivered') return { ok: false, error: 'Delivered freight cannot be cancelled.' };
      if (f.status === 'in_transit') return { ok: false, error: 'In-transit shipments cannot be cancelled. Contact the driver instead.' };
      if (f.status === 'cancelled') return { ok: false, error: 'This freight request is already cancelled.' };
      const why = reason || (user.role === 'admin'
        ? 'Freight request cancelled by an administrator'
        : 'Freight request cancelled by owner');
      const active = SF.Store.freightBookings(f.id);
      const cancelledBy = user.role === 'admin' ? 'an administrator' : 'the owner';
      active.forEach((b) => {
        SF.Store.update('bookings', b.id, {
          status: 'cancelled',
          cancellationReason: why,
          cancelledAt: new Date().toISOString()
        });
        SF.Store.notify(b.operatorId, {
          title: 'Booking cancelled',
          message: `${b.id} for ${f.title} was cancelled by ${cancelledBy}.`,
          icon: 'x-circle', link: '../operator/bookings.html'
        });
      });
      const cancelled = SF.Store.update('freights', f.id, { status: 'cancelled', cancellationReason: why, cancelledAt: new Date().toISOString() });
      SF.Store.log({
        type: 'freight', icon: 'x-circle', actorName: user.company || user.name, role: user.role,
        message: `cancelled freight request ${f.id}${reason ? ' — ' + reason.toLowerCase() : ''}.`, ref: f.id
      });
      return { ok: true, freight: cancelled, cancelledBookings: active.length };
    },

    countsFor(user) {
      const freights = user.role === 'business' ? this.forBusiness(user.id) : SF.Store.all('freights');
      const bookings = user.role === 'business'
        ? SF.Store.where('bookings', (b) => b.businessId === user.id)
        : SF.Store.all('bookings');
      return {
        total: freights.length,
        open: freights.filter((f) => f.status === 'open').length,
        active: bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status)).length,
        completed: bookings.filter((b) => b.status === 'delivered').length,
        pending: bookings.filter((b) => b.status === 'requested').length,
        cancelled: freights.filter((f) => f.status === 'cancelled').length
      };
    },

    vehicleTypeOptions(selected) {
      return `<option value="" disabled ${selected ? '' : 'selected'}>Select vehicle type</option>` +
        SF.VEHICLE_TYPES.map((v) => `<option value="${v.name}" ${selected === v.name ? 'selected' : ''}>${v.name} — ${v.capacity} t max</option>`).join('');
    },

    cityOptions(selected) {
      return `<option value="" disabled ${selected ? '' : 'selected'}>Select city</option>` +
        SF.cityNames.map((c) => `<option value="${c}" ${selected === c ? 'selected' : ''}>${c}</option>`).join('');
    },

    cargoOptions(selected) {
      return `<option value="" disabled ${selected ? '' : 'selected'}>Select cargo type</option>` +
        SF.CARGO_TYPES.map((c) => `<option value="${c}" ${selected === c ? 'selected' : ''}>${c}</option>`).join('');
    }
  };

  SF.Freight = Freight;
})(window.SF);
