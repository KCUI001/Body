const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');
const { readFile } = require('node:fs/promises');

test.use({ viewport: { width: 390, height: 844 } });

// Keep an ordinary reader ahead of the next publication. No writes, failures
// or mocked storage. Stop on pagehide even if the test clock is frozen.
function readDuringFeedback() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('body-publication-lock');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const store = db.transaction('mutex', 'readonly').objectStore('mutex');
      let count = 0;
      let reading = true;
      const stop = () => {
        reading = false;
        db.close();
      };
      addEventListener('pagehide', stop, { once: true });
      setTimeout(stop, 550);
      function read() {
        const request = store.get(0);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          if (++count === 1) resolve();
          if (reading && count < 4000) read();
          else stop();
        };
      }
      read();
    };
  });
}

const firstHead = '@body:local:v3';
const today = (p) => expect(p.getByRole('tab', { name: '今日' })).toBeVisible();
const water = (p) => p.getByRole('checkbox', { name: '饮水' });

async function openFirst(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00+08:00'));
  await page.addInitScript(() => {
    if (localStorage.getItem('unrelated')) return;
    const profile = {
      start: '2026-12-14',
      name: '虚构甲',
      gender: 'female',
      age: 26,
      height: 168,
      weight: 59,
      goal: 'maintain',
      experience: '初学',
      equipment: '徒手',
      minutes: 15,
      days: 1,
      restrictions: [],
      special: false,
      skipped: [],
      diet: 'normal',
      allergies: [],
    };
    const data = {
      profile,
      training: { logs: {}, dismissed: [] },
      food: { log: {}, custom: [] },
      metrics: { entries: {}, recovery: {} },
      habits: {},
      hidden: [],
      risk: null,
    };
    localStorage.setItem('unrelated', '保留');
    localStorage.setItem('@body:local:v2', JSON.stringify({ version: 2, data, draft: null, paused: false }));
  });
  await page.goto('/');
  await today(page);
}

function storedState(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('body-publication-lock');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('mutex');
          const store = tx.objectStore('mutex');
          const revision = store.get(0);
          const keys = store.getAllKeys();
          db.close();
          tx.onabort = () => reject(tx.error);
          tx.oncomplete = () =>
            resolve({
              raw: { ...localStorage },
              token: revision.result,
              proofs: keys.result.filter((key) => typeof key === 'string'),
            });
        };
      }),
  );
}

async function savedTraining(page, restrictions) {
  const { raw, token, proofs } = await storedState(page);
  const manifest = JSON.parse(raw[firstHead]);
  const parts = manifest.parts['sessions:2026-12'];
  const days = JSON.parse(parts.map((part) => raw[part]).join(''));
  expect({ revision: token.split(':')[1], dates: Object.keys(days).sort() }).toEqual({
    revision: manifest.revision,
    dates: ['2026-12-14', '2026-12-21'],
  });
  for (const day of Object.values(days)) {
    expect(day).toMatchObject({ status: 'finished', fatigue: '轻松', total: 3 });
    expect(day.sets).toHaveLength(3);
  }
  expect(manifest.data.profile.restrictions).toEqual(restrictions);
  expect(manifest.draft).toBeNull();
  expect(proofs).toEqual([]);
  expect(Object.keys(raw).sort()).toEqual([firstHead, ...parts, 'unrelated'].sort());
  expect(raw.unrelated).toBe('保留');
  await expect(page.getByRole('button', { name: '重试保存', exact: true })).toHaveCount(0);
  return raw;
}

