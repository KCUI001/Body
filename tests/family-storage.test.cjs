const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createBodyStore, defaultProfile, draftFor, personalData } = require('../src/store/body');
const { createLocalStore, legacyKey, oldKey, headFor } = require('../src/store/local');
const { createFamilyStore } = require('../src/store/family');
const { recordSet, stopTraining } = require('../src/training/model');
const { updateRecovery } = require('../src/metrics/model');

const first = '@body:local:v3';
const profile = (name) => ({ ...defaultProfile(), name, age: 30, weight: 60 });
function device() {
  const map = new Map();
  const storage = {
    getItem: async (key) => map.get(key) ?? null,
    getAllKeys: async () => [...map.keys()],
    multiGet: async (keys) => keys.map((k) => [k, map.get(k) ?? null]),
    setItem: async (k, v) => {
      map.set(k, v);
    },
    multiSet: async (pairs) => {
      for (const [k, v] of pairs) await storage.setItem(k, v);
    },
    multiRemove: async (keys) => {
      for (const k of keys) map.delete(k);
    },
  };
  async function open() {
    const get = createBodyStore(storage).getState;
    await get().hydrate();
    return get;
  }
  return { map, storage, open };
}
async function add(get, name) {
  if (!get().demo) assert.equal(await get().beginMember(), true);
  const p = profile(name);
  get().patch({ draft: draftFor(p) });
  assert.equal(await get().activate(p), true);
  await get().retry();
  assert.equal(get().unsaved, false);
  return get().activeId;
}

test('快捷改头像保留草稿称呼与健康选择，切换中及过期的编辑和删除均无效', async () => {
  const { open } = device();
  const s = await open();
  const firstId = await add(s, '同名');
  const secondId = await add(s, '同名');
  const current = { ...s().profile, restrictions: ['肩'], skipped: [3], avatarId: 'mint-01' };
  s().patch({ profile: current });
  const draft = draftFor({ ...current, name: '待确认', restrictions: [] }, 3);
  s().patch({ draft });
  const before = personalData(s());
  const profile = { ...current, avatarId: undefined };
  s().patch({ profile });
  assert.deepEqual(personalData(s()), { ...before, profile });
  assert.deepEqual(s().draft, { ...draft, profile: { ...draft.profile, avatarId: undefined } });
  const old = s();
  const switchToFirst = old.switchMember(firstId);
  old.patch({ profile: { ...profile, name: '切换中' } });
  assert.equal(await old.erase(), false);
  assert.equal(await switchToFirst, true);
  old.patch({ profile: { ...profile, name: '过期' } });
  assert.equal(await old.erase(), false);
  assert.equal(s().profile.name, '同名');
  assert.equal(await s().switchMember(secondId), true);
  assert.equal(await old.erase(), false);
  assert.equal(s().profile.name, '同名');
  assert.equal(s().profile.avatarId, undefined);
  assert.equal(s().draft.profile.name, '待确认');
  assert.deepEqual(s().draft.profile.restrictions, []);
});

test('同意前不写示例或新增档案，重开新增草稿后取消还原原人的改档草稿', async () => {
  const { map, open } = device();
  const s = await open();
  s().patch({ hidden: ['sample'] });
  assert.equal(map.size, 0);
  const id = await add(s, '甲');
  const edit = draftFor(profile('还在改'), 3);
  s().patch({ draft: edit, paused: true });
  await s().retry();
  const before = new Map(map);
  assert.equal(await s().beginMember(), true);
  assert.equal(s().sessionKey, 1);
  assert.equal(s().activeId, null);
  assert.equal(s().profile.name, '');
  assert.equal(s().draft, null);
  assert.deepEqual(s().metrics.entries, {});
  assert.deepEqual(s().food.log, {});
  assert.equal(s().paused, false);
  assert.equal(await s().cancelMember(), true);
  assert.deepEqual(map, before);
  assert.equal(s().sessionKey, 2);
  assert.equal(s().activeId, id);
  await s().beginMember();
  const next = draftFor(profile('乙'), 2);
  s().patch({ draft: next });
  await s().retry();
  const t = await open();
  assert.ok(t().demo && t().adding);
  assert.deepEqual(t().members, [{ id, name: '甲' }]);
  assert.deepEqual(t().draft, next);
  assert.equal(await t().erase(), false);
  assert.equal(await t().cancelMember(), true);
  assert.equal(t().activeId, id);
  assert.equal(t().paused, true);
  assert.deepEqual(t().draft, edit);
  assert.deepEqual(map, before);
});

test('同名、空名、改名、分月记录、风险与暂停隔离，删除默认和最后成员后不会复活', async () => {
  const { map, open } = device();
  map.set('unrelated', 'ok');
  let s = await open();
  const a = await add(s, '__proto__');
  const habits = { '2026-02-01': { 饮水: true }, '2026-03-01': { 睡眠: true } };
  s().patch({ habits, paused: true, risk: 'injury', hidden: ['x'] });
  const oldScreen = s();
  const b = await add(s, '__proto__');
  assert.notEqual(a, b);
  assert.equal(s().members.length, 2);
  assert.equal(
    [...map.keys()].some((k) => k.includes('__proto__')),
    false,
  );
  oldScreen.patch({ risk: 'urgent' });
  oldScreen.activate(profile('串档'));
  assert.equal(await oldScreen.erase(), false);
  assert.equal(s().blocked, false);
  assert.deepEqual(personalData(s()).habits, {});
  assert.deepEqual(s().hidden, []);
  const key = s().sessionKey;
  s().activate(profile(''));
  assert.equal(s().sessionKey, key);
  assert.equal(await s().switchMember(a), true);
  assert.equal(s().sessionKey, key + 1);
  assert.ok(s().blocked && s().paused);
  assert.deepEqual(s().habits, habits);
  s = await open();
  assert.equal(s().activeId, a);
  assert.deepEqual(s().members, [
    { id: a, name: '__proto__' },
    { id: b, name: '' },
  ]);
  assert.equal(await s().erase(), true);
  assert.equal(s().activeId, b);
  assert.equal(s().blocked, false);
  assert.equal(s().paused, false);
  assert.equal(
    [...map.keys()].some((k) => k.startsWith(first)),
    false,
  );
  s = await open();
  assert.deepEqual(s().members, [{ id: b, name: '' }]);
  const c = await add(s, '新成员');
  assert.notEqual(c, a);
  assert.equal(await s().erase(), true);
  assert.equal(s().activeId, b);
  assert.equal(await s().erase(), true);
  assert.ok(s().demo && !s().adding);
  assert.deepEqual(s().members, []);
  assert.deepEqual([...map], [['unrelated', 'ok']]);
  assert.equal((await open())().activeId, null);
});

