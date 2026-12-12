import type { Profile, Macros } from '../types';

export function calculateBMI(height: number, weight: number) {
  return Number((weight / (height / 100) ** 2).toFixed(1));
}
export const goals = { maintain: '保持健康', gain: '增肌', lose: '减脂', endurance: '提升耐力' };
export const diets = { normal: '均衡', 'high-protein': '高蛋白', 'low-carb': '少碳水', vegetarian: '素食' };
export const steps = ['身体数据', '运动目标', '训练条件', '健康限制', '饮食偏好'];
export function missing(p: Profile) {
  const items: string[] = [];
  if (!p.gender) items.push('性别');
  if (!p.age) items.push('年龄');
  if (!p.height) items.push('身高');
  if (!p.weight) items.push('体重');
  return [...items, ...p.skipped.filter((i) => i !== 0).map((i) => steps[i])];
}
export function completeness(p: Profile) {
  return Math.round((100 * (8 - missing(p).length)) / 8);
}

export function profileRisk(p: Profile) {
  return Boolean(p.special || (p.age && p.age < 18));
}

// Mifflin et al., 1990 (PMID 2305711). Activity, goal and training-day
// offsets are product estimates, not part of the published equation.
export const activity = (p: Profile) => (p.days <= 2 ? 1.35 : p.days <= 4 ? 1.45 : 1.55);
export const offset = (p: Profile) => ({ lose: -200, gain: 150, maintain: 0, endurance: 0 })[p.goal];
export function targetsFor(p: Profile, rest: boolean): Macros | null {
  if (!p.age || !p.weight || !p.height || !p.gender || profileRisk(p) || p.skipped.includes(3)) return null;
  const bmi = calculateBMI(p.height, p.weight);
  if (bmi < 18.5 || (p.goal === 'lose' && bmi < 20) || p.age > 78) return null;
  const rmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.gender === 'male' ? 5 : -161);
  const base = Math.round((rmr * activity(p) + offset(p)) / 10) * 10;
  if (base < 1500 || base > 4000) return null;
  const protein = Math.round((base * (p.diet === 'high-protein' ? 0.25 : 0.2)) / 4);
  const fat = Math.round((base * (p.diet === 'low-carb' ? 0.34 : 0.3)) / 9);
  const kcal = base + (rest ? 0 : 100);
  return { kcal, protein, fat, carbs: Math.round((kcal - protein * 4 - fat * 9) / 4) };
}
