/* ==========================================================================
   SmartFreight — business: explainable freight matching
   ========================================================================== */
(function (SF) {
  'use strict';

  function render(user) {
    const allFreights = SF.Freight.forBusiness(user.id).filter((f) => f.status !== 'cancelled');
    const openFreights = allFreights.filter((f) => f.status === 'open');
    const preferred = SF.param('freight');
    const initial = allFreights.find((f) => f.id === preferred)
      || openFreights[0]
      || allFreights[0]
      || null;

    const options = allFreights.map((f) => `<option value="${SF.attr(f.id)}" ${initial && initial.id === f.id ? 'selected' : ''}>${SF.escapeHtml(f.id)} · ${SF.escapeHtml(f.pickupCity)} → ${SF.escapeHtml(f.deliveryCity)} · ${SF.statusMeta(f.status).label}</option>`).join('');

    const html = `
      ${SF.pageHead({
        title: 'Freight matching',
        subtitle: 'Every capacity-eligible vehicle is scored out of 100 on capacity, vehicle type, route proximity and availability. Vehicles below the cargo weight are excluded before scoring.',
        icon: 'sparkles',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}business/create-freight.html">${SF.icon('package-plus')} Create freight</a>
                  <a class="btn btn-secondary" href="${SF.basePath()}business/bookings.html?tab=tab-requests">${SF.icon('clipboard-list')} Review requests</a>`
      })}

      ${allFreights.length ? `
      <section class="card mb-16">
        <div class="card-body" style="padding:16px 18px">
          <div class="flex items-center gap-12 flex-wrap">
            <div class="flex-1" style="min-width:250px">
              <label class="label" for="matchFreight">Freight request</label>
              <select class="select" id="matchFreight" aria-label="Select freight to match">${options}</select>
            </div>
            <div class="flex items-center gap-8 flex-wrap" style="padding-top:18px">
              <label class="check" title="Hide unavailable or committed vehicles">
                <input type="checkbox" id="availableOnly"> <span>Available vehicles only</span>
              </label>
              <select class="select" id="matchSort" aria-label="Sort matches" style="width:auto">
                <option value="score">Highest score</option>
                <option value="route">Closest to pickup</option>
                <option value="capacity">Smallest suitable vehicle</option>
              </select>
            </div>
          </div>
          <div class="filter-chips" style="padding:14px 0 0">
            <button class="chip active" data-cat="all">All matches</button>
            <button class="chip" data-cat="excellent">Excellent 85–100</button>
            <button class="chip" data-cat="good">Good 70–84</button>
            <button class="chip" data-cat="possible">Possible 50–69</button>
            <button class="chip" data-cat="none">Not suitable</button>
            <span class="spacer" style="flex:1"></span>
            <span class="tiny muted" id="matchCount"></span>
          </div>
        </div>
      </section>

      <div class="grid-main">
        <div class="stack">
          <div id="freightBanner"></div>
          <div class="stack" id="matchList"></div>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Selected freight</h3><p>What the engine is matching against</p></div></div>
            <div class="card-body" id="freightSummary"></div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Score weights</h3><p>Fixed 100-point model</p></div></div>
            <div class="card-body stack-sm">
              ${[
                ['Capacity fit', 35, 'Hard safety gate — under-capacity vehicles are excluded from matching.'],
                ['Vehicle type', 25, 'Exact type 25 · same class 14 · different class 5.'],
                ['Route proximity', 20, 'Distance from the vehicle base to the pickup city.'],
                ['Availability', 20, 'Unavailable or committed vehicles are capped.']
              ].map(([t, p, d]) => `<div>
                <div class="mf-top flex justify-between"><span class="small">${t}</span><b class="small">${p} pts</b></div>
                <div class="mini-bar"><i style="width:${p}%"></i></div>
                <div class="tiny muted mt-4" style="line-height:1.5">${d}</div>
              </div>`).join('')}
              <div class="divider" style="margin:6px 0"></div>
              <div class="flex justify-between small"><span class="muted">Excellent</span><b class="text-success">85–100</b></div>
              <div class="flex justify-between small"><span class="muted">Good</span><b style="color:#2E7D5B">70–84</b></div>
              <div class="flex justify-between small"><span class="muted">Possible</span><b class="text-warning">50–69</b></div>
              <div class="flex justify-between small"><span class="muted">Not suitable</span><b class="text-error">&lt; 50 or unavailable</b></div>
            </div>
          </section>

          <section class="card">
            <div class="card-body">
              <div class="notice" style="margin:0">${SF.icon('shield-check')}<div><b>Capacity safety rule.</b> A 3 t vehicle is never recommended for a 10 t consignment, regardless of route or price. The card shows why a vehicle failed.</div></div>
            </div>
          </section>
        </div>
      </div>

      
      ` : SF.Page.emptyCard({
        icon: 'sparkles', title: 'Create a freight request to start matching',
        text: 'SmartFreight compares every registered vehicle once you have an open request. Posting takes under a minute in this installation.',
        action: `<a class="btn mt-8" href="${SF.basePath()}business/create-freight.html">${SF.icon('package-plus')} Create freight</a>`
      })}
    `;

    setTimeout(() => {
      const select = document.getElementById('matchFreight');
      if (!select) return;
      const list = document.getElementById('matchList');
      const summary = document.getElementById('freightSummary');
      const banner = document.getElementById('freightBanner');
      const countEl = document.getElementById('matchCount');
      const availableOnly = document.getElementById('availableOnly');
      const sort = document.getElementById('matchSort');
      let category = 'all';

      function freightById(id) { return SF.Store.find('freights', id); }

      function paintBanner(f) {
        if (!f) { banner.innerHTML = ''; return; }
        if (f.status === 'open') {
          banner.innerHTML = `<div class="alert-bar" style="background:var(--burgundy-tint);border-color:#EBD8DD;color:#5B2633">
            ${SF.icon('sparkles')}<div><b>${SF.escapeHtml(f.id)} is open for matching.</b> Invite a driver to apply, then confirm the best application from Booking History.</div></div>`;
          return;
        }
        const booking = SF.Freight.bookingFor(f.id);
        banner.innerHTML = `<div class="alert-bar">
          ${SF.icon('info')}<div><b>This freight is ${SF.statusMeta(f.status).label.toLowerCase()}.</b> Scores are shown for reference only and cannot be booked.${booking ? ` <a href="${SF.basePath()}business/bookings.html">View booking ${SF.escapeHtml(booking.id)}</a>` : ''}</div></div>`;
      }

      function paintSummary(f) {
        if (!f) { summary.innerHTML = ''; return; }
        const route = SF.routeInfo(f.pickupCity, f.deliveryCity);
        const bookings = SF.Store.freightBookings(f.id);
        summary.innerHTML = `
          ${SF.statusBadge(f.status)}
          <h3 style="font-size:15px;margin:10px 0 2px;line-height:1.4">${SF.escapeHtml(f.title)}</h3>
          <div class="mono-id">${SF.escapeHtml(f.id)} · posted ${SF.relTime(f.createdAt)}</div>
          <div class="mt-12">${SF.Page.routeBlock(f)}</div>
          <div class="detail-grid mt-12" style="grid-template-columns:1fr 1fr;gap:10px 16px">
            ${SF.detailItem('Cargo', SF.escapeHtml(f.cargoType))}
            ${SF.detailItem('Weight', f.weight + ' t')}
            ${SF.detailItem('Vehicle needed', SF.escapeHtml(f.vehicleType))}
            ${SF.detailItem('Budget', SF.money(f.budget))}
            ${SF.detailItem('Applications', bookings.length)}
            ${SF.detailItem('Distance', route.km + ' km')}
          </div>
          <div class="flex gap-6 mt-12 flex-wrap">
            <a class="btn btn-secondary btn-sm" href="${SF.basePath()}business/shipments.html?q=${encodeURIComponent(f.id)}">${SF.icon('package')} Shipment</a>
            <a class="btn btn-secondary btn-sm" href="${SF.basePath()}business/bookings.html?tab=tab-requests">${SF.icon('clipboard-list')} Requests</a>
          </div>
          <p class="inline-note mt-8">${SF.icon('info')} ${route.verified ? 'Reference road distance.' : 'Distance is a straight-line estimate, not a verified road distance.'}</p>`;
        SF.icons();
      }

      function matchesFor(f) {
        const result = SF.Matching.forFreight(f.id);
        let matches = result.matches;
        if (availableOnly && availableOnly.checked) {
          matches = matches.filter((m) => m.suitable && m.factors.availability.points > 0);
        }
        if (category !== 'all') matches = matches.filter((m) => m.category === category);
        if (sort && sort.value === 'route') matches.sort((a, b) => a.factors.route.km - b.factors.route.km || b.score - a.score);
        else if (sort && sort.value === 'capacity') matches.sort((a, b) => (a.vehicle.capacity - b.vehicle.capacity) || b.score - a.score);
        else matches.sort((a, b) => b.score - a.score || a.factors.route.km - b.factors.route.km);
        return matches;
      }

      function actionFor(f, m) {
        const existing = m.existingBooking;
        if (existing && existing.status === 'requested') {
          return `<button class="btn btn-sm" data-act="confirm" data-booking="${SF.attr(existing.id)}">${SF.icon('check')} Confirm request</button>
                  <button class="btn btn-secondary btn-sm" data-act="detail" data-vehicle="${SF.attr(m.vehicleId)}">Details</button>`;
        }
        if (existing) {
          return `<a class="btn btn-secondary btn-sm" href="${SF.basePath()}business/bookings.html">${SF.icon('clipboard-list')} ${SF.escapeHtml(existing.id)}</a>
                  <button class="btn btn-secondary btn-sm" data-act="detail" data-vehicle="${SF.attr(m.vehicleId)}">Details</button>`;
        }
        if (m.canApply) {
          return `<button class="btn btn-secondary btn-sm" data-act="detail" data-vehicle="${SF.attr(m.vehicleId)}">Why?</button>
                  <button class="btn btn-sm" data-act="invite" data-vehicle="${SF.attr(m.vehicleId)}">${SF.icon('send')} Invite to apply</button>`;
        }
        if (m.suitable && m.factors.availability.points === 0) {
          return `<button class="btn btn-secondary btn-sm" data-act="detail" data-vehicle="${SF.attr(m.vehicleId)}">Why unavailable?</button>`;
        }
        if (!m.suitable) {
          return `<button class="btn btn-secondary btn-sm" data-act="detail" data-vehicle="${SF.attr(m.vehicleId)}">Why not suitable?</button>`;
        }
        return `<button class="btn btn-secondary btn-sm" data-act="detail" data-vehicle="${SF.attr(m.vehicleId)}">Details</button>`;
      }

      function paint() {
        const f = freightById(select.value);
        paintBanner(f);
        paintSummary(f);
        if (!f) return;
        const matches = matchesFor(f);
        if (countEl) countEl.textContent = `${matches.length} vehicle${matches.length === 1 ? '' : 's'} shown · ${SF.Matching.forFreight(f.id).matches.length} capacity-eligible in total`;
        if (!matches.length) {
          list.innerHTML = SF.Page.emptyCard({
            icon: 'search-x', title: 'No vehicles match these filters',
            text: 'Clear the category filter or availability toggle to see all capacity-eligible vehicles, including unsuitable ones.',
            action: `<button class="btn btn-secondary btn-sm mt-8" data-act="clear">Clear filters</button>`
          });
        } else {
          list.innerHTML = matches.map((m) => SF.Page.matchCard(m, {
            action: actionFor(f, m)
          })).join('');
        }
        SF.icons();
      }

      select.addEventListener('change', paint);
      availableOnly.addEventListener('change', paint);
      sort.addEventListener('change', paint);

      SF.$$('[data-cat]', document).forEach((chip) => {
        chip.addEventListener('click', () => {
          category = chip.getAttribute('data-cat');
          SF.$$('[data-cat]').forEach((c) => c.classList.toggle('active', c === chip));
          paint();
        });
      });

      list.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const f = freightById(select.value);
        if (!f) return;
        const act = btn.getAttribute('data-act');
        if (act === 'clear') {
          category = 'all';
          SF.$$('[data-cat]').forEach((c) => c.classList.toggle('active', c.getAttribute('data-cat') === 'all'));
          availableOnly.checked = false;
          paint();
          return;
        }
        if (act === 'detail') {
          const m = SF.Matching.forFreight(f.id).matches.find((x) => x.vehicleId === btn.getAttribute('data-vehicle'));
          if (m) openMatchDetail(f, m);
        }
        if (act === 'invite') {
          const m = SF.Matching.forFreight(f.id).matches.find((x) => x.vehicleId === btn.getAttribute('data-vehicle'));
          if (m) openInvite(f, m, user);
        }
        if (act === 'confirm') {
          const booking = SF.Store.find('bookings', btn.getAttribute('data-booking'));
          if (!booking) return;
          const match = SF.Matching.forFreight(f.id).matches.find((x) => x.vehicleId === booking.vehicleId);
          const ok = await SF.confirm({
            title: `Confirm ${booking.id}?`,
            message: `Confirm ${SF.escapeHtml(match ? match.operatorName : 'this driver')} and ${SF.escapeHtml(match ? match.vehicle.reg : 'the selected vehicle')} for ${SF.escapeHtml(f.id)}? Other applications for this freight will be declined automatically.`,
            confirmText: 'Confirm booking', icon: 'check-circle-2'
          });
          if (!ok) return;
          const res = SF.Booking.confirm(booking.id, user);
          if (!res.ok) { SF.toast('Could not confirm', res.error, 'error'); return; }
          SF.toast('Booking confirmed', `${booking.id} confirmed. The driver can now assign a driver.`, 'success');
          paint();
        }
      });

      function openMatchDetail(f, m) {
        const v = m.vehicle;
        const modal = SF.modal({
          title: 'Why this score?',
          subtitle: `${v.reg} · ${v.type} · ${m.score}% ${m.categoryLabel}`,
          wide: true,
          body: `
            <div class="detail-hero">
              <div class="dh-main"><b>${SF.escapeHtml(v.id)}</b><h3>${SF.escapeHtml(v.reg)} · ${SF.escapeHtml(v.type)}</h3>
              <span class="tiny muted">${SF.escapeHtml(m.operatorName)} · ${v.capacity} t · based in ${SF.escapeHtml(v.location)}</span></div>
              <div class="mc-score score-${SF.Page.scoreClass(m.category)}"><div class="val">${m.score}<span style="font-size:12px">%</span></div><div class="lbl">${SF.escapeHtml(m.categoryLabel)}</div></div>
            </div>
            ${SF.Page.factorBars(m)}
            <div class="detail-section mt-16">
              <h4>${SF.icon('list-checks')} Factor explanation</h4>
              <div class="stack-sm">${[
                ['Capacity', m.factors.capacity, 35],
                ['Vehicle type', m.factors.type, 25],
                ['Route proximity', m.factors.route, 20],
                ['Availability', m.factors.availability, 20]
              ].map(([label, factor, max]) => `<div class="info-panel">
                <div class="flex justify-between"><b class="small">${label}</b><span class="badge ${factor.points === max ? 'badge-success' : factor.points ? 'badge-warning' : 'badge-error'}">${factor.points}/${max}</span></div>
                <p class="small muted" style="margin:6px 0 0;line-height:1.6">${SF.escapeHtml(factor.detail)}</p>
              </div>`).join('')}</div>
            </div>
            ${m.warnings.length ? `<div class="detail-section"><h4>${SF.icon('alert-triangle')} Warnings</h4><div class="stack-sm">${m.warnings.map((w) => `<div class="notice warning" style="margin:0">${SF.icon('alert-triangle')}<div>${SF.escapeHtml(w)}</div></div>`).join('')}</div></div>` : ''}
            <div class="detail-section">
              <h4>${SF.icon('truck')} Vehicle & driver</h4>
              <div class="detail-grid">
                ${SF.detailItem('Registration', SF.escapeHtml(v.reg), 'mono')}
                ${SF.detailItem('Body type', SF.escapeHtml(v.type))}
                ${SF.detailItem('Capacity', v.capacity + ' t')}
                ${SF.detailItem('Base city', SF.escapeHtml(v.location))}
                ${SF.detailItem('Driver', SF.escapeHtml(m.operatorName))}
                ${SF.detailItem('Contact', m.operatorContact ? SF.escapeHtml(m.operatorContact.phone) : '—')}
              </div>
              ${v.notes ? `<p class="small muted mt-8">${SF.escapeHtml(v.notes)}</p>` : ''}
            </div>
            <p class="inline-note">${SF.icon('info')} Score = capacity + type + route + availability. A vehicle under the cargo weight always scores 0 and cannot be booked.</p>`,
          footer: `<button class="btn btn-secondary" data-close>Close</button>${m.canApply ? `<button class="btn" data-invite>${SF.icon('send')} Invite to apply</button>` : ''}`
        });
        modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
        modal.el.querySelector('[data-invite]')?.addEventListener('click', () => { modal.close(); openInvite(f, m, user); });
      }

      function openInvite(f, m, currentUser) {
        const modal = SF.modal({
          title: `Invite ${m.operatorName} to apply`,
          subtitle: `${f.id} · ${f.pickupCity} → ${f.deliveryCity}`,
          body: `<div class="notice">${SF.icon('send')}<div><b>${SF.escapeHtml(m.vehicle.reg)}</b> scored <b>${m.score}%</b> for this freight. The driver will receive an in-app notification and can submit an application.</div></div>
            <div class="field mt-16">
              <label class="label" for="inviteNote">Message <span class="hint">optional</span></label>
              <textarea class="textarea" id="inviteNote" maxlength="180" placeholder="Share loading hours, packaging notes or a contact preference…"></textarea>
            </div>
            <p class="inline-note">${SF.icon('info')} Inviting does not reserve the vehicle or create a booking. You confirm one application later.</p>`,
          footer: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn" data-send>${SF.icon('send')} Send invite</button>`
        });
        modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
        modal.el.querySelector('[data-send]').addEventListener('click', () => {
          const note = modal.el.querySelector('#inviteNote').value.trim();
          SF.Store.notify(m.operatorId, {
            title: 'Freight invite from an owner',
            message: `${currentUser.company || currentUser.name} invited ${m.vehicle.reg} to apply for ${f.id} (${f.pickupCity} → ${f.deliveryCity}, ${f.weight} t).${note ? ' Note: ' + note : ''}`,
            icon: 'send',
            link: '../operator/available-freight.html?q=' + encodeURIComponent(f.id)
          });
          SF.Store.log({
            type: 'freight', icon: 'send', actorName: currentUser.company || currentUser.name,
            role: 'business', message: `invited ${m.operatorName} to apply for ${f.id} with ${m.vehicle.reg}.`, ref: f.id
          });
          modal.close();
          SF.toast('Invite sent', `${m.operatorName} received a notification for ${f.id}.`, 'success');
        });
      }

      paint();
    }, 0);

    return html;
  }

  SF.Page.boot('business', render);
})(window.SF);
