const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createBodyStore, defaultProfile, draftFor, personalData } = require('../src/store/body');

const { createLocalStore, firstId, oldKey, headFor, validateMember } = require('../src/store/local');
const { memberRole } = require('../src/store/family');
const { avatarIds, isAvatarId, resolveAvatarId } = require('../src/types');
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

test('静态头像仅允许八个 ID，草稿与正式档案都拒绝路径和伪造值', async () => {
  const s = await device().open();
  await s().activate(profile('甲'));
  const data = personalData(s());
  assert.deepEqual(avatarIds, [
    'mint-01',
    'sky-02',
    'peach-03',
    'lavender-04',
    'sage-05',
    'coral-06',
    'sun-07',
    'aqua-08',
  ]);
  for (const avatarId of avatarIds) {
    const p = { ...data.profile, avatarId };
    assert.equal(resolveAvatarId(avatarId, 'm1'), avatarId);
    validateMember({ data: { ...data, profile: p }, draft: draftFor(p) });
  }
  const fallback = resolveAvatarId(undefined, 'm2');
  assert.ok(isAvatarId(fallback));
  assert.equal(resolveAvatarId(undefined, null), 'mint-01');
  for (const avatarId of [
    null,
    {},
    ['mint-01'],
    1,
    '',
    '__proto__',
    'mint-01 ',
    '/a.png',
    'https://example.org',
    'data:image/png;base64,abc',
    'x'.repeat(9000),
  ]) {
    const p = { ...data.profile, avatarId };
    assert.equal(isAvatarId(avatarId), false);
    assert.equal(resolveAvatarId(avatarId, 'm2'), fallback);
    assert.throws(() => validateMember({ data: { ...data, profile: p } }));
    assert.throws(() => validateMember({ draft: draftFor(p) }));
  }
});

test('旧 v2 和 v3 不含头像，读取不补写默认值', async () => {
  const s = await device().open();
  await s().activate(profile('甲'));
  const snapshot = { data: personalData(s()), draft: draftFor(profile('乙')), paused: false };
  for (const version of [2, 3]) {
    const { storage, map, open } = device();
    if (version === 2) map.set(oldKey, JSON.stringify({ version, ...snapshot }));
    else await createLocalStore(storage).save(snapshot);
    const before = new Map(map);
    const get = await open();
    assert.equal(get().failed, false);
    assert.deepEqual(get().members, [{ id: firstId, name: '甲' }]);
    assert.deepEqual(get().draft, snapshot.draft);
    assert.equal('avatarId' in JSON.parse(map.get(headFor(firstId))).data.profile, false);
    if (version === 3) assert.deepEqual(map, before);
  }
});

test('改头像同步成员展示与导出，首人删除不转让主用户', async () => {
  const { open } = device();
  let s = await open();
  assert.equal(await s().activate({ ...profile('甲'), avatarId: 'sky-02' }), true);
  assert.equal(s().members[0].avatarId, 'sky-02');
  s().patch({ profile: { ...s().profile, avatarId: 'sun-07' } });
  assert.equal(s().members[0].avatarId, 'sun-07');
  assert.equal(personalData(s()).profile.avatarId, 'sun-07');
  assert.ok(await s().beginMember());
  const p = { ...profile('甲'), avatarId: 'peach-03' };
  s().patch({ draft: draftFor(p) });
  assert.ok(await s().activate(p));
  const id = s().activeId;
  assert.ok(await s().switchMember(firstId));
  assert.equal(memberRole(s().activeId), '主用户');
  assert.equal(s().profile.avatarId, 'sun-07');
  assert.ok(await s().erase());
  s = await open();
  assert.equal(s().activeId, id);
  assert.equal(memberRole(id), '家人');
  assert.deepEqual(s().members, [{ id, name: '甲', avatarId: 'peach-03' }]);
  assert.equal(personalData(s()).profile.avatarId, 'peach-03');
});
