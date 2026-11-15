/* ==========================================================================
   SmartFreight — booking lifecycle (apply → confirm → deliver)
   ========================================================================== */
(function (SF) {
  'use strict';

  const NEXT_STAGE = {
    confirmed: 'vehicle_assigned',
    vehicle_assigned: 'picked_up',
    picked_up: 'in_transit',
    in_transit: 'delivered'
  };
  const STAGE_LABEL = {
    requested: 'Booking request received',
    confirmed: 'Owner confirmed the booking',
    vehicle_assigned: 'Vehicle and driver assigned',
    picked_up: 'Cargo collected from pickup point',
    in_transit: 'Shipment is in transit',
    delivered: 'Delivered — proof of delivery captured'
  };
  const ACTIVE = ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'];

  function nextNumber(collection, prefix) {
    const nums = SF.Store.all(collection)
      .filter((r) => String(r.id).startsWith(prefix + '-'))
      .map((r) => parseInt(String(r.id).split('-')[1], 10))
      .filter((n) => !isNaN(n));
    return (nums.length ? Math.max.apply(null, nums) : 3000) + 1;
  }

  function pushStage(booking, stage, note) {
    const timeline = Array.isArray(booking.timeline) ? booking.timeline.slice() : [];
    if (!timeline.some((t) => t.stage === stage)) {
      timeline.push({ stage, label: STAGE_LABEL[stage] || SF.statusMeta(stage).label, at: new Date().toISOString(), note: note || '' });
    }
    return timeline;
  }

  const Booking = {
    ACTIVE,
    nextId: () => SF.uid('BK'),
    stageLabel: (stage) => STAGE_LABEL[stage] || SF.statusMeta(stage).label,

    forBusiness(businessId) {
      return SF.sortBy(SF.Store.where('bookings', (b) => b.businessId === businessId), (b) => b.createdAt, 'desc');
    },

    forOperator(operatorId) {
      return SF.sortBy(SF.Store.where('bookings', (b) => b.operatorId === operatorId), (b) => b.createdAt, 'desc');
    },

    apply(freightId, vehicleId, note) {
      const user = SF.Store.currentUser();
      if (!user || user.role !== 'operator') return { ok: false, error: 'Sign in as a driver to apply.' };
      const freight = SF.Store.find('freights', freightId);
      const vehicle = SF.Store.find('vehicles', vehicleId);
      const check = SF.Matching.canApply(freight, vehicle);
      if (!check.ok) return { ok: false, error: check.reason };
      const match = SF.Matching.score(freight, vehicle);
      const id = this.nextId();
      const booking = SF.Store.insert('bookings', {
        id,
        trackingId: 'TRK-' + id.split('-')[1],
        freightId,
        businessId: freight.businessId,
        operatorId: user.id,
        vehicleId,
        status: 'requested',
        score: match.score,
        driverName: '',
        driverPhone: '',
        notes: note || '',
        createdAt: new Date().toISOString(),
        timeline: [{ stage: 'requested', label: STAGE_LABEL.requested, at: new Date().toISOString(), note: note || 'Application submitted by driver.' }],
        isReturnLoad: false,
        returnDistanceKm: 0
      });
      SF.Store.log({
        type: 'booking', icon: 'send', actorName: user.company || user.name, role: 'operator',
        message: `applied for freight ${freight.id} with ${vehicle.reg} (${match.score}% match).`, ref: freight.id
      });
      SF.Store.notify(freight.businessId, {
        title: 'New booking request',
        message: `${user.company || user.name} applied for ${freight.id} with ${vehicle.reg} (${match.score}% match).`,
        icon: 'send', link: '../business/bookings.html?tab=requests'
      });
      return { ok: true, booking, match };
    },

    confirm(bookingId, user) {
      const b = SF.Store.find('bookings', bookingId);
      if (!b) return { ok: false, error: 'Booking not found.' };
      if (user.role === 'business' && b.businessId !== user.id) return { ok: false, error: 'This booking belongs to another owner.' };
      if (b.status !== 'requested') return { ok: false, error: `Only requested bookings can be confirmed (current status: ${SF.statusMeta(b.status).label}).` };
      const freight = SF.Store.find('freights', b.freightId);
      const updated = SF.Store.update('bookings', b.id, {
        status: 'confirmed',
        confirmedAt: new Date().toISOString(),
        timeline: pushStage(b, 'confirmed', 'Booking confirmed by the owner.')
      });
      if (freight) SF.Store.update('freights', freight.id, { status: 'booked' });
      // Other applications for the same freight are politely declined.
      SF.Store.freightBookings(b.freightId)
        .filter((x) => x.id !== b.id && x.status === 'requested')
        .forEach((other) => {
          SF.Store.update('bookings', other.id, { status: 'rejected', rejectedAt: new Date().toISOString(), rejectionReason: 'Another vehicle was confirmed for this freight.' });
          SF.Store.notify(other.operatorId, {
            title: 'Application declined',
            message: `${other.id} for ${freight ? freight.title : b.freightId} was declined — the owner confirmed another vehicle.`,
            icon: 'x-circle', link: '../operator/bookings.html'
          });
        });
      SF.Store.log({
        type: 'booking', icon: 'check', actorName: user.company || user.name, role: user.role,
        message: `confirmed booking ${b.id} with ${SF.userName(b.operatorId)}.`, ref: b.id
      });
      SF.Store.notify(b.operatorId, {
        title: 'Booking confirmed',
        message: `${user.company || user.name} confirmed ${b.id} (${b.trackingId}) for ${freight ? freight.title : 'freight'}. Assign a driver to begin delivery.`,
        icon: 'check-circle-2', link: '../operator/bookings.html'
      });
      return { ok: true, booking: updated };
    },

    decline(bookingId, user, reason) {
      const b = SF.Store.find('bookings', bookingId);
      if (!b) return { ok: false, error: 'Booking not found.' };
      if (b.status !== 'requested') return { ok: false, error: 'Only pending requests can be declined.' };
      if (user.role === 'business' && b.businessId !== user.id) return { ok: false, error: 'Not your booking.' };
      const updated = SF.Store.update('bookings', b.id, {
        status: 'rejected',
        rejectedAt: new Date().toISOString(),
        rejectionReason: reason || 'Declined by owner.'
      });
      SF.Store.log({
        type: 'booking', icon: 'x-circle', actorName: user.company || user.name, role: user.role,
        message: `declined application ${b.id}.`, ref: b.id
      });
      SF.Store.notify(b.operatorId, {
        title: 'Application declined',
        message: `Your application ${b.id} was declined. The freight may still be open for other vehicles.`,
        icon: 'x-circle', link: '../operator/bookings.html'
      });
      return { ok: true, booking: updated };
    },

    assignDriver(bookingId, driver) {
      const b = SF.Store.find('bookings', bookingId);
      if (!b) return { ok: false, error: 'Booking not found.' };
      if (!['confirmed', 'vehicle_assigned'].includes(b.status)) {
        return { ok: false, error: 'Assign a driver after the booking is confirmed.' };
      }
      if (!String(driver.name || '').trim() || !String(driver.phone || '').trim()) {
        return { ok: false, error: 'Driver name and phone number are required.' };
      }
      const updated = SF.Store.update('bookings', b.id, {
        driverName: String(driver.name).trim(),
        driverPhone: String(driver.phone).trim(),
        status: 'vehicle_assigned',
        vehicleAssignedAt: new Date().toISOString(),
        timeline: pushStage(b, 'vehicle_assigned', `Driver ${driver.name} assigned.`)
      });
      const freight = SF.Store.find('freights', b.freightId);
      if (freight) SF.Store.update('freights', freight.id, { status: 'booked' });
      SF.Store.log({
        type: 'booking', icon: 'user-check', actorName: SF.userName(b.operatorId), role: 'operator',
        message: `assigned driver ${driver.name} to ${b.id}.`, ref: b.id
      });
      SF.Store.notify(b.businessId, {
        title: 'Vehicle and driver assigned',
        message: `${driver.name} (${driver.phone}) will handle ${b.trackingId}.`,
        icon: 'truck', link: '../business/tracking.html?id=' + b.id
      });
      return { ok: true, booking: updated };
    },

    advance(bookingId, targetStatus, note, user) {
      const b = SF.Store.find('bookings', bookingId);
      if (!b) return { ok: false, error: 'Booking not found.' };
      const next = NEXT_STAGE[b.status];
      if (!next) {
        return { ok: false, error: b.status === 'delivered' ? 'This shipment is already delivered.' : `Status “${SF.statusMeta(b.status).label}” cannot be advanced.` };
      }
      if (targetStatus && targetStatus !== next) {
        return { ok: false, error: `Next valid stage is ${SF.statusMeta(next).label}. Stages must be completed in order.` };
      }
      if (!b.driverName) return { ok: false, error: 'Assign a driver before updating delivery progress.' };
      const updated = SF.Store.update('bookings', b.id, {
        status: next,
        updatedAt: new Date().toISOString(),
        ...(next === 'picked_up' ? { pickedUpAt: new Date().toISOString() } : {}),
        ...(next === 'delivered' ? { deliveredAt: new Date().toISOString() } : {}),
        timeline: pushStage(b, next, note || '')
      });
      const freight = SF.Store.find('freights', b.freightId);
      if (freight) {
        SF.Store.update('freights', freight.id, {
          status: next === 'delivered' ? 'delivered' : 'in_transit',
          ...(next === 'delivered' ? { deliveredAt: new Date().toISOString() } : {})
        });
      }
      const operator = SF.Store.find('users', b.operatorId);
      SF.Store.log({
        type: 'tracking', icon: next === 'delivered' ? 'check-circle-2' : 'navigation',
        actorName: operator ? (operator.company || operator.name) : 'Driver', role: 'operator',
        message: `updated ${b.trackingId} to ${SF.statusMeta(next).label}.`, ref: b.id
      });
      SF.Store.notify(b.businessId, {
        title: next === 'delivered' ? 'Shipment delivered' : 'Tracking update',
        message: `${b.trackingId} is now “${SF.statusMeta(next).label}”.${note ? ' Note: ' + note : ''}`,
        icon: next === 'delivered' ? 'check-circle-2' : 'navigation',
        link: '../business/tracking.html?id=' + b.id
      });
      // After delivery, suggest a return load to the driver.
      if (next === 'delivered') {
        const suggestions = SF.Matching.returnLoadSuggestions(b.operatorId)[0];
        if (suggestions) {
          SF.Store.notify(b.operatorId, {
            title: 'Return load suggestion',
            message: `${suggestions.freight.pickupCity} → ${suggestions.freight.deliveryCity} pickup is ${suggestions.pickupKm} km from your delivery point.`,
            icon: 'repeat', link: '../operator/available-freight.html?return=1'
          });
        }
      }
      return { ok: true, booking: updated, stage: next };
    },

    nextStage: (status) => NEXT_STAGE[status] || null,

    cancel(bookingId, user, reason) {
      const b = SF.Store.find('bookings', bookingId);
      if (!b) return { ok: false, error: 'Booking not found.' };
      const ownerOk = user.role === 'admin' ||
        (user.role === 'business' && b.businessId === user.id) ||
        (user.role === 'operator' && b.operatorId === user.id);
      if (!ownerOk) return { ok: false, error: 'You cannot cancel this booking.' };
      if (['picked_up', 'in_transit', 'delivered'].includes(b.status)) {
        return { ok: false, error: 'Shipments already picked up cannot be cancelled online. Contact support or the other party.' };
      }
      if (!['requested', 'confirmed', 'vehicle_assigned'].includes(b.status)) {
        return { ok: false, error: 'This booking is no longer cancellable.' };
      }
      const freight = SF.Store.find('freights', b.freightId);
      const updated = SF.Store.update('bookings', b.id, {
        status: 'cancelled',
        cancelledAt: new Date().toISOString(),
        cancellationReason: reason || 'Cancelled by user',
        cancelBy: user.role
      });
      if (freight) {
        const stillActive = SF.Store.where('bookings', (x) =>
          x.freightId === freight.id && x.id !== b.id && ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'requested'].includes(x.status)
        );
        if (!stillActive.length) {
          const stillOpen = new Date(freight.pickupDate + 'T23:59:59') >= new Date();
          SF.Store.update('freights', freight.id, { status: stillOpen ? 'open' : 'cancelled' });
        }
      }
      const notifyUser = user.role === 'business' ? b.operatorId : b.businessId;
      SF.Store.log({
        type: 'booking', icon: 'x-circle', actorName: user.company || user.name, role: user.role,
        message: `cancelled booking ${b.id}${reason ? ' — ' + reason : ''}.`, ref: b.id
      });
      SF.Store.notify(notifyUser, {
        title: 'Booking cancelled',
        message: `${b.id} (${b.trackingId}) was cancelled by the ${user.role === 'business' ? 'business' : user.role === 'operator' ? 'operator' : 'administrator'}.${reason ? ' Reason: ' + reason : ''}`,
        icon: 'x-circle',
        link: user.role === 'business' ? '../operator/bookings.html' : '../business/bookings.html'
      });
      return { ok: true, booking: updated };
    },

    progress(booking) {
      const stages = SF.STAGES;
      const idx = stages.findIndex((s) => s.key === booking.status);
      const cancelled = ['cancelled', 'rejected'].includes(booking.status);
      return {
        index: idx,
        percent: cancelled ? 0 : Math.round(((idx + 1) / stages.length) * 100),
        cancelled,
        label: SF.statusMeta(booking.status).label
      };
    },

    earnings(operatorId) {
      const bookings = SF.Store.where('bookings', (b) => b.operatorId === operatorId);
      const delivered = bookings.filter((b) => b.status === 'delivered');
      const pipeline = bookings.filter((b) => ACTIVE.includes(b.status));
      const amount = (b) => {
        const f = SF.Store.find('freights', b.freightId);
        return f ? Number(f.budget) || 0 : 0;
      };
      const now = new Date();
      const thisMonth = delivered.filter((b) => {
        const d = new Date(b.deliveredAt || b.updatedAt || b.createdAt);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
      const monthly = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = d.toLocaleDateString('en-IN', { month: 'short' });
        const value = delivered.filter((b) => {
          const x = new Date(b.deliveredAt || b.updatedAt || b.createdAt);
          return x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear();
        }).reduce((s, b) => s + amount(b), 0);
        monthly.push({ label, value });
      }
      const routeMap = {};
      delivered.forEach((b) => {
        const f = SF.Store.find('freights', b.freightId);
        if (!f) return;
        const key = `${f.pickupCity} → ${f.deliveryCity}`;
        routeMap[key] = routeMap[key] || { route: key, trips: 0, revenue: 0 };
        routeMap[key].trips += 1;
        routeMap[key].revenue += Number(f.budget) || 0;
      });
      return {
        gross: delivered.reduce((s, b) => s + amount(b), 0),
        pipelineValue: pipeline.reduce((s, b) => s + amount(b), 0),
        thisMonth: thisMonth.reduce((s, b) => s + amount(b), 0),
        completed: delivered.length,
        average: delivered.length ? Math.round(delivered.reduce((s, b) => s + amount(b), 0) / delivered.length) : 0,
        monthly,
        routes: Object.values(routeMap).sort((a, b) => b.revenue - a.revenue),
        bookings
      };
    }
  };

  SF.Booking = Booking;
})(window.SF);