test('A1 保存 • 协调库有只读事务时完成训练立即重载，下一周仍能记录并保存限制', async ({ page }) => {
  const tap = (name) => page.getByText(name, { exact: true }).click();
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const complete = async (busy) => {
    await tap('开始训练');
    for (let i = 0; i < 3; i++) {
      if (i) await tap('结束休息');
      await tap('完成本组');
    }
    await tap('轻松');
    if (busy) await page.evaluate(readDuringFeedback);
    await tap('没有不适，结束训练');
    await expect(page.getByText(/已记录 3 \/ 3 组/)).toBeVisible();
  };
  await openFirst(page);
  await complete(true);
  await page.clock.setSystemTime(new Date('2026-12-21T12:00:00+08:00'));
  await page.reload();
  await complete(false);
  await savedTraining(page, []);
  await tab('我的');
  await tap('编辑档案');
  for (let i = 0; i < 5; i++) await tap('下一步');
  await tap('膝');
  await tap('下一步');
  await tap('保存档案');
  await expect(page.getByText('训练已记录。', { exact: true })).toBeVisible();
  const saved = await savedTraining(page, ['膝']);
  await page.reload();
  await expect(page.getByRole('tab', { name: '今日' })).toBeVisible();
  expect(await savedTraining(page, ['膝'])).toEqual(saved);
});

// Inspect what crossed pagehide before app startup and count attempts to
// change the coordinator. A read-only open must leave all local keys alone.
function traceReload(abort) {
  const key = '@body:publication:' + navigation.currentEntry.key;
  const writes = [];
  window.trace = { key, receipt: sessionStorage.getItem(key), raw: { ...localStorage }, writes };
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (value, id) {
    const request = put.apply(this, arguments);
    if (this.name === 'mutex' && id === 0) {
      writes.push(value);
      if (abort) request.onsuccess = () => this.transaction.abort();
    }
    return request;
  };
}

async function reloadTrace(page) {
  const trace = await page.evaluate(() => ({
    ...window.trace,
    remaining: sessionStorage.getItem(window.trace.key),
  }));
  expect(trace.remaining).toBeNull();
  expect((await storedState(page)).raw).toEqual(trace.raw);
  return trace;
}

test('A1 保存 • 排队打卡重载只带版本，已补齐后重复凭据不能再写', async ({ page }) => {
  await openFirst(page);
  const before = await storedState(page);
  await page.addInitScript(traceReload, false);
  await page.evaluate(readDuringFeedback);
  await water(page).click();
  await page.reload();
  await expect(water(page)).toBeChecked();
  const trace = await reloadTrace(page);
  const state = await storedState(page);
  const manifest = JSON.parse(state.raw[firstHead]);
  expect(JSON.parse(trace.receipt)).toEqual(['default', ...before.token.split(':'), manifest.revision]);
  expect(state.token).toBe(':' + manifest.revision);
  expect(state.proofs).toEqual([]);
  expect(JSON.parse(state.raw[manifest.parts['habits:2026-12'][0]])).toEqual({
    '2026-12-14': { 饮水: true },
  });
  await page.evaluate(({ key, receipt }) => sessionStorage.setItem(key, receipt), trace);
  await page.reload();
  await expect(water(page)).toBeChecked();
  expect((await reloadTrace(page)).writes).toEqual([]);
  expect(await storedState(page)).toEqual(state);
});