test('首次完成写入失败保留草稿，拒绝带错切换，重试保留 ID 和名称', async () => {
  const { storage, open, map } = device();
  const s = await open();
  const p = profile('首人');
  s().patch({ draft: draftFor(p) });
  const put = storage.setItem;
  storage.setItem = async (k, v) => {
    if (k === first && !JSON.parse(v).draft) throw Error('quota');
    await put(k, v);
  };
  assert.equal(await s().activate(p), true);
  const id = s().activeId;
  assert.equal(await s().beginMember(), false);
  assert.equal(s().unsaved, true);
  assert.equal(JSON.parse(map.get(first)).draft.profile.name, p.name);
  assert.equal(await s().erase(), false);
  storage.setItem = put;
  await s().retry();
  assert.equal(s().unsaved, false);
  const t = await open();
  assert.deepEqual(t().members, [{ id, name: p.name }]);
  assert.equal(t().draft, null);
});

test('在途写入先完成，连点和旧回调无效，切换或删除写入失败留在原成员', async () => {
  const { storage, open, map } = device();
  const s = await open();
  const a = await add(s, '甲');
  const b = await add(s, '乙');
  let resume;
  const gate = new Promise((resolve) => {
    resume = resolve;
  });
  const put = storage.setItem;
  storage.setItem = async (k, v) => {
    if (k === first) throw Error('quota');
    await gate;
    await put(k, v);
  };
  s().patch({ hidden: ['保存中'] });
  const change = s().switchMember(a);
  assert.equal(s().switching, true);
  assert.equal(await s().erase(), false);
  s().patch({ hidden: ['丢弃'] });
  resume();
  assert.equal(await change, false);
  assert.deepEqual(JSON.parse(map.get(headFor(b))).data.hidden, ['保存中']);
  assert.equal(s().activeId, b);
  assert.equal((await open())().activeId, b);
  storage.setItem = put;
  const remove = storage.multiRemove;
  storage.multiRemove = async () => {
    throw Error('busy');
  };
  assert.equal(await s().erase(), false);
  assert.equal(s().activeId, b);
  storage.multiRemove = remove;
  assert.equal(await s().erase(), true);
  assert.equal(s().activeId, a);
});

test('跨页换人、删除后旧写者无法改写、新增、删除或重试复活', async () => {
  const { map, open } = device();
  const s = await open();
  const a = await add(s, '甲');
  const t = await open();
  await add(s, '乙');
  const snapshot = new Map(map);
  assert.equal(await t().erase(), false);
  assert.equal(await t().beginMember(), false);
  t().patch({ hidden: ['旧页'] });
  await t().retry();
  assert.ok(t().unsaved);
  assert.deepEqual(map, snapshot);
  const beforeDelete = await open();
  assert.equal(await s().erase(), true);
  const after = new Map(map);
  beforeDelete().patch({ paused: true });
  await beforeDelete().retry();
  await beforeDelete().retry();
  assert.equal(beforeDelete().unsaved, true);
  assert.deepEqual(map, after);
  assert.equal((await open())().activeId, a);
});

test('同一成员的停练与排队打卡按两种顺序写入，重开保留组数和全部习惯', async () => {
  for (const stopFirst of [true, false]) {
    const { open, map } = device();
    const a = await open();
    await add(a, '甲');
    const original = map.get(first);
    const id = await add(a, '乙');
    const { profile: p, training } = a();
    const date = p.start;
    a().patch({ training: recordSet(p, training, date, 8, 0) });
    await a().retry();
    const b = await open();
    if (stopFirst) a().stop('urgent');
    b().patch({ habits: { [date]: { 饮水: true } } });
    if (!stopFirst) a().stop('urgent');
    b().patch({ habits: { [date]: { 饮水: true, 睡眠: true } } });
    await Promise.all([a().retry(), b().retry()]);
    assert.ok(!a().unsaved && !b().unsaved);
    const saved = (await open())();
    assert.equal(saved.activeId, id);
    assert.equal(saved.blocked, true);
    assert.equal(saved.risk, 'urgent');
    assert.equal(saved.training.logs[date].status, 'stopped');
    assert.equal(saved.training.logs[date].sets.length, 1);
    assert.deepEqual(saved.habits[date], { 饮水: true, 睡眠: true });
    assert.equal(map.get(first), original);
    for (const key of Object.values(JSON.parse(map.get(headFor(id))).parts).flat()) assert.ok(map.has(key));
  }
});

test('停练按另一页刚保存的最新训练记录执行，不能跳过新记的组', async () => {
  const { open } = device();
  const a = await open();
  await add(a, '甲');
  const b = await open();
  const { profile: p, training } = a();
  a().patch({ training: recordSet(p, training, p.start, 8, 0) });
  await a().retry();
  b().stop('urgent');
  await b().retry();
  const saved = (await open())();
  assert.equal(b().unsaved, false);
  assert.equal(saved.risk, 'urgent');
  assert.equal(saved.training.logs[p.start].status, 'stopped');
  assert.equal(saved.training.logs[p.start].sets.length, 1);
});

test('冲突的两次改名拒绝覆盖，不能重试到删除后重建的同名成员', async () => {
  const { open } = device();
  const a = await open();
  await add(a, '甲');
  const b = await open();
  a().patch({ profile: profile('新版') });
  b().patch({ profile: profile('旧页') });
  await Promise.all([a().retry(), b().retry()]);
  await b().retry();
  assert.equal(b().unsaved, true);
  assert.equal((await open())().profile.name, '新版');
  const stale = await open();
  assert.equal(await a().erase(), true);
  await add(a, '新版');
  stale().stop('urgent');
  await stale().retry();
  assert.equal(stale().unsaved, true);
  assert.equal((await open())().risk, null);
});

function restriction(get, area, level) {
  const { metrics, profile } = get();
  const result = updateRecovery(metrics, profile.restrictions, area, level, '受限', profile.start);
  return { metrics: result.metrics, profile: { ...profile, restrictions: result.restrictions } };
}

test('重度限制与停练在同一笔写入中失败，重试合入另一页新增的组并同步未完成的改档', async () => {
  const { open, storage, map } = device();
  const a = await open();
  await add(a, '甲');
  a().patch({ draft: draftFor(profile('修改中的称呼'), 3) });
  await a().retry();
  const b = await open();
  const { profile: p, training } = a();
  a().patch({ training: recordSet(p, training, p.start, 8, 0) });
  await a().retry();
  const before = new Map(map);
  const write = storage.setItem;
  let attempts = 0;
  storage.setItem = async (key, value) => {
    if (key === first && ++attempts === 1) throw Error('quota');
    return write(key, value);
  };
  b().stop('injury', restriction(b, '膝', '重度'));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(b().unsaved, true);
  assert.equal(attempts, 1);
  assert.deepEqual(map, before);
  await b().retry();
  assert.equal(b().unsaved, false);
  const saved = (await open())();
  assert.equal(saved.draft.profile.name, '修改中的称呼');
  assert.deepEqual(saved.draft.profile.restrictions, ['膝']);
  assert.deepEqual(saved.profile.restrictions, ['膝']);
  assert.equal(saved.metrics.recovery.膝.severity, '重度');
  assert.equal(saved.training.logs[p.start].sets.length, 1);
  assert.equal(saved.training.logs[p.start].status, 'stopped');
  assert.equal(saved.risk, 'injury');
});

