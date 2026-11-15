/* ==========================================================================
   SmartFreight — business: shipment tracking (simulated movement)
   ========================================================================== */
(function (SF) {
  'use strict';

  function render(user, api) {
    const bookings = SF.Booking.forBusiness(user.id);
    const selectedId = SF.param('id');
    const selected = bookings.find((b) => b.id === selectedId) || bookings[0] || null;

    const options = bookings.map((b) => {
      const f = SF.Store.find('freights', b.freightId);
      return `<option value="${SF.attr(b.id)}" ${selected && selected.id === b.id ? 'selected' : ''}>${SF.escapeHtml(b.trackingId)} · ${SF.escapeHtml(f ? f.pickupCity + ' → ' + f.deliveryCity : 'Freight')} · ${SF.statusMeta(b.status).label}</option>`;
    }).join('');

    if (!selected) {
      return `${SF.pageHead({
        title: 'Shipment tracking', icon: 'map-pin',
        subtitle: 'Track every milestone from booking request to delivery.',
        actions: `<a class="btn" href="${SF.basePath()}business/create-freight.html">${SF.icon('package-plus')} Create freight</a>`
      })}${SF.Page.emptyCard({
        icon: 'map-pin', title: 'No shipments to track yet',
        text: 'Create a freight request and confirm a driver application. The booking will then appear here with a tracking ID.',
        action: `<a class="btn mt-8" href="${SF.basePath()}business/shipments.html">View shipments</a>`
      })}`;
    }

    const freight = SF.Store.find('freights', selected.freightId);
    const vehicle = SF.Store.find('vehicles', selected.vehicleId);
    const operator = SF.Store.find('users', selected.operatorId);
    const eta = SF.Tracking.eta(selected, freight);
    const route = freight ? SF.routeInfo(freight.pickupCity, freight.deliveryCity) : null;
    const cancellable = ['requested', 'confirmed', 'vehicle_assigned'].includes(selected.status);
    const isLive = ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(selected.status);

    const html = `
      ${SF.pageHead({
        title: 'Shipment tracking',
        subtitle: 'A milestone timeline and simulated map position for every confirmed and historical booking.',
        icon: 'map-pin',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}business/bookings.html">${SF.icon('clipboard-list')} Booking history</a>
                  <a class="btn" href="${SF.basePath()}business/shipments.html">${SF.icon('package')} My shipments</a>`
      })}

      ${bookings.length ? `<section class="card mb-16">
        <div class="card-body" style="padding:14px 18px">
          <div class="flex items-end gap-12 flex-wrap">
            <div class="flex-1" style="min-width:260px">
              <label class="label" for="trackSelect">Shipment</label>
              <select class="select" id="trackSelect">${options}</select>
            </div>
            <div class="flex gap-8 flex-wrap">
              <button class="btn btn-secondary" data-copy="${SF.attr(selected.trackingId)}" data-copy-label="Tracking ID">${SF.icon('copy')} Copy ${SF.escapeHtml(selected.trackingId)}</button>
              ${isLive ? `<a class="btn btn-secondary" href="${SF.basePath()}business/bookings.html?tab=tab-active">${SF.icon('activity')} Active shipments</a>` : ''}
            </div>
          </div>
        </div>
      </section>` : ''}

      <section class="track-hero">
        <div class="th-top">
          <div>
            <div class="flex items-center gap-8 flex-wrap">
              <span class="mono-id" style="font-size:12px">${SF.escapeHtml(selected.trackingId)}</span>
              ${SF.statusBadge(selected.status)}
              <span class="badge badge-outline">${SF.icon('flask-conical')} Simulated tracking</span>
            </div>
            <h2 style="margin:8px 0 3px;font-size:20px">${SF.escapeHtml(freight ? freight.title : 'Freight record')}</h2>
            <p class="small muted" style="margin:0">${SF.escapeHtml(freight ? `${freight.pickupCity} → ${freight.deliveryCity}` : '')} · ${SF.escapeHtml(selected.id)} · ${SF.escapeHtml(SF.userName(selected.operatorId))}</p>
          </div>
          <div class="text-right">
            <span class="tiny muted">Estimated arrival</span>
            <b style="display:block;font-size:15px">${eta ? eta.label : '—'}</b>
            <div class="tiny muted">${eta ? SF.escapeHtml(eta.detail) : ''}</div>
          </div>
        </div>
        ${SF.Tracking.stagesBar(selected)}
        ${['cancelled', 'rejected'].includes(selected.status) ? `<div class="notice warning mt-16">${SF.icon('x-circle')}<div>This booking is <b>${SF.statusMeta(selected.status).label.toLowerCase()}</b>. ${selected.cancellationReason ? 'Reason: ' + SF.escapeHtml(selected.cancellationReason) : selected.rejectionReason ? 'Reason: ' + SF.escapeHtml(selected.rejectionReason) : ''}</div></div>` : ''}
      </section>

      <div class="grid-main">
        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>Route map</h3><p>Pickup, delivery and a simulated vehicle position</p></div>
              <span class="badge badge-outline" id="routeSourceBadge">${SF.icon('map')} Loading route…</span>
            </div>
            <div class="card-body" style="padding:12px">
              <div class="map-shell" style="position:relative">
                <div class="map-badge">${SF.icon('truck')} <span><b>Simulated position</b> — not live GPS</span></div>
                <div class="map-canvas" id="trackMap" role="img" aria-label="Map showing pickup, delivery and simulated vehicle position"></div>
                <div class="map-legend" aria-hidden="true">
                  <span><i style="background:#800020"></i> Pickup</span>
                  <span><i style="background:#16865C"></i> Delivery</span>
                  <span><i style="background:#4D0013"></i> Vehicle</span>
                </div>
              </div>
              <div class="route-info">
                <div class="ri"><span>Route distance</span><b>${route ? route.km + ' km' : '—'}</b></div>
                <div class="ri"><span>Distance basis</span><b style="font-size:11px">${route ? (route.verified ? 'Road reference' : 'Straight-line estimate') : '—'}</b></div>
                <div class="ri"><span>Vehicle position</span><b>${SF.Tracking.simulatedPosition(selected, freight || {}).progress}%</b></div>
                <div class="ri"><span>Tracking stage</span><b style="font-size:11px">${SF.escapeHtml(SF.statusMeta(selected.status).label)}</b></div>
              </div>
              <p class="inline-note mt-8">${SF.icon('info')} Route lines use the public OSRM routing service when reachable; otherwise a dashed straight-line estimate is shown. Vehicle movement is simulated for the platform.</p>
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Milestone timeline</h3><p>Stages are updated by the driver in order</p></div>
              <span class="badge badge-burgundy">${SF.Booking.progress(selected).percent}% complete</span>
            </div>
            <div class="card-body">
              ${SF.Tracking.timelineHtml(selected)}
            </div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Shipment details</h3><p>Booking and commercial summary</p></div></div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Booking ID', SF.escapeHtml(selected.id), 'mono')}
                ${SF.detailItem('Tracking ID', SF.escapeHtml(selected.trackingId), 'mono')}
                ${SF.detailItem('Match score', selected.score + '%')}
                ${SF.detailItem('Booked', SF.fmtDate(selected.createdAt))}
                ${SF.detailItem('Freight', freight ? SF.escapeHtml(freight.cargoType) : '—')}
                ${SF.detailItem('Weight', freight ? freight.weight + ' t' : '—')}
                ${SF.detailItem('Budget', freight ? SF.money(freight.budget) : '—')}
                ${SF.detailItem('Pickup date', freight ? SF.fmtDate(freight.pickupDate) : '—')}
              </div>
              ${freight && freight.instructions ? `<div class="info-panel mt-16"><h4>Handling instructions</h4><p class="small" style="margin:0">${SF.escapeHtml(freight.instructions)}</p></div>` : ''}
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Driver & vehicle</h3><p>Assigned by the driver</p></div></div>
            <div class="card-body">
              ${selected.driverName ? `
                <div class="flex items-center gap-12">
                  <span class="profile-av" style="width:46px;height:46px;border-radius:12px;font-size:15px">${SF.initials(selected.driverName)}</span>
                  <div><b class="small">${SF.escapeHtml(selected.driverName)}</b><div class="tiny muted">${SF.escapeHtml(selected.driverPhone || 'Phone not provided')}</div></div>
                  ${selected.driverPhone ? `<a class="icon-btn" href="tel:${SF.attr(String(selected.driverPhone).replace(/\s/g, ''))}" title="Call driver" aria-label="Call driver">${SF.icon('phone')}</a>` : ''}
                </div>` : `<div class="notice">${SF.icon('user-round')}<div>The driver has not assigned a driver yet. The shipment cannot advance beyond Vehicle Assigned until a driver is added.</div></div>`}
              <div class="divider"></div>
              <div class="detail-grid">
                ${SF.detailItem('Registration', vehicle ? SF.escapeHtml(vehicle.reg) : '—', 'mono')}
                ${SF.detailItem('Vehicle type', vehicle ? SF.escapeHtml(vehicle.type) : '—')}
                ${SF.detailItem('Capacity', vehicle ? vehicle.capacity + ' t' : '—')}
                ${SF.detailItem('Driver', operator ? SF.escapeHtml(operator.company) : '—')}
              </div>
              ${operator ? `<div class="flex gap-6 mt-12 flex-wrap">
                <a class="btn btn-secondary btn-sm" href="mailto:${SF.attr(operator.email)}">${SF.icon('mail')} Email</a>
                <a class="btn btn-secondary btn-sm" href="tel:${SF.attr(String(operator.phone).replace(/\s/g, ''))}">${SF.icon('phone')} Call</a>
              </div>` : ''}
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Actions</h3><p>Booking controls</p></div></div>
            <div class="card-body stack-sm">
              <a class="btn btn-secondary btn-block" href="${SF.basePath()}business/bookings.html">${SF.icon('clipboard-list')} Open booking history</a>
              ${freight ? `<a class="btn btn-secondary btn-block" href="${SF.basePath()}business/shipments.html?q=${encodeURIComponent(freight.id)}">${SF.icon('package')} View freight record</a>` : ''}
              ${cancellable ? `<button class="btn btn-outline-danger btn-block" id="trackCancel">${SF.icon('x-circle')} Cancel booking</button>` : `<p class="inline-note">${SF.icon('lock')} Shipments already picked up cannot be cancelled online.</p>`}
            </div>
          </section>
        </div>
      </div>

      
    `;

    setTimeout(() => {
      const select = document.getElementById('trackSelect');
      if (select) {
        select.addEventListener('change', () => {
          const url = new URL(location.href);
          url.searchParams.set('id', select.value);
          history.replaceState(null, '', url.pathname + url.search);
          api.render();
        });
      }

      document.getElementById('trackCancel')?.addEventListener('click', () => openCancel(selected, user, api));

      const map = SF.Maps.init('trackMap', { zoom: 7 });
      if (map && freight) {
        SF.Maps.drawShipment(map, freight, selected).then((res) => {
          const badge = document.getElementById('routeSourceBadge');
          if (!badge || !res || !res.route) return;
          badge.innerHTML = res.route.source === 'osrm'
            ? `${SF.icon('route')} OSRM road route`
            : `${SF.icon('route')} Straight-line estimate`;
          badge.className = 'badge ' + (res.route.source === 'osrm' ? 'badge-success' : 'badge-warning');
        }).catch(() => {
          const badge = document.getElementById('routeSourceBadge');
          if (badge) badge.innerHTML = `${SF.icon('map-off')} Map unavailable`;
        });
      }
    }, 0);

    return html;
  }

  function openCancel(booking, user, api) {
    const modal = SF.modal({
      title: `Cancel ${booking.id}?`,
      subtitle: `Tracking ID ${booking.trackingId}`,
      narrow: true,
      body: `<div class="notice warning">${SF.icon('alert-triangle')}<div>Cancellation is only possible before pickup. The driver will be notified. This cannot be undone in this installation.</div></div>
        <div class="field mt-16">
          <label class="label" for="cancelReason">Reason <span class="hint">optional</span></label>
          <textarea class="textarea" id="cancelReason" maxlength="140" placeholder="e.g. Customer changed the delivery schedule."></textarea>
        </div>`,
      footer: `<button class="btn btn-secondary" data-close>Keep booking</button><button class="btn btn-danger" data-confirm>${SF.icon('x-circle')} Cancel booking</button>`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-confirm]').addEventListener('click', () => {
      const reason = modal.el.querySelector('#cancelReason').value.trim();
      const res = SF.Booking.cancel(booking.id, user, reason || 'Cancelled by owner');
      modal.close();
      if (!res.ok) { SF.toast('Could not cancel', res.error, 'error'); return; }
      SF.toast('Booking cancelled', `${booking.id} was cancelled and the driver was notified.`, 'success');
      api.render();
    });
  }

  SF.Page.boot('business', render);
})(window.SF);