// The reader can outlive the document. Distinguish an enqueued proof from
// a committed one, including an abort after the put request succeeded.
for (const fault of ['忙时重试', '确认前刷新', '确认回滚', '清单遭替换']) {
  test('A1 替换 • 旧片拒清一次 · ' + fault, async ({ page }) => {
    await openFirst(page);
    await water(page).click();
    const before = await storedState(page);
    const [old] = Object.values(JSON.parse(before.raw[firstHead]).parts).flat();
    const list = '@body:replacing:default';
    const proof = '@body:confirmed:replacing:default';
    await page.addInitScript(() => {
      window.atOpen = { raw: { ...localStorage }, session: { ...sessionStorage } };
    });
    await page.evaluate(
      ({ old, list, proof, fault }) => {
        window.events = [];
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (value, key) {
          const request = put.apply(this, arguments);
          if (key === proof) {
            window.events.push('queued');
            request.addEventListener('success', () => {
              window.events.push('written');
              if (fault === '确认回滚' || fault === '清单遭替换') this.transaction.abort();
            });
            for (const event of ['complete', 'abort'])
              this.transaction.addEventListener(event, () => window.events.push(event));
          }
          return request;
        };
        const remove = Storage.prototype.removeItem;
        Storage.prototype.removeItem = function (key) {
          if (key !== old) return remove.call(this, key);
          Storage.prototype.removeItem = remove;
          window.events.push('refused');
          if (fault === '清单遭替换') {
            const receipt = JSON.parse(localStorage.getItem(list));
            receipt[3] = '1-staged:0';
            localStorage.setItem(list, JSON.stringify(receipt));
            localStorage.setItem('@body:local:v3:part:1-staged:0', '其他暂存');
          }
          throw Error('single refusal');
        };
      },
      { old, list, proof, fault },
    );
    const early = fault === '确认前刷新';
    if (early) {
      // Hold the real reader through pagehide, independent of UI speed.
      await page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const open = indexedDB.open('body-publication-lock');
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
              const db = open.result;
              const store = db.transaction('mutex').objectStore('mutex');
              let reading = true;
              const stop = () => {
                reading = false;
                db.close();
              };
              addEventListener('pagehide', stop, { once: true });
              setTimeout(stop, 3000);
              const read = () => {
                store.get(0).onsuccess = () => {
                  resolve();
                  if (reading) read();
                };
              };
              read();
            };
          }),
      );
    } else await page.evaluate(readDuringFeedback);
    await water(page).click();
    if (!early) await expect(page.getByRole('button', { name: '重试保存' })).toBeVisible();
    const { events, raw } = await page.evaluate(() => ({ events: window.events, raw: { ...localStorage } }));
    const next = JSON.parse(raw[firstHead]);
    const [live] = Object.values(next.parts).flat();
    expect(live).not.toBe(old);
    expect(Object.values(JSON.parse(raw[live]))).toEqual([{ 饮水: false }]);
    await page.reload();
    await today(page);
    const after = await storedState(page);
    const arrival = await page.evaluate(() => window.atOpen);
    expect(arrival.session['@body:handover']).toBeUndefined();
    expect(arrival.raw[firstHead]).toBe(raw[firstHead]);
    expect(after.token).toBe(':' + next.revision);
    expect(after.proofs).toEqual([]);
    if (early) expect(events).toEqual(['queued', 'refused']);
    else
      expect(events).toEqual(['queued', 'refused', 'written', fault === '忙时重试' ? 'complete' : 'abort']);
    if (fault === '清单遭替换') {
      expect(raw[old]).toBe(before.raw[old]);
      expect(raw[firstHead + ':part:1-staged:0']).toBe('其他暂存');
      expect(after.raw).toEqual(raw);
      await water(page).click();
      await expect(page.getByRole('button', { name: '重试保存' })).toBeVisible();
      expect((await storedState(page)).raw).toEqual(raw);
      return;
    }
    expect(after.raw).toEqual({ unrelated: '保留', [firstHead]: raw[firstHead], [live]: raw[live] });
    await water(page).click();
    await page.reload();
    await expect(water(page)).toBeChecked();
    const saved = await storedState(page);
    expect(saved.proofs).toEqual([]);
    expect(saved.raw[old]).toBeUndefined();
    expect(saved.raw[live]).toBeUndefined();
    expect(saved.raw[list]).toBeUndefined();
  });
}

// Construct a mismatched pair from a real stored profile, without writing
// IndexedDB. All rejection cases must preserve both versions independently.
async function pendingVersion(page) {
  await openFirst(page);
  const state = await storedState(page);
  const manifest = { ...JSON.parse(state.raw[firstHead]), revision: 'pending-1' };
  const receipt = ['default', ...state.token.split(':'), manifest.revision];
  const key = await page.evaluate(() => '@body:publication:' + navigation.currentEntry.key);
  return { state, manifest, receipt, key };
}