test('两页分别更新肩和膝，剧烈膝痛详情与其他限制同时保留且不能覆盖已有紧急停练', async () => {
  const { open } = device();
  const a = await open();
  await add(a, '甲');
  const { profile: p, training } = a();
  const progress = recordSet(p, training, p.start, 8, 0);
  a().patch({ training: stopTraining(p, progress, p.start) });
  await a().retry();
  const b = await open();
  a().stop('urgent', restriction(a, '肩', '轻度'));
  await a().retry();
  const pain = { area: '膝', level: '剧烈' };
  b().stop('injury', {
    ...restriction(b, '膝', '重度'),
    training: stopTraining(p, b().training, p.start, pain),
  });
  await b().retry();
  assert.equal(b().unsaved, false);
  const saved = (await open())();
  assert.equal(saved.risk, 'urgent');
  assert.equal(saved.metrics.recovery.肩.severity, '轻度');
  assert.equal(saved.metrics.recovery.膝.severity, '重度');
  assert.deepEqual(saved.training.logs[p.start].pain, pain);
  assert.equal(saved.training.logs[p.start].status, 'stopped');
});

test('暂停和重新启用都会中止旧队列，旧回调、重试和过期打卡不能越过暂停', async () => {
  const { open, map } = device();
  const a = await open();
  await add(a, '甲');
  const b = await open();
  const missedBoth = await open();
  const prior = b();
  const habits = { [a().profile.start]: { 饮水: true } };
  a().patch({ paused: true });
  await a().retry();
  const paused = new Map(map);
  b().patch({ habits });
  b().patch({ hidden: ['旧页排队'] });
  await b().retry();
  assert.equal(b().paused, true);
  b().patch({ habits });
  b().activate(profile('不可覆盖'));
  await b().retry();
  assert.deepEqual(map, paused);
  b().patch({ paused: false });
  await b().retry();
  const resumed = new Map(map);
  prior.patch({ habits });
  missedBoth().patch({ habits });
  await Promise.all([b().retry(), missedBoth().retry()]);
  assert.deepEqual(map, resumed);
  const current = (await open())();
  assert.equal(current.paused, false);
  assert.equal(current.profile.name, '甲');
  assert.deepEqual(current.habits, {});
  assert.deepEqual(current.hidden, []);
});

const original = '{"age":"28", "height":"173","extra":"原件"}';

function assertPublished(map, head, name) {
  const record = JSON.parse(map.get(head));
  assert.equal(record.data.profile.name, name);
  const parts = Object.values(record.parts).flat();
  assert.ok(parts.length);
  for (const key of parts) assert.ok(map.get(key), key);
  return parts;
}

for (const fault of ['拒写', '丢应答', '拒写后读回失败', '丢应答后读回失败']) {
  test('A1 返修 • 首人迁移' + fault + '，保留有效分片并可重试', async () => {
    const { map, storage, open } = device();
    map.set(legacyKey, original);
    map.set('untouched', '保留');
    const s = await open();
    s().patch({ draft: s().draft });
    await s().flushDraft();
    const before = new Map(map);
    const put = storage.setItem,
      get = storage.getItem;
    const applied = fault.startsWith('丢应答');
    const offline = fault.endsWith('读回失败');
    let blocked = false;
    storage.getItem = async (key) => {
      if (blocked) throw Error('offline');
      return get(key);
    };
    storage.setItem = async (key, value) => {
      if (key !== first) return put(key, value);
      if (applied) await put(key, value);
      blocked = offline;
      throw Error('lost');
    };
    await s().activate(profile('甲'));
    await s().flushDraft();
    if (applied) assertPublished(map, first, '甲');
    else assert.equal(map.get(first), before.get(first));
    assert.equal(s().unsaved, offline || !applied);
    if (s().unsaved) {
      assert.equal(map.get(legacyKey), original);
      const faulted = new Map(map);
      for (let n = 0; n < 2; n++) {
        await s().retry();
        assert.ok(s().unsaved);
        assert.deepEqual(map, faulted);
      }
    }
    blocked = false;
    storage.setItem = put;
    await s().retry();
    assert.equal(s().unsaved, false);
    const parts = assertPublished(map, first, '甲');
    assert.deepEqual(new Set(map.keys()), new Set(['untouched', first, ...parts]));
    assert.equal(map.get('untouched'), '保留');
    const reopened = await open();
    assert.equal(reopened().profile.name, '甲');
    assert.deepEqual(reopened().metrics.entries, s().metrics.entries);
  });
}

test('A1 返修 • 迁移结果不明时，重开读回、删除、重建后旧页重试不能误清或复活', async () => {
  const { map, storage, open } = device();
  map.set(legacyKey, original);
  const s = await open();
  s().patch({ draft: s().draft });
  await s().flushDraft();
  const put = storage.setItem,
    get = storage.getItem;
  storage.setItem = async (key, value) => {
    await put(key, value);
    if (key === first) {
      storage.getItem = async () => {
        throw Error('offline');
      };
      throw Error('lost');
    }
  };
  await s().activate(profile('甲'));
  await s().flushDraft();
  assert.ok(s().unsaved);
  assertPublished(map, first, '甲');
  assert.equal(map.get(legacyKey), original);
  storage.getItem = get;
  storage.setItem = put;
  const fresh = await open();
  assert.equal(fresh().profile.name, '甲');
  assert.ok(await fresh().erase());
  assert.equal(map.size, 0);
  await add(fresh, '新成员');
  const kept = new Map(map);
  await s().retry();
  assert.ok(s().unsaved);
  assert.deepEqual(map, kept);
});

test('A1 返修 • 迁移已发布但清理旧副本反复失败，保留重试且不会损坏新档案', async () => {
  const { map, storage, open } = device();
  map.set(legacyKey, original);
  const s = await open();
  s().patch({ draft: s().draft });
  await s().flushDraft();
  const remove = storage.multiRemove;
  storage.multiRemove = async (keys) => {
    if (keys.includes(legacyKey)) throw Error('busy');
    await remove(keys);
  };
  await s().activate(profile('甲'));
  await s().flushDraft();
  for (let i = 0; i < 3; i++) {
    assert.ok(s().unsaved);
    assert.equal(map.get(legacyKey), original);
    assertPublished(map, first, '甲');
    await s().retry();
  }
  storage.multiRemove = remove;
  await s().retry();
  assert.equal(s().unsaved, false);
  assert.equal(map.has(legacyKey), false);
  assert.deepEqual((await open())().metrics.entries, s().metrics.entries);
});

