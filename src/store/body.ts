import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { Profile, Risk } from '../types';
import { today, addDays } from '../utils/date';
import { profileRisk, diets, goals } from '../utils/calculations';
import { emptyFood, demoFood, FoodData } from '../food/model';
import { emptyMetrics, MetricsData } from '../metrics/model';
import {
  emptyTraining,
  stopTraining,
  TrainingData,
  getSession,
  recordSet,
  finishTraining,
} from '../training/model';

export type Habit = '饮水' | '拉伸' | '睡眠';
export type Draft = {
  profile: Profile;
  step: number;
  numbers: { height: string; weight: string; age: string };
};
export type Data = {
  profile: Profile;
  food: FoodData;
  training: TrainingData;
  metrics: MetricsData;
  habits: Record<string, Partial<Record<Habit, boolean>>>;
  hidden: string[];
  risk: Risk | null;
};
type State = Data & {
  demo: boolean;
  draft: Draft | null;
  ready: boolean;
  failed: boolean;
  unsaved: boolean;
  blocked: boolean;
  legacy: boolean;
  paused: boolean;
  hydrate: () => Promise<void>;
  patch: (delta: Partial<Data & { draft: Draft | null; paused: boolean }>) => void;
  stop: (risk: Risk) => void;
  activate: (p: Profile) => void;
  erase: () => Promise<boolean>;
  retry: () => void;
};
const key = '@body:local:v2';
const previous = '@fitlife:user_data';

export function defaultProfile(): Profile {
  return {
    start: today(),
    name: '',
    gender: '',
    age: 0,
    height: 0,
    weight: 0,
    goal: 'maintain',
    days: 3,
    minutes: 35,
    experience: '初学',
    equipment: '徒手',
    restrictions: [],
    special: false,
    diet: 'normal',
    allergies: [],
    skipped: [],
  };
}
const blank = (profile: Profile): Data => ({
  profile,
  food: emptyFood,
  training: emptyTraining,
  metrics: emptyMetrics,
  habits: {},
  hidden: [],
  risk: null,
});
function example(): Data {
  const d = today();
  const profile: Profile = {
    ...defaultProfile(),
    start: addDays(d, -14),
    name: '小满',
    gender: 'female',
    height: 168,
    weight: 59,
    age: 26,
  };
  let training = emptyTraining;
  for (const day of [-7, -5, -3]) {
    const date = addDays(d, day);
    for (const exercise of getSession(profile, training, date).exercises) {
      for (let i = 0; i < exercise.sets; i++) training = recordSet(profile, training, date, exercise.reps, 0);
    }
    training = finishTraining(training, date, '适中');
  }
  return {
    ...blank(profile),
    training,
    food: demoFood(d),
    habits: {
      [d]: { 睡眠: true },
      [addDays(d, -1)]: { 睡眠: true, 饮水: true },
      [addDays(d, -2)]: { 饮水: true, 拉伸: true },
    },
    metrics: {
      ...emptyMetrics,
      entries: Object.fromEntries(
        [60.1, 60.3, 60.2, 60, 59.8, 59.9, 60, 59.7, 59.5, 59.6, 59.4, 59.3, 59.2, 59.4, 59.2, 59.1, 59].map(
          (weight, i) => [
            addDays(d, [-21, -20, -19, -18, -17, -13, -12, -11, -10, -9, -8, -7, -4, -3, -2, -1, 0][i]),
            { weight, waist: Math.round(weight + 9) },
          ],
        ),
      ),
    },
  };
}
export function draftFor(profile: Profile, step = 0): Draft {
  return {
    profile,
    step,
    numbers: {
      age: String(profile.age || ''),
      height: String(profile.height || ''),
      weight: String(profile.weight || ''),
    },
  };
}

function migrate(old: Record<string, string>): Draft {
  const p = defaultProfile();
  p.gender = old.gender === 'male' || old.gender === 'female' ? old.gender : '';
  p.goal = Object.prototype.hasOwnProperty.call(goals, old.goal) ? (old.goal as Profile['goal']) : 'maintain';
  p.diet = Object.prototype.hasOwnProperty.call(diets, old.diet) ? (old.diet as Profile['diet']) : 'normal';
  p.days = old.frequency === '5+' ? 5 : old.frequency === '1-2' ? 2 : 3;
  return {
    profile: p,
    step: 0,
    numbers: {
      height: String(old.height || ''),
      weight: String(old.weight || ''),
      age: String(old.age || ''),
    },
  };
}
export function personalData(s: State): Data {
  const { profile, food, training, metrics, habits, hidden, risk } = s;
  return { profile, food, training, metrics, habits, hidden, risk };
}

