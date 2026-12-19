const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalStore, legacyKey } = require('../src/store/local');
const { demoFood, writeMeal } = require('../src/food/model');
const { addDays } = require('../src/utils/date');

const old = '@body:local:v2',
  head = '@body:local:v3';
const day = '2026-12-12';
function sample(days = 0) {
  const food = JSON.parse(JSON.stringify(demoFood(day)));
  const meals = food.log[day];
  const habits = {};
  for (let i = 1; i <= days; i++) {
    const d = addDays(day, -i);
    food.log[d] = { ...meals, 晚餐: meals.午餐 };
    habits[d] = { 睡眠: true };
  }
  return {
    data: {
      profile: { name: '测试' },
      training: { logs: { [day]: { sets: [] } }, dismissed: [] },
      food,
      metrics: { entries: { [day]: { weight: 59 } }, recovery: {} },
      habits,
      hidden: [],
      risk: null,
    },
    draft: null,
    paused: false,
  };
}
function fake() {
  const map = new Map();
  const writes = [];
  const storage = {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      writes.push([k, v]);
      map.set(k, v);
    },
    getAllKeys: async () => [...map.keys()],
    multiGet: async (ks) => ks.map((k) => [k, map.get(k) ?? null]),
    multiSet: async (pairs) => {
      for (const [k, v] of pairs) await storage.setItem(k, v);
    },
    multiRemove: async (keys) => {
      for (const k of keys) map.delete(k);
    },
  };
  return { map, writes, storage, store: createLocalStore(storage) };
}
test('分月存储 • 迁移超过 3 MB 的档案，保留历史营养快照，打卡只写当月习惯和索引', async () => {
  const { map, writes, storage, store } = fake();
  const state = sample(1500);
  const meal = state.data.food.log[day].午餐;
  state.data.food.log[day] = { 午餐: [...meal, { ...meal[0], food: { ...meal[0].food, kcal: 202 } }] };
  const json = JSON.stringify({ version: 2, ...state });
  assert.ok(Buffer.byteLength(json) > 3000000);
  map.set(old, json);
  const loaded = await store.read();
  assert.ok(require('node:util').isDeepStrictEqual(loaded.data, state.data));
  await store.save(state);
  assert.equal(map.has(old), false);
  assert.ok(writes.every(([, v]) => Buffer.byteLength(v) < 400000));
  assert.ok([...map.values()].reduce((n, v) => n + v.length, 0) < json.length / 2);
  const restarted = createLocalStore(storage);
  const result = await restarted.read();
  assert.ok(require('node:util').isDeepStrictEqual(result.data, state.data));
  writes.length = 0;
  const data = { ...result.data, habits: { ...result.data.habits, [day]: { 饮水: true } } };
  await restarted.save({ ...state, data });
  assert.equal(writes.length, 2);
  assert.equal(writes[1][0], head);
  assert.match(writes[0][1], /饮水/);
  assert.ok(writes[0][1].length < 2000);
  assert.ok(require('node:util').isDeepStrictEqual((await createLocalStore(storage).read()).data, data));
});
test('分月存储 • 删除最后一餐后清理整月分片，跨月补录和超大自定义列表可重启读回', async () => {
  const { map, storage, store } = fake();
  const s = sample();
  s.data.food.custom = Array.from({ length: 3000 }, (_, i) => ({
    ...s.data.food.log[day].早餐[0].food,
    name: '🍴' + i,
  }));
  await store.save(s);
  const { parts } = JSON.parse(map.get(head));
  assert.ok(parts.custom.length > 1);
  let food = writeMeal(s.data.food, day, '早餐', []);
  food = writeMeal(food, day, '午餐', []);
  food = writeMeal(food, '2025-10-02', '早餐', s.data.food.log[day].早餐);
  const changed = { ...s, data: { ...s.data, food }, paused: true };
  await store.save(changed);
  for (const k of parts['meals:2026-12']) assert.equal(map.has(k), false);
  const read = await createLocalStore(storage).read();
  assert.equal(read.paused, true);
  assert.ok(require('node:util').isDeepStrictEqual(read.data, changed.data));
});
test('分月存储 • 迁移核对失败时保留 v2，重新尝试后才切换', async () => {
  const { map, store, storage } = fake();
  const state = sample(40);
  const json = JSON.stringify({ version: 2, ...state });
  map.set(old, json);
  await store.read();
  const multi = storage.multiGet;
  storage.multiGet = async () => [];
  await assert.rejects(store.save(state), /Migration/);
  assert.deepEqual([...map], [[old, json]]);
  storage.multiGet = multi;
  await store.save(state);
  assert.equal(map.has(old), false);
  assert.deepEqual((await store.read()).data, state.data);
});
test('分月存储 • 只写了一部分或更新索引失败时，旧版仍然完整，重试可恢复', async () => {
  for (const failAt of [2, 4]) {
    const { map, storage, store } = fake();
    const s = sample(90);
    await store.save(s);
    const backup = new Map(map);
    const next = {
      ...s,
      data: {
        ...s.data,
        habits: { ...s.data.habits, [day]: { 饮水: true }, '2026-10-01': {}, '2026-11-01': {} },
      },
    };
    let n = 0;
    const put = storage.setItem;
    storage.setItem = async (k, v) => {
      if (++n === failAt) throw Error('quota');
      await put(k, v);
    };
    await assert.rejects(store.save(next), /quota/);
    assert.deepEqual(map, backup);
    assert.deepEqual((await createLocalStore(storage).read()).data, s.data);
    await store.save(next);
    assert.deepEqual((await createLocalStore(storage).read()).data, next.data);
  }
});
test('分月存储 • 缺失分片则停止读取，不退回旧档案，删除只影响 Body 的键', async () => {
  const { map, storage, store } = fake();
  await store.save(sample());
  const manifest = JSON.parse(map.get(head));
  map.delete(manifest.parts['meals:2026-12'][0]);
  map.set(old, '{}');
  map.set(legacyKey, '{}');
  map.set(head + ':part:orphan', 'interrupted');
  map.set('unrelated', 'keep');
  await assert.rejects(createLocalStore(storage).read(), /Incomplete/);
  assert.equal(map.has(old), true);
  await store.erase();
  assert.deepEqual([...map], [['unrelated', 'keep']]);
});
test('分月存储 • 写入分片时另一标签页删除已有档案，不得再次发布', async () => {
  const { map, storage, store } = fake();
  await store.save(sample());
  const write = storage.multiSet;
  storage.multiSet = async (rows) => {
    await write(rows);
    await createLocalStore(storage).erase();
  };
  await assert.rejects(store.save(sample(7)), /changed during save/);
  assert.equal(map.size, 0);
});

