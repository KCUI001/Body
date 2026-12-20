import type { Data, Habit } from './body';
import type { Snapshot } from './local';
import { areas, updateRecovery } from '../metrics/model';
import { type Pain, stopTraining } from '../training/model';
import type { Area, Risk } from '../types';

export function stopActive({ profile, training }: Pick<Data, 'profile' | 'training'>) {
  return Object.keys(training.logs)
    .filter((date) => training.logs[date].status === 'active')
    .reduce((t, date) => stopTraining(profile, t, date, undefined, true), training);
}

function conflict(): never {
  throw Error('Conflicting changes to the same member');
}

export function combineHabits(base: Data['habits'], ours: Data['habits'], latest: Data['habits']) {
  if (ours === base) return latest;
  const result = { ...latest };
  for (const [date, day] of Object.entries(ours)) {
    if (day === base[date]) continue;
    for (const habit of Object.keys(day) as Habit[]) {
      if (day[habit] !== base[date]?.[habit]) result[date] = { ...result[date], [habit]: day[habit] };
    }
  }
  return result;
}

type Recovery = Data['metrics']['recovery'][Area];
type Protection = {
  risk?: Risk;
  changes: { area: Area; previous?: Recovery; entry: NonNullable<Recovery> }[];
  stops: { date: string; pain?: Pain; urgent?: boolean }[];
};

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const content = (s: Snapshot) => JSON.stringify([s.draft, s.paused, { ...s.data, habits: undefined }]);

// Replay the reported areas and the actual stop on top of the latest
// profile and logs, never an old copy of a whole profile or training day.
export function applyProtection(latest: Snapshot, edit: Protection): Snapshot {
  if (!latest.data) return conflict();
  const original = latest.data;
  let { metrics, profile, training, risk } = original;
  let draft = latest.draft;
  for (const { area, entry, previous } of edit.changes) {
    const saved = metrics.recovery[area];
    const next = updateRecovery(metrics, profile.restrictions, area, entry.severity, entry.phase, entry.date);
    // A stale recovery must not remove or weaken a newer restriction.
    if (!same(saved, previous) && !same(saved, entry) && !next.stop) return conflict();
    metrics = next.metrics;
    profile = { ...profile, restrictions: next.restrictions };
  }
  if (draft && edit.changes.length) {
    const restrictions = draft.profile.restrictions.filter(
      (a) => !original.profile.restrictions.includes(a) || profile.restrictions.includes(a),
    );
    draft = {
      ...draft,
      profile: { ...draft.profile, restrictions: [...new Set([...restrictions, ...profile.restrictions])] },
    };
  }
  for (const { date, pain, urgent } of edit.stops) {
    const log = training.logs[date];
    if (log?.status === 'stopped' || log?.status === 'finished') {
      if (pain && !same(log.pain, pain)) {
        if (log.pain || log.status === 'finished') return conflict();
        training = { ...training, logs: { ...training.logs, [date]: { ...log, pain } } };
      }
    } else training = stopTraining(original.profile, training, date, pain, urgent);
  }
  if (edit.risk) {
    if (risk !== 'urgent') risk = edit.risk;
    training = stopActive({ profile, training });
  }
  return { data: { ...latest.data, metrics, profile, training, risk }, draft, paused: latest.paused };
}

// Only accept a replay if it accounts for the entire non-habit edit. This
// also prevents a successful stop from masking a different failed save.
export function protection(base: Snapshot, ours: Snapshot): Protection | undefined {
  if (!base.data || !ours.data) return;
  const edit: Protection = { changes: [], stops: [] };
  if (ours.data.risk && ours.data.risk !== base.data.risk) edit.risk = ours.data.risk;
  for (const area of areas) {
    const previous = base.data.metrics.recovery[area];
    const entry = ours.data.metrics.recovery[area];
    if (entry && !same(entry, previous)) edit.changes.push({ area, previous, entry });
  }
  for (const [date, log] of Object.entries(ours.data.training.logs)) {
    if ((log.status === 'pain' || log.status === 'stopped') && !same(log, base.data.training.logs[date]))
      edit.stops.push({ date, pain: log.pain, urgent: log.urgent });
  }
  if (!edit.risk && !edit.changes.length && !edit.stops.length) return;
  if (content(applyProtection(base, edit)) === content(ours)) return edit;
}

export function reconcile(base: Snapshot | null, ours: Snapshot, latest: Snapshot): Snapshot {
  if (!base?.data || !ours.data || !latest.data) return conflict();
  if (latest.paused !== base.paused) return conflict();
  // A privacy-only save (including retry) keeps the base slices. Even
  // when only habits advanced, the latest references own the saved shards.
  if (ours.paused !== base.paused && ours.data === base.data && ours.draft === base.draft)
    return { data: latest.data, draft: latest.draft, paused: ours.paused };
  const before = content(base);
  const habits = combineHabits(base.data.habits, ours.data.habits, latest.data.habits);
  let result = latest;
  if (before === content(latest)) {
    result = ours;
  } else if (ours.paused !== base.paused && before === content({ ...ours, paused: base.paused })) {
    result = { ...latest, paused: ours.paused };
  } else if (before !== content(ours) && content(ours) !== content(latest)) {
    const edit = protection(base, ours);
    if (!edit) return conflict();
    result = applyProtection(latest, edit);
  }
  return { draft: result.draft, paused: result.paused, data: { ...result.data!, habits } };
}
