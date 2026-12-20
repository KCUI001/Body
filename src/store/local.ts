import { isAvatarId } from '../types';
import type AsyncStorage from '@react-native-async-storage/async-storage';
import type { Data, Draft } from './body';
import type { Food } from '../food/library';

export type Storage = Pick<
  typeof AsyncStorage,
  'getItem' | 'setItem' | 'getAllKeys' | 'multiSet' | 'multiGet' | 'multiRemove'
>;
export type Snapshot = { data: Data | null; draft: Draft | null; paused: boolean };
export type RemovalScope = 'draft' | 'member';
export class RemovalUnconfirmed extends Error {}
export class RetirementPending extends Error {
  constructor(readonly reason: unknown) {
    super('Published, pending shard retirement');
  }
}
type SettleRemoval = (detached: boolean) => Promise<void>;
type Parts = Record<string, string[]>;
type Manifest = Snapshot & { version: 3; revision: string; privacyRevision?: string; parts: Parts };

export const legacyKey = '@fitlife:user_data';
export const oldKey = '@body:local:v2';
export const firstId = 'default';
export const memberPrefix = '@body:member:';
export const headFor = (id: string) => (id === firstId ? '@body:local:v3' : memberPrefix + id);
export const replacementKey = (id: string) => '@body:replacing:' + id;
export const replacementProof = (id: string) => '@body:confirmed:replacing:' + id;
export const validId = (id: string) => id === firstId || /^m[a-z0-9]+-[a-z0-9]+$/.test(id);
export const validRevision = (v: unknown) => typeof v === 'string' && /^[a-z0-9]+-[a-z0-9]+$/.test(v);
type Slot = {
  id: string;
  order: number;
  check: (phase?: 'publish') => Promise<void>;
  authorizeRemoval: (raw: string) => Promise<SettleRemoval | undefined>;
  writer?: {
    hasProof: (key: string) => boolean;
    stageProof: (
      key: string,
      value: string,
    ) => {
      cancel: () => void;
      retain: (finish: () => void) => Promise<void>;
    };
    proof: (key: string, value?: string | null) => Promise<string | undefined>;
  };
  checkPublished: (raw: string) => void;
  checkReferences: (keys: string[]) => void;
  uncertain: () => void;
  privacy?: (previous: string, next: string) => Promise<void>;
  published: (json: string, coordinated: boolean) => void;
};
// Even three UTF-8 bytes per code unit stay well below an Android CursorWindow row.
const maxChars = 128 * 1024;

function records(d: Data) {
  return { meals: d.food.log, sessions: d.training.logs, measurements: d.metrics.entries, habits: d.habits };
}

function metadata(data: Data | null) {
  return (
    data && {
      ...data,
      food: { ...data.food, log: {}, custom: [] },
      training: { ...data.training, logs: {} },
      metrics: { ...data.metrics, entries: {} },
      habits: {},
    }
  );
}

// Intern identical nutrition snapshots within a month. IDs alone are not enough:
// the same food can have different historic nutritional values.
function encodeMeals(days: Record<string, unknown>) {
  const ids = new Map<string, number>();
  const foods: Food[] = [];
  const log = JSON.stringify(days, (key, value) => {
    if (key !== 'food') return value;
    const text = JSON.stringify(value);
    let id = ids.get(text);
    if (id === undefined) {
      id = foods.length;
      foods.push(value);
      ids.set(text, id);
    }
    return id;
  });
  return JSON.stringify({ foods, log });
}

function decodeMeals(encoded: string) {
  const { foods, log } = JSON.parse(encoded);
  return JSON.parse(log, (key, value) => {
    if (key !== 'food') return value;
    if (!Number.isInteger(value) || !foods[value]) throw Error('Missing food snapshot');
    return foods[value];
  });
}

// The models replace only the edited day, retaining all unchanged day references.
function changes(before: Data | null, next: Data | null) {
  const changed = new Map<string, string | null>();
  if (!next) return changed;
  if (before?.food.custom !== next.food.custom) {
    changed.set('custom', next.food.custom.length ? JSON.stringify(next.food.custom) : null);
  }
  const previous = before && records(before);
  for (const [kind, days] of Object.entries(records(next))) {
    const old: Record<string, unknown> = previous?.[kind as keyof ReturnType<typeof records>] ?? {};
    if (days === old) continue;
    const months = new Map<string, Record<string, unknown>>();
    const dates = Object.keys(days);
    for (const date of dates) {
      if (days[date] !== old[date]) months.set(date.slice(0, 7), {});
    }
    for (const date of Object.keys(old)) {
      if (!(date in days)) months.set(date.slice(0, 7), {});
    }
    for (const date of dates) {
      const rows = months.get(date.slice(0, 7));
      if (rows) rows[date] = days[date];
    }
    for (const [month, rows] of months) {
      const value = !Object.keys(rows).length
        ? null
        : kind === 'meals'
          ? encodeMeals(rows)
          : JSON.stringify(rows);
      changed.set(kind + ':' + month, value);
    }
  }
  return changed;
}

