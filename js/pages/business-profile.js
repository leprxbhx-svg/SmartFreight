/* ==========================================================================
   SmartFreight — owner: company profile & account settings
   ========================================================================== */
(function (SF) {
  'use strict';

  const PREFS = [
    { key: 'notifyEmail', label: 'Email notifications', desc: 'Receive an in-app copy of booking and tracking updates by email in a real deployment.', icon: 'mail', default: true },
    { key: 'notifySms', label: 'SMS alerts', desc: 'Get a text when a driver applies or a shipment changes stage.', icon: 'smartphone', default: false },
    { key: 'autoMatch', label: 'Notify strong matches automatically', desc: 'Ping suitable drivers when you post a freight request scoring 85 or above.', icon: 'sparkles', default: true },
    { key: 'weeklyDigest', label: 'Weekly performance digest', desc: 'A summary of spend, deliveries and open requests every Monday.', icon: 'calendar-days', default: true }
  ];

  function prefValue(user, key, fallback) {
    return user.prefs && typeof user.prefs[key] === 'boolean' ? user.prefs[key] : fallback;
  }

  function render(sessionUser, api) {
    const user = SF.Store.find('users', sessionUser.id) || sessionUser;
    const freights = SF.Freight.forBusiness(user.id);
    const bookings = SF.Booking.forBusiness(user.id);
    const active = bookings.filter((b) => SF.Booking.ACTIVE.includes(b.status));
    const delivered = bookings.filter((b) => b.status === 'delivered');
    const spend = bookings
      .filter((b) => !['cancelled', 'rejected'].includes(b.status))
      .reduce((sum, b) => {
        const f = SF.Store.find('freights', b.freightId);
        return sum + (f ? Number(f.budget) || 0 : 0);
      }, 0);

    const html = `
      ${SF.pageHead({
        title: 'Owner profile',
        subtitle: 'Keep your company and contact details current so drivers and transport partners can reach the right person.',
        icon: 'building-2',
        actions: `<a class="btn btn-secondary" href="${SF.basePath()}business/shipments.html">${SF.icon('package')} My shipments</a>
                  <a class="btn" href="${SF.basePath()}business/create-freight.html">${SF.icon('package-plus')} Create freight</a>`
      })}

      <section class="profile-head">
        <span class="profile-av">${SF.initials(user.company || user.name)}</span>
        <div>
          <h2>${SF.escapeHtml(user.company || user.name)}</h2>
          <p>${SF.escapeHtml(user.name)} · ${SF.escapeHtml(user.email)}</p>
          <div class="ph-meta">
            <span class="badge badge-burgundy">${SF.icon('briefcase')} Owner account</span>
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
        SF.statCard({ label: 'Freight requests', value: SF.num(freights.length), icon: 'package', foot: `${SF.icon('circle-dot')} ${freights.filter((f) => f.status === 'open').length} open for matching` }),
        SF.statCard({ label: 'Active shipments', value: SF.num(active.length), icon: 'truck', tone: 'blue', foot: `${SF.icon('navigation')} In the delivery pipeline` }),
        SF.statCard({ label: 'Delivered shipments', value: SF.num(delivered.length), icon: 'check-circle-2', tone: 'green', foot: `${SF.icon('history')} Completed deliveries` }),
        SF.statCard({ label: 'Committed value', value: SF.moneyShort(spend), icon: 'wallet', tone: 'amber', foot: `${SF.icon('info')} Illustrative budget total` })
      ])}

      <div class="grid-main mt-16">
        <div class="stack">
          <form class="card" id="profileForm" novalidate>
            <div class="card-head">
              <div><h3>Company details</h3><p>Shown to drivers on applications you confirm</p></div>
              <span class="badge badge-outline">${SF.icon('pencil')} Editable</span>
            </div>
            <div class="card-body">
              <div class="field-row">
                <div class="field">
                  <label class="label" for="company">Company name <span class="req">*</span></label>
                  <input class="input" id="company" name="company" type="text" maxlength="70" value="${SF.attr(user.company || '')}" data-validate="required|min:2|max:70" data-error="Enter your registered company name.">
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
                  <div class="help-text">Your sign-in email is fixed. Contact the administrator if it must change.</div>
                </div>
                <div class="field">
                  <label class="label" for="phone">Phone <span class="req">*</span></label>
                  <input class="input" id="phone" name="phone" type="tel" maxlength="20" value="${SF.attr(user.phone || '')}" data-validate="required|phone" data-error="Enter a phone number with at least 8 digits.">
                  <div class="field-error" role="alert"></div>
                </div>
              </div>
              <div class="field-row">
                <div class="field">
                  <label class="label" for="city">Primary city <span class="req">*</span></label>
                  <select class="select" id="city" name="city" data-validate="required" data-error="Select your primary operating city.">
                    ${SF.cityNames.map((c) => `<option value="${c}" ${user.city === c ? 'selected' : ''}>${c}</option>`).join('')}
                  </select>
                  <div class="field-error" role="alert"></div>
                </div>
                <div class="field">
                  <label class="label" for="roleDisplay">Account type</label>
                  <input class="input" id="roleDisplay" type="text" value="Owner · freight owner" readonly>
                </div>
              </div>
              <div class="field">
                <label class="label" for="details">About your organisation <span class="hint">optional</span></label>
                <textarea class="textarea" id="details" name="details" maxlength="400" data-validate="max:400" placeholder="What you ship, typical volumes, loading requirements…">${SF.escapeHtml(user.details || '')}</textarea>
                <div class="field-error" role="alert"></div>
              </div>
              <div class="form-actions">
                <button type="reset" class="btn btn-secondary">Reset changes</button>
                <button type="submit" class="btn" id="saveProfile">${SF.icon('save')} Save profile</button>
              </div>
            </div>
          </form>

          <section class="card">
            <div class="card-head"><div><h3>Notification preferences</h3><p>Stored with your account</p></div></div>
            <div class="card-body">
              ${PREFS.map((p) => `
                <div class="setting-row">
                  <div class="flex gap-10 items-start">
                    <span class="lr-icon" style="background:var(--burgundy-tint);color:var(--burgundy);width:32px;height:32px">${SF.icon(p.icon)}</span>
                    <div><p class="sr-title">${SF.escapeHtml(p.label)}</p><p class="sr-desc">${SF.escapeHtml(p.desc)}</p></div>
                  </div>
                  <button type="button" class="switch" role="switch" aria-checked="${prefValue(user, p.key, p.default)}" aria-label="${SF.attr(p.label)}" data-pref="${p.key}"></button>
                </div>`).join('')}
              <p class="inline-note mt-12">${SF.icon('info')} No email or SMS is actually sent by this app. Preferences persist with your account.</p>
            </div>
          </section>
        </div>

        <div class="stack">
          <form class="card" id="passwordForm" novalidate>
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
                ${SF.detailItem('Role', 'Owner')}
                ${SF.detailItem('Member since', SF.fmtDate(user.createdAt))}
                ${SF.detailItem('Open requests', freights.filter((f) => f.status === 'open').length)}
                ${SF.detailItem('Total bookings', bookings.length)}
                ${SF.detailItem('Delivered', delivered.length)}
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
      const profileForm = document.getElementById('profileForm');
      profileForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const check = SF.validateForm(profileForm);
        if (!check.valid) { SF.toast('Profile not saved', 'Fix the highlighted fields.', 'error'); return; }
        const btn = document.getElementById('saveProfile');
        SF.setBusy(btn, true);
        const d = check.data;
        const res = await SF.Auth.updateProfile({
          company: d.company, name: d.name, phone: d.phone, city: d.city, details: d.details
        });
        SF.setBusy(btn, false);
        if (!res.ok) { SF.toast('Profile not saved', res.error, 'error'); return; }
        SF.toast('Profile saved', 'Your company details were updated on the server.', 'success');
        api.refresh();
      });

      profileForm?.addEventListener('reset', () => setTimeout(() => SF.clearErrors(profileForm), 0));

      const passwordForm = document.getElementById('passwordForm');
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
          const current = btn.getAttribute('aria-checked') === 'true';
          const next = !current;
          btn.setAttribute('aria-checked', String(next));
          const latest = SF.Store.find('users', user.id) || user;
          const prefs = Object.assign({}, latest.prefs || {});
          prefs[key] = next;
          SF.Store.update('users', user.id, { prefs });
          const def = PREFS.find((p) => p.key === key);
          SF.toast('Preference updated', `${def ? def.label : 'Setting'} is now ${next ? 'on' : 'off'}.`, 'success');
        });
      });
    }, 0);

    return html;
  }

  SF.Page.boot('business', render);
})(window.SF);