test('A1 返修 • 正式头连续拒删不丢分片，原页再删只清甲，重开可读乙，最后一人可删', async () => {
  const { map, storage, open } = device();
  map.set(legacyKey, original);
  map.set('untouched', '保留');
  const s = await open();
  const a = await add(s, '甲');
  const b = await add(s, '乙');
  assert.ok(await s().switchMember(a));
  const before = new Map(map);
  const remove = storage.multiRemove;
  let refused = 0;
  storage.multiRemove = async (keys) => {
    await remove(keys.filter((key) => key !== first));
    if (keys.includes(first)) {
      refused++;
      throw Error('busy');
    }
  };
  for (let n = 1; n <= 3; n++) {
    assert.equal(await s().erase(), false);
    assert.deepEqual(map, before);
    assert.equal(refused, 2 * n);
    const t = await open();
    assert.equal(t().activeId, a);
    assert.deepEqual(t().metrics.entries, s().metrics.entries);
    assert.deepEqual(t().members, s().members);
  }
  storage.multiRemove = remove;
  const stale = await open();
  assert.ok(await s().erase());
  assert.equal(s().activeId, b);
  assert.deepEqual(map, new Map([...before].filter(([k]) => !k.startsWith(first))));
  const t = await open();
  assert.equal(t().activeId, b);
  assert.ok(await t().erase());
  stale().editDraftText('name', '过期');
  await stale().flushDraft();
  await stale().retry();
  assert.ok(stale().unsaved);
  assert.deepEqual([...map], [['untouched', '保留']]);
  assert.deepEqual((await open())().members, []);
});

for (const mode of ['分片部分失败', '头删除后读回失败', '分片清完丢应答']) {
  test('A1 返修 • ' + mode + '只补删甲的原分片，乙仍可重开', async () => {
    const { map, storage, open } = device();
    const s = await open();
    const a = await add(s, '甲');
    s().patch({ habits: { '2026-11-01': { 饮水: true } } });
    await s().flushDraft();
    const b = await add(s, '乙');
    assert.ok(await s().switchMember(a));
    const before = new Map(map);
    const parts = assertPublished(map, first, '甲');
    assert.ok(parts.length >= 2);
    const kept = new Map([...before].filter(([k]) => !k.startsWith(first)));
    const remove = storage.multiRemove,
      get = storage.getItem;
    storage.multiRemove = async (keys) => {
      if (keys.includes(first)) {
        await remove(keys);
        if (mode === '头删除后读回失败') {
          storage.getItem = async () => {
            throw Error('offline');
          };
          throw Error('lost');
        }
        return;
      }
      if (keys.length === 1 && ['@body:confirmed:default', '@body:removal:default'].includes(keys[0])) {
        // The two non-data receipts may only be retired after all shards.
        assert.ok(parts.every((key) => !map.has(key)));
        await remove(keys);
        throw Error('lost');
      }
      assert.ok(keys.every((k) => parts.includes(k)));
      await remove(keys.filter((k) => mode === '分片清完丢应答' || k !== parts[0]));
      throw Error('partial');
    };
    assert.equal(await s().erase(), mode === '分片清完丢应答');
    assert.equal(map.has(first), false);
    storage.getItem = get;
    assert.equal((await open())().activeId, b);
    if (mode !== '分片清完丢应答') {
      assert.ok(s().removalUnconfirmed);
      assert.ok(map.has(parts[0]));
      if (mode === '分片部分失败') assert.equal(await s().erase(), false);
      storage.multiRemove = remove;
      assert.ok(await s().erase());
    }
    assert.equal(s().activeId, b);
    assert.deepEqual(map, kept);
  });
}

test('A1 返修 • 清理未确认时重建同键成员，原页再删和排队保存都不得影响新档案', async () => {
  const { map, storage, open } = device();
  const s = await open();
  await add(s, '甲');
  const stale = await open();
  const remove = storage.multiRemove;
  storage.multiRemove = async (keys) => {
    if (keys.includes(first)) return remove(keys);
    throw Error('offline');
  };
  assert.equal(await s().erase(), false);
  assert.equal(map.has(first), false);
  storage.multiRemove = remove;
  const fresh = await open();
  assert.equal(fresh().activeId, null);
  await add(fresh, '甲');
  const before = new Map(map);
  assert.equal(await s().erase(), false);
  stale().editDraftText('name', '旧页');
  stale().editDraftText('name', '旧队列');
  await stale().flushDraft();
  await stale().retry();
  assert.ok(stale().unsaved);
  assert.deepEqual(map, before);
  assert.ok(await fresh().erase());
  assert.equal(map.size, 0);
});

const receipt = '@body:removal:default';
const proof = '@body:confirmed:default';

const replacing = '@body:replacing:default';
const replacementProof = '@body:confirmed:replacing:default';
const part = (map, kind) =>
  Object.entries(JSON.parse(map.get(first)).parts).find(([name]) => name.startsWith(kind + ':'))[1][0];
function changeWeight(s, weight) {
  const day = s().profile.start;
  s().patch({
    metrics: { ...s().metrics, entries: { [day]: { weight } } },
    profile: { ...s().profile, weight },
  });
  return s().flushDraft();
}

test('A1 替换 • 两种分片仅清一片，重开再中断，旧片未清不能丢失索引或凭据', async () => {
  const { map, storage, open } = device();
  const s = await open();
  await add(s, '虚构甲');
  const day = s().profile.start;
  s().patch({ habits: { [day]: { 饮水: true } } });
  await s().flushDraft();
  const weight = part(map, 'measurements');
  const habit = part(map, 'habits');
  const before = new Map(map);
  const remove = storage.multiRemove;
  // A partially applied batch can even resolve successfully.
  storage.multiRemove = (keys) => remove(keys.filter((k) => k !== habit));
  s().patch({ habits: {}, metrics: { ...s().metrics, entries: { [day]: { weight: 68.5 } } } });
  await s().flushDraft();
  assert.ok(s().unsaved);
  const current = part(map, 'measurements');
  assert.notEqual(weight, current);
  assert.deepEqual(JSON.parse(map.get(current)), { [day]: { weight: 68.5 } });
  assert.equal(map.has(weight), false);
  assert.equal(map.get(habit), before.get(habit));
  const pending = new Map(map);
  assert.equal(map.get(replacing), map.get(replacementProof));
  const suffix = (key) => key.slice((first + ':part:').length);
  assert.deepEqual(JSON.parse(map.get(replacing)), [
    'default',
    JSON.parse(before.get(first)).revision,
    JSON.parse(map.get(first)).revision,
    suffix(weight),
    suffix(habit),
  ]);
  const fresh = await open();
  assert.equal(fresh().metrics.entries[day].weight, 68.5);
  assert.deepEqual(fresh().habits, {});
  assert.equal(await fresh().erase(), false);
  assert.deepEqual(map, pending);
  storage.multiRemove = remove;
  assert.ok(await fresh().erase());
  assert.equal(map.size, 0);
  assert.equal((await open())().activeId, null);
});

