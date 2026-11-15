/* ==========================================================================
   SmartFreight — operator: company profile & account settings
   ========================================================================== */
(function (SF) {
  'use strict';

  const PREFS = [
    { key: 'notifyMatches', label: 'New freight match alerts', desc: 'Be notified when a newly posted request scores strongly for one of your vehicles.', icon: 'sparkles', default: true },
    { key: 'notifyBookings', label: 'Booking decision updates', desc: 'Know immediately when an owner confirms or declines one of your applications.', icon: 'clipboard-check', default: true },
    { key: 'notifySms', label: 'SMS alerts', desc: 'Receive a text for urgent pickup and delivery changes in a real deployment.', icon: 'smartphone', default: false },
    { key: 'weeklyDigest', label: 'Weekly earnings digest', desc: 'A summary of delivered trips, pipeline value and route performance every Monday.', icon: 'calendar-days', default: true }
  ];

  function prefValue(user, key, fallback) {
    return user.prefs && typeof user.prefs[key] === 'boolean' ? user.prefs[key] : fallback;
  }

  function render(sessionUser, api) {
    const user = SF.Store.find('users', sessionUser.id) || sessionUser;
    const vehicles = SF.Vehicles.forOperator(user.id);
    const counts = SF.Vehicles.countsFor(user.id);
    const bookings = SF.Booking.forOperator(user.id);
    const earnings = SF.Booking.earnings(user.id);
    const delivered = bookings.filter((b) => b.status === 'delivered');

    const html = `
      ${SF.pageHead({
        title: 'Driver profile',
        subtitle: 'Keep your transport owner details current so owners can verify your fleet and reach the right contact.',
        icon: 'user-round',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}operator/vehicles.html">${SF.icon('container')} My vehicles</a>
                  <a class="btn" href="${SF.basePath()}operator/available-freight.html">${SF.icon('package-search')} Find freight</a>`
      })}

      <section class="profile-head">
        <span class="profile-av">${SF.initials(user.company || user.name)}</span>
        <div>
          <h2>${SF.escapeHtml(user.company || user.name)}</h2>
          <p>${SF.escapeHtml(user.name)} · ${SF.escapeHtml(user.email)}</p>
          <div class="ph-meta">
            <span class="badge badge-burgundy">${SF.icon('truck')} Driver</span>
            <span class="badge badge-outline">${SF.icon('map-pin')} ${SF.escapeHtml(user.city || 'City not set')}</span>
            <span class="badge badge-success">${SF.icon('check-circle-2')} Active</span>
            <span class="badge badge-outline">${SF.icon('calendar')} Member since ${SF.fmtDate(user.createdAt)}</span>
          </div>
        </div>
        <div class="ph-actions">
          <button type="button" class="btn btn-secondary" data-copy="${SF.attr(user.email)}" data-copy-label="Email">${SF.icon('copy')} Copy email</button>
          <a class="btn btn-secondary" href="${SF.basePath()}contact.html">${SF.icon('life-buoy')} Support</a>
        </div>
      </section>

      ${SF.Page.statGrid([
        SF.statCard({ label: 'Fleet size', value: SF.num(counts.total), icon: 'container', foot: `${SF.icon('route')} ${SF.num(counts.capacity)} t combined capacity` }),
        SF.statCard({ label: 'Available vehicles', value: SF.num(counts.available), icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('pause-circle')} ${counts.total - counts.available} unavailable` }),
        SF.statCard({ label: 'Active trips', value: SF.num(counts.activeBookings), icon: 'truck', tone: 'blue', foot: `${SF.icon('navigation')} In the delivery pipeline` }),
        SF.statCard({ label: 'Delivered value', value: SF.moneyShort(earnings.gross), icon: 'wallet', tone: 'amber', foot: `${SF.icon('check-circle-2')} ${delivered.length} completed trip${delivered.length === 1 ? '' : 's'}` })
      ])}

      <div class="grid-main mt-16">
        <div class="stack">
          <form class="card" id="operatorProfileForm" novalidate>
            <div class="card-head">
              <div><h3>Company details</h3><p>Shown to owners reviewing your applications</p></div>
              <span class="badge badge-outline">${SF.icon('pencil')} Editable</span>
            </div>
            <div class="card-body">
              <div class="field-row">
                <div class="field">
                  <label class="label" for="company">Company name <span class="req">*</span></label>
                  <input class="input" id="company" name="company" type="text" maxlength="70" value="${SF.attr(user.company || '')}" data-validate="required|min:2|max:70" data-error="Enter your registered business name.">
                  <div class="field-error" role="alert"></div>
                </div>
                <div class="field">
                  <label class="label" for="name">Contact name <span class="req">*</span></label>
                  <input class="input" id="name" name="name" type="text" maxlength="60" value="${SF.attr(user.name || '')}" data-validate="required|min:2|max:60" data-error="Enter the primary contact name.">
                  <div class="field-error" role="alert"></div>
                </div>
              </div>
              <div class="field-row">
                <div class="field">
                  <label class="label" for="email">Email address</label>
                  <input class="input" id="email" name="email" type="email" value="${SF.attr(user.email || '')}" readonly aria-readonly="true">
                  <div class="help-text">The sign-in email is fixed. Register a new account to use a different address.</div>
                </div>
                <div class="field">
                  <label class="label" for="phone">Phone <span class="req">*</span></label>
                  <input class="input" id="phone" name="phone" type="tel" maxlength="20" value="${SF.attr(user.phone || '')}" data-validate="required|phone" data-error="Enter a phone number with at least 8 digits.">
                  <div class="field-error" role="alert"></div>
                </div>
              </div>
              <div class="field-row">
                <div class="field">
                  <label class="label" for="city">Base city <span class="req">*</span></label>
                  <select class="select" id="city" name="city" data-validate="required" data-error="Select your main operating city.">
                    ${SF.cityNames.map((c) => `<option value="${c}" ${user.city === c ? 'selected' : ''}>${c}</option>`).join('')}
                  </select>
                  <div class="field-error" role="alert"></div>
                </div>
                <div class="field">
                  <label class="label" for="gstin">GSTIN <span class="hint">optional</span></label>
                  <input class="input" id="gstin" name="gstin" type="text" maxlength="15" value="${SF.attr(user.gstin || '')}" placeholder="33AABCS1429B1ZX" style="text-transform:uppercase">
                  <div class="help-text">No tax verification is performed.</div>
                </div>
              </div>
              <div class="field">
                <label class="label" for="details">About your fleet <span class="hint">optional</span></label>
                <textarea class="textarea" id="details" name="details" maxlength="400" data-validate="max:400" placeholder="Vehicle types, regions served, loading equipment, certifications…">${SF.escapeHtml(user.details || '')}</textarea>
                <div class="field-error" role="alert"></div>
              </div>
              <div class="form-actions">
                <button type="reset" class="btn btn-secondary">Reset changes</button>
                <button type="submit" class="btn" id="saveOperatorProfile">${SF.icon('save')} Save profile</button>
              </div>
            </div>
          </form>

          <section class="card">
            <div class="card-head"><div><h3>Notification preferences</h3><p>Stored on this computer for the platform only</p></div></div>
            <div class="card-body">
              ${PREFS.map((p) => `
                <div class="setting-row">
                  <div class="flex gap-10 items-start">
                    <span class="lr-icon" style="background:var(--burgundy-tint);color:var(--burgundy);width:32px;height:32px">${SF.icon(p.icon)}</span>
                    <div><p class="sr-title">${SF.escapeHtml(p.label)}</p><p class="sr-desc">${SF.escapeHtml(p.desc)}</p></div>
                  </div>
                  <button type="button" class="switch" role="switch" aria-checked="${prefValue(user, p.key, p.default)}" aria-label="${SF.attr(p.label)}" data-pref="${p.key}"></button>
                </div>`).join('')}
              <p class="inline-note mt-12">${SF.icon('info')} No email or SMS is actually sent by this application. Preferences simply persist locally.</p>
            </div>
          </section>
        </div>

        <div class="stack">
          <form class="card" id="operatorPasswordForm" novalidate>
            <div class="card-head"><div><h3>Change password</h3><p>Hashed with scrypt on the local server</p></div></div>
            <div class="card-body">
              <div class="field">
                <label class="label" for="currentPassword">Current password <span class="req">*</span></label>
                <input class="input" id="currentPassword" name="currentPassword" type="password" autocomplete="current-password" data-validate="required" data-error="Enter your current password.">
                <div class="field-error" role="alert"></div>
              </div>
              <div class="field">
                <label class="label" for="newPassword">New password <span class="req">*</span></label>
                <input class="input" id="newPassword" name="newPassword" type="password" autocomplete="new-password" data-validate="required|min:8" data-error="Use at least 8 characters.">
                <div class="field-error" role="alert"></div>
              </div>
              <div class="field">
                <label class="label" for="confirmPassword">Confirm new password <span class="req">*</span></label>
                <input class="input" id="confirmPassword" name="confirmPassword" type="password" autocomplete="new-password" data-validate="required" data-error="Repeat the new password.">
                <div class="field-error" role="alert"></div>
              </div>
              <div class="notice warning">${SF.icon('shield-alert')}<div><b>Local app.</b> Passwords are hashed in the local SQLite database. Use a unique password rather than a real work credential.</div></div>
              <button type="submit" class="btn btn-block mt-12">${SF.icon('key-round')} Update password</button>
            </div>
          </form>

          <section class="card">
            <div class="card-head"><div><h3>Account snapshot</h3><p>Your activity at a glance</p></div></div>
            <div class="card-body">
              <div class="detail-grid">
                ${SF.detailItem('Account ID', SF.escapeHtml(user.id), 'mono')}
                ${SF.detailItem('Role', 'Driver')}
                ${SF.detailItem('Member since', SF.fmtDate(user.createdAt))}
                ${SF.detailItem('Vehicles', counts.total)}
                ${SF.detailItem('Total bookings', bookings.length)}
                ${SF.detailItem('Completed trips', delivered.length)}
              </div>
              <div class="divider"></div>
              <p class="small muted" style="margin:0">Need to change your sign-in email or remove this account? Ask the administrator to reset the dataset, or register a separate account.</p>
              <a class="btn btn-secondary btn-block mt-12" href="${SF.basePath()}register.html">${SF.icon('user-plus')} Register another account</a>
            </div>
          </section>
        </div>
      </div>

      
    `;

    setTimeout(() => {
      const profileForm = document.getElementById('operatorProfileForm');
      profileForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const check = SF.validateForm(profileForm);
        if (!check.valid) { SF.toast('Profile not saved', 'Fix the highlighted fields.', 'error'); return; }
        const btn = document.getElementById('saveOperatorProfile');
        SF.setBusy(btn, true);
        const d = check.data;
        const res = await SF.Auth.updateProfile({
          company: d.company, name: d.name, phone: d.phone, city: d.city,
          gstin: String(d.gstin || '').trim().toUpperCase(), details: d.details
        });
        SF.setBusy(btn, false);
        if (!res.ok) { SF.toast('Profile not saved', res.error, 'error'); return; }
        SF.toast('Profile saved', 'Your transport owner details were updated on the server.', 'success');
        api.refresh();
      });

      profileForm?.addEventListener('reset', () => setTimeout(() => SF.clearErrors(profileForm), 0));

      const passwordForm = document.getElementById('operatorPasswordForm');
      passwordForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const check = SF.validateForm(passwordForm, (form) => {
          const data = SF.formData(form);
          const errors = {};
          if (data.newPassword && data.newPassword === data.currentPassword) errors.newPassword = 'Choose a password different from your current one.';
          if (data.newPassword !== data.confirmPassword) errors.confirmPassword = 'The passwords do not match.';
          return errors;
        });
        if (!check.valid) { SF.toast('Password not changed', 'Check the highlighted fields.', 'error'); return; }
        const btn = passwordForm.querySelector('[type="submit"]');
        SF.setBusy(btn, true);
        const res = await SF.Auth.changePassword(check.data.currentPassword, check.data.newPassword);
        SF.setBusy(btn, false);
        if (!res.ok) {
          SF.fieldError(document.getElementById('currentPassword').closest('.field'), res.error);
          SF.toast('Password not changed', res.error, 'error');
          return;
        }
        passwordForm.reset();
        SF.clearErrors(passwordForm);
        SF.toast('Password updated', 'Use the new password next time you sign in.', 'success');
      });

      SF.$$('[data-pref]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-pref');
          const next = btn.getAttribute('aria-checked') !== 'true';
          btn.setAttribute('aria-checked', String(next));
          const latest = SF.Store.find('users', user.id) || user;
          const prefs = Object.assign({}, latest.prefs || {});
          prefs[key] = next;
          SF.Store.update('users', user.id, { prefs });
          const def = PREFS.find((p) => p.key === key);
          SF.toast('Preference updated', `${def ? def.label : 'Setting'} is now ${next ? 'on' : 'off'}. Nothing is actually sent in this installation.`, 'success');
        });
      });
    }, 0);

    return html;
  }

  SF.Page.boot('operator', render);
})(window.SF);
