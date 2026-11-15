/* ==========================================================================
   SmartFreight — vehicle service (driver fleet CRUD)
   ========================================================================== */
(function (SF) {
  'use strict';

  const Vehicles = {
    nextId: () => SF.uid('VH'),

    forOperator(operatorId) {
      return SF.sortBy(SF.Store.where('vehicles', (v) => v.operatorId === operatorId), (v) => v.createdAt, 'desc');
    },

    create(data, operator) {
      if (!operator || operator.role !== 'operator') return { ok: false, error: 'Only driver accounts can add vehicles.' };
      const reg = String(data.reg || '').trim().toUpperCase().replace(/\s+/g, ' ');
      if (!/^[A-Z]{2}\s?\d{2}\s?[A-Z]{1,3}\s?\d{4}$/.test(reg)) {
        return { ok: false, error: 'Enter a valid Indian registration number, for example TN 38 AB 4521.' };
      }
      const duplicate = SF.Store.all('vehicles').find((v) => v.reg.replace(/\s/g, '') === reg.replace(/\s/g, ''));
      if (duplicate) return { ok: false, error: `Vehicle ${reg} is already registered on the platform.` };
      const cap = Number(data.capacity);
      const max = SF.vehicleMaxCapacity(data.type);
      if (!cap || cap <= 0) return { ok: false, error: 'Enter a valid maximum capacity in tonnes.' };
      if (cap > max + 0.01) return { ok: false, error: `${data.type} capacity cannot exceed the ${max} t class limit used in this installation.` };
      const vehicle = SF.Store.insert('vehicles', {
        id: this.nextId(),
        operatorId: operator.id,
        reg,
        type: data.type,
        capacity: cap,
        available: data.available !== false,
        location: data.location || operator.city || 'Coimbatore',
        notes: data.notes || '',
        createdAt: new Date().toISOString()
      });
      SF.Store.log({
        type: 'vehicle', icon: 'truck', actorName: operator.company || operator.name,
        role: 'operator', message: `added vehicle ${reg} (${vehicle.type}, ${vehicle.capacity} t).`, ref: vehicle.id
      });
      return { ok: true, vehicle };
    },

    update(id, data, operator) {
      const vehicle = SF.Store.find('vehicles', id);
      if (!vehicle) return { ok: false, error: 'Vehicle not found.' };
      if (operator.role !== 'admin' && vehicle.operatorId !== operator.id) return { ok: false, error: 'You cannot edit another driver’s vehicle.' };
      const reg = data.reg != null ? String(data.reg).trim().toUpperCase().replace(/\s+/g, ' ') : vehicle.reg;
      if (!/^[A-Z]{2}\s?\d{2}\s?[A-Z]{1,3}\s?\d{4}$/.test(reg)) {
        return { ok: false, error: 'Enter a valid Indian registration number, for example TN 38 AB 4521.' };
      }
      const duplicate = SF.Store.all('vehicles').find((v) => v.id !== id && v.reg.replace(/\s/g, '') === reg.replace(/\s/g, ''));
      if (duplicate) return { ok: false, error: `Registration ${reg} already belongs to another vehicle.` };
      const cap = data.capacity != null ? Number(data.capacity) : vehicle.capacity;
      const type = data.type || vehicle.type;
      if (!cap || cap <= 0) return { ok: false, error: 'Capacity must be greater than zero.' };
      if (cap > SF.vehicleMaxCapacity(type) + 0.01) {
        return { ok: false, error: `${type} capacity cannot exceed ${SF.vehicleMaxCapacity(type)} t in this installation.` };
      }
      const patch = {
        reg, type, capacity: cap,
        location: data.location || vehicle.location,
        notes: data.notes != null ? data.notes : vehicle.notes,
        available: data.available != null ? !!data.available : vehicle.available
      };
      const updated = SF.Store.update('vehicles', id, patch);
      SF.Store.log({
        type: 'vehicle', icon: 'truck', actorName: operator.company || operator.name,
        role: operator.role, message: `updated vehicle ${reg}.`, ref: id
      });
      return { ok: true, vehicle: updated };
    },

    toggleAvailability(id, operator) {
      const vehicle = SF.Store.find('vehicles', id);
      if (!vehicle) return { ok: false, error: 'Vehicle not found.' };
      if (operator.role !== 'admin' && vehicle.operatorId !== operator.id) return { ok: false, error: 'Not your vehicle.' };
      if (vehicle.available) {
        const active = SF.Store.activeBookingFor(id);
        if (active) return { ok: false, error: `Cannot mark unavailable — ${active.id} is ${SF.statusMeta(active.status).label.toLowerCase()}.` };
      }
      const next = SF.Store.update('vehicles', id, { available: !vehicle.available });
      SF.Store.log({
        type: 'vehicle', icon: next.available ? 'check-circle-2' : 'pause-circle',
        actorName: operator.company || operator.name, role: operator.role,
        message: `marked ${vehicle.reg} ${next.available ? 'available' : 'unavailable'}.`, ref: id
      });
      return { ok: true, vehicle: next };
    },

    remove(id, operator) {
      const vehicle = SF.Store.find('vehicles', id);
      if (!vehicle) return { ok: false, error: 'Vehicle not found.' };
      if (operator.role !== 'admin' && vehicle.operatorId !== operator.id) return { ok: false, error: 'Not your vehicle.' };
      const active = SF.Store.where('bookings', (b) => b.vehicleId === id && ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status));
      if (active.length) return { ok: false, error: `Vehicle is linked to active booking ${active[0].id}. Complete or cancel it first.` };
      SF.Store.remove('vehicles', id);
      SF.Store.log({
        type: 'vehicle', icon: 'trash-2', actorName: operator.company || operator.name,
        role: operator.role, message: `removed vehicle ${vehicle.reg}.`, ref: id
      });
      return { ok: true };
    },

    countsFor(operatorId) {
      const vehicles = this.forOperator(operatorId);
      const bookings = SF.Store.where('bookings', (b) => b.operatorId === operatorId);
      return {
        total: vehicles.length,
        available: vehicles.filter((v) => v.available).length,
        capacity: SF.sum(vehicles, (v) => Number(v.capacity) || 0),
        activeBookings: bookings.filter((b) => ['confirmed', 'vehicle_assigned', 'picked_up', 'in_transit'].includes(b.status)).length,
        completed: bookings.filter((b) => b.status === 'delivered').length,
        requests: bookings.filter((b) => b.status === 'requested').length
      };
    }
  };

  SF.Vehicles = Vehicles;
})(window.SF);
