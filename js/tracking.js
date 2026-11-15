/* ==========================================================================
   SmartFreight — shipment tracking helpers & simulated movement
   ========================================================================== */
(function (SF) {
  'use strict';

  const Tracking = {
    stages: SF.STAGES,

    currentStage(booking) {
      return SF.STAGES.find((s) => s.key === booking.status) || null;
    },

    timelineHtml(booking, options) {
      const opts = options || {};
      const currentIdx = SF.STAGES.findIndex((s) => s.key === booking.status);
      const cancelled = ['cancelled', 'rejected'].includes(booking.status);
      const events = Array.isArray(booking.timeline) ? booking.timeline : [];
      return `<div class="timeline">${SF.STAGES.map((stage, i) => {
        const event = events.find((e) => e.stage === stage.key);
        const done = !cancelled && currentIdx > i;
        const current = !cancelled && currentIdx === i;
        const cls = done ? 'done' : current ? 'current' : 'pending';
        let timeLabel = 'Pending';
        if (event) timeLabel = SF.fmtDateTime(event.at);
        else if (done || current) timeLabel = 'Recorded';
        return `<div class="tl-item ${cls}">
          <div class="tl-dot">${SF.icon(done ? 'check' : stage.icon)}</div>
          <div class="tl-body">
            <b>${SF.escapeHtml(stage.label)}</b>
            <span>${event && event.note ? SF.escapeHtml(event.note) : done ? 'Completed' : current ? 'In progress — simulated milestone' : 'Awaiting previous stage'}</span>
            <div class="tl-time">${timeLabel}</div>
          </div>
        </div>`;
      }).join('')}</div>`;
    },

    stagesBar(booking) {
      const idx = SF.STAGES.findIndex((s) => s.key === booking.status);
      const cancelled = ['cancelled', 'rejected'].includes(booking.status);
      return `<div class="track-stages">${SF.STAGES.map((s, i) => {
        const done = !cancelled && idx > i;
        const current = !cancelled && idx === i;
        return `<div class="track-stage ${done ? 'done' : ''} ${current ? 'current' : ''}">
          <div class="ts-dot">${SF.icon(done ? 'check' : s.icon)}</div>
          <div class="ts-label">${SF.escapeHtml(s.label)}</div>
        </div>`;
      }).join('')}</div>`;
    },

    /**
     * Simulated demo position. This is NOT live GPS — it is a linear
     * interpolation between the platform city coordinates, clearly labelled in UI.
     */
    simulatedPosition(booking, freight) {
      const A = SF.CITIES[freight.pickupCity];
      const B = SF.CITIES[freight.deliveryCity];
      if (!A || !B) return null;
      if (booking.status === 'delivered') return { lat: B.lat, lng: B.lng, progress: 100, label: 'Delivered' };
      if (booking.status === 'picked_up') return { lat: A.lat, lng: A.lng, progress: 8, label: 'At pickup' };
      if (['requested', 'confirmed', 'vehicle_assigned'].includes(booking.status)) {
        return { lat: A.lat, lng: A.lng, progress: 0, label: 'At pickup city' };
      }
      if (booking.status === 'in_transit') {
        const started = new Date(booking.pickedUpAt || booking.updatedAt || booking.createdAt).getTime();
        const elapsed = Date.now() - started;
        const window = 18 * 3600000; // 18-hour simulated journey
        const progress = SF.clamp(0.15 + (elapsed / window) * 0.7, 0.15, 0.88);
        return {
          lat: A.lat + (B.lat - A.lat) * progress,
          lng: A.lng + (B.lng - A.lng) * progress,
          progress: Math.round(progress * 100),
          label: `Simulated position · ${Math.round(progress * 100)}% of route`
        };
      }
      return { lat: A.lat, lng: A.lng, progress: 0, label: 'Position unavailable' };
    },

    eta(booking, freight) {
      if (!freight) return null;
      const route = SF.routeInfo(freight.pickupCity, freight.deliveryCity);
      if (booking.status === 'delivered') {
        return { label: 'Delivered', detail: booking.deliveredAt ? SF.fmtDateTime(booking.deliveredAt) : 'Completed' };
      }
      const remaining = booking.status === 'in_transit' ? Math.round(route.km * 0.45) : route.km;
      const hours = remaining / 45;
      const duration = hours >= 1 ? `${Math.floor(hours)}h ${Math.round((hours % 1) * 60)}m` : `${Math.max(20, Math.round(hours * 60))}m`;
      return {
        label: `${duration} (estimated)`,
        detail: `${remaining} km remaining · assumes 45 km/h planning average`
      };
    },

    summary(booking) {
      const freight = SF.Store.find('freights', booking.freightId);
      const vehicle = SF.Store.find('vehicles', booking.vehicleId);
      const operator = SF.Store.find('users', booking.operatorId);
      const business = SF.Store.find('users', booking.businessId);
      return { booking, freight, vehicle, operator, business };
    },

    progressOf(booking) {
      return SF.Booking.progress(booking);
    }
  };

  SF.Tracking = Tracking;
})(window.SF);
