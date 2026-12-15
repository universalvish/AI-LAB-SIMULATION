import * as idb from 'idb-keyval';
import { PracticalRecord } from '../types';

const STORE_KEY = 'synapselab-practicals-v2';

function normalizeOwner(ownerId?: string | null): string {
  return ownerId && ownerId.trim() ? ownerId.trim() : 'guest';
}

async function getAllRawPracticals(): Promise<PracticalRecord[]> {
  const records = await idb.get<PracticalRecord[]>(STORE_KEY);
  if (!Array.isArray(records)) return [];
  return records.filter(r => r && r.spec && r.spec.schemaVersion === '1.0');
}

export async function getPracticals(ownerId?: string | null): Promise<PracticalRecord[]> {
  const all = await getAllRawPracticals();
  const targetOwner = normalizeOwner(ownerId);
  return all.filter(r => {
    const recOwner = r.ownerId || 'guest';
    return recOwner === targetOwner;
  });
}

export async function getPractical(id: string, ownerId?: string | null): Promise<PracticalRecord | undefined> {
  const records = await getPracticals(ownerId);
  return records.find(r => r.id === id);
}

export async function savePractical(record: PracticalRecord, ownerId?: string | null): Promise<void> {
  const all = await getAllRawPracticals();
  const targetOwner = normalizeOwner(ownerId || record.ownerId);
  const stamped: PracticalRecord = {
    ...record,
    ownerId: targetOwner
  };
  const index = all.findIndex(
    r => r.id === stamped.id && (r.ownerId || 'guest') === targetOwner
  );
  if (index >= 0) {
    all[index] = stamped;
  } else {
    all.push(stamped);
  }
  await idb.set(STORE_KEY, all);
}

export async function deletePractical(id: string, ownerId?: string | null): Promise<void> {
  const all = await getAllRawPracticals();
  const targetOwner = normalizeOwner(ownerId);
  await idb.set(
    STORE_KEY,
    all.filter(r => !(r.id === id && (r.ownerId || 'guest') === targetOwner))
  );
}
