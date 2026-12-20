import { isAvatarId, type AvatarId } from '../types';
import {
  createLocalStore,
  firstId,
  headFor,
  legacyKey,
  memberPrefix,
  oldKey,
  receiptParts,
  remainingKeys,
  replacementKey,
  replacementProof,
  removeBatch,
  removeDetached,
  RemovalScope,
  Snapshot,
  Storage,
  validId,
} from './local';
import { reconcile } from './concurrent';
import { navigationEntry } from './reload';

export type Member = { id: string; name: string; avatarId?: AvatarId };

export const memberRole = (id: string) => (id === firstId ? '主用户' : '家人');

export function memberOf(id: string, { name, avatarId }: Pick<Member, 'name' | 'avatarId'>): Member {
  return isAvatarId(avatarId) ? { id, name, avatarId } : { id, name };
}

export class PrivacyChanged extends Error {
  constructor(readonly saved: Snapshot) {
    super('Profile use changed in another window');
  }
}
type Header = { id: string; order: number; name: string | null; avatarId?: AvatarId; raw: string };

// The receipt contains only the publishing revision and immutable shard IDs.
// Never accept arbitrary storage keys, including another member's namespace.
const removalPrefix = '@body:removal:';
function removalParts(id: string, receipt: string) {
  const [owner, revision, ...suffixes]: unknown[] = JSON.parse(receipt);
  return receiptParts(id, owner, revision, suffixes);
}

function receiptFor(id: string, raw: string) {
  const { revision, parts } = JSON.parse(raw);
  const prefix = headFor(id) + ':part:';
  const keys = Object.values<string[]>(parts).flat();
  if (!keys.length) return null;
  if (keys.some((key) => !key.startsWith(prefix))) throw Error('Invalid shard owner');
  const receipt = JSON.stringify([id, revision, ...keys.map((key) => key.slice(prefix.length))]);
  removalParts(id, receipt);
  return receipt;
}

// The v3 manifests themselves are the index. A switch republishes just the
// destination manifest with a higher order. Deleting it reveals the previous
// selection, including when abandoning a draft after a restart.
function headerKeys(keys: readonly string[]) {
  return keys.filter(
    (k) =>
      k === headFor(firstId) || (k.startsWith(memberPrefix) && !k.slice(memberPrefix.length).includes(':')),
  );
}

async function index(storage: Storage, knownKeys?: readonly string[]) {
  const heads = headerKeys(knownKeys ?? (await storage.getAllKeys()));
  const rows = new Map(heads.length ? await storage.multiGet(heads) : []);
  return heads
    .map((key): Header => {
      const raw = rows.get(key);
      if (!raw) throw Error('Missing member');
      const { version, revision, member, data, draft } = JSON.parse(raw);
      const id = key === headFor(firstId) ? firstId : key.slice(memberPrefix.length);
      const order = member?.order ?? 0;
      if (
        version !== 3 ||
        !revision ||
        (!data && !draft) ||
        !validId(id) ||
        (!member ? id !== firstId : member.id !== id || !Number.isSafeInteger(member.order) || order < 1)
      )
        throw Error('Invalid member');
      // Use the existing unnamed label for an unreadable inactive profile.
      // Its full contents must pass validation before it can become active.
      const name = typeof data?.profile?.name === 'string' ? data.profile.name : '';
      return { id, order, name: data ? name : null, avatarId: data?.profile?.avatarId, raw };
    })
    .sort((a, b) => b.order - a.order);
}

function membersOf(rows: Header[]) {
  return rows
    .flatMap(({ id, name, avatarId }) => (name === null ? [] : [memberOf(id, { name, avatarId })]))
    .sort((a, b) => a.id.localeCompare(b.id));
}

// Bind the temporary key to this tab's history entry. A navigation (including
// opening a copy of this tab) must not be able to claim a reload's receipt.
type Publication = { id: string; epoch: string; before: string; after: string };
const isRevision = (value: unknown) => typeof value === 'string' && /^[a-z0-9]+-[a-z0-9]+$/.test(value);
function validPublication({ id, epoch, before, after }: Publication) {
  return (
    validId(id) &&
    (epoch === '' || /^\d+(-\d+){3}$/.test(epoch)) &&
    before !== after &&
    isRevision(before) &&
    isRevision(after)
  );
}

