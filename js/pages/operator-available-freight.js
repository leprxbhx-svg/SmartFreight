/* ==========================================================================
   SmartFreight — operator: available freight, best matches & return loads
   ========================================================================== */
(function (SF) {
  'use strict';

  function bestMatchFor(freight, user) {
    const matches = SF.Matching.forFreight(freight.id).matches
      .filter((m) => m.vehicle && m.vehicle.operatorId === user.id);
    const suitable = matches.filter((m) => m.suitable);
    return {
      best: suitable[0] || matches[0] || null,
      suitable,
      eligible: SF.Store.operatorVehicles(user.id)
        .map((v) => ({ vehicle: v, check: SF.Matching.canApply(freight, v), match: matches.find((m) => m.vehicleId === v.id) }))
        .filter((x) => x.check.ok)
    };
  }

  function scoreBadge(match) {
    if (!match) return '<span class="badge badge-outline">No fleet match</span>';
    return `<span class="badge ${match.category === 'excellent' ? 'badge-success' : match.category === 'good' ? 'badge-burgundy' : match.category === 'possible' ? 'badge-warning' : 'badge-error'}">${match.score}% · ${SF.escapeHtml(match.categoryLabel)}</span>`;
  }

  function freightCard(freight, user) {
    const info = bestMatchFor(freight, user);
    const route = SF.routeInfo(freight.pickupCity, freight.deliveryCity);
    const canApply = info.eligible.length > 0;
    return `<article class="freight-card" data-freight="${SF.attr(freight.id)}"
      data-search="${SF.attr([freight.id, freight.title, freight.pickupCity, freight.deliveryCity, freight.cargoType, freight.vehicleType].join(' ').toLowerCase())}"
      data-pickup="${SF.attr(freight.pickupCity)}" data-score="${info.best ? info.best.score : 0}">
      <div class="fc-head">
        <div>
          <div class="fc-id">${SF.escapeHtml(freight.id)} · posted ${SF.relTime(freight.createdAt)}</div>
          <h3>${SF.escapeHtml(freight.title)}</h3>
        </div>
        ${SF.statusBadge(freight.status)}
      </div>
      ${SF.Page.routeBlock(freight)}
      <div class="freight-meta">
        <div class="fm"><span>Weight</span><b>${freight.weight} t</b></div>
        <div class="fm"><span>Cargo</span><b title="${SF.attr(freight.cargoType)}">${SF.escapeHtml(freight.cargoType)}</b></div>
        <div class="fm"><span>Vehicle needed</span><b title="${SF.attr(freight.vehicleType)}">${SF.escapeHtml(freight.vehicleType)}</b></div>
      </div>
      <div class="flex justify-between items-center gap-8 flex-wrap">
        <div>
          <span class="tiny muted" style="display:block;margin-bottom:3px">Best vehicle for this load</span>
          ${info.best ? `<div class="flex items-center gap-6 flex-wrap">${scoreBadge(info.best)}<span class="tiny muted">${SF.escapeHtml(info.best.vehicle.reg)} · ${info.best.factors.route.km} km away</span></div>` : '<span class="badge badge-outline">No vehicle registered</span>'}
        </div>
        <div class="text-right">
          <span class="tiny muted" style="display:block">${route.km} km · ${route.verified ? 'road reference.' : 'estimate'}</span>
        </div>
      </div>
      ${!canApply ? `<div class="notice warning" style="margin:0">${SF.icon('alert-triangle')}<div>${info.best && info.best.suitable && info.best.factors.availability.points === 0
        ? 'Your matching vehicle is unavailable or committed. Choose another vehicle or update availability in My Vehicles.'
        : 'None of your vehicles can carry this consignment or apply right now. Capacity is a hard safety rule.'}</div></div>` : ''}
      <div class="fc-foot">
        <div class="fc-price">${SF.money(freight.budget)}<small>Owner budget</small></div>
        <div class="flex gap-6 flex-wrap">
          <button type="button" class="btn btn-secondary btn-sm" data-act="detail" data-id="${SF.attr(freight.id)}">${SF.icon('info')} Details</button>
          <button type="button" class="btn btn-sm" data-act="apply" data-id="${SF.attr(freight.id)}" ${canApply ? '' : 'disabled'}>${SF.icon('send')} ${canApply ? 'Apply now' : 'Cannot apply'}</button>
        </div>
      </div>
    </article>`;
  }

  function returnCard(r, user) {
    const f = r.freight;
    const active = SF.Store.activeBookingFor(r.vehicle.id);
    const can = SF.Matching.canApply(f, r.vehicle);
    return `<article class="freight-card" data-return="${SF.attr(f.id)}" data-search="${SF.attr([f.id, f.title, f.pickupCity, f.deliveryCity, f.cargoType].join(' ').toLowerCase())}">
      <div class="fc-head">
        <div>
          <div class="fc-id">${SF.escapeHtml(f.id)} · from ${SF.escapeHtml(r.trip.freight.id)}</div>
          <h3>${SF.escapeHtml(f.title)}</h3>
        </div>
        <span class="badge badge-warning">${SF.icon('repeat')} Return load</span>
      </div>
      ${SF.Page.routeBlock(f)}
      <div class="detail-grid" style="gap:10px 16px">
        ${SF.detailItem('Pickup point', r.freight.pickupCity + ' · ' + r.pickupKm + ' km from your delivery')}
        ${SF.detailItem('Vehicle', r.vehicle.reg + ' · ' + r.vehicle.type)}
        ${SF.detailItem('Round-trip signal', r.compatibility)}
        ${SF.detailItem('Avoided empty km', '≈ ' + r.emptyKmAvoided + ' km')}
        ${SF.detailItem('Freight weight', f.weight + ' t · ' + f.cargoType)}
        ${SF.detailItem('Budget', SF.money(f.budget))}
      </div>
      <div class="notice warning" style="margin:0">${SF.icon('map')}<div><b>Geographic compatibility only.</b> ${SF.escapeHtml(r.note)}</div></div>
      <div class="fc-foot">
        <div class="flex items-center gap-6 flex-wrap">
          <span class="badge badge-outline">${SF.icon('sparkles')} ${r.score}% match</span>
          ${active ? `<span class="badge badge-warning">${SF.escapeHtml(active.id)} active</span>` : ''}
        </div>
        <div class="flex gap-6 flex-wrap">
          <button type="button" class="btn btn-secondary btn-sm" data-act="detail" data-id="${SF.attr(f.id)}">${SF.icon('info')} Details</button>
          <button type="button" class="btn btn-sm" data-act="apply" data-id="${SF.attr(f.id)}" data-vehicle="${SF.attr(r.vehicle.id)}" ${can.ok ? '' : 'disabled title="' + SF.attr(can.reason || 'Currently unavailable') + '"'}>${SF.icon('send')} Apply</button>
        </div>
      </div>
    </article>`;
  }

  function openApply(freight, preferredVehicleId, user, api) {
    const vehicles = SF.Store.operatorVehicles(user.id);
    const checks = vehicles.map((v) => ({
      vehicle: v,
      check: SF.Matching.canApply(freight, v),
      match: SF.Matching.forFreight(freight.id).matches.find((m) => m.vehicleId === v.id)
    }));
    const eligible = checks.filter((x) => x.check.ok);
    if (!eligible.length) {
      SF.modal({
        title: 'No vehicle can apply',
        subtitle: freight.id,
        narrow: true,
        body: `<div class="notice warning">${SF.icon('alert-triangle')}<div>None of your vehicles can apply for this freight right now. Capacity below the ${freight.weight} t cargo is a hard safety block; unavailable or committed vehicles cannot apply either.</div></div>
          <div class="stack-sm mt-16">
            ${checks.map((x) => `<div class="info-panel flex justify-between gap-10 items-start">
              <div><b class="small">${SF.escapeHtml(x.vehicle.reg)} · ${x.vehicle.capacity} t</b><div class="tiny muted">${SF.escapeHtml(x.vehicle.type)} · ${x.vehicle.available ? 'available' : 'unavailable'}</div></div>
              <span class="badge ${x.check.ok ? 'badge-success' : 'badge-error'}">${x.check.ok ? 'Eligible' : SF.escapeHtml(x.check.reason || 'Not eligible')}</span>
            </div>`).join('') || '<p class="small muted">You have no vehicles registered yet.</p>'}
          </div>`,
        footer: `<button type="button" class="btn btn-secondary" data-close>Close</button><a class="btn" href="${SF.basePath()}operator/vehicles.html">${SF.icon('container')} Manage fleet</a>`
      }).el.querySelector('[data-close]').addEventListener('click', (e) => e.target.closest('.modal-backdrop').remove());
      return;
    }

    const selectedId = preferredVehicleId && eligible.some((x) => x.vehicle.id === preferredVehicleId)
      ? preferredVehicleId
      : eligible[0].vehicle.id;
    const options = eligible.map((x) => `<option value="${SF.attr(x.vehicle.id)}" ${x.vehicle.id === selectedId ? 'selected' : ''}>${SF.escapeHtml(x.vehicle.reg)} · ${SF.escapeHtml(x.vehicle.type)} · ${x.vehicle.capacity} t · ${x.match ? x.match.score + '% match' : ''}</option>`).join('');

    const modal = SF.modal({
      title: `Apply for ${freight.id}`,
      subtitle: `${freight.pickupCity} → ${freight.deliveryCity} · ${freight.weight} t · ${SF.money(freight.budget)}`,
      wide: true,
      body: `<div class="detail-hero">
          <div class="dh-main"><b>${SF.escapeHtml(freight.id)}</b><h3>${SF.escapeHtml(freight.title)}</h3>
          <span class="tiny muted">Pickup ${SF.fmtDate(freight.pickupDate)} · deliver by ${SF.fmtDate(freight.deadline)}</span></div>
          ${SF.statusBadge(freight.status)}
        </div>
        <div class="field">
          <label class="label" for="applyVehicle">Vehicle to offer <span class="req">*</span></label>
          <select class="select" id="applyVehicle">${options}</select>
          <div class="help-text" id="applyVehicleHint"></div>
        </div>
        <div class="field">
          <label class="label" for="applyNote">Message to the owner <span class="hint">optional</span></label>
          <textarea class="textarea" id="applyNote" maxlength="200" placeholder="Loading window, driver availability, packaging notes…"></textarea>
        </div>
        <div id="applyScore"></div>
        <div class="notice mt-16">${SF.icon('info')}<div><b>How this works.</b> Your application is a request only — the owner chooses one driver. Applying does not reserve the vehicle until the booking is confirmed.</div></div>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Cancel</button>
        <button type="button" class="btn" data-submit>${SF.icon('send')} Send application</button>`
    });

    const sel = modal.el.querySelector('#applyVehicle');
    const hint = modal.el.querySelector('#applyVehicleHint');
    const scoreBox = modal.el.querySelector('#applyScore');

    const paint = () => {
      const item = eligible.find((x) => x.vehicle.id === sel.value);
      if (!item) return;
      hint.textContent = `${item.vehicle.type} · ${item.vehicle.capacity} t · based in ${item.vehicle.location}`;
      const m = item.match;
      scoreBox.innerHTML = m ? `<div class="info-panel">
        <div class="flex justify-between items-center gap-8"><b class="small">Match score for ${SF.escapeHtml(item.vehicle.reg)}</b>${scoreBadge(m)}</div>
        ${SF.Page.factorBars(m)}
        ${m.warnings.length ? `<p class="tiny muted mt-8" style="margin-bottom:0">${SF.escapeHtml(m.warnings[0])}</p>` : ''}
      </div>` : '';
      SF.icons();
    };
    sel.addEventListener('change', paint);
    paint();

    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-submit]').addEventListener('click', () => {
      const vehicleId = sel.value;
      const note = modal.el.querySelector('#applyNote').value.trim();
      const res = SF.Booking.apply(freight.id, vehicleId, note);
      if (!res.ok) { SF.toast('Application not sent', res.error, 'error'); return; }
      modal.close();
      SF.toast('Application sent', `${res.booking.id} submitted for ${freight.id} with a ${res.match.score}% match. The owner will review it.`, 'success');
      api.render();
    });
  }

  function openDetail(freight, user, api) {
    const info = bestMatchFor(freight, user);
    const route = SF.routeInfo(freight.pickupCity, freight.deliveryCity);
    const own = SF.Store.freightBookings(freight.id).filter((b) => b.operatorId === user.id);
    const modal = SF.modal({
      title: 'Freight request details',
      subtitle: `${freight.id} · ${freight.title}`,
      wide: true,
      body: `<div class="detail-hero">
          <div class="dh-main"><b>${SF.escapeHtml(freight.id)}</b><h3>${SF.escapeHtml(freight.title)}</h3>
          <span class="tiny muted">Posted ${SF.relTime(freight.createdAt)} · ${SF.escapeHtml(SF.userName(freight.businessId))}</span></div>
          ${SF.statusBadge(freight.status)}
        </div>
        <div class="detail-section">
          <h4>${SF.icon('route')} Route & schedule</h4>
          ${SF.Page.routeBlock(freight, { addresses: true })}
          <div class="route-info">
            <div class="ri"><span>Distance</span><b>${route.km} km</b></div>
            <div class="ri"><span>Basis</span><b style="font-size:11px">${route.verified ? 'Road reference' : 'Straight-line estimate'}</b></div>
            <div class="ri"><span>Pickup date</span><b>${SF.fmtDate(freight.pickupDate)}</b></div>
            <div class="ri"><span>Deadline</span><b>${SF.fmtDate(freight.deadline)}</b></div>
          </div>
        </div>
        <div class="detail-section">
          <h4>${SF.icon('package')} Freight details</h4>
          <div class="detail-grid three">
            ${SF.detailItem('Cargo type', SF.escapeHtml(freight.cargoType))}
            ${SF.detailItem('Weight', freight.weight + ' tonnes')}
            ${SF.detailItem('Vehicle requested', SF.escapeHtml(freight.vehicleType))}
            ${SF.detailItem('Budget', SF.money(freight.budget))}
            ${SF.detailItem('Pickup address', SF.escapeHtml(freight.pickupAddress || '—'))}
            ${SF.detailItem('Delivery address', SF.escapeHtml(freight.deliveryAddress || '—'))}
          </div>
          ${freight.instructions ? `<div class="info-panel mt-16"><h4>Handling instructions</h4><p class="small" style="margin:0">${SF.escapeHtml(freight.instructions)}</p></div>` : ''}
        </div>
        <div class="detail-section">
          <h4>${SF.icon('sparkles')} Your fleet match</h4>
          ${info.best ? SF.Page.matchCard(info.best, { showFreight: false }) : `<div class="notice warning">${SF.icon('alert-triangle')}<div>You have no vehicles registered for this freight yet.</div></div>`}
        </div>
        ${own.length ? `<div class="detail-section"><h4>${SF.icon('clipboard-list')} Your applications</h4>
          <div class="table-wrap"><table class="data"><thead><tr><th>Booking</th><th>Vehicle</th><th>Score</th><th>Status</th></tr></thead><tbody>
            ${own.map((b) => `<tr><td class="mono">${SF.escapeHtml(b.id)}</td><td>${SF.escapeHtml((SF.Store.find('vehicles', b.vehicleId) || {}).reg || '—')}</td><td>${b.score}%</td><td>${SF.statusBadge(b.status)}</td></tr>`).join('')}
          </tbody></table></div>
        </div>` : ''}
        <p class="inline-note">${SF.icon('flask-conical')} Distances use reference estimates, never live routing.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Close</button>
        ${info.eligible.length ? `<button type="button" class="btn" data-apply>${SF.icon('send')} Apply for this freight</button>` : `<a class="btn btn-secondary" href="${SF.basePath()}operator/vehicles.html">${SF.icon('container')} Manage fleet</a>`}`
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    modal.el.querySelector('[data-apply]')?.addEventListener('click', () => {
      modal.close();
      openApply(freight, info.eligible[0] ? info.eligible[0].vehicle.id : null, user, api);
    });
  }

  function render(user, api) {
    const open = SF.Freight.open();
    const pending = SF.Store.where('bookings', (b) => b.operatorId === user.id && b.status === 'requested');
    const returnLoads = SF.Matching.returnLoadSuggestions(user.id);
    const strong = open.filter((f) => {
      const info = bestMatchFor(f, user);
      return info.best && info.best.suitable && info.best.score >= 70;
    });
    let mode = SF.param('return') === '1' ? 'return' : 'open';

    const html = `
      ${SF.pageHead({
        title: 'Available freight',
        subtitle: 'Open requests scored against your fleet. Capacity is a hard gate — you will never be able to apply with a vehicle that is too small.',
        icon: 'package-search',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}operator/matching.html">${SF.icon('sparkles')} Smart matching</a>
                  <a class="btn" href="${SF.basePath()}operator/vehicles.html">${SF.icon('container')} My vehicles</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Open freight requests', value: SF.num(open.length), icon: 'package-search', foot: `${SF.icon('circle-dot')} Across the platform marketplace` }),
        SF.statCard({ label: 'Strong matches', value: SF.num(strong.length), icon: 'sparkles', tone: 'green', foot: `${SF.icon('target')} 70% or above for your fleet` }),
        SF.statCard({ label: 'Return-load ideas', value: SF.num(returnLoads.length), icon: 'repeat', tone: 'amber', foot: `${SF.icon('map')} Geographic compatibility only` }),
        SF.statCard({ label: 'Your applications', value: SF.num(pending.length), icon: 'clock', tone: 'blue', foot: `${SF.icon('clipboard-list')} Awaiting owner decisions` })
      ])}

      <div class="tabs mt-16" role="tablist" aria-label="Freight views">
        <button type="button" class="tab ${mode === 'open' ? 'active' : ''}" data-mode="open" role="tab" aria-selected="${mode === 'open'}">${SF.icon('package-search')} Open freight <span class="tab-count">${open.length}</span></button>
        <button type="button" class="tab ${mode === 'return' ? 'active' : ''}" data-mode="return" role="tab" aria-selected="${mode === 'return'}">${SF.icon('repeat')} Return-load suggestions <span class="tab-count">${returnLoads.length}</span></button>
      </div>

      <section class="card mb-16">
        <div class="toolbar" style="border-radius:var(--radius-lg)">
          <label class="search-box" aria-label="Search freight">
            ${SF.icon('search')}
            <input type="search" id="freightSearch" placeholder="Search freight ID, title, city or cargo…" autocomplete="off">
          </label>
          <select class="select" id="pickupFilter" aria-label="Filter pickup city">
            <option value="">All pickup cities</option>
            ${SF.cityNames.map((c) => `<option value="${c}">${c}</option>`).join('')}
          </select>
          <label class="check" title="Only freight matching your fleet at 70% or more">
            <input type="checkbox" id="strongOnly"> <span>Strong matches only</span>
          </label>
          <div class="spacer"></div>
          <select class="select" id="freightSort" aria-label="Sort freight">
            <option value="new">Newest first</option>
            <option value="pickup">Earliest pickup</option>
            <option value="budget">Highest budget</option>
            <option value="score">Best match score</option>
          </select>
          <span class="filter-count" id="freightCount"></span>
        </div>
        <div class="card-body" style="padding:16px">
          <div id="freightList" class="freight-grid"></div>
          <div id="freightEmpty" hidden>${SF.emptyState({
            icon: 'search-x', title: 'No freight matches these filters',
            text: 'Clear the search, city or strong-match filter to see all open requests.',
            action: `<button type="button" class="btn btn-secondary btn-sm mt-8" id="clearFreightFilters">Clear filters</button>`
          })}</div>
        </div>
      </section>

      
    `;

    setTimeout(() => {
      const list = document.getElementById('freightList');
      if (!list) return;
      const search = document.getElementById('freightSearch');
      const pickup = document.getElementById('pickupFilter');
      const strongOnly = document.getElementById('strongOnly');
      const sort = document.getElementById('freightSort');
      const countEl = document.getElementById('freightCount');
      const empty = document.getElementById('freightEmpty');

      const setMode = (next) => {
        mode = next;
        SF.$$('[data-mode]').forEach((b) => {
          const on = b.getAttribute('data-mode') === mode;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', String(on));
        });
        const url = new URL(location.href);
        if (mode === 'return') url.searchParams.set('return', '1');
        else url.searchParams.delete('return');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
        paint();
      };

      const paint = () => {
        const term = (search.value || '').trim().toLowerCase();
        let rows = [];
        if (mode === 'open') {
          rows = open.filter((f) => {
            const okSearch = !term || [f.id, f.title, f.pickupCity, f.deliveryCity, f.cargoType, f.vehicleType].join(' ').toLowerCase().includes(term);
            const okPickup = !pickup.value || f.pickupCity === pickup.value;
            const info = bestMatchFor(f, user);
            const okStrong = !strongOnly.checked || (info.best && info.best.suitable && info.best.score >= 70);
            return okSearch && okPickup && okStrong;
          });
          if (sort.value === 'pickup') rows.sort((a, b) => new Date(a.pickupDate) - new Date(b.pickupDate));
          else if (sort.value === 'budget') rows.sort((a, b) => b.budget - a.budget);
          else if (sort.value === 'score') rows.sort((a, b) => {
            const A = bestMatchFor(a, user).best, B = bestMatchFor(b, user).best;
            return ((B && B.score) || 0) - ((A && A.score) || 0);
          });
          else rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          list.innerHTML = rows.map((f) => freightCard(f, user)).join('');
        } else {
          rows = returnLoads.filter((r) => {
            const f = r.freight;
            return !term || [f.id, f.title, f.pickupCity, f.deliveryCity, f.cargoType].join(' ').toLowerCase().includes(term);
          });
          list.innerHTML = rows.map((r) => returnCard(r, user)).join('');
        }
        const total = mode === 'open' ? open.length : returnLoads.length;
        countEl.textContent = `${rows.length} of ${total} request${total === 1 ? '' : 's'}`;
        empty.hidden = rows.length > 0 || total === 0;
        if (total === 0) {
          empty.hidden = false;
          empty.innerHTML = mode === 'open'
            ? SF.emptyState({ icon: 'package', title: 'No open freight right now', text: 'Check back later or review your saved matches. Owners post new requests frequently in this installation.' })
            : SF.emptyState({ icon: 'repeat', title: 'No return-load ideas yet', text: 'Return-load suggestions appear after you have a confirmed or delivered trip to build a round trip from.' });
        }
        SF.icons();
      };

      SF.$$('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.getAttribute('data-mode'))));
      search.addEventListener('input', SF.debounce(paint, 160));
      pickup.addEventListener('change', paint);
      strongOnly.addEventListener('change', paint);
      sort.addEventListener('change', paint);
      document.getElementById('clearFreightFilters')?.addEventListener('click', () => {
        search.value = '';
        pickup.value = '';
        strongOnly.checked = false;
        sort.value = 'new';
        paint();
      });

      list.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const f = SF.Store.find('freights', btn.getAttribute('data-id'));
        if (!f) return;
        if (btn.getAttribute('data-act') === 'detail') openDetail(f, user, api);
        if (btn.getAttribute('data-act') === 'apply') openApply(f, btn.getAttribute('data-vehicle'), user, api);
      });

      paint();
      const q = SF.param('q');
      if (q) { search.value = q; paint(); }
    }, 0);

    return html;
  }

  SF.Page.boot('operator', render);
})(window.SF);
