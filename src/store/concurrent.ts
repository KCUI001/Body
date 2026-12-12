import type { Data, Habit } from './body';
import type { Snapshot } from './local';
import { stopTraining } from '../training/model';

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

// Only rebase independent check-ins and stops. In particular, profile,
// recovery, training and draft changes are not interchangeable field edits.
export function reconcile(base: Snapshot | null, ours: Snapshot, latest: Snapshot): Snapshot {
  if (!base?.data || !ours.data || !latest.data) return conflict();
  const content = (s: Snapshot) => JSON.stringify([s.draft, s.paused, { ...s.data, habits: undefined }]);
  const before = content(base);
  const habits = combineHabits(base.data.habits, ours.data.habits, latest.data.habits);
  let result = latest;
  if (before === content(latest)) {
    result = ours;
  } else if (before !== content(ours)) {
    const { risk } = ours.data;
    if (!risk || risk === base.data.risk) return conflict();
    // Apply the stop to the *current* log, including sets entered in a
    // different window. Never replace a concurrent urgent warning.
    return {
      draft: latest.draft,
      paused: latest.paused,
      data: {
        ...latest.data,
        habits,
        risk: latest.data.risk === 'urgent' ? 'urgent' : risk,
        training: stopActive(latest.data),
      },
    };
  }
  return { draft: result.draft, paused: result.paused, data: { ...result.data!, habits } };
}