for (const fault of [
  '前版不符',
  '其他成员',
  '暂停',
  '刚恢复使用',
  '隐私版本损坏',
  '同 ID 不同世代',
  '缺失凭据',
  '残缺凭据',
  '分片缺失',
  '补写回滚',
]) {
  test('A1 保存 • 重载不采信单方版本 · ' + fault, async ({ page }) => {
    const { state, manifest, receipt, key } = await pendingVersion(page);
    if (fault === '前版不符') receipt[2] = 'old-1';
    if (fault === '其他成员') receipt[0] = 'member-1';
    if (fault === '同 ID 不同世代') receipt[1] = '1-2-3-4';
    if (fault === '残缺凭据') receipt.pop();
    if (fault === '暂停') manifest.paused = true;
    if (fault === '刚恢复使用') manifest.privacyRevision = manifest.revision;
    if (fault === '隐私版本损坏') manifest.privacyRevision = null;
    if (fault === '分片缺失') manifest.parts['habits:2026-12'] = [firstHead + ':part:pending-1:0'];
    const raw = { ...state.raw, [firstHead]: JSON.stringify(manifest) };
    await page.evaluate(
      ({ raw, key, receipt }) => {
        Object.assign(localStorage, raw);
        if (receipt) sessionStorage.setItem(key, JSON.stringify(receipt));
      },
      { raw, key, receipt: fault === '缺失凭据' ? null : receipt },
    );
    const abort = fault === '补写回滚';
    await page.addInitScript(traceReload, abort);
    await page.reload();
    if (fault === '分片缺失') await expect(page.getByText('无法读取本机记录')).toBeVisible();
    else if (fault === '暂停') await expect(page.getByText('已暂停使用健康档案')).toBeVisible();
    else await today(page);
    const trace = await reloadTrace(page);
    expect(trace.receipt).toBe(fault === '缺失凭据' ? null : JSON.stringify(receipt));
    expect(trace.writes).toEqual(abort ? [':pending-1'] : []);
    expect(await storedState(page)).toEqual({ ...state, raw });
    if (abort || fault === '缺失凭据') {
      await water(page).click();
      const retry = page.getByRole('button', { name: '重试保存', exact: true });
      await retry.click();
      await expect(retry).toBeVisible();
      await page.reload();
      await expect(water(page)).not.toBeChecked();
      expect(await reloadTrace(page)).toMatchObject({ receipt: null, writes: [] });
      expect(await storedState(page)).toEqual({ ...state, raw });
    }
  });
}

for (const action of ['打卡', '暂停', '切换家人', '删除后重建同 ID']) {
  test('A1 保存 • 另一页已' + action + '，持旧凭据和旧索引重载也不能覆盖', async ({ page, context }) => {
    const { state, manifest, receipt, key } = await pendingVersion(page);
    const other = await context.newPage();
    await other.goto('/');
    await today(other);
    const press = (name) => other.getByRole('button', { name, exact: true }).click();
    const mine = () => other.getByRole('tab', { name: '我的', exact: true }).click();
    if (action === '打卡') {
      await water(other).click();
      await expect(water(other)).toBeChecked();
    } else if (action === '暂停') {
      await mine();
      await other.getByLabel('使用本机健康档案').click();
      await expect.poll(async () => JSON.parse((await storedState(other)).raw[firstHead]).paused).toBe(true);
    } else {
      const adding = action === '切换家人';
      if (adding) {
        await press('切换档案，当前为虚构甲');
        await press('添加家人');
      } else {
        await mine();
        await press('删除当前档案');
        await press('确认永久删除');
        await press('开始建档');
        expect((await storedState(other)).raw).toEqual({ unrelated: '保留' });
      }
      await press('同意并继续');
      await other.getByLabel('称呼', { exact: true }).fill('虚构乙');
      for (let i = 0; i < 6; i++) await press('下一步');
      await press(adding ? '完成家人建档' : '生成我的计划');
      await expect(other.getByRole('button', { name: '切换档案，当前为虚构乙' })).toBeVisible();
    }
    const latest = await storedState(other);
    expect(latest.token).not.toBe(state.token);
    // Pin just this renderer's local reads to the older view. Writes, the
    // session credential and the independent coordinator remain real.
    await page.evaluate(({ key, receipt }) => sessionStorage.setItem(key, JSON.stringify(receipt)), {
      key,
      receipt,
    });
    await page.addInitScript(traceReload, false);
    await page.addInitScript(
      (old) => {
        const keys = Object.keys(old);
        const get = Storage.prototype.getItem;
        Object.defineProperty(Storage.prototype, 'length', { get: () => keys.length });
        Storage.prototype.key = (i) => keys[i] ?? null;
        Storage.prototype.getItem = function (key) {
          return this === localStorage ? (old[key] ?? null) : get.call(this, key);
        };
      },
      { ...state.raw, [firstHead]: JSON.stringify(manifest) },
    );
    await page.reload();
    await expect(water(page)).not.toBeChecked();
    await water(page).click();
    const retry = page.getByRole('button', { name: '重试保存', exact: true });
    await retry.click();
    await expect(retry).toBeVisible();
    expect(await page.evaluate(() => window.trace.writes)).toEqual([]);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), key)).toBeNull();
    expect(await storedState(other)).toEqual(latest);
  });
}