function validate(s: Snapshot) {
  const d = s.data;
  if (
    (!d && !s.draft) ||
    (d &&
      (!d.profile ||
        !d.training?.logs ||
        !d.food?.log ||
        !d.metrics?.entries ||
        !d.habits ||
        !Array.isArray(d.food.custom)))
  ) {
    throw Error('Invalid Body snapshot');
  }
}

const isRecord = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
const strings = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');

function validProfile(p: Data['profile']) {
  return (
    p &&
    typeof p.name === 'string' &&
    (p.avatarId === undefined || isAvatarId(p.avatarId)) &&
    typeof p.start === 'string' &&
    strings(p.restrictions) &&
    strings(p.allergies) &&
    Array.isArray(p.skipped) &&
    p.skipped.every(Number.isInteger) &&
    [p.age, p.height, p.weight, p.days, p.minutes].every(Number.isFinite) &&
    [p.gender, p.goal, p.diet, p.experience, p.equipment].every((v) => typeof v === 'string') &&
    typeof p.special === 'boolean'
  );
}

// Check the complete, decoded member before cleanup, changing the default
// selection or deleting the member we're leaving. Other headers remain
// listable even if their contents cannot safely be used by the screens.
export function validateMember({ data: d, draft }: Snapshot) {
  if (
    draft &&
    (!validProfile(draft.profile) ||
      (draft.allergyText !== undefined && typeof draft.allergyText !== 'string') ||
      !Number.isInteger(draft.step) ||
      !draft.numbers ||
      [draft.numbers.age, draft.numbers.height, draft.numbers.weight].some((v) => typeof v !== 'string'))
  )
    throw Error('Invalid member draft');
  if (!d) return;
  if (
    !validProfile(d.profile) ||
    !strings(d.hidden) ||
    !strings(d.training.dismissed) ||
    ![d.food.log, d.training.logs, d.metrics.entries, d.metrics.recovery, d.habits].every(isRecord) ||
    Object.values(d.training.logs).some((log) => !Array.isArray(log?.sets) || !Array.isArray(log.swaps)) ||
    Object.values(d.metrics.entries).some((entry) => !isRecord(entry)) ||
    Object.values(d.food.log).some(
      (day) =>
        !isRecord(day) ||
        Object.values(day).some(
          (meal) => !Array.isArray(meal) || meal.some((entry) => !isRecord(entry?.food)),
        ),
    )
  )
    throw Error('Invalid member data');
}

export async function removeBatch(storage: Storage, keys: string[]) {
  try {
    await storage.multiRemove(keys);
  } catch {
    // Web batches may apply only a subset or lose the entire reply.
  }
  return remainingKeys(storage, keys);
}

export async function removeDetached(storage: Storage, target: string, shards: string[]) {
  let rest = shards;
  for (let attempt = 0; rest.length && attempt < 2; attempt++) {
    if ((await storage.getItem(target)) !== null) throw new RemovalUnconfirmed();
    rest = await removeBatch(storage, rest);
  }
  if (rest.length) throw new RemovalUnconfirmed();
}

// A truncated key enumeration must not retire the last evidence of a
// pending deletion. Verify every reported absence directly as well.
export async function remainingKeys(storage: Storage, keys: string[]) {
  const listed = new Set(await storage.getAllKeys());
  const missing = keys.filter((key) => !listed.has(key));
  const values = new Map(missing.length ? await storage.multiGet(missing) : []);
  if (missing.some((key) => !values.has(key))) throw Error('Incomplete deletion check');
  return keys.filter((key) => listed.has(key) || values.get(key) !== null);
}

// A published draft can supersede a v2 draft, never a personal profile.
function checkOldDraft(raw: string | null) {
  if (raw === null) return;
  const old = JSON.parse(raw);
  if (old?.version !== 2 || old.data || !old.draft) throw Error('Conflicting Body fallback');
}

