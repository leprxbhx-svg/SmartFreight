/* ==========================================================================
   SmartFreight — local Node + SQLite server
   Serves the static prototype and a small authenticated JSON API.
   Run with: npm start
   ========================================================================== */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
let Database = null;
try { Database = require('better-sqlite3'); } catch (err) { Database = null; }
const seedModule = require('../data/demo-data.js');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);
const DB_PATH = process.env.SF_DB || path.join(__dirname, 'smartfreight.db');
const COOKIE = 'sf_session';
const SESSION_DAYS = 30;
const SESSION_HOURS = 24;

const PREFIX = { users: 'U', vehicles: 'VH', freights: 'FR', bookings: 'BK', activities: 'AC', notifications: 'NT' };
const COLLECTIONS = Object.keys(PREFIX);
const ROLE_VALUES = ['business', 'operator', 'admin'];

/* ------------------------------- Database -------------------------------- */
const USE_SQLITE = !!Database;
let db = null;
const memorySessions = new Map();
let memoryState = null;

if (USE_SQLITE) {
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      version INTEGER NOT NULL DEFAULT 1,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
  `);
}

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

function buildInitialState() {
  const seeded = seedModule.buildSeedData();
  const state = {
    version: 1,
    meta: {
      seededAt: new Date().toISOString(),
      sample: true,
      name: 'SmartFreight sample dataset'
    },
    users: seeded.users.map((u) => {
      const copy = Object.assign({}, u, { sample: true });
      delete copy.password;
      delete copy.passwordHash;
      return copy;
    }),
    vehicles: seeded.vehicles,
    freights: seeded.freights,
    bookings: seeded.bookings,
    activities: seeded.activities,
    notifications: seeded.notifications
  };
  return normalizeState(state);
}

function normalizeState(data) {
  COLLECTIONS.forEach((key) => { if (!Array.isArray(data[key])) data[key] = []; });
  data.version = Number(data.version) || 1;
  data.meta = data.meta || { sample: true, seededAt: new Date().toISOString() };
  if (!Array.isArray(data.sessions)) data.sessions = [];
  return data;
}

function readState() {
  if (USE_SQLITE) {
    const row = db.prepare('SELECT data FROM state WHERE id = 1').get();
    if (!row) return null;
    try { return normalizeState(JSON.parse(row.data)); } catch (err) {
      console.error('SmartFreight: stored state was corrupt, rebuilding sample data.', err);
      return null;
    }
  }
  return memoryState;
}

function writeState(next) {
  next.version = (Number(next.version) || 1) + 1;
  next.meta.updatedAt = new Date().toISOString();
  if (USE_SQLITE) {
    db.prepare(`
      INSERT INTO state (id, version, data, updated_at) VALUES (1, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET version = excluded.version, data = excluded.data, updated_at = excluded.updated_at
    `).run(next.version, JSON.stringify(next), next.meta.updatedAt);
  } else {
    memoryState = next;
  }
  state = next;
  return state;
}

let state = readState();
if (!state) {
  state = normalizeState(buildInitialState());
  state.version = 0;
  writeState(state);
}
if (!state) {
  state = normalizeState(buildInitialState());
  state.version = 0;
  writeState(state);
}

/* -------------------------------- Helpers -------------------------------- */
function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function newId(prefix, collection) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let out = '';
    for (let i = 0; i < 6; i += 1) out += chars[crypto.randomInt(chars.length)];
    const id = `${prefix}-${out}`;
    if (!state[collection].some((row) => row.id === id)) return id;
  }
  return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(password, parts[1], 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (err) {
    return false;
  }
}

function publicUser(user) {
  if (!user) return null;
  const copy = Object.assign({}, user);
  delete copy.password;
  delete copy.passwordHash;
  return copy;
}

function displayName(user) {
  return user.company || user.name || 'SmartFreight user';
}

function addActivity(actor, entry) {
  const record = Object.assign({
    id: newId('AC', 'activities'),
    ts: new Date().toISOString(),
    type: 'system',
    icon: 'activity',
    message: ''
  }, entry, {
    actorId: actor ? actor.id : null,
    actorName: actor ? displayName(actor) : 'SmartFreight',
    role: actor ? actor.role : 'system'
  });
  state.activities.unshift(record);
  state.activities = state.activities.slice(0, 120);
  return record;
}

function notify(userId, payload) {
  if (!state.users.some((u) => u.id === userId)) return null;
  const record = Object.assign({
    id: newId('NT', 'notifications'),
    userId,
    title: 'Notification',
    message: '',
    icon: 'bell',
    ts: new Date().toISOString(),
    read: false,
    link: '#'
  }, payload || {});
  state.notifications.unshift(record);
  return record;
}

function adminUsers() {
  return state.users.filter((u) => u.role === 'admin' && !u.sample);
}

/* -------------------------------- Sessions ------------------------------- */
function cleanupSessions() {
  if (USE_SQLITE) db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  else { const now = Date.now(); for (const [k,v] of memorySessions) if (v.expires <= now) memorySessions.delete(k); }
}

function createSession(userId, remember) {
  cleanupSessions();
  const token = randomToken();
  const expires = Date.now() + (remember ? SESSION_DAYS * 86400000 : SESSION_HOURS * 3600000);
  if (USE_SQLITE) db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(sha256(token), userId, new Date().toISOString(), expires);
  else memorySessions.set(sha256(token), { userId, expires });
  const maxAge = remember ? `; Max-Age=${SESSION_DAYS * 86400}` : '';
  return { token, cookie: `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${maxAge}` };
}

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  });
  return out;
}

function currentUser(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token) return null;
  let row = null;
  if (USE_SQLITE) row = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?').get(sha256(token));
  else { const m = memorySessions.get(sha256(token)); if (m) row = { user_id: m.userId, expires_at: m.expires }; }
  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    if (USE_SQLITE) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token)); else memorySessions.delete(sha256(token));
    return null;
  }
  const user = state.users.find((u) => u.id === row.user_id);
  if (!user || user.active === false || user.sample) return null;
  return user;
}

function destroySession(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) { if (USE_SQLITE) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token)); else memorySessions.delete(sha256(token)); }
}

/* -------------------------------- Scoping -------------------------------- */
function scopedData(user) {
  if (!user) {
    return {
      version: state.version, meta: state.meta, users: [], vehicles: [],
      freights: [], bookings: [], activities: [], notifications: []
    };
  }

  if (user.role === 'admin') {
    return Object.assign({}, state, { users: state.users.map(publicUser) });
  }

  const realIds = new Set(state.users.filter((u) => !u.sample).map((u) => u.id));

  if (user.role === 'business') {
    const freights = state.freights.filter((f) => f.businessId === user.id);
    const bookings = state.bookings.filter((b) => b.businessId === user.id);
    const bookingFreightIds = new Set(bookings.map((b) => b.freightId));
    const vehicles = state.vehicles.filter((v) => realIds.has(v.operatorId));
    const users = state.users
      .filter((u) => u.id === user.id || (u.role === 'operator' && !u.sample))
      .map(publicUser);
    return {
      version: state.version,
      meta: state.meta,
      users,
      vehicles,
      freights: freights.filter((f) => f.businessId === user.id || bookingFreightIds.has(f.id)),
      bookings,
      activities: state.activities.filter((a) => a.actorId === user.id),
      notifications: state.notifications.filter((n) => n.userId === user.id)
    };
  }

  if (user.role === 'operator') {
    const myBookings = state.bookings.filter((b) => b.operatorId === user.id);
    const bookedFreightIds = new Set(myBookings.map((b) => b.freightId));
    const freights = state.freights.filter((f) =>
      bookedFreightIds.has(f.id) || (f.status === 'open' && realIds.has(f.businessId))
    );
    const users = state.users
      .filter((u) => u.id === user.id || (u.role === 'business' && !u.sample))
      .map(publicUser);
    return {
      version: state.version,
      meta: state.meta,
      users,
      vehicles: state.vehicles.filter((v) => v.operatorId === user.id),
      freights,
      bookings: myBookings,
      activities: state.activities.filter((a) => a.actorId === user.id),
      notifications: state.notifications.filter((n) => n.userId === user.id)
    };
  }

  return {
    version: state.version, meta: state.meta, users: [publicUser(user)], vehicles: [],
    freights: [], bookings: [], activities: [], notifications: []
  };
}

/* ---------------------------- Mutations/rules ---------------------------- */
const USER_SELF_FIELDS = ['name', 'company', 'phone', 'city', 'details', 'prefs', 'gstin'];
const VEHICLE_FIELDS = ['reg', 'type', 'capacity', 'available', 'location', 'routes', 'notes', 'driverName', 'driverPhone', 'insuranceExpiry', 'fitnessExpiry'];
const FREIGHT_FIELDS = ['title', 'pickupCity', 'deliveryCity', 'pickupAddress', 'deliveryAddress', 'cargoType', 'weight', 'vehicleType', 'pickupDate', 'deadline', 'budget', 'instructions', 'status', 'cancellationReason', 'cancelledAt'];
const BOOKING_STAGES = ['requested', 'confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'];
const CANCELLABLE = ['requested', 'confirmed', 'vehicle_assigned'];

function ensure(condition, message, status) {
  if (!condition) {
    const err = new Error(message);
    err.status = status || 400;
    throw err;
  }
}

function pick(source, fields) {
  const out = {};
  fields.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(source, key)) out[key] = source[key];
  });
  return out;
}

function applyInsert(actor, op, draft) {
  const collection = op.collection;
  ensure(COLLECTIONS.includes(collection), 'Unknown collection.');
  let record = Object.assign({}, op.record || {});
  ensure(record && typeof record === 'object', 'Invalid record.');
  delete record.password;
  delete record.passwordHash;
  if (!record.id) record.id = newId(PREFIX[collection], collection);
  ensure(typeof record.id === 'string' && record.id.length <= 40, 'Invalid record id.');
  ensure(!draft[collection].some((row) => row.id === record.id), 'That record id already exists.');
  if (!record.createdAt) record.createdAt = new Date().toISOString();
  record.updatedAt = record.createdAt;

  if (collection === 'users') {
    ensure(false, 'Accounts must be created through registration.', 403);
  }

  if (collection === 'vehicles') {
    ensure(actor.role === 'operator' || actor.role === 'admin', 'Only driver accounts can add vehicles.', 403);
    record = Object.assign(record, pick(record, VEHICLE_FIELDS));
    record.operatorId = actor.role === 'admin' && record.operatorId ? record.operatorId : actor.id;
    ensure(record.reg && record.type && Number(record.capacity) > 0, 'Vehicle registration, type and capacity are required.');
    ensure(!draft.vehicles.some((v) => v.reg && v.reg.toLowerCase() === String(record.reg).toLowerCase()), 'That registration number is already registered.');
    record.capacity = Number(record.capacity);
    record.available = record.available !== false;
  }

  if (collection === 'freights') {
    ensure(actor.role === 'business' || actor.role === 'admin', 'Only owner accounts can post freight.', 403);
    record.businessId = actor.role === 'admin' && record.businessId ? record.businessId : actor.id;
    ensure(record.title && record.pickupCity && record.deliveryCity, 'Freight title and route are required.');
    ensure(record.pickupCity !== record.deliveryCity, 'Pickup and delivery cities must differ.');
    ensure(Number(record.weight) > 0, 'Freight weight must be greater than zero.');
    record.weight = Number(record.weight);
    record.status = record.status || 'open';
  }

  if (collection === 'bookings') {
    ensure(actor.role === 'operator', 'Only driver accounts can apply for freight.', 403);
    const freight = draft.freights.find((f) => f.id === record.freightId);
    const vehicle = draft.vehicles.find((v) => v.id === record.vehicleId);
    ensure(freight, 'That freight request no longer exists.');
    ensure(vehicle && vehicle.operatorId === actor.id, 'Choose one of your own vehicles.');
    ensure(freight.status === 'open', 'This freight is no longer open for applications.');
    ensure(vehicle.available !== false, 'That vehicle is currently marked unavailable.');
    ensure(!draft.bookings.some((b) => b.vehicleId === vehicle.id && ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status)), 'That vehicle is already committed to an active booking.');
    ensure(Number(vehicle.capacity) >= Number(freight.weight), 'Your vehicle cannot safely carry this consignment.');
    ensure(!draft.bookings.some((b) => b.freightId === freight.id && b.vehicleId === vehicle.id && !['cancelled', 'rejected'].includes(b.status)), 'You already applied to this freight with that vehicle.');
    record.operatorId = actor.id;
    record.businessId = freight.businessId;
    record.status = 'requested';
    record.appliedAt = record.appliedAt || new Date().toISOString();
    record.trackingId = record.trackingId || `TRK-${String(record.id).split('-').pop()}`;
    record.score = Number(record.score) || 0;
  }

  if (collection === 'activities') {
    record.actorId = actor.id;
    record.actorName = displayName(actor);
    record.role = actor.role;
    record.ts = record.ts || new Date().toISOString();
    draft.activities.unshift(record);
    draft.activities = draft.activities.slice(0, 120);
    return;
  }

  if (collection === 'notifications') {
    ensure(draft.users.some((u) => u.id === record.userId), 'Notification recipient not found.');
    record.read = false;
    record.ts = record.ts || new Date().toISOString();
    draft.notifications.unshift(record);
    return;
  }

  draft[collection].unshift(record);
}

function applyUpdate(actor, op, draft) {
  const collection = op.collection;
  ensure(COLLECTIONS.includes(collection), 'Unknown collection.');
  const list = draft[collection];
  const index = list.findIndex((row) => row.id === op.id);
  ensure(index !== -1, 'Record not found.');
  const target = list[index];
  const patch = Object.assign({}, op.patch || {});
  delete patch.password;
  delete patch.passwordHash;
  delete patch.sample;
  delete patch.id;

  if (collection === 'users') {
    const isAdmin = actor.role === 'admin';
    const isSelf = actor.id === target.id;
    ensure(isAdmin || isSelf, 'You can only update your own account.', 403);
    if (!isAdmin) {
      Object.keys(patch).forEach((key) => {
        if (!USER_SELF_FIELDS.includes(key)) delete patch[key];
      });
    } else {
      ensure(target.id !== actor.id || patch.active !== false, 'You cannot deactivate your own administrator account.');
    }
  }

  if (collection === 'vehicles') {
    ensure(actor.role === 'admin' || target.operatorId === actor.id, 'You can only update your own vehicles.', 403);
    const allowed = pick(patch, VEHICLE_FIELDS.concat(actor.role === 'admin' ? ['operatorId'] : []));
    Object.keys(patch).forEach((key) => { delete patch[key]; });
    Object.assign(patch, allowed);
    if (patch.capacity != null) patch.capacity = Number(patch.capacity);
    if (patch.reg) {
      ensure(!draft.vehicles.some((v) => v.id !== target.id && v.reg && v.reg.toLowerCase() === String(patch.reg).toLowerCase()), 'That registration number is already registered.');
    }
  }

  if (collection === 'freights') {
    const isOwner = target.businessId === actor.id;
    const operatorBooking = actor.role === 'operator' && draft.bookings.some((b) =>
      b.freightId === target.id && b.operatorId === actor.id && !['cancelled', 'rejected'].includes(b.status)
    );
    ensure(actor.role === 'admin' || isOwner || operatorBooking, 'You can only update freight you own or are delivering.', 403);
    const allowed = pick(patch, actor.role === 'operator' && !isOwner && actor.role !== 'admin'
      ? ['status', 'deliveredAt']
      : FREIGHT_FIELDS);
    Object.keys(patch).forEach((key) => { delete patch[key]; });
    Object.assign(patch, allowed);
  }

  if (collection === 'bookings') {
    const isOperator = target.operatorId === actor.id;
    const freight = draft.freights.find((f) => f.id === target.freightId);
    const isFreightOwner = freight && freight.businessId === actor.id;
    ensure(actor.role === 'admin' || isOperator || isFreightOwner, 'You are not part of this booking.', 403);

    const allowedBookingFields = ['status', 'driverName', 'driverPhone', 'assignedAt', 'vehicleAssignedAt', 'pickedUpAt', 'inTransitAt', 'deliveredAt', 'cancelledAt', 'cancelReason', 'cancellationReason', 'cancelBy', 'rejectedAt', 'rejectionReason', 'notes', 'timeline'];
    const allowed = pick(patch, allowedBookingFields);
    Object.keys(patch).forEach((key) => { delete patch[key]; });
    Object.assign(patch, allowed);

    if (patch.status && patch.status !== target.status) {
      const from = target.status;
      const to = patch.status;
      if (to === 'confirmed') {
        ensure(isFreightOwner || actor.role === 'admin', 'Only the freight owner can confirm this application.', 403);
        ensure(from === 'requested', 'Only a requested application can be confirmed.');
        ensure(!draft.bookings.some((b) => b.id !== target.id && b.freightId === target.freightId && b.status === 'confirmed'), 'Another application is already confirmed for this freight.');
        const vehicle = draft.vehicles.find((v) => v.id === target.vehicleId);
        ensure(vehicle && vehicle.available !== false, 'The selected vehicle is no longer available.');
        target.confirmedAt = patch.confirmedAt || new Date().toISOString();
      } else if (to === 'rejected') {
        ensure((isFreightOwner && from === 'requested') || actor.role === 'admin', 'Only the freight owner can decline applications.', 403);
      } else if (to === 'cancelled') {
        ensure(CANCELLABLE.includes(from), 'This booking can no longer be cancelled.');
        ensure(patch.cancelReason || patch.cancellationReason, 'A cancellation reason is required.');
        target.cancelledAt = patch.cancelledAt || new Date().toISOString();
      } else if (['vehicle_assigned', 'picked_up', 'in_transit', 'delivered'].includes(to)) {
        ensure(isOperator || actor.role === 'admin', 'Only the assigned driver account can advance delivery.', 403);
        const order = ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'];
        ensure(order.indexOf(to) === order.indexOf(from) + 1, 'Delivery stages must be completed in order.');
        if (to === 'vehicle_assigned') {
          ensure((patch.driverName || target.driverName) && (patch.driverPhone || target.driverPhone), 'Assign a driver name and phone number first.');
        }
      } else {
        ensure(false, 'Unsupported booking status.');
      }
    }
  }

  if (collection === 'activities') {
    ensure(actor.role === 'admin', 'Activity records are append-only.', 403);
  }

  if (collection === 'notifications') {
    ensure(target.userId === actor.id || actor.role === 'admin', 'You can only update your own notifications.', 403);
    const allowed = pick(patch, ['read']);
    Object.keys(patch).forEach((key) => { delete patch[key]; });
    Object.assign(patch, allowed);
  }

  patch.updatedAt = new Date().toISOString();
  list[index] = Object.assign({}, target, patch);
}

function applyRemove(actor, op, draft) {
  const collection = op.collection;
  ensure(COLLECTIONS.includes(collection), 'Unknown collection.');
  const row = draft[collection].find((r) => r.id === op.id);
  ensure(row, 'Record not found.');
  if (collection === 'users') {
    ensure(actor.role === 'admin', 'Only administrators can remove accounts.', 403);
    ensure(row.id !== actor.id, 'You cannot remove your own administrator account.');
  } else if (collection === 'vehicles') {
    ensure(actor.role === 'admin' || row.operatorId === actor.id, 'You can only remove your own vehicles.', 403);
    const inUse = draft.bookings.some((b) => b.vehicleId === row.id && ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status));
    ensure(!inUse, 'This vehicle is assigned to an active booking.');
  } else if (collection === 'freights' || collection === 'bookings') {
    ensure(actor.role === 'admin', 'Use cancellation instead of deleting freight or bookings.', 403);
  } else {
    ensure(actor.role === 'admin' || row.userId === actor.id, 'You cannot remove this record.', 403);
  }
  draft[collection] = draft[collection].filter((r) => r.id !== op.id);
}

function applyMutationBatch(actor, ops) {
  ensure(Array.isArray(ops) && ops.length && ops.length <= 200, 'No changes were provided.');
  const draft = JSON.parse(JSON.stringify(state));
  ops.forEach((op) => {
    ensure(op && typeof op === 'object', 'Invalid change.');
    if (op.type === 'insert') applyInsert(actor, op, draft);
    else if (op.type === 'update') applyUpdate(actor, op, draft);
    else if (op.type === 'remove') applyRemove(actor, op, draft);
    else if (op.type === 'markRead') {
      const target = op.userId || actor.id;
      ensure(target === actor.id || actor.role === 'admin', 'You can only mark your own notifications read.');
      draft.notifications.forEach((n) => { if (n.userId === target) n.read = true; });
    } else {
      ensure(false, 'Unsupported change type.');
    }
  });
  draft.meta.updatedAt = new Date().toISOString();
  writeState(draft);
}

/* --------------------------------- HTTP ---------------------------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
};

function sendJson(res, status, payload, headers) {
  const body = JSON.stringify(payload);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  }, headers || {}));
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 3 * 1024 * 1024) {
        reject(Object.assign(new Error('Request is too large.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (err) {
        reject(Object.assign(new Error('Invalid JSON body.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch (err) { return false; }
}

async function handleApi(req, res, pathname) {
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method)) {
    return sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
  }
  if (req.method !== 'GET' && !sameOrigin(req)) {
    return sendJson(res, 403, { ok: false, error: 'Cross-origin request blocked.' });
  }

  const user = currentUser(req);

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, database: path.basename(DB_PATH), users: state.users.length });
  }

  if (req.method === 'GET' && pathname === '/api/bootstrap') {
    return sendJson(res, 200, {
      ok: true,
      user: publicUser(user),
      needsAdmin: adminUsers().length === 0,
      data: scopedData(user)
    });
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    ensure(email && password, 'Enter your email and password.');
    const account = state.users.find((u) => String(u.email || '').toLowerCase() === email);
    ensure(account && !account.sample, 'Email or password is incorrect.', 401);
    ensure(account.active !== false, 'This account has been deactivated by an administrator.', 403);
    ensure(account.passwordHash && verifyPassword(password, account.passwordHash), 'Email or password is incorrect.', 401);
    const session = createSession(account.id, !!body.remember);
    account.lastLoginAt = new Date().toISOString();
    addActivity(account, { type: 'auth', icon: 'log-in', message: 'signed in.' });
    writeState(state);
    return sendJson(res, 200, { ok: true, user: publicUser(account) }, { 'Set-Cookie': session.cookie });
  }

  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await readBody(req);
    const role = String(body.role || '');
    ensure(role === 'business' || role === 'operator', 'Choose Owner or Driver as your account type.');
    const name = String(body.name || '').trim();
    const company = String(body.company || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const city = String(body.city || '').trim();
    const password = String(body.password || '');
    const details = String(body.details || '').trim().slice(0, 400);

    ensure(name.length >= 2, 'Enter your full name.');
    ensure(company.length >= 2, 'Enter your company or fleet name.');
    ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.');
    ensure(phone.replace(/\D/g, '').length >= 8, 'Enter a phone number with at least 8 digits.');
    ensure(city.length >= 2, 'Select your primary city.');
    ensure(password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password), 'Use at least 8 characters including a letter and a number.');
    ensure(!state.users.some((u) => String(u.email || '').toLowerCase() === email), 'An account with this email already exists. Try signing in instead.');

    const account = {
      id: newId('U', 'users'),
      name,
      company,
      email,
      phone,
      city,
      details,
      role,
      active: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString()
    };
    account.passwordHash = hashPassword(password);
    state.users.push(account);
    addActivity(account, {
      type: 'user',
      icon: 'user-plus',
      message: role === 'business' ? 'registered an owner account.' : 'registered a driver account.'
    });
    adminUsers().forEach((admin) => {
      notify(admin.id, {
        title: 'New account registered',
        message: `${displayName(account)} registered as ${role === 'business' ? 'an owner' : 'a driver'}.`,
        icon: 'user-plus',
        link: '../admin/users.html'
      });
    });
    const session = createSession(account.id, true);
    writeState(state);
    return sendJson(res, 200, { ok: true, user: publicUser(account) }, { 'Set-Cookie': session.cookie });
  }

  if (req.method === 'POST' && pathname === '/api/auth/admin-setup') {
    ensure(adminUsers().length === 0, 'An administrator account already exists.', 409);
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const company = String(body.company || 'SmartFreight Platform').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    ensure(name.length >= 2, 'Enter the administrator name.');
    ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.');
    ensure(password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password), 'Use at least 8 characters including a letter and a number.');
    ensure(!state.users.some((u) => String(u.email || '').toLowerCase() === email), 'An account with this email already exists.');

    const account = {
      id: newId('U', 'users'),
      name,
      company,
      email,
      phone: '',
      city: 'Coimbatore',
      details: 'Platform administrator.',
      role: 'admin',
      active: true,
      createdAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
      passwordHash: hashPassword(password)
    };
    state.users.push(account);
    addActivity(account, { type: 'auth', icon: 'shield-check', message: 'created the administrator account.' });
    const session = createSession(account.id, true);
    writeState(state);
    return sendJson(res, 200, { ok: true, user: publicUser(account) }, { 'Set-Cookie': session.cookie });
  }

  if (req.method === 'POST' && pathname === '/api/contact') {
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 80);
    const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
    const subject = String(body.subject || '').trim().slice(0, 120);
    const message = String(body.message || '').trim().slice(0, 2000);
    ensure(name.length >= 2, 'Enter your name.');
    ensure(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.');
    ensure(subject.length >= 2, 'Enter a subject.');
    ensure(message.length >= 10, 'Enter a message of at least 10 characters.');
    addActivity(null, {
      type: 'support', icon: 'mail', actorName: name, role: 'visitor',
      message: `sent a support message: “${subject.slice(0, 80)}”.`, ref: 'CONTACT'
    });
    adminUsers().forEach((admin) => {
      notify(admin.id, {
        title: 'New support message',
        message: `${name} (${email}) · ${subject}: ${message.slice(0, 90)}`,
        icon: 'mail', link: '../admin/dashboard.html'
      });
    });
    writeState(state);
    return sendJson(res, 200, { ok: true });
  }

  ensure(user, 'Please sign in to continue.', 401);

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    addActivity(user, { type: 'auth', icon: 'log-out', message: 'signed out.' });
    destroySession(req);
    writeState(state);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` });
  }

  if (req.method === 'PATCH' && pathname === '/api/auth/profile') {
    const body = await readBody(req);
    const patch = pick(body, USER_SELF_FIELDS);
    Object.keys(patch).forEach((key) => {
      if (typeof patch[key] === 'string') patch[key] = patch[key].trim().slice(0, 400);
    });
    ensure(patch.name ? patch.name.length >= 2 : true, 'Enter your full name.');
    ensure(patch.company ? patch.company.length >= 2 : true, 'Enter your company or fleet name.');
    ensure(patch.phone ? patch.phone.replace(/\D/g, '').length >= 8 : true, 'Enter a valid phone number.');
    Object.assign(user, patch, { updatedAt: new Date().toISOString() });
    addActivity(user, { type: 'user', icon: 'pencil', message: 'updated the account profile.' });
    writeState(state);
    return sendJson(res, 200, { ok: true, user: publicUser(user) });
  }

  if (req.method === 'POST' && pathname === '/api/auth/password') {
    const body = await readBody(req);
    const current = String(body.currentPassword || '');
    const next = String(body.newPassword || '');
    ensure(user.passwordHash && verifyPassword(current, user.passwordHash), 'Current password is incorrect.', 403);
    ensure(next.length >= 8 && /[A-Za-z]/.test(next) && /\d/.test(next), 'Use at least 8 characters including a letter and a number.');
    ensure(next !== current, 'Choose a password different from your current one.');
    user.passwordHash = hashPassword(next);
    addActivity(user, { type: 'auth', icon: 'key-round', message: 'changed the account password.' });
    writeState(state);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'POST' && pathname === '/api/mutate') {
    const body = await readBody(req);
    applyMutationBatch(user, body.ops);
    return sendJson(res, 200, { ok: true, version: state.version });
  }

  if (req.method === 'POST' && pathname === '/api/admin/reset') {
    ensure(user.role === 'admin', 'Only administrators can reset sample data.', 403);
    const updatedAt = new Date().toISOString();
    const fresh = buildInitialState();
    const admin = Object.assign({}, user);
    fresh.users = fresh.users.concat([admin]).map((u) => Object.assign({}, u));
    fresh.activities = [{
      id: newId('AC', 'activities'),
      ts: updatedAt,
      type: 'system',
      icon: 'database-backup',
      actorId: admin.id,
      actorName: displayName(admin),
      role: 'admin',
      message: 'reset the sample dataset. Registered owner and driver accounts were removed.'
    }].concat(fresh.activities.slice(0, 7));
    fresh.meta.updatedAt = updatedAt;
    fresh.version = state.version;
    writeState(fresh);
    if (USE_SQLITE) db.prepare('DELETE FROM sessions WHERE user_id != ?').run(admin.id); else { for (const [k,v] of memorySessions) if (v.userId !== admin.id) memorySessions.delete(k); }
    return sendJson(res, 200, { ok: true, data: scopedData(admin), user: publicUser(admin) });
  }

  return sendJson(res, 404, { ok: false, error: 'API route not found.' });
}

