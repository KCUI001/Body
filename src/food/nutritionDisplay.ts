import { colors } from '../theme/colors';
import type { Macros } from '../types';
import { summary, type Entry, type Meal } from './model';

export const nutrients = [
  ['protein', '蛋白质', colors.macroProtein],
  ['carbs', '碳水', colors.macroCarbs],
  ['fat', '脂肪', colors.macroFat],
] as const;

export function mealDisplay(meal: Meal, entries: Entry[], targets: Macros | null) {
  const target = targets && meal !== '加餐' ? Math.round(targets.kcal * (meal === '午餐' ? 0.4 : 0.3)) : null;
  const kcal = entries.length ? summary(entries).kcal : null;
  const amount = target === null ? kcal : (kcal ?? 0) + ' / ' + target;
  return { kcal, target, amount };
}
