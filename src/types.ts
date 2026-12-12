export type Area = '膝' | '肩' | '腰' | '踝' | '腕' | '髋' | '其他';
export type Profile = {
  start: string; // local yyyy-mm-dd
  name: string;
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
