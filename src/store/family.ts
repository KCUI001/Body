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
async function index(storage: Storage, knownKeys?: readonly string[]) {
  const keys = knownKeys ?? (await storage.getAllKeys());
  const heads = keys.filter(
    (k) =>
      k === headFor(firstId) || (k.startsWith(memberPrefix) && !k.slice(memberPrefix.length).includes(':')),
  );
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

  function close() {
    connection?.close();
    connection = undefined;
    owner = false;
  }

  window.addEventListener('pagehide', () => {
    // A crashed writer may leave the flag set. An upgrade can always
    // reclaim it. No profile or draft is copied to the coordination store.
    if (connection && owner) {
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
          if (connection === db) close();
        };
        function accept(value: string, owns: boolean) {
          if (released || blocked) return conflict();
          if (seen === undefined || transition) seen = value;
          token = value;
          outstanding = new Set(proofs.result);
          owner = owns;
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

  async function acquire(transition: boolean) {
    if (seen === undefined) throw Error('Cannot verify family version');
    let db = connection ?? (await connect());
    // Two non-owners can request the same upgrade. Only the actual
    // upgrader owns it. The loser can ask for the next turn for an edit,
    // never for a stale switch or deletion.
    for (let attempt = 0; attempt < (transition ? 1 : 3) && (transition || !owner); attempt++) {
      close();
      db = await connect(db.version + 1, transition);
    }
    if (!owner || db !== connection || token.split(':')[0] !== seen.split(':')[0])
      throw Error('Family changed in another session');
    return db;
  }

  return {
    open: async () => connection ?? connect(),
    epoch: () => seen?.split(':')[0],
    observe(revision: string) {
      if (token === seen?.split(':')[0] + ':' + revision) seen = token;
    },
    reserve: () => acquire(true),
    async edit() {
      await acquire(false);
      return token.split(':')[1];
    },
    // Queue authorization before publishing. The localStorage commit and
    // readback run in this turn's microtasks, while the transaction is active.
    // On success cancel the proof in the SAME transaction. An interruption
    // leaves the put queued ahead of any ownership transfer. Never yield the
    // writer to a competing tab between staging and publishing the head.
    hasProof: (key: string) => outstanding.has(key),
    stageProof(key: string, value: string) {
      if (!connection || !owner) throw Error('Writer released');
      const store = connection.transaction('mutex', 'readwrite').objectStore('mutex');
      store.put(value, key);
      outstanding.add(key);
      return () => {
        store.delete(key);
        outstanding.delete(key);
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
    record(revision?: string) {
      // AsyncStorage on web settles in microtasks. Queue the token as
      // soon as the manifest is published, even if later cleanup fails.
      if (!connection || !owner) throw Error('Writer released');
      const tx = connection.transaction('mutex', 'readwrite');
      // With no verifiable reply, neither revision is authoritative. Use
      // the same fresh epoch as a transition to invalidate stale editors.
      const next = revision ? token.split(':')[0] + ':' + revision : nonce();
      tx.objectStore('mutex').put(next, 0);
      tx.commit?.();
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
    return createLocalStore(storage, {
      id,
      order,
      check: (phase) => check(rows, phase === 'publish' ? id : undefined),
      authorizeRemoval: (raw) => authorizeRemoval(id, raw),
      writer: writer ?? undefined,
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
      published(raw) {
        const { data, revision } = JSON.parse(raw);
        ownRevision = revision;
        rows = [
          { id, order, raw, name: data ? data.profile.name : null, avatarId: data?.profile.avatarId },
          ...rows.filter((r) => r.id !== id),
        ];
        old = null;
        if (data) legacy = null;
        writer?.record(revision);
      },
    });
  }

  // An untagged v3 head uses order 1 on its next ordinary save. Reserve
  // that number even if another tab is still reading the untagged version.
  const next = () => (rows[0]?.order || 1) + 1;
  let current = slot(firstId, 1);
  let pending: string | null = null;

  async function open() {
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
    const saved = await store.read();
    await check();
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
    return { saved, members, adding, previous, activeId: saved?.data ? id : null };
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
    await check();
    return saved;
  }

  async function save(snapshot: Snapshot, base: Snapshot | null) {
    if (pending && rows[0]?.id !== pending) {
      return exclusive(async () => {
        await reserveChange();
        return write(snapshot, true);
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
      if (
        latest &&
        (base?.data !== latest.data || base?.draft !== latest.draft || base?.paused !== latest.paused)
      )
        return write(reconcile(base, snapshot, latest));
      return write(snapshot);
    }
    if (writer) return publish(await writer.edit());
    const edit = localEdits.then(() => publish());
    localEdits = edit.then(
      () => {},
      () => {},
    );
    return edit;
  }

  async function write(snapshot: Snapshot, reserved = false) {
    // Native setItem can yield after the last head check. Serialize that
    // publication with deletes/switches, leaving shard staging interruptible.
    // The first pending-member write already holds the transition lock.
    await current.save(snapshot, writer || reserved ? undefined : exclusive);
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

  return { open, begin, save, select, remove, target, refreshCurrent, pendingId: () => pending };
}
