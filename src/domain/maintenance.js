import { conflict, invalid } from './errors.js';

const DAY = 24 * 60 * 60 * 1000;
const VISIT_MS = 60 * 60 * 1000;

/** Machines that need regular service, and how often. */
export const MACHINES = Object.freeze({
  fryer: { name: 'Fryer', days: 90, check: 'Heating, oil filter, thermostat and leaks' },
  grill: { name: 'Grill', days: 90, check: 'Burners, gas hose, surface and grease tray' },
  'receipt-printer': { name: 'Receipt printer', days: 180, check: 'Print head, paper feed and cable' },
});

export const isMachine = (key) => Object.hasOwn(MACHINES, key);
export const serviceId = (storeId, machine) => `${storeId}.${machine}`;

export const nextServiceAt = ({ machine, lastAt }) => (lastAt ? lastAt + MACHINES[machine].days * DAY : null);

/** "unknown" means nobody has recorded a service yet. */
export function serviceState(service, now) {
  if (service.booking) return service.booking.startsAt < now ? 'to-confirm' : 'booked';
  const next = nextServiceAt(service);
  if (!next) return 'unknown';
  if (next <= now) return 'overdue';
  return next - now <= 14 * DAY ? 'soon' : 'fine';
}

/** Books or moves a visit. One store cannot have two visits at the same time. */
export function bookService(service, { startsAt, technician, others, at, by }) {
  if (!Number.isFinite(startsAt)) throw invalid('Choose a date and time for the service.');
  if (startsAt <= at) throw invalid('Choose a time in the future.');
  const who = String(technician ?? '').trim();
  if (!who || who.length > 80) throw invalid('Enter who will do the service.');
  const clash = others.find((o) => o.storeId === service.storeId && o.machine !== service.machine && o.booking && Math.abs(o.booking.startsAt - startsAt) < VISIT_MS);
  if (clash) throw conflict(`This store already has a visit for the ${MACHINES[clash.machine].name.toLowerCase()} at that time.`);
  return { ...service, booking: { startsAt, technician: who, by }, updatedAt: at };
}

export function finishService(service, { at, by }) {
  if (!service.booking) throw conflict('Book the service first.');
  const history = [{ at, by, technician: service.booking.technician }, ...(service.history ?? [])].slice(0, 10);
  return { ...service, booking: null, google: null, lastAt: at, history, updatedAt: at };
}