// One writer, including erasure. A late write must never resurrect deleted records.
let queue = Promise.resolve();
export const useBody = create<State>((set, get) => {
  function persist() {
    const state = get();
    if (!state.ready || state.failed || (state.demo && !state.draft)) return;
    const payload = JSON.stringify({
      version: 2,
      data: state.demo ? null : personalData(state),
      draft: state.draft,
      paused: state.paused,
    });
    queue = queue
      .then(async () => {
        await AsyncStorage.setItem(key, payload);
        if (state.legacy && !state.demo) {
          await AsyncStorage.removeItem(previous);
          set({ legacy: false });
        }
        if (get().unsaved) set({ unsaved: false });
      })
      .catch(() => set({ unsaved: true }));
  }
  return {
    ...example(),
    ready: false,
    failed: false,
    unsaved: false,
    draft: null,
    blocked: false,
    legacy: false,
    demo: true,
    paused: false,
    async hydrate() {
      set({ failed: false, ready: false });
      try {
        const json = await AsyncStorage.getItem(key);
        if (json) {
          const { version, data, draft, paused } = JSON.parse(json);
          if (
            version !== 2 ||
            (!data && !draft) ||
            (data && (!data.profile || !data.training?.logs || !data.food?.log || !data.metrics?.entries))
          )
            throw Error();
          set({
            ...(data || example()),
            demo: !data,
            draft,
            paused: !!paused,
            ready: true,
            blocked: !!data && (!!data.risk || profileRisk(data.profile)),
            legacy: !data && !!(await AsyncStorage.getItem(previous)),
          });
        } else {
          const old = await AsyncStorage.getItem(previous);
          set({ legacy: !!old, draft: old ? migrate(JSON.parse(old)) : null, ready: true });
        }
      } catch {
        set({ failed: true });
      }
    },
    patch(delta) {
      // An unfinished profile edit must not undo later recovery or weight entries.
      const state = get();
      if (delta.profile && state.draft && !state.demo) {
        const { weight, restrictions } = delta.profile;
        const weightChanged = weight !== state.profile.weight;
        const draft = state.draft;
        delta.draft = {
          ...draft,
          profile: {
            ...draft.profile,
            ...(weightChanged ? { weight } : {}),
            restrictions: [
              ...new Set([
                ...draft.profile.restrictions.filter(
                  (a) => !state.profile.restrictions.includes(a) || restrictions.includes(a),
                ),
                ...restrictions,
              ]),
            ],
          },
          numbers: weightChanged ? { ...draft.numbers, weight: String(weight) } : draft.numbers,
        };
      }
      const next = { ...state, ...delta };
      set({ ...delta, blocked: !!next.risk || profileRisk(next.profile) });
      persist();
    },
    stop(risk) {
      const { profile, training, patch } = get();
      const active = Object.keys(training.logs).filter((d) => training.logs[d].status === 'active');
      patch({
        risk,
        training: active.reduce((t, d) => stopTraining(profile, t, d, undefined, true), training),
      });
    },
    activate(profile) {
      const s = get(),
        d = today();
      const base = s.demo ? blank({ ...profile, start: d }) : { ...personalData(s), profile };
      if (!s.demo) {
        const locked = s.profile.restrictions.filter((a) => {
          const status = s.metrics.recovery[a];
          return status && status.phase !== '已恢复';
        });
        base.profile = { ...profile, restrictions: [...new Set([...profile.restrictions, ...locked])] };
      }
      if (profile.weight && (s.demo || profile.weight !== s.profile.weight)) {
        const { entries } = base.metrics;
        base.metrics = {
          ...base.metrics,
          entries: { ...entries, [d]: { ...entries[d], weight: profile.weight } },
        };
      }
      set({ ...base, blocked: !!base.risk || profileRisk(profile), demo: false, paused: false, draft: null });
      persist();
    },
    retry: persist,
    async erase() {
      try {
        const deletion = queue.then(() => AsyncStorage.multiRemove([key, previous]));
        queue = deletion.catch(() => {});
        await deletion;
        set({
          ...example(),
          demo: true,
          draft: null,
          legacy: false,
          blocked: false,
          unsaved: false,
          paused: false,
          ready: true,
          failed: false,
        });
        return true;
      } catch {
        return false;
      }
    },
  };
});
