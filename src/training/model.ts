import type { Area, Profile } from '../types';
import { addDays } from '../utils/date';
import { availablePair, type Pattern } from './library';

export type Exercise = {
  pattern: Pattern;
  name: string;
  muscle: string;
  tip: string;
  mistake: string;
  sets: number;
  reps: number;
  unit: '次' | '秒';
  rest: number;
  weight: string;
  equipment?: Profile['equipment'];
  alternative: string;
  reason: string;
};

export type SetRecord = Pick<Exercise, 'pattern' | 'name' | 'muscle' | 'reps' | 'unit'> & {
  kg: number;
  target: number;
};
export type Fatigue = '轻松' | '适中' | '很累';
export type Pain = { area: Area; level: '轻微' | '明显' | '剧烈' };
type Adjustment = { delta: number; reason: string; undone?: boolean };

export type TrainingLog = {
  title: string;
  planKey: string;
  minutes: number;
  total: number;
  sets: SetRecord[];
  swaps: Pattern[];
  restUntil: number;
  status: 'active' | 'pain' | 'finished' | 'stopped';
  fatigue?: Fatigue;
  pain?: Pain;
  urgent?: boolean;
  adjustment?: Adjustment;
};

export type TrainingData = {
  logs: Record<string, TrainingLog>;
  dismissed: string[];
};
export const emptyTraining: TrainingData = { logs: {}, dismissed: [] };

export type Session = {
  title: string;
  minutes: number;
  exercises: Exercise[];
  completed: boolean;
  stopped: boolean;
  started: boolean;
  rest: boolean;
  note: string;
  done: number;
  total: number;
};

// Dates are local calendar labels. Subtracting their UTC midnights avoids DST drift.
export const dayGap = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86400000;

const schedule = [
  [],
  [0],
  [0, 3],
  [0, 2, 4],
  [0, 1, 3, 5],
  [0, 1, 2, 4, 5],
  [0, 1, 2, 3, 4, 5],
  [0, 1, 2, 3, 4, 5, 6],
];

export function planKey(p: Profile) {
  return [
    p.start,
    p.goal,
    p.experience,
    p.equipment,
    p.days,
    p.minutes,
    p.skipped.includes(3),
    ...[...p.restrictions].sort(),
  ].join('/');
}

function lastLog(data: TrainingData, date: string, key: string) {
  // Only the most recent qualifying entry in the last two weeks can affect a plan.
  for (let offset = 1; offset <= 14; offset++) {
    const log = data.logs[addDays(date, -offset)];
    if (!log || (log.status === 'active' && !log.sets.length)) continue;
    return log.planKey === key && log.status === 'finished' ? log : undefined;
  }
}

function movements(p: Profile, day: number): { title: string; order: Pattern[] } {
  // Keep a day between full-body strength sessions, even at six days per week.
  const strengthDays = p.days === 4 ? [0, 3, 5] : p.days === 2 ? [0, 3] : [0, 2, 4];
  if (!strengthDays.includes(day) || (p.goal === 'endurance' && day !== 0 && p.days >= 3 && day !== 4)) {
    return { title: '轻松有氧', order: ['walk'] };
  }
  const squat = availablePair(p, 'loadedSquat') ? 'loadedSquat' : 'squat';
  const pull = availablePair(p, 'row') ? 'row' : 'back';
  const order: Pattern[] =
    day === 0
      ? [squat, 'push', pull, 'core', 'curl', 'hip', 'calves']
      : day < 4
        ? [pull, 'hip', 'push', squat, 'curl', 'calves', 'core']
        : ['core', 'hip', pull, 'push', 'calves', squat, 'curl'];
  if (p.goal === 'endurance') return { title: '心肺耐力训练', order: ['walk', ...order] };
  if (p.goal === 'lose') return { title: '力量与有氧', order: [order[0], 'walk', ...order.slice(1)] };
  if (p.goal === 'gain' && availablePair(p, 'curl')) {
    order.splice(order.indexOf('curl'), 1);
    order.splice(2, 0, 'curl');
  }
  return { title: day === 0 ? '全身力量训练' : day < 4 ? '背部与臀腿' : '核心与稳定', order };
}

function trainingProfile(profile: Profile): Profile {
  return profile.skipped.includes(3)
    ? { ...profile, equipment: '徒手', experience: '初学', minutes: Math.min(25, profile.minutes) }
    : profile;
}