function reloadSlot() {
  const slot = navigationEntry();
  if (slot) return { key: '@body:publication:' + slot.entry, reload: slot.reload };
}

function takePublication(): Publication | undefined {
  try {
    const slot = reloadSlot();
    if (!slot) return;
    const raw = sessionStorage.getItem(slot.key);
    if (raw === null) return;
    sessionStorage.removeItem(slot.key);
    if (!slot.reload) return;
    const value = JSON.parse(raw);
    if (!Array.isArray(value) || value.length !== 4 || !value.every((v) => typeof v === 'string')) return;
    const [id, epoch, before, after] = value;
    const receipt = { id, epoch, before, after };
    if (validPublication(receipt)) return receipt;
  } catch {
    // Storage can be unavailable. Keep the ordinary version checks in force.
  }
}

// A browser may cache localStorage separately in each renderer. Only one
// connection may publish. A database upgrade revokes the previous writer
// and drains its transactions before the next tab can take over. Opening
// another read-only tab does not interrupt immediate saves in the first.
function browserWriter() {
  const name = 'body-publication-lock';
  const nonce = () => crypto.getRandomValues(new Uint32Array(4)).join('-');
  let connection: IDBDatabase | undefined;
  let owner = false;
  // The epoch changes on member transitions, even delete + recreate with
  // the same ID. Within it, a new revision identifies each ordinary edit.
  let seen: string | undefined;
  let token = '';
  let outstanding = new Set<IDBValidKey>();
  let pending: Publication | undefined;
  let interrupted: (() => void) | undefined;
  let retirementRevoked = false;

  function close() {
    pending = undefined;
    connection?.close();
    connection = undefined;
    owner = false;
  }

  window.addEventListener('pagehide', (event) => {
    // A crashed writer may leave the flag set. An upgrade can always
    // reclaim it. No profile or draft is copied to the coordination store.
    if (connection && owner) {
      // pagehide cannot wait for a queued transaction. While we still
      // own this publication, finish only its exact failed retirement.
      try {
        interrupted?.();
      } catch {
        // Leave the receipt intact. A subsequent reader must verify it.
        console.warn('Could not finish shard retirement before closing');
      }
      if (!event.persisted && pending && validPublication(pending)) {
        try {
          const slot = reloadSlot();
          const { id, epoch, before, after } = pending;
          if (slot) sessionStorage.setItem(slot.key, JSON.stringify([id, epoch, before, after]));
        } catch {
          // Never delay the publication or lock release for a reload.
        }
      }
      const tx = connection.transaction('mutex', 'readwrite');
      tx.objectStore('mutex').delete(1);
      tx.commit?.();
    }
    close();
  });

  function connect(upgrade?: number, transition = false) {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, upgrade);
      let blocked = false;
      let reserved: string | undefined;
      // Pick up interrupted replacements in the existing ownership transaction.
      // A stale renderer may see the new header but miss the local receipt.
      const prefix = replacementProof('');
      const range = IDBKeyRange.bound(prefix, prefix + '\uffff');
      let proofs: IDBRequest<IDBValidKey[]>;
      request.onblocked = () => {
        blocked = true;
        reject(Error('Cannot obtain exclusive family access'));
      };
      request.onerror = () => reject(request.error);
      request.onupgradeneeded = (event) => {
        const tx = request.transaction!;
        if (blocked) return tx.abort();
        if (!event.oldVersion) request.result.createObjectStore('mutex');
        if (!upgrade) return;
        const store = tx.objectStore('mutex');
        proofs = store.getAllKeys(range);
        const read = store.get(0);
        read.onsuccess = () => {
          const latest = read.result ?? '';
          if (transition && latest !== seen) return tx.abort();
          reserved = transition ? nonce() : latest;
          if (transition) store.put(reserved, 0);
          store.put(true, 1);
        };
      };
      request.onsuccess = () => {
        const db = request.result;
        let released = false;
        db.onversionchange = db.onclose = () => {
          released = true;
          db.close();
          if (connection === db) {
            retirementRevoked = !!interrupted;
            close();
          }
        };
        function accept(value: string, owns: boolean) {
          if (released || blocked) return conflict();
          if (seen === undefined || transition) seen = value;
          token = value;
          outstanding = new Set(proofs.result);
          owner = owns;
          retirementRevoked = false;
          connection = db;
          resolve(db);
        }
        function conflict() {
          db.close();
          reject(Error('Body family changed in another session'));
        }
        if (upgrade && reserved !== undefined) return accept(reserved, true);
        // Another request won an upgrade to the same version.
        if (transition) return conflict();
        const tx = db.transaction('mutex', 'readwrite');
        const store = tx.objectStore('mutex');
        proofs = store.getAllKeys(range);
        const read = store.get(0);
        const taken = store.get(1);
        taken.onsuccess = () => {
          if (!taken.result) store.put(true, 1);
        };
        tx.onabort = conflict;
        tx.oncomplete = () => accept(read.result ?? '', !taken.result);
      };
    });
  }

  const sameEpoch = () => token.split(':')[0] === seen?.split(':')[0];

  async function acquire(transition: boolean) {
    if (seen === undefined) throw Error('Cannot verify family version');
    let db = connection ?? (await connect());
    // Two non-owners can request the same upgrade. Only the actual
    // upgrader owns it. The loser can ask for the next turn for an edit,
    // never for a stale switch or deletion.
    for (let attempt = 0; attempt < (transition ? 1 : 3) && (transition || !owner); attempt++) {
      // Even requesting an upgrade revokes the current writer. A reconnect
      // or a lost upgrade race may already have revealed a new generation.
      // Don't interrupt its deletion between confirming and retiring shards.
      if (!sameEpoch()) break;
      close();
      db = await connect(db.version + 1, transition);
    }
    if (!owner || db !== connection || !sameEpoch()) throw Error('Family changed in another session');
    return db;
  }

  return {
    open: async () => connection ?? connect(),
    retirementRevoked: () => retirementRevoked,
    matches: (revision: string) => !!connection && (!token.includes(':') || token.split(':')[1] === revision),
    epoch: () => seen?.split(':')[0],
    observe(revision: string) {
      if (token === seen?.split(':')[0] + ':' + revision) seen = token;
    },
    reserve: () => acquire(true),
    async edit() {
      await acquire(false);
      return token.split(':')[1];
    },
    // A storage event can reach another renderer before the initiating
    // transaction commits. Do not lift its pause on that event alone.
    verifyResume(revision: string) {
      return new Promise<void>((resolve, reject) => {
        const db = connection;
        if (!db) throw Error('Cannot confirm resume');
        const tx = db.transaction('mutex');
        const read = tx.objectStore('mutex').get(0);
        tx.onabort = () => reject(Error('Cannot confirm resume'));
        tx.oncomplete = () => {
          if (db !== connection || read.result !== seen?.split(':')[0] + ':' + revision)
            return reject(Error('Resume superseded'));
          token = seen = read.result;
          resolve();
        };
      });
    },
    // Unlike ordinary edits, a privacy transition must never rely on a
    // reload receipt to advance the coordinator across consent periods.
    // Wait for an active transaction, then publish in its verified turn.
    privacy(head: string, previous: string, next: string, checkIndex: () => void) {
      return new Promise<void>((resolve, reject) => {
        const db = connection;
        const before = token;
        const [epoch, revision] = before.split(':');
        if (!db || !owner || !sameEpoch() || (revision && revision !== JSON.parse(previous).revision))
          throw Error('Stale privacy transition');
        const after = epoch + ':' + JSON.parse(next).revision;
        const held = () => owner && connection === db && token === before;
        const tx = db.transaction('mutex', 'readwrite');
        const store = tx.objectStore('mutex');
        const taken = store.get(1);
        const read = store.get(0);
        let attempted = false;
        read.onsuccess = () => {
          if (!held() || taken.result !== true || (read.result ?? '') !== before) return tx.abort();
          store.put(after, 0);
          const verify = store.get(0);
          verify.onsuccess = () => {
            if (!held() || verify.result !== after) return tx.abort();
            try {
              checkIndex();
              attempted = true;
              localStorage.setItem(head, next);
              if (localStorage.getItem(head) !== next) return tx.abort();
              tx.commit?.();
            } catch {
              tx.abort();
            }
          };
        };
        tx.onabort = () => {
          try {
            if (attempted && held() && localStorage.getItem(head) === next)
              localStorage.setItem(head, previous);
          } finally {
            reject(Error('Cannot confirm privacy transition'));
          }
        };
        tx.oncomplete = () => {
          if (!held() || !attempted) return reject(Error('Writer released'));
          token = seen = after;
          pending = undefined;
          resolve();
        };
      });
    },
    // Acquire normally, then hold the same connection across the regular
    // full member read. A receipt can only advance the exact predecessor.
    async resume(publication: Publication) {
      const previous = publication.epoch + ':' + publication.before;
      if (token !== previous) return;
      const db = await acquire(false);
      if (token !== previous) return;
      const next = publication.epoch + ':' + publication.after;
      const held = () => db === connection && owner && token === previous;
      return () =>
        new Promise<void>((resolve, reject) => {
          if (!held()) throw Error('Writer released');
          const tx = db.transaction('mutex', 'readwrite');
          const store = tx.objectStore('mutex');
          const taken = store.get(1);
          const read = store.get(0);
          read.onsuccess = () => {
            if (!held() || taken.result !== true || read.result !== previous) return tx.abort();
            store.put(next, 0);
            const verify = store.get(0);
            verify.onsuccess = () => {
              if (!held() || verify.result !== next) tx.abort();
            };
          };
          tx.onabort = () => reject(Error('Cannot confirm publication'));
          tx.oncomplete = () => {
            if (!held()) return reject(Error('Writer released'));
            token = seen = next;
            resolve();
          };
        });
    },
    // Queue authorization before publishing. The localStorage commit and
    // readback run in this turn's microtasks, while the transaction is active.
    // Cancel in the same transaction on success. Only a failed cleanup
    // needs a durable proof. A queued put can disappear on navigation.
    hasProof: (key: string) => outstanding.has(key),
    stageProof(key: string, value: string) {
      if (!connection || !owner) throw Error('Writer released');
      const db = connection;
      const tx = db.transaction('mutex', 'readwrite');
      const store = tx.objectStore('mutex');
      store.put(value, key);
      outstanding.add(key);
      return {
        cancel() {
          store.delete(key);
          outstanding.delete(key);
        },
        async retain(finish: () => void) {
          const retry = () => {
            if (owner && connection === db) finish();
          };
          interrupted = retry;
          try {
            await new Promise<void>((resolve, reject) => {
              const read = store.get(key);
              tx.oncomplete = () =>
                read.result === value ? resolve() : reject(Error('Cannot verify replacement proof'));
              tx.onabort = () => reject(Error('Replacement proof aborted'));
            });
          } catch (error) {
            // No usable confirmation. Retry from the live writer's own
            // verified publication only, and still report the failed save.
            retry();
            throw error;
          } finally {
            if (interrupted === retry) interrupted = undefined;
          }
        },
      };
    },
    // Keep the authorization with the publication lock, independent of a
    // renderer's possibly stale (or externally edited) localStorage.
    proof(key: string, value?: string | null) {
      return new Promise<string | undefined>((resolve, reject) => {
        const db = connection;
        if (!db || !owner) throw Error('Writer released');
        const tx = db.transaction('mutex', 'readwrite');
        const store = tx.objectStore('mutex');
        if (value === null) store.delete(key);
        else if (value !== undefined) store.put(value, key);
        const read = store.get(key);
        tx.onabort = () => reject(Error('Cannot verify deletion'));
        tx.oncomplete = () => {
          if (!owner || db !== connection) reject(Error('Writer released'));
          else {
            if (read.result === undefined) outstanding.delete(key);
            resolve(read.result);
          }
        };
      });
    },
    record(revision?: string, member?: string, previous?: string) {
      // AsyncStorage on web settles in microtasks. Queue the token as
      // soon as the manifest is published, even if later cleanup fails.
      if (!connection || !owner) throw Error('Writer released');
      const tx = connection.transaction('mutex', 'readwrite');
      // With no verifiable reply, neither revision is authoritative. Use
      // the same fresh epoch as a transition to invalidate stale editors.
      const [epoch, prior] = token.split(':');
      const next = revision ? epoch + ':' + revision : nonce();
      tx.objectStore('mutex').put(next, 0);
      tx.commit?.();
      // Local publication is synchronous. The coordination write may still
      // be queued behind a reader when this document disappears. Track only
      // the gap since the last acknowledged version of this same member.
      if (member && revision && prior && previous === prior) {
        if (pending?.id === member && pending.epoch === epoch && pending.after === prior)
          pending.after = revision;
        else pending = { id: member, epoch, before: prior, after: revision };
        const chain = pending;
        tx.oncomplete = () => {
          if (pending !== chain) return;
          if (pending.after === revision) pending = undefined;
          else pending.before = revision;
        };
        tx.onabort = () => {
          if (pending === chain) pending = undefined;
        };
      } else pending = undefined;
      token = seen = next;
    },
  };
}

