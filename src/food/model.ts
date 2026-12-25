import type { Macros, Profile } from '../types';
import { library, type Food } from './library';

export const meals = ['早餐', '午餐', '晚餐', '加餐'] as const;
export type Meal = (typeof meals)[number];
export type Entry = { food: Food; grams: number };
type Day = Partial<Record<Meal, Entry[]>>;
export type FoodData = { log: Record<string, Day>; custom: Food[] };
export const emptyFood: FoodData = { log: {}, custom: [] };

export function demoFood(date: string): FoodData {
  const portion = (id: string, grams: number) => ({ food: library.find((i) => i.id === id)!, grams });
  return {
    custom: [],
    log: {
      [date]: {
        早餐: [portion('169705', 50), portion('171265', 250), portion('173424', 50), portion('171711', 80)],
        午餐: [portion('169757', 200), portion('171477', 150), portion('169967', 150), portion('171413', 12)],
      },
    },
  };
}

export function summary(entries: Entry[]): Macros {
  const sum = (key: keyof Macros) =>
    entries.reduce((total, { food, grams }) => total + food[key] * grams, 0) / 100;
  return {
    kcal: Math.round(sum('kcal')),
    protein: Number(sum('protein').toFixed(1)),
    carbs: Number(sum('carbs').toFixed(1)),
    fat: Number(sum('fat').toFixed(1)),
  };
}

export function totals(food: FoodData, date: string, meal?: Meal): Macros {
  const day = food.log[date] ?? {};
  return summary(meal ? (day[meal] ?? []) : meals.flatMap((m) => day[m] ?? []));
}

// Store nutrient snapshots with each meal. Library updates must not rewrite history.
export function writeMeal(data: FoodData, date: string, meal: Meal, entries: Entry[]): FoodData {
  const log = { ...data.log };
  const day = { ...log[date] };
  if (entries.length) day[meal] = entries;
  else delete day[meal];
  if (Object.keys(day).length) log[date] = day;
  else delete log[date];
  return { ...data, log };
}

export function record(
  data: FoodData,
  date: string,
  meal: Meal,
  entry: Entry,
  mode: 'append' | 'replace' | number,
): FoodData {
  const old = data.log[date]?.[meal] ?? [];
  const entries =
    mode === 'append'
      ? [...old, entry]
      : mode === 'replace'
        ? [entry]
        : old.map((e, index) => (index === mode ? entry : e));
  const updated = writeMeal(data, date, meal, entries);
  if (entry.food.id.startsWith('custom:') && !data.custom.some((f) => f.id === entry.food.id)) {
    updated.custom = [entry.food, ...data.custom];
  }
  return updated;
}

export function recordBatch(data: FoodData, date: string, meal: Meal, added: Entry[]): FoodData {
  if (!added.length) return data;
  const old = data.log[date]?.[meal] ?? [];
  const updated = writeMeal(data, date, meal, [...old, ...added]);
  let custom = data.custom;
  for (const { food } of added) {
    if (food.id.startsWith('custom:') && !custom.some((f) => f.id === food.id)) {
      custom = [food, ...custom];
    }
  }
  updated.custom = custom;
  return updated;
}

export function validGrams(value: string) {
  return /^\d+(?:\.\d{1,2})?$/.test(value) && Number(value) > 0 && Number(value) <= 5000;
}

export type LabelData = Record<keyof Macros, string> & { name: string };
export function customFood(label: LabelData): Food | null {
  const { name, ...numbers } = label;
  if (!name.trim() || !Object.values(numbers).every((v) => /^\d+(?:\.\d{1,2})?$/.test(v))) return null;
  const kcal = Number(label.kcal);
  const protein = Number(label.protein);
  const carbs = Number(label.carbs);
  const fat = Number(label.fat);
  if (kcal > 900 || protein + carbs + fat > 100) return null;
  const id = ['custom', name.trim(), kcal, protein, carbs, fat].join(':');
  return { name: name.trim(), id, grams: 100, unit: '份', kcal, protein, carbs, fat };
}

type Preferences = Pick<Profile, 'allergies' | 'diet'>;

export function conflict(item: Food, profile: Preferences) {
  const labels = [item.name, item.keywords ?? ''].join(' ').toLowerCase();
  const match = profile.allergies.find((word) => {
    const ingredient = word
      .trim()
      .toLowerCase()
      .replace(/^(不吃|忌口?|对)/, '')
      .replace(/(过敏|不耐受)$/, '');
    return ingredient && labels.includes(ingredient);
  });
  if (match) return '注意忌口或过敏原「' + match + '」';
  if (profile.diet === 'vegetarian' && item.animal) return '含动物性食材';
  if (item.id.startsWith('custom:') && (profile.allergies.length || profile.diet === 'vegetarian')) {
    return '自定义食物，请核对配料';
  }
}

export type Order = '常用' | '热量低' | '蛋白质高' | '自定义';

// writeMeal replaces the log on every edit. A new query can reuse the same counts.
const frequencies = new WeakMap<FoodData['log'], Map<string, number>>();
function usage(log: FoodData['log']) {
  const cached = frequencies.get(log);
  if (cached) return cached;
  const used = new Map<string, number>();
  for (const day of Object.values(log)) {
    for (const rows of Object.values(day)) {
      rows.forEach(({ food }) => used.set(food.id, (used.get(food.id) ?? 0) + 1));
    }
  }
  frequencies.set(log, used);
  return used;
}

export function searchFoods(data: FoodData, profile: Preferences, query: string, sort: Order) {
  const q = query.trim().toLowerCase();
  const list = sort === '自定义' ? data.custom : [...data.custom, ...library];
  const matches = list.filter((item) => {
    if (q) return (item.name + ' ' + (item.keywords ?? '')).toLowerCase().includes(q);
    return sort === '自定义' || !conflict(item, profile);
  });
  if (sort === '热量低') return matches.sort((a, b) => a.kcal - b.kcal);
  if (sort === '蛋白质高') return matches.sort((a, b) => b.protein - a.protein);
  if (sort === '自定义' || matches.length < 2) return matches;
  const used = usage(data.log);
  return matches.sort((a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0));
}