export function getSession(profile: Profile, data: TrainingData, date: string): Session {
  const generic = profile.skipped.includes(3);
  const p = trainingProfile(profile);
  const log = data.logs[date];
  const done = log?.sets.length ?? 0;
  const rest = (note: string, title = '休息日'): Session => ({
    title,
    minutes: 0,
    exercises: [],
    completed: false,
    started: false,
    stopped: false,
    rest: true,
    note,
    done,
    total: 0,
  });
  if (p.special || (p.age > 0 && p.age < 18)) return rest('请先咨询专业人员。', '暂停训练');
  const key = planKey(profile);
  if (log && (log.status !== 'active' || (log.planKey !== key && done > 0))) {
    const completed = log.status === 'finished';
    // A saved adjustment describes the old plan. Keep the record factual when browsing history.
    const note = completed
      ? `已记录 ${done} / ${log.total} 组。${log.fatigue ? '训练感受为' + log.fatigue + '。' : ''}`
      : log.status === 'active'
        ? '档案有变化，已保留这次记录。新安排从下次训练生效。'
        : '这次训练已停止。恢复运动前请先接受专业评估。';
    return {
      ...rest(note, log.title),
      completed,
      stopped: !completed,
      rest: false,
      minutes: log.minutes,
      total: log.total,
      started: true,
    };
  }

  const elapsed = dayGap(p.start, date);
  if (elapsed < 0) return rest('这一天还没有训练计划。', '暂无计划');
  const day = elapsed % 7;
  if (!schedule[p.days]?.includes(day)) return rest('今天没有安排训练。可以休息，不用补课。');
  const { title, order } = movements(p, day);
  const choices = order.filter((pattern) => availablePair(p, pattern));
  if (!choices.length) return rest('结合已标记的限制，没有合适的动作。请先咨询专业人员。', '暂停训练');

  const adjustment = lastLog(data, date, key)?.adjustment;
  const delta = adjustment?.undone || generic ? 0 : (adjustment?.delta ?? 0);
  const aerobic = order.length === 1;
  const count = aerobic ? 1 : Math.min(6, Math.max(2, Math.floor(p.minutes / 5)));
  const minutes = Math.round(p.minutes * Math.min(1, choices.length / count));
  const sets = aerobic
    ? 1
    : p.minutes >= 45 || (p.experience === '进阶' && p.minutes >= 30)
      ? 3
      : p.minutes < 20
        ? 1
        : 2;
  const restricted = p.restrictions.length > 0;
  const note = [
    generic ? '还没确认健康限制，暂用入门徒手安排。请先补齐档案，确认适合运动再开始。' : '',
    restricted ? '已避开涉及' + p.restrictions.join('、') + '部的动作。' : '',
    minutes < p.minutes ? '合适的动作较少，这一课缩短至约 ' + minutes + ' 分钟。' : '',
    delta ? (delta > 0 ? '根据上次反馈，本课已增加训练量。' : '根据上次反馈，本课已减少训练量。') : '',
  ].join('');
  const exercises = choices.slice(0, count).map((pattern): Exercise => {
    const { moves, rest, muscle } = availablePair(p, pattern)!;
    const changed = log?.planKey === key && log.swaps.includes(pattern);
    const rotated =
      day > 0 &&
      !moves[0].equipment &&
      (day < 4 ? ['hip', 'back', 'squat'] : ['push', 'calves']).includes(pattern);
    const swapped = changed !== rotated;
    const move = moves[swapped ? 1 : 0];
    const walk = pattern === 'walk';
    const target = p.experience === '进阶' ? 10 : 8;
    return {
      pattern,
      ...move,
      muscle,
      rest,
      sets: walk ? 1 : sets,
      unit: walk ? '秒' : '次',
      reps: walk
        ? (aerobic ? Math.max(5, minutes - 10) : Math.min(8, Math.ceil(minutes / 6))) * 60 + delta * 30
        : target + delta,
      weight: move.equipment ? '轻重量，留两次余力' : '徒手',
      alternative: moves[swapped ? 0 : 1].name,
      reason: changed
        ? '已替换为同部位练习。'
        : moves[0].equipment
          ? '没有合适的重量时，可以换成徒手动作。'
          : '可换个动作，练习同一部位。',
    };
  });
  return {
    title: restricted && !aerobic ? '调整后的训练' : title,
    minutes,
    exercises,
    note,
    rest: false,
    done,
    total: exercises.reduce((n, x) => n + x.sets, 0),
    started: !!done,
    completed: false,
    stopped: false,
  };
}

