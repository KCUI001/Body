const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  emptyTraining,
  getSession,
  recordSet,
  finishTraining,
  stopTraining,
  trainingFeedback,
  trainingWeek,
  undoAdjustment,
} = require('../src/training/model');
const { addDays } = require('../src/utils/date');
const { answerFor, coachContext } = require('../src/coach/model');
const { emptyFood } = require('../src/food/model');

const start = '2026-12-26';
const day = (n) => addDays(start, n);
const profile = {
  start,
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

function train(p, data, offset, fatigue) {
  const date = day(offset);
  for (const x of getSession(p, data, date).exercises) {
    for (let i = 0; i < x.sets; i++) data = recordSet(p, data, date, x.reps, 0);
  }
  return finishTraining(data, date, fatigue, p.skipped.includes(3));
}

test('周计划核对实际课时、器械、受限和保留的旧课，停练不计作可用课', () => {
  const p = { ...profile, days: 4, restrictions: ['膝'] };
  const week = trainingWeek(p, emptyTraining, start);
  assert.deepEqual([week.count, week.unavailable, week.min, week.max], [3, 1, 12, 12]);
  assert.equal(week.shortened, true);
  const once = { ...p, days: 1 };
  const finished = trainingWeek(once, train(once, emptyTraining, 0, '适中'), start);
  assert.equal(finished.completed, 1);
  assert.equal(finished.shortened, true);
  assert.deepEqual(week.equipment, ['徒手']);
  const stopped = stopTraining(p, emptyTraining, start, { area: '膝', level: '轻微' });
  const reduced = trainingWeek(p, stopped, start);
  assert.deepEqual([reduced.count, reduced.stopped, reduced.completed], [2, 1, 0]);
  const old = trainingWeek(p, train(profile, emptyTraining, 0, '适中'), start);
  assert.equal(old.retained, true);
  assert.deepEqual([old.completed, old.min, old.max], [1, 12, 35]);
});

test('跨年跳过周末休息日，反馈只列真实目标，撤销同步恢复力量和有氧', () => {
  const p = { ...profile, goal: 'lose', minutes: 15 };
  const first = train(p, emptyTraining, 2, '轻松');
  const data = train(p, first, 4, '轻松');
  const date = day(4);
  const result = trainingFeedback(p, data, date, date);
  assert.equal(result.next.date, '2027-01-02');
  assert.equal(result.next.title, '力量与有氧');
  assert.equal(result.adjusted, true);
  assert.deepEqual(
    result.targets.map(({ before, exercise }) => [before.reps, exercise.reps]),
    [
      [8, 9],
      [180, 210],
    ],
  );
  assert.deepEqual(result.next.exercises, getSession(p, data, day(7)).exercises);
  assert.deepEqual(data.dismissed, []);
  const reverted = undoAdjustment(data, date);
  const updated = trainingFeedback(p, reverted, date, date);
  assert.equal(updated.adjusted, false);
  assert.match(updated.reason, /已撤销/);
  assert.deepEqual(
    updated.targets.map(({ exercise }) => exercise.reps),
    [8, 180],
  );
  assert.deepEqual(updated.next.exercises, trainingWeek(p, reverted, day(7)).days[0].exercises);
  assert.equal(undoAdjustment(reverted, date), reverted);
});

test('有氧日只显示时长，受限时跳到下一节可用课，改档后不再展示旧调整', () => {
  const p = { ...profile, days: 4 };
  const data = train(p, train(p, emptyTraining, 5, '很累'), 7, '很累');
  const date = day(7);
  const result = trainingFeedback(p, data, date, date);
  assert.equal(result.next.date, day(8));
  assert.equal(result.next.title, '轻松有氧');
  assert.deepEqual(
    result.targets.map(({ before, exercise }) => [before.reps, exercise.reps]),
    [[1500, 1440]],
  );
  const changed = trainingFeedback({ ...p, restrictions: ['膝'] }, data, date, date);
  assert.equal(changed.next.date, day(10));
  assert.equal(changed.adjusted, false);
  assert.deepEqual(
    changed.targets.map(({ exercise }) => exercise.reps),
    [8],
  );
  assert.match(changed.reason, /档案/);
  const none = trainingFeedback({ ...p, restrictions: ['膝', '肩'] }, data, date, date);
  assert.equal(none.next, undefined);
  assert.match(none.reason, /没有可安排/);
});

test('通用计划不加量，历史完成、未完成、疼痛和停练都不给出新建议', () => {
  const p = { ...profile, equipment: '健身房', experience: '进阶', skipped: [3], days: 1 };
  const data = train(p, train(p, emptyTraining, 0, '轻松'), 7, '轻松');
  const week = trainingWeek(p, data, day(14));
  assert.deepEqual([week.min, week.max, week.equipment, week.shortened], [25, 25, ['徒手'], false]);
  const result = trainingFeedback(p, data, day(7), day(7));
  assert.equal(result.next.date, day(14));
  assert.equal(result.adjusted, false);
  assert.equal(result.targets[0].exercise.reps, 8);
  assert.match(result.reason, /通用计划/);
  assert.equal(trainingFeedback(p, data, start, day(7)), undefined);
  const active = recordSet(p, data, day(14), 8, 0);
  const pain = stopTraining(p, active, day(14));
  const stopped = stopTraining(p, pain, day(14), { area: '膝', level: '轻微' });
  for (const state of [active, pain, stopped]) {
    assert.equal(trainingFeedback(p, state, day(14), day(14)), undefined);
  }
  assert.equal(trainingFeedback(p, stopped, day(7), day(7)).next.date, day(21));
});

test('已完成训练只按实际下一课解释调量，改档、撤销和历史记录不重放旧建议', () => {
  const p = { ...profile, days: 1, minutes: 15 };
  const date = day(7);
  const data = train(p, train(p, emptyTraining, 0, '轻松'), 7, '轻松');
  const original = structuredClone(data);
  assert.equal(data.logs[date].adjustment.delta, 1);
  assert.equal(getSession(p, data, day(14)).exercises[0].reps, 9);
  const stale = /多做 1 次|有氧多 30 秒|已增加下次训练量|力量每组\s*9 次/;
  const check = (profile, expected, now = date, training = data) => {
    const ctx = coachContext('跟练', date, { profile, training, food: emptyFood }, now);
    for (const question of ['查看训练安排', '想换个动作']) {
      const { text, source } = answerFor(question, ctx);
      assert.match(text, expected);
      assert.doesNotMatch(text + source, stale);
    }
  };
  const none = { ...p, restrictions: ['其他'] };
  assert.equal(trainingFeedback(none, data, date, date).next, undefined);
  assert.doesNotMatch(getSession(none, data, date).note, stale);
  check(none, /没有可安排的训练/);
  const changed = { ...p, restrictions: ['膝'] };
  assert.equal(getSession(changed, data, day(14)).exercises[0].reps, 8);
  check(changed, /最新计划/);
  check({ ...p, skipped: [3] }, /通用计划暂不调量/);
  check(p, /已记录/, day(8));
  check(p, /已撤销/, date, undoAdjustment(data, date));
  const valid = coachContext('今日', date, { profile: p, training: data, food: emptyFood }, date);
  const reply = answerFor('查看训练安排', valid);
  assert.match(reply.text, /已增加下次训练量.*力量每组 9 次/);
  assert.doesNotMatch(reply.text + reply.source, /有氧/);
  assert.deepEqual(data, original);
});
