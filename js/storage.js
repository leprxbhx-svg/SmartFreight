/* ==========================================================================
   SmartFreight — browser data store
   The full dataset lives in localStorage. Pages read a role-scoped view so
   real owner/driver accounts do not see the administrator's sample records.
   ========================================================================== */
(function (SF) {
  'use strict';

  const COLLECTIONS = ['users', 'vehicles', 'freights', 'bookings', 'activities', 'notifications'];
  const PREFIX = { users: 'U', vehicles: 'VH', freights: 'FR', bookings: 'BK', activities: 'AC', notifications: 'NT' };
  let raw = null;
  let view = null;
  let current = null;
  let hydrated = false;
  const listeners = [];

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

  function scopedView(source, user) {
    const base = {
      version: source.version,
      meta: source.meta,
      users: [],
      vehicles: [],
      freights: [],
      bookings: [],
      activities: [],
      notifications: []
    };
    if (!user) return base;

    if (user.role === 'admin') {
      return Object.assign({}, source, { users: source.users.map(publicUser) });
    }

    const realIds = new Set(source.users.filter((u) => !u.sample).map((u) => u.id));

    if (user.role === 'business') {
      const freights = source.freights.filter((f) => f.businessId === user.id);
      const bookings = source.bookings.filter((b) => b.businessId === user.id);
      const bookingFreightIds = new Set(bookings.map((b) => b.freightId));
      return {
        version: source.version,
        meta: source.meta,
        users: source.users
          .filter((u) => u.id === user.id || (u.role === 'operator' && !u.sample))
          .map(publicUser),
        vehicles: source.vehicles.filter((v) => realIds.has(v.operatorId)),
        freights: freights.filter((f) => f.businessId === user.id || bookingFreightIds.has(f.id)),
        bookings,
        activities: source.activities.filter((a) => a.actorId === user.id),
        notifications: source.notifications.filter((n) => n.userId === user.id)
      };
    }

    if (user.role === 'operator') {
      const myBookings = source.bookings.filter((b) => b.operatorId === user.id);
      const bookedFreightIds = new Set(myBookings.map((b) => b.freightId));
      return {
        version: source.version,
        meta: source.meta,
        users: source.users
          .filter((u) => u.id === user.id || (u.role === 'business' && !u.sample))
          .map(publicUser),
        vehicles: source.vehicles.filter((v) => v.operatorId === user.id),
        freights: source.freights.filter((f) =>
          bookedFreightIds.has(f.id) || (f.status === 'open' && realIds.has(f.businessId))
        ),
        bookings: myBookings,
        activities: source.activities.filter((a) => a.actorId === user.id),
        notifications: source.notifications.filter((n) => n.userId === user.id)
      };
    }

    return Object.assign({}, base, { users: [publicUser(user)] });
  }

  function notifyListeners() {
    window.dispatchEvent(new CustomEvent('sf:data', { detail: { at: Date.now() } }));
    listeners.forEach((fn) => { try { fn(view); } catch (err) { console.error(err); } });
  }

  function persist() {
    if (SF.Api && typeof SF.Api.persist === 'function') SF.Api.persist();
  }

  function recompute() {
    view = scopedView(raw || emptyData(), current);
    hydrated = !!raw;
    return view;
  }

  const Store = {
    COLLECTIONS,

    init() {
      if (!raw) raw = emptyData();
      if (!view) recompute();
      return view;
    },

    hydrated() { return hydrated; },

    /** Replace the full dataset and the signed-in user. */
    setRaw(data, user) {
      raw = normalize(data);
      current = user && user.active !== false ? user : null;
      recompute();
      notifyListeners();
      return view;
    },

    /** Backwards-compatible alias used by older page code. */
    hydrate(data) {
      raw = normalize(data);
      recompute();
      notifyListeners();
      return view;
    },

    raw() { return raw || emptyData(); },

    data() { this.init(); return view; },

    all(collection) {
      this.init();
      return view[collection] || [];
    },

    find(collection, id) {
      return this.all(collection).find((x) => x.id === id) || null;
    },

    where(collection, fn) {
      return this.all(collection).filter(fn);
    },

    insert(collection, record) {
      this.init();
      const rec = Object.assign({}, record);
      if (!rec.id) rec.id = SF.uid(PREFIX[collection] || 'REC');
      if (!rec.createdAt) rec.createdAt = new Date().toISOString();
      rec.updatedAt = rec.updatedAt || rec.createdAt;
      raw[collection].unshift(rec);
      recompute();
      persist();
      notifyListeners();
      return rec;
    },

    update(collection, id, patch) {
      this.init();
      const idx = raw[collection].findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const stamped = Object.assign({}, patch, { updatedAt: new Date().toISOString() });
      raw[collection][idx] = Object.assign({}, raw[collection][idx], stamped);
      recompute();
      persist();
      notifyListeners();
      return raw[collection][idx];
    },

    /** Update the stored record without adding a mutation marker. */
    applyLocal(collection, id, patch) {
      return this.update(collection, id, patch);
    },

    remove(collection, id) {
      this.init();
      const before = raw[collection].length;
      raw[collection] = raw[collection].filter((x) => x.id !== id);
      if (raw[collection].length === before) return false;
      recompute();
      persist();
      notifyListeners();
      return true;
    },

    upsert(collection, record) {
      const existing = record.id && this.find(collection, record.id);
      return existing ? this.update(collection, record.id, record) : this.insert(collection, record);
    },

    save() { recompute(); persist(); notifyListeners(); },

    exportAll() {
      const source = current && current.role === 'admin' ? (raw || emptyData()) : (view || emptyData());
      const copy = JSON.parse(JSON.stringify(source));
      copy.users = (copy.users || []).map(publicUser);
      copy.exportedAt = new Date().toISOString();
      return copy;
    },

    /* ------------------------------ Session ------------------------------ */
    setCurrentUser(user) {
      current = user && user.active !== false ? user : null;
      if (raw) recompute();
      notifyListeners();
    },

    currentUser() {
      return current && current.active !== false ? current : null;
    },

    userBookings(userId, role) {
      return this.where('bookings', (b) => (role === 'operator' ? b.operatorId === userId : b.businessId === userId));
    },

    userFreights(userId, role) {
      if (role === 'operator') {
        const ids = new Set(this.where('bookings', (b) => b.operatorId === userId).map((b) => b.freightId));
        return this.where('freights', (f) => ids.has(f.id));
      }
      if (role === 'business') return this.where('freights', (f) => f.businessId === userId);
      return this.all('freights');
    },

    activeBookingFor(vehicleId, ignoreBookingId) {
      return this.where('bookings', (b) =>
        b.vehicleId === vehicleId &&
        b.id !== ignoreBookingId &&
        ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status)
      )[0] || null;
    },

    operatorVehicles(operatorId) {
      return this.where('vehicles', (v) => v.operatorId === operatorId);
    },

    freightBookings(freightId) {
      return this.where('bookings', (b) => b.freightId === freightId && !['cancelled', 'rejected'].includes(b.status));
    },

    log(entry) {
      const user = this.currentUser();
      const rec = Object.assign({
        ts: new Date().toISOString(),
        type: 'system',
        icon: 'activity',
        message: ''
      }, entry || {});
      if (user) {
        rec.actorId = user.id;
        rec.actorName = user.company || user.name;
        rec.role = user.role;
      }
      rec.id = rec.id || SF.uid('AC');
      this.insert('activities', rec);
      return rec;
    },

    notify(userId, payload) {
      const rec = Object.assign({
        userId,
        title: 'Notification',
        message: '',
        icon: 'bell',
        ts: new Date().toISOString(),
        read: false,
        link: '#'
      }, payload || {});
      rec.id = rec.id || SF.uid('NT');
      this.insert('notifications', rec);
      return rec;
    },

    markNotificationsRead(userId) {
      this.init();
      let changed = false;
      raw.notifications.forEach((n) => {
        if (n.userId === userId && !n.read) { n.read = true; changed = true; }
      });
      if (changed) {
        recompute();
        persist();
        notifyListeners();
      }
    },

    unreadCount(userId) {
      return this.where('notifications', (n) => n.userId === userId && !n.read).length;
    },

    userNotifications(userId) {
      return this.all('notifications').filter((n) => n.userId === userId).slice(0, 20);
    },

    stats() {
      const users = this.all('users');
      const vehicles = this.all('vehicles');
      const freights = this.all('freights');
      const bookings = this.all('bookings');
      const delivered = bookings.filter((b) => b.status === 'delivered');
      const active = bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status));
      return {
        totalUsers: users.length,
        businesses: users.filter((u) => u.role === 'business').length,
        operators: users.filter((u) => u.role === 'operator').length,
        admins: users.filter((u) => u.role === 'admin').length,
        activeUsers: users.filter((u) => u.active !== false).length,
        totalVehicles: vehicles.length,
        availableVehicles: vehicles.filter((v) => v.available).length,
        totalFreights: freights.length,
        openFreights: freights.filter((f) => f.status === 'open').length,
        totalBookings: bookings.length,
        pendingBookings: bookings.filter((b) => b.status === 'requested').length,
        confirmedBookings: bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status)).length,
        activeShipments: active.length,
        completedDeliveries: delivered.length,
        cancelledBookings: bookings.filter((b) => b.status === 'cancelled').length,
        revenue: bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'].includes(b.status))
          .reduce((sum, b) => {
            const f = freights.find((x) => x.id === b.freightId);
            return sum + (f ? Number(f.budget) || 0 : 0);
          }, 0),
        returnLoads: bookings.filter((b) => b.isReturnLoad && !['cancelled', 'rejected'].includes(b.status)).length
      };
    },

    on(fn) {
      listeners.push(fn);
      return () => {
        const i = listeners.indexOf(fn);
        if (i > -1) listeners.splice(i, 1);
      };
    }
  };

  SF.Store = Store;
})(window.SF);