test('A1 替换 • 自定义食物多片部分拒删，两次重开只补清未完成的旧片', async () => {
  const { storage, store, map } = fake();
  const initial = sample();
  const food = initial.data.food;
  food.custom = Array.from({ length: 3000 }, (_, i) => ({ ...food.log[day].早餐[0].food, name: '样品' + i }));
  await store.save(initial);
  const { custom, ...unchanged } = JSON.parse(map.get(head)).parts;
  assert.ok(custom.length > 1);
  const [blocked] = custom;
  const staged = head + ':part:1-staged:9';
  map.set(staged, '其他写者暂存');
  const before = new Map(map);
  const remove = storage.multiRemove;
  storage.multiRemove = async (keys) => {
    await remove(keys.filter((key) => key !== blocked));
    if (keys.includes(blocked)) throw Error('interrupted');
  };
  const next = { ...initial.data, food: { ...food, custom: [] } };
  await assert.rejects(store.save({ ...initial, data: next }), /interrupted/);
  assert.deepEqual(JSON.parse(map.get(head)).parts, unchanged);
  assert.equal(map.get(blocked), before.get(blocked));
  assert.ok(custom.slice(1).every((k) => !map.has(k)));
  const interrupted = new Map(map);
  assert.deepEqual((await createLocalStore(storage).read()).data, next);
  assert.deepEqual(map, interrupted);
  storage.multiRemove = remove;
  const reopened = createLocalStore(storage);
  assert.deepEqual((await reopened.read()).data, next);
  const kept = new Map([...before].filter(([key]) => !custom.includes(key)));
  kept.set(head, map.get(head));
  assert.deepEqual(map, kept);
  await reopened.erase('member');
  assert.deepEqual(map, new Map([[staged, before.get(staged)]]));
});