for (const fault of ['拒写', '静默拒写', '丢应答', '丢应答后读回失败', '拒写后读回失败']) {
  test('A1 替换 • 正式更新' + fault + '，按实际发布的头恢复，保留未确认暂存', async () => {
    const { storage, map, open } = device();
    const s = await open();
    await add(s, '甲');
    const old = part(map, 'measurements');
    const before = new Map(map);
    const { setItem, getItem } = storage;
    const applied = fault.startsWith('丢应答');
    const offline = fault.endsWith('读回失败');
    let staged;
    storage.setItem = async (key, value) => {
      if (key !== first) return setItem(key, value);
      staged = Object.values(JSON.parse(value).parts).flat()[0];
      if (applied) await setItem(key, value);
      if (offline)
        storage.getItem = async () => {
          throw Error('offline');
        };
      if (fault !== '静默拒写') throw Error('lost');
    };
    await changeWeight(s, 68.5);
    assert.ok(staged && staged !== old);
    assert.equal(s().unsaved, offline || !applied);
    assert.equal(part(map, 'measurements'), applied ? staged : old);
    if (offline) {
      assert.ok(map.has(old) && map.has(staged));
      assert.ok(map.has(replacing));
      assert.equal(map.get(replacing), map.get(replacementProof));
    } else if (!applied) assert.deepEqual(map, before);
    Object.assign(storage, { setItem, getItem });
    const reopened = await open();
    const day = reopened().profile.start;
    assert.equal(reopened().metrics.entries[day].weight, applied ? 68.5 : 60);
    const kept = new Map();
    if (offline && !applied) {
      assert.deepEqual(JSON.parse(map.get(staged)), { [day]: { weight: 68.5 } });
      kept.set(staged, map.get(staged));
    }
    assert.deepEqual(new Set(map.keys()), new Set([first, applied ? staged : old, ...kept.keys()]));
    assert.ok(await reopened().erase());
    assert.deepEqual(map, kept);
    assert.equal((await open())().activeId, null);
    assert.deepEqual(map, kept);
  });
}

test('A1 替换 • 暂存缺片或清理凭据仅写入部分时保留原记录，不发布，不留下清理权限', async () => {
  for (const skip of ['shard', replacing, replacementProof]) {
    const { storage, map, open } = device();
    const s = await open();
    await add(s, '甲');
    const before = new Map(map);
    const write = storage.multiSet;
    storage.multiSet = (pairs) =>
      write(pairs.filter(([key]) => (skip === 'shard' ? !key.includes(':part:') : key !== skip)));
    await changeWeight(s, 68.5);
    assert.ok(s().unsaved);
    storage.multiSet = write;
    const fresh = await open();
    assert.equal(fresh().profile.weight, 60);
    assert.deepEqual(map, before);
    assert.ok(await fresh().erase());
    assert.equal(map.size, 0);
  }
});

test('A1 替换 • 伪造、清单丢失、旧版本、本人或另一人仍在引用时，原始值均保留', async () => {
  const { map, storage, open } = device();
  const s = await open();
  const a = await add(s, '甲');
  const other = headFor(await add(s, '乙'));
  assert.ok(await s().switchMember(a));
  const old = part(map, 'measurements');
  const staged = first + ':part:1-staged:0';
  map.set(staged, '另页写入');
  const remove = storage.multiRemove;
  storage.multiRemove = (keys) => remove(keys.filter((k) => k !== old));
  await changeWeight(s, 68.5);
  assert.ok(s().unsaved);
  storage.multiRemove = remove;
  const pending = new Map(map);
  const permit = JSON.parse(map.get(replacing));
  for (const change of [
    () => map.delete(replacementProof),
    () => map.delete(replacing),
    () => map.set(replacing, JSON.stringify([...permit.slice(0, 3), '1-staged:0'])),
    () => map.set(first, JSON.stringify({ ...JSON.parse(map.get(first)), revision: '1-recreated' })),
    () => {
      const header = JSON.parse(map.get(first));
      header.parts[Object.keys(header.parts)[0]] = [old];
      map.set(first, JSON.stringify(header));
    },
    () => {
      const sibling = JSON.parse(map.get(other));
      sibling.parts.custom = [old];
      map.set(other, JSON.stringify(sibling));
    },
  ]) {
    map.clear();
    for (const [key, value] of pending) map.set(key, value);
    change();
    const before = new Map(map);
    const fresh = await open();
    assert.deepEqual(map, before);
    assert.equal(await fresh().erase(), false);
    assert.deepEqual(map, before);
  }
});

test('A1 替换 • 多轮保存、另页接续、删除最后一条和旧页重试，不删并发暂存或重建成员', async () => {
  const { map, storage, open } = device();
  const s = await open();
  await add(s, '甲');
  const stale = await open();
  const keep = new Map([
    [first + ':part:1-staged:0', '其他写者'],
    [first + ':part:1-old:7', '未知旧片'],
  ]);
  for (const [k, v] of keep) map.set(k, v);
  const old = part(map, 'measurements');
  const remove = storage.multiRemove;
  storage.multiRemove = async (keys) => {
    if (keys.includes(old)) throw Error('busy');
    await remove(keys);
  };
  await changeWeight(s, 68.5);
  assert.ok(s().unsaved);
  const pending = new Map(map);
  stale().patch({ habits: { [stale().profile.start]: { 饮水: true } } });
  await stale().flushDraft();
  assert.ok(stale().unsaved);
  assert.deepEqual(map, pending);
  storage.multiRemove = remove;
  await stale().retry();
  assert.equal(stale().unsaved, false);
  assert.equal(map.has(old), false);
  const habit = part(map, 'habits');
  keep.set(habit, map.get(habit));
  for (const weight of [69, 70, 68.5]) {
    await changeWeight(stale, weight);
    const current = part(map, 'measurements');
    assert.deepEqual(JSON.parse(map.get(current)), { [stale().profile.start]: { weight } });
    assert.deepEqual(new Set(map.keys()), new Set([...keep.keys(), current, first]));
  }
  const last = part(map, 'measurements');
  storage.multiRemove = (keys) => remove(keys.filter((k) => k !== last));
  stale().patch({ metrics: { ...stale().metrics, entries: {} } });
  await stale().flushDraft();
  assert.ok(stale().unsaved);
  storage.multiRemove = remove;
  const fresh = await open();
  assert.deepEqual(fresh().metrics.entries, {});
  assert.deepEqual(map, new Map([...keep, [first, map.get(first)]]));
  assert.ok(await fresh().erase());
  keep.delete(habit);
  assert.deepEqual(map, keep);
  await add(fresh, '重建甲');
  const rebuilt = new Map(map);
  for (const writer of [stale, s]) {
    await writer().retry();
    assert.ok(writer().unsaved);
    assert.equal(await writer().erase(), false);
    assert.deepEqual(map, rebuilt);
  }
});

