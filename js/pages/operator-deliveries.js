/* ==========================================================================
   SmartFreight — operator: delivery management (driver + stage progression)
   ========================================================================== */
(function (SF) {
  'use strict';

  function openDriver(b, user, api) {
    const vehicle = SF.Store.find('vehicles', b.vehicleId);
    const modal = SF.modal({
      title: b.driverName ? `Update driver for ${b.id}` : `Assign a driver to ${b.id}`,
      subtitle: `${b.trackingId} · ${vehicle ? vehicle.reg + ' · ' + vehicle.type : 'Vehicle'}`,
      narrow: true,
      body: `<form id="driverForm" novalidate>
        <div class="field">
          <label class="label" for="driverName">Driver name <span class="req">*</span></label>
          <input class="input" id="driverName" name="driverName" type="text" maxlength="60" value="${SF.attr(b.driverName || '')}" data-validate="required|min:2" data-error="Enter the driver’s full name." autocomplete="off">
          <div class="field-error" role="alert"></div>
        </div>
        <div class="field">
          <label class="label" for="driverPhone">Driver phone <span class="req">*</span></label>
          <input class="input" id="driverPhone" name="driverPhone" type="tel" maxlength="20" value="${SF.attr(b.driverPhone || '')}" data-validate="required|phone" data-error="Enter a phone number with at least 8 digits." autocomplete="off">
          <div class="field-error" role="alert"></div>
        </div>
        <div class="notice">${SF.icon('info')}<div>Assigning a driver moves the booking to <b>Vehicle Assigned</b>. The owner is notified and can follow the same milestones.</div></div>
      </form>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Cancel</button>
        <button type="button" class="btn" data-save>${SF.icon('user-check')} ${b.driverName ? 'Save driver' : 'Assign driver'}</button>`
    });

    const form = modal.el.querySelector('#driverForm');
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-save]').addEventListener('click', () => {
      const check = SF.validateForm(form);
      if (!check.valid) { SF.toast('Check the driver details', 'Name and phone are required.', 'error'); return; }
      const res = SF.Booking.assignDriver(b.id, { name: check.data.driverName, phone: check.data.driverPhone });
      if (!res.ok) { SF.toast('Driver not assigned', res.error, 'error'); return; }
      modal.close();
      SF.toast('Driver assigned', `${res.booking.driverName} is now handling ${res.booking.trackingId}.`, 'success');
      api.render();
    });
    setTimeout(() => modal.el.querySelector('#driverName')?.focus(), 60);
  }

  function openAdvance(b, user, api) {
    const next = SF.Booking.nextStage(b.status);
    if (!next) {
      SF.toast('No next stage', b.status === 'delivered' ? 'This shipment is already delivered.' : 'This booking cannot be advanced.', 'info');
      return;
    }
    const nextLabel = SF.statusMeta(next).label;
    const copy = {
      picked_up: { title: 'Confirm cargo pickup', note: 'Pickup note', placeholder: 'e.g. 24 bales loaded, seal intact, receiver copy signed.' },
      in_transit: { title: 'Start the journey', note: 'Departure note', placeholder: 'e.g. Departed Coimbatore depot at 06:40.' },
      delivered: { title: 'Confirm delivery', note: 'Proof of delivery note', placeholder: 'e.g. Delivered to warehouse gate 2; POD signed by store manager.' }
    }[next] || { title: 'Advance shipment', note: 'Note', placeholder: 'Optional milestone note…' };

    const modal = SF.modal({
      title: copy.title,
      subtitle: `${b.id} · ${SF.statusMeta(b.status).label} → ${nextLabel}`,
      narrow: true,
      body: `<div class="track-stages" style="margin-bottom:16px">
          ${SF.Tracking.stagesBar(b)}
        </div>
        <div class="notice">${SF.icon('arrow-right')}<div>Stages must be completed in order. This will move <b>${SF.escapeHtml(b.trackingId)}</b> to <b>${SF.escapeHtml(nextLabel)}</b> and notify the owner.</div></div>
        <div class="field mt-16">
          <label class="label" for="stageNote">${copy.note} <span class="hint">optional</span></label>
          <textarea class="textarea" id="stageNote" maxlength="180" placeholder="${SF.attr(copy.placeholder)}"></textarea>
        </div>
        ${next === 'delivered' ? `<div class="notice warning">${SF.icon('alert-triangle')}<div>Delivery is final in this installation. After delivery, return-load suggestions will be offered for your next trip.</div></div>` : ''}`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Not yet</button>
        <button type="button" class="btn" data-confirm>${SF.icon(next === 'delivered' ? 'check-circle-2' : 'navigation')} Mark ${SF.escapeHtml(nextLabel)}</button>`
    });

    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-confirm]').addEventListener('click', () => {
      const note = modal.el.querySelector('#stageNote').value.trim();
      const res = SF.Booking.advance(b.id, next, note, user);
      if (!res.ok) { SF.toast('Stage not updated', res.error, 'error'); return; }
      modal.close();
      SF.toast('Delivery updated', `${b.trackingId} is now “${SF.statusMeta(res.stage).label}”.`, 'success');
      api.render();
    });
  }

  function tripRow(b, selected, user) {
    const f = SF.Store.find('freights', b.freightId);
    const v = SF.Store.find('vehicles', b.vehicleId);
    const isActive = SF.Booking.ACTIVE.includes(b.status);
    return `<div class="list-row" data-select="${SF.attr(b.id)}" role="button" tabindex="0"
      style="cursor:pointer;${selected ? 'background:var(--burgundy-tint);border-radius:10px;padding-left:8px;padding-right:8px' : ''}">
      <span class="lr-icon" style="background:${isActive ? 'var(--burgundy-tint)' : 'var(--success-soft)'};color:${isActive ? 'var(--burgundy)' : 'var(--success)'}">${SF.icon(isActive ? 'truck' : 'check-circle-2')}</span>
      <div class="lr-main">
        <b>${SF.escapeHtml(f ? f.pickupCity + ' → ' + f.deliveryCity : b.trackingId)}</b>
        <span>${SF.escapeHtml(b.id)} · ${SF.escapeHtml(v ? v.reg : 'Vehicle removed')} · ${SF.escapeHtml(b.driverName || 'Driver not assigned')}</span>
        <div style="margin-top:6px">${SF.progress(SF.Booking.progress(b).percent)}</div>
      </div>
      <div class="lr-right">${SF.statusBadge(b.status)}<div class="tiny muted mt-4">${SF.fmtDate(b.createdAt)}</div></div>
    </div>`;
  }

  function actionPanel(b, user, api) {
    const next = SF.Booking.nextStage(b.status);
    const driverCard = `<div class="setting-row" style="align-items:center">
      <div class="flex gap-10 items-start">
        <span class="lr-icon" style="background:var(--burgundy-tint);color:var(--burgundy);width:34px;height:34px">${SF.icon('user-round')}</span>
        <div>
          <p class="sr-title">${SF.escapeHtml(b.driverName || 'No driver assigned')}</p>
          <p class="sr-desc">${b.driverPhone ? SF.escapeHtml(b.driverPhone) : 'Assign a driver before advancing the shipment.'}</p>
        </div>
      </div>
      ${['confirmed', 'vehicle_assigned'].includes(b.status) ? `<button type="button" class="btn btn-secondary btn-sm" data-driver="${SF.attr(b.id)}">${SF.icon('user-check')} ${b.driverName ? 'Change' : 'Assign'}</button>` : ''}
    </div>`;

    let nextBlock = '';
    if (b.status === 'delivered') {
      nextBlock = `<div class="notice" style="margin:0">${SF.icon('check-circle-2')}<div><b>Delivery complete.</b> ${SF.escapeHtml(SF.fmtDateTime(b.deliveredAt || b.updatedAt || b.createdAt))} · proof of delivery recorded in this installation.</div></div>
        <a class="btn btn-secondary btn-block mt-12" href="${SF.basePath()}operator/available-freight.html?return=1">${SF.icon('repeat')} Find a return load</a>`;
    } else if (b.status === 'confirmed') {
      nextBlock = `<div class="notice warning" style="margin:0">${SF.icon('user-check')}<div><b>Assign the driver</b> to confirm the vehicle and unlock pickup.${b.driverName ? ' The current driver is already recorded — confirm or change it.' : ''}</div></div>
        <button type="button" class="btn btn-block mt-12" data-driver="${SF.attr(b.id)}">${SF.icon('user-check')} ${b.driverName ? 'Confirm driver & vehicle' : 'Assign driver'}</button>`;
    } else if (next) {
      nextBlock = `<div class="notice" style="margin:0">${SF.icon('arrow-right')}<div>Next stage: <b>${SF.escapeHtml(SF.statusMeta(next).label)}</b>. ${b.status === 'in_transit' ? 'Confirm only after the receiver has accepted the cargo.' : 'Update this when the milestone actually happens.'}</div></div>
        <button type="button" class="btn btn-block mt-12" data-advance="${SF.attr(b.id)}">${SF.icon(next === 'delivered' ? 'check-circle-2' : 'navigation')} Mark ${SF.escapeHtml(SF.statusMeta(next).label)}</button>`;
    }

    return `<section class="card">
      <div class="card-head"><div><h3>Delivery controls</h3><p>Driver assignment and ordered stage updates</p></div><span class="badge badge-outline">${SF.icon('flask-conical')} Simulated</span></div>
      <div class="card-body">
        ${driverCard}
        <div class="divider"></div>
        ${nextBlock}
        <p class="inline-note mt-12">${SF.icon('info')} Vehicle movement on the map is a simulation, not live GPS or telematics.</p>
      </div>
    </section>`;
  }

  function render(user, api) {
    const all = SF.Booking.forOperator(user.id);
    const active = all.filter((b) => SF.Booking.ACTIVE.includes(b.status))
      .sort((a, b) => SF.stageIndex(b.status) - SF.stageIndex(a.status));
    const delivered = all.filter((b) => b.status === 'delivered')
      .sort((a, b) => new Date(b.deliveredAt || b.updatedAt || b.createdAt) - new Date(a.deliveredAt || a.updatedAt || a.createdAt));
    const needsDriver = active.filter((b) => b.status === 'confirmed');
    const inTransit = active.filter((b) => b.status === 'in_transit');
    const requestedId = SF.param('q');
    const selected = all.find((b) => b.id === requestedId && (SF.Booking.ACTIVE.includes(b.status) || b.status === 'delivered'))
      || active[0] || delivered[0] || null;
    const freight = selected ? SF.Store.find('freights', selected.freightId) : null;
    const vehicle = selected ? SF.Store.find('vehicles', selected.vehicleId) : null;
    const business = selected ? SF.Store.find('users', selected.businessId) : null;

    const listRows = active.concat(delivered.slice(0, 4));
    const html = `
      ${SF.pageHead({
        title: 'Delivery management',
        subtitle: 'Assign drivers and move each confirmed shipment through pickup, transit and delivery in the correct order.',
        icon: 'route',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}operator/bookings.html?tab=tab-active">${SF.icon('clipboard-list')} Active bookings</a>
                  <a class="btn btn-secondary" href="${SF.basePath()}operator/available-freight.html?return=1">${SF.icon('repeat')} Return loads</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Active trips', value: SF.num(active.length), icon: 'truck', tone: 'blue', foot: `${SF.icon('route')} Confirmed to in transit` }),
        SF.statCard({ label: 'Awaiting driver', value: SF.num(needsDriver.length), icon: 'user-check', tone: 'amber', feature: needsDriver.length > 0, foot: needsDriver.length ? `${SF.icon('bell')} Assign to start delivery` : `${SF.icon('check')} All active trips have drivers` }),
        SF.statCard({ label: 'In transit', value: SF.num(inTransit.length), icon: 'navigation', tone: 'amber', foot: `${SF.icon('map-pin')} Simulated map positions` }),
        SF.statCard({ label: 'Delivered trips', value: SF.num(delivered.length), icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('history')} Including historical records` })
      ])}

      ${needsDriver.length ? `<div class="alert-bar">${SF.icon('user-check')}<div><b>${needsDriver.length} confirmed booking${needsDriver.length === 1 ? '' : 's'} need${needsDriver.length === 1 ? 's' : ''} a driver.</b> Assign a driver to move the shipment to Vehicle Assigned. <a href="${SF.basePath()}operator/deliveries.html?q=${encodeURIComponent(needsDriver[0].id)}">Open ${SF.escapeHtml(needsDriver[0].id)}</a></div></div>` : ''}

      ${listRows.length ? `<section class="card mt-16">
        <div class="card-head">
          <div><h3>Your delivery queue</h3><p>Active trips first, then recently delivered records</p></div>
          <span class="badge badge-outline">${listRows.length} record${listRows.length === 1 ? '' : 's'}</span>
        </div>
        <div class="card-body" style="padding-top:6px;padding-bottom:10px" id="deliveryList">
          ${listRows.map((b) => tripRow(b, selected && selected.id === b.id, user)).join('')}
        </div>
      </section>` : SF.Page.emptyCard({
        icon: 'route', title: 'No deliveries to manage yet',
        text: 'Once an owner confirms one of your applications, the trip appears here so you can assign a driver and update milestones.',
        action: `<a class="btn btn-secondary btn-sm mt-8" href="${SF.basePath()}operator/bookings.html">Review applications</a>`
      })}

      ${selected ? `<div class="grid-main mt-16">
        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>${SF.escapeHtml(selected.id)} · ${SF.escapeHtml(selected.trackingId)}</h3><p>${freight ? SF.escapeHtml(freight.title) : 'Freight record'}</p></div>
              ${SF.statusBadge(selected.status)}
            </div>
            <div class="card-body">
              ${freight ? SF.Page.routeBlock(freight, { addresses: true }) : ''}
              <div class="detail-grid three mt-16">
                ${SF.detailItem('Owner', SF.escapeHtml(business ? business.company : '—'))}
                ${SF.detailItem('Owner phone', SF.escapeHtml(business ? business.phone : '—'))}
                ${SF.detailItem('Vehicle', SF.escapeHtml(vehicle ? vehicle.reg + ' · ' + vehicle.type : 'Removed'), 'mono')}
                ${SF.detailItem('Driver', SF.escapeHtml(selected.driverName || 'Not assigned'))}
                ${SF.detailItem('Driver phone', SF.escapeHtml(selected.driverPhone || '—'))}
                ${SF.detailItem('Freight value', freight ? SF.money(freight.budget) : '—')}
                ${SF.detailItem('Cargo', freight ? SF.escapeHtml(freight.cargoType) : '—')}
                ${SF.detailItem('Weight', freight ? freight.weight + ' t' : '—')}
                ${SF.detailItem('Deadline', freight ? SF.fmtDate(freight.deadline) : '—')}
              </div>
              <div class="mt-16">${SF.Tracking.stagesBar(selected)}</div>
              ${selected.notes ? `<div class="info-panel mt-16"><h4>Booking note</h4><p class="small" style="margin:0">${SF.escapeHtml(selected.notes)}</p></div>` : ''}
              ${freight && freight.instructions ? `<div class="info-panel mt-12"><h4>Handling instructions</h4><p class="small" style="margin:0">${SF.escapeHtml(freight.instructions)}</p></div>` : ''}
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Milestone timeline</h3><p>Only recorded stages are shown as complete</p></div></div>
            <div class="card-body">${SF.Tracking.timelineHtml(selected)}</div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>Route map</h3><p>Pickup, delivery and simulated vehicle position</p></div>
              <span class="badge badge-warning">${SF.icon('flask-conical')} Not live GPS</span>
            </div>
            <div class="card-body" style="padding:12px">
              <div class="map-shell" style="position:relative">
                <div class="map-badge">${SF.icon('truck')} <span>Simulated position — <b>not live GPS</b></span></div>
                <div class="map-canvas small" id="deliveryMap" role="img" aria-label="Simulated route map for the selected delivery"></div>
              </div>
              <p class="inline-note mt-8">${SF.icon('info')} Distances use the platform reference or a labelled estimate. The vehicle marker interpolates between city centres.</p>
            </div>
          </section>

          ${actionPanel(selected, user, api)}
        </div>
      </div>` : ''}

      
    `;

    setTimeout(() => {
      const list = document.getElementById('deliveryList');
      if (list) {
        const choose = (el) => {
          const id = el.getAttribute('data-select');
          if (!id) return;
          const url = new URL(location.href);
          url.searchParams.set('q', id);
          history.replaceState(null, '', url.pathname + url.search + url.hash);
          api.render();
        };
        list.addEventListener('click', (e) => {
          const row = e.target.closest('[data-select]');
          if (row) choose(row);
        });
        list.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          const row = e.target.closest('[data-select]');
          if (!row) return;
          e.preventDefault();
          choose(row);
        });
      }

      SF.$$('[data-driver]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const b = SF.Store.find('bookings', btn.getAttribute('data-driver'));
          if (b) openDriver(b, user, api);
        });
      });
      SF.$$('[data-advance]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const b = SF.Store.find('bookings', btn.getAttribute('data-advance'));
          if (b) openAdvance(b, user, api);
        });
      });

      if (!selected || !freight) return;
      const mapEl = document.getElementById('deliveryMap');
      if (!mapEl) return;
      const map = SF.Maps.init(mapEl, { zoom: 7 });
      if (!map) return;
      SF.Maps.drawShipment(map, freight, selected);
    }, 30);

    return html;
  }

  SF.Page.boot('operator', render);
})(window.SF);
