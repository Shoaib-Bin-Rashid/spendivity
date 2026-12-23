import { getSyncMeta, setSyncMeta } from '@/data/sqlite';
import { GroupSchema, parseGroupsWithRecovery, type Group } from '@/domain/groups/types';

export { parseGroupsWithRecovery };

function storageKey(owner: string | null): string {
  return `spendly_groups_v2_${owner ?? 'local'}`;
}

function quarantineKey(owner: string | null): string {
  return `spendly_groups_quarantine_v2_${owner ?? 'local'}`;
}

// Per-owner write serializer prevents read-modify-write races across rapid taps
const writeQueues = new Map<string, Promise<unknown>>();
function serialized<T>(owner: string | null, task: () => Promise<T>): Promise<T> {
  const key = owner ?? 'local';
  const prev = writeQueues.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  writeQueues.set(key, next);
  return next;
}

export async function loadGroups(owner: string | null): Promise<Group[]> {
  try {
    const raw = await getSyncMeta(storageKey(owner));
    const { groups, corrupted } = parseGroupsWithRecovery(raw);
    if (corrupted.length > 0) {
      // Append invalid records into quarantine (never overwrite prior quarantined entries!)
      const existing = await loadQuarantinedGroups(owner);
      await setSyncMeta(quarantineKey(owner), JSON.stringify([...existing, ...corrupted])).catch(() => undefined);
    }
    return groups;
  } catch {
    return [];
  }
}

export async function loadQuarantinedGroups(owner: string | null): Promise<unknown[]> {
  try {
    const raw = await getSyncMeta(quarantineKey(owner));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

export async function saveGroups(owner: string | null, groups: readonly Group[]): Promise<void> {
  await setSyncMeta(storageKey(owner), JSON.stringify(groups));
}

export async function upsertGroup(owner: string | null, next: Group): Promise<Group[]> {
  // Strictly validate BEFORE persisting so a bad field never silently quarantines an entire group on reload!
  const validated = GroupSchema.parse(next);
  return serialized(owner, async () => {
    const current = await loadGroups(owner);
    const idx = current.findIndex((g) => g.id === validated.id);
    const updated =
      idx >= 0
        ? current.map((g, i) => (i === idx ? validated : g))
        : [validated, ...current];
    await saveGroups(owner, updated);
    return updated;
  });
}

export async function deleteLocalGroup(owner: string | null, groupId: string): Promise<Group[]> {
  return serialized(owner, async () => {
    const current = await loadGroups(owner);
    const updated = current.filter((g) => g.id !== groupId);
    await saveGroups(owner, updated);
    return updated;
  });
}