test('A1 中断 • 持续部分失败保留凭据，重开只补删原索引分片，保留同名前缀的暂存和家人', async () => {
  const { map, storage, open } = device();
  const s = await open();
  const a = await add(s, '甲');
  s().patch({ habits: { '2026-11-01': { 饮水: true } } });
  await s().flushDraft();
  const b = await add(s, '乙');
  assert.ok(await s().switchMember(a));
  const parts = assertPublished(map, first, '甲');
  assert.ok(parts.length > 1);
  map.set(first + ':part:1-abc:0', '同前缀的过期暂存');
  map.set(headFor(b) + ':part:1-def:0', '家人的暂存');
  map.set('保留', '其他');
  const kept = new Map([...map].filter(([k]) => k !== first && !parts.includes(k)));
  const remove = storage.multiRemove;
  let attempts = 0;
  storage.multiRemove = async (keys) => {
    await remove(keys.filter((k) => k !== parts[0]));
    if (keys.includes(parts[0])) {
      attempts++;
      throw Error('busy');
    }
  };
  assert.equal(await s().erase(), false);
  assert.ok(s().removalUnconfirmed);
  const interrupted = new Map(map);
  assert.equal(map.get(proof), map.get(receipt));
  assert.deepEqual(
    JSON.parse(map.get(receipt)).slice(2),
    parts.map((k) => k.slice((first + ':part:').length)),
  );
  assert.equal(map.has(first), false);
  assert.ok(map.has(parts[0]));
  assert.ok(parts.slice(1).every((k) => !map.has(k)));
  for (let i = 0; i < 2; i++) {
    assert.equal((await open())().activeId, b);
    assert.deepEqual(map, interrupted);
  }
  assert.equal(attempts, 6);
  storage.multiRemove = remove;
  assert.equal((await open())().activeId, b);
  assert.deepEqual(map, kept);
  assert.ok(await s().erase());
  assert.deepEqual(map, kept);
});

test('A1 中断 • 列键遗漏不能误报已清，未完成前不可直接复用首人 ID', async () => {
  const { map, storage, open } = device();
  const s = await open();
  const a = await add(s, '甲');
  await add(s, '乙');
  assert.ok(await s().switchMember(a));
  const [part] = assertPublished(map, first, '甲');
  const { getAllKeys, multiRemove } = storage;
  storage.multiRemove = (keys) => multiRemove(keys.filter((k) => k !== part));
  storage.getAllKeys = async () => (await getAllKeys()).filter((k) => k !== part);
  assert.equal(await s().erase(), false);
  assert.ok(s().removalUnconfirmed);
  const fresh = await open();
  assert.equal(fresh().profile.name, '乙');
  assert.ok(await fresh().erase());
  assert.equal((await open())().failed, true);
  await fresh().activate(profile('丙'));
  await fresh().retry();
  assert.ok(fresh().unsaved);
  assert.deepEqual(new Set(map.keys()), new Set([part, receipt, proof]));
  Object.assign(storage, { getAllKeys, multiRemove });
  await fresh().retry();
  assert.equal(fresh().unsaved, false);
  const current = assertPublished(map, first, '丙');
  assert.deepEqual(new Set(map.keys()), new Set([first, ...current]));
  assert.ok(!map.has(part));
  const before = new Map(map);
  assert.equal(await s().erase(), false);
  assert.deepEqual(map, before);
  assert.equal((await open())().profile.name, '丙');
});

test('A1 中断 • 凭据未写全、头仍存在或删除应答丢失，重开只核销已完成的步骤', async () => {
  for (const fault of ['拒写凭据', '确认写完丢应答', '拒删头且读回失败', '清完分片后中断']) {
    const { storage, open, map } = device();
    const s = await open();
    await add(s, '甲');
    const before = new Map(map);
    const { setItem, getItem, multiRemove } = storage;
    storage.setItem = async (key, value) => {
      if (key === proof && fault === '拒写凭据') throw Error('quota');
      await setItem(key, value);
      if (key === proof && fault === '确认写完丢应答') throw Error('lost');
    };
    storage.multiRemove = async (keys) => {
      if (fault === '清完分片后中断' && keys.includes(receipt)) throw Error('busy');
      if (fault === '拒删头且读回失败' && keys.includes(first)) {
        storage.getItem = async () => {
          throw Error('offline');
        };
        throw Error('busy');
      }
      await multiRemove(keys);
    };
    assert.equal(await s().erase(), false);
    Object.assign(storage, { setItem, getItem, multiRemove });
    const fresh = await open();
    if (fault === '清完分片后中断') {
      assert.ok(s().removalUnconfirmed);
      assert.equal(fresh().activeId, null);
      assert.equal(map.size, 0);
    } else {
      assert.equal(fresh().activeId, 'default');
      assert.deepEqual(map, before);
      assert.ok(await fresh().erase());
      assert.equal(map.size, 0);
    }
  }
});

test('A1 中断 • 伪造、越界、复用旧凭据或另有引用，均不授权清分片', async () => {
  const { map, storage, open } = device();
  const s = await open();
  const a = await add(s, '甲');
  const b = await add(s, '乙');
  assert.ok(await s().switchMember(a));
  const [part] = assertPublished(map, first, '甲');
  const header = JSON.parse(map.get(first));
  const remove = storage.multiRemove;
  storage.multiRemove = (keys) => remove(keys.filter((key) => key !== part));
  assert.equal(await s().erase(), false);
  storage.multiRemove = remove;
  const detached = new Map(map);
  const other = headFor(b);
  const staged = first + ':part:1-staged:0';
  const permit = JSON.parse(map.get(receipt));
  for (const alter of [
    () => map.set(receipt, '{'),
    () => map.delete(proof),
    () => map.set(receipt, JSON.stringify([...permit, '1-staged:0'])),
    () => map.set(receipt, JSON.stringify(['default', permit[1], '1-staged:0'])),
    () => {
      const invalid = JSON.stringify([...permit, other, oldKey, legacyKey]);
      map.set(proof, invalid);
      map.set(receipt, invalid);
    },
    () => map.set(first, JSON.stringify({ ...header, revision: '2-new' })),
    () => {
      const member = JSON.parse(map.get(other));
      member.parts.custom = [part];
      map.set(other, JSON.stringify(member));
    },
  ]) {
    map.clear();
    for (const [key, value] of detached) map.set(key, value);
    map.set(staged, '别的写入');
    alter();
    const before = new Map(map);
    await open();
    assert.deepEqual(map, before);
  }
});

