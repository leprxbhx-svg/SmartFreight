/* ==========================================================================
   SmartFreight — operator: fleet management (vehicle CRUD)
   ========================================================================== */
(function (SF) {
  'use strict';

  const REG_RE = /^[A-Z]{2}\s?\d{2}\s?[A-Z]{1,3}\s?\d{4}$/;

  function fieldWrap(id, label, control, help) {
    return `<div class="field">
      <label class="label" for="${id}">${label}</label>
      ${control}
      <div class="field-error" role="alert"></div>
      ${help ? `<div class="help-text">${help}</div>` : ''}
    </div>`;
  }

  function openVehicleModal(existing, user, api) {
    const v = existing || null;
    const type = v ? v.type : 'Medium Truck';
    const modal = SF.modal({
      title: v ? `Edit ${v.reg}` : 'Add a vehicle',
      subtitle: v ? `${v.type} · ${v.capacity} t` : 'Register a vehicle in your fleet',
      wide: true,
      body: `<form id="vehicleForm" novalidate>
        <div class="field-row">
          ${fieldWrap('vReg', 'Registration number <span class="req">*</span>',
            `<input class="input" id="vReg" name="reg" type="text" maxlength="13" placeholder="TN 38 AB 4521" value="${SF.attr(v ? v.reg : '')}" data-validate="required" data-error="Enter the vehicle registration number." autocomplete="off">`,
            'Format: two letters, two digits, 1–3 letters, four digits. Example TN 38 AB 4521.')}
          ${fieldWrap('vType', 'Vehicle type <span class="req">*</span>',
            `<select class="select" id="vType" name="type" data-validate="required" data-error="Select a vehicle type.">
              ${SF.VEHICLE_TYPES.map((t) => `<option value="${t.name}" ${type === t.name ? 'selected' : ''}>${t.name} — up to ${t.capacity} t</option>`).join('')}
            </select>`)}
        </div>
        <div class="field-row">
          ${fieldWrap('vCapacity', 'Maximum capacity (tonnes) <span class="req">*</span>',
            `<input class="input" id="vCapacity" name="capacity" type="number" min="0.5" max="30" step="0.1" value="${v ? v.capacity : 12}" data-validate="required|positive|number" data-error="Enter a capacity greater than zero.">`,
            '<span id="capacityHint">Class limit is shown after choosing a type.</span>')}
          ${fieldWrap('vLocation', 'Base city <span class="req">*</span>',
            `<select class="select" id="vLocation" name="location" data-validate="required" data-error="Select the vehicle base city.">
              ${SF.cityNames.map((c) => `<option value="${c}" ${v && v.location === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>`)}
        </div>
        ${fieldWrap('vNotes', 'Vehicle notes <span class="hint">optional</span>',
          `<textarea class="textarea" id="vNotes" name="notes" maxlength="180" placeholder="Body type, GPS, loading equipment, restrictions…">${SF.escapeHtml(v ? v.notes || '' : '')}</textarea>`)}
        <label class="check mt-4">
          <input type="checkbox" id="vAvailable" name="available" ${!v || v.available ? 'checked' : ''}>
          <span>Available for new freight applications</span>
        </label>
        <div class="notice mt-16">${SF.icon('info')}<div>A vehicle below the cargo weight is never matched. Commitments to an active booking are protected — toggle availability only when the vehicle is free.</div></div>
      </form>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Cancel</button>
        <button type="button" class="btn" data-save>${SF.icon(v ? 'save' : 'plus')} ${v ? 'Save changes' : 'Add vehicle'}</button>`
    });

    const form = modal.el.querySelector('#vehicleForm');
    const typeEl = modal.el.querySelector('#vType');
    const capEl = modal.el.querySelector('#vCapacity');
    const hint = modal.el.querySelector('#capacityHint');

    const syncHint = () => {
      const max = SF.vehicleMaxCapacity(typeEl.value);
      hint.textContent = `${typeEl.value} class limit in this installation: ${max} t.`;
      capEl.max = String(max);
      if (Number(capEl.value) > max) capEl.value = String(max);
    };
    typeEl.addEventListener('change', syncHint);
    syncHint();

    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-save]').addEventListener('click', () => {
      const check = SF.validateForm(form, () => {
        const errors = {};
        const data = SF.formData(form);
        const reg = String(data.reg || '').trim().toUpperCase().replace(/\s+/g, ' ');
        if (reg && !REG_RE.test(reg)) errors.reg = 'Use an Indian-style registration such as TN 38 AB 4521.';
        const max = SF.vehicleMaxCapacity(data.type);
        if (Number(data.capacity) > max) errors.capacity = `${data.type} vehicles are capped at ${max} t in this installation.`;
        return errors;
      });
      if (!check.valid) { SF.toast('Check the vehicle details', 'Fix the highlighted fields.', 'error'); return; }

      const payload = Object.assign({}, check.data, { available: modal.el.querySelector('#vAvailable').checked });
      const res = v ? SF.Vehicles.update(v.id, payload, user) : SF.Vehicles.create(payload, user);
      if (!res.ok) { SF.toast(v ? 'Vehicle not updated' : 'Vehicle not added', res.error, 'error'); return; }
      modal.close();
      SF.toast(v ? 'Vehicle updated' : 'Vehicle added', `${res.vehicle.reg} · ${res.vehicle.type} · ${res.vehicle.capacity} t is now in your fleet.`, 'success');
      api.render();
    });
    setTimeout(() => modal.el.querySelector('#vReg')?.focus(), 60);
  }

  function render(user, api) {
    const vehicles = SF.Vehicles.forOperator(user.id);
    const counts = SF.Vehicles.countsFor(user.id);
    const bookings = SF.Store.where('bookings', (b) => b.operatorId === user.id);

    const html = `
      ${SF.pageHead({
        title: 'My vehicles',
        subtitle: 'Register every vehicle you operate. Capacity and availability directly drive the matching score.',
        icon: 'container',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}operator/available-freight.html">${SF.icon('package-search')} Available freight</a>
                  <button type="button" class="btn" id="addVehicleTop">${SF.icon('plus')} Add vehicle</button>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Fleet size', value: SF.num(counts.total), icon: 'container', foot: `${SF.icon('route')} ${SF.num(counts.capacity)} t combined capacity` }),
        SF.statCard({ label: 'Available now', value: SF.num(counts.available), icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('pause-circle')} ${counts.total - counts.available} unavailable` }),
        SF.statCard({ label: 'Active trips', value: SF.num(counts.activeBookings), icon: 'truck', tone: 'blue', foot: `${SF.icon('clipboard-list')} Confirmed to in transit` }),
        SF.statCard({ label: 'Completed deliveries', value: SF.num(counts.completed), icon: 'check-check', tone: 'amber', foot: `${SF.icon('database')} Includes historical records` })
      ])}

      <section class="card mt-16">
        <div class="toolbar">
          <label class="search-box" aria-label="Search vehicles">
            ${SF.icon('search')}
            <input type="search" id="vehicleSearch" placeholder="Search registration, type or city…" autocomplete="off">
          </label>
          <select class="select" id="vehicleTypeFilter" aria-label="Filter by vehicle type">
            <option value="">All vehicle types</option>
            ${SF.vehicleTypeNames.map((t) => `<option value="${t}">${t}</option>`).join('')}
          </select>
          <select class="select" id="vehicleAvailFilter" aria-label="Filter by availability">
            <option value="">All availability</option>
            <option value="available">Available</option>
            <option value="unavailable">Unavailable</option>
          </select>
          <div class="spacer"></div>
          <button type="button" class="btn btn-secondary btn-sm" id="addVehicleToolbar">${SF.icon('plus')} Add vehicle</button>
          <span class="filter-count" id="vehicleCount"></span>
        </div>
        <div class="card-body" style="padding:16px">
          <div class="grid-3-1" id="vehicleGrid">
            ${vehicles.length ? vehicles.map((v) => {
              const active = SF.Store.activeBookingFor(v.id);
              const trips = bookings.filter((b) => b.vehicleId === v.id && b.status === 'delivered').length;
              return `<article class="vehicle-card" data-vehicle="${SF.attr(v.id)}" data-type="${SF.attr(v.type)}" data-available="${v.available ? 'available' : 'unavailable'}" data-search="${SF.attr([v.reg, v.type, v.location, v.notes || ''].join(' ').toLowerCase())}">
                <div class="vc-top">
                  <span class="vc-icon">${SF.icon(v.type === 'Container Truck' || v.type === 'Heavy Truck' ? 'container' : 'truck')}</span>
                  <div style="flex:1;min-width:0">
                    <b class="mono">${SF.escapeHtml(v.reg)}</b>
                    <span>${SF.escapeHtml(v.type)} · based in ${SF.escapeHtml(v.location)}</span>
                  </div>
                  <span class="badge ${v.available ? 'badge-success' : 'badge-outline'}">${v.available ? 'Available' : 'Unavailable'}</span>
                </div>
                <div class="vc-meta">
                  <div><span>Capacity</span><b>${v.capacity} t</b></div>
                  <div><span>Delivered trips</span><b>${trips}</b></div>
                  <div><span>Vehicle ID</span><b class="mono">${SF.escapeHtml(v.id)}</b></div>
                  <div><span>Added</span><b>${SF.fmtDate(v.createdAt)}</b></div>
                </div>
                ${active ? `<div class="notice" style="margin:0;padding:8px 10px;font-size:11px">${SF.icon('clock')}<div>Committed to <b>${SF.escapeHtml(active.id)}</b> · ${SF.escapeHtml(SF.statusMeta(active.status).label)}</div></div>` : ''}
                ${v.notes ? `<p class="tiny muted" style="margin:0;line-height:1.5">${SF.escapeHtml(v.notes)}</p>` : ''}
                <div class="vc-foot">
                  <div class="flex gap-4 flex-wrap">
                    <button type="button" class="btn btn-secondary btn-sm" data-act="edit" data-id="${SF.attr(v.id)}">${SF.icon('pencil')} Edit</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-act="toggle" data-id="${SF.attr(v.id)}" ${active && v.available ? 'disabled title="Vehicle is committed to an active booking"' : ''}>${SF.icon(v.available ? 'pause-circle' : 'play-circle')} ${v.available ? 'Set unavailable' : 'Set available'}</button>
                  </div>
                  <button type="button" class="btn btn-outline-danger btn-sm" data-act="delete" data-id="${SF.attr(v.id)}" aria-label="Remove ${SF.attr(v.reg)}">${SF.icon('trash-2')}</button>
                </div>
              </article>`;
            }).join('') : `<div style="grid-column:1 / -1">${SF.emptyState({
              icon: 'container', title: 'No vehicles registered',
              text: 'Add your first truck, mini-truck or container vehicle. Capacity determines which freight you can carry.',
              action: `<button type="button" class="btn mt-8" id="addVehicleEmpty">${SF.icon('plus')} Add your first vehicle</button>`
            })}</div>`}
          </div>
          <div id="vehicleEmptyFilter" hidden>${SF.emptyState({
            icon: 'search-x', title: 'No vehicles match those filters',
            text: 'Clear the search or filters to see the whole fleet.',
            action: `<button type="button" class="btn btn-secondary btn-sm mt-8" id="clearVehicleFilters">Clear filters</button>`
          })}</div>
        </div>
      </section>

      
    `;

    setTimeout(() => {
      const grid = document.getElementById('vehicleGrid');
      if (!grid) return;
      const search = document.getElementById('vehicleSearch');
      const typeFilter = document.getElementById('vehicleTypeFilter');
      const availFilter = document.getElementById('vehicleAvailFilter');
      const countEl = document.getElementById('vehicleCount');
      const emptyFilter = document.getElementById('vehicleEmptyFilter');

      const cards = () => SF.$$('[data-vehicle]', grid);
      const applyFilters = () => {
        const term = (search.value || '').trim().toLowerCase();
        let shown = 0;
        cards().forEach((card) => {
          const okSearch = !term || (card.getAttribute('data-search') || '').includes(term);
          const okType = !typeFilter.value || card.getAttribute('data-type') === typeFilter.value;
          const okAvail = !availFilter.value || card.getAttribute('data-available') === availFilter.value;
          const show = okSearch && okType && okAvail;
          card.hidden = !show;
          if (show) shown += 1;
        });
        const total = cards().length;
        countEl.textContent = `${shown} of ${total} vehicle${total === 1 ? '' : 's'}`;
        emptyFilter.hidden = !(total && shown === 0);
      };

      search.addEventListener('input', SF.debounce(applyFilters, 160));
      typeFilter.addEventListener('change', applyFilters);
      availFilter.addEventListener('change', applyFilters);

      document.getElementById('clearVehicleFilters')?.addEventListener('click', () => {
        search.value = '';
        typeFilter.value = '';
        availFilter.value = '';
        applyFilters();
      });

      const add = () => openVehicleModal(null, user, api);
      document.getElementById('addVehicleTop')?.addEventListener('click', add);
      document.getElementById('addVehicleToolbar')?.addEventListener('click', add);
      document.getElementById('addVehicleEmpty')?.addEventListener('click', add);

      grid.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const v = SF.Store.find('vehicles', btn.getAttribute('data-id'));
        if (!v) return;
        const act = btn.getAttribute('data-act');
        if (act === 'edit') openVehicleModal(v, user, api);
        if (act === 'toggle') {
          const res = SF.Vehicles.toggleAvailability(v.id, user);
          if (!res.ok) { SF.toast('Availability unchanged', res.error, 'error'); return; }
          SF.toast('Fleet updated', `${v.reg} is now ${res.vehicle.available ? 'available' : 'unavailable'}.`, 'success');
          api.render();
        }
        if (act === 'delete') {
          const ok = await SF.confirm({
            title: `Remove ${v.reg}?`,
            message: `This removes ${v.reg} (${v.type}, ${v.capacity} t) from your fleet. Historical bookings keep their record but will show the vehicle as removed.`,
            confirmText: 'Remove vehicle', danger: true, icon: 'trash-2',
            note: 'Vehicles linked to an active booking cannot be removed.'
          });
          if (!ok) return;
          const res = SF.Vehicles.remove(v.id, user);
          if (!res.ok) { SF.toast('Vehicle not removed', res.error, 'error'); return; }
          SF.toast('Vehicle removed', `${v.reg} was removed from your fleet.`, 'success');
          api.render();
        }
      });

      applyFilters();
      const q = SF.param('q');
      if (q) { search.value = q; applyFilters(); }
    }, 0);

    return html;
  }

  SF.Page.boot('operator', render);
})(window.SF);
