const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  currentExercise,
  dayGap,
  emptyTraining,
  finishTraining,
  getSession,
  pending,
  recordSet,
  replaceCurrent,
  skipRest,
  stopTraining,
  undoAdjustment,
  undoSet,
} = require('../src/training/model');
const { addDays } = require('../src/utils/date');
const { availablePair } = require('../src/training/library');

const date = '2026-12-12';
const profile = {
  start: date,
  goal: 'maintain',
  days: 3,
  minutes: 35,
  age: 26,
  experience: '初学',
  equipment: '徒手',
  restrictions: [],
  special: false,
  skipped: [],
};

test('每周训练天数跟随档案，从本地建档日开始，跨周和夏令时不偏移', () => {
  for (let days = 1; days <= 7; days++) {
    const sessions = Array.from({ length: 14 }, (_, i) =>
      getSession({ ...profile, days }, emptyTraining, addDays(date, i)),
    );
    assert.equal(sessions[0].rest, false);
    assert.equal(sessions.filter((x) => !x.rest).length, 2 * days);
    assert.deepEqual(sessions.slice(0, 7), sessions.slice(7));
  }
  assert.equal(dayGap('2026-03-07', '2026-03-09'), 2);
  assert.equal(dayGap('2026-10-31', '2026-11-02'), 2);
  assert.equal(getSession(profile, emptyTraining, addDays(date, -1)).rest, true);
});

test('器械、时间、经验、目标影响动作选择和组数', () => {
  const basic = getSession(profile, emptyTraining, date);
  assert.equal(basic.minutes, 35);
  assert.equal(basic.exercises.length, 6);
  assert.equal(basic.exercises[0].name, '徒手深蹲');
  assert.ok(getSession({ ...profile, minutes: 15 }, emptyTraining, date).total < basic.total);
  assert.ok(getSession({ ...profile, experience: '进阶' }, emptyTraining, date).total > basic.total);
  assert.match(currentExercise({ ...profile, equipment: '哑铃' }, emptyTraining, date).name, /哑铃/);
  assert.equal(
    getSession({ ...profile, equipment: '健身房' }, emptyTraining, date).exercises.some(
      (x) => x.pattern === 'row',
    ),
    true,
  );
  assert.equal(currentExercise({ ...profile, goal: 'endurance' }, emptyTraining, date).unit, '秒');
});

test('未确认健康限制时不提供负重动作或加量', () => {
  const p = { ...profile, equipment: '健身房', experience: '进阶', skipped: [3] };
  const generic = getSession(p, emptyTraining, date);
  assert.match(generic.note, /健康限制/);
  assert.equal(generic.minutes, 25);
  assert.ok(generic.exercises.every((x) => x.weight === '徒手'));
  const first = recordSet(p, emptyTraining, date, 8, 0);
  assert.equal(getSession(p, first, date).stopped, false);
  const finished = finishTraining(first, date, '轻松', true);
  assert.equal(finished.logs[date].adjustment.delta, 0);
});

test('一节课内的动作不重复，轮换后的动作也能来回替换', () => {
  for (const goal of ['maintain', 'lose', 'gain', 'endurance']) {
    for (const equipment of ['徒手', '哑铃', '健身房']) {
      const p = { ...profile, goal, equipment, days: 6 };
      for (let offset = 0; offset < 6; offset++) {
        const d = addDays(date, offset);
        const { exercises } = getSession(p, emptyTraining, d);
        assert.equal(new Set(exercises.map((x) => x.pattern)).size, exercises.length);
        const first = currentExercise(p, emptyTraining, d);
        const changed = replaceCurrent(p, emptyTraining, d);
        assert.equal(currentExercise(p, changed, d).name, first.alternative);
        assert.equal(currentExercise(p, replaceCurrent(p, changed, d), d).name, first.name);
      }
    }
  }
});

test('膝、腰、肩等限制同样作用于每一个替代动作，找不到安全选项时不安排课程', () => {
  for (const area of ['膝', '腰', '髋', '踝', '腕', '肩']) {
    const p = { ...profile, equipment: '健身房', restrictions: [area] };
    const session = getSession(p, emptyTraining, date);
    assert.match(session.note, new RegExp(area));
    assert.ok(session.exercises.length);
    for (const x of session.exercises) {
      const pair = availablePair(p, x.pattern);
      assert.ok(!pair.avoid.includes(area));
      assert.equal(x.alternative, pair.moves[1].name);
    }
  }
  for (const changes of [
    { restrictions: ['其他'] },
    { age: 16 },
    { special: true },
    { restrictions: ['膝', '肩'] },
  ]) {
    const p = { ...profile, ...changes };
    assert.equal(getSession(p, emptyTraining, date).rest, true);
    assert.equal(currentExercise(p, emptyTraining, date), undefined);
    assert.equal(recordSet(p, emptyTraining, date, 8, 0), emptyTraining);
  }
});

