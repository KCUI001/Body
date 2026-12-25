import { draftFor, normalizeDraft, type Draft, type TextField } from '../../store/defaults';
import type { Profile } from '../../types';

export const labels = { age: '年龄', height: '身高', weight: '体重' };
export const range = { age: [1, 110, '岁'], height: [100, 250, 'cm'], weight: [25, 350, 'kg'] } as const;
export type Field = keyof typeof range;

// 7-step "one focus per screen" micro-wizard mapped cleanly to the 5 persisted Profile.skipped domains (0..4)
export const wizardSteps = [
  { label: '认识你', title: '怎么称呼你？', domain: 0 },
  { label: '身体指标', title: '当前的身体指标？', domain: 0 },
  { label: '运动目标', title: '你希望怎样改变？', domain: 1 },
  { label: '训练节奏', title: '每周能抽出多少时间？', domain: 2 },
  { label: '器械与经验', title: '平时用什么器械训练？', domain: 2 },
  { label: '健康限制', title: '哪些部位需要保护？', domain: 3 },
  { label: '饮食偏好', title: '平时习惯怎么吃？', domain: 4 },
] as const;

export const TOTAL_WIZARD_STEPS = wizardSteps.length;

export function stepDomain(step: number): number {
  return wizardSteps[step]?.domain ?? 0;
}

export function stepChanged(rawDraft: Draft, saved: Profile) {
  const { step, profile: p } = normalizeDraft(rawDraft);
  const sameSelections = (a: string[], b: string[]) =>
    a.length === b.length && a.every((item) => b.includes(item));
  switch (step) {
    case 2:
      return p.goal !== saved.goal;
    case 3:
      return p.days !== saved.days || p.minutes !== saved.minutes || p.venue !== saved.venue;
    case 4:
      return p.equipment !== saved.equipment || p.experience !== saved.experience;
    case 5:
      return p.special !== saved.special || !sameSelections(p.restrictions, saved.restrictions);
    case 6:
      return p.diet !== saved.diet || p.allergies.join('、') !== saved.allergies.join('、');
    default:
      return false;
  }
}

export function validateNumbers(
  numbers: Draft['numbers'],
  base: Profile,
): { error: string } | { profile: Profile } {
  const nextP = { ...base };
  for (const field of Object.keys(range) as Field[]) {
    const [min, max, unit] = range[field];
    const raw = numbers[field];
    const val = Number(raw);
    if (
      raw &&
      (!/^\d+(\.\d)?$/.test(raw) ||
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
  return { profile: nextP };
}

export function advance(
  rawDraft: Draft,
  skip = false,
  confirmStep = true,
): { error: string } | { profile: Profile; step: number; wizard: 7 } {
  const draft = normalizeDraft(rawDraft);
  const { step, profile: p, numbers } = draft;
  let nextP = { ...p };

  if (step === 1) {
    const checked = validateNumbers(numbers, nextP);
    if ('error' in checked) return checked;
    nextP = checked.profile;
  }

  const domain = stepDomain(step);
  if (skip && domain > 0) {
    if (!p.skipped.includes(domain)) nextP.skipped = [...p.skipped, domain];
  } else if (confirmStep && domain > 0) {
    nextP.skipped = p.skipped.filter((i) => i !== domain);
  }

  return { profile: nextP, step: step + 1, wizard: 7 };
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
  const draft = normalizeDraft(state.draft);
  const update = (delta: Partial<Draft>): Preview => ({
    ...state,
    draft: { ...draft, ...delta, wizard: 7 },
    error: '',
  });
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
      return result.step >= TOTAL_WIZARD_STEPS ? { page: 'done', profile: result.profile } : update(result);
    }
    default:
      return state;
  }
}
