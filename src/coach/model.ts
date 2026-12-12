import type { Food } from '../food/library';
import { meals, type FoodData, type Meal } from '../food/model';
import { pending, sessionWithFeedback, type TrainingData } from '../training/model';
import type { Profile, Risk } from '../types';
import { addDays, today } from '../utils/date';
import { medicalQuestion, riskOf, ruleVersion, warnings } from '../utils/safety';
import { nutritionReply } from './nutrition';

type Data = { profile: Profile; training: TrainingData; food: FoodData };
export function coachContext(page: string, date: string, data: Data, now = today()) {
  const { profile, training, food } = data;
  const session = sessionWithFeedback(profile, training, date, now);
  const current = pending(session);
  const meal = meals.find((m) => page === '记录' + m);
  return { page, date, now, profile, training, food, session, current, meal };
}
export type Context = ReturnType<typeof coachContext>;
export type Action = { label: string } & (
  | { kind: 'train' }
  | { kind: 'swap' }
  | { kind: 'eat'; meal?: Meal }
  | { kind: 'portion'; meal: Meal; item: Food }
);
export type Reply = {
  text: string;
  source?: string;
  warning?: string;
  action?: Action;
  risk?: Risk;
};

export function questions({ page, date, now, current, meal }: Context) {
  const training = current ? [current.exercise.name + '怎么做？', '想换个动作'] : ['查看训练安排'];
  const diet = [date === now ? '今天还剩多少热量？' : '这天的营养目标'];
  if (meal) diet.unshift(meal + '记了什么？');
  const choices = meal || page === '饮食' ? [...diet, ...training] : [...training, ...diet];
  return [...choices, '训练量怎么调？'];
}

export function answerFor(raw: string, context: Context): Reply {
  const risk = riskOf(raw);
  if (risk) return { risk, text: warnings[risk] };
  if (medicalQuestion(raw))
    return {
      text: '我无法诊断、开药或判断是否需要就医。请咨询医生，正在运动请先停下。',
      source: 'Body 资料库 / 运动损伤预防 · 风险筛查，规则版本 ' + ruleVersion,
    };

  const { page, date, now, current, session } = context;
  const q = raw
    .normalize('NFKC')
    .replace(/\s/g, '')
    .replace(/[?。!]+$/, '');
  if (
    (q.includes('今天') && date !== now) ||
    (q.includes('昨天') && date !== addDays(now, -1)) ||
    (q.includes('明天') && date !== addDays(now, 1))
  )
    return { text: '当前选择的是 ' + date + '。请先切换到要查询的日期。' };

  const ex = current?.exercise;
  const named = session.exercises.find((x) => q.includes(x.name));
  const train = { kind: 'train', label: '查看训练' } as const;
  const course =
    date +
    ' · ' +
    session.title +
    (session.total ? '，已记录 ' + session.done + ' / ' + session.total + ' 组。' : '。');
  const source = course + session.note + '\nBody 资料库 / 健身与力量训练 · 核心动作技术与训练变量。';
  const swap =
    /换个?动作|替代动作|换一个动作/.test(q) ||
    ((named || /这个动作|当前动作/.test(q)) && /换|替代/.test(q)) ||
    (page === '跟练' && /^(能不能|可以|想)?(替换|换一个|换个|换别的|换|替代)(吗)?$/.test(q));
  if (swap) {
    if (!ex) return { text: session.note || '这节课没有待练的动作。', source: course };
    if (named && named !== ex) return { text: '只能替换当前待练的动作。', source: course };
    return {
      text: ex.name + '可以换成' + ex.alternative + '。' + ex.reason + ' 已完成的组会保留。',
      source,
      action: date === now ? { kind: 'swap', label: '换成' + ex.alternative } : undefined,
    };
  }
  const thisMove =
    /当前动作|这个动作|这组|动作要领/.test(q) ||
    (page === '跟练' && /^(怎么做|怎么练|练哪里|做几次|做几组|休息多久|注意什么)$/.test(q));
  const move = named || (thisMove && ex);
  if (move) {
    const progress =
      move === ex && current && date === now
        ? `第 ${current.index + 1} / ${move.sets} 组`
        : `共 ${move.sets} 组`;
    return {
      text: `${move.name}主要练${move.muscle}。${move.tip}${move.mistake}\n${progress}，每组 ${move.reps} ${move.unit}，休息 ${move.rest} 秒。`,
      source,
      action: train,
    };
  }
  if (/训练量|疲劳|加量|减量|太累|轻松/.test(q))
    return {
      text: '按最近两次的完成度和疲劳感调整。只有一次记录时维持原计划。可在训练日志查看原因或撤销。',
      source: 'Body 训练计划 / 反馈调整规则',
      action: train,
    };
  if (thisMove || q === '怎么练' || /今天练|训练安排|练什么|这节课|运动计划|训练计划/.test(q)) {
    return {
      text: ex
        ? `${session.title}，约 ${session.minutes} 分钟。${date === now ? '当前动作是' : '计划动作是'}${ex.name}。${ex.tip}${ex.mistake}`
        : session.note || '这节课已记录。',
      source: ex ? source : date + ' · 本机训练安排与记录',
      action: train,
    };
  }
  return (
    nutritionReply(q, context) ?? {
      text: '我暂时答不上来。试试问动作要领或剩余热量，也可以输入食物库里的完整名称。',
    }
  );
}
