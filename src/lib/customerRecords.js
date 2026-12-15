import { post } from './api';

// Reuse a retry key after a lost acknowledgement. Never cache the customer's details on disk.
const retries = new Map();
export async function persistCustomerRecord(kind, record) {
  const key = JSON.stringify([kind, record.phone, record.items, record.batteryId, record.price, record.address,
    record.note, record.text, record.problem, record.vehicle, record.zone, record.location, record.declaration]);
  const retryId = retries.get(key) || crypto.randomUUID();
  retries.set(key, retryId);
  try {
    const data = await post('customer-record', { kind, record:{ ...record, id:retryId } });
    retries.delete(key);
    return data.record;
  } catch (err) {
    if (err.status && err.status < 500) retries.delete(key);
    throw err;
  }
}
