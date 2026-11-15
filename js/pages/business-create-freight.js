/* ==========================================================================
   SmartFreight — business: create freight request
   ========================================================================== */
(function (SF) {
  'use strict';

  function field(id, label, control, opts) {
    const o = opts || {};
    return `<div class="field">
      <label class="label" for="${id}">${label}${o.optional ? ' <span class="hint">optional</span>' : ' <span class="req">*</span>'}</label>
      ${control}
      <div class="field-error" role="alert"></div>
      ${o.help ? `<div class="help-text">${o.help}</div>` : ''}
    </div>`;
  }

  function render(user) {
    const tomorrow = SF.toISODate(SF.addDays(new Date(), 1));
    const deadline = SF.toISODate(SF.addDays(new Date(), 3));
    const html = `
      ${SF.pageHead({
        title: 'Create a freight request',
        subtitle: 'Describe the consignment, route and schedule. SmartFreight will score every registered vehicle against it.',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}business/shipments.html">${SF.icon('package')} My shipments</a>
                  <a class="btn btn-secondary" href="${SF.basePath()}business/matching.html">${SF.icon('sparkles')} View matching</a>`
      })}

      <div class="grid-main">
        <form class="card" id="freightForm" novalidate>
          <div class="card-head">
            <div><h3>Freight details</h3><p>Fields marked <span class="req">*</span> are required. Values are stored only on this computer.</p></div>
            <span class="badge badge-outline">${SF.icon('flask-conical')} Freight request</span>
          </div>
          <div class="card-body">
            ${field('title', 'Freight title',
              `<input class="input" id="title" name="title" type="text" maxlength="80" placeholder="e.g. Cotton yarn bales to Chennai hub" data-validate="required|min:4|max:80" data-error="Give this freight a clear title (4–80 characters).">`,
              { help: 'Visible to drivers in their available freight list.' })}

            <div class="field-row">
              ${field('cargoType', 'Cargo type',
                `<select class="select" id="cargoType" name="cargoType" data-validate="required" data-error="Select the cargo type.">${SF.Freight.cargoOptions()}</select>`)}
              ${field('weight', 'Weight (tonnes)',
                `<input class="input" id="weight" name="weight" type="number" min="0.1" step="0.1" placeholder="e.g. 8.5" data-validate="required|positive|number" data-error="Enter the consignment weight in tonnes.">`)}
            </div>

            <div class="field-row">
              ${field('pickupCity', 'Pickup city',
                `<select class="select" id="pickupCity" name="pickupCity" data-validate="required" data-error="Select the pickup city.">${SF.Freight.cityOptions()}</select>`)}
              ${field('deliveryCity', 'Delivery city',
                `<select class="select" id="deliveryCity" name="deliveryCity" data-validate="required" data-error="Select the delivery city.">${SF.Freight.cityOptions()}</select>`)}
            </div>

            <div class="field-row">
              ${field('pickupDate', 'Pickup date',
                `<input class="input" id="pickupDate" name="pickupDate" type="date" value="${tomorrow}" min="${SF.toISODate(new Date())}" data-validate="required|date|future" data-error="Pick a pickup date today or later.">`)}
              ${field('deadline', 'Delivery deadline',
                `<input class="input" id="deadline" name="deadline" type="date" value="${deadline}" min="${tomorrow}" data-validate="required|date" data-error="Pick a valid delivery deadline.">`)}
            </div>

            <div class="field-row">
              ${field('vehicleType', 'Vehicle type required',
                `<select class="select" id="vehicleType" name="vehicleType" data-validate="required" data-error="Select the vehicle type you need.">${SF.Freight.vehicleTypeOptions()}</select>`,
                { help: 'Vehicles below the cargo weight are never matched.' })}
              ${field('budget', 'Budget (₹)',
                `<input class="input" id="budget" name="budget" type="number" min="1" step="100" placeholder="e.g. 42000" data-validate="required|positive|number" data-error="Enter a budget greater than zero.">`)}
            </div>

            <div class="field-row">
              ${field('pickupAddress', 'Pickup address',
                `<input class="input" id="pickupAddress" name="pickupAddress" type="text" maxlength="120" placeholder="Industrial estate, gate, city" data-validate="max:120">`,
                { optional: true })}
              ${field('deliveryAddress', 'Delivery address',
                `<input class="input" id="deliveryAddress" name="deliveryAddress" type="text" maxlength="120" placeholder="Warehouse, dock, city" data-validate="max:120">`,
                { optional: true })}
            </div>

            ${field('instructions', 'Handling instructions',
              `<textarea class="textarea" id="instructions" name="instructions" maxlength="300" placeholder="Loading hours, stacking limits, documentation, fragile cargo…" data-validate="max:300"></textarea>`,
              { optional: true, help: 'Shared with the driver after you confirm a booking.' })}

            <div id="formAlert" hidden></div>

            <div class="form-actions">
              <button type="reset" class="btn btn-secondary" id="resetBtn">Reset form</button>
              <button type="submit" class="btn" id="createBtn">${SF.icon('package-plus')} <span class="btn-label">Post freight request</span></button>
            </div>
          </div>
        </form>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Live route estimate</h3><p>Updates as you choose cities</p></div></div>
            <div class="card-body" id="routeEstimate">
              <p class="small muted">Choose a pickup and delivery city to see the reference distance.</p>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>How the match score works</h3><p>100 weighted points per vehicle</p></div></div>
            <div class="card-body stack-sm">
              ${[
                ['Capacity fit', '35 points', 'A vehicle below the cargo weight is never recommended.'],
                ['Vehicle type', '25 points', 'Exact body type scores highest; same class scores partially.'],
                ['Route proximity', '20 points', 'Closer vehicle base to the pickup city scores higher.'],
                ['Availability', '20 points', 'Unavailable or already-committed vehicles are capped.']
              ].map(([t, p, d]) => `<div class="flex gap-10 items-start">
                <span class="badge badge-burgundy" style="min-width:64px;justify-content:center">${p}</span>
                <div><b class="small">${t}</b><div class="tiny muted" style="line-height:1.5">${d}</div></div>
              </div>`).join('')}
              <div class="notice mt-8">${SF.icon('info')}<div><b>Categories:</b> Excellent 85–100 · Good 70–84 · Possible 50–69 · Not suitable below 50 or availability blocked.</div></div>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>What happens next</h3><p>Simple booking workflow</p></div></div>
            <div class="card-body">
              <div class="activity-list">
                ${[
                  ['send', 'Drivers are notified', 'Strong matches receive an in-app notification with your freight ID.'],
                  ['clipboard-list', 'Applications arrive', 'Drivers apply with a specific vehicle. You review the score and driver note.'],
                  ['check-circle-2', 'You confirm one driver', 'Other applications are declined automatically and the freight becomes booked.'],
                  ['navigation', 'Track milestones', 'The driver assigns a driver, then moves the shipment through each stage.']
                ].map(([icon, t, d]) => `<div class="activity-item"><span class="ai-icon">${SF.icon(icon)}</span><div class="ai-body"><p><b>${t}</b></p><span>${d}</span></div></div>`).join('')}
              </div>
            </div>
          </section>
        </div>
      </div>

      
    `;

    /* ----------------------------- Bindings ----------------------------- */
    setTimeout(() => {
      const form = document.getElementById('freightForm');
      if (!form) return;

      const pickup = form.querySelector('#pickupCity');
      const delivery = form.querySelector('#deliveryCity');
      const weight = form.querySelector('#weight');
      const budget = form.querySelector('#budget');
      const type = form.querySelector('#vehicleType');
      const estimate = document.getElementById('routeEstimate');

      const updateEstimate = () => {
        if (!pickup.value || !delivery.value) {
          estimate.innerHTML = '<p class="small muted">Choose a pickup and delivery city to see the reference distance.</p>';
          return;
        }
        if (pickup.value === delivery.value) {
          estimate.innerHTML = `<div class="notice warning">${SF.icon('alert-triangle')}<div>Pickup and delivery city are the same. Choose two different cities for a meaningful match.</div></div>`;
          return;
        }
        const route = SF.routeInfo(pickup.value, delivery.value);
        const tonnes = Number(weight.value) || 0;
        const budgetValue = Number(budget.value) || 0;
        const perKm = route.km ? Math.round(budgetValue / route.km) : 0;
        const fuel = Math.round(route.km * SF.Analytics.ASSUMPTIONS.fuelLitresPerKm);
        const maxT = SF.vehicleMaxCapacity(type.value);
        const capacityWarn = tonnes && type.value && tonnes > maxT;
        estimate.innerHTML = `
          <div class="freight-route">
            <div class="route-dots" aria-hidden="true"><span class="rd"></span><span class="rd-line"></span><span class="rd end"></span></div>
            <div class="route-labels">
              <div>${SF.escapeHtml(pickup.value)}<small>Pickup city</small></div>
              <div class="dest">${SF.escapeHtml(delivery.value)}<small>Delivery city</small></div>
            </div>
          </div>
          <div class="route-info">
            <div class="ri"><span>Distance</span><b>${route.km} km</b></div>
            <div class="ri"><span>Basis</span><b style="font-size:11px">${route.verified ? 'Road reference' : 'Straight-line ×1.22'}</b></div>
            <div class="ri"><span>Fuel estimate</span><b>${fuel} L</b></div>
            <div class="ri"><span>Budget / km</span><b>${perKm ? SF.money(perKm) : '—'}</b></div>
          </div>
          <p class="inline-note mt-8">${SF.icon('info')} Fuel uses the stated assumption of ${SF.Analytics.ASSUMPTIONS.fuelLitresPerKm} L/km — not a quote.</p>
          ${capacityWarn ? `<div class="notice warning mt-12">${SF.icon('alert-triangle')}<div>${SF.escapeHtml(type.value)} is capped at ${maxT} t in this installation, below your ${tonnes} t cargo. Matching will not recommend these vehicles.</div></div>` : ''}
          ${route.verified ? '' : `<div class="notice warning mt-12">${SF.icon('route')}<div>${SF.escapeHtml(route.label)}</div></div>`}
        `;
        SF.icons();
      };

      [pickup, delivery, weight, budget, type].forEach((el) => el.addEventListener('change', updateEstimate));
      weight.addEventListener('input', SF.debounce(updateEstimate, 300));
      budget.addEventListener('input', SF.debounce(updateEstimate, 300));

      const syncDeadline = () => {
        const p = form.querySelector('#pickupDate');
        const d = form.querySelector('#deadline');
        if (p.value && d.value && d.value < p.value) d.value = p.value;
        d.min = p.value || SF.toISODate(new Date());
        updateEstimate();
      };
      form.querySelector('#pickupDate').addEventListener('change', syncDeadline);
      form.querySelector('#deadline').addEventListener('change', updateEstimate);
      form.querySelector('#resetBtn').addEventListener('click', () => setTimeout(updateEstimate, 10));

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const check = SF.validateForm(form, (f) => {
          const errors = {};
          const data = SF.formData(f);
          if (data.pickupCity && data.deliveryCity && data.pickupCity === data.deliveryCity) {
            errors.deliveryCity = 'Delivery city must be different from the pickup city.';
          }
          if (data.pickupDate && data.deadline && data.deadline < data.pickupDate) {
            errors.deadline = 'Delivery deadline cannot be before the pickup date.';
          }
          const maxT = SF.vehicleMaxCapacity(data.vehicleType);
          if (Number(data.weight) > maxT && data.vehicleType) {
            errors.weight = `${data.vehicleType} vehicles can carry at most ${maxT} t in this installation. Use a larger vehicle type or split the load.`;
          }
          return errors;
        });
        if (!check.valid) {
          SF.toast('Freight not posted', 'Please fix the highlighted fields.', 'error');
          return;
        }
        const btn = document.getElementById('createBtn');
        SF.setBusy(btn, true);
        await SF.sleep(450);
        const res = SF.Freight.create(check.data, user);
        SF.setBusy(btn, false);
        if (!res.ok) {
          SF.toast('Freight not posted', res.error, 'error');
          return;
        }
        const matches = SF.Matching.forFreight(res.freight.id).matches;
        const strong = matches.filter((m) => m.suitable && m.score >= 70);
        const suitable = matches.filter((m) => m.suitable);
        SF.toast('Freight request posted', `${res.freight.id} is open for matching. ${strong.length} strong vehicle match${strong.length === 1 ? '' : 'es'} found.`, 'success');
        const modal = SF.modal({
          title: 'Freight request is live',
          subtitle: `${res.freight.id} · ${res.freight.pickupCity} → ${res.freight.deliveryCity}`,
          body: `<div class="detail-hero">
              <div class="dh-main"><b>${SF.escapeHtml(res.freight.id)}</b><h3>${SF.escapeHtml(res.freight.title)}</h3>
              <span class="tiny muted">Posted ${SF.relTime(res.freight.createdAt)} · visible to drivers</span></div>
              ${SF.statusBadge('open')}
            </div>
            ${SF.Page.kpiStrip([
              { label: 'Suitable vehicles', value: suitable.length, small: 'Capacity + type pass' },
              { label: 'Strong matches', value: strong.length, small: 'Score 70+' },
              { label: 'Drivers notified', value: res.notifiedOperators, small: 'Score 85+ only' },
              { label: 'Distance', value: SF.routeInfo(res.freight.pickupCity, res.freight.deliveryCity).km + ' km', small: 'Reference distance' }
            ])}
            <div class="notice mt-16">${SF.icon('info')}<div>Applications appear in <b>Booking History → Requests</b>. You choose which driver to confirm; others are declined automatically.</div></div>`,
          footer: `<button type="button" class="btn btn-secondary" data-close>Post another</button>
                   <a class="btn btn-secondary" href="${SF.basePath()}business/shipments.html?q=${encodeURIComponent(res.freight.id)}">View shipment</a>
                   <a class="btn" href="${SF.basePath()}business/matching.html?freight=${encodeURIComponent(res.freight.id)}">${SF.icon('sparkles')} Review matches</a>`,
          onClose: () => {
            form.reset();
            document.getElementById('pickupDate').value = SF.toISODate(SF.addDays(new Date(), 1));
            document.getElementById('deadline').value = SF.toISODate(SF.addDays(new Date(), 3));
            SF.clearErrors(form);
            updateEstimate();
          }
        });
        modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
      });

      updateEstimate();
    }, 0);

    return html;
  }

  SF.Page.boot('business', render);
})(window.SF);
