const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createBodyStore, defaultProfile, draftFor } = require('../src/store/body');
const { firstId, headFor, legacyKey } = require('../src/store/local');
const { recordSet } = require('../src/training/model');
const { updateRecovery } = require('../src/metrics/model');

const head = headFor(firstId);
const profile = (name) => ({ ...defaultProfile(), name, weight: 60, age: 30 });
const name = (snapshot) => snapshot.draft?.profile.name;

// Gate individual manifest publications, never the storage reads or shards.
// Waiting on entered proves the write actually started without calling flush.
function device() {
  const map = new Map();
  const attempts = [];
  const gates = [];
  const storage = {
    getItem: async (k) => map.get(k) ?? null,
    getAllKeys: async () => [...map.keys()],
    multiGet: async (keys) => keys.map((k) => [k, map.get(k) ?? null]),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => map.set(k, v)),
    multiRemove: async (keys) => keys.forEach((k) => map.delete(k)),
    async setItem(key, value) {
      const next = JSON.parse(value);
      attempts.push(next);
      const gate = gates.shift();
      if (gate) {
        gate.entered.resolve(next);
        await gate.done.promise;
      }
      map.set(key, value);
    },
  };
  function hold() {
    const entered = Promise.withResolvers();
    const done = Promise.withResolvers();
    gates.push({ entered, done });
    return { entered: entered.promise, release: done.resolve, fail: () => done.reject(Error('quota')) };
  }
  async function open(coalesceInFlight = true) {
    const get = createBodyStore(storage, { coalesceInFlight }).getState;
    await get().hydrate();
    assert.equal(get().ready, true);
    return get;
  }
  async function add(s, label) {
    if (!s().demo) assert.ok(await s().beginMember());
    const p = profile(label);
    s().patch({ draft: draftFor(p) });
    assert.ok(await s().activate(p));
    await s().flushDraft();
    assert.equal(s().unsaved, false);
    attempts.length = 0;
    return s().activeId;
  }
  return { map, storage, attempts, hold, open, add };
}

