/* ==========================================================================
   SmartFreight — shared dashboard page bootstrap & render helpers
   ========================================================================== */
(function (SF) {
  'use strict';

  const Page = {
    /**
     * Load the browser session and data, guard the page role, build the shell,
     * then render page content. render(user, api) must return an HTML string.
     */
    async boot(role, render) {
      try {
        await SF.Api.ready();
      } catch (err) {
        SF.Api.showConnectionError(null, err);
        return null;
      }
      const user = SF.Auth.guard(role);
      if (!user) return null;
      const layoutUser = SFLayout.init();
      if (!layoutUser) return null;
      SF.bootIcons();
      const host = document.getElementById('pageContent');
      if (!host) return null;

      const api = {
        user: layoutUser,
        host,
        render() {
          try {
            host.innerHTML = render(layoutUser, api);
            SF.icons();
            SF.tabs(host);
            Page.bindCopy(host);
            document.dispatchEvent(new CustomEvent('sf:page-rendered', { detail: { host, user: layoutUser } }));
          } catch (err) {
            console.error('SmartFreight: page render failed', err);
            host.innerHTML = `${SF.pageHead({ title: 'This page could not be rendered', subtitle: 'A stored record may be in an unexpected state.' })}
              <div class="card">${SF.emptyState({
                icon: 'alert-triangle', title: 'Something went wrong',
                text: 'Open the browser console for details, then reset the sample data from Admin → Settings if the problem persists.'
              })}</div>`;
            SF.icons();
          }
        },
        refresh() {
          SFLayout.refreshTopbar();
          api.render();
        }
      };

      api.render();
      return api;
    },

    /* ------------------------------- Pieces ------------------------------- */
    routeBlock(freight, opts) {
      const o = opts || {};
      const route = SF.routeInfo(freight.pickupCity, freight.deliveryCity);
      return `<div class="freight-route">
        <div class="route-dots" aria-hidden="true"><span class="rd"></span><span class="rd-line"></span><span class="rd end"></span></div>
        <div class="route-labels">
          <div>${SF.escapeHtml(freight.pickupCity)}<small>Pickup · ${SF.fmtDate(freight.pickupDate)}${o.addresses ? ' · ' + SF.escapeHtml(freight.pickupAddress || '') : ''}</small></div>
          <div class="dest">${SF.escapeHtml(freight.deliveryCity)}<small>Deliver by ${SF.fmtDate(freight.deadline)}${o.addresses ? ' · ' + SF.escapeHtml(freight.deliveryAddress || '') : ''}</small></div>
        </div>
        <div class="text-right" style="flex:none">
          <span class="badge ${route.verified ? 'badge-outline' : 'badge-warning'}" title="${SF.attr(route.label)}">${SF.icon('route')} ${route.km} km</span>
          <div class="tiny muted mt-4">${route.verified ? 'Road reference' : 'Estimate'}</div>
        </div>
      </div>`;
    },

    scoreClass(category) {
      return ['excellent', 'good', 'possible', 'none'].includes(category) ? category : 'none';
    },

    factorBars(match) {
      const f = match.factors;
      const rows = [
        ['Capacity', f.capacity.points, 35, 'capacity'],
        ['Vehicle type', f.type.points, 25, 'type'],
        ['Route proximity', f.route.points, 20, 'route'],
        ['Availability', f.availability.points, 20, 'availability']
      ];
      return `<div class="match-factors">${rows.map(([label, points, max]) => `
        <div class="match-factor">
          <div class="mf-top"><span>${label}</span><b>${points}/${max}</b></div>
          <div class="mini-bar"><i style="width:${Math.round((points / max) * 100)}%"></i></div>
        </div>`).join('')}</div>`;
    },

    matchCard(match, opts) {
      const o = Object.assign({ action: '', showFreight: false, compact: false }, opts || {});
      const v = match.vehicle;
      const tone = Page.scoreClass(match.category);
      return `<article class="match-card ${tone === 'excellent' ? 'best' : ''}">
        <div class="mc-head">
          <div class="mc-vehicle">
            <span class="av">${SF.icon(v ? 'truck' : 'container')}</span>
            <div>
              <b>${SF.escapeHtml(v ? v.reg : match.vehicleId)} · ${SF.escapeHtml(v ? v.type : 'Vehicle')}</b>
              <span>${SF.escapeHtml(match.operatorName)} · ${v ? v.capacity + ' t' : '—'} · based in ${SF.escapeHtml(v ? v.location : '—')}</span>
              ${o.showFreight && match.freight ? `<span>${SF.escapeHtml(match.freight.id)} · ${SF.escapeHtml(match.freight.title)}</span>` : ''}
            </div>
          </div>
          <div class="mc-score score-${tone}">
            <div class="val">${match.score}<span style="font-size:12px">%</span></div>
            <div class="lbl">${SF.escapeHtml(match.categoryLabel)}</div>
          </div>
        </div>
        <div class="mc-body">
          <div class="score-bar-wrap"><i class="${tone}" style="width:${match.score}%"></i></div>
          ${Page.factorBars(match)}
          <div class="match-explain">${SF.icon('info')}<span>${SF.escapeHtml(match.reasons[0] || '')}</span></div>
          ${match.warnings.length ? `<div class="notice warning" style="margin:0;font-size:11px">${SF.icon('alert-triangle')}<div>${SF.escapeHtml(match.warnings[0])}</div></div>` : ''}
        </div>
        ${o.action ? `<div class="mc-foot">
          <div class="mc-info">
            <span>${SF.icon('route')} ${match.factors.route.km} km from pickup</span>
            <span>${SF.icon(v && v.available ? 'check-circle-2' : 'pause-circle')} ${v && v.available ? 'Available' : 'Unavailable'}</span>
            ${match.existingBooking ? `<span>${SF.icon('clipboard-list')} ${SF.escapeHtml(match.existingBooking.id)}</span>` : ''}
          </div>
          <div class="flex gap-6">${o.action}</div>
        </div>` : ''}
      </article>`;
    },

    emptyCard(opts) {
      const o = Object.assign({ icon: 'inbox', title: 'Nothing here yet', text: '', action: '' }, opts || {});
      return `<div class="card">${SF.emptyState(o)}</div>`;
    },

    statGrid(cards, cols) {
      return `<div class="stat-grid ${cols === 3 ? 'cols-3' : ''}">${cards.join('')}</div>`;
    },

    kpiStrip(items) {
      return `<div class="kpi-strip">${items.map((i) => `<div class="kpi"><span>${SF.escapeHtml(i.label)}</span><b>${i.value}</b>${i.small ? `<small>${SF.escapeHtml(i.small)}</small>` : ''}</div>`).join('')}</div>`;
    },

    detailModal(freight, options) {
      if (!freight) return null;
      const o = options || {};
      const bookings = SF.Store.freightBookings(freight.id);
      const matches = SF.Matching.forFreight(freight.id).matches.filter((m) => m.suitable);
      const business = SF.Store.find('users', freight.businessId);
      const route = SF.routeInfo(freight.pickupCity, freight.deliveryCity);
      const body = `
        <div class="detail-hero">
          <div class="dh-main">
            <b>${SF.escapeHtml(freight.id)}</b>
            <h3>${SF.escapeHtml(freight.title)}</h3>
            <span class="tiny muted">${SF.escapeHtml(business ? business.company : 'Owner')} · posted ${SF.relTime(freight.createdAt)}</span>
          </div>
          ${SF.statusBadge(freight.status)}
        </div>
        <div class="detail-section">
          <h4>${SF.icon('route')} Route & schedule</h4>
          ${Page.routeBlock(freight, { addresses: true })}
          <div class="route-info">
            <div class="ri"><span>Distance</span><b>${route.km} km</b></div>
            <div class="ri"><span>Basis</span><b>${route.verified ? 'Road referenceerence' : 'Straight-line estimate'}</b></div>
            <div class="ri"><span>Pickup</span><b>${SF.fmtDate(freight.pickupDate)}</b></div>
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
            ${SF.detailItem('Applications', bookings.length)}
            ${SF.detailItem('Suitable vehicles', matches.length)}
          </div>
          ${freight.instructions ? `<div class="info-panel mt-16"><h4>Handling instructions</h4><p class="small" style="margin:0">${SF.escapeHtml(freight.instructions)}</p></div>` : ''}
        </div>
        ${bookings.length ? `<div class="detail-section">
          <h4>${SF.icon('clipboard-list')} Applications & bookings</h4>
          <div class="table-wrap"><table class="data"><thead><tr><th>Booking</th><th>Driver</th><th>Score</th><th>Status</th></tr></thead><tbody>
            ${bookings.map((b) => `<tr><td class="mono">${SF.escapeHtml(b.id)}</td><td>${SF.escapeHtml(SF.userName(b.operatorId))}</td><td>${b.score}%</td><td>${SF.statusBadge(b.status)}</td></tr>`).join('')}
          </tbody></table></div>
        </div>` : ''}
        <p class="inline-note mt-12">${SF.icon('flask-conical')} Distances, scores and availability are reference values.</p>`;
      return SF.modal({
        title: 'Freight request details',
        subtitle: freight.id + ' · ' + freight.title,
        wide: true,
        body,
        footer: `<button type="button" class="btn btn-secondary" data-close>Close</button>${o.footer || ''}`
      });
    },

    bindCopy(root) {
      SF.$$('[data-copy]', root || document).forEach((btn) => {
        if (btn.dataset.copyBound) return;
        btn.dataset.copyBound = '1';
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          SF.copy(btn.getAttribute('data-copy'), btn.getAttribute('data-copy-label') || 'Value');
        });
      });
    },

    dueTone(days) {
      if (days < 0) return 'text-error';
      if (days <= 2) return 'text-warning';
      return 'text-success';
    }
  };

  SF.Page = Page;
})(window.SF);
