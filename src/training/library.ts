import type { Area, Profile } from '../types';

// 2026-12-12 · Body 知识资料库 / 健身与力量训练 / 核心动作技术要点、训练变量
// https://acsm.org/resistance-training-guidelines-update-2026/
// https://www.nhs.uk/live-well/exercise/strength-exercises/
// https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/core-strength/art-20546851
// A pair shares its training focus. Only use a pair when both choices fit.
type Move = {
  name: string;
  tip: string;
  mistake: string;
  equipment?: '哑铃' | '健身房';
};

type Pair = {
  muscle: string;
  avoid: Area[];
  moves: [Move, Move];
  rest: number;
};

const pairs = {
  squat: {
    muscle: '臀腿',
    avoid: ['膝', '髋', '腰', '踝'],
    rest: 120,
    moves: [
      {
        name: '徒手深蹲',
        tip: '两脚约与肩同宽，屈髋屈膝，蹲到舒服的深度再起身。',
        mistake: '别让双膝内扣或脚跟离地。',
      },
      {
        name: '坐姿起立',
        tip: '坐在稳固无轮的椅子前缘，双脚踩实，身体稍前倾后站起。',
        mistake: '坐下时放慢，别直接跌坐。',
      },
    ],
  },
  loadedSquat: {
    muscle: '臀腿',
    avoid: ['膝', '髋', '腰', '踝', '肩', '腕'],
    rest: 120,
    moves: [
      {
        name: '哑铃杯式深蹲',
        equipment: '哑铃',
        tip: '双手把一只轻哑铃抱在胸前，脚掌踩稳，向后坐再起身。',
        mistake: '别含胸或让双膝内扣。',
      },
      {
        name: '徒手半蹲',
        tip: '屈髋向后，膝盖朝向脚尖，浅蹲后慢慢站起。',
        mistake: '不要垫脚或借反弹起身。',
      },
    ],
  },
  push: {
    muscle: '胸臂',
    avoid: ['肩', '腕', '腰', '踝'],
    rest: 120,
    moves: [
      {
        name: '靠墙俯卧撑',
        tip: '离墙一臂远，双手与胸齐高撑墙，屈肘靠近墙面，再推回。',
        mistake: '别耸肩或让腰向前塌。',
      },
      {
        name: '近距推墙',
        tip: '靠近墙站，手掌放在胸口高度，屈肘小幅前倾后慢慢推回。',
        mistake: '不要只把下巴伸向墙面。',
      },
    ],
  },
  back: {
    muscle: '上背',
    avoid: ['肩'],
    rest: 60,
    moves: [
      {
        name: '坐姿夹背',
        tip: '坐在有靠背的稳固椅子上，手臂自然下垂，肩胛骨向后靠拢后放松。',
        mistake: '别耸肩或挺腰借力。',
      },
      { name: '坐姿收肘', tip: '坐稳靠好，双肘贴近身体，向后轻收再放松。', mistake: '别把头往前探。' },
    ],
  },
  row: {
    muscle: '上背',
    avoid: ['肩', '腰', '腕'],
    rest: 120,
    moves: [
      {
        name: '器械坐姿划船',
        equipment: '健身房',
        tip: '胸口贴好靠垫，沉肩，沿身体两侧把肘向后拉，再缓慢还原。',
        mistake: '不要扭腰或用惯性甩动。',
      },
      {
        name: '坐姿徒手划船',
        tip: '坐稳，两手前伸，屈肘向后拉，肩胛骨轻轻靠拢。',
        mistake: '别耸肩或过度后仰。',
      },
    ],
  },
  curl: {
    muscle: '手臂',
    avoid: ['肩', '腕'],
    rest: 60,
    moves: [
      {
        name: '坐姿哑铃弯举',
        equipment: '哑铃',
        tip: '上臂贴身，掌心向前，同时屈肘提起两只轻哑铃，慢慢放下。',
        mistake: '别用上身摇晃带起重量。',
      },
      {
        name: '坐姿徒手屈肘',
        tip: '坐稳，手心向上，慢慢把手抬向肩，再放回大腿两侧。',
        mistake: '别让肘部前后移动。',
      },
    ],
  },
  hip: {
    muscle: '臀部',
    avoid: ['膝', '腰', '髋', '踝', '腕', '肩'],
    rest: 60,
    moves: [
      {
        name: '站姿侧抬腿',
        tip: '轻扶稳固椅背，向侧面缓慢抬腿再收回，左右交替算两次。',
        mistake: '脚尖朝前，身体别向另一侧倒。',
      },
      {
        name: '站姿后抬腿',
        tip: '扶稳椅背，上身直立，把腿轻轻向后抬再收回，左右各记一次。',
        mistake: '别向前趴或向后弯腰。',
      },
    ],
  },
  calves: {
    muscle: '小腿',
    avoid: ['膝', '踝'],
    rest: 60,
    moves: [
      {
        name: '坐姿提踵',
        tip: '坐稳，双脚踩实，脚掌前部着地，缓慢抬起脚跟再放下。',
        mistake: '别靠弹跳完成动作。',
      },
      {
        name: '坐姿勾脚',
        tip: '双脚分开，脚跟着地，慢慢把前脚掌抬起再放下。',
        mistake: '别把整条腿抬起来。',
      },
    ],
  },
  core: {
    muscle: '核心',
    avoid: ['膝', '髋', '踝', '腰', '肩'],
    rest: 90,
    moves: [
      {
        name: '臀桥',
        tip: '仰卧屈膝，双脚踩稳，收腹抬髋到肩、髋、膝成一直线，缓慢落下。',
        mistake: '不要憋气或刻意挺腰。',
      },
      {
        name: '交叉抱臂卷腹',
        tip: '仰卧屈膝，双臂交叉在胸前，收紧腹部，肩头稍离地再慢慢还原。',
        mistake: '不要往前伸脖子或猛地坐起。',
      },
    ],
  },
  walk: {
    muscle: '心肺',
    avoid: ['膝', '髋', '踝', '腰'],
    rest: 60,
    moves: [
      {
        name: '平地快走',
        tip: '选一段平路，步幅自然，走到能轻松说完整句子。',
        mistake: '别刻意跨很大步或突然加速。',
      },
      {
        name: '原地踏步',
        tip: '站稳后两脚交替离地，轻轻落下，保持能顺畅交谈的节奏。',
        mistake: '别追求抬腿高度或重踩地面。',
      },
    ],
  },
} satisfies Record<string, Pair>;

export type Pattern = keyof typeof pairs;

export function availablePair(profile: Profile, pattern: Pattern): Pair | undefined {
  const pair: Pair = pairs[pattern];
  if (profile.restrictions.some((area) => area === '其他' || pair.avoid.includes(area))) return;
  if (
    pair.moves.some(
      (move) => move.equipment && profile.equipment !== '健身房' && move.equipment !== profile.equipment,
    )
  )
    return;
  return pair;
}
