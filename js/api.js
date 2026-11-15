/* ==========================================================================
   SmartFreight — JSON API client & mutation queue
   All persistent state lives in the local Node + SQLite server.
   ========================================================================== */
(function (SF) {
  'use strict';

  let bootstrapPromise = null;
  let cachedBootstrap = null;
  let pending = [];
  let flushTimer = null;
  let flushing = false;

  function apiUrl(endpoint) {
    const base = SF.basePath() || './';
    return new URL(base + 'api/' + String(endpoint).replace(/^\/+/, ''), location.href).href;
  }

  async function request(endpoint, options) {
    const opts = Object.assign({ method: 'GET', credentials: 'same-origin' }, options || {});
    if (opts.body !== undefined && typeof opts.body !== 'string') {
      opts.body = JSON.stringify(opts.body);
      opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    }
    let response;
    try {
      response = await fetch(apiUrl(endpoint), opts);
    } catch (err) {
      const error = new Error('Cannot reach the SmartFreight server. Start it with “npm start” in the project folder.');
      error.network = true;
      throw error;
    }
    let payload = null;
    try { payload = await response.json(); } catch (err) { payload = null; }
    if (!response.ok || !payload || payload.ok === false) {
      const message = payload && payload.error ? payload.error : `Request failed (${response.status}).`;
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function hydratingToast() {
    if (SF.toast) SF.toast('Server unavailable', 'Start the local server with “npm start”, then reload this page.', 'error', { persist: true });
  }

  const Api = {
    request,

    ready(force) {
      if (force) {
        bootstrapPromise = null;
        cachedBootstrap = null;
      }
      if (!force && SF.Store.hydrated() && cachedBootstrap) return Promise.resolve(cachedBootstrap);
      if (!bootstrapPromise) {
        bootstrapPromise = request('bootstrap')
          .then((payload) => {
            cachedBootstrap = payload;
            SF.Store.hydrate(payload.data);
            SF.Store.setCurrentUser(payload.user || null);
            return payload;
          })
          .catch((err) => {
            bootstrapPromise = null;
            throw err;
          });
      }
      return bootstrapPromise;
    },

    currentBootstrap() { return cachedBootstrap; },

    async login(email, password, remember) {
      return request('auth/login', { method: 'POST', body: { email, password, remember: !!remember } });
    },

    async register(data) {
      return request('auth/register', { method: 'POST', body: data });
    },

    async adminSetup(data) {
      return request('auth/admin-setup', { method: 'POST', body: data });
    },

    async logout() {
      return request('auth/logout', { method: 'POST', body: {} });
    },

    async updateProfile(patch) {
      return request('auth/profile', { method: 'PATCH', body: patch });
    },

    async changePassword(currentPassword, newPassword) {
      return request('auth/password', { method: 'POST', body: { currentPassword, newPassword } });
    },

    async contact(data) {
      return request('contact', { method: 'POST', body: data });
    },

    async resetSampleData() {
      const payload = await request('admin/reset', { method: 'POST', body: {} });
      if (payload.data) SF.Store.hydrate(payload.data);
      if (payload.user) SF.Store.setCurrentUser(payload.user);
      return payload;
    },

    /* Queue mutations and persist them in one atomic server request. */
    enqueue(op) {
      pending.push(op);
      if (!flushTimer) {
        flushTimer = setTimeout(() => {
          flushTimer = null;
          this.flush();
        }, 0);
      }
    },

    async flush() {
      if (flushing || !pending.length) return;
      if (!SF.Store.currentUser()) {
        pending = [];
        return;
      }
      flushing = true;
      const ops = pending.splice(0, pending.length);
      try {
        await request('mutate', {
          method: 'POST',
          body: { ops },
          keepalive: true
        });
      } catch (err) {
        console.error('SmartFreight: change was not saved', err);
        if (SF.toast) {
          SF.toast('Change not saved', err.message || 'The server rejected this change.', 'error', { duration: 6000 });
        }
        try {
          const payload = await request('bootstrap');
          cachedBootstrap = payload;
          SF.Store.hydrate(payload.data);
          SF.Store.setCurrentUser(payload.user || null);
        } catch (syncErr) { /* server is unreachable; keep the local view */ }
      } finally {
        flushing = false;
        if (pending.length) this.enqueueFlush();
      }
    },

    enqueueFlush() {
      if (!flushTimer) {
        flushTimer = setTimeout(() => {
          flushTimer = null;
          this.flush();
        }, 0);
      }
    },

    showConnectionError(host, err) {
      hydratingToast();
      const target = host || document.getElementById('pageContent') || document.getElementById('sf-shell');
      if (!target) return;
      target.innerHTML = `<div class="card" style="max-width:640px;margin:60px auto;text-align:center">
        <div class="card-body">
          <div class="es-icon" style="margin:0 auto 14px">${SF.icon('server-off')}</div>
          <h3>The SmartFreight server is not running</h3>
          <p class="muted">This app now stores accounts and freight in a local SQLite database. Start the server, then reload.</p>
          <pre class="mono" style="text-align:left;background:#f6f6f8;padding:12px;border-radius:8px;overflow:auto">cd C:\\OpenCode\\SmartFeright
npm start</pre>
          <p class="small muted">Open <b>http://localhost:8080/</b> after the server starts.</p>
          <button type="button" class="btn" onclick="location.reload()">Reload</button>
          ${err && err.message ? `<p class="tiny muted mt-12">${SF.escapeHtml(err.message)}</p>` : ''}
        </div>
      </div>`;
      SF.icons();
    }
  };

  SF.Api = Api;
})(window.SF);
