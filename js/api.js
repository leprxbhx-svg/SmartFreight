/* ==========================================================================
   SmartFreight — browser storage adapter
   This build is a pure front end. All records and the signed-in session are
   stored in this browser's localStorage; there is no server process.
   ========================================================================== */
(function (SF) {
  'use strict';

  const DATA_KEY = 'smartfreight.data.v1';
  const SESSION_KEY = 'smartfreight.session.v1';
  let bootstrapPromise = null;
  let cachedBootstrap = null;
  let seedPromise = null;

  const COLLECTIONS = ['users', 'vehicles', 'freights', 'bookings', 'activities', 'notifications'];

  function nowIso() { return new Date().toISOString(); }

  function emptyData() {
    const data = { version: 0, meta: { sample: true } };
    COLLECTIONS.forEach((key) => { data[key] = []; });
    return data;
  }

  function normalize(data) {
    const next = Object.assign(emptyData(), data || {});
    COLLECTIONS.forEach((key) => { if (!Array.isArray(next[key])) next[key] = []; });
    next.version = Number(next.version) || 1;
    next.meta = next.meta || { sample: true };
    return next;
  }

  function publicUser(user) {
    if (!user) return null;
    const copy = Object.assign({}, user);
    delete copy.password;
    delete copy.passwordHash;
    delete copy.passwordSalt;
    return copy;
  }

  function adminUsers(raw) {
    return raw.users.filter((u) => u.role === 'admin' && !u.sample);
  }

  function readRaw() {
    try {
      const text = localStorage.getItem(DATA_KEY);
      if (!text) return null;
      return normalize(JSON.parse(text));
    } catch (err) {
      console.warn('SmartFreight: stored data could not be read.', err);
      return null;
    }
  }

  function writeRaw(raw) {
    raw.version = (Number(raw.version) || 1) + 1;
    raw.meta = raw.meta || { sample: true };
    raw.meta.updatedAt = nowIso();
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(raw));
    } catch (err) {
      console.error('SmartFreight: could not save to browser storage.', err);
      if (SF.toast) SF.toast('Storage full', 'The browser could not save this change. Export a backup and remove old data.', 'error', { duration: 7000 });
    }
    return raw;
  }

  function sessionId() {
    try { return localStorage.getItem(SESSION_KEY); } catch (err) { return null; }
  }

  function setSessionId(id) {
    try {
      if (id) localStorage.setItem(SESSION_KEY, id);
      else localStorage.removeItem(SESSION_KEY);
    } catch (err) { /* storage may be blocked */ }
  }

  function findRawUser(raw, id) {
    if (!id) return null;
    const user = raw.users.find((u) => u.id === id) || null;
    return user && user.active !== false ? user : null;
  }

  function ensureSeedScript() {
    if (typeof SF.buildSeedData === 'function') return Promise.resolve();
    if (seedPromise) return seedPromise;
    seedPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = (SF.basePath() || './') + 'data/demo-data.js';
      script.async = true;
      script.onload = () => {
        if (typeof SF.buildSeedData === 'function') resolve();
        else reject(new Error('The starter dataset did not load.'));
      };
      script.onerror = () => reject(new Error('The starter dataset could not be loaded.'));
      document.head.appendChild(script);
    });
    return seedPromise;
  }

  function seededData() {
    const seeded = typeof SF.buildSeedData === 'function' ? SF.buildSeedData() : emptyData();
    const raw = normalize(seeded);
    raw.users = raw.users.map((u) => {
      const copy = Object.assign({}, u, { sample: true });
      delete copy.password;
      delete copy.passwordHash;
      delete copy.passwordSalt;
      return copy;
    });
    raw.meta = Object.assign({ seededAt: nowIso(), sample: true, name: 'SmartFreight sample dataset' }, raw.meta || {});
    return raw;
  }

  function bytesToHex(bytes) {
    return Array.prototype.map.call(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function fallbackHash(text) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ c, 0x85ebca6b) >>> 0;
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }

  async function hashPassword(password, salt) {
    const text = String(salt || '') + ':' + String(password || '');
    try {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        const data = new TextEncoder().encode(text);
        const digest = await window.crypto.subtle.digest('SHA-256', data);
        return bytesToHex(new Uint8Array(digest));
      }
    } catch (err) { /* fall back below */ }
    return fallbackHash(text);
  }

  function randomSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      return bytesToHex(bytes);
    }
    return String(Date.now()) + Math.random().toString(16).slice(2);
  }

  function cleanEmail(value) {
    return String(value || '').trim().toLowerCase();
  }

  function bad(message) { return Promise.reject(new Error(message)); }

  function bootstrap(raw, user) {
    return {
      ok: true,
      user: user ? publicUser(user) : null,
      needsAdmin: adminUsers(raw).length === 0,
      data: SF.Store.data()
    };
  }

  function activate(raw, user) {
    SF.Store.setRaw(raw, user ? publicUser(user) : null);
    if (user) setSessionId(user.id);
    else setSessionId(null);
    cachedBootstrap = bootstrap(raw, user);
    return cachedBootstrap;
  }

  function loadRawOrSeed() {
    let raw = readRaw();
    if (!raw) {
      raw = seededData();
      writeRaw(raw);
    }
    return raw;
  }

  const Api = {
    DATA_KEY,
    SESSION_KEY,

    ready(force) {
      if (force) {
        bootstrapPromise = null;
        cachedBootstrap = null;
      }
      if (!force && cachedBootstrap && SF.Store.hydrated()) return Promise.resolve(cachedBootstrap);
      if (!force && bootstrapPromise) return bootstrapPromise;
      bootstrapPromise = ensureSeedScript()
        .then(() => {
          const raw = loadRawOrSeed();
          let user = findRawUser(raw, sessionId());
          if (sessionId() && !user) setSessionId(null);
          if (user) {
            user.lastLoginAt = user.lastLoginAt || nowIso();
          }
          const payload = activate(raw, user);
          return payload;
        })
        .catch((err) => {
          bootstrapPromise = null;
          throw err;
        });
      return bootstrapPromise;
    },

    currentBootstrap() { return cachedBootstrap; },

    async login(email, password, remember) {
      await ensureSeedScript();
      const raw = loadRawOrSeed();
      const user = raw.users.find((u) => cleanEmail(u.email) === cleanEmail(email) && !u.sample && u.active !== false);
      if (!user || !user.passwordHash) return bad('Email or password is incorrect.');
      const hash = await hashPassword(password, user.passwordSalt || '');
      if (hash !== user.passwordHash) return bad('Email or password is incorrect.');
      user.lastLoginAt = nowIso();
      writeRaw(raw);
      if (remember) setSessionId(user.id);
      else setSessionId(user.id);
      activate(raw, user);
      return { ok: true, user: publicUser(user) };
    },

    async register(data) {
      await ensureSeedScript();
      const raw = loadRawOrSeed();
      const role = data.role === 'operator' ? 'operator' : 'business';
      const email = cleanEmail(data.email);
      if (!email) return bad('Enter a valid email address.');
      if (raw.users.some((u) => cleanEmail(u.email) === email)) return bad('An account with this email already exists.');
      const password = String(data.password || '');
      if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) {
        return bad('Use at least 8 characters including one letter and one number.');
      }
      const salt = randomSalt();
      const user = {
        id: SF.uid('U'),
        name: String(data.name || '').trim(),
        email,
        phone: String(data.phone || '').trim(),
        role,
        company: String(data.company || '').trim(),
        city: String(data.city || '').trim(),
        details: String(data.details || '').trim(),
        sample: false,
        active: true,
        createdAt: nowIso(),
        lastLoginAt: nowIso(),
        passwordSalt: salt,
        passwordHash: await hashPassword(password, salt)
      };
      raw.users.push(user);
      writeRaw(raw);
      activate(raw, user);
      return { ok: true, user: publicUser(user) };
    },

    async adminSetup(data) {
      await ensureSeedScript();
      const raw = loadRawOrSeed();
      if (adminUsers(raw).length) return bad('An administrator account already exists.');
      const email = cleanEmail(data.email);
      if (!email) return bad('Enter a valid email address.');
      if (raw.users.some((u) => cleanEmail(u.email) === email && !u.sample)) return bad('An account with this email already exists.');
      const salt = randomSalt();
      const user = {
        id: SF.uid('U'),
        name: String(data.name || '').trim(),
        email,
        phone: String(data.phone || '').trim(),
        role: 'admin',
        company: String(data.company || 'SmartFreight Platform').trim(),
        city: String(data.city || 'Coimbatore').trim(),
        details: String(data.details || 'Platform administrator.').trim(),
        sample: false,
        active: true,
        createdAt: nowIso(),
        lastLoginAt: nowIso(),
        passwordSalt: salt,
        passwordHash: await hashPassword(data.password, salt)
      };
      raw.users.push(user);
      writeRaw(raw);
      activate(raw, user);
      return { ok: true, user: publicUser(user) };
    },

    async logout() {
      setSessionId(null);
      const raw = readRaw() || seededData();
      SF.Store.setRaw(raw, null);
      cachedBootstrap = bootstrap(raw, null);
      bootstrapPromise = Promise.resolve(cachedBootstrap);
      return { ok: true };
    },

    async updateProfile(patch) {
      const raw = loadRawOrSeed();
      const session = findRawUser(raw, sessionId());
      if (!session) return bad('Sign in to update your profile.');
      const allowed = ['name', 'company', 'phone', 'city', 'details', 'prefs', 'gstin'];
      const next = {};
      allowed.forEach((key) => {
        if (Object.prototype.hasOwnProperty.call(patch || {}, key)) next[key] = patch[key];
      });
      Object.assign(session, next, { updatedAt: nowIso() });
      writeRaw(raw);
      activate(raw, session);
      return { ok: true, user: publicUser(session) };
    },

    async changePassword(currentPassword, newPassword) {
      const raw = loadRawOrSeed();
      const session = findRawUser(raw, sessionId());
      if (!session) return bad('Sign in to change your password.');
      const currentHash = await hashPassword(currentPassword, session.passwordSalt || '');
      if (currentHash !== session.passwordHash) return bad('The current password is incorrect.');
      if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(String(newPassword || ''))) {
        return bad('Use at least 8 characters including one letter and one number.');
      }
      session.passwordSalt = randomSalt();
      session.passwordHash = await hashPassword(newPassword, session.passwordSalt);
      session.updatedAt = nowIso();
      writeRaw(raw);
      return { ok: true };
    },

    async contact(data) {
      await ensureSeedScript();
      const raw = loadRawOrSeed();
      const name = String((data && data.name) || 'Guest').trim() || 'Guest';
      const email = String((data && data.email) || '').trim();
      const subject = String((data && data.subject) || 'General enquiry').trim();
      const message = String((data && data.message) || '').trim().slice(0, 500);
      raw.activities.unshift({
        id: SF.uid('AC'),
        ts: nowIso(),
        type: 'contact',
        icon: 'mail',
        actorName: name,
        role: 'guest',
        message: `sent a contact message (${subject}): ${message}`,
        ref: email
      });
      adminUsers(raw).forEach((admin) => {
        raw.notifications.unshift({
          id: SF.uid('NT'),
          userId: admin.id,
          title: 'New contact message',
          message: `${name}${email ? ' (' + email + ')' : ''}: ${subject} — ${message.slice(0, 140)}`,
          icon: 'mail',
          ts: nowIso(),
          read: false,
          link: '#'
        });
      });
      writeRaw(raw);
      SF.Store.setRaw(raw, SF.Store.currentUser());
      cachedBootstrap = bootstrap(raw, SF.Store.currentUser());
      return { ok: true };
    },

    async resetSampleData() {
      const raw = loadRawOrSeed();
      const session = findRawUser(raw, sessionId());
      if (!session || session.role !== 'admin') return bad('Only an administrator can reset the sample data.');
      const fresh = seededData();
      const admin = Object.assign({}, session);
      fresh.users = fresh.users.concat([admin]);
      fresh.activities = [{
        id: SF.uid('AC'),
        ts: nowIso(),
        type: 'system',
        icon: 'database-backup',
        actorId: admin.id,
        actorName: admin.company || admin.name,
        role: 'admin',
        message: 'reset the sample dataset. Registered owner and driver accounts were removed.'
      }].concat(fresh.activities.slice(0, 7));
      writeRaw(fresh);
      activate(fresh, admin);
      return { ok: true, data: SF.Store.data(), user: publicUser(admin) };
    },

    /* Persist the current full dataset (not the role-scoped view). */
    persist() {
      const raw = SF.Store.raw();
      if (!raw) return;
      writeRaw(raw);
      cachedBootstrap = bootstrap(raw, SF.Store.currentUser());
    },

    /* Mutation queue retained as a no-op for older page code. */
    enqueue() { /* browser storage is written synchronously by SF.Store */ },
    async flush() { /* nothing to flush */ },
    enqueueFlush() { /* nothing to flush */ },

    showConnectionError(host, err) {
      const target = host || document.getElementById('pageContent') || document.getElementById('sf-shell');
      if (!target) return;
      target.innerHTML = `<div class="card" style="max-width:640px;margin:60px auto;text-align:center">
        <div class="card-body">
          <div class="es-icon" style="margin:0 auto 14px">${SF.icon('database')}</div>
          <h3>Browser storage is unavailable</h3>
          <p class="muted">SmartFreight saves accounts and freight in this browser. Enable site storage/localStorage, then reload.</p>
          <button type="button" class="btn" onclick="location.reload()">Reload</button>
          ${err && err.message ? `<p class="tiny muted mt-12">${SF.escapeHtml(err.message)}</p>` : ''}
        </div>
      </div>`;
      SF.icons();
    }
  };

  SF.Api = Api;
})(window.SF);
