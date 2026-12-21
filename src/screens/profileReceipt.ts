import type { Data } from '../store/body';
import type { Macros, Profile } from '../types';
import { getSession, type Session } from '../training/model';
import { diets, goals, targetsFor } from '../utils/calculations';
import { addDays, dateLabel, localDate } from '../utils/date';

type State = Pick<Data, 'profile' | 'training' | 'metrics'> & {
  demo: boolean;
  blocked: boolean;
  paused: boolean;
};
const usable = (s: State) => !s.demo && !s.blocked && !s.paused;
const change = (a: string | number, b: string | number) => (a === b ? String(b) : a + ' → ' + b);

function inputs(a: Profile, b: Profile) {
  const items: string[] = [];
  function compare(label: string, x: string | number, y: string | number) {
    if (x !== y) items.push(label + ' ' + change(x, y));
  }
  compare('运动目标', goals[a.goal], goals[b.goal]);
  compare('每周天数', a.days, b.days);
  compare('每次时长', a.minutes + ' 分钟', b.minutes + ' 分钟');
  compare('训练经验', a.experience, b.experience);
  compare('器械', a.equipment, b.equipment);
  compare('场地', a.venue ?? '未填', b.venue ?? '未填');
  const limits = (p: Profile) => [...p.restrictions].sort().join('、') || '无';
  compare('受限部位', limits(a), limits(b));
  if (a.skipped.includes(3) !== b.skipped.includes(3)) {
    items.push(b.skipped.includes(3) ? '跳过了健康限制' : '已确认健康限制');
  }
  compare('饮食偏好', diets[a.diet], diets[b.diet]);
  if (a.gender !== b.gender) items.push('生理性别已更新');
  if (a.age !== b.age) items.push('年龄已更新');
  if (a.height !== b.height) items.push('身高已更新');
  if (a.weight !== b.weight) items.push('体重已更新');
  return items;
}

const nutrients = [
  ['kcal', '热量', '千卡'],
  ['protein', '蛋白质', '克'],
  ['carbs', '碳水', '克'],
  ['fat', '脂肪', '克'],
] as const;

function targetRows(before: Macros | null, after: Macros | null) {
  const available = after ?? before;
  if (!available) return [];
  return nutrients.map(([key, name, unit]) => ({
    name,
    value: (before && after ? change(before[key], after[key]) : available[key]) + ' ' + unit,
    changed: before?.[key] !== after?.[key],
  }));
}

function nutrition(a: Profile | undefined, b: Profile, wasRest: boolean, rest: boolean) {
  const old = a ? targetsFor(a, wasRest) : null;
  const current = targetsFor(b, rest);
  const day = (isRest: boolean) => (isRest ? '休息日' : '训练日');
  const missing = [!b.gender && '性别', !b.age && '年龄', !b.height && '身高', !b.weight && '体重'].filter(
    Boolean,
  );
  let summary: string;
  if (!current) {
    summary = old ? '今日起暂停估算营养目标，仍可记餐。' : '暂不估算营养目标，仍可记餐。';
    if (missing.length && !b.skipped.includes(3)) summary += '待补' + missing.join('、') + '。';
  } else if (!old) {
    summary = (a ? '今日起可估算，' : '今日') + '目标 ' + current.kcal + ' 千卡。';
  } else if (old.kcal !== current.kcal) {
    summary = '今日热量 ' + change(old.kcal, current.kcal) + ' 千卡。';
  } else if (nutrients.some(([k]) => old[k] !== current[k])) {
    summary = '今日仍为 ' + current.kcal + ' 千卡，配比已调整。';
  } else {
    summary = '今日目标不变 · ' + current.kcal + ' 千卡';
  }
  const switched = a && wasRest !== rest;
  const basis = switched ? '今天从' + day(wasRest) + '改为' + day(rest) + '。' : '';
  const reason = current
    ? '热量按身体数据、运动目标和每周天数估算，配比参考「' + diets[b.diet] + '」偏好。'
    : b.skipped.includes(3)
      ? '确认健康限制后才可估算。'
      : missing.length
        ? '估算还需要性别、年龄、身高和体重。'
        : '当前资料不适合通用估算。';
  const rows = [false, true]
    .map((isRest) => ({
      title:
        day(isRest) +
        (!current ? '（原目标）' : !old && a ? '（新目标）' : isRest === rest ? '（今天）' : ''),
      values: targetRows(a ? targetsFor(a, isRest) : null, targetsFor(b, isRest)),
    }))
    .filter((row) => row.values.length);
  // Even identical day-type estimates can give different targets for today after a schedule edit.
  if (switched && old && current) rows.unshift({ title: '今日变化', values: targetRows(old, current) });
  return { summary, reason: basis + reason, rows };
}