// Serialize member transitions across supported tabs. Normal writes use the
// per-session queue and recheck every manifest just before publication.
let localLock = Promise.resolve();
let localEdits = Promise.resolve();
const generations = new WeakMap<Storage, object>();
export function exclusive<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('body-local', task);
  }
  // Native and single-runtime clients can share more than one store.
  const result = localLock.then(task);
  localLock = result.then(
    () => {},
    () => {},
  );
  return result;
}

export function createFamilyStore(storage: Storage) {
  let rows: Header[] = [];
  let old: string | null = null;
  let legacy: string | null = null;
  let ownRevision: string | undefined;
  const reviewing = () => !rows.length || (rows[0].id === firstId && rows[0].name === null);

  const writer = typeof document !== 'undefined' ? browserWriter() : null;
  let generation = generations.get(storage);

  async function reserveChange(expected = rows) {
    await check(expected);
    if (writer) {
      await writer.reserve();
      await check(expected);
    } else {
      generation = {};
      generations.set(storage, generation);
    }
  }

  async function check(expected = rows, publishing?: string) {
    const keys = await storage.getAllKeys();
    const actual = await index(storage, keys);
    if (
      (!writer && generation !== generations.get(storage)) ||
      actual.length !== expected.length ||
      actual.some((row, i) => row.raw !== expected[i].raw || row.id !== expected[i].id) ||
      (!expected.length && (await storage.getItem(oldKey)) !== old) ||
      (expected !== rows && rows[0].id === firstId && (await storage.getItem(legacyKey)) !== null) ||
      (reviewing() && (await storage.getItem(legacyKey)) !== legacy)
    ) {
      throw Error('Body family changed in another session');
    }
    // Don't publish a replacement over an interrupted removal (including
    // a new first member created without restarting the app).
    if (!publishing) return;
    const creating = !actual.some((row) => row.id === publishing);
    const listed = keys.includes(removalPrefix + publishing);
    if (!creating && !listed) return;
    const receipt = await storage.getItem(removalPrefix + publishing);
    if (receipt !== null) await settle(publishing, receipt, creating);
    else if (listed) throw Error('Missing deletion receipt');
  }

  // Native publications and transitions share exclusive(). Keep a separate
  // confirmation there too: a lone, altered or partially written list never
  // grants permission to remove a shard.
  async function proof(id: string, value?: string | null) {
    const key = '@body:confirmed:' + id;
    if (writer) return writer.proof(key, value);
    if (value === null) await removeBatch(storage, [key]);
    else if (value !== undefined) await storage.setItem(key, value);
    return (await storage.getItem(key)) ?? undefined;
  }

  async function settle(id: string, receipt: string, detached?: boolean) {
    const key = removalPrefix + id;
    const parts = removalParts(id, receipt);
    const confirmed = await proof(id);
    const stored = await storage.getItem(key);
    if ((stored !== null && stored !== receipt) || (confirmed !== undefined && confirmed !== receipt))
      throw Error('Deletion receipt changed');
    const active = await index(storage);
    const head = await storage.getItem(headFor(id));
    if (head !== null) {
      // Interrupted before the header was removed. Even a previously
      // confirmed operation must never resume deletion of a live member.
      if (detached || active.find((row) => row.id === id)?.raw !== head || receiptFor(id, head) !== receipt)
        throw Error('Member replaced');
    } else {
      if (detached === false || active.some((row) => row.id === id)) throw Error('Header changed');
      const live = new Set(active.flatMap((row) => Object.values(JSON.parse(row.raw).parts).flat()));
      const rest = await remainingKeys(storage, parts);
      if (rest.length && (stored !== receipt || confirmed !== receipt || rest.some((k) => live.has(k))))
        throw Error('Cannot prove detached ownership');
      await removeDetached(storage, headFor(id), rest);
    }
    // Retire authorization first. A crash between these two operations
    // leaves only a harmless receipt, with no data left to remove.
    if (confirmed !== undefined && (await proof(id, null)) !== undefined) throw Error('Cannot retire proof');
    if (stored !== null && (await removeBatch(storage, [key])).length) throw Error('Cannot retire receipt');
  }

  async function authorizeRemoval(id: string, raw: string) {
    if (rows.find((row) => row.id === id)?.raw !== raw) throw Error('Deletion target changed');
    const receipt = receiptFor(id, raw);
    if (!receipt) return;
    const key = removalPrefix + id;
    const previous = await storage.getItem(key);
    if (previous !== null && previous !== receipt) throw Error('Unresolved deletion');
    await storage.setItem(key, receipt);
    if ((await proof(id, receipt)) !== receipt || (await storage.getItem(key)) !== receipt)
      throw Error('Cannot verify deletion receipt');
    await check();
    return (detached: boolean) => settle(id, receipt, detached);
  }

  function slot(id: string, order: number) {
    if (!Number.isSafeInteger(order)) throw Error('Invalid order');
    function checkPublished(raw: string) {
      if (
        rows[0]?.raw !== raw ||
        headerKeys(Object.keys(localStorage)).length !== rows.length ||
        rows.some((row) => localStorage.getItem(headFor(row.id)) !== row.raw)
      )
        throw Error('Publication superseded');
    }
    return createLocalStore(storage, {
      id,
      order,
      check: (phase) => check(rows, phase === 'publish' ? id : undefined),
      authorizeRemoval: (raw) => authorizeRemoval(id, raw),
      writer: writer ?? undefined,
      checkPublished,
      privacy: writer
        ? (before, after) => writer.privacy(headFor(id), before, after, () => checkPublished(before))
        : undefined,
      checkReferences(keys) {
        const other = rows.filter((row) => row.id !== id);
        const live = new Set(other.flatMap((row) => Object.values(JSON.parse(row.raw).parts).flat()));
        if (keys.some((key) => live.has(key))) throw Error('Shard still in use');
      },
      uncertain() {
        if (writer) writer.record();
        else {
          generation = {};
          generations.set(storage, generation);
        }
      },
      published(raw, coordinated) {
        const { data, revision, paused, privacyRevision } = JSON.parse(raw);
        const previous = writer && data && paused === false && rows[0]?.id === id && JSON.parse(rows[0].raw);
        ownRevision = revision;
        rows = [
          { id, order, raw, name: data ? data.profile.name : null, avatarId: data?.profile.avatarId },
          ...rows.filter((r) => r.id !== id),
        ];
        old = null;
        if (data) legacy = null;
        const prior =
          previous?.data && previous.paused === false && previous.privacyRevision === privacyRevision
            ? previous.revision
            : undefined;
        if (!coordinated) writer?.record(revision, id, prior);
      },
    });
  }

  // An untagged v3 head uses order 1 on its next ordinary save. Reserve
  // that number even if another tab is still reading the untagged version.
  const next = () => (rows[0]?.order || 1) + 1;
  let current = slot(firstId, 1);
  let pending: string | null = null;

  async function open() {
    const publication = writer && takePublication();
    // If the coordinator store is unavailable we can still open the current
    // profile, but cannot safely publish any changes.
    await writer?.open().catch(() => {});
    generation = generations.get(storage);
    const keys = await storage.getAllKeys();
    rows = await index(storage, keys);
    if (
      rows.some((r, i) => i > 0 && (r.name === null || rows[i - 1].order === r.order)) ||
      (rows.length > 1 && rows[0].id === firstId && rows[0].name === null)
    )
      throw Error('Invalid member order');
    old = rows.length ? null : await storage.getItem(oldKey);
    legacy = reviewing() ? await storage.getItem(legacyKey) : null;
    for (const key of keys) {
      if (!key.startsWith(removalPrefix)) continue;
      const owner = key.slice(removalPrefix.length);
      if (!validId(owner)) continue;
      try {
        await writer?.edit();
        await check();
        const receipt = await storage.getItem(key);
        if (receipt !== null) await settle(owner, receipt);
      } catch {
        // Preserve the receipt for the next open and keep siblings usable.
        // With no members left, require a retry before reusing the first ID.
        if (!rows.length && owner === firstId) throw Error('Unresolved deletion');
      }
    }
    const id = rows[0]?.id ?? firstId;
    const store = slot(id, rows[0]?.order || 1);
    const candidate = publication && publication.id === rows[0]?.id && JSON.parse(rows[0].raw);
    const confirm =
      writer &&
      publication &&
      candidate?.data &&
      candidate.member?.id === id &&
      candidate.paused === false &&
      (candidate.privacyRevision === undefined || isRevision(candidate.privacyRevision)) &&
      candidate.revision === publication.after &&
      candidate.privacyRevision !== publication.after
        ? await writer.resume(publication).catch(() => undefined)
        : undefined;
    const saved = await store.read();
    await check();
    if (
      confirm &&
      saved?.version === 3 &&
      saved.data &&
      saved.paused === false &&
      saved.privacyRevision === candidate.privacyRevision &&
      saved.revision === candidate.revision
    ) {
      // On any failure the normal conflict check in publish() stays in force.
      await confirm().catch(() => {});
      await check();
    }
    if (saved?.version === 3 && (keys.includes(replacementKey(id)) || keys.includes(replacementProof(id)))) {
      try {
        const revision = await writer?.edit();
        if (revision && revision !== saved.revision) throw Error('Publication superseded');
        await check();
        await store.recoverReplacement(rows[0].raw);
      } catch {
        // Keep the readable member and its receipt. A save or deletion
        // must finish recovery successfully before replacing this head.
      }
      await check();
    }
    const adding = id !== firstId && !saved?.data;
    if (adding && rows.length < 2) throw Error('Missing original member');
    const previous = id === firstId && !saved?.data ? legacy : null;
    const members = saved?.data && !rows.length ? [memberOf(id, saved.data.profile)] : membersOf(rows);
    current = store;
    pending = adding ? id : null;
    const unverifiedResume =
      writer &&
      saved?.version === 3 &&
      !saved.paused &&
      saved.privacyRevision === saved.revision &&
      !writer.matches(saved.revision);
    return { saved, members, adding, previous, activeId: saved?.data ? id : null, unverifiedResume };
  }

  async function begin() {
    await check();
    const id = 'm' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    if (rows.some((r) => r.id === id)) throw Error('Duplicate member');
    current = slot(id, next());
    pending = id;
    return id;
  }

  async function refresh(actual: Header[], revision?: string) {
    const active = actual[0];
    if (!writer && generation !== generations.get(storage)) throw Error('Member changed');
    if (
      !active ||
      !rows[0] ||
      active.id !== rows[0].id ||
      (active.order || 1) !== (rows[0].order || 1) ||
      actual.length !== rows.length ||
      actual.slice(1).some((r, i) => r.raw !== rows[i + 1].raw) ||
      (revision && JSON.parse(active.raw).revision !== revision)
    )
      throw Error('Cannot verify concurrent change');
    const latest = slot(active.id, active.order || 1);
    const saved = await latest.read();
    if (saved?.version !== 3 || saved.revision !== JSON.parse(active.raw).revision)
      throw Error('Concurrent change while reading');
    current = latest;
    rows = actual;
    writer?.observe(saved.revision);
    return saved;
  }

  async function refreshCurrent(revision?: string) {
    await writer?.open().catch(() => {});
    const saved = await refresh(await index(storage), revision);
    if (!revision && !saved.paused) await writer?.verifyResume(saved.revision);
    await check();
    return saved;
  }

  async function save(snapshot: Snapshot, base: Snapshot | null, published?: (saved: Snapshot) => void) {
    if (pending && rows[0]?.id !== pending) {
      return exclusive(async () => {
        await reserveChange();
        return write(snapshot, true, published);
      });
    }
    async function publish(revision?: string) {
      // Recover a lost acknowledgement only in the original writer's generation.
      const verify = current.unconfirmed;
      if (verify) {
        // The uncertain writer started an epoch with no revision. A revision
        // here proves another tab committed, even if our renderer is stale.
        if (revision) throw Error('Publication superseded in another window');
        const recover = async () => {
          if (!writer && generation !== generations.get(storage)) throw Error('Member changed');
          return verify();
        };
        if (await (writer ? recover() : exclusive(recover))) revision = undefined;
      }
      const actual = await index(storage);
      const active = actual[0];
      if (
        (revision && active && revision !== current.snapshot()?.revision) ||
        (!writer && active && active.raw !== rows[0]?.raw)
      ) {
        const prior = current.snapshot();
        const saved = await refresh(actual, revision);
        if (saved.privacyRevision !== prior?.privacyRevision || saved.paused !== prior?.paused)
          throw new PrivacyChanged(saved);
      }
      await check();
      const latest = current.snapshot();
      // A first publication may have succeeded before legacy cleanup failed.
      // Retry from our own verified revision, never another tab's activation.
      if (latest && !base?.data && latest.revision === ownRevision && !!latest.data === !!snapshot.data)
        base = latest;
      if (latest?.paused && (!base?.paused || snapshot.paused)) throw new PrivacyChanged(latest);
      // Explicit retry of a published replacement, with no following edits.
      // Verify the batch without publishing the same input a second time.
      if (writer && latest && snapshot === base) {
        await current.recoverReplacement(active.raw);
        return latest;
      }
      if (
        latest &&
        (base?.data !== latest.data || base?.draft !== latest.draft || base?.paused !== latest.paused)
      )
        return write(reconcile(base, snapshot, latest), false, published);
      return write(snapshot, false, published);
    }
    if (writer) return publish(await writer.edit());
    const edit = localEdits.then(() => publish());
    localEdits = edit.then(
      () => {},
      () => {},
    );
    return edit;
  }

  async function write(snapshot: Snapshot, reserved = false, published?: (saved: Snapshot) => void) {
    // Native setItem can yield after the last head check. Serialize that
    // publication with deletes/switches, leaving shard staging interruptible.
    // The first pending-member write already holds the transition lock.
    await current.save(snapshot, writer || reserved ? undefined : exclusive, published);
    if (snapshot.data) {
      pending = null;
      if (rows[0].id === firstId && (await storage.getItem(legacyKey)) !== null)
        await storage.multiRemove([legacyKey]);
    }
    return snapshot;
  }

  async function select(id: string) {
    await check();
    if (pending || !rows.some((r) => r.id === id && r.name !== null)) throw Error('Unknown member');
    const target = slot(id, next());
    const saved = await target.read();
    if (!saved?.data) throw Error('Missing member');
    await reserveChange();
    const { data, draft, paused } = saved;
    await target.save({ data, draft, paused });
    current = target;
    return { saved, members: membersOf(rows), adding: false, activeId: id, previous: null };
  }

  async function remove(scope: RemovalScope) {
    const id = pending ?? rows[0]?.id;
    if (!id || scope !== (pending || rows[0].name === null ? 'draft' : 'member'))
      throw Error('Missing or changed deletion target');
    const previous = scope === 'draft' && id === firstId ? legacy : null;
    // A saved draft may have masked an unreadable original during open().
    if (previous !== null) {
      const profile = JSON.parse(previous);
      if (!profile || typeof profile !== 'object' || Array.isArray(profile))
        throw Error('Invalid legacy profile');
    }
    const remaining = rows.filter((r) => r.id !== id);
    // An explicit second confirmation can finish detached shards only if
    // this writer started the deletion and every other header still matches.
    const finish =
      scope === 'member' && current.finishRemoval && (await storage.getItem(headFor(id))) === null
        ? current.finishRemoval
        : undefined;
    const expected = finish ? remaining : rows;
    await check(expected);
    const other = remaining[0];
    const target = slot(other?.id ?? firstId, other?.order || 1);
    const saved = other ? await target.read() : null;
    if (other && !saved?.data) throw Error('Missing previous member');
    await check(expected);
    if (!pending || rows[0]?.id === pending) {
      await reserveChange(expected);
      if (finish) await finish();
      else await current.erase(scope);
    }
    rows = remaining;
    old = pending = null;
    legacy = previous;
    current = target;
    return { saved, members: membersOf(rows), adding: false, activeId: other?.id ?? null, previous };
  }

  function target() {
    const epoch = writer?.epoch();
    const snapshot = current.snapshot();
    if (epoch === undefined || !snapshot?.data || !rows[0] || pending) return;
    return { id: rows[0].id, revision: snapshot.revision, privacyRevision: snapshot.privacyRevision, epoch };
  }

  const handoverTarget = () => (writer?.retirementRevoked() ? undefined : target());
  return {
    open,
    begin,
    save,
    select,
    remove,
    target,
    handoverTarget,
    refreshCurrent,
    pendingId: () => pending,
  };
}
