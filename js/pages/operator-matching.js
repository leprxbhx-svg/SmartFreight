/* ==========================================================================
   SmartFreight — operator: ranked, explainable freight matching
   ========================================================================== */
(function (SF) {
  'use strict';

  function matchBadge(match) {
    const tone = match.category === 'excellent' ? 'badge-success'
      : match.category === 'good' ? 'badge-burgundy'
        : match.category === 'possible' ? 'badge-warning' : 'badge-error';
    return `<span class="badge ${tone}">${match.score}% · ${SF.escapeHtml(match.categoryLabel)}</span>`;
  }

  function matchCard(match, user, api) {
    const f = match.freight;
    const v = match.vehicle;
    const can = SF.Matching.canApply(f, v);
    const route = SF.routeInfo(f.pickupCity, f.deliveryCity);
    const warnings = match.warnings.slice(0, 2);
    const actionLabel = match.existingBooking ? 'Applied' : can.ok ? 'Apply now' : 'Unavailable';

    return `<article class="freight-card" data-freight="${SF.attr(f.id)}" data-category="${SF.attr(match.category)}"
      data-search="${SF.attr([f.id, f.title, f.pickupCity, f.deliveryCity, f.cargoType, f.vehicleType].join(' ').toLowerCase())}">
      <div class="fc-head">
        <div>
          <div class="fc-id">${SF.escapeHtml(f.id)} · posted ${SF.relTime(f.createdAt)}</div>
          <h3>${SF.escapeHtml(f.title)}</h3>
        </div>
        <div class="text-right">${matchBadge(match)}</div>
      </div>
      ${SF.Page.routeBlock(f)}
      <div class="freight-meta">
        <div class="fm"><span>Weight</span><b>${f.weight} t</b></div>
        <div class="fm"><span>Cargo</span><b title="${SF.attr(f.cargoType)}">${SF.escapeHtml(f.cargoType)}</b></div>
        <div class="fm"><span>Requested</span><b title="${SF.attr(f.vehicleType)}">${SF.escapeHtml(f.vehicleType)}</b></div>
      </div>
      ${SF.Page.factorBars(match)}
      <div class="match-explain">${SF.icon('info')}<span>${SF.escapeHtml(match.reasons[0] || '')}</span></div>
      ${warnings.length ? `<div class="notice warning" style="margin:0;font-size:11px">${SF.icon('alert-triangle')}<div>${warnings.map((w) => SF.escapeHtml(w)).join('<br>')}</div></div>` : ''}
      <div class="fc-foot">
        <div class="fc-price">${SF.money(f.budget)}<small>Owner budget · ${route.km} km ${route.verified ? 'road ref.' : 'est.'}</small></div>
        <div class="flex gap-6 flex-wrap">
          <button type="button" class="btn btn-secondary btn-sm" data-act="detail" data-id="${SF.attr(f.id)}">${SF.icon('info')} Details</button>
          <button type="button" class="btn btn-sm" data-act="apply" data-id="${SF.attr(f.id)}" ${can.ok ? '' : 'disabled title="' + SF.attr(match.existingBooking ? 'You already applied with ' + v.reg : can.reason || 'Not available') + '"'}>
            ${SF.icon(match.existingBooking ? 'check' : 'send')} ${actionLabel}
          </button>
        </div>
      </div>
    </article>`;
  }

  function openApply(match, user, api) {
    const f = match.freight;
    const v = match.vehicle;
    const check = SF.Matching.canApply(f, v);
    if (!check.ok) {
      SF.toast('Cannot apply right now', check.reason, 'error');
      return;
    }
    const modal = SF.modal({
      title: `Apply for ${f.id}`,
      subtitle: `${f.pickupCity} → ${f.deliveryCity} · ${f.weight} t · ${SF.money(f.budget)}`,
      wide: true,
      body: `<div class="detail-hero">
          <div class="dh-main"><b>${SF.escapeHtml(f.id)}</b><h3>${SF.escapeHtml(f.title)}</h3>
          <span class="tiny muted">Pickup ${SF.fmtDate(f.pickupDate)} · deliver by ${SF.fmtDate(f.deadline)}</span></div>
          ${matchBadge(match)}
        </div>
        <div class="info-panel">
          <div class="flex justify-between items-center gap-8 flex-wrap">
            <div><b class="small">${SF.escapeHtml(v.reg)} · ${SF.escapeHtml(v.type)}</b>
              <div class="tiny muted">${v.capacity} t capacity · based in ${SF.escapeHtml(v.location)}</div></div>
            <span class="badge ${v.available ? 'badge-success' : 'badge-outline'}">${v.available ? 'Available' : 'Unavailable'}</span>
          </div>
          ${SF.Page.factorBars(match)}
        </div>
        <div class="field mt-16">
          <label class="label" for="matchNote">Message to the owner <span class="hint">optional</span></label>
          <textarea class="textarea" id="matchNote" maxlength="200" placeholder="Loading window, driver availability, packaging notes…"></textarea>
        </div>
        <div class="notice mt-16">${SF.icon('info')}<div><b>This is an application, not a booking.</b> The owner chooses one driver per freight. Your vehicle is only committed once they confirm.</div></div>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Cancel</button>
        <button type="button" class="btn" data-submit>${SF.icon('send')} Send application</button>`
    });

    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-submit]').addEventListener('click', () => {
      const note = modal.el.querySelector('#matchNote').value.trim();
      const res = SF.Booking.apply(f.id, v.id, note);
      if (!res.ok) { SF.toast('Application not sent', res.error, 'error'); return; }
      modal.close();
      SF.toast('Application sent', `${res.booking.id} submitted for ${f.id} with a ${res.match.score}% match. The owner will review it.`, 'success');
      api.render();
    });
  }

  function openDetail(match, user, api) {
    const f = match.freight;
    const v = match.vehicle;
    const route = SF.routeInfo(f.pickupCity, f.deliveryCity);
    const own = SF.Store.freightBookings(f.id).filter((b) => b.operatorId === user.id);
    const can = SF.Matching.canApply(f, v);
    const business = SF.Store.find('users', f.businessId);

    const modal = SF.modal({
      title: 'Freight & match details',
      subtitle: `${f.id} · ${f.title}`,
      wide: true,
      body: `<div class="detail-hero">
          <div class="dh-main"><b>${SF.escapeHtml(f.id)}</b><h3>${SF.escapeHtml(f.title)}</h3>
          <span class="tiny muted">Posted ${SF.relTime(f.createdAt)} · ${SF.escapeHtml(business ? business.company : 'Owner')}</span></div>
          ${matchBadge(match)}
        </div>
        <div class="detail-section">
          <h4>${SF.icon('route')} Route & schedule</h4>
          ${SF.Page.routeBlock(f, { addresses: true })}
          <div class="route-info">
            <div class="ri"><span>Distance</span><b>${route.km} km</b></div>
            <div class="ri"><span>Basis</span><b style="font-size:11px">${route.verified ? 'Road referenceerence' : 'Straight-line estimate'}</b></div>
            <div class="ri"><span>Pickup date</span><b>${SF.fmtDate(f.pickupDate)}</b></div>
            <div class="ri"><span>Deadline</span><b>${SF.fmtDate(f.deadline)}</b></div>
          </div>
        </div>
        <div class="detail-section">
          <h4>${SF.icon('package')} Freight details</h4>
          <div class="detail-grid three">
            ${SF.detailItem('Cargo type', SF.escapeHtml(f.cargoType))}
            ${SF.detailItem('Weight', f.weight + ' tonnes')}
            ${SF.detailItem('Vehicle requested', SF.escapeHtml(f.vehicleType))}
            ${SF.detailItem('Budget', SF.money(f.budget))}
            ${SF.detailItem('Pickup address', SF.escapeHtml(f.pickupAddress || '—'))}
            ${SF.detailItem('Delivery address', SF.escapeHtml(f.deliveryAddress || '—'))}
          </div>
          ${f.instructions ? `<div class="info-panel mt-16"><h4>Handling instructions</h4><p class="small" style="margin:0">${SF.escapeHtml(f.instructions)}</p></div>` : ''}
        </div>
        <div class="detail-section">
          <h4>${SF.icon('sparkles')} Why this is a ${match.score}% match</h4>
          <div class="info-panel">
            <div class="flex justify-between items-center gap-8 flex-wrap">
              <b class="small">${SF.escapeHtml(v.reg)} · ${SF.escapeHtml(v.type)} · ${v.capacity} t</b>
              ${matchBadge(match)}
            </div>
            ${SF.Page.factorBars(match)}
            <ul class="small" style="margin:10px 0 0;padding-left:18px;color:var(--muted);line-height:1.6">
              ${match.reasons.map((r) => `<li>${SF.escapeHtml(r)}</li>`).join('')}
            </ul>
          </div>
          ${match.warnings.length ? `<div class="notice warning mt-12">${SF.icon('alert-triangle')}<div>${match.warnings.map((w) => SF.escapeHtml(w)).join('<br>')}</div></div>` : ''}
        </div>
        ${own.length ? `<div class="detail-section"><h4>${SF.icon('clipboard-list')} Your applications</h4>
          <div class="table-wrap"><table class="data"><thead><tr><th>Booking</th><th>Vehicle</th><th>Score</th><th>Status</th></tr></thead><tbody>
            ${own.map((b) => `<tr><td class="mono">${SF.escapeHtml(b.id)}</td><td>${SF.escapeHtml((SF.Store.find('vehicles', b.vehicleId) || {}).reg || '—')}</td><td>${b.score}%</td><td>${SF.statusBadge(b.status)}</td></tr>`).join('')}
          </tbody></table></div>
        </div>` : ''}
        <p class="inline-note">${SF.icon('flask-conical')} Scores are illustrative and use the reference distance, not live routing.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Close</button>
        ${can.ok ? `<button type="button" class="btn" data-apply>${SF.icon('send')} Apply with ${SF.escapeHtml(v.reg)}</button>` : `<a class="btn btn-secondary" href="${SF.basePath()}operator/vehicles.html">${SF.icon('container')} Manage fleet</a>`}`
    });

    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-apply]')?.addEventListener('click', () => {
      modal.close();
      openApply(match, user, api);
    });
  }

  function render(user, api) {
    const vehicles = SF.Vehicles.forOperator(user.id);
    const requestedVehicle = SF.param('vehicle');
    const vehicle = vehicles.find((v) => v.id === requestedVehicle) || vehicles[0] || null;
    const matches = vehicle ? SF.Matching.forVehicle(vehicle) : [];
    const excellent = matches.filter((m) => m.category === 'excellent');
    const strong = matches.filter((m) => m.score >= 70);
    const best = matches[0] || null;
    const activeBooking = vehicle ? SF.Store.activeBookingFor(vehicle.id) : null;

    const selector = vehicle ? `
      <section class="card mt-16">
        <div class="card-head">
          <div><h3>Match against a vehicle</h3><p>Every open request is scored using capacity, vehicle type, route proximity and availability.</p></div>
          <a class="btn btn-secondary btn-sm" href="${SF.basePath()}operator/vehicles.html">${SF.icon('container')} Manage fleet</a>
        </div>
        <div class="card-body">
          <div class="field-row" style="align-items:end">
            <div class="field" style="margin-bottom:0">
              <label class="label" for="matchVehicle">Vehicle</label>
              <select class="select" id="matchVehicle">
                ${vehicles.map((v) => `<option value="${SF.attr(v.id)}" ${v.id === vehicle.id ? 'selected' : ''}>${SF.escapeHtml(v.reg)} · ${SF.escapeHtml(v.type)} · ${v.capacity} t${v.available ? '' : ' (unavailable)'}</option>`).join('')}
              </select>
            </div>
            <div class="flex-1">
              <div class="detail-grid three" style="gap:8px 18px">
                ${SF.detailItem('Capacity', vehicle.capacity + ' t')}
                ${SF.detailItem('Base city', SF.escapeHtml(vehicle.location))}
                ${SF.detailItem('Status', vehicle.available ? '<span class="badge badge-success">Available</span>' : '<span class="badge badge-outline">Unavailable</span>')}
              </div>
            </div>
          </div>
          ${activeBooking ? `<div class="notice warning mt-12">${SF.icon('clock')}<div>This vehicle is committed to <b>${SF.escapeHtml(activeBooking.id)}</b> (${SF.escapeHtml(SF.statusMeta(activeBooking.status).label)}), so availability scores are reduced and new applications are blocked until it is free.</div></div>` : ''}
          <p class="inline-note mt-12">${SF.icon('info')} Weighting: capacity 35 · vehicle type 25 · route proximity 20 · availability 20. Loads above the vehicle capacity are excluded from the list entirely.</p>
        </div>
      </section>` : '';

    const html = `
      ${SF.pageHead({
        title: 'Smart matching',
        subtitle: 'Rank open freight against one of your vehicles and see exactly how each score is built. Capacity is a hard safety gate.',
        icon: 'sparkles',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}operator/available-freight.html">${SF.icon('package-search')} All available freight</a>
                  <a class="btn btn-secondary" href="${SF.basePath()}operator/available-freight.html?return=1">${SF.icon('repeat')} Return loads</a>`
      })}

      ${vehicle ? SF.Page.statGrid([
        SF.statCard({ label: 'Open loads for this vehicle', value: SF.num(matches.length), icon: 'package-search', foot: `${SF.icon('container')} ${SF.escapeHtml(vehicle.reg)} · ${vehicle.capacity} t` }),
        SF.statCard({ label: 'Excellent matches', value: SF.num(excellent.length), icon: 'sparkles', tone: 'green', foot: `${SF.icon('target')} 85–100% compatibility` }),
        SF.statCard({ label: 'Strong matches', value: SF.num(strong.length), icon: 'trending-up', tone: 'blue', foot: `${SF.icon('check-circle-2')} 70% or above` }),
        SF.statCard({ label: 'Best score', value: best ? best.score + '%' : '—', icon: 'award', tone: 'amber', foot: best ? `${SF.icon('package')} ${SF.escapeHtml(best.freight.id)} · ${SF.escapeHtml(best.freight.pickupCity)} → ${SF.escapeHtml(best.freight.deliveryCity)}` : `${SF.icon('search-x')} No open freight fits this vehicle` })
      ]) : ''}

      ${selector}

      ${vehicle ? `<section class="card mt-16">
        <div class="toolbar">
          <label class="search-box" aria-label="Search matched freight">
            ${SF.icon('search')}
            <input type="search" id="matchSearch" placeholder="Search freight ID, title, city or cargo…" autocomplete="off">
          </label>
          <select class="select" id="matchCategory" aria-label="Filter by match quality">
            <option value="">All match qualities</option>
            <option value="excellent">Excellent (85–100)</option>
            <option value="good">Good (70–84)</option>
            <option value="possible">Possible (50–69)</option>
            <option value="none">Not suitable (&lt;50)</option>
          </select>
          <div class="spacer"></div>
          <select class="select" id="matchSort" aria-label="Sort matches">
            <option value="score">Best score</option>
            <option value="pickup">Earliest pickup</option>
            <option value="budget">Highest budget</option>
            <option value="route">Closest pickup city</option>
          </select>
          <span class="filter-count" id="matchCount"></span>
        </div>
        <div class="card-body" style="padding:16px">
          <div id="matchList" class="freight-grid"></div>
          <div id="matchEmpty" hidden>${SF.emptyState({
            icon: 'search-x', title: 'No freight matches these filters',
            text: 'Clear the search or choose a different match quality to see the full ranking.'
          })}</div>
        </div>
      </section>` : SF.Page.emptyCard({
        icon: 'container', title: 'Add a vehicle to start matching',
        text: 'Smart matching compares open freight against a specific vehicle. Register your first truck and SmartFreight will rank every suitable load.',
        action: `<a class="btn mt-8" href="${SF.basePath()}operator/vehicles.html">${SF.icon('plus')} Add a vehicle</a>`
      })}

      
    `;

    setTimeout(() => {
      const selectorEl = document.getElementById('matchVehicle');
      if (selectorEl) {
        selectorEl.addEventListener('change', () => {
          const url = new URL(location.href);
          url.searchParams.set('vehicle', selectorEl.value);
          history.replaceState(null, '', url.pathname + url.search + url.hash);
          api.render();
        });
      }

      const list = document.getElementById('matchList');
      if (!list || !vehicle) return;
      const search = document.getElementById('matchSearch');
      const category = document.getElementById('matchCategory');
      const sort = document.getElementById('matchSort');
      const countEl = document.getElementById('matchCount');
      const empty = document.getElementById('matchEmpty');

      const paint = () => {
        const term = (search.value || '').trim().toLowerCase();
        let rows = matches.filter((m) => {
          const f = m.freight;
          const hay = [f.id, f.title, f.pickupCity, f.deliveryCity, f.cargoType, f.vehicleType].join(' ').toLowerCase();
          return (!term || hay.includes(term)) && (!category.value || m.category === category.value);
        });
        if (sort.value === 'pickup') rows.sort((a, b) => new Date(a.freight.pickupDate) - new Date(b.freight.pickupDate));
        else if (sort.value === 'budget') rows.sort((a, b) => Number(b.freight.budget) - Number(a.freight.budget));
        else if (sort.value === 'route') rows.sort((a, b) => a.factors.route.km - b.factors.route.km);
        else rows.sort((a, b) => b.score - a.score);

        list.innerHTML = rows.map((m) => matchCard(m, user, api)).join('');
        countEl.textContent = `${rows.length} of ${matches.length} load${matches.length === 1 ? '' : 's'}`;
        empty.hidden = rows.length > 0;
        SF.icons();
      };

      search.addEventListener('input', SF.debounce(paint, 160));
      category.addEventListener('change', paint);
      sort.addEventListener('change', paint);

      list.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const match = matches.find((m) => m.freight.id === btn.getAttribute('data-id'));
        if (!match) return;
        if (btn.getAttribute('data-act') === 'detail') openDetail(match, user, api);
        if (btn.getAttribute('data-act') === 'apply') openApply(match, user, api);
      });

      paint();
      const q = SF.param('q');
      if (q) { search.value = q; paint(); }
    }, 0);

    return html;
  }

  SF.Page.boot('operator', render);
})(window.SF);