test('A1 • 旧档回填不等于落盘草稿，未同意、保存失败和删除失败均保留原件', async () => {
  const { map, storage, open } = device();
  map.set(legacyKey, original);
  const s = await open();
  const family = createFamilyStore(storage);
  await family.open();
  await assert.rejects(family.remove('draft'));
  assert.equal(await s().erase(), false);
  s().editDraftText('age', '45');
  await s().flushDraft();
  assert.equal(s().draft.numbers.age, '28');
  const put = storage.setItem;
  storage.setItem = async () => {
    throw Error('quota');
  };
  s().patch({ draft: s().draft });
  await s().flushDraft();
  assert.ok(s().unsaved);
  assert.equal(await s().erase(), false);
  assert.deepEqual([...map], [[legacyKey, original]]);
  storage.setItem = put;
  await s().retry();
  const before = new Map(map);
  assert.equal(JSON.parse(before.get(first)).draft.numbers.age, '28');
  const remove = storage.multiRemove;
  storage.multiRemove = async () => {
    throw Error('busy');
  };
  assert.equal(await s().erase(), false);
  assert.deepEqual(map, before);
  storage.multiRemove = remove;
  assert.equal(await s().erase(), true);
  assert.deepEqual([...map], [[legacyKey, original]]);
});

test('A1 • 删草稿回到原件，旧回调、另一页的队列和重试均不能覆盖或复活', async () => {
  const { map, open } = device();
  map.set(legacyKey, original);
  const s = await open();
  s().patch({ draft: s().draft });
  s().editDraftText('age', '39');
  await s().flushDraft();
  const other = await open();
  assert.equal(other().draft.numbers.age, '39');
  const stale = s();
  const deletion = stale.erase();
  assert.equal(await stale.erase(), false);
  assert.ok(await deletion);
  stale.patch({ draft: stale.draft });
  await stale.flushDraft();
  assert.equal(await stale.erase(), false);
  assert.equal(await other().erase(), false);
  other().patch({ draft: other().draft });
  other().editDraftText('age', '40');
  await other().flushDraft();
  await other().retry();
  assert.ok(other().unsaved);
  for (const get of [s, await open()]) {
    assert.ok(get().ready && get().legacy && get().demo);
    assert.deepEqual(get().members, []);
    assert.equal(get().activeId, null);
    get().editDraftText('age', '42');
    await get().flushDraft();
    assert.equal(get().draft.numbers.age, '28');
    assert.equal(await get().erase(), false);
  }
  assert.deepEqual([...map], [[legacyKey, original]]);
  await add(s, '已核对');
  assert.ok(!map.has(legacyKey));
  assert.ok(await s().erase());
  assert.equal(map.size, 0);
  assert.equal((await open())().draft, null);
});

test('A1 • 纯草稿可删，v2 草稿升级后只删草稿，保留待核原件', async () => {
  for (const v2 of [false, true]) {
    const { map, open } = device();
    const draft = draftFor(profile('草稿'));
    if (v2) {
      map.set(legacyKey, original);
      map.set(oldKey, JSON.stringify({ version: 2, data: null, draft, paused: false }));
    }
    const s = await open();
    if (!v2) s().patch({ draft });
    await s().flushDraft();
    assert.deepEqual(JSON.parse(map.get(first)).draft, draft);
    assert.ok(await s().erase());
    assert.deepEqual([...map], v2 ? [[legacyKey, original]] : []);
    assert.equal((await open())().draft?.numbers.age, v2 ? '28' : undefined);
  }
});

test('A1 • 旧档被替换或无法回填时，不按过期确认删除草稿', async () => {
  const { map, open } = device();
  map.set(legacyKey, original);
  const s = await open();
  s().patch({ draft: s().draft });
  await s().flushDraft();
  map.set(legacyKey, '{"age":"45"}');
  const changed = new Map(map);
  assert.equal(await s().erase(), false);
  assert.deepEqual(map, changed);
  map.set(legacyKey, '{');
  const damaged = new Map(map);
  const t = await open();
  assert.ok(t().ready);
  assert.equal(await t().erase(), false);
  assert.deepEqual(map, damaged);
});

test('A1 • 完成核对后删除首人先清旧副本，部分失败不删索引，重试后只剩家人', async () => {
  const { map, storage, open } = device();
  map.set(legacyKey, original);
  const s = await open();
  const a = await add(s, '首人');
  const b = await add(s, '家人');
  const kept = new Map([...map].filter(([key]) => key.startsWith(headFor(b))));
  assert.ok(await s().switchMember(a));
  const stale = await open();
  const head = map.get(first);
  map.set(oldKey, JSON.stringify({ version: 2, data: personalData(s()), draft: null, paused: false }));
  map.set(legacyKey, original);
  const remove = storage.multiRemove;
  storage.multiRemove = async (keys) => {
    await remove([keys[0]]);
    throw Error('partial');
  };
  assert.equal(await s().erase(), false);
  assert.equal(map.get(first), head);
  assert.equal(s().activeId, a);
  storage.multiRemove = remove;
  assert.ok(await s().erase());
  assert.equal(s().activeId, b);
  stale().editDraftText('name', '过期');
  await stale().flushDraft();
  assert.ok(stale().unsaved);
  assert.deepEqual(map, kept);
  const t = await open();
  assert.deepEqual(t().members, [{ id: b, name: '家人' }]);
  assert.ok(await t().erase());
  assert.equal(map.size, 0);
  assert.equal((await open())().draft, null);
});

