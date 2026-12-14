import type { Profile, Risk } from '../types';
import { today } from '../utils/date';
import type { FoodData } from '../food/model';
import type { MetricsData } from '../metrics/model';
import type { TrainingData } from '../training/model';

export type Habit = '饮水' | '拉伸' | '睡眠';
export type Draft = {
  profile: Profile;
  step: number;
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
