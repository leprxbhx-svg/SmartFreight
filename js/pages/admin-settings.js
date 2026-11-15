/* ==========================================================================
   SmartFreight — admin: data settings, account settings and data controls
   ========================================================================== */
(function (SF) {
  'use strict';

  const ROUTE_CACHE_KEY = 'smartfreight.routecache.v1';

  function routeCacheCount() {
    try {
      const raw = localStorage.getItem(ROUTE_CACHE_KEY);
      if (!raw) return 0;
      const parsed = JSON.parse(raw);
      return Object.keys(parsed || {}).length;
    } catch (e) {
      return 0;
    }
  }

  function downloadBackup() {
    const data = SF.Store.exportAll();
    data.note = 'SmartFreight local backup. Password hashes are never included in this export.';
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartfreight-backup-${SF.toISODate(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    SF.toast('Backup downloaded', 'A JSON copy of the dataset was saved to your downloads folder.', 'success');
  }

  function openReset(user) {
    const stats = SF.Store.stats();
    const modal = SF.modal({
      title: 'Reset all data?',
      subtitle: 'This restores the starter SmartFreight dataset',
      narrow: true,
      body: `
        <div class="notice warning">${SF.icon('alert-triangle')}<div><b>This cannot be undone.</b> All registered owner and driver accounts will be removed, and every freight, vehicle and booking will be replaced by the starter records. Your administrator account stays signed in.</div></div>
        <div class="detail-grid mt-16">
          ${SF.detailItem('Users', SF.num(stats.totalUsers))}
          ${SF.detailItem('Freight', SF.num(stats.totalFreights))}
          ${SF.detailItem('Bookings', SF.num(stats.totalBookings))}
          ${SF.detailItem('Vehicles', SF.num(stats.totalVehicles))}
        </div>
        <div class="field mt-16">
          <label class="label" for="resetConfirm">Type <b class="mono">RESET</b> to confirm <span class="req">*</span></label>
          <input class="input" id="resetConfirm" type="text" autocomplete="off" spellcheck="false" placeholder="RESET" aria-describedby="resetHint">
          <div class="help-text" id="resetHint">The confirmation is case-insensitive. Export a backup first if you need to keep existing records.</div>
        </div>
        <p class="inline-note">${SF.icon('info')} You will stay signed in as the current administrator after the reset.</p>`,
      footer: `<button type="button" class="btn btn-secondary" data-close>Cancel</button>
        <button type="button" class="btn btn-danger" data-confirm disabled>${SF.icon('rotate-ccw')} Reset all data</button>`
    });

    const input = modal.el.querySelector('#resetConfirm');
    const confirmBtn = modal.el.querySelector('[data-confirm]');
    input.addEventListener('input', () => {
      confirmBtn.disabled = input.value.trim().toUpperCase() !== 'RESET';
    });
    modal.el.querySelector('[data-close]').addEventListener('click', () => modal.close());
    confirmBtn.addEventListener('click', async () => {
      if (input.value.trim().toUpperCase() !== 'RESET') return;
      SF.setBusy(confirmBtn, true);
      try {
        await SF.Api.resetSampleData();
        modal.close();
        SF.toast('Data reset', 'The starter dataset has been restored. Reloading…', 'success');
        setTimeout(() => location.reload(), 650);
      } catch (err) {
        SF.setBusy(confirmBtn, false);
        SF.toast('Reset failed', err.message || 'The server rejected the reset.', 'error');
      }
    });
    setTimeout(() => input.focus(), 80);
  }

  async function clearRouteCache(api) {
    const count = routeCacheCount();
    const ok = await SF.confirm({
      title: 'Clear route cache?',
      message: 'Cached road-route responses from the public OSRM routing service will be removed from this computer.',
      confirmText: 'Clear route cache',
      cancelText: 'Keep cache',
      icon: 'map-off',
      note: count
        ? `${count} cached route${count === 1 ? '' : 's'} will be deleted. Maps will fall back to a clearly labelled straight-line estimate until new routes load.`
        : 'There are no cached routes on this computer right now.'
    });
    if (!ok) return;
    try { localStorage.removeItem(ROUTE_CACHE_KEY); } catch (e) { /* storage may be blocked */ }
    SF.Store.log({
      type: 'system', icon: 'map-off', actorName: SF.Store.currentUser()?.company || 'Administrator',
      role: 'admin', message: `cleared ${count} cached route${count === 1 ? '' : 's'} from the map cache.`
    });
    SF.toast('Route cache cleared', count ? `${count} cached route${count === 1 ? '' : 's'} removed from this computer.` : 'The route cache was already empty.', 'success');
    api.render();
  }

  function render(sessionUser, api) {
    const user = SF.Store.find('users', sessionUser.id) || sessionUser;
    const data = SF.Store.data();
    const stats = SF.Store.stats();
    const cacheCount = routeCacheCount();
    const payloadKb = Math.max(1, Math.round(JSON.stringify(data).length / 1024));
    const seeded = data.meta && data.meta.seededAt;

    const prefs = [
      { key: 'notifyEmail', label: 'Administrator email alerts', desc: 'Receive an in-app copy of new registrations and moderation issues in a real deployment.', icon: 'mail', default: true },
      { key: 'weeklyDigest', label: 'Weekly platform digest', desc: 'A summary of users, freight, bookings and delivery performance every Monday.', icon: 'calendar-days', default: true },
      { key: 'autoWatch', label: 'Highlight deactivated accounts', desc: 'Show deactivated accounts in the moderation queue on the platform overview.', icon: 'user-x', default: true }
    ];
    const prefValue = (key, fallback) => (user.prefs && typeof user.prefs[key] === 'boolean' ? user.prefs[key] : fallback);

    const html = `
      ${SF.pageHead({
        title: 'Platform settings',
        subtitle: 'Manage the administrator account, inspect stored data and reset the local dataset to its starter records.',
        icon: 'settings',
        actions: `<button type="button" class="btn btn-secondary" id="settingsExportBtn">${SF.icon('database-backup')} Export JSON</button>
                  <button type="button" class="btn btn-outline-danger" id="openResetBtn">${SF.icon('rotate-ccw')} Reset all data</button>`
      })}

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Dataset size', value: payloadKb + ' KB', icon: 'database', foot: `${SF.icon('layers')} SQLite database on this computer` }),
        SF.statCard({ label: 'Users and vehicles', value: `${SF.num(stats.totalUsers)} / ${SF.num(stats.totalVehicles)}`, icon: 'users', tone: 'blue', foot: `${SF.icon('truck')} ${stats.availableVehicles} vehicles available` }),
        SF.statCard({ label: 'Freight and bookings', value: `${SF.num(stats.totalFreights)} / ${SF.num(stats.totalBookings)}`, icon: 'package', tone: 'green', foot: `${SF.icon('clock')} ${stats.pendingBookings} pending applications` }),
        SF.statCard({ label: 'Route cache', value: SF.num(cacheCount) + ' routes', icon: 'map', tone: 'amber', foot: `${SF.icon('info')} OSRM responses cached on this computer` })
      ])}

      <div class="grid-main mt-16">
        <div class="stack">
          <form class="card" id="adminProfileForm" novalidate>
            <div class="card-head">
              <div><h3>Administrator account</h3><p>Details shown in the top bar and activity log</p></div>
              <span class="badge badge-burgundy">${SF.icon('shield-check')} Administrator</span>
            </div>
            <div class="card-body">
              <div class="field-row">
                <div class="field">
                  <label class="label" for="adminCompany">Organisation <span class="req">*</span></label>
                  <input class="input" id="adminCompany" name="company" type="text" maxlength="70" value="${SF.attr(user.company || '')}" data-validate="required|min:2|max:70" data-error="Enter the organisation name shown in the admin console.">
                  <div class="field-error" role="alert"></div>
                </div>
                <div class="field">
                  <label class="label" for="adminName">Contact name <span class="req">*</span></label>
                  <input class="input" id="adminName" name="name" type="text" maxlength="60" value="${SF.attr(user.name || '')}" data-validate="required|min:2|max:60" data-error="Enter the administrator contact name.">
                  <div class="field-error" role="alert"></div>
                </div>
              </div>
              <div class="field-row">
                <div class="field">
                  <label class="label" for="adminEmail">Sign-in email</label>
                  <input class="input" id="adminEmail" name="email" type="email" value="${SF.attr(user.email || '')}" readonly aria-readonly="true">
                  <div class="help-text">Your sign-in email is fixed. Contact the server owner if it must change.</div>
                </div>
                <div class="field">
                  <label class="label" for="adminPhone">Phone <span class="req">*</span></label>
                  <input class="input" id="adminPhone" name="phone" type="tel" maxlength="20" value="${SF.attr(user.phone || '')}" data-validate="required|phone" data-error="Enter a phone number with at least 8 digits.">
                  <div class="field-error" role="alert"></div>
                </div>
              </div>
              <div class="field-row">
                <div class="field">
                  <label class="label" for="adminCity">Primary city <span class="req">*</span></label>
                  <select class="select" id="adminCity" name="city" data-validate="required" data-error="Select a city.">
                    ${SF.cityNames.map((c) => `<option value="${c}" ${user.city === c ? 'selected' : ''}>${c}</option>`).join('')}
                  </select>
                  <div class="field-error" role="alert"></div>
                </div>
                <div class="field">
                  <label class="label" for="adminRole">Role</label>
                  <input class="input" id="adminRole" type="text" value="Platform administrator" readonly>
                </div>
              </div>
              <div class="field">
                <label class="label" for="adminDetails">Profile note <span class="hint">optional</span></label>
                <textarea class="textarea" id="adminDetails" name="details" maxlength="400" data-validate="max:400" placeholder="Responsibilities, contact hours or operational notes…">${SF.escapeHtml(user.details || '')}</textarea>
                <div class="field-error" role="alert"></div>
              </div>
              <div class="form-actions">
                <button type="reset" class="btn btn-secondary">Reset changes</button>
                <button type="submit" class="btn" id="saveAdminProfile">${SF.icon('save')} Save account</button>
              </div>
            </div>
          </form>

          <form class="card" id="adminPasswordForm" novalidate>
            <div class="card-head"><div><h3>Change password</h3><p>Hashed with scrypt on the local server</p></div></div>
            <div class="card-body">
              <div class="field-row">
                <div class="field">
                  <label class="label" for="adminCurrentPassword">Current password <span class="req">*</span></label>
                  <input class="input" id="adminCurrentPassword" name="currentPassword" type="password" autocomplete="current-password" data-validate="required" data-error="Enter your current password.">
                  <div class="field-error" role="alert"></div>
                </div>
                <div class="field">
                  <label class="label" for="adminNewPassword">New password <span class="req">*</span></label>
                  <input class="input" id="adminNewPassword" name="newPassword" type="password" autocomplete="new-password" data-validate="required|min:8" data-error="Use at least 8 characters.">
                  <div class="field-error" role="alert"></div>
                </div>
              </div>
              <div class="field">
                <label class="label" for="adminConfirmPassword">Confirm new password <span class="req">*</span></label>
                <input class="input" id="adminConfirmPassword" name="confirmPassword" type="password" autocomplete="new-password" data-validate="required" data-error="Repeat the new password.">
                <div class="field-error" role="alert"></div>
              </div>
              <div class="notice warning">${SF.icon('shield-alert')}<div><b>Local app.</b> Passwords are hashed in the SQLite database, but this is still a single-machine app rather than a public production service.</div></div>
              <button type="submit" class="btn btn-block mt-12">${SF.icon('key-round')} Update password</button>
            </div>
          </form>

          <section class="card">
            <div class="card-head"><div><h3>Administrator preferences</h3><p>Stored with your account</p></div></div>
            <div class="card-body">
              ${prefs.map((p) => `
                <div class="setting-row">
                  <div class="flex gap-10 items-start">
                    <span class="lr-icon" style="background:var(--burgundy-tint);color:var(--burgundy);width:32px;height:32px">${SF.icon(p.icon)}</span>
                    <div><p class="sr-title">${SF.escapeHtml(p.label)}</p><p class="sr-desc">${SF.escapeHtml(p.desc)}</p></div>
                  </div>
                  <button type="button" class="switch" role="switch" aria-checked="${prefValue(p.key, p.default)}" aria-label="${SF.attr(p.label)}" data-admin-pref="${p.key}"></button>
                </div>`).join('')}
              <p class="inline-note mt-12">${SF.icon('info')} No email is sent by this app. Preferences are stored with your account.</p>
            </div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card-head">
              <div><h3>Stored data</h3><p>SQLite database on this computer</p></div>
              <span class="badge ${data.meta && data.meta.sample ? 'badge-success' : 'badge-warning'}">${SF.icon('database')} ${data.meta && data.meta.sample ? 'Starter dataset' : 'Live data'}</span>
            </div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Dataset version', String(data.version || 1))}
                ${SF.detailItem('Approx. size', payloadKb + ' KB')}
                ${SF.detailItem('Seeded at', seeded ? SF.fmtDateTime(seeded) : '—')}
                ${SF.detailItem('Database', 'server/smartfreight.db', 'mono')}
                ${SF.detailItem('Users', SF.num(stats.totalUsers))}
                ${SF.detailItem('Vehicles', SF.num(stats.totalVehicles))}
                ${SF.detailItem('Freight', SF.num(stats.totalFreights))}
                ${SF.detailItem('Bookings', SF.num(stats.totalBookings))}
              </div>
              <div class="divider"></div>
              <div class="flex gap-8 flex-wrap">
                <button type="button" class="btn btn-secondary btn-sm" id="settingsExportBtnInline">${SF.icon('download')} Export JSON</button>
                <button type="button" class="btn btn-outline-danger btn-sm" id="resetInlineBtn">${SF.icon('rotate-ccw')} Reset data</button>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Map route cache</h3><p>OSRM responses cached on this computer</p></div></div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Cached routes', SF.num(cacheCount))}
                ${SF.detailItem('Cache key', SF.escapeHtml(ROUTE_CACHE_KEY), 'mono')}
              </div>
              <p class="small muted mt-12">Clearing the cache does not change freight, bookings or accounts. Maps will use freshly requested routes or the clearly labelled straight-line estimate.</p>
              <button type="button" class="btn btn-secondary btn-sm mt-12" id="clearRouteCacheBtn">${SF.icon('map-off')} Clear route cache</button>
            </div>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>Limitations</h3><p>Read before relying on the data</p></div></div>
            <div class="card-body stack-sm">
              <p class="small" style="margin:0">${SF.icon('shield-check')} <b>Authentication:</b> passwords are scrypt-hashed and sessions are HttpOnly cookies on the local server. The server binds to localhost only.</p>
              <p class="small" style="margin:0">${SF.icon('database')} <b>Data:</b> records live in a SQLite file on this computer. Back it up by exporting JSON.</p>
              <p class="small" style="margin:0">${SF.icon('map')} <b>Maps:</b> vehicle positions are simulated, never live GPS. Routes use OSRM or a labelled estimate.</p>
              <p class="small" style="margin:0">${SF.icon('calculator')} <b>Analytics:</b> revenue, fuel and CO₂ figures are illustrative estimates with stated assumptions.</p>
              <div class="divider"></div>
              <a class="btn btn-secondary btn-block" href="${SF.basePath()}about.html#scope">${SF.icon('info')} Read the application scope</a>
            </div>
          </section>
        </div>
      </div>

      
    `;

    setTimeout(() => {
      const profileForm = document.getElementById('adminProfileForm');
      profileForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const check = SF.validateForm(profileForm);
        if (!check.valid) {
          SF.toast('Account not saved', 'Fix the highlighted fields.', 'error');
          return;
        }
        const btn = document.getElementById('saveAdminProfile');
        SF.setBusy(btn, true);
        const res = await SF.Auth.updateProfile({
          company: check.data.company,
          name: check.data.name,
          phone: check.data.phone,
          city: check.data.city,
          details: check.data.details
        });
        SF.setBusy(btn, false);
        if (!res.ok) {
          SF.toast('Account not saved', res.error, 'error');
          return;
        }
        SF.toast('Account saved', 'Administrator details were updated on the server.', 'success');
        api.refresh();
      });
      profileForm?.addEventListener('reset', () => setTimeout(() => SF.clearErrors(profileForm), 0));

      const passwordForm = document.getElementById('adminPasswordForm');
      passwordForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const check = SF.validateForm(passwordForm, (form) => {
          const values = SF.formData(form);
          const errors = {};
          if (values.newPassword && values.newPassword === values.currentPassword) errors.newPassword = 'Choose a password different from the current one.';
          if (values.newPassword !== values.confirmPassword) errors.confirmPassword = 'The passwords do not match.';
          return errors;
        });
        if (!check.valid) {
          SF.toast('Password not changed', 'Check the highlighted fields.', 'error');
          return;
        }
        const btn = passwordForm.querySelector('[type="submit"]');
        SF.setBusy(btn, true);
        const res = await SF.Auth.changePassword(check.data.currentPassword, check.data.newPassword);
        SF.setBusy(btn, false);
        if (!res.ok) {
          SF.fieldError(document.getElementById('adminCurrentPassword').closest('.field'), res.error);
          SF.toast('Password not changed', res.error, 'error');
          return;
        }
        passwordForm.reset();
        SF.clearErrors(passwordForm);
        SF.toast('Password updated', 'Use the new password next time you sign in.', 'success');
      });

      SF.$$('[data-admin-pref]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-admin-pref');
          const next = btn.getAttribute('aria-checked') !== 'true';
          btn.setAttribute('aria-checked', String(next));
          const latest = SF.Store.find('users', user.id) || user;
          const nextPrefs = Object.assign({}, latest.prefs || {});
          nextPrefs[key] = next;
          SF.Store.update('users', user.id, { prefs: nextPrefs });
          const def = prefs.find((p) => p.key === key);
          SF.toast('Preference updated', `${def ? def.label : 'Setting'} is now ${next ? 'on' : 'off'}.`, 'success');
        });
      });

      document.getElementById('openResetBtn')?.addEventListener('click', () => openReset(user));
      document.getElementById('resetInlineBtn')?.addEventListener('click', () => openReset(user));
      document.getElementById('settingsExportBtn')?.addEventListener('click', downloadBackup);
      document.getElementById('settingsExportBtnInline')?.addEventListener('click', downloadBackup);
      document.getElementById('clearRouteCacheBtn')?.addEventListener('click', () => clearRouteCache(api));
    }, 0);

    return html;
  }

  SF.Page.boot('admin', render);
})(window.SF);
