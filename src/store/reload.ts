import type { Data } from './body';
import { applyProtection, combineHabits, protection } from './concurrent';
import { headFor, Snapshot, validateMember, validRevision } from './local';

// A reload can destroy the second tab while it is still obtaining write
// access. Keep only the edits in flight, scoped to this tab, for one reload.
// Never use this for a failed save, a member transition or a new identity.
const key = '@body:handover';
type Target = { id: string; epoch: string; revision: string; privacyRevision?: string };

export function navigationEntry() {
  const nav = (
    window as Window & {
      navigation?: {
        currentEntry?: { key: string };
        activation?: { navigationType: string; from?: { key: string } };
      };
    }
  ).navigation;
  const entry = nav?.currentEntry?.key;
  if (!entry) return;
  const activation = nav.activation;
  return { entry, reload: activation?.navigationType === 'reload' && activation.from?.key === entry };
}

export function remember(target: Target, base: Snapshot, next: Snapshot) {
  if (!base.data || !next.data) return;
  const slot = navigationEntry();
  if (!slot) return;
  const privacy = base.paused !== next.paused;
  const changes: Partial<Data> = {};
  if (!privacy)
    for (const name of Object.keys(next.data) as (keyof Data)[]) {
      if (base.data[name] === next.data[name]) continue;
      if (name === 'habits') changes.habits = combineHabits(base.data.habits, next.data.habits, {});
      else Object.assign(changes, { [name]: next.data[name] });
    }
  try {
    const current = JSON.parse(localStorage.getItem(headFor(target.id)) ?? 'null');
    if (!current || current.privacyRevision !== target.privacyRevision || current.paused !== base.paused)
      return;
    let revision = target.revision;
    if (privacy && current.revision !== revision) {
      // Only a restriction can follow a peer's ordinary edit. Bind it to
      // this exact head. Reload still verifies the epoch, data and ownership.
      if (
        next.paused !== true ||
        current.paused !== false ||
        current.version !== 3 ||
        !current.data ||
        current.member?.id !== target.id ||
        !Number.isSafeInteger(current.member.order) ||
        current.member.order < 1 ||
        !validRevision(current.revision) ||
        (current.privacyRevision !== undefined && !validRevision(current.privacyRevision)) ||
        current.revision === current.privacyRevision
      )
        return;
      revision = current.revision;
    }
    sessionStorage.setItem(
      key,
      JSON.stringify({
        ...target,
        revision,
        // Navigation keys survive a second reload. Bind this handover to
        // the observed head as well, even when merging an older input.
        entry: slot.entry + ':' + current.revision,
        changes,
        protection: privacy ? undefined : protection(base, next),
        ...(privacy && { paused: next.paused }),
        ...(!privacy && base.draft !== next.draft && { draft: next.draft }),
      }),
    );
  } catch {
    // No persistent fallback outside the member's storage.
  }
}

export function takePending(target?: Target, saved?: Snapshot | null): Snapshot | 'resume-incomplete' | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    sessionStorage.removeItem(key);
    const slot = navigationEntry();
    if (!slot?.reload || !saved?.data || !target) return null;
    const edit = JSON.parse(raw);
    if (
      edit.entry !== slot.entry + ':' + target.revision ||
      edit.id !== target.id ||
      edit.epoch !== target.epoch ||
      edit.privacyRevision !== target.privacyRevision ||
      typeof edit.revision !== 'string' ||
      !edit.changes ||
      typeof edit.changes !== 'object' ||
      Array.isArray(edit.changes) ||
      Object.keys(edit.changes).some((name) => !Object.prototype.hasOwnProperty.call(saved.data, name)) ||
      Object.keys(edit).some(
        (name) =>
          ![
            'entry',
            'id',
            'epoch',
            'revision',
            'privacyRevision',
            'changes',
            'protection',
            'paused',
            'draft',
          ].includes(name),
      )
    )
      return null;
    // A handover may restrict use, never authorize it. Only a committed
    // resume opens the member. A queued resume needs fresh confirmation.
    if ('paused' in edit) {
      if (
        edit.revision !== target.revision ||
        edit.draft !== undefined ||
        edit.protection !== undefined ||
        Object.keys(edit.changes).length
      )
        return null;
      if (saved.paused && edit.paused === false) return 'resume-incomplete';
      return !saved.paused && edit.paused === true ? { ...saved, paused: true } : null;
    }
    if (saved.paused || (!Object.keys(edit.changes).length && !('draft' in edit) && !edit.protection))
      return null;
    const { habits, ...changes } = edit.changes;
    const same = edit.revision === target.revision;
    if (!same && !edit.protection && !habits) return null;
    const restored = !same && edit.protection ? applyProtection(saved, edit.protection) : saved;
    const data = { ...restored.data, ...(same && changes) };
    if (habits) data.habits = combineHabits({}, habits, saved.data.habits);
    const result = {
      data,
      paused: saved.paused,
      draft: same && 'draft' in edit ? edit.draft : restored.draft,
    };
    validateMember(result);
    return result;
  } catch {
    return null;
  }
}