test('分月存储 • 迁移提交前另一标签页删除档案，不得重新写回', async () => {
  const { map, storage, store } = fake();
  const s = sample();
  map.set(old, JSON.stringify({ version: 2, ...s }));
  await store.read();
  await createLocalStore(storage).erase();
  await assert.rejects(store.save(s), /another session/);
  assert.equal(map.size, 0);
});

test('A1 返修 • 头丢应答且分片无法核验，后续清理不能删掉被引用的分片', async () => {
  const { map, storage, store } = fake();
  const put = storage.setItem,
    read = storage.multiGet;
  const state = sample(35);
  storage.setItem = async (key, value) => {
    await put(key, value);
    if (key === head) throw Error('lost');
  };
  storage.multiGet = async (keys) => keys.map((k) => [k, 'mismatch']);
  for (let i = 0; i < 3; i++) {
    await assert.rejects(store.save(state), /verify/);
    const parts = Object.values(JSON.parse(map.get(head)).parts).flat();
    assert.ok(parts.length);
    for (const key of parts) assert.ok(map.has(key));
  }
  storage.multiGet = read;
  await store.save({ ...state, paused: true });
  await store.save(state);
  assert.deepEqual((await createLocalStore(storage).read()).data, state.data);
  const live = Object.values(JSON.parse(map.get(head)).parts).flat();
  assert.deepEqual(new Set(map.keys()), new Set([head, ...live]));
});

test('A1 返修 • 头删除被静默跳过时绝不清分片，分片未删完不报成功', async () => {
  const { map, storage, store } = fake();
  await store.save(sample());
  const before = new Map(map);
  const remove = storage.multiRemove;
  storage.multiRemove = (keys) => remove(keys.filter((k) => k !== head));
  await assert.rejects(store.erase('member'));
  assert.deepEqual(map, before);
  storage.multiRemove = (keys) => remove(keys.filter((k) => k === head));
  await assert.rejects(store.erase('member'));
  assert.equal(map.has(head), false);
  assert.equal(map.size, before.size - 1);
});

test('A1 • 底层拒删仅有的旧档，草稿清理批次不含原件，旧草稿不能删新档案', async () => {
  const { map, storage, store } = fake();
  const original = '{"age":"33", "extra":"原件"}';
  map.set(legacyKey, original);
  assert.equal(await store.read(), null);
  await assert.rejects(store.erase('draft'));
  await assert.rejects(store.erase('member'));
  assert.deepEqual([...map], [[legacyKey, original]]);
  const draft = { data: null, draft: { step: 0, profile: { name: '甲' } }, paused: false };
  await store.save(draft);
  const batches = [];
  const remove = storage.multiRemove;
  storage.multiRemove = async (keys) => {
    batches.push(keys);
    await remove(keys);
  };
  await assert.rejects(store.erase('member'));
  await store.erase('draft');
  assert.deepEqual(batches, [[head]]);
  assert.deepEqual([...map], [[legacyKey, original]]);
  await store.save(draft);
  const stale = createLocalStore(storage);
  await stale.read();
  await store.save(sample());
  const before = new Map(map);
  await assert.rejects(stale.erase('draft'));
  await assert.rejects(store.erase('draft'));
  assert.deepEqual(map, before);
  await store.erase('member');
  assert.equal(map.size, 0);
});

test('A1 • v3 草稿不得在读取或删除时清除冲突的 v2 正式档案', async () => {
  const { map, storage, store } = fake();
  await store.save({ data: null, draft: { step: 0, profile: { name: '甲' } }, paused: false });
  map.set(old, JSON.stringify({ version: 2, ...sample() }));
  const before = new Map(map);
  await assert.rejects(createLocalStore(storage).read(), /Conflicting/);
  await assert.rejects(store.erase('draft'), /Conflicting/);
  assert.deepEqual(map, before);
});

test('分月存储 • 草稿续填、切换个人档案和过期标签页保护', async () => {
  const { map, storage, store } = fake();
  const draft = { data: null, draft: { step: 2, profile: { name: '测试' } }, paused: false };
  await store.save(draft);
  const tab = createLocalStore(storage);
  assert.deepEqual((await tab.read()).draft, draft.draft);
  await store.save(sample());
  await assert.rejects(tab.save(draft), /another session/);
  await tab.read();
  await store.erase();
  await assert.rejects(tab.save(sample()), /another session/);
  assert.equal(map.size, 0);
});