test('逐组保存，切换动作只影响后续记录，重开和撤销保留实际负重、休息截止时间和进度', () => {
  let data = recordSet(profile, emptyTraining, date, 7, 2.5, 100);
  assert.equal(data.logs[date].restUntil, 120100);
  data = skipRest(data, date);
  assert.equal(data.logs[date].restUntil, 0);
  data = replaceCurrent(profile, data, date);
  const saved = JSON.parse(JSON.stringify(data));
  assert.equal(currentExercise(profile, saved, date).name, '坐姿起立');
  assert.equal(pending(getSession(profile, saved, date)).index, 1);
  const two = recordSet(profile, saved, date, 8, 0);
  assert.equal(two.logs[date].sets[0].kg, 2.5);
  assert.deepEqual(
    two.logs[date].sets.map((x) => x.name),
    ['徒手深蹲', '坐姿起立'],
  );
  assert.equal(currentExercise(profile, two, date).name, '靠墙俯卧撑');
  assert.equal(getSession(profile, undoSet(two, date), date).done, 1);
  assert.deepEqual(emptyTraining.logs, {});
});

test('无效输入、训练中新增限制或痛感都不能继续写组', () => {
  for (const [reps, weight] of [
    [-1, 0],
    [0, 0],
    [3.5, 0],
    [12, Infinity],
    [NaN, 0],
    [10, -1],
    [1, 501],
    [301, 0],
  ]) {
    assert.equal(recordSet(profile, emptyTraining, date, reps, weight), emptyTraining);
  }
  const started = recordSet(profile, emptyTraining, date, 8, 0);
  const changed = { ...profile, restrictions: ['膝'] };
  assert.equal(currentExercise(changed, started, date), undefined);
  const paused = stopTraining(profile, started, date);
  assert.equal(paused.logs[date].status, 'pain');
  assert.equal(undoSet(paused, date), paused);
  assert.equal(finishTraining(paused, date, '适中'), paused);
  assert.equal(replaceCurrent(profile, paused, date), paused);
  assert.equal(recordSet(profile, paused, date, 8, 0), paused);
  const stopped = stopTraining(profile, paused, date, { area: '膝', level: '剧烈' });
  assert.equal(stopped.logs[date].pain.area, '膝');
  assert.equal(stopped.logs[date].sets.length, 1);
  assert.equal(stopped.logs[date].status, 'stopped');
  assert.ok(getSession(profile, stopped, date).stopped);
  assert.equal(stopTraining(profile, started, date, undefined, true).logs[date].urgent, true);
});

function train(data, offset, fatigue, complete = true) {
  const day = addDays(date, offset);
  let next = data;
  const total = complete ? getSession(profile, data, day).total : 1;
  for (let i = 0; i < total; i++) {
    const current = currentExercise(profile, next, day);
    next = recordSet(profile, next, day, current.reps, 0);
  }
  return finishTraining(next, day, fatigue);
}

test('两次才调整，撤销后不再反复加量，不跨计划或长时间空档', () => {
  const first = train(emptyTraining, 0, '轻松');
  const second = train(first, 2, '轻松');
  const nextDay = addDays(date, 4);
  assert.equal(first.logs[date].adjustment.delta, 0);
  assert.equal(second.logs[addDays(date, 2)].adjustment.delta, 1);
  assert.equal(currentExercise(profile, second, nextDay).reps, 9);
  assert.equal(currentExercise({ ...profile, equipment: '哑铃' }, second, nextDay).reps, 8);
  assert.equal(currentExercise(profile, second, addDays(date, 21)).reps, 8);
  const reverted = undoAdjustment(second, addDays(date, 2));
  assert.equal(currentExercise(profile, reverted, nextDay).reps, 8);
  assert.equal(train(reverted, 4, '轻松').logs[nextDay].adjustment.delta, 0);
});

test('只参考前 14 天，略过空进度，但不跨过已中止的记录', () => {
  const recent = train(train(emptyTraining, 0, '轻松'), 2, '轻松');
  const day = addDays(date, 16);
  assert.equal(currentExercise(profile, recent, day).reps, 9);
  const blank = replaceCurrent(profile, recent, addDays(date, 14));
  assert.equal(currentExercise(profile, blank, day).reps, 9);
  const stopped = stopTraining(profile, blank, addDays(date, 14));
  assert.equal(currentExercise(profile, stopped, day).reps, 8);
  assert.equal(currentExercise(profile, recent, addDays(date, 18)).reps, 8);
});

test('高疲劳、未完成和普通反馈各有对应的下次计划', () => {
  const first = train(emptyTraining, 0, '很累');
  const reduced = train(first, 2, '很累');
  assert.equal(currentExercise(profile, reduced, addDays(date, 4)).reps, 6);
  assert.equal(train(first, 2, '适中').logs[addDays(date, 2)].adjustment.delta, 0);
  const partial = train(train(emptyTraining, 0, '适中', false), 2, '轻松', false);
  assert.equal(partial.logs[addDays(date, 2)].adjustment.delta, -2);
  assert.equal(partial.logs[addDays(date, 2)].sets.length, 1);
});
