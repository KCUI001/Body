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
  equipment: '徒手' | '哑铃' | '健身房';
  restrictions: Area[];
  special: boolean;
  diet: 'normal' | 'high-protein' | 'low-carb' | 'vegetarian';
  allergies: string[];
  skipped: number[];
};
export type Macros = { kcal: number; protein: number; carbs: number; fat: number };
export type Risk = 'urgent' | 'injury' | 'eating' | 'special';

// Shared screen API: import { useBody } from '../store/body';
// const {profile,training,metrics,food,patch,stop,demo,blocked} = useBody();
// patch({training:nextTraining, profile: {...profile, ...changes}}) etc.
// stop('injury') for pain, stop('urgent') for acute danger; shell blocks plans.
// import {today, addDays} from '../utils/date'; today():string, addDays(date:string,n:number):string
// import {Card,Button,Title,C} from '../ui';
// <Card style={...}>, <Button label="..." onPress={...} variant="primary" disabled={...} /> (variant optional primary|soft|danger, style optional)
// <Title>...</Title>, C.ink C.muted C.blue C.pale C.line C.bg C.red