test('原生单例在 inactive 和 background 分别强制入队，强杀仅恢复已发布的头', async () => {
  // Load the real singleton against a fake RN host without changing Node globals.
  const ts = require('typescript');
  const file = require.resolve('../src/store/body');
  const fromStore = require('node:module').createRequire(file);
  const { outputText } = ts.transpileModule(require('node:fs').readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const { storage, map, hold, attempts, add } = device();
  let change;
  const AppState = {
    addEventListener(event, handler) {
      assert.equal(event, 'change');
      change = handler;
    },
  };
  const body = {};
  new Function('exports', 'require', 'navigator', outputText)(
    body,
    (id) => {
      if (id === 'react-native') return { AppState };
      if (id === '@react-native-async-storage/async-storage') return { default: storage };
      return fromStore(id);
    },
    { product: 'ReactNative' },
  );
  const s = body.useBody.getState;
  await s().hydrate();
  await add(s, '甲');
  const first = hold();
  s().editDraftText('name', 'A');
  await first.entered;
  s().editDraftText('name', 'B');
  change('inactive');
  s().editDraftText('name', 'C');
  change('background');
  s().editDraftText('name', 'D');
  const restart = device();
  for (const [k, v] of map) restart.map.set(k, v);
  first.release();
  await s().flushDraft();
  assert.deepEqual(attempts.map(name), ['A', 'B', 'C', 'D']);
  assert.equal(name(JSON.parse(map.get(head))), 'D');
  const restored = (await restart.open())();
  assert.equal(restored.profile.name, '甲');
  assert.equal(restored.draft, null);
});

test('同步订阅者在首字输入时发起转换也必须先保存', async () => {
  const { storage, add, hold, map } = device();
  const store = createBodyStore(storage);
  const s = store.getState;
  await s().hydrate();
  await add(s, '甲');
  const gate = hold();
  let leaving;
  const unsubscribe = store.subscribe((state) => {
    if (name(state) !== 'A') return;
    unsubscribe();
    leaving = state.beginMember();
  });
  s().editDraftText('name', 'A');
  assert.equal(name(await gate.entered), 'A');
  assert.ok(s().switching && !s().adding);
  gate.release();
  assert.ok(await leaving);
  assert.equal(name(JSON.parse(map.get(head))), 'A');
});

test('写失败后暂停和恢复只发布授权变更，显式重试不能借暂停期发布或丢失未保存内容', async () => {
  const { open, hold, add, attempts } = device();
  const s = await open();
  await add(s, '甲');
  const first = hold();
  s().editDraftText('name', 'A');
  await first.entered;
  s().editDraftText('name', 'B');
  first.fail();
  await s().flushDraft();
  assert.ok(s().unsaved);
  s().patch({ paused: true });
  await s().flushDraft();
  await s().retry();
  assert.ok(s().paused && s().unsaved);
  assert.equal(name(s()), 'B');
  s().patch({ paused: false });
  await s().flushDraft();
  assert.ok(s().unsaved);
  assert.deepEqual(
    attempts.map((a) => [name(a), a.paused]),
    [
      ['A', false],
      [undefined, true],
      [undefined, false],
    ],
  );
  await s().retry();
  assert.equal(s().unsaved, false);
  assert.equal(name((await open())()), 'B');
});

async function failWrite(s, hold, edit) {
  const gate = hold();
  edit();
  await gate.entered;
  gate.fail();
  await s().flushDraft();
  assert.ok(s().unsaved);
}

test('草稿和暂停双失败：暂停期重试只保存暂停，恢复后显式重试才发布草稿', async () => {
  const { open, hold, add, attempts } = device();
  const s = await open();
  await add(s, '甲');
  await failWrite(s, hold, () => s().editDraftText('name', 'B'));
  await failWrite(s, hold, () => s().patch({ paused: true }));
  await s().retry();
  assert.deepEqual(
    attempts.map((a) => [name(a), a.paused]),
    [
      ['B', false],
      [undefined, true],
      [undefined, true],
    ],
  );
  assert.ok(s().paused && s().unsaved);
  assert.equal(name(s()), 'B');
  const paused = (await open())();
  assert.ok(paused.paused);
  assert.equal(paused.draft, null);
  await s().retry();
  assert.equal(attempts.length, 3);
  assert.equal(await s().erase(), false);
  s().patch({ paused: false });
  await s().flushDraft();
  const resumed = (await open())();
  assert.equal(resumed.paused, false);
  assert.equal(resumed.draft, null);
  assert.ok(s().unsaved);
  await s().retry();
  assert.equal(name((await open())()), 'B');
  assert.equal(s().unsaved, false);
});

test('仅暂停失败：重试保留原有草稿，确认成功后清除错误', async () => {
  const { open, hold, add } = device();
  const s = await open();
  await add(s, '甲');
  s().editDraftText('name', '已保存');
  await s().flushDraft();
  await failWrite(s, hold, () => s().patch({ paused: true }));
  await s().retry();
  assert.ok(s().paused && !s().unsaved);
  const saved = (await open())();
  assert.ok(saved.paused);
  assert.equal(name(saved), '已保存');
});

test('草稿和恢复双失败：先重试恢复，保留过敏原文和错误直至单独重试草稿', async () => {
  const { open, hold, add } = device();
  const s = await open();
  await add(s, '甲');
  await failWrite(s, hold, () => s().editDraftText('allergies', 'milk'));
  s().patch({ paused: true });
  await s().flushDraft();
  await failWrite(s, hold, () => s().patch({ paused: false }));
  assert.ok((await open())().paused);
  await s().retry();
  const resumed = (await open())();
  assert.equal(resumed.paused, false);
  assert.equal(resumed.draft, null);
  assert.equal(s().draft.allergyText, 'milk');
  assert.ok(s().unsaved);
  await s().retry();
  assert.equal(s().unsaved, false);
  assert.equal((await open())().draft.allergyText, 'milk');
});

test('没有其他编辑时取消失败的恢复，已暂停的档案不残留未保存提示', async () => {
  const { open, hold, add } = device();
  const s = await open();
  await add(s, '甲');
  s().patch({ paused: true });
  await s().flushDraft();
  await failWrite(s, hold, () => s().patch({ paused: false }));
  s().patch({ paused: true });
  await s().flushDraft();
  assert.ok(s().paused && !s().unsaved);
  assert.ok((await open())().paused);
});

test('非草稿编辑失败后暂停，恢复失败又切回暂停不能丢弃原有错误', async () => {
  const { open, hold, add } = device();
  const s = await open();
  await add(s, '甲');
  await failWrite(s, hold, () => s().patch({ hidden: ['本地修改'] }));
  await failWrite(s, hold, () => s().patch({ paused: true }));
  await s().retry();
  assert.deepEqual((await open())().hidden, []);
  assert.ok(s().paused && s().unsaved);
  await failWrite(s, hold, () => s().patch({ paused: false }));
  s().patch({ paused: true });
  await s().flushDraft();
  assert.ok(s().paused && s().unsaved);
  assert.deepEqual(s().hidden, ['本地修改']);
  s().patch({ paused: false });
  await s().flushDraft();
  await s().retry();
  assert.deepEqual((await open())().hidden, ['本地修改']);
  assert.equal(s().unsaved, false);
});

test('同人草稿冲突不阻塞紧急停练回放，不覆盖另一写者的草稿', async () => {
  const { open, add } = device();
  const s = await open();
  await add(s, '甲');
  const other = await open();
  other().editDraftText('name', '已确认');
  await other().flushDraft();
  s().editDraftText('name', 'A');
  s().editDraftText('name', 'B');
  s().stop('urgent');
  await s().flushDraft();
  assert.ok(s().blocked && s().unsaved);
  assert.equal(name(s()), 'B');
  await s().retry();
  assert.ok(s().unsaved);
  const saved = (await open())();
  assert.equal(name(saved), '已确认');
  assert.equal(saved.risk, 'urgent');
});

test('首次占位失败只允许重试或明确放弃，不提前接受文本', async () => {
  const { open, hold, add, attempts } = device();
  const s = await open();
  await add(s, '甲');
  assert.ok(await s().beginMember());
  const first = hold();
  s().patch({ draft: draftFor(defaultProfile()) });
  await first.entered;
  first.fail();
  await s().flushDraft();
  assert.ok(s().unsaved && s().ready);
  s().editDraftText('name', '过早输入');
  assert.equal(name(s()), '');
  assert.equal(await s().cancelMember(), false);
  assert.equal(attempts.length, 1);
  await s().retry();
  s().editDraftText('name', '可以填写');
  await s().flushDraft();
  assert.equal(name((await open())()), '可以填写');
});

test('空闲立即写 A，在途 B 被 C 替代，旧写回执不反射覆盖，末笔才反射另一写者的打卡', async () => {
  const { open, hold, add, attempts } = device();
  const s = await open();
  await add(s, '甲');
  const other = await open();
  const habits = { [s().profile.start]: { 饮水: true } };
  other().patch({ habits });
  await other().flushDraft();
  attempts.length = 0;
  const first = hold(),
    last = hold();
  s().editDraftText('name', 'A');
  assert.equal(name(await first.entered), 'A');
  s().editDraftText('name', 'B');
  s().editDraftText('age', '031');
  s().editDraftText('height', '171.');
  s().editDraftText('weight', '60.0');
  s().editDraftText('allergies', '牛奶， 花生、');
  s().editDraftText('name', 'C');
  const draft = s().draft;
  assert.equal(name(s()), 'C');
  assert.equal(s().unsaved, false);
  assert.deepEqual(draft.numbers, { age: '031', height: '171.', weight: '60.0' });
  assert.deepEqual(draft.profile.allergies, ['牛奶', '花生']);
  assert.equal(draft.allergyText, '牛奶， 花生、');
  first.release();
  assert.deepEqual((await last.entered).draft, draft);
  assert.equal(s().draft, draft);
  assert.deepEqual(s().habits, {});
  last.release();
  await s().flushDraft();
  assert.deepEqual(s().habits, habits);
  assert.deepEqual(attempts.map(name), ['A', 'C']);
  assert.deepEqual((await open())().draft, draft);
});

test('首人及新增同意前不接受文本，首次新增占位未确认时表单不开放，旧回调不能在激活后改档', async () => {
  const { open, hold, attempts, map, add } = device();
  const s = await open();
  s().editDraftText('name', '无同意');
  assert.equal(s().draft, null);
  assert.equal(map.size, 0);
  s().patch({ draft: draftFor(defaultProfile()) });
  s().editDraftText('name', '甲');
  await s().flushDraft();
  assert.equal(name((await open())()), '甲');
  await add(s, '甲');
  assert.ok(await s().beginMember());
  const adding = s();
  adding.editDraftText('name', '无同意');
  assert.equal(s().draft, null);
  const gate = hold();
  s().patch({ draft: draftFor(defaultProfile()) });
  await gate.entered;
  assert.equal(s().ready, false);
  s().editDraftText('name', '过早输入');
  assert.equal(name(s()), '');
  gate.release();
  await s().flushDraft();
  assert.ok(s().ready);
  s().editDraftText('name', '乙');
  s().editDraftText('name', '乙乙');
  const activating = s().activate(s().draft.profile);
  assert.ok(s().switching && s().adding);
  assert.ok(await activating);
  adding.editDraftText('name', '已过期');
  await s().flushDraft();
  assert.deepEqual(attempts.map(name), ['', '乙', '乙乙', undefined]);
  assert.equal((await open())().profile.name, '乙乙');
});

test('旧档核对前禁止文本写，确认及非文本选择即时入队，禁用合并时逐笔保存', async () => {
  const { map, open, attempts } = device();
  map.set(legacyKey, JSON.stringify({ age: '25' }));
  const s = await open(false);
  s().editDraftText('age', '27');
  assert.equal(s().draft.numbers.age, '25');
  s().patch({ draft: s().draft });
  s().editDraftText('age', '26');
  s().editDraftText('age', '27');
  s().patch({ draft: { ...s().draft, step: 1 } });
  await s().flushDraft();
  assert.deepEqual(
    attempts.map(({ draft }) => [draft.numbers.age, draft.step]),
    [
      ['25', 0],
      ['26', 0],
      ['27', 0],
      ['27', 1],
    ],
  );
});

test('A 失败作废已强制入队的 C，保留最新输入与错误，显式重试前不切换、不删除、不自动重写', async () => {
  const { open, add, hold, attempts } = device();
  const s = await open();
  const id = await add(s, '甲');
  await add(s, '乙');
  const gate = hold();
  s().editDraftText('name', 'A');
  await gate.entered;
  s().editDraftText('name', 'B');
  s().editDraftText('name', 'C');
  const change = s().switchMember(id);
  assert.equal(s().switching, true);
  s().editDraftText('name', '冻结中');
  gate.fail();
  assert.equal(await change, false);
  assert.equal(name(s()), 'C');
  assert.equal(s().unsaved, true);
  s().editDraftText('name', 'D');
  await s().flushDraft();
  assert.equal(await s().erase(), false);
  assert.equal(await s().beginMember(), false);
  assert.equal(await s().activate(s().draft.profile), false);
  assert.deepEqual(attempts.map(name), ['A']);
  const retry = hold();
  const saved = s().retry();
  assert.equal(name(await retry.entered), 'D');
  s().editDraftText('name', 'E');
  const final = hold();
  retry.release();
  assert.equal(name(await final.entered), 'E');
  assert.equal(s().unsaved, true);
  final.fail();
  await saved;
  await s().flushDraft();
  assert.equal(s().unsaved, true);
  await s().retry();
  assert.equal(s().unsaved, false);
  assert.equal(name((await open())()), 'E');
});

test('激活先排空，草稿失败不能覆盖为正式档案，重试后才可完成', async () => {
  const { open, hold, attempts } = device();
  const s = await open();
  s().patch({ draft: draftFor(defaultProfile()) });
  await s().flushDraft();
  const gate = hold();
  s().editDraftText('name', 'A');
  await gate.entered;
  s().editDraftText('name', 'B');
  const activating = s().activate(s().draft.profile);
  gate.fail();
  assert.equal(await activating, false);
  assert.ok(s().demo && s().unsaved && !s().switching);
  assert.equal(name(s()), 'B');
  assert.ok(attempts.every(({ data }) => data === null));
  await s().retry();
  assert.ok(await s().activate(s().draft.profile));
  await s().flushDraft();
  assert.equal((await open())().profile.name, 'B');
});

test('本地暂停立即撤销未入队的文本及旧回调，恢复和失焦不补发', async () => {
  const { open, add, hold, attempts } = device();
  const s = await open();
  await add(s, '甲');
  const before = s(),
    gate = hold();
  before.editDraftText('name', 'A');
  await gate.entered;
  before.editDraftText('name', 'B');
  before.patch({ paused: true });
  assert.ok(s().paused);
  assert.equal(name(s()), 'A');
  const paused = s();
  paused.editDraftText('name', 'C');
  gate.release();
  await paused.flushDraft();
  paused.patch({ paused: false });
  before.editDraftText('name', 'D');
  paused.editDraftText('name', 'E');
  await before.retry();
  assert.deepEqual(
    attempts.map((a) => [name(a), a.paused]),
    [
      ['A', false],
      ['A', true],
      ['A', false],
    ],
  );
  assert.equal(name((await open())()), 'A');
});

test('另一写者暂停并恢复后，旧会话在途及合并项、旧重试、切人全部作废', async () => {
  const { open, add, map } = device();
  const s = await open();
  await add(s, '甲');
  const other = await open();
  other().patch({ paused: true });
  other().patch({ paused: false });
  await other().flushDraft();
  const saved = new Map(map);
  const old = s();
  old.editDraftText('name', 'A');
  old.editDraftText('name', 'B');
  assert.equal(await old.beginMember(), false);
  assert.notEqual(s().sessionKey, old.sessionKey);
  old.editDraftText('name', 'C');
  await old.retry();
  assert.deepEqual(map, saved);
  assert.equal(s().draft, null);
  assert.equal(s().paused, false);
  assert.equal(s().switching, false);
});

for (const action of ['switchMember', 'erase', 'beginMember', 'cancelMember']) {
  test(action + ' 同步冻结并等待最后草稿，旧会话回调不可跨人', async () => {
    const { open, add, hold, attempts } = device();
    const s = await open();
    const id = await add(s, '甲');
    await add(s, '乙');
    if (action === 'cancelMember') {
      assert.ok(await s().beginMember());
      s().patch({ draft: draftFor(defaultProfile()) });
      await s().flushDraft();
      attempts.length = 0;
    }
    const gate = hold(),
      final = hold(),
      before = s();
    s().editDraftText('name', 'A');
    await gate.entered;
    s().editDraftText('name', 'B');
    s().editDraftText('name', 'C');
    const change = s()[action](id);
    assert.ok(s().switching);
    assert.equal(await s().erase(), false);
    gate.release();
    assert.equal(name(await final.entered), 'C');
    assert.equal(s().sessionKey, before.sessionKey);
    assert.ok(s().switching);
    final.release();
    assert.ok(await change);
    before.editDraftText('name', '越权');
    await before.flushDraft();
    assert.deepEqual(attempts.slice(0, 2).map(name), ['A', 'C']);
    assert.notEqual(s().sessionKey, before.sessionKey);
    assert.equal(s().draft, null);
    if (action === 'switchMember') {
      assert.ok(await s().switchMember(before.activeId));
      assert.equal(name(s()), 'C');
    }
  });
}

test('删除重建同名同键后，另一写者的旧草稿、合并尾项和重试都不能复活', async () => {
  const { open, add, map } = device();
  const s = await open();
  await add(s, '甲');
  const stale = await open();
  assert.ok(await s().erase());
  await add(s, '甲');
  const snapshot = new Map(map);
  stale().editDraftText('name', 'A');
  stale().editDraftText('name', 'B');
  await stale().flushDraft();
  await stale().retry();
  assert.ok(stale().unsaved);
  assert.deepEqual(map, snapshot);
});

test('原生最终核对到异步发布之间，另一写者不能先删后被旧头复活', async () => {
  const { open, add, hold, map } = device();
  const s = await open();
  await add(s, '甲');
  const other = await open(),
    gate = hold();
  s().editDraftText('name', 'A');
  await gate.entered;
  const deleting = other().erase();
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(map.has(head));
  gate.release();
  await s().flushDraft();
  assert.equal(await deleting, false);
  assert.equal(name((await open())()), 'A');
});

for (const fail of [false, true]) {
  test('在途草稿' + (fail ? '失败' : '成功') + '时，停练先于待合并文本独立原子发布，不掩盖错误', async () => {
    const { open, add, hold, attempts } = device();
    const s = await open();
    await add(s, '甲');
    const { profile: p, training, metrics } = s();
    s().patch({ training: recordSet(p, training, p.start, 8, 0) });
    await s().flushDraft();
    attempts.length = 0;
    const first = hold(),
      safety = hold();
    s().editDraftText('name', 'A');
    await first.entered;
    s().editDraftText('name', 'B');
    s().editDraftText('name', 'C');
    const change = updateRecovery(metrics, p.restrictions, '膝', '重度', '受限', p.start);
    s().stop('injury', { metrics: change.metrics, profile: { ...p, restrictions: change.restrictions } });
    assert.ok(s().blocked);
    assert.equal(s().training.logs[p.start].status, 'stopped');
    assert.equal(name(s()), 'C');
    if (fail) first.fail();
    else first.release();
    const publication = await safety.entered;
    assert.equal(name(publication), fail ? undefined : 'A');
    assert.equal(publication.data.risk, 'injury');
    assert.equal(publication.data.metrics.recovery.膝.severity, '重度');
    safety.release();
    await s().flushDraft();
    assert.equal(s().unsaved, fail);
    assert.equal(name(s()), 'C');
    if (fail) {
      assert.equal(attempts.length, 2);
      await s().retry();
    }
    assert.equal(attempts.length, 3);
    const saved = (await open())();
    assert.equal(saved.training.logs[p.start].status, 'stopped');
    assert.equal(saved.training.logs[p.start].sets.length, 1);
    assert.deepEqual(saved.draft.profile.restrictions, ['膝']);
    assert.equal(name(saved), 'C');
  });
}