function serveStatic(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch (err) { decoded = '/'; }
  let relative = decoded.replace(/^\/+/, '');
  if (!relative || relative.endsWith('/')) relative += 'index.html';
  const filePath = path.resolve(ROOT, relative);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<h1>404 — File not found</h1><p><a href="/">Back to SmartFreight</a></p>');
    }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => res.end());
    stream.pipe(res);
  });
}

async function handleRequest(req, res) {
  let pathname;
  try { pathname = new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname; } catch (err) { pathname = '/'; }

  try {
    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname);
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      if (USE_SQLITE) serveStatic(req, res, pathname);
      else {
        // On serverless hosts, static assets are served by the platform.
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
      }
    } else {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method not allowed');
    }
  } catch (err) {
    if (res.headersSent) return;
    const status = Number(err && err.status) || 500;
    if (status >= 500) console.error('SmartFreight API error:', err);
    sendJson(res, status, { ok: false, error: err && err.message ? err.message : 'Unexpected server error.' });
  }
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  server.listen(PORT, '127.0.0.1', () => {
    console.log('');
    console.log('  SmartFreight is running at http://localhost:' + PORT + '/');
    console.log('  SQLite database: ' + DB_PATH);
    if (adminUsers().length === 0) {
      console.log('  No administrator yet. Open the site and create one at /admin-setup.html');
    }
    console.log('  Press Ctrl+C to stop.');
    console.log('');
  });
}

module.exports = handleRequest;
module.exports.handleRequest = handleRequest;

function shutdown() {
  try { if (db) db.close(); } catch (err) { /* noop */ }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
