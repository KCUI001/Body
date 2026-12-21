const test = require('node:test');
const assert = require('node:assert/strict');
const {
  checkEntry,
  emptyMetrics,
  latestWeight,
  series,
  updateRecovery,
  validDay,
} = require('../src/metrics/model');

const today = '2026-01-02';
const data = {
  ...emptyMetrics,
  entries: {
    '2026-01-01': { weight: 70.1, waist: 75 },
    '2025-12-30': { weight: 70.3 },
    [today]: { hip: 86 },
  },
};

test('body • latest measured weight ignores backfills and dates with only circumferences', () => {
  assert.equal(latestWeight(emptyMetrics), undefined);
  const { result } = checkEntry(data, '2025-12-31', { weight: '69,5' }, today);
  assert.equal(result.entries['2025-12-31'].weight, 69.5);
  assert.equal(latestWeight(result), 70.1);
  assert.equal(data.entries['2025-12-31'], undefined);
});

test('body • a partial update keeps the other measurements on that date', () => {
  const { result, confirm } = checkEntry(data, '2026-01-01', { waist: '76', weight: '', fat: '24.5' }, today);
  assert.equal(confirm, '');
  assert.deepEqual(result.entries['2026-01-01'], { weight: 70.1, waist: 76, fat: 24.5 });
  assert.equal(data.entries['2026-01-01'].waist, 75);
  assert.equal(latestWeight(checkEntry(result, today, { weight: '69' }, today).result), 69);
});

test('body • valid local calendar dates only, including leap days', () => {
  assert.equal(validDay('2024-02-29', today), true);
  for (const date of ['2025-02-29', '2026-01-03', '2025-09-31', '2025-00-12', '01/01', '']) {
    assert.ok(checkEntry(data, date, { weight: '60' }, today).error);
  }
});

test('body • reject invalid inputs and require a second action on potential typos', () => {
  for (const draft of [
    {},
    { hip: '86' },
    { weight: '24' },
    { weight: '351' },
    { fat: '105' },
    { waist: '2e1' },
    { hip: '-5' },
    { waist: '74.55' },
    { weight: '62kg' },
  ])
    assert.ok(checkEntry(data, today, draft, today).error);
  const warning = checkEntry(data, today, { weight: '51', hip: '84' }, today);
  assert.match(warning.confirm, /51 kg/);
  assert.ok(checkEntry(emptyMetrics, today, { fat: '78' }, today).confirm);
  assert.equal(data.entries[today].weight, undefined);
});

test('body • a four week series preserves gaps and only calculates BMI with height', () => {
  const points = series(data, 'weight', 175, today, 28);
  assert.equal(points.length, 28);
  assert.equal(points[0].date, '2025-12-06');
  assert.deepEqual(
    points.slice(-4).map((p) => p.value),
    [70.3, undefined, 70.1, undefined],
  );
  assert.deepEqual(
    series(data, 'bmi', 175, today, 2).map((p) => p.value),
    [22.9, undefined],
  );
  assert.equal(series(data, 'bmi', 0, today, 2)[0].value, undefined);
});

test('body • restriction stays during recovery, severe triggers a stop, clearance is local to one area', () => {
  const first = updateRecovery(data, ['肩'], '膝', '重度', '受限', today);
  assert.equal(first.stop, true);
  assert.deepEqual(first.restrictions, ['肩', '膝']);
  const next = updateRecovery(first.metrics, first.restrictions, '膝', '轻度', '恢复中', today);
  assert.deepEqual(next.restrictions, ['肩', '膝']);
  assert.equal(next.metrics.recovery['膝'].phase, '恢复中');
  const final = updateRecovery(next.metrics, next.restrictions, '膝', '轻度', '已恢复', today);
  assert.deepEqual(final.restrictions, ['肩']);
  assert.equal(final.stop, false);
  assert.deepEqual(data.recovery, {});
});

test('365 天记录切换趋势周期与指标后保留全部原值', () => {
  const entries = {};
  for (let i = 0; i < 365; i++) {
    const date = new Date(Date.UTC(2026, 11, 19 - i)).toISOString().slice(0, 10);
    entries[date] = { weight: 59 + (i % 3), waist: 70, hip: 90, fat: 22 };
  }
  const original = JSON.stringify(entries);
  for (const days of [7, 28, 84]) {
    for (const metric of ['weight', 'waist', 'hip', 'fat', 'bmi']) {
      const points = series({ entries, recovery: {} }, metric, 168, '2026-12-19', days);
      assert.equal(points.length, days);
      for (const { date, value } of points) {
        const entry = entries[date];
        if (metric === 'bmi') assert.ok(Math.abs(value - entry.weight / 1.68 ** 2) < 0.06);
        else assert.equal(value, entry[metric]);
      }
    }
  }
  assert.equal(JSON.stringify(entries), original);
});