// Receipts only name immutable shards in one member's namespace. Never accept
// arbitrary storage keys or use a prefix search to infer previous ownership.
export function receiptParts(id: string, owner: unknown, revision: unknown, suffixes: unknown[]) {
  if (
    owner !== id ||
    !validId(id) ||
    !validRevision(revision) ||
    !suffixes.length ||
    new Set(suffixes).size !== suffixes.length ||
    suffixes.some((k) => typeof k !== 'string' || !/^[a-z0-9]+-[a-z0-9]+:\d+$/.test(k))
  )
    throw Error('Invalid shard receipt');
  return suffixes.map((k) => headFor(id) + ':part:' + k);
}

// One outstanding replacement per member. The two revisions distinguish a
// failed publication (cancel only) from a committed one (retire exactly the
// previous shards). Drain it before another publication or a formal removal.
function replacements(storage: Storage, id: string, slot?: Slot) {
  const head = headFor(id);
  const key = replacementKey(id);
  const confirmation = replacementProof(id);
  const writer = slot?.writer;

  async function clear(cancel?: () => void) {
    if (!writer) return remove([confirmation, key]);
    if (cancel) cancel();
    else if ((await writer.proof(confirmation, null)) !== undefined) {
      throw Error('Cannot retire replacement proof');
    }
    await storage.multiRemove([key]);
    if ((await storage.getItem(key)) !== null) throw Error('Cannot retire replacement receipt');
  }

  async function remove(keys: string[]) {
    await storage.multiRemove(keys);
    // A resolved batch can still be partial. Check only the exact old keys.
    const remaining = new Map(await storage.multiGet(keys));
    if (keys.some((k) => remaining.get(k) !== null)) throw Error('Incomplete shard retirement');
  }

  async function recover(raw: string | null) {
    const [actual, receipt, localProof] = await Promise.all([
      storage.getItem(head),
      storage.getItem(key),
      writer ? undefined : storage.getItem(confirmation),
    ]);
    if (actual !== raw) throw Error('Body data changed during save');
    if (receipt === null && writer && !writer.hasProof(confirmation)) return;
    const confirmed = writer ? await writer.proof(confirmation) : localProof;
    const pending = receipt ?? confirmed;
    if (pending == null) return;
    const [owner, previous, next, ...suffixes]: unknown[] = JSON.parse(pending);
    const keys = receiptParts(id, owner, next, suffixes);
    if (!raw || !validRevision(previous) || previous === next) throw Error('Invalid replacement');
    const { revision, parts } = JSON.parse(raw);
    const live = new Set(Object.values<string[]>(parts).flat());
    if (
      (confirmed != null && confirmed !== pending) ||
      (await storage.getItem(key)) !== receipt ||
      (await storage.getItem(head)) !== raw
    )
      throw Error('Replacement changed');
    if (revision === previous && keys.every((k) => live.has(k))) return clear();
    if (revision !== next || (writer && !receipt) || keys.some((k) => live.has(k)))
      throw Error('Member replaced');
    slot?.checkReferences(keys);
    const values = new Map(await storage.multiGet(keys));
    const rest = keys.filter((k) => values.get(k) !== null);
    if (rest.length) {
      if (!receipt || confirmed !== receipt || (await storage.getItem(head)) !== raw)
        throw Error('Unconfirmed replacement');
      await remove(rest);
    }
    await clear();
  }

  function receiptFor(raw: string, revision: string, keys: string[]) {
    const previous = JSON.parse(raw);
    const live = new Set(Object.values<string[]>(previous.parts).flat());
    const suffixes = keys.map((k) => k.slice((head + ':part:').length));
    const checked = receiptParts(id, id, revision, suffixes);
    if (
      !validRevision(previous.revision) ||
      previous.revision === revision ||
      keys.some((k, i) => !live.has(k) || k !== checked[i])
    )
      throw Error('Unverified previous shard');
    slot?.checkReferences(keys);
    return JSON.stringify([id, previous.revision, revision, ...suffixes]);
  }

  async function prepare(
    raw: string,
    receipt: string,
    writes: [string, string][] = [],
    retired: string[] = [],
  ) {
    const pairs: [string, string][] = [[key, receipt]];
    if (!writer) pairs.push([confirmation, receipt]);
    await storage.multiSet(pairs);
    const expected = [...pairs, ...writes];
    const check = new Map(
      await storage.multiGet([head, ...expected.map(([k]) => k), ...(writer ? retired : [])]),
    );
    if (check.get(head) !== raw || expected.some(([k, value]) => check.get(k) !== value))
      throw Error('Cannot confirm replacement');
    if (!writer || !slot) return;
    const proof = writer.stageProof(confirmation, receipt);
    return {
      cancel: proof.cancel,
      retain: (published: string) =>
        proof.retain(() => {
          // Still in the original writer. Use only the immutable IDs from
          // its previous manifest, never keys supplied by a stored receipt.
          slot.checkPublished(published);
          if (
            localStorage.getItem(key) !== receipt ||
            writes.some(([k, value]) => localStorage.getItem(k) !== value)
          )
            throw Error('Replacement changed');
          for (const k of retired) {
            const value = localStorage.getItem(k);
            if (value === null) continue;
            if (value !== check.get(k)) throw Error('Shard changed');
            localStorage.removeItem(k);
            if (localStorage.getItem(k) !== null) throw Error('Incomplete shard retirement');
          }
          // Leave the list for recovery to verify absence and retire any
          // proof that committed without delivering its completion event.
        }),
    };
  }

  return { receiptFor, prepare, remove, recover, clear };
}