function course(s: Session) {
  if (s.completed) return '已完成';
  if (s.stopped) return '已停止';
  if (s.rest) return s.title;
  return s.title + ' · ' + s.minutes + ' 分钟 · ' + s.total + ' 组';
}

function lessonDiff(date: string, from: Session, to: Session) {
  const old = from.exercises.map((x) => x.name);
  const current = to.exercises.map((x) => x.name);
  const removed = old.filter((x) => !current.includes(x));
  const added = current.filter((x) => !old.includes(x));
  const lines: string[] = [];
  if (removed.length) lines.push('移除　' + removed.join('、'));
  if (added.length) lines.push('新增　' + added.join('、'));
  if (!lines.length && old.join() !== current.join()) lines.push('动作顺序改为　' + current.join('、'));
  const volume = (x: Session['exercises'][number]) => x.sets + ' 组 × ' + x.reps + ' ' + x.unit;
  const volumes = new Map<string, string[]>();
  for (const x of to.exercises) {
    const prior = from.exercises.find((e) => e.name === x.name);
    if (!prior || volume(prior) === volume(x)) continue;
    const key = change(volume(prior), volume(x));
    volumes.set(key, [...(volumes.get(key) ?? []), x.name]);
  }
  volumes.forEach((names, key) => lines.push(names.join('、') + '　' + key));
  if (!lines.length && course(from) === course(to)) return;
  return { date, title: change(course(from), course(to)), lines };
}

const session = (state: State, date: string) => getSession(state.profile, state.training, date);

function plan(a: State | undefined, b: State, date: string, old: Session | undefined, current: Session) {
  // A logged day may be frozen by the model. Include the next occurrence of that weekday.
  const start = current.started || old?.started ? 1 : 0;
  const changes: NonNullable<ReturnType<typeof lessonDiff>>[] = [];
  let next = '';
  let paused = '';
  for (let i = start; i < start + 7; i++) {
    const d = addDays(date, i);
    const to = session(b, d);
    if (to.completed || to.stopped) continue;
    if (!next && !to.rest) next = dateLabel(d) + ' · ' + to.title;
    if (to.title === '暂停训练') paused = to.note;
    if (a) {
      const diff = lessonDiff(d, session(a, d), to);
      if (diff) changes.push(diff);
    }
  }

  const locked = b.profile.restrictions.filter((area) => {
    const status = b.metrics.recovery[area];
    return status && status.phase !== '已恢复';
  });
  const notes: string[] = [];
  const active = current.started && b.training.logs[date]?.status === 'active';
  if (current.stopped)
    notes.push(active ? '本次训练已停止，保留已记的 ' + current.done + ' 组。' : current.note);
  if (locked.length) notes.push(locked.join('、') + '部仍受恢复记录限制。');
  const unconfirmed = b.profile.skipped.includes(3);
  if (unconfirmed) {
    notes.push(next ? '健康限制未确认，暂用入门徒手安排。' : '健康限制未确认，请先核对。');
  }
  if (paused) notes.push((next ? '部分课程暂停。' : '') + paused);
  const first = changes[0]?.date;
  const noLessons = '接下来 7 天没有可安排的课程。';
  let summary = a ? '课程不变。' : '可查看训练安排。';
  if (first) {
    const d = localDate(first);
    const when = first === date ? '今天' : `${d.getMonth() + 1}月${d.getDate()}日`;
    summary = '训练安排从' + when + '起调整。';
  } else if (!next) summary = noLessons;
  if (active && !current.stopped) summary = '本次已记 ' + current.done + ' 组，进度保留。' + summary;
  const reason = unconfirmed
    ? ''
    : b.profile.restrictions.length
      ? '排课时已避开涉及' + b.profile.restrictions.join('、') + '部的动作。'
      : '排课参考运动目标、训练经验、可用器械和训练时间。';
  return { summary, notes, reason, next: next ? '下一课　' + next : noLessons, changes };
}

// Keep only presentation data for this save. Never compare an example or a suspended profile.
export function profileReceipt(before: State, after: State, date: string) {
  if (!usable(after)) return null;
  const previous = usable(before) ? before : undefined;
  const old = previous && session(previous, date);
  const current = session(after, date);
  return {
    date,
    edits: previous ? inputs(previous.profile, after.profile) : [],
    nutrition: nutrition(previous?.profile, after.profile, old?.rest ?? current.rest, current.rest),
    plan: plan(previous, after, date, old, current),
  };
}

export type ProfileReceipt = NonNullable<ReturnType<typeof profileReceipt>>;
