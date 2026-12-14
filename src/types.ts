export const avatarIds = [
  'mint-01',
  'sky-02',
  'peach-03',
  'lavender-04',
  'sage-05',
  'coral-06',
  'sun-07',
  'aqua-08',
] as const;
export type AvatarId = (typeof avatarIds)[number];
export function isAvatarId(value: unknown): value is AvatarId {
  return typeof value === 'string' && avatarIds.some((id) => id === value);
}

export function resolveAvatarId(avatarId: unknown, memberId: string | null): AvatarId {
  if (memberId === null) return 'mint-01';
  if (isAvatarId(avatarId)) return avatarId;
  let hash = 0;
  for (const char of memberId) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return avatarIds[hash % avatarIds.length];
}

export type Area = '膝' | '肩' | '腰' | '踝' | '腕' | '髋' | '其他';
export type Profile = {
  start: string; // local yyyy-mm-dd
  name: string;
  avatarId?: AvatarId;
  gender: 'male' | 'female' | '';
  age: number;
  height: number;
  weight: number; // 0 = missing
  goal: 'lose' | 'gain' | 'maintain' | 'endurance';
  days: number;
  minutes: number;
  experience: '初学' | '进阶';
  venue?: '居家' | '户外' | '健身房' | '不固定';
  equipment: '徒手' | '哑铃' | '健身房';
  restrictions: Area[];
  special: boolean;
  diet: 'normal' | 'high-protein' | 'low-carb' | 'vegetarian';
  allergies: string[];
  skipped: number[];
};
export type Macros = { kcal: number; protein: number; carbs: number; fat: number };
export type Risk = 'urgent' | 'injury' | 'eating' | 'special';