export function createLocalStore(storage: Storage, slot?: Slot) {
  const id = slot?.id ?? firstId;
  const head = headFor(id);
  const prefix = head + ':part:';
  const replacement = replacements(storage, id, slot);
  let current: Manifest | null = null;
  let migrating = false;
  let pendingRemoval: string[] = [];
  let unconfirmed: (() => Promise<boolean>) | undefined;
  let finishRemoval: (() => Promise<void>) | undefined;

  async function cleanup() {
    if (pendingRemoval.length) await storage.multiRemove(pendingRemoval);
    pendingRemoval = [];
  }

  async function read() {
    const json = await storage.getItem(head);
    if (json === null) {
      const old = id === firstId ? await storage.getItem(oldKey) : null;
      const snapshot = old === null ? null : JSON.parse(old);
      if (old !== null) {
        if (snapshot?.version !== 2) throw Error('Unknown Body version');
        validate(snapshot);
        if (slot) validateMember(snapshot);
      }
      current = null;
      unconfirmed = finishRemoval = undefined;
      migrating = !!snapshot;
      // A shard's prefix and age cannot distinguish a detached member from
      // another writer's staged revision. Only retire explicitly known keys.
      pendingRemoval = [];
      return snapshot as (Snapshot & { version: 2 }) | null;
    }
    const manifest: Manifest = JSON.parse(json);
    if (
      manifest.version !== 3 ||
      !manifest.revision ||
      !manifest.parts ||
      typeof manifest.parts !== 'object' ||
      Array.isArray(manifest.parts)
    )
      throw Error('Invalid manifest');
    validate(manifest);
    const keys = Object.values(manifest.parts).flat();
    if (keys.some((key) => !key.startsWith(prefix))) throw Error('Invalid shard key');
    const values = new Map(keys.length ? await storage.multiGet(keys) : []);
    for (const [name, list] of Object.entries(manifest.parts)) {
      const d = manifest.data;
      if (!d || !Array.isArray(list) || !list.length || list.some((key) => !values.get(key)))
        throw Error('Incomplete snapshot');
      const raw = list.map((key) => values.get(key)).join('');
      if (name === 'custom') {
        d.food.custom = JSON.parse(raw);
        continue;
      }
      const [kind, month] = name.split(':');
      const dest = records(d);
      const rows = kind === 'meals' ? decodeMeals(raw) : JSON.parse(raw);
      if (
        !Object.prototype.hasOwnProperty.call(dest, kind) ||
        !/^\d{4}-\d\d$/.test(month) ||
        !Object.keys(rows).length ||
        Object.keys(rows).some((day) => !day.startsWith(month + '-'))
      )
        throw Error('Invalid month');
      Object.assign(dest[kind as keyof typeof dest], rows);
    }
    validate(manifest);
    if (slot) validateMember(manifest);
    const all = await storage.getAllKeys();
    if (id === firstId && !manifest.data && all.includes(oldKey))
      checkOldDraft(await storage.getItem(oldKey));
    current = manifest;
    unconfirmed = finishRemoval = undefined;
    migrating = false;
    pendingRemoval = all.filter(
      (key) => id === firstId && (key === oldKey || (key === legacyKey && !!manifest.data)),
    );
    await cleanup().catch(() => {});
    if (!slot && all.includes(replacementKey(id))) await replacement.recover(json).catch(() => {});
    return manifest;
  }

  async function save(
    snapshot: Snapshot,
    lockCommit?: (commit: () => Promise<void>) => Promise<void>,
    onPublished?: (saved: Snapshot) => void,
  ) {
    validate(snapshot);
    if (unconfirmed) await unconfirmed();
    const stored = await storage.getItem(head);
    if (
      (stored === null ? null : JSON.parse(stored).revision) !== (current?.revision ?? null) ||
      (migrating && !(await storage.getAllKeys()).includes(oldKey))
    ) {
      throw Error('Body data changed in another session');
    }
    const revision = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    await cleanup();
    const parts: Parts = snapshot.data ? { ...current?.parts } : {};
    const writes: [string, string][] = [];
    const retired: string[] = snapshot.data ? [] : Object.values(current?.parts ?? {}).flat();
    for (const [name, json] of changes(current?.data ?? null, snapshot.data)) {
      if (parts[name]) retired.push(...parts[name]);
      delete parts[name];
      if (json === null) continue;
      const keys: string[] = [];
      for (let start = 0; start < json.length; ) {
        let end = start + maxChars;
        if (/[\uD800-\uDBFF]/.test(json.charAt(end - 1))) end--;
        const key = prefix + revision + ':' + writes.length;
        writes.push([key, json.slice(start, end)]);
        keys.push(key);
        start = end;
      }
      parts[name] = keys;
    }
    const receipt = retired.length ? replacement.receiptFor(stored!, revision, retired) : null;
    if (receipt) {
      const live = new Set(Object.values(parts).flat());
      if (retired.some((key) => live.has(key))) throw Error('Shard still in use');
    }
    // A pause followed by a resume must also invalidate outstanding edits
    // from the previous consent period. Older v3 records need no migration.
    const privacyRevision =
      current && current.paused !== snapshot.paused ? revision : current?.privacyRevision;
    const next: Manifest = { ...snapshot, version: 3, revision, privacyRevision, parts };
    const member = slot && { id, order: slot.order };
    const json = JSON.stringify({ ...next, data: metadata(next.data), member });
    if (json.length > maxChars) throw Error('Body metadata too large');
    function publish(coordinated = false) {
      current = next;
      unconfirmed = finishRemoval = undefined;
      if (migrating) pendingRemoval = [oldKey];
      migrating = false;
      slot?.published(json, coordinated);
      onPublished?.(next);
    }
    async function discardStaged() {
      pendingRemoval = writes.map(([key]) => key);
      await cleanup().catch(() => {});
    }
    // A rejected setItem may have published the header. Never queue its shards
    // for removal unless we can still see the exact pre-write header.
    async function verifyPublication() {
      const actual = await storage.getItem(head);
      if (actual === stored) {
        unconfirmed = undefined;
        await discardStaged();
        if (receipt) await replacement.recover(actual);
        return false;
      }
      if (actual !== json) throw Error('Publication superseded');
      const keys = Object.values(parts).flat();
      const values = new Map(keys.length ? await storage.multiGet(keys) : []);
      if (
        keys.some((key) => !values.get(key)) ||
        writes.some(([key, value]) => values.get(key) !== value) ||
        (await storage.getItem(head)) !== json
      )
        throw Error('Cannot verify published snapshot');
      publish();
      return true;
    }
    // Copy-on-write: only the final setItem publishes the new snapshot. Web multiSet
    // can partially succeed, so never overwrite any currently referenced value.
    let attempted = false;
    try {
      if (writes.length) await storage.multiSet(writes);
      const commit = async () => {
        if (slot) await slot.check('publish');
        if ((migrating || (receipt && !slot)) && writes.length) {
          const check = new Map(await storage.multiGet(writes.map(([key]) => key)));
          if (writes.some(([key, value]) => check.get(key) !== value)) {
            if ((await storage.getItem(head)) !== stored) throw Error('Body data changed during save');
            throw Error(migrating ? 'Migration check failed' : 'Replacement check failed');
          }
        }
        await replacement.recover(stored);
        if (slot?.privacy && current && current.paused !== snapshot.paused) {
          // Privacy changes publish only the verified member's existing
          // data. No queued draft or shard replacement belongs to this edit.
          if (!stored || writes.length || receipt) throw Error('Unexpected privacy edit');
          await slot.privacy(stored, json);
          publish(true);
          return;
        }
        // AsyncStorage on web settles in microtasks. Keep publication and
        // successful cleanup in the same event turn as authorization.
        const staged =
          receipt && slot ? await replacement.prepare(stored!, receipt, writes, retired) : undefined;
        attempted = true;
        try {
          await storage.setItem(head, json);
          if (retired.length && (await storage.getItem(head)) !== json)
            throw Error('Replacement not published');
        } catch (error) {
          unconfirmed = verifyPublication;
          let verified;
          try {
            verified = await verifyPublication();
          } catch (unknown) {
            slot?.uncertain();
            throw unknown;
          }
          if (!verified) throw error;
        }
        if (current !== next) publish();
        if (receipt) {
          try {
            await replacement.remove(retired);
          } catch (error) {
            await staged?.retain(json);
            // The standalone v3 writer has no member transitions or lock.
            // Persist its failed batch only against the exact published head.
            if (!slot && (await storage.getItem(head)) === json) await replacement.prepare(json, receipt);
            throw error;
          }
          if (slot) await replacement.clear(staged?.cancel);
        }
      };
      if (lockCommit) await lockCommit(commit);
      else await commit();
    } catch (error) {
      if (!attempted) await discardStaged();
      if (slot?.writer && receipt && current === next) throw new RetirementPending(error);
      throw error;
    }
    await cleanup();
  }

  async function erase(scope?: RemovalScope) {
    const keys = await storage.getAllKeys();
    const raw = await storage.getItem(head);
    const fallback = raw === null && id === firstId ? await storage.getItem(oldKey) : null;
    const saved = JSON.parse(raw ?? fallback ?? 'null');
    const target = raw === null ? oldKey : head;
    if (
      !saved ||
      !keys.includes(target) ||
      saved.version !== (raw === null ? 2 : 3) ||
      (current && saved.revision !== current.revision) ||
      (migrating && raw !== null) ||
      (scope !== undefined && scope !== (saved.data ? 'member' : 'draft'))
    )
      throw Error('Missing or changed deletion target');
    validate(saved);
    if (slot) await slot.check();
    await replacement.recover(raw);
    // Remove superseded copies before their replacement can disappear, even
    // if a partial batch fails. A draft never supersedes the FitLife original.
    if (id === firstId) {
      if (!saved.data && keys.includes(oldKey)) checkOldDraft(await storage.getItem(oldKey));
      const copies = keys.filter(
        (key) => (raw !== null && key === oldKey) || (saved.data && key === legacyKey),
      );
      if (copies.length) {
        if ((await removeBatch(storage, copies)).length) throw Error('Cannot retire older copies');
        if (slot) await slot.check();
      }
    }
    // Never mix the header and shards in one non-atomic batch. While the
    // header exists every referenced shard must remain readable on restart.
    const settle = saved.data && raw && slot ? await slot.authorizeRemoval(raw) : undefined;
    // The legacy, unscoped standalone reset also removes unpublished keys.
    // A member confirmation only covers its actual manifest.
    const shards =
      !saved.data || slot || !raw
        ? []
        : scope === undefined
          ? keys.filter((key) => key.startsWith(prefix))
          : Object.values<string[]>(saved.parts).flat();
    if (shards.some((key) => !key.startsWith(prefix))) throw Error('Invalid shard owner');
    for (let attempt = 0; ; attempt++) {
      if (saved.data) finishRemoval = () => finish(target, shards, settle);
      try {
        await storage.multiRemove([target]);
        // A draft has no dependent shards. Acknowledgement of this single
        // removal completes it without requiring another storage operation.
        if (!saved.data) break;
      } catch {
        // The deletion may already be durable. Decide from the header below.
      }
      const observed = await storage.getItem(target).catch(() => {
        throw new RemovalUnconfirmed();
      });
      if (observed === null) break;
      if (observed !== (raw ?? fallback)) throw new RemovalUnconfirmed();
      finishRemoval = undefined;
      if (!saved.data || attempt) {
        await settle?.(false);
        throw Error('Header deletion refused');
      }
      if (slot) await slot.check();
    }
    await finish(target, shards, settle);
  }

  async function finish(target: string, shards: string[], settle?: SettleRemoval) {
    // Retry only the original list. A replacement using the same member ID
    // must never be included in a cleanup after an interrupted deletion.
    try {
      if (settle) await settle(true);
      else await removeDetached(storage, target, shards);
    } catch {
      throw new RemovalUnconfirmed();
    }
    current = null;
    unconfirmed = finishRemoval = undefined;
    migrating = false;
    pendingRemoval = [];
  }

  return {
    read,
    save,
    erase,
    recoverReplacement: replacement.recover,
    snapshot: () => current,
    get unconfirmed() {
      return unconfirmed;
    },
    get finishRemoval() {
      return finishRemoval;
    },
  };
}
