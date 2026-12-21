import { draftFor, type Draft, type TextField } from '../../store/defaults';
import type { Profile } from '../../types';
import { steps } from '../../utils/calculations';

export const labels = { age: '年龄', height: '身高', weight: '体重' };
export const range = { age: [1, 110, '岁'], height: [100, 250, 'cm'], weight: [25, 350, 'kg'] } as const;
export type Field = keyof typeof range;

export function stepChanged({ step, profile: p }: Draft, saved: Profile) {
  const sameSelections = (a: string[], b: string[]) =>
    a.length === b.length && a.every((item) => b.includes(item));
  switch (step) {
    case 1:
      return p.goal !== saved.goal;
    case 2:
      return (
        p.days !== saved.days ||
        p.minutes !== saved.minutes ||
        p.equipment !== saved.equipment ||
        p.experience !== saved.experience ||
        p.venue !== saved.venue
      );
    case 3:
      return p.special !== saved.special || !sameSelections(p.restrictions, saved.restrictions);
    case 4:
      return p.diet !== saved.diet || p.allergies.join('、') !== saved.allergies.join('、');
    default:
      return false;
  }
}

export function advance(
  draft: Draft,
  skip = false,
  confirmStep = true,
): { error: string } | { profile: Profile; step: number } {
  const { step, profile: p, numbers } = draft;
  const nextP = { ...p };
  if (step === 0) {
    for (const field of Object.keys(range) as Field[]) {
      const [min, max, unit] = range[field];
      const val = Number(numbers[field]);
      if (
        numbers[field] &&
        (!/^\d+(\.\d)?$/.test(numbers[field]) ||
          val < min ||
          val > max ||
          (field === 'age' && !Number.isInteger(val)))
      ) {
        return {
          error:
            '请核对' +
            labels[field] +
            '，填写 ' +
            min +
            ' 到 ' +
            max +
            ' ' +
            unit +
            ' 之间的' +
            (field === 'age' ? '整数。' : '数值，最多一位小数。'),
        };
      }
      nextP[field] = val;
    }
  }
  if (skip && step > 0) {
    if (!p.skipped.includes(step)) nextP.skipped = [...p.skipped, step];
  } else if (confirmStep) {
    nextP.skipped = p.skipped.filter((i) => i !== step);
  }

  return { profile: nextP, step: step + 1 };
}

type Preview =
  | { page: 'welcome' }
  | { page: 'example' }
  | { page: 'consent' }
  | { page: 'form'; draft: Draft; error: string }
  | { page: 'done'; profile: Profile };
type Action =
  | { type: 'reset' | 'start' | 'example' | 'back' }
  | { type: 'agree'; profile: Profile }
  | { type: 'edit'; delta: Partial<Profile> }
  | { type: 'text'; field: TextField; raw: string }
  | { type: 'next'; skip?: boolean };

export const initial: Preview = { page: 'welcome' };
export function previewReducer(state: Preview, action: Action): Preview {
  if (action.type === 'reset') return initial;
  if (state.page === 'welcome' && action.type === 'start') return { page: 'consent' };
  if (state.page === 'welcome' && action.type === 'example') return { page: 'example' };
  if (state.page === 'consent' && action.type === 'agree')
    return { page: 'form', draft: draftFor(action.profile), error: '' };
  if (state.page !== 'form') return state;
  const { draft } = state;
  const update = (delta: Partial<Draft>): Preview => ({ ...state, draft: { ...draft, ...delta }, error: '' });
  switch (action.type) {
    case 'back':
      return update({ step: Math.max(0, draft.step - 1) });
    case 'edit':
      return update({ profile: { ...draft.profile, ...action.delta } });
    case 'text': {
      const { field, raw } = action;
      if (field === 'name') return update({ profile: { ...draft.profile, name: raw } });
      if (field === 'allergies')
        return update({
          allergyText: raw,
          profile: { ...draft.profile, allergies: raw.split(/[、,，；;\s]+/).filter(Boolean) },
        });
      return update({ numbers: { ...draft.numbers, [field]: raw.trim() } });
    }
    case 'next': {
      const result = advance(draft, action.skip);
      if ('error' in result) return { ...state, error: result.error };
      return result.step === steps.length ? { page: 'done', profile: result.profile } : update(result);
    }
    default:
      return state;
  }
}