test('A1 保存 • 复制到另一个标签页的凭据在打开和刷新时均无效', async ({ page, context }) => {
  const { state, manifest, receipt, key } = await pendingVersion(page);
  const raw = { ...state.raw, [firstHead]: JSON.stringify(manifest) };
  await page.evaluate(
    ({ raw, key, receipt }) => {
      Object.assign(localStorage, raw);
      sessionStorage.setItem(key, JSON.stringify(receipt));
    },
    { raw, key, receipt },
  );
  const [other] = await Promise.all([
    context.waitForEvent('page'),
    page.evaluate(() => {
      window.open('/');
    }),
  ]);
  await today(other);
  expect(await other.evaluate((key) => sessionStorage.getItem(key), key)).toBe(JSON.stringify(receipt));
  expect(await storedState(other)).toEqual({ ...state, raw });
  await other.reload();
  await today(other);
  expect(await storedState(other)).toEqual({ ...state, raw });
  await other.close();
  await page.reload();
  await today(page);
  expect(await storedState(page)).toEqual({ ...state, raw, token: ':pending-1' });
});

test('A1 保存 • 普通导航即使带有匹配凭据也只清理一次，随后重载不补写', async ({ page }) => {
  const { state, manifest, receipt } = await pendingVersion(page);
  const raw = { ...state.raw, [firstHead]: JSON.stringify(manifest) };
  await page.evaluate((raw) => Object.assign(localStorage, raw), raw);
  await page.addInitScript((receipt) => {
    if (navigation.activation.navigationType === 'push')
      sessionStorage.setItem('@body:publication:' + navigation.currentEntry.key, JSON.stringify(receipt));
  }, receipt);
  await page.goto('/?entry=next');
  await today(page);
  expect(await page.evaluate(() => navigation.activation.navigationType)).toBe('push');
  expect(await page.evaluate(() => ({ ...sessionStorage }))).toEqual({});
  expect(await storedState(page)).toEqual({ ...state, raw });
  await page.reload();
  await today(page);
  expect(await storedState(page)).toEqual({ ...state, raw });
});

test('A1 保存 • sessionStorage 不可用仍能正常保存和重开', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw Error('offline');
      },
    }),
  );
  await openFirst(page);
  await water(page).click();
  const state = await storedState(page);
  const manifest = JSON.parse(state.raw[firstHead]);
  expect(state.token).toBe(':' + manifest.revision);
  expect(JSON.parse(state.raw[manifest.parts['habits:2026-12'][0]])).toEqual({
    '2026-12-14': { 饮水: true },
  });
  await page.reload();
  await expect(water(page)).toBeChecked();
  expect(await storedState(page)).toEqual(state);
});

