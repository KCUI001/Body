const { test } = require('node:test');
const assert = require('node:assert/strict');
const { checkEntry, emptyMetrics, repeatedWeight } = require('../src/metrics/model');

const now = '2026-01-03';
const review = (entries) => repeatedWeight(entries, Object.keys(entries).sort().reverse(), now);

test('F5-2 • 只比较截至今天最近两个有体重的日期，跳过空档与围度记录', () => {
  const entries = {
    '2025-12-30': { weight: 61.2 },
    '2026-01-02': { weight: 61.2 },
    '2025-12-24': { weight: 59 },
    '2026-01-04': { weight: 62 },
    '2026-01-03': { waist: 76 },
  };
  assert.deepEqual(review(entries), { earlier: '2025-12-30', latest: '2026-01-02', weight: 61.2 });
  assert.equal(review({ ...entries, '2026-01-03': { weight: 61.3 } }), undefined);
  assert.equal(review({ ...entries, '2026-01-01': { weight: 61.1 } }), undefined);
});

test('F5-2 • 同一天多次修改只算一次，补录与更正后按日期重新判断', () => {
  assert.equal(review({}), undefined);
  const first = checkEntry(emptyMetrics, now, { weight: '60' }, now).result;
  const edited = checkEntry(first, now, { weight: '60.1' }, now).result;
  assert.equal(review(edited.entries), undefined);
  const backfill = checkEntry(edited, '2025-12-31', { weight: '60.1' }, now).result;
  assert.equal(review(backfill.entries).weight, 60.1);
  const correction = checkEntry(backfill, '2025-12-31', { weight: '60.2' }, now).result;
  assert.equal(review(correction.entries), undefined);
});
