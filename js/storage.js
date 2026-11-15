/* ==========================================================================
   SmartFreight — server-backed data cache
   Reads are synchronous from the hydrated cache; writes are applied locally
   and queued to the local SQLite API in atomic batches.
   ========================================================================== */
(function (SF) {
  'use strict';

  const COLLECTIONS = ['users', 'vehicles', 'freights', 'bookings', 'activities', 'notifications'];
  const PREFIX = { users: 'U', vehicles: 'VH', freights: 'FR', bookings: 'BK', activities: 'AC', notifications: 'NT' };
  let cache = null;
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

  function notifyListeners() {
    window.dispatchEvent(new CustomEvent('sf:data', { detail: { at: Date.now() } }));
    listeners.forEach((fn) => { try { fn(cache); } catch (err) { console.error(err); } });
  }

  function applyLocal(collection, mutate) {
    Store.init();
    mutate(cache[collection]);
    notifyListeners();
  }

  const Store = {
    COLLECTIONS,

    init() {
      if (!cache) cache = emptyData();
      return cache;
    },

    hydrate(data) {
      cache = normalize(data);
      hydrated = true;
      notifyListeners();
      return cache;
    },

    hydrated() { return hydrated; },

    data() { return this.init(); },

    all(collection) {
      this.init();
      return cache[collection] || [];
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
      cache[collection].unshift(rec);
      notifyListeners();
      SF.Api.enqueue({ type: 'insert', collection, record: rec });
      return rec;
    },

    update(collection, id, patch) {
      this.init();
      const idx = cache[collection].findIndex((x) => x.id === id);
      if (idx === -1) return null;
      const stamped = Object.assign({}, patch, { updatedAt: new Date().toISOString() });
      cache[collection][idx] = Object.assign({}, cache[collection][idx], stamped);
      notifyListeners();
      SF.Api.enqueue({ type: 'update', collection, id, patch: stamped });
      return cache[collection][idx];
    },

    /* Update the in-memory cache without sending another mutation. */
    applyLocal(collection, id, patch) {
      const idx = this.all(collection).findIndex((x) => x.id === id);
      if (idx === -1) return null;
      cache[collection][idx] = Object.assign({}, cache[collection][idx], patch);
      notifyListeners();
      return cache[collection][idx];
    },

    remove(collection, id) {
      this.init();
      const before = cache[collection].length;
      cache[collection] = cache[collection].filter((x) => x.id !== id);
      if (cache[collection].length === before) return false;
      notifyListeners();
      SF.Api.enqueue({ type: 'remove', collection, id });
      return true;
    },

    upsert(collection, record) {
      const existing = record.id && this.find(collection, record.id);
      return existing ? this.update(collection, record.id, record) : this.insert(collection, record);
    },

    save() { notifyListeners(); },

    exportAll() {
      const copy = JSON.parse(JSON.stringify(this.data()));
      copy.exportedAt = new Date().toISOString();
      return copy;
    },

    /* ------------------------------ Session ------------------------------ */
    setCurrentUser(user) {
      current = user || null;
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
      cache.notifications.forEach((n) => {
        if (n.userId === userId && !n.read) { n.read = true; changed = true; }
      });
      if (changed) {
        notifyListeners();
        SF.Api.enqueue({ type: 'markRead', userId });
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
