import {
  createLocalStore,
  firstId,
  headFor,
  legacyKey,
  memberPrefix,
  oldKey,
  Snapshot,
  Storage,
} from './local';

export type Member = { id: string; name: string };
type Header = { id: string; order: number; name: string | null; raw: string };

// The v3 manifests themselves are the index. A switch republishes just the
// destination manifest with a higher order. Deleting it reveals the previous
// selection, including when abandoning a draft after a restart.
async function index(storage: Storage) {
  const keys = await storage.getAllKeys();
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
        (id !== firstId && !/^m[a-z0-9]+-[a-z0-9]+$/.test(id)) ||
        (!member ? id !== firstId : member.id !== id || !Number.isSafeInteger(member.order) || order < 1)
      )
        throw Error('Invalid member');
      // Use the existing unnamed label for an unreadable inactive profile.
      // Its full contents must pass validation before it can become active.
      const name = typeof data?.profile?.name === 'string' ? data.profile.name : '';
      return { id, order, name: data ? name : null, raw };
    })
    .sort((a, b) => b.order - a.order);
}

function membersOf(rows: Header[]) {
  return rows
    .flatMap(({ id, name }) => (name === null ? [] : [{ id, name }]))
    .sort((a, b) => a.id.localeCompare(b.id));
}

// Web Locks serialize callbacks but one renderer can still see stale
// localStorage after the previous callback has returned. Pin a token when
// opening the family. Before changing its order, compare and replace the
// token in one transaction, waiting for commit before touching manifests.
// This store holds only a random nonce, never a member ID or snapshot.
function browserVersion(expected?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('body-publication-lock', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('mutex');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction('mutex', expected === undefined ? 'readonly' : 'readwrite');
        const store = tx.objectStore('mutex');
        const read = store.get(0);
        let version: string;
        tx.oncomplete = () => resolve(version);
        tx.onabort = () => reject(tx.error ?? Error('Body family changed in another session'));
        read.onsuccess = () => {
          version = read.result ?? '';
          if (expected === undefined) return;
          if (version !== expected) {
            tx.abort();
            return;
          }
          version = crypto.getRandomValues(new Uint32Array(4)).join('-');
          store.put(version, 0);
        };
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

// Serialize member transitions across supported tabs. Normal writes use the
// per-session queue and recheck every manifest just before publication.
let localLock = Promise.resolve();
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

  let version: string | undefined;

  async function reserveChange() {
    await check();
    if (typeof document === 'undefined') return;
    if (version === undefined) throw Error('Cannot verify family version');
    // Keep our committed token even if the subsequent local write fails,
    // so the same writer can retry without letting stale tabs join in.
    version = await browserVersion(version);
    await check();
  }

  async function check() {
    const actual = await index(storage);
    if (
      actual.length !== rows.length ||
      actual.some((row, i) => row.raw !== rows[i].raw || row.id !== rows[i].id) ||
      (!rows.length &&
        ((await storage.getItem(oldKey)) !== old || (await storage.getItem(legacyKey)) !== legacy))
    ) {
      throw Error('Body family changed in another session');
    }
  }

  function slot(id: string, order: number) {
    if (!Number.isSafeInteger(order)) throw Error('Invalid order');
    return createLocalStore(storage, {
      id,
      order,
      check,
      published(raw) {
        const { data } = JSON.parse(raw);
        rows = [
          { id, order, raw, name: data ? data.profile.name : null },
          ...rows.filter((r) => r.id !== id),
        ];
        old = legacy = null;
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
    // profile, but cannot safely publish a different member order.
    if (typeof document !== 'undefined') version = await browserVersion().catch(() => undefined);
    rows = await index(storage);
    if (
      rows.some((r, i) => i > 0 && (r.name === null || rows[i - 1].order === r.order)) ||
      (rows.length > 1 && rows[0].id === firstId && rows[0].name === null)
    )
      throw Error('Invalid member order');
    old = rows.length ? null : await storage.getItem(oldKey);
    legacy = rows.length ? null : await storage.getItem(legacyKey);
    const id = rows[0]?.id ?? firstId;
    const store = slot(id, rows[0]?.order || 1);
    const saved = await store.read();
    await check();
    const adding = id !== firstId && !saved?.data;
    if (adding && rows.length < 2) throw Error('Missing original member');
    const previous = id === firstId && !saved?.data ? await storage.getItem(legacyKey) : null;
    const members = saved?.data && !rows.length ? [{ id, name: saved.data.profile.name }] : membersOf(rows);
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

  function save(snapshot: Snapshot) {
    if (pending && rows[0]?.id !== pending) {
      return exclusive(async () => {
        await reserveChange();
        await write(snapshot);
      });
    }
    return write(snapshot);
  }

  async function write(snapshot: Snapshot) {
    await check();
    await current.save(snapshot);
    if (snapshot.data) {
      pending = null;
      if (rows[0].id === firstId && (await storage.getItem(legacyKey)) !== null)
        await storage.multiRemove([legacyKey]);
    }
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

  async function remove() {
    await check();
    const id = pending ?? rows[0]?.id ?? firstId;
    const remaining = rows.filter((r) => r.id !== id);
    const other = remaining[0];
    const target = slot(other?.id ?? firstId, other?.order || 1);
    const saved = other ? await target.read() : null;
    if (other && !saved?.data) throw Error('Missing previous member');
    await check();
    if (!pending || rows[0]?.id === pending) {
      await reserveChange();
      // Remove older fallbacks before their replacement can disappear.
      if (id === firstId && rows.length) {
        const keys = (await storage.getAllKeys()).filter((k) => k === oldKey || k === legacyKey);
        if (keys.length) await storage.multiRemove(keys);
      }
      await current.erase();
    }
    rows = remaining;
    old = legacy = pending = null;
    current = target;
    return { saved, members: membersOf(rows), adding: false, activeId: other?.id ?? null, previous: null };
  }

  return { open, begin, save, select, remove, pendingId: () => pending };
}