test('旧版先核对，v2 与原有 v3 保持修改草稿、首人名称和原键', async () => {
  const { map, storage, open } = device();
  map.set(legacyKey, JSON.stringify({ age: '26', height: '170' }));
  let s = await open();
  assert.equal(s().legacy, true);
  assert.equal(s().draft.numbers.age, '26');
  s().patch({ hidden: ['示例'] });
  assert.deepEqual([...map.keys()], [legacyKey]);
  const id = await add(s, '旧版');
  assert.ok(map.has(first) && !map.has(legacyKey));
  const draft = draftFor(profile('修改'), 3);
  const snapshot = { data: personalData(s()), paused: true, draft };
  map.clear();
  map.set(oldKey, JSON.stringify({ version: 2, ...snapshot }));
  s = await open();
  assert.deepEqual(s().members, [{ id, name: '旧版' }]);
  assert.ok(map.has(first) && !map.has(oldKey));
  assert.deepEqual(s().draft, draft);
  map.clear();
  await createLocalStore(storage).save(snapshot);
  s = await open();
  assert.equal(s().activeId, id);
  assert.equal(s().paused, true);
  assert.equal(await s().beginMember(), true);
  assert.equal(await s().cancelMember(), true);
  assert.deepEqual(s().draft, draft);
  const previous = map.get(first);
  const second = await add(s, '家人');
  // An old v3 profile acquires order 1 on its first ordinary edit.
  assert.equal(JSON.parse(map.get(headFor(second))).member.order, 2);
  assert.equal(map.get(first), previous);
});

test('目标分片损坏时不切换、不误删，当前数据损坏时禁止全局删除', async () => {
  const { map, open } = device();
  const s = await open();
  const a = await add(s, '甲');
  const b = await add(s, '乙');
  map.delete(Object.values(JSON.parse(map.get(first)).parts).flat()[0]);
  const before = new Map(map);
  assert.equal(await s().switchMember(a), false);
  assert.equal(await s().erase(), false);
  assert.deepEqual(map, before);
  map.set(headFor(b), '{');
  const broken = await open();
  assert.equal(broken().failed, true);
  assert.equal(await broken().erase(), false);
  assert.equal(map.has(first), true);
});

test('新增草稿保存失败禁止误退，重试后能续填完成，用独立 ID 导出个人数据', async () => {
  const { storage, open, map } = device();
  const s = await open();
  const a = await add(s, '原成员');
  const before = map.get(first);
  await s().beginMember();
  const write = storage.setItem;
  storage.setItem = async () => {
    throw Error('quota');
  };
  const p = profile('新增');
  s().patch({ draft: draftFor(p, 4) });
  assert.equal(await s().cancelMember(), false);
  assert.ok(s().unsaved && s().adding);
  assert.equal((await open())().activeId, a);
  storage.setItem = write;
  await s().retry();
  const t = await open();
  assert.ok(t().adding);
  assert.equal(t().draft.step, 4);
  t().activate(t().draft.profile);
  const b = t().activeId;
  assert.ok(!t().adding && !t().demo && b !== a);
  assert.equal(t().sessionKey, 0);
  await t().retry();
  assert.equal(map.get(first), before);
  const u = await open();
  assert.equal(u().activeId, b);
  assert.equal(JSON.stringify(personalData(u())).includes('原成员'), false);
  assert.deepEqual(u().members, [
    { id: a, name: '原成员' },
    { id: b, name: '新增' },
  ]);
});

test('删除批次中断只补删本人的剩余键，旧回调不能复活', async () => {
  const { storage, open, map } = device();
  const s = await open();
  const a = await add(s, '保留');
  const before = new Map(map);
  const b = await add(s, '删除');
  const stale = s();
  const remove = storage.multiRemove;
  storage.multiRemove = async (keys) => {
    assert.ok(keys.every((k) => k.startsWith(headFor(b))));
    storage.multiRemove = remove;
    await remove([keys[0]]);
    throw Error('partial');
  };
  assert.equal(await s().erase(), true);
  assert.equal(s().activeId, a);
  stale.patch({ paused: true });
  await stale.retry();
  assert.deepEqual(map, before);
});

test('分片写入期间另一页删除，提交前反查阻止复活', async () => {
  const { storage, open, map } = device();
  const s = await open();
  await add(s, '旧页');
  const t = await open();
  const write = storage.multiSet;
  storage.multiSet = async (pairs) => {
    await write(pairs);
    assert.equal(await t().erase(), true);
  };
  s().patch({ habits: { '2026-11-01': { 饮水: true } } });
  await s().retry();
  assert.equal(s().unsaved, true);
  await s().retry();
  assert.equal(map.size, 0);
});

test('并行首次保存新成员只允许一页发布，另一页重试不能覆盖', async () => {
  const { open, map } = device();
  const a = await open();
  await add(a, '原成员');
  const b = await open();
  await Promise.all([a().beginMember(), b().beginMember()]);
  a().patch({ draft: draftFor(profile('甲')) });
  b().patch({ draft: draftFor(profile('乙')) });
  // The form must not accept input that would be lost on immediate reload
  // while another tab still holds the publication lock.
  assert.ok(!a().ready && !b().ready);
  await Promise.all([a().retry(), b().retry()]);
  assert.ok(a().ready && b().ready);
  const added = [...map.keys()].filter((key) => key.startsWith('@body:member:'));
  assert.deepEqual(
    added.map((key) => JSON.parse(map.get(key)).member.order),
    [2],
  );
  const [lost, won] = a().unsaved ? [a, b] : [b, a];
  assert.ok(lost().unsaved && !won().unsaved);
  const backup = new Map(map);
  await lost().retry();
  assert.ok(lost().unsaved);
  assert.deepEqual(map, backup);
  const reopened = await open();
  assert.ok(reopened().adding);
  assert.deepEqual(reopened().draft, won().draft);
});

test('切换、删除或取消前验证将要打开的成员，损坏时不写入也不丢当前人', async () => {
  for (const damage of [
    (d) => delete d.profile.restrictions,
    (d) => delete d.profile.name,
    (d) => {
      d.profile.allergies = {};
    },
    (d) => delete d.profile.skipped,
    (d) => delete d.metrics.recovery,
    (d) => delete d.training.dismissed,
    (d) => delete d.hidden,
  ]) {
    const { map, open } = device();
    let s = await open();
    const a = await add(s, '甲');
    const b = await add(s, '乙');
    const damaged = JSON.parse(map.get(first));
    damage(damaged.data);
    map.set(first, JSON.stringify(damaged));
    const before = new Map(map);
    s = await open();
    assert.equal(s().activeId, b);
    assert.equal(await s().switchMember(a), false);
    assert.equal(await s().erase(), false);
    assert.deepEqual(map, before);
    assert.equal((await open())().activeId, b);
  }

  const { map, open } = device();
  const s = await open();
  await add(s, '甲');
  await s().beginMember();
  s().patch({ draft: draftFor(profile('待填')) });
  await s().retry();
  const bad = JSON.parse(map.get(first));
  delete bad.data.profile.restrictions;
  map.set(first, JSON.stringify(bad));
  const before = new Map(map);
  const t = await open();
  assert.ok(t().adding);
  assert.equal(await t().cancelMember({ discardUnsaved: true }), false);
  assert.deepEqual(map, before);
  assert.equal((await open())().draft.profile.name, '待填');
});
