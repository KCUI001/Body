import type { Profile, Risk } from '../types';
import { today } from '../utils/date';
import type { FoodData } from '../food/model';
import type { MetricsData } from '../metrics/model';
import type { TrainingData } from '../training/model';

export type Habit = '饮水' | '拉伸' | '睡眠';
export type Draft = {
  profile: Profile;
  step: number;
  wizard?: 7;
  numbers: { height: string; weight: string; age: string };
  allergyText?: string;
};
export type TextField = 'name' | keyof Draft['numbers'] | 'allergies';
export type Data = {
  profile: Profile;
  food: FoodData;
  training: TrainingData;
  metrics: MetricsData;
  habits: Record<string, Partial<Record<Habit, boolean>>>;
  hidden: string[];
  risk: Risk | null;
};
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
export const emptyDemoData = (profile: Profile = defaultProfile()): Data => ({
  profile,
  food: { log: {}, custom: [] },
  training: { logs: {}, dismissed: [] },
  metrics: { entries: {}, recovery: {} },
  habits: {},
  hidden: [],
  risk: null,
});

// Map legacy 5-step drafts (0..4 without wizard:7) seamlessly into the 7-step micro-wizard (0..6).
const legacyMap = [0, 2, 3, 5, 6] as const;
export function normalizeDraft(draft: Draft): Draft {
  if (draft.wizard === 7) return draft;
  const mapped = draft.step >= 0 && draft.step < legacyMap.length ? legacyMap[draft.step] : 0;
  return { ...draft, step: mapped, wizard: 7 };
}

export function draftFor(profile: Profile, step = 0): Draft {
  return {
    profile,
    step,
    wizard: 7,
    numbers: {
      age: String(profile.age || ''),
      height: String(profile.height || ''),
      weight: String(profile.weight || ''),
    },
  };
}