// This is the same rolling week as the calendar, including any retained activity.
export function trainingWeek(profile: Profile, data: TrainingData, first: string) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(first, i);
    return { day, ...getSession(profile, data, day) };
  });
  const sessions = days.filter((item) => !item.rest && !item.stopped);
  const planned = sessions.filter((item) => !item.completed);
  const minutes = sessions.map((item) => item.minutes);
  const effective = trainingProfile(profile);
  const key = planKey(profile);
  const retained = (item: (typeof days)[number]) => item.started && data.logs[item.day]?.planKey !== key;
  return {
    days,
    count: sessions.length,
    completed: sessions.length - planned.length,
    stopped: days.filter((item) => item.stopped).length,
    min: minutes.length ? Math.min(...minutes) : 0,
    max: minutes.length ? Math.max(...minutes) : 0,
    equipment: [...new Set(planned.flatMap((item) => item.exercises.map((x) => x.equipment ?? '徒手')))],
    shortened: sessions.some((item) => !retained(item) && item.minutes < effective.minutes),
    unavailable: days.filter((item, i) => item.rest && schedule[profile.days]?.includes(i)).length,
    retained: days.some(retained),
  };
}

// One cycle covers every weekday. If an existing record occupies a slot (e.g.
// after a clock change), continue until we see a full cycle free of such records.
function upcomingSession(profile: Profile, data: TrainingData, after: string) {
  const first = after < profile.start ? profile.start : addDays(after, 1);
  for (let date = first, days = 0; days < 7; date = addDays(date, 1)) {
    const session = getSession(profile, data, date);
    if (session.started) {
      days = 0;
      continue;
    }
    if (session.exercises.length) return { date, ...session };
    days++;
  }
}

export function trainingFeedback(profile: Profile, data: TrainingData, date: string, today: string) {
  const log = data.logs[date];
  if (date !== today || log?.status !== 'finished') return;
  const next = upcomingSession(profile, data, date);
  if (!next) return { reason: '当前没有可安排的训练。请先咨询专业人员。' };

  const generic = profile.skipped.includes(3);
  const applies = lastLog(data, next.date, planKey(profile)) === log;
  const adjustment = applies && !generic ? log.adjustment : undefined;
  const adjusted = !!adjustment?.delta && !adjustment.undone;
  const original = adjusted ? getSession(profile, undoAdjustment(data, date), next.date) : undefined;
  // All strength movements share a per-set target. Only report units present in this class.
  const targets = (['次', '秒'] as const).flatMap((unit) => {
    const exercise = next.exercises.find((x) => x.unit === unit);
    if (!exercise) return [];
    const before = original?.exercises.find((x) => x.unit === unit);
    return [{ exercise, before }];
  });
  let reason = adjustment?.reason ?? '维持原计划。';
  if (generic) reason = '健康限制尚未确认，通用计划暂不调量。请先补齐档案，确认适合运动再开始。';
  else if (!applies) reason = '档案或训练记录有变化，下次按最新计划安排。';
  else if (adjusted) {
    reason =
      adjustment.delta > 0
        ? '连续两次都轻松完成，已增加下次训练量。'
        : '最近两次比较吃力或没做完，已减少下次训练量。';
  }
  return { next, targets, adjusted, reason };
}

// Only the reminder and coach need a live summary. Keep next-session lookup out
// of getSession itself, which the weekly calendar and trainingFeedback both use.
export function sessionWithFeedback(
  profile: Profile,
  data: TrainingData,
  date: string,
  now: string,
): Session {
  const session = getSession(profile, data, date);
  if (!session.completed) return session;
  const feedback = trainingFeedback(profile, data, date, now);
  if (!feedback) return session;
  let note = feedback.reason;
  if (feedback.adjusted) {
    const targets = feedback.targets.map(({ exercise }) =>
      exercise.unit === '次' ? `力量每组 ${exercise.reps} 次` : `${exercise.name} ${exercise.reps} 秒`,
    );
    note += targets.join('，') + '。';
  }
  return { ...session, note };
}

export function pending(session: Session) {
  let remaining = session.done;
  for (const exercise of session.exercises) {
    if (remaining < exercise.sets) return { exercise, index: remaining };
    remaining -= exercise.sets;
  }
}

export function currentExercise(profile: Profile, data: TrainingData, date: string): Exercise | undefined {
  return pending(getSession(profile, data, date))?.exercise;
}

function openLog(p: Profile, data: TrainingData, date: string, session: Session): TrainingLog {
  const key = planKey(p);
  if (data.logs[date]?.planKey === key) return data.logs[date];
  return {
    title: session.title,
    planKey: key,
    minutes: session.minutes,
    total: session.total,
    sets: [],
    swaps: [],
    status: 'active',
    restUntil: 0,
  };
}

