const { test } = require('node:test');
const assert = require('node:assert/strict');
const { reconcile } = require('../src/store/concurrent');
const { remember, takePending } = require('../src/store/reload');

test('A1 双窗暂停只改变最新快照的暂停位，保留习惯以外的原引用', () => {
  const base = { paused: false, data: { habits: {}, metrics: { entries: {} } }, draft: { step: 0 } };
  const latest = structuredClone(base);
  latest.data.habits['2026-01-01'] = { 饮水: true };
  const request = { ...base, paused: true };
  for (const draft of [latest.draft, { step: 1 }]) {
    const result = reconcile(base, request, { ...latest, draft });
    assert.equal(result.data, latest.data);
    assert.equal(result.draft, draft);
    assert.equal(result.paused, true);
  }
  assert.throws(() => reconcile(base, request, { ...latest, paused: true }), /Conflicting/);
});

test('A1 双窗暂停只交接同一授权下已前进的正式头，校验导航、成员、世代及最小意图', (t) => {
  const entry = { key: 'tab' };
  const key = '@body:handover';
  const storage = new Map();
  const target = { id: 'default', epoch: '1-2-3-4', revision: '1-old', privacyRevision: '1-consent' };
  const base = { paused: false, data: { habits: {} }, draft: null };
  const next = { ...base, paused: true, draft: { text: '未保存' } };
  const head = {
    ...base,
    version: 3,
    revision: '2-drink',
    privacyRevision: target.privacyRevision,
    member: { id: target.id, order: 1 },
  };
  const active = { ...target, revision: head.revision };
  let current = head;
  global.window = {
    navigation: { currentEntry: entry, activation: { navigationType: 'reload', from: entry } },
  };
  global.localStorage = { getItem: () => JSON.stringify(current) };
  global.sessionStorage = {
    setItem: (k, v) => storage.set(k, v),
    getItem: (k) => storage.get(k),
    removeItem: (k) => storage.delete(k),
  };
  t.after(() => {
    delete global.window;
    delete global.localStorage;
    delete global.sessionStorage;
  });
  remember(target, base, next);
  const item = JSON.parse(storage.get(key));
  assert.deepEqual(item, { ...active, entry: 'tab:2-drink', paused: true, changes: {} });
  assert.deepEqual(takePending(active, head), { ...head, paused: true });
  assert.equal(takePending(active, head), null);
  for (const change of [
    { entry: 'other:2-drink' },
    { revision: target.revision },
    { epoch: '5-6-7-8' },
    { id: 'm2-other' },
    { privacyRevision: '3-resumed' },
    { draft: next.draft },
    { changes: { habits: {} } },
    { protection: {} },
    { paused: false },
  ]) {
    storage.set(key, JSON.stringify({ ...item, ...change }));
    assert.equal(takePending(active, head), null);
    assert.equal(storage.size, 0);
  }
  for (const change of [
    { version: 2 },
    { revision: null },
    { revision: head.privacyRevision },
    { member: { id: 'm2-other', order: 2 } },
    { member: { id: target.id, order: 0 } },
    { paused: true },
    { privacyRevision: '3-resumed' },
    { data: null },
  ]) {
    current = { ...head, ...change };
    remember(target, base, next);
    assert.equal(storage.size, 0);
  }
  current = { ...head, privacyRevision: null };
  remember({ ...target, privacyRevision: null }, base, next);
  assert.equal(storage.size, 0);
  current = { ...head, paused: true };
  remember(target, next, base);
  assert.equal(storage.size, 0);
});
