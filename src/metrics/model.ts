import type { Area } from '../types';
import { calculateBMI } from '../utils/calculations';
import { addDays } from '../utils/date';

export const fields = ['weight', 'waist', 'hip', 'fat'] as const;
export type Field = (typeof fields)[number];
export type Metric = Field | 'bmi';
export type Values = Partial<Record<Field, number>>;
export type Draft = Partial<Record<Field, string>>;
export const labels = { weight: '体重', waist: '腰围', hip: '臀围', fat: '体脂率', bmi: 'BMI' };
export const units = { weight: 'kg', waist: 'cm', hip: 'cm', fat: '%', bmi: '' };
export const areas: Area[] = ['膝', '肩', '腰', '踝', '腕', '髋', '其他'];
export type Severity = '轻度' | '中度' | '重度';
export type Phase = '受限' | '恢复中' | '已恢复';

export type MetricsData = {
  entries: Record<string, Values>;
  recovery: Partial<Record<Area, { date: string; severity?: Severity; phase: Phase }>>;
};
export const emptyMetrics: MetricsData = { entries: {}, recovery: {} };

export function latestWeight(metrics: MetricsData): number | undefined {
  const last = Object.keys(metrics.entries)
    .filter((day) => metrics.entries[day].weight != null)
    .sort()
    .pop();
  return last ? metrics.entries[last].weight : undefined;
}

// A missing day (or a waist-only entry) is not a weight measurement.
export function repeatedWeight(entries: MetricsData['entries'], newestFirst: string[], today: string) {
  let latest: string | undefined;
  for (const date of newestFirst) {
    const weight = entries[date]?.weight;
    if (weight == null || !validDay(date, today)) continue;
    if (latest) {
      return weight === entries[latest].weight ? { earlier: date, latest, weight } : undefined;
    }
    latest = date;
  }
}

export function validDay(day: string, now: string): boolean {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || day > now || day < '1900-01-01') return false;
  const stamp = new Date(day + 'T00:00:00Z');
  return Number.isFinite(stamp.getTime()) && stamp.toISOString().slice(0, 10) === day;
}

// The inner ranges trigger a double-check for possible typos, never a health classification.
const ranges = {
  weight: [25, 350, 35, 180],
  waist: [10, 300, 40, 180],
  hip: [10, 300, 40, 180],
  fat: [0.1, 99.9, 3, 65],
};

type Check = { error: string } | { result: MetricsData; confirm: string };

/** A blank field keeps the day's existing value, including when backfilling a partial record. */
export function checkEntry(data: MetricsData, day: string, draft: Draft, now: string): Check {
  if (!validDay(day, now)) return { error: '请检查日期，最晚可以记到今天。' };
  const values = { ...data.entries[day] };
  const dates = Object.keys(data.entries).sort().reverse();
  const warnings: string[] = [];
  let changed = false;
  for (const field of fields) {
    const text = draft[field]?.trim().replace(',', '.');
    if (!text) continue;
    const n = Number(text);
    const [min, max, low, high] = ranges[field];
    if (!/^\d+(?:\.\d)?$/.test(text) || n < min || n > max) {
      return { error: labels[field] + '请填 ' + min + '–' + max + ' ' + units[field] + '，最多一位小数。' };
    }
    if (values[field] === n) continue;
    const previous =
      dates.find((d) => d <= day && data.entries[d][field] != null) ??
      dates
        .slice()
        .reverse()
        .find((d) => data.entries[d][field] != null);
    const prior = previous && data.entries[previous][field];
    if (n < low || n > high || (prior && Math.abs(n - prior) >= prior * 0.1)) {
      warnings.push(labels[field] + ' ' + n + ' ' + units[field]);
    }
    changed = true;
    values[field] = n;
  }
  if (!changed) return { error: '请至少填写一项新的测量值。' };
  return {
    result: { ...data, entries: { ...data.entries, [day]: values } },
    confirm: warnings.length ? '请核对数值和单位。' + warnings.join('、') + '，确定保存吗？' : '',
  };
}

export function series(data: MetricsData, metric: Metric, height: number, end: string, days: number) {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(end, 1 - days + i);
    const entry = data.entries[date];
    const value =
      metric !== 'bmi'
        ? entry?.[metric]
        : entry?.weight && height > 0
          ? calculateBMI(height, entry.weight)
          : undefined;
    return { date, value };
  });
}

export function updateRecovery(
  data: MetricsData,
  restrictions: Area[],
  area: Area,
  severity: Severity | undefined,
  phase: Phase,
  date: string,
) {
  const recovery = { ...data.recovery, [area]: { date, severity, phase } };
  const next = restrictions.filter((part) => part !== area);
  if (phase !== '已恢复') next.push(area);
  return {
    metrics: { ...data, recovery },
    restrictions: next,
    stop: severity === '重度' && phase !== '已恢复',
  };
}