test('A1 • 旧草稿确认页恢复后不能删除另一页已核对的正式档案，正式删除后无旧档回退', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.getByText('开始建档')).toBeVisible();
  const original = '{"age":"31","weight":"62","extra":"原件"}';
  await page.evaluate((raw) => localStorage.setItem('@fitlife:user_data', raw), original);
  const stored = () => page.evaluate(() => ({ ...localStorage }));
  const press = (p, name) => p.getByRole('button', { name, exact: true }).click();
  const mine = (p) => p.getByRole('tab', { name: '我的', exact: true }).click();
  await page.reload();
  await press(page, '继续填写');
  await press(page, '同意并继续');
  await page.getByLabel('称呼', { exact: true }).fill('核对测试');
  await page.reload();
  await press(page, '先看示例');
  await mine(page);
  await press(page, '删除建档草稿');
  await expect(page.getByText('确认永久删除')).toBeVisible();
  expect((await stored())['@fitlife:user_data']).toBe(original);
  // Exercise a cached page releasing and reacquiring its publication lock.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  const other = await context.newPage();
  await other.goto('/');
  await press(other, '继续填写');
  await press(other, '同意并继续');
  await expect(other.getByLabel('称呼', { exact: true })).toHaveValue('核对测试');
  for (let i = 0; i < 6; i++) await press(other, '下一步');
  await press(other, '生成我的计划');
  await mine(other);
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  const migrated = await stored();
  expect(migrated['@fitlife:user_data']).toBeUndefined();
  const head = JSON.parse(migrated['@body:local:v3']);
  expect(head).toMatchObject({
    member: { id: 'default' },
    data: { profile: { name: '核对测试' } },
    draft: null,
  });
  expect(Object.values(head.parts).flat().length).toBeGreaterThan(0);
  await press(page, '确认永久删除');
  await expect(page.getByText(/未能删除/)).toBeVisible();
  expect(await stored()).toEqual(migrated);
  await press(other, '删除当前档案');
  await press(other, '确认永久删除');
  await expect(other.getByText('开始建档')).toBeVisible();
  await press(page, '确认永久删除');
  await page.reload();
  await expect(page.getByText('开始建档')).toBeVisible();
  expect(await stored()).toEqual({});
});

test('大档案从 v2 迁移，打卡后重启、导出和删除', async ({ page }) => {
  await openDemo(page);
  await expect(page.getByText('开始训练')).toBeVisible();
  const size = await page.evaluate(() => {
    const date = (days) => {
      const d = new Date();
      d.setDate(d.getDate() - days);
      return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, '0'),
        String(d.getDate()).padStart(2, '0'),
      ].join('-');
    };
    const food = {
      id: 'test',
      name: '燕麦',
      grams: 40,
      unit: '份',
      kcal: 389,
      protein: 16.89,
      carbs: 66.27,
      fat: 6.9,
      keywords: '燕麦片 麸质',
    };
    const meal = Array.from({ length: 6 }, () => ({ food, grams: 40 }));
    const log = {};
    for (let i = 1; i <= 1092; i++) log[date(i)] = { 早餐: meal, 午餐: meal, 晚餐: meal };
    const data = {
      profile: {
        start: date(1092),
        name: '测试',
        gender: 'female',
        height: 168,
        weight: 59,
        age: 26,
        goal: 'maintain',
        days: 3,
        minutes: 35,
        experience: '初学',
        equipment: '徒手',
        restrictions: [],
        special: false,
        diet: 'normal',
        allergies: [],
        skipped: [],
      },
      food: { log, custom: [] },
      training: { logs: {}, dismissed: [] },
      metrics: { entries: {}, recovery: {} },
      habits: {},
      hidden: [],
      risk: null,
    };
    const raw = JSON.stringify({ version: 2, data, draft: null, paused: false });
    localStorage.setItem('@body:local:v2', raw);
    localStorage.setItem('unrelated', 'ok');
    return new Blob([raw]).size;
  });
  expect(size).toBeGreaterThan(3000000);
  await page.reload();
  await page.waitForFunction(
    () => localStorage.getItem('@body:local:v3') && !localStorage.getItem('@body:local:v2'),
  );
  const water = page.getByRole('checkbox', { name: '饮水' });
  await water.click();
  await page.waitForFunction(() => Object.values(localStorage).some((v) => v.includes('"饮水":true')));
  await page.reload();
  await expect(water).toBeChecked();
  await page.getByRole('tab', { name: '我的' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('导出我的数据').click(),
  ]);
  const { data, version } = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(version).toBe(2);
  expect(Object.keys(data.food.log)).toHaveLength(1092);
  expect(
    Object.values(data.food.log).every((day) => day.晚餐.length === 6 && day.早餐[0].food.name === '燕麦'),
  ).toBe(true);
  await page.getByText('删除当前档案').click();
  await page.getByText('确认永久删除').click();
  await expect(page.getByText('开始建档')).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['unrelated']);
  await page.reload();
  await expect(page.getByText('开始建档')).toBeVisible();
});