function save(data: TrainingData, date: string, log: TrainingLog): TrainingData {
  return { ...data, logs: { ...data.logs, [date]: log } };
}

export function replaceCurrent(p: Profile, data: TrainingData, date: string): TrainingData {
  const session = getSession(p, data, date);
  const current = pending(session);
  if (!current) return data;
  const log = openLog(p, data, date, session);
  const id = current.exercise.pattern;
  const swaps = log.swaps.includes(id) ? log.swaps.filter((x) => x !== id) : [...log.swaps, id];
  return save(data, date, { ...log, swaps });
}

export function recordSet(
  p: Profile,
  data: TrainingData,
  date: string,
  reps: number,
  kg: number,
  now = Date.now(),
) {
  const session = getSession(p, data, date);
  const current = pending(session);
  if (!current || !Number.isInteger(reps) || reps < 1 || !Number.isFinite(kg) || kg < 0 || kg > 500)
    return data;
  const { pattern, name, muscle, unit, rest } = current.exercise;
  if (reps > (unit === '秒' ? 7200 : 300)) return data;
  const log = openLog(p, data, date, session);
  const sets = [...log.sets, { pattern, name, muscle, reps, kg, unit, target: current.exercise.reps }];
  return save(data, date, { ...log, sets, restUntil: sets.length < session.total ? now + rest * 1000 : 0 });
}

export function undoSet(data: TrainingData, date: string) {
  const log = data.logs[date];
  if (log?.status !== 'active' || !log.sets.length) return data;
  return save(data, date, { ...log, sets: log.sets.slice(0, -1), restUntil: 0 });
}

// Product heuristics, not medical thresholds. A change affects the next session
// only. Never extrapolate across different plans or stack increases indefinitely.
function adjustmentFor(data: TrainingData, date: string, log: TrainingLog): Adjustment {
  const previous = lastLog(data, date, log.planKey);
  if (!previous) return { delta: 0, reason: '先维持原计划。再记录一次训练感受后，才能比较两次的情况。' };
  const complete = (l: TrainingLog) =>
    l.sets.length === l.total && l.sets.every((row) => row.reps >= row.target);
  const easy = [log, previous].every((l) => complete(l) && l.fatigue === '轻松');
  const hard = [log, previous].every((l) => !complete(l) || l.fatigue === '很累');
  const delta = easy ? 1 : hard ? -2 : 0;
  if (delta && data.dismissed.includes(log.planKey + ':' + delta))
    return { delta: 0, reason: '保留你上次的选择，维持原计划。' };
  if (easy) return { delta: 1, reason: '连续两次都轻松完成。下次力量练习每组多做 1 次，有氧多 30 秒。' };
  if (hard)
    return { delta: -2, reason: '最近两次比较吃力或没做完。下次力量练习每组少做 2 次，有氧少 1 分钟。' };
  return { delta: 0, reason: '两次感受没有明显趋势，维持原计划。' };
}

export function finishTraining(data: TrainingData, date: string, fatigue: Fatigue, generic = false) {
  const log = data.logs[date];
  if (!log?.sets.length || log.status !== 'active') return data;
  const finished: TrainingLog = { ...log, status: 'finished', restUntil: 0, fatigue };
  const adjustment = generic
    ? { delta: 0, reason: '暂不调整通用计划。请先补齐健康限制。' }
    : adjustmentFor(data, date, finished);
  return save(data, date, { ...finished, adjustment });
}

export function undoAdjustment(data: TrainingData, date: string) {
  const log = data.logs[date];
  if (!log?.adjustment?.delta || log.adjustment.undone) return data;
  const dismissed = [...data.dismissed, log.planKey + ':' + log.adjustment.delta];
  return save({ ...data, dismissed }, date, {
    ...log,
    adjustment: { ...log.adjustment, undone: true, reason: '已撤销。以后遇到同样的情况，会维持原计划。' },
  });
}

export function skipRest(data: TrainingData, date: string) {
  const log = data.logs[date];
  return log?.restUntil ? save(data, date, { ...log, restUntil: 0 }) : data;
}

export function stopTraining(p: Profile, data: TrainingData, date: string, pain?: Pain, urgent = false) {
  const session = getSession(p, data, date);
  const log = data.logs[date] ?? openLog(p, data, date, session);
  if (log.status === 'finished' || log.status === 'stopped') return data;
  return save(data, date, {
    ...log,
    status: pain || urgent ? 'stopped' : 'pain',
    pain,
    urgent,
    restUntil: 0,
  });
}
