import type { Data } from './body';
import { applyProtection, combineHabits, protection } from './concurrent';
import { headFor, Snapshot, validateMember } from './local';

// A reload can destroy the second tab while it is still obtaining write
// access. Keep only the edits in flight, scoped to this tab, for one reload.
// Never use this for a failed save, a member transition or a new identity.
const key = '@body:handover';
type Target = { id: string; epoch: string; revision: string; privacyRevision?: string };

export function remember(target: Target, base: Snapshot, next: Snapshot) {
  if (!base.data || !next.data) return;
  const changes: Partial<Data> = {};
  for (const name of Object.keys(next.data) as (keyof Data)[]) {
    if (base.data[name] === next.data[name]) continue;
    if (name === 'habits') changes.habits = combineHabits(base.data.habits, next.data.habits, {});
    else Object.assign(changes, { [name]: next.data[name] });
  }
  try {
    const current = JSON.parse(localStorage.getItem(headFor(target.id)) ?? 'null');
    if (!current || current.privacyRevision !== target.privacyRevision || current.paused !== base.paused)
      return;
    sessionStorage.setItem(
      key,
      JSON.stringify({
        ...target,
        changes,
        protection: protection(base, next),
        ...(base.paused !== next.paused && { paused: next.paused }),
        ...(base.draft !== next.draft && { draft: next.draft }),
      }),
    );
  } catch {
    // No persistent fallback outside the member's storage.
  }
}

export function takePending(target?: Target, saved?: Snapshot | null): Snapshot | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    sessionStorage.removeItem(key);
    const [nav] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (nav?.type !== 'reload' || !saved?.data || !target) return null;
    const edit = JSON.parse(raw);
    if (
      edit.id !== target.id ||
      edit.epoch !== target.epoch ||
      edit.privacyRevision !== target.privacyRevision
    )
      return null;
    if (saved.paused && edit.paused !== false) return null;
    const { habits, ...changes } = edit.changes;
    const same = edit.revision === target.revision;
    if (!same && !edit.protection && !habits && edit.paused !== true) return null;
    const restored = !same && edit.protection ? applyProtection(saved, edit.protection) : saved;
    const data = { ...restored.data, ...(same && changes) };
    if (habits) data.habits = combineHabits({}, habits, saved.data.habits);
    const result = {
      data,
      paused: 'paused' in edit ? edit.paused : saved.paused,
      draft: same && 'draft' in edit ? edit.draft : restored.draft,
    };
    validateMember(result);
    return result;
  } catch {
    return null;
  }
}
