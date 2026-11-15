/* ==========================================================================
   SmartFreight — starter sample data
   Fictional records used to populate the administrator console on first run.
   Sample accounts are not login-capable; only registered accounts can sign in.
   ========================================================================== */
(function (root) {
  'use strict';

  const SF = (root.SF = root.SF || {});

  const HOUR = 3600000;
  const DAY = 86400000;
  const now = Date.now();

  const iso = (ms) => new Date(ms).toISOString();
  const daysFromNow = (d, hour) => {
    const date = new Date(now + d * DAY);
    if (hour != null) date.setHours(hour, 0, 0, 0);
    return date;
  };
  const dateOnly = (d) => {
    const date = new Date(now + d * DAY);
    return date.toISOString().slice(0, 10);
  };

  const USERS = [
    {
      id: 'U-1001', name: 'Arjun Mehta', email: 'arjun@kovaitextiles.example', phone: '+91 98430 11221',
      role: 'business', company: 'Kovai Textiles Pvt Ltd', city: 'Coimbatore', sample: true,
      active: true, createdAt: iso(now - 132 * DAY),
      details: 'Textile manufacturer and exporter. Ships yarn, fabric and finished garments across South India.'
    },
    {
      id: 'U-1002', name: 'Priya Raghavan', email: 'priya@chennaifresh.example', phone: '+91 98410 55667',
      role: 'business', company: 'Chennai Fresh Foods', city: 'Chennai', sample: true,
      active: true, createdAt: iso(now - 96 * DAY),
      details: 'FMCG and perishable food distribution network with 42 retail touchpoints.'
    },
    {
      id: 'U-1003', name: 'Ravi Kumar', email: 'ravi@srtransports.example', phone: '+91 98422 33445',
      role: 'operator', company: 'SR Transports', city: 'Coimbatore', sample: true,
      active: true, createdAt: iso(now - 180 * DAY),
      details: 'Fleet operator with 5 vehicles serving Tamil Nadu and Karnataka. GSTIN 33AABCS1429B1ZX.'
    },
    {
      id: 'U-1004', name: 'Murugan Selvam', email: 'murugan@mklogistics.example', phone: '+91 94433 77889',
      role: 'operator', company: 'MK Logistics', city: 'Salem', sample: true,
      active: true, createdAt: iso(now - 74 * DAY),
      details: 'Regional bulk and container transport specialist covering Salem, Erode and Madurai corridors.'
    },
    {
      id: 'U-1006', name: 'Karthik Subramani', email: 'karthik@tiruppurfab.example', phone: '+91 97870 66554',
      role: 'business', company: 'Tiruppur Fabrics', city: 'Tiruppur', sample: true,
      active: false, createdAt: iso(now - 52 * DAY),
      details: 'Knitted fabric supplier (sample account deactivated for admin moderation example).'
    }
  ];

  const VEHICLES = [
    { id: 'VH-2001', operatorId: 'U-1003', reg: 'TN 38 AB 4521', type: 'Medium Truck', capacity: 12, available: true, location: 'Coimbatore', createdAt: iso(now - 170 * DAY), notes: 'GPS-enabled, tarpaulin covered body.' },
    { id: 'VH-2002', operatorId: 'U-1003', reg: 'TN 38 CD 8890', type: 'Light Commercial Vehicle', capacity: 3.5, available: true, location: 'Coimbatore', createdAt: iso(now - 150 * DAY), notes: 'Ideal for FMCG and parcel runs.' },
    { id: 'VH-2003', operatorId: 'U-1003', reg: 'TN 38 MN 5522', type: 'Medium Truck', capacity: 15, available: true, location: 'Coimbatore', createdAt: iso(now - 120 * DAY), notes: 'High-sided body, 15 tonne GVW class.' },
    { id: 'VH-2004', operatorId: 'U-1003', reg: 'TN 38 EF 1204', type: 'Container Truck', capacity: 24, available: false, location: 'Coimbatore', createdAt: iso(now - 140 * DAY), notes: 'Scheduled maintenance until next week.' },
    { id: 'VH-2005', operatorId: 'U-1003', reg: 'TN 38 GH 7712', type: 'Heavy Truck', capacity: 25, available: true, location: 'Coimbatore', createdAt: iso(now - 110 * DAY), notes: 'Multi-axle trailer for bulk movement.' },
    { id: 'VH-2006', operatorId: 'U-1004', reg: 'TN 30 JK 7788', type: 'Heavy Truck', capacity: 30, available: true, location: 'Salem', createdAt: iso(now - 70 * DAY), notes: 'Bulk cement and steel haulage.' },
    { id: 'VH-2007', operatorId: 'U-1004', reg: 'TN 30 IJ 3344', type: 'Mini Truck', capacity: 1.5, available: true, location: 'Salem', createdAt: iso(now - 66 * DAY), notes: 'Last-mile distribution vehicle.' },
    { id: 'VH-2008', operatorId: 'U-1004', reg: 'TN 59 KL 6612', type: 'Pickup Truck', capacity: 2, available: true, location: 'Madurai', createdAt: iso(now - 58 * DAY), notes: 'Open body pickup for small consignments.' }
  ];

  const address = (city, hub) => `${hub}, ${city}`;
  const HUBS = {
    Coimbatore: 'SIDCO Industrial Estate', Chennai: 'Ambattur Industrial Estate',
    Bengaluru: 'Peenya Industrial Area', Madurai: 'Kappalur Industrial Estate',
    Salem: 'Suramangalam Industrial Area', Erode: 'Perundurai Road', Tiruppur: 'Avinashi Road',
    Tiruchirappalli: 'Thuvakudi Industrial Estate'
  };

  const freight = (o) => ({
    id: o.id, businessId: o.businessId, title: o.title,
    pickupCity: o.from, deliveryCity: o.to,
    pickupAddress: o.pickupAddress || address(o.from, HUBS[o.from] || 'Industrial Area'),
    deliveryAddress: o.deliveryAddress || address(o.to, HUBS[o.to] || 'Industrial Area'),
    pickupDate: o.pickupDate, deadline: o.deadline,
    cargoType: o.cargoType, weight: o.weight, vehicleType: o.vehicleType,
    instructions: o.instructions || '', budget: o.budget,
    status: o.status || 'open', createdAt: o.createdAt,
    returnLoadEligible: o.returnLoadEligible !== false
  });

  const FREIGHTS = [
    freight({
      id: 'FR-1001', businessId: 'U-1001', title: 'Cotton yarn bales to Chennai hub',
      from: 'Coimbatore', to: 'Chennai', cargoType: 'Textiles & Apparel', weight: 10, vehicleType: 'Medium Truck',
      pickupDate: dateOnly(2), deadline: dateOnly(4), budget: 42000, createdAt: iso(now - 3 * HOUR),
      instructions: 'Tarpaulin cover required. Dock-level loading available at pickup from 8 AM.'
    }),
    freight({
      id: 'FR-1002', businessId: 'U-1001', title: 'FMCG stock replenishment — Bengaluru',
      from: 'Coimbatore', to: 'Bengaluru', cargoType: 'FMCG Goods', weight: 3, vehicleType: 'Light Commercial Vehicle',
      pickupDate: dateOnly(3), deadline: dateOnly(5), budget: 18500, createdAt: iso(now - 9 * HOUR),
      instructions: 'Stack maximum 2 pallets high. Delivery appointment required at warehouse gate 2.'
    }),
    freight({
      id: 'FR-1003', businessId: 'U-1001', title: 'Export containers to Chennai Port',
      from: 'Coimbatore', to: 'Chennai', cargoType: 'Containers', weight: 22, vehicleType: 'Container Truck',
      pickupDate: dateOnly(5), deadline: dateOnly(7), budget: 78000, createdAt: iso(now - 26 * HOUR),
      instructions: 'Container seal must remain intact. Cargo manifest will be shared after confirmation.'
    }),
    freight({
      id: 'FR-1004', businessId: 'U-1002', title: 'Seasonal mango consignment',
      from: 'Salem', to: 'Madurai', cargoType: 'Perishables & Cold Chain', weight: 5, vehicleType: 'Medium Truck',
      pickupDate: dateOnly(1), deadline: dateOnly(2), budget: 22500, createdAt: iso(now - 5 * HOUR),
      instructions: 'Pre-cooled cargo. Ventilated body preferred; avoid mid-day loading.'
    }),
    freight({
      id: 'FR-1005', businessId: 'U-1001', title: 'Auto spare parts — Salem distribution hub',
      from: 'Coimbatore', to: 'Salem', cargoType: 'Auto Parts', weight: 1.2, vehicleType: 'Pickup Truck',
      pickupDate: dateOnly(2), deadline: dateOnly(3), budget: 9500, createdAt: iso(now - 30 * HOUR),
      instructions: 'Fragile machined parts, crated. Handle with care.'
    }),
    freight({
      id: 'FR-1006', businessId: 'U-1002', title: 'Printing paper reels to Tiruchirappalli',
      from: 'Coimbatore', to: 'Tiruchirappalli', cargoType: 'Paper & Packaging', weight: 8, vehicleType: 'Medium Truck',
      pickupDate: dateOnly(4), deadline: dateOnly(6), budget: 26000, createdAt: iso(now - 48 * HOUR),
      instructions: 'Keep reels upright; moisture protection required.'
    }),
    freight({
      id: 'FR-1007', businessId: 'U-1002', title: 'Retail apparel dispatch to Bengaluru',
      from: 'Chennai', to: 'Bengaluru', cargoType: 'Textiles & Apparel', weight: 2.5, vehicleType: 'Light Commercial Vehicle',
      pickupDate: dateOnly(3), deadline: dateOnly(4), budget: 14500, createdAt: iso(now - 20 * HOUR),
      instructions: 'Carton count 86. POD signature required from store manager.'
    }),
    freight({
      id: 'FR-1008', businessId: 'U-1002', title: 'Bulk cement bags to Coimbatore site',
      from: 'Salem', to: 'Coimbatore', cargoType: 'Construction Material', weight: 18, vehicleType: 'Heavy Truck',
      pickupDate: dateOnly(2), deadline: dateOnly(3), budget: 34000, createdAt: iso(now - 60 * HOUR),
      instructions: 'Unloading assistance available at site. Avoid rain-exposed transit.'
    }),
    freight({
      id: 'FR-0998', businessId: 'U-1001', title: 'Finished garments to Chennai retail DC',
      from: 'Coimbatore', to: 'Chennai', cargoType: 'Textiles & Apparel', weight: 9, vehicleType: 'Medium Truck',
      pickupDate: dateOnly(0), deadline: dateOnly(1), budget: 39500, status: 'in_transit', createdAt: iso(now - 6 * DAY),
      instructions: 'Hanging garment boxes — keep flat, no stacking above 3 units.'
    }),
    freight({
      id: 'FR-0996', businessId: 'U-1002', title: 'Packaged drinking water — Salem depot',
      from: 'Coimbatore', to: 'Salem', cargoType: 'FMCG Goods', weight: 2.8, vehicleType: 'Light Commercial Vehicle',
      pickupDate: dateOnly(0), deadline: dateOnly(1), budget: 11000, status: 'booked', createdAt: iso(now - 4 * DAY)
    }),
    freight({
      id: 'FR-0994', businessId: 'U-1001', title: 'Diwali dispatch — Coimbatore to Madurai',
      from: 'Coimbatore', to: 'Madurai', cargoType: 'Textiles & Apparel', weight: 6, vehicleType: 'Medium Truck',
      pickupDate: dateOnly(-9), deadline: dateOnly(-7), budget: 27500, status: 'delivered', createdAt: iso(now - 14 * DAY)
    })
  ];

  const stageTimes = (base, status) => {
    const order = ['requested', 'confirmed', 'vehicle_assigned', 'picked_up', 'in_transit', 'delivered'];
    const upto = Math.max(0, order.indexOf(status));
    const labels = {
      requested: 'Booking request received',
      confirmed: 'Owner confirmed the booking',
      vehicle_assigned: 'Vehicle and driver assigned',
      picked_up: 'Cargo collected from pickup point',
      in_transit: 'Shipment departed the pickup city',
      delivered: 'Delivered and proof of delivery captured'
    };
    return order.slice(0, upto + 1).map((key, i) => ({
      stage: key, label: labels[key], at: iso(base + i * 7 * HOUR)
    }));
  };

  const booking = (o) => {
    const created = o.createdAt || iso(now - 2 * DAY);
    return {
      id: o.id, trackingId: o.trackingId || 'TRK-' + o.id.replace('BK-', ''),
      freightId: o.freightId, businessId: o.businessId, operatorId: o.operatorId, vehicleId: o.vehicleId,
      status: o.status, score: o.score || 92,
      driverName: o.driverName || 'S. Balaji', driverPhone: o.driverPhone || '+91 98430 77112',
      createdAt: created, updatedAt: o.updatedAt || created,
      isReturnLoad: !!o.isReturnLoad, returnDistanceKm: o.returnDistanceKm || 0,
      notes: o.notes || '',
      timeline: stageTimes(new Date(created).getTime(), o.status)
    };
  };

  const BOOKINGS = [
    booking({
      id: 'BK-3001', freightId: 'FR-1001', businessId: 'U-1001', operatorId: 'U-1004', vehicleId: 'VH-2006',
      status: 'requested', score: 84, createdAt: iso(now - 2 * HOUR), driverName: 'K. Velmurugan',
      driverPhone: '+91 94880 22119', notes: 'Operator note: can load between 6 AM and 10 AM.'
    }),
    booking({
      id: 'BK-3002', freightId: 'FR-0998', businessId: 'U-1001', operatorId: 'U-1003', vehicleId: 'VH-2001',
      status: 'in_transit', score: 100, createdAt: iso(now - 5 * DAY), updatedAt: iso(now - 6 * HOUR),
      driverName: 'M. Selvakumar', driverPhone: '+91 98422 88991', isReturnLoad: true, returnDistanceKm: 505,
      notes: 'Straight-line demonstration tracking — vehicle position is simulated.'
    }),
    booking({
      id: 'BK-3003', freightId: 'FR-0996', businessId: 'U-1002', operatorId: 'U-1003', vehicleId: 'VH-2002',
      status: 'confirmed', score: 97, createdAt: iso(now - 3 * DAY), updatedAt: iso(now - 2 * DAY),
      driverName: 'R. Dinesh', driverPhone: '+91 90031 44772'
    }),
    booking({
      id: 'BK-3004', freightId: 'FR-0994', businessId: 'U-1001', operatorId: 'U-1003', vehicleId: 'VH-2003',
      status: 'delivered', score: 95, createdAt: iso(now - 13 * DAY), updatedAt: iso(now - 7 * DAY),
      driverName: 'P. Arun', driverPhone: '+91 97890 33421'
    })
  ];

  /* ------------------------- Historical records --------------------------- */
  const HISTORY = [
    ['Coimbatore', 'Chennai', 'Textiles & Apparel', 9, 'Medium Truck', 41000, 'U-1001', 'U-1003', 'VH-2001'],
    ['Chennai', 'Bengaluru', 'FMCG Goods', 2.5, 'Light Commercial Vehicle', 15000, 'U-1002', 'U-1004', 'VH-2008'],
    ['Salem', 'Coimbatore', 'Construction Material', 19, 'Heavy Truck', 33000, 'U-1002', 'U-1004', 'VH-2006'],
    ['Coimbatore', 'Madurai', 'Textiles & Apparel', 7, 'Medium Truck', 26000, 'U-1001', 'U-1003', 'VH-2003'],
    ['Bengaluru', 'Coimbatore', 'Electronics', 3.2, 'Light Commercial Vehicle', 21000, 'U-1001', 'U-1003', 'VH-2002'],
    ['Coimbatore', 'Salem', 'Auto Parts', 1.4, 'Pickup Truck', 9200, 'U-1001', 'U-1004', 'VH-2008'],
    ['Madurai', 'Chennai', 'Perishables & Cold Chain', 4.5, 'Medium Truck', 31000, 'U-1002', 'U-1004', 'VH-2006'],
    ['Salem', 'Madurai', 'Paper & Packaging', 6, 'Medium Truck', 19500, 'U-1002', 'U-1003', 'VH-2003'],
    ['Chennai', 'Coimbatore', 'Containers', 21, 'Container Truck', 74000, 'U-1001', 'U-1004', 'VH-2006'],
    ['Coimbatore', 'Bengaluru', 'FMCG Goods', 3, 'Light Commercial Vehicle', 17500, 'U-1002', 'U-1003', 'VH-2002'],
    ['Tiruppur', 'Chennai', 'Textiles & Apparel', 8, 'Medium Truck', 38500, 'U-1001', 'U-1004', 'VH-2006'],
    ['Erode', 'Bengaluru', 'Paper & Packaging', 5, 'Medium Truck', 22500, 'U-1002', 'U-1003', 'VH-2003'],
    ['Coimbatore', 'Tiruchirappalli', 'Pharmaceuticals', 2, 'Light Commercial Vehicle', 16500, 'U-1001', 'U-1003', 'VH-2002'],
    ['Salem', 'Chennai', 'Auto Parts', 11, 'Heavy Truck', 45000, 'U-1002', 'U-1004', 'VH-2006'],
    ['Madurai', 'Coimbatore', 'FMCG Goods', 3.5, 'Light Commercial Vehicle', 23000, 'U-1001', 'U-1004', 'VH-2008'],
    ['Chennai', 'Salem', 'Construction Material', 14, 'Heavy Truck', 42000, 'U-1002', 'U-1003', 'VH-2005']
  ];

  const drivers = ['S. Balaji', 'K. Velmurugan', 'M. Selvakumar', 'R. Dinesh', 'P. Arun', 'V. Sathish', 'G. Manikandan'];
  const phones = ['+91 98430 77112', '+91 94880 22119', '+91 98422 88991', '+91 90031 44772', '+91 97890 33421'];

  let historyBookings = [];
  HISTORY.forEach((row, i) => {
    const [from, to, cargo, weight, vehicleType, budget, businessId, operatorId, vehicleId] = row;
    const createdMs = now - (5 + i * 9) * DAY;
    const cancelled = i % 7 === 6;
    const freightId = 'FR-09' + String(20 + i);
    const bookingId = 'BK-19' + String(20 + i);
    FREIGHTS.push(freight({
      id: freightId, businessId: businessId,
      title: `${cargo.split(' ')[0]} consignment — ${to}`,
      from, to, cargoType: cargo, weight, vehicleType, budget,
      pickupDate: dateOnly(-Math.round((now - createdMs) / DAY) + 3),
      deadline: dateOnly(-Math.round((now - createdMs) / DAY) + 5),
      status: cancelled ? 'cancelled' : 'delivered',
      createdAt: iso(createdMs),
      instructions: 'Historical demo record used for analytics charts.'
    }));
    if (!cancelled) {
      historyBookings.push(booking({
        id: bookingId, freightId, businessId, operatorId, vehicleId,
        status: 'delivered', score: 78 + (i % 5) * 4,
        createdAt: iso(createdMs + 3 * HOUR),
        updatedAt: iso(createdMs + 3 * DAY),
        driverName: drivers[i % drivers.length], driverPhone: phones[i % phones.length],
        isReturnLoad: i % 3 === 0,
        returnDistanceKm: i % 3 === 0 ? 80 + (i % 4) * 25 : 0,
        notes: 'Historical demo booking.'
      }));
    }
  });
  BOOKINGS.push(...historyBookings);

  const ACTIVITIES = [
    { id: 'AC-4001', ts: iso(now - 40 * 60000), type: 'booking', icon: 'send', actorName: 'MK Logistics', role: 'operator', message: 'applied for freight FR-1001 (Coimbatore → Chennai).', ref: 'FR-1001' },
    { id: 'AC-4002', ts: iso(now - 6 * HOUR), type: 'tracking', icon: 'navigation', actorName: 'SR Transports', role: 'operator', message: 'updated TRK-3002 to In Transit.', ref: 'BK-3002' },
    { id: 'AC-4003', ts: iso(now - 9 * HOUR), type: 'freight', icon: 'package-plus', actorName: 'Kovai Textiles', role: 'business', message: 'posted a new freight request FR-1002.', ref: 'FR-1002' },
    { id: 'AC-4004', ts: iso(now - 26 * HOUR), type: 'vehicle', icon: 'truck', actorName: 'SR Transports', role: 'operator', message: 'marked TN 38 EF 1204 unavailable for maintenance.', ref: 'VH-2004' },
    { id: 'AC-4005', ts: iso(now - 2 * DAY), type: 'booking', icon: 'check', actorName: 'Chennai Fresh Foods', role: 'business', message: 'confirmed booking BK-3003.', ref: 'BK-3003' },
    { id: 'AC-4006', ts: iso(now - 3 * DAY), type: 'user', icon: 'user-plus', actorName: 'Murugan Selvam', role: 'operator', message: 'registered MK Logistics as a transport operator.', ref: 'U-1004' },
    { id: 'AC-4007', ts: iso(now - 7 * DAY), type: 'tracking', icon: 'check-circle-2', actorName: 'SR Transports', role: 'operator', message: 'completed delivery for TRK-3004.', ref: 'BK-3004' },
    { id: 'AC-4008', ts: iso(now - 13 * DAY), type: 'booking', icon: 'circle-check', actorName: 'Kovai Textiles', role: 'business', message: 'created booking BK-3004 for FR-0994.', ref: 'BK-3004' }
  ];

  const NOTIFICATIONS = [
    { id: 'NT-5001', userId: 'U-1001', title: 'New booking request', message: 'MK Logistics applied for FR-1001 with TN 30 JK 7788 (84% match).', ts: iso(now - 2 * HOUR), read: false, icon: 'send', link: '../business/bookings.html' },
    { id: 'NT-5002', userId: 'U-1001', title: 'Shipment in transit', message: 'TRK-3002 left the Coimbatore pickup point with driver M. Selvakumar.', ts: iso(now - 6 * HOUR), read: false, icon: 'navigation', link: '../business/tracking.html?id=BK-3002' },
    { id: 'NT-5003', userId: 'U-1001', title: 'Delivery completed', message: 'FR-0994 was delivered to Madurai. Proof of delivery is available.', ts: iso(now - 7 * DAY), read: true, icon: 'check-circle-2', link: '../business/shipments.html' },
    { id: 'NT-5004', userId: 'U-1003', title: 'New matching freight', message: 'FR-1001 matches your Medium Truck TN 38 MN 5522 with a 100% compatibility score.', ts: iso(now - 3 * HOUR), read: false, icon: 'sparkles', link: '../operator/available-freight.html' },
    { id: 'NT-5005', userId: 'U-1003', title: 'Booking confirmed', message: 'Chennai Fresh Foods confirmed booking BK-3003 for FR-0996.', ts: iso(now - 2 * DAY), read: true, icon: 'check', link: '../operator/bookings.html' },
    { id: 'NT-5006', userId: 'U-1003', title: 'Return load opportunity', message: 'An open freight from Chennai to Coimbatore is geographically compatible with TRK-3002.', ts: iso(now - 5 * HOUR), read: false, icon: 'repeat', link: '../operator/available-freight.html?return=1' }
  ];

  SF.buildSeedData = function () {
    return {
      version: 1,
      meta: { seededAt: iso(now), sample: true, name: 'SmartFreight sample dataset' },
      users: USERS,
      vehicles: VEHICLES,
      freights: FREIGHTS,
      bookings: BOOKINGS,
      activities: ACTIVITIES,
      notifications: NOTIFICATIONS
    };
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = { buildSeedData: SF.buildSeedData };
  }
})(typeof window !== 'undefined' ? window : globalThis);
