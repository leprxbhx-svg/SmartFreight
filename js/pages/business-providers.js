/* ==========================================================================
   SmartFreight — business: transport provider directory
   ========================================================================== */
(function (SF) {
  'use strict';

  function operatorSummary(operator) {
    const vehicles = SF.Store.operatorVehicles(operator.id);
    const bookings = SF.Store.where('bookings', (b) => b.operatorId === operator.id);
    const completed = bookings.filter((b) => b.status === 'delivered');
    const matched = bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'].includes(b.status));
    return {
      operator, vehicles, bookings, completed,
      available: vehicles.filter((v) => v.available),
      capacity: SF.sum(vehicles, (v) => Number(v.capacity) || 0),
      avgScore: matched.length ? Math.round(SF.avg(matched, (b) => Number(b.score) || 0)) : 0,
      cities: SF.unique(vehicles.map((v) => v.location)).join(', ')
    };
  }

  function cardHtml(s) {
    const o = s.operator;
    return `<article class="provider-card" data-provider="${SF.attr(o.id)}">
      <div class="pc-top">
        <span class="pc-av">${SF.initials(o.company || o.name)}</span>
        <div class="flex-1">
          <b>${SF.escapeHtml(o.company || o.name)}</b>
          <span>${SF.escapeHtml(o.city)} · ${s.vehicles.length} vehicle${s.vehicles.length === 1 ? '' : 's'} · ${s.available.length} available</span>
        </div>
        <span class="badge ${s.available.length ? 'badge-success' : 'badge-outline'}">${s.available.length ? 'Accepting freight' : 'Unavailable'}</span>
      </div>
      <p class="small muted" style="margin:0;line-height:1.6">${SF.escapeHtml(o.details || 'Driver profile.')}</p>
      <div class="pc-stats">
        <div><b>${s.completed.length}</b>Delivered</div>
        <div><b>${s.avgScore || '—'}${s.avgScore ? '%' : ''}</b>Avg match</div>
        <div><b>${SF.decimal(s.capacity, 1)} t</b>Fleet capacity</div>
      </div>
      <div class="badge-row">
        ${SF.unique(s.vehicles.map((v) => v.type)).map((t) => `<span class="badge badge-outline badge-sm">${SF.escapeHtml(t)}</span>`).join('') || '<span class="badge badge-outline badge-sm">No vehicles listed</span>'}
      </div>
      <div class="vc-foot">
        <span class="tiny muted">${SF.icon('map-pin')} ${SF.escapeHtml(s.cities || 'No base')}</span>
        <div class="flex gap-6">
          <button class="btn btn-secondary btn-sm" data-act="fleet" data-id="${SF.attr(o.id)}">Fleet</button>
          <button class="btn btn-sm" data-act="invite" data-id="${SF.attr(o.id)}">${SF.icon('send')} Invite</button>
        </div>
      </div>
    </article>`;
  }

  function render(user) {
    const summaries = SF.Store.where('users', (u) => u.role === 'operator' && u.active !== false).map(operatorSummary);

    const html = `
      ${SF.pageHead({
        title: 'Transport providers',
        subtitle: 'Browse drivers, inspect their fleets and invite them to apply for one of your open freight requests.',
        icon: 'truck',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}business/matching.html">${SF.icon('sparkles')} Freight matching</a>
                  <a class="btn" href="${SF.basePath()}business/create-freight.html">${SF.icon('package-plus')} Create freight</a>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Active drivers', value: SF.num(summaries.length), icon: 'users', foot: `${SF.icon('shield-check')} Registered accounts` }),
        SF.statCard({ label: 'Registered vehicles', value: SF.num(SF.sum(summaries, (s) => s.vehicles.length)), icon: 'truck', tone: 'blue', foot: `${SF.icon('container')} Across all drivers` }),
        SF.statCard({ label: 'Available now', value: SF.num(SF.sum(summaries, (s) => s.available.length)), icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('circle-dot')} Not committed to a trip` }),
        SF.statCard({ label: 'Combined capacity', value: SF.decimal(SF.sum(summaries, (s) => s.capacity), 1) + ' <small>t</small>', icon: 'weight', tone: 'amber', foot: `${SF.icon('activity')} Sum of listed GVW classes` })
      ])}

      <div class="grid-main mt-16">
        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>Driver directory</h3><p>Availability is self-reported by each driver.</p></div>
              <div class="flex gap-8 items-center">
                <label class="input-icon" style="display:block;min-width:230px">
                  ${SF.icon('search')}
                  <input class="input" id="providerSearch" type="search" placeholder="Search company, city or vehicle type…" autocomplete="off">
                </label>
                <select class="select" id="providerSort" aria-label="Sort providers" style="width:auto">
                  <option value="fleet">Fleet size</option>
                  <option value="capacity">Capacity</option>
                  <option value="delivered">Delivered trips</option>
                  <option value="name">Company name</option>
                </select>
              </div>
            </div>
            <div class="card-body">
              <div class="freight-grid" id="providerGrid"></div>
              <div id="providerEmpty" hidden></div>
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div><h3>Fleet bases</h3><p>Vehicle home cities across the platform network</p></div>
              <span class="badge badge-outline">${SF.icon('flask-conical')} Not live GPS</span>
            </div>
            <div class="card-body" style="padding:12px">
              <div class="map-shell" style="position:relative">
                <div class="map-badge">${SF.icon('truck')} <span>Vehicle <b>base cities</b> — not live vehicle positions</span></div>
                <div class="map-canvas small" id="providersMap" role="img" aria-label="Map of driver fleet base cities"></div>
              </div>
              <div class="route-info">
                <div class="ri"><span>Map data</span><b>OpenStreetMap</b></div>
                <div class="ri"><span>Vehicle positions</span><b>Base city</b></div>
                <div class="ri"><span>Drivers</span><b>${summaries.length}</b></div>
                <div class="ri"><span>Vehicles</span><b>${SF.sum(summaries, (s) => s.vehicles.length)}</b></div>
              </div>
            </div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>How to work with a driver</h3><p>SmartFreight keeps the choice with you</p></div></div>
            <div class="card-body">
              <div class="activity-list">
                ${[
                  ['send', 'Invite them to apply', 'Send an in-app invite pointing to one of your open freight requests.'],
                  ['clipboard-list', 'Compare applications', 'Each application is scored on capacity, type, route and availability.'],
                  ['check', 'Confirm exactly one', 'You stay in control. Other applications are automatically declined.'],
                  ['truck', 'Track the delivery', 'The driver assigns a driver and updates each milestone.']
                ].map(([icon, t, d]) => `<div class="activity-item"><span class="ai-icon">${SF.icon(icon)}</span><div class="ai-body"><p><b>${t}</b></p><span>${d}</span></div></div>`).join('')}
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Provider contact</h3><p>Contact details</p></div></div>
            <div class="card-body stack-sm">
              ${summaries.map((s) => `<div class="flex items-center gap-10">
                <span class="pc-av" style="width:32px;height:32px;border-radius:8px;font-size:11px">${SF.initials(s.operator.company)}</span>
                <div class="flex-1" style="min-width:0"><b class="small">${SF.escapeHtml(s.operator.name)}</b><div class="tiny muted truncate">${SF.escapeHtml(s.operator.email)}</div></div>
                <a class="icon-btn" href="mailto:${SF.attr(s.operator.email)}" aria-label="Email ${SF.attr(s.operator.company)}" title="Email">${SF.icon('mail')}</a>
                <a class="icon-btn" href="tel:${SF.attr(String(s.operator.phone).replace(/\s/g, ''))}" aria-label="Call ${SF.attr(s.operator.company)}" title="Call">${SF.icon('phone')}</a>
              </div>`).join('')}
              <p class="inline-note mt-8">${SF.icon('info')} Contact links are sample data. Nothing is actually sent from the application.</p>
            </div>
          </section>
        </div>
      </div>

      
    `;

    setTimeout(() => {
      const grid = document.getElementById('providerGrid');
      const empty = document.getElementById('providerEmpty');
      const search = document.getElementById('providerSearch');
      const sort = document.getElementById('providerSort');
      if (!grid) return;
      let term = '';

      const sorted = () => {
        const list = summaries.slice();
        const mode = sort ? sort.value : 'fleet';
        list.sort((a, b) => {
          if (mode === 'capacity') return b.capacity - a.capacity;
          if (mode === 'delivered') return b.completed.length - a.completed.length;
          if (mode === 'name') return String(a.operator.company).localeCompare(String(b.operator.company));
          return b.vehicles.length - a.vehicles.length;
        });
        return list;
      };

      const paint = () => {
        const list = sorted().filter((s) => {
          if (!term) return true;
          return SF.matches(s.operator, term, ['company', 'name', 'city', 'email'])
            || s.vehicles.some((v) => SF.matches(v, term, ['reg', 'type', 'location']));
        });
        grid.innerHTML = list.map(cardHtml).join('');
        grid.hidden = !list.length;
        empty.hidden = !!list.length;
        empty.innerHTML = list.length ? '' : SF.emptyState({
          icon: 'search-x', title: 'No providers match that search',
          text: 'Try a company name, city or vehicle type such as “Salem” or “Heavy Truck”.'
        });
        SF.icons();
      };

      search?.addEventListener('input', SF.debounce(() => { term = search.value.trim(); paint(); }, 180));
      sort?.addEventListener('change', paint);
      paint();

      grid.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-act]');
        if (!btn) return;
        const s = summaries.find((x) => x.operator.id === btn.getAttribute('data-id'));
        if (!s) return;
        if (btn.getAttribute('data-act') === 'fleet') openFleet(s);
        if (btn.getAttribute('data-act') === 'invite') openInvite(s, user);
      });

      const map = SF.Maps.init('providersMap', { zoom: 7 });
      if (map) {
        const seen = new Set();
        summaries.forEach((s) => s.vehicles.forEach((v) => {
          const key = v.id;
          if (seen.has(key)) return;
          seen.add(key);
          SF.Maps.vehicleMarker(map, v);
        }));
        SF.Maps.fitCities(map);
      }

      function openFleet(s) {
        const modal = SF.modal({
          title: `${s.operator.company} — fleet`,
          subtitle: `${s.operator.city} · ${s.vehicles.length} vehicle${s.vehicles.length === 1 ? '' : 's'} · ${SF.decimal(s.capacity, 1)} t combined capacity`,
          body: s.vehicles.length ? `<div class="stack-sm">${s.vehicles.map((v) => `
            <div class="vehicle-card" style="padding:13px">
              <div class="vc-top">
                <span class="vc-icon">${SF.icon('truck')}</span>
                <div class="flex-1"><b>${SF.escapeHtml(v.reg)}</b><span>${SF.escapeHtml(v.type)} · ${v.capacity} t · ${SF.escapeHtml(v.location)}</span></div>
                ${v.available ? '<span class="badge badge-success">Available</span>' : '<span class="badge badge-outline">Unavailable</span>'}
              </div>
              <div class="vc-meta">
                <div><span>Body notes</span><b style="font-weight:500">${SF.escapeHtml(v.notes || '—')}</b></div>
                <div><span>Vehicle ID</span><b class="mono">${SF.escapeHtml(v.id)}</b></div>
              </div>
            </div>`).join('')}</div>
            <div class="notice mt-16">${SF.icon('info')}<div>Availability shown is the driver's current self-reported self-reported status. Final assignment happens when you confirm their booking application.</div></div>`
            : SF.emptyState({ icon: 'container', title: 'No vehicles listed', text: 'This driver has not added any vehicles yet.' }),
          footer: `<button class="btn btn-secondary" data-close>Close</button>
                   <button class="btn" data-invite>${SF.icon('send')} Invite to apply</button>`,
          wide: true
        });
        modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
        modal.el.querySelector('[data-invite]').addEventListener('click', () => { modal.close(); openInvite(s, user); });
      }

      function openInvite(s, currentUser) {
        const openFreights = SF.Freight.forBusiness(currentUser.id).filter((f) => f.status === 'open');
        if (!openFreights.length) {
          const m = SF.modal({
            title: 'No open freight to promote',
            subtitle: 'Invites are linked to one of your open requests.',
            narrow: true,
            body: `<div class="notice">${SF.icon('package-plus')}<div>Create a freight request first, then invite ${SF.escapeHtml(s.operator.company)} to apply for it.</div></div>`,
            footer: `<button class="btn btn-secondary" data-close>Close</button><a class="btn" href="${SF.basePath()}business/create-freight.html">Create freight</a>`
          });
          m.el.querySelector('[data-close]').addEventListener('click', () => m.close());
          return;
        }
        const options = openFreights.map((f) => `<option value="${SF.attr(f.id)}">${SF.escapeHtml(f.id)} · ${SF.escapeHtml(f.pickupCity)} → ${SF.escapeHtml(f.deliveryCity)} · ${f.weight} t</option>`).join('');
        const modal = SF.modal({
          title: `Invite ${s.operator.company}`,
          subtitle: 'Send an in-app notification to this driver',
          body: `<div class="field">
              <label class="label" for="inviteFreight">Open freight request</label>
              <select class="select" id="inviteFreight">${options}</select>
            </div>
            <div class="field">
              <label class="label" for="inviteNote">Short note <span class="hint">optional</span></label>
              <textarea class="textarea" id="inviteNote" maxlength="160" placeholder="e.g. We need a tarpaulin-covered vehicle and can load from 8 AM."></textarea>
            </div>
            <div class="notice">${SF.icon('send')}<div>The driver receives a notification in their dashboard. This does not create a booking or reserve a vehicle.</div></div>`,
          footer: `<button class="btn btn-secondary" data-close>Cancel</button><button class="btn" data-send>${SF.icon('send')} Send invite</button>`
        });
        modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
        modal.el.querySelector('[data-send]').addEventListener('click', () => {
          const freightId = modal.el.querySelector('#inviteFreight').value;
          const note = modal.el.querySelector('#inviteNote').value.trim();
          const freight = SF.Store.find('freights', freightId);
          if (!freight) return;
          SF.Store.notify(s.operator.id, {
            title: 'Freight invite from an owner',
            message: `${currentUser.company || currentUser.name} invited you to apply for ${freight.id} (${freight.pickupCity} → ${freight.deliveryCity}).${note ? ' Note: ' + note : ''}`,
            icon: 'send',
            link: '../operator/available-freight.html?q=' + encodeURIComponent(freight.id)
          });
          SF.Store.log({
            type: 'freight', icon: 'send', actorName: currentUser.company || currentUser.name,
            role: 'business', message: `invited ${s.operator.company} to apply for ${freight.id}.`, ref: freight.id
          });
          modal.close();
          SF.toast('Invite sent', `${s.operator.company} received a notification for ${freight.id}.`, 'success');
        });
      }
    }, 0);

    return html;
  }

  SF.Page.boot('business', render);
})(window.SF);
