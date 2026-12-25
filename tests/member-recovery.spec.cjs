const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const head = '@body:local:v3';
const extra = { 'other:key': '保留' };
const seed = { ...extra, '@fitlife:user_data': '{"age":"34", "weight":"67", "extra":["虚构"]}' };
const raw = (p) => p.evaluate(() => ({ ...localStorage }));
const button = (p, name) => p.getByRole('button', { name, exact: true });
const press = (p, name) => button(p, name).click();
const mine = (p) => p.getByRole('tab', { name: '我的', exact: true }).click();
const active = (p, name) => expect(button(p, '切换档案，当前为' + name)).toBeVisible();

async function setup(p) {
  await p.goto('/');
  await expect(button(p, '开始建档')).toBeVisible();
  await p.evaluate((value) => Object.assign(localStorage, value), seed);
  await p.reload();
  await press(p, '继续填写');
  await press(p, '同意并继续');
  await p.getByLabel('称呼', { exact: true }).fill('虚构甲');
  for (let step = 0; step < 6; step++) await press(p, '下一步');
}

function verifyFirst(data) {
  const manifest = JSON.parse(data[head]);
  expect(manifest).toMatchObject({
    member: { id: 'default' },
    data: { profile: { name: '虚构甲' } },
    draft: null,
  });
  const keys = Object.values(manifest.parts).flat();
  expect(keys.length).toBeGreaterThan(0);
  for (const key of keys) expect(data[key]).toBeTruthy();
  const weights = JSON.parse(keys.map((key) => data[key]).join(''));
  expect(Object.values(weights)).toEqual([{ weight: 67 }]);
  expect(data).toMatchObject(extra);
}

// Keep one renderer's reads stale. Writes still hit real storage.
async function pinReads(page, snapshot) {
  await page.evaluate((old) => {
    const keys = Object.keys(old);
    Object.defineProperty(Storage.prototype, 'length', { get: () => keys.length });
    Storage.prototype.key = (i) => keys[i] ?? null;
    Storage.prototype.getItem = (key) => old[key] ?? null;
  }, snapshot);
}

for (const fault of ['拒写', '丢应答', '丢应答且无法读回', '直接重开前丢应答且无法读回']) {
  test('A1 返修 • 旧档生成正式首人' + fault + '，核实分片、重试及重开', async ({ page, context }) => {
    await setup(page);
    const before = await raw(page);
    expect(before).toMatchObject(seed);
    const stale = fault.startsWith('直接重开') ? await context.newPage() : null;
    if (stale) {
      await stale.goto('/');
      await press(stale, '继续填写');
      await expect(button(stale, '同意并继续')).toBeVisible();
      await pinReads(stale, before);
      await page.bringToFront();
    }
    await page.evaluate(
      ({ head, fault }) => {
        const proto = Storage.prototype;
        const put = proto.setItem,
          get = proto.getItem;
        proto.setItem = function (key, value) {
          if (key !== head || !JSON.parse(value).data) return put.call(this, key, value);
          proto.setItem = put;
          if (fault !== '拒写') put.call(this, key, value);
          if (fault.endsWith('无法读回')) {
            proto.getItem = function () {
              throw Error('offline');
            };
            window.recover = () => {
              proto.getItem = get;
            };
          }
          window.faulted = true;
          throw Error('lost');
        };
      },
      { head, fault },
    );
    await press(page, '生成我的计划');
    await active(page, '虚构甲');
    expect(await page.evaluate(() => window.faulted)).toBe(true);
    if (fault !== '丢应答') {
      await expect(button(page, '重试保存')).toBeVisible();
      if (fault === '拒写') expect(await raw(page)).toEqual(before);
      else {
        await press(page, '重试保存');
        await expect(button(page, '重试保存')).toBeVisible();
        await page.evaluate(() => window.recover());
        const pending = await raw(page);
        expect(pending).toMatchObject(seed);
        verifyFirst(pending);
      }
      if (stale) {
        const pending = await raw(page);
        await press(stale, '同意并继续');
        await press(stale, '重试保存草稿');
        await expect(button(stale, '重试保存草稿')).toBeVisible();
        expect(await raw(page)).toEqual(pending);
        await stale.close();
        await page.reload();
        await active(page, '虚构甲');
      } else await press(page, '重试保存');
    }
    await expect(button(page, '重试保存')).toHaveCount(0);
    const saved = await raw(page);
    verifyFirst(saved);
    expect(saved['@fitlife:user_data']).toBeUndefined();
    await page.reload();
    await active(page, '虚构甲');
    expect(await raw(page)).toEqual(saved);
    const water = page.getByRole('checkbox', { name: '饮水' });
    await water.click();
    await expect.poll(async () => (await raw(page))[head]).not.toBe(saved[head]);
    await page.reload();
    await expect(water).toBeChecked();
  });
}

test('A1 返修 • 读回失败的迁移页只看到旧头，重试不能覆盖新窗口的打卡', async ({ page, context }) => {
  await setup(page);
  await page.evaluate((head) => {
    const put = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      put.call(this, key, value);
      if (key !== head || !JSON.parse(value).data) return;
      Storage.prototype.setItem = put;
      Storage.prototype.getItem = () => {
        throw Error('offline');
      };
      throw Error('lost');
    };
  }, head);
  await press(page, '生成我的计划');
  await expect(button(page, '重试保存')).toBeVisible();
  const pending = await raw(page);
  verifyFirst(pending);
  await pinReads(page, pending);
  const other = await context.newPage();
  await other.goto('/');
  await active(other, '虚构甲');
  const water = other.getByRole('checkbox', { name: '饮水' });
  await water.click();
  await expect.poll(async () => (await raw(other))[head]).not.toBe(pending[head]);
  const changed = await raw(other);
  await press(page, '重试保存');
  await expect(button(page, '重试保存')).toBeVisible();
  expect(await raw(other)).toEqual(changed);
  await other.reload();
  await expect(water).toBeChecked();
});

test('A1 返修 • 草稿已删但无法读回时只提示核对，旧窗口不能重建草稿', async ({ page, context }) => {
  await setup(page);
  await page.reload();
  await press(page, '先看示例');
  await mine(page);
  await press(page, '删除建档草稿');
  const stale = await context.newPage();
  await stale.goto('/');
  await press(stale, '继续填写');
  await expect(button(stale, '同意并继续')).toBeVisible();
  await page.bringToFront();
  await page.evaluate((head) => {
    const proto = Storage.prototype,
      remove = proto.removeItem;
    proto.removeItem = function (key) {
      remove.call(this, key);
      if (key !== head) return;
      proto.getItem = proto.key = function () {
        throw Error('offline');
      };
      throw Error('lost');
    };
  }, head);
  await press(page, '确认永久删除');
  await expect(page.getByText(/无法确认删除结果.*重新打开并核对/)).toBeVisible();
  await expect(page.getByText(/未能删除/)).toHaveCount(0);
  expect(await raw(stale)).toEqual(seed);
  await press(stale, '同意并继续');
  await press(stale, '重试保存草稿');
  await expect(button(stale, '重试保存草稿')).toBeVisible();
  expect(await raw(stale)).toEqual(seed);
  await page.reload();
  await press(page, '继续填写');
  await expect(page.getByText('核对旧版档案')).toBeVisible();
  expect(await raw(page)).toEqual(seed);
  await press(page, '同意并继续');
  await expect(page.getByLabel('称呼', { exact: true })).toHaveValue('');
  await press(page, '下一步');
  await expect(page.getByLabel('年龄', { exact: true })).toHaveValue('34');
});

async function family(page, switchBack = true) {
  await setup(page);
  await press(page, '生成我的计划');
  await press(page, '切换档案，当前为虚构甲');
  await press(page, '添加家人');
  await press(page, '同意并继续');
  await page.getByLabel('称呼', { exact: true }).fill('虚构乙');
  await press(page, '下一步');
  await page.getByLabel('体重', { exact: true }).fill('62');
  for (let step = 0; step < 5; step++) await press(page, '下一步');
  await press(page, '完成家人建档');
  if (!switchBack) return active(page, '虚构乙');
  await press(page, '切换档案，当前为虚构乙');
  await press(page, '切换到虚构甲');
  await active(page, '虚构甲');
}

function refuseShards(parts) {
  const remove = Storage.prototype.removeItem;
  window.blocked = [];
  Storage.prototype.removeItem = function (key) {
    if (parts.includes(key)) {
      window.blocked.push(key);
      throw Error('busy');
    }
    remove.call(this, key);
  };
  window.recover = () => {
    Storage.prototype.removeItem = remove;
  };
}

const authorization = (page, id) =>
  page.evaluate(
    (id) =>
      new Promise((resolve, reject) => {
        const db = indexedDB.open('body-publication-lock');
        db.onerror = () => reject(db.error);
        db.onsuccess = () => {
          const tx = db.result.transaction('mutex');
          const read = tx.objectStore('mutex').get('@body:confirmed:' + id);
          db.result.close();
          tx.onabort = () => reject(tx.error);
          tx.oncomplete = () => resolve(read.result);
        };
      }),
    id,
  );

for (const locks of [false, true]) {
  test(
    'A1 删除交接 • 旧页在撤销写权时打卡不能中断删除' + (locks ? '' : '（无 Web Locks）'),
    async ({ page, context }) => {
      if (!locks)
        await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
      await family(page, false);
      const before = await raw(page);
      verifyFirst(before);
      const key = Object.keys(before).find((k) => /^@body:member:[^:]+$/.test(k));
      const { member, parts } = JSON.parse(before[key]);
      const [weight] = Object.values(parts).flat();
      expect(Object.values(JSON.parse(before[weight]))).toEqual([{ weight: 62 }]);
      const kept = { ...before };
      delete kept[key];
      delete kept[weight];

      const other = await context.newPage();
      // Observe the real connection. Trigger the competing edit from the
      // upgrade event itself, independent of renderer speed and click offsets.
      await other.addInitScript(() => {
        const open = IDBFactory.prototype.open;
        window.upgrades = [];
        IDBFactory.prototype.open = function (name, version) {
          const request = open.apply(this, arguments);
          if (name === 'body-publication-lock') {
            if (version) window.upgrades.push(version);
            request.addEventListener('success', () => {
              window.publicationDB = request.result;
            });
          }
          return request;
        };
      });
      await other.goto('/');
      await active(other, '虚构乙');
      await other.getByRole('checkbox', { name: '饮水' }).evaluate((el) => {
        window.publicationDB.addEventListener(
          'versionchange',
          (event) => {
            window.deletionVersion = event.newVersion;
            el.click();
          },
          { once: true },
        );
      });
      await mine(page);
      await press(page, '删除当前档案');
      await press(page, '确认永久删除');
      await expect(button(other, '重试保存')).toBeVisible();
      await active(page, '虚构甲');
      await press(other, '重试保存');
      await expect(button(other, '重试保存')).toBeVisible();
      const { deletion, upgrades } = await other.evaluate(() => ({
        deletion: window.deletionVersion,
        upgrades: window.upgrades,
      }));
      expect(deletion).toBeGreaterThan(1);
      expect(upgrades.filter((v) => v > deletion)).toEqual([]);
      for (const p of [page, other]) {
        expect(await raw(p)).toEqual(kept);
        expect(await authorization(p, member.id)).toBeUndefined();
      }
      await Promise.all([page.reload(), other.reload()]);
      for (const p of [page, other]) {
        await active(p, '虚构甲');
        expect(await raw(p)).toEqual(kept);
        expect(await authorization(p, member.id)).toBeUndefined();
      }
    },
  );
}

for (const mode of ['正常保存', '原页重试', '甲关页', '乙关页']) {
  test('A1 更新体重 • ' + mode + '，永久删除后连开两次逐键核对', async ({ page, context }) => {
    const second = mode === '乙关页';
    const fail = mode !== '正常保存';
    if (second) await family(page, false);
    else {
      await setup(page);
      await press(page, '生成我的计划');
      await active(page, '虚构甲');
    }
    const before = await raw(page);
    verifyFirst(before);
    const key = second ? Object.keys(before).find((k) => /^@body:member:[^:]+$/.test(k)) : head;
    const { member, parts } = JSON.parse(before[key]);
    const [old] = Object.values(parts).flat();
    const [day] = Object.keys(JSON.parse(before[old]));
    expect(JSON.parse(before[old])).toEqual({ [day]: { weight: second ? 62 : 67 } });
    const kept = Object.fromEntries(Object.entries(before).filter(([k]) => k !== key && k !== old));
    await page.getByRole('tab', { name: '身体', exact: true }).click();
    await page.getByText('记数据', { exact: true }).first().click();
    await page.getByLabel('体重，单位 kg').fill('68.5');
    if (fail)
      await page.evaluate(
        ([key, old]) => {
          const remove = Storage.prototype.removeItem;
          Storage.prototype.removeItem = function (k) {
            if (k !== old) return remove.call(this, k);
            Storage.prototype.removeItem = remove;
            window.atRefusal = localStorage.getItem(key);
            throw Error('refused once');
          };
        },
        [key, old],
      );
    await page.getByText('保存记录', { exact: true }).first().click();
    if (second) await press(page, '确认数值并保存');
    await expect(page.getByTestId('dialog-panel')).toHaveCount(0);
    if (fail) await expect(button(page, '重试保存')).toBeVisible();
    else await expect.poll(async () => (await raw(page))[old]).toBeUndefined();
    const updated = await raw(page);
    const [current] = Object.values(JSON.parse(updated[key]).parts).flat();
    expect(current).not.toBe(old);
    expect(JSON.parse(updated[current])).toEqual({ [day]: { weight: 68.5 } });
    if (fail) {
      expect(await page.evaluate(() => window.atRefusal)).toBe(updated[key]);
      expect(updated[old]).toBe(before[old]);
    }
    if (mode === '原页重试') {
      await press(page, '重试保存');
      await expect(button(page, '重试保存')).toHaveCount(0);
      expect((await raw(page))[old]).toBeUndefined();
      expect((await raw(page))[key]).toBe(updated[key]);
    }
    await page.close();
    const fresh = await context.newPage();
    await fresh.goto('/');
    await active(fresh, second ? '虚构乙' : '虚构甲');
    const reopened = await raw(fresh);
    const [live] = Object.values(JSON.parse(reopened[key]).parts).flat();
    expect(reopened[live]).toBe(updated[current]);
    expect(await authorization(fresh, 'replacing:' + member.id)).toBeUndefined();
    await mine(fresh);
    await press(fresh, '删除当前档案');
    await press(fresh, '确认永久删除');
    const destination = (p) => (second ? active(p, '虚构甲') : expect(button(p, '开始建档')).toBeVisible());
    await destination(fresh);
    const removed = await raw(fresh);
    await fresh.close();
    const check = await context.newPage();
    await check.goto('/');
    for (let i = 0; i < 2; i++) {
      if (i) await check.reload();
      await destination(check);
      expect.soft(await raw(check)).toEqual(kept);
      expect(await authorization(check, member.id)).toBeUndefined();
      expect(await authorization(check, 'replacing:' + member.id)).toBeUndefined();
    }
    expect(removed).toEqual(kept);
    expect(reopened[old]).toBeUndefined();
  });
}

test('A1 更新饮水 • 再次中断、旧页与伪造清单均不影响新记录及暂存', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
  await setup(page);
  await press(page, '生成我的计划');
  await active(page, '虚构甲');
  const water = (p) => p.getByRole('checkbox', { name: '饮水' });
  const staged = head + ':part:1-staged:0';
  const key = '@body:replacing:default';
  const proof = (p) => authorization(p, 'replacing:default');
  await page.evaluate((k) => localStorage.setItem(k, '其他暂存'), staged);
  await water(page).click();
  const before = await raw(page);
  const { parts, revision } = JSON.parse(before[head]);
  const habit = Object.keys(parts).find((k) => k.startsWith('habits:'));
  const [old] = parts[habit];
  expect(Object.values(JSON.parse(before[old]))).toEqual([{ 饮水: true }]);
  const stale = await context.newPage();
  await stale.goto('/');
  await expect(water(stale)).toBeChecked();
  await pinReads(stale, before);
  await page.evaluate(refuseShards, [old]);
  await water(page).click();
  await expect(button(page, '重试保存')).toBeVisible();
  const pending = await raw(page);
  const next = JSON.parse(pending[head]);
  const [live] = next.parts[habit];
  expect(Object.values(JSON.parse(pending[live]))).toEqual([{ 饮水: false }]);
  expect(pending[old]).toBe(before[old]);
  expect(JSON.parse(pending[key])).toEqual([
    'default',
    revision,
    next.revision,
    old.slice((head + ':part:').length),
  ]);
  expect(await proof(page)).toBe(pending[key]);
  await page.close();
  const busy = await context.newPage();
  await busy.addInitScript(refuseShards, [old]);
  await busy.goto('/');
  await active(busy, '虚构甲');
  await expect(water(busy)).not.toBeChecked();
  expect(await busy.evaluate(() => window.blocked)).toEqual([old]);
  await stale.getByRole('checkbox', { name: '拉伸' }).click();
  await expect(button(stale, '重试保存')).toBeVisible();
  expect(await raw(busy)).toEqual(pending);
  await stale.close();
  const forged = JSON.stringify(['default', revision, next.revision, '1-staged:0']);
  await busy.evaluate(([key, value]) => localStorage.setItem(key, value), [key, forged]);
  await busy.close();
  const fresh = await context.newPage();
  await fresh.goto('/');
  await active(fresh, '虚构甲');
  await mine(fresh);
  await press(fresh, '删除当前档案');
  await press(fresh, '确认永久删除');
  await expect(fresh.getByText(/未能删除/)).toBeVisible();
  expect(await raw(fresh)).toEqual({ ...pending, [key]: forged });
  expect(await proof(fresh)).toBe(pending[key]);
  await fresh.evaluate(([key, value]) => localStorage.setItem(key, value), [key, pending[key]]);
  await fresh.reload();
  await active(fresh, '虚构甲');
  const kept = { ...pending };
  delete kept[key];
  delete kept[old];
  expect(await raw(fresh)).toEqual(kept);
  expect(await proof(fresh)).toBeUndefined();
  await mine(fresh);
  await press(fresh, '删除当前档案');
  await press(fresh, '确认永久删除');
  await expect(button(fresh, '开始建档')).toBeVisible();
  expect(await raw(fresh)).toEqual({ ...extra, [staged]: '其他暂存' });
});

for (const target of ['甲', '乙', '最后一人']) {
  test('A1 中断 • ' + target + '分片拒删后关页，重开两次核对全部键', async ({ page, context }) => {
    const last = target === '最后一人';
    if (last) {
      await setup(page);
      await press(page, '生成我的计划');
      await active(page, '虚构甲');
    } else await family(page);
    if (target === '乙') {
      await press(page, '切换档案，当前为虚构甲');
      await press(page, '切换到虚构乙');
      await active(page, '虚构乙');
    }
    await mine(page);
    await press(page, '删除当前档案');
    const before = await raw(page);
    verifyFirst(before);
    const key = target === '乙' ? Object.keys(before).find((k) => /^@body:member:[^:]+$/.test(k)) : head;
    const { member, parts: manifestParts } = JSON.parse(before[key]);
    const parts = Object.values(manifestParts).flat();
    expect(parts).toHaveLength(1);
    expect(Object.values(JSON.parse(before[parts[0]]))).toEqual([{ weight: target === '乙' ? 62 : 67 }]);
    const kept = { ...before };
    delete kept[key];
    for (const part of parts) delete kept[part];
    await page.evaluate(refuseShards, parts);
    await press(page, '确认永久删除');
    await expect(page.getByText(/无法确认是否已全部删除.*在此重试/)).toBeVisible();
    const interrupted = await raw(page);
    expect(interrupted[key]).toBeUndefined();
    expect(interrupted).toMatchObject({ ...kept, [parts[0]]: before[parts[0]] });
    const proof = await authorization(page, member.id);
    await page.close();
    const fresh = await context.newPage();
    await fresh.clock.install({ time: new Date(Date.now() + 120000) });
    for (let i = 0; i < 2; i++) {
      if (i) await fresh.reload();
      else await fresh.goto('/');
      if (last) await expect(button(fresh, '开始建档')).toBeVisible();
      else await active(fresh, target === '甲' ? '虚构乙' : '虚构甲');
      expect(await raw(fresh)).toEqual(kept);
      expect(await authorization(fresh, member.id)).toBeUndefined();
    }
    expect(proof).toBeTruthy();
    expect(proof).toBe(interrupted['@body:removal:' + member.id]);
  });
}

test('A1 中断 • 无 Web Locks 时原页重试，保留同前缀暂存，过期窗口不能复活', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
  await family(page);
  const staged = head + ':part:1-staged:0';
  await page.evaluate((key) => localStorage.setItem(key, '其他窗口的暂存'), staged);
  const before = await raw(page);
  const stale = await context.newPage();
  await stale.goto('/');
  await active(stale, '虚构甲');
  expect(await raw(stale)).toEqual(before);
  await pinReads(stale, before);
  const parts = Object.values(JSON.parse(before[head]).parts).flat();
  await mine(page);
  await press(page, '删除当前档案');
  await page.evaluate(refuseShards, parts);
  await press(page, '确认永久删除');
  await expect(page.getByText(/无法确认是否已全部删除.*在此重试/)).toBeVisible();
  const pending = await raw(page);
  expect(pending[head]).toBeUndefined();
  expect(pending[parts[0]]).toBe(before[parts[0]]);
  await stale.getByRole('checkbox', { name: '饮水' }).click();
  await expect(button(stale, '重试保存')).toBeVisible();
  expect(await raw(page)).toEqual(pending);
  await page.evaluate(() => window.recover());
  await press(page, '确认永久删除');
  await active(page, '虚构乙');
  const kept = Object.fromEntries(Object.entries(before).filter(([k]) => k !== head && !parts.includes(k)));
  expect(await raw(page)).toEqual(kept);
  await press(stale, '重试保存');
  await expect(button(stale, '重试保存')).toBeVisible();
  await page.reload();
  await active(page, '虚构乙');
  expect(await raw(page)).toEqual(kept);
});

test('A1 中断 • 恢复再次失败，改写清单无法删除暂存，恢复凭据后核对全部键', async ({ page, context }) => {
  await family(page);
  const staged = head + ':part:1-staged:0';
  await page.evaluate((key) => localStorage.setItem(key, '保留'), staged);
  await mine(page);
  await press(page, '删除当前档案');
  const before = await raw(page);
  const manifest = JSON.parse(before[head]);
  const parts = Object.values(manifest.parts).flat();
  await page.evaluate(refuseShards, parts);
  await press(page, '确认永久删除');
  await expect(page.getByText(/无法确认是否已全部删除.*在此重试/)).toBeVisible();
  const pending = await raw(page);
  const key = '@body:removal:default';
  expect(JSON.parse(pending[key])).toEqual([
    'default',
    manifest.revision,
    ...parts.map((part) => part.slice((head + ':part:').length)),
  ]);
  await page.close();
  const busy = await context.newPage();
  await busy.addInitScript(refuseShards, parts);
  await busy.goto('/');
  await active(busy, '虚构乙');
  expect(await busy.evaluate(() => window.blocked)).toEqual([...parts, ...parts]);
  expect(await raw(busy)).toEqual(pending);
  const forged = JSON.stringify(['default', manifest.revision, '1-staged:0']);
  await busy.evaluate(([key, value]) => localStorage.setItem(key, value), [key, forged]);
  await busy.close();
  const fresh = await context.newPage();
  await fresh.goto('/');
  await active(fresh, '虚构乙');
  expect(await raw(fresh)).toEqual({ ...pending, [key]: forged });
  await fresh.evaluate(([key, value]) => localStorage.setItem(key, value), [key, pending[key]]);
  await fresh.reload();
  await active(fresh, '虚构乙');
  const kept = Object.fromEntries(Object.entries(before).filter(([k]) => k !== head && !parts.includes(k)));
  expect(await raw(fresh)).toEqual(kept);
});

for (const fault of ['单次拒绝', '连续拒绝后重开', '连续拒绝后原页重试', '删除后丢应答']) {
  test('A1 返修 • 正式首人' + fault + '，甲乙索引与分片一致', async ({ page }) => {
    await family(page);
    await mine(page);
    await press(page, '删除当前档案');
    const before = await raw(page);
    verifyFirst(before);
    const kept = Object.fromEntries(Object.entries(before).filter(([k]) => !k.startsWith(head)));
    expect(Object.keys(kept).some((k) => k.includes(':part:'))).toBe(true);
    await page.evaluate(
      ({ head, fault }) => {
        const proto = Storage.prototype,
          remove = proto.removeItem;
        window.attempts = 0;
        proto.removeItem = function (key) {
          if (key !== head) return remove.call(this, key);
          window.attempts++;
          if (fault === '删除后丢应答') remove.call(this, key);
          if (fault === '单次拒绝' && window.attempts > 1) return remove.call(this, key);
          throw Error('injected');
        };
        window.recover = () => {
          proto.removeItem = remove;
        };
      },
      { head, fault },
    );
    await press(page, '确认永久删除');
    if (fault.startsWith('连续')) {
      await expect(page.getByText(/未能删除/)).toBeVisible();
      expect(await page.evaluate(() => window.attempts)).toBe(2);
      expect(await raw(page)).toEqual(before);
      if (fault.endsWith('重开')) {
        await page.reload();
        await active(page, '虚构甲');
        expect(await raw(page)).toEqual(before);
        await press(page, '切换档案，当前为虚构甲');
        await press(page, '切换到虚构乙');
        await active(page, '虚构乙');
        await press(page, '切换档案，当前为虚构乙');
        await press(page, '切换到虚构甲');
        await mine(page);
        await press(page, '删除当前档案');
      } else await page.evaluate(() => window.recover());
      await press(page, '确认永久删除');
    }
    await active(page, '虚构乙');
    const after = await raw(page);
    if (fault.endsWith('重开')) {
      // Switching back and forth republishes only the destination's revision and order.
      const key = Object.keys(kept).find((k) => /^@body:member:[^:]+$/.test(k));
      const prior = JSON.parse(kept[key]),
        next = JSON.parse(after[key]);
      expect(next.member.order).toBeGreaterThan(prior.member.order);
      prior.member.order = next.member.order;
      prior.revision = next.revision;
      expect(next).toEqual(prior);
      kept[key] = after[key];
    }
    expect(after).toEqual(kept);
    await page.reload();
    await active(page, '虚构乙');
    expect(await raw(page)).toEqual(kept);
    await mine(page);
    await press(page, '删除当前档案');
    await press(page, '确认永久删除');
    await expect(button(page, '开始建档')).toBeVisible();
    await page.reload();
    await expect(button(page, '开始建档')).toBeVisible();
    expect(await raw(page)).toEqual(extra);
  });
}

// Keep a real reader ahead of the writer until pagehide or an explicit
// release. The deadline only frees the reader if the test is interrupted.
async function queuePrivacy(page, old, afterMerge = false) {
  await page.evaluate(
    ({ old, afterMerge }) =>
      new Promise((resolve, reject) => {
        function start(db) {
          const store = db.transaction('mutex').objectStore('mutex');
          const events = (window.order = []);
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (v, key) {
            const result = put.apply(this, arguments);
            events.push(['queued', key]);
            this.transaction.addEventListener('complete', () => events.push(['complete', key]));
            return result;
          };
          const remove = Storage.prototype.removeItem;
          Storage.prototype.removeItem = function (key) {
            if (old && key === old) {
              Storage.prototype.removeItem = remove;
              events.push(['refused', key]);
              throw Error('single refusal');
            }
            return remove.call(this, key);
          };
          let running = true;
          const stop = (window.releaseReader = () => {
            running = false;
            if (!afterMerge) db.close();
          });
          addEventListener('pagehide', stop, { once: true });
          setTimeout(stop, 4000);
          const read = () => {
            store.get(0).onsuccess = () => {
              resolve();
              if (running) read();
            };
          };
          read();
        }
        if (!afterMerge) {
          const request = indexedDB.open('body-publication-lock');
          request.onerror = () => reject(request.error);
          request.onsuccess = () => start(request.result);
          return;
        }
        // Allow the stale tab to acquire its turn and merge first. Put the
        // reader immediately ahead of its first replacement transaction.
        const get = IDBObjectStore.prototype.get,
          put = Storage.prototype.setItem;
        let writer;
        IDBObjectStore.prototype.get = function (k) {
          if (k === 0 && this.name === 'mutex') writer = this.transaction.db;
          return get.apply(this, arguments);
        };
        Storage.prototype.setItem = function (k, v) {
          if (k === '@body:replacing:default') {
            IDBObjectStore.prototype.get = get;
            Storage.prototype.setItem = put;
            start(writer);
          }
          return put.call(this, k, v);
        };
        resolve();
      }),
    { old, afterMerge },
  );
}

async function privacyState(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('body-publication-lock');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('mutex');
          const store = tx.objectStore('mutex'),
            keys = store.getAllKeys(),
            token = store.get(0);
          open.result.close();
          tx.onabort = () => reject(tx.error);
          tx.oncomplete = () =>
            resolve({
              keys: keys.result,
              token: token.result,
              raw: { ...localStorage },
              session: { ...sessionStorage },
            });
        };
      }),
  );
}

const usage = (page) => page.getByLabel('使用本机健康档案');
const drink = (page) => page.getByRole('checkbox', { name: '饮水', exact: true });
test('A1 暂停恢复 • 同页确认 A 时保留外窗拉伸，B 只合入饮水', async ({ page, context }, info) => {
  await setup(page);
  await press(page, '生成我的计划');
  await active(page, '虚构甲');
  const peer = await context.newPage();
  await peer.goto('/');
  await active(peer, '虚构甲');
  const stretch = (p) => p.getByRole('checkbox', { name: '拉伸', exact: true });
  await stretch(peer).click();
  await peer.waitForFunction(() => Object.values(localStorage).some((v) => v.includes('"拉伸":true')));
  const prior = await privacyState(peer);
  const first = JSON.parse(prior.raw[head]);
  const [old, other] = Object.values(first.parts).flat();
  const [day] = Object.keys(JSON.parse(prior.raw[old]));
  await page.bringToFront();
  await expect(stretch(page)).not.toBeChecked();
  await page.getByRole('tab', { name: '身体', exact: true }).click();
  await page.getByText('记数据', { exact: true }).first().click();
  await page.getByLabel('体重，单位 kg').fill('68.5');
  await queuePrivacy(page, old, true);
  await press(page, '保存记录');
  await page.waitForFunction(() => window.order?.some(([name]) => name === 'refused'));
  const published = await raw(page);
  const [weight] = Object.values(JSON.parse(published[head]).parts)
    .flat()
    .filter((k) => k !== other);
  expect(published[other]).toBe(prior.raw[other]);
  expect(JSON.parse(published[weight])).toEqual({ [day]: { weight: 68.5 } });
  await page.getByRole('tab', { name: '今日', exact: true }).click();
  await drink(page).click();
  const events = await page.evaluate(() => {
    window.releaseReader();
    return window.order;
  });
  expect(events).toEqual([
    ['queued', '@body:confirmed:replacing:default'],
    ['queued', 0],
    ['refused', old],
  ]);
  await expect(stretch(page)).toBeChecked();
  await expect(drink(page)).toBeChecked();
  await page.reload();
  await expect(stretch(page)).toBeChecked();
  await expect(drink(page)).toBeChecked();
  const result = await privacyState(page);
  const final = JSON.parse(result.raw[head]);
  const [merged] = final.parts['habits:' + day.slice(0, 7)];
  expect(JSON.parse(result.raw[merged])).toEqual({ [day]: { 拉伸: true, 饮水: true } });
  expect(result).toEqual({
    raw: { ...extra, [head]: result.raw[head], [weight]: published[weight], [merged]: result.raw[merged] },
    keys: [0, 1],
    token: prior.token.split(':')[0] + ':' + final.revision,
    session: {},
  });
  await require('node:fs/promises').writeFile(
    info.outputPath('merge.json'),
    JSON.stringify({ prior, published, events, result }),
  );
});
for (const [action, second, locks] of [
  ['暂停', false, true],
  ['暂停', true, false],
  ['饮水', true, true],
  ['饮水', false, false],
  ['同页饮水', false, true],
  ['同页暂停', true, false],
  ['确认后暂停', false, true],
  ['确认后饮水', true, false],
  ['仅暂停', false, false],
  ['仅暂停', true, true],
]) {
  test(`A1 暂停恢复 • ${action} · ${second ? '乙' : '甲'} · Web Locks ${locks}`, async ({
    page,
    context,
  }, info) => {
    if (!locks)
      await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
    if (second) await family(page, false);
    else {
      await setup(page);
      await press(page, '生成我的计划');
      await active(page, '虚构甲');
    }
    const name = second ? '虚构乙' : '虚构甲';
    const initial = await privacyState(page);
    const key = second ? Object.keys(initial.raw).find((k) => /^@body:member:[^:]+$/.test(k)) : head;
    const before = JSON.parse(initial.raw[key]);
    const [old] = Object.values(before.parts).flat();
    const [day] = Object.keys(JSON.parse(initial.raw[old]));
    const { id } = before.member;
    const late = action.startsWith('确认后'),
      only = action === '仅暂停',
      pause = action.endsWith('暂停'),
      stay = late || action.startsWith('同页');
    await page.addInitScript(() => {
      window.arrival = { raw: { ...localStorage }, session: { ...sessionStorage } };
    });
    if (!only) {
      await page.getByRole('tab', { name: '身体', exact: true }).click();
      await page.getByText('记数据', { exact: true }).first().click();
      await page.getByLabel('体重，单位 kg').fill('68.5');
      if (second) await press(page, '保存记录');
      await queuePrivacy(page, old);
      await press(page, second ? '确认数值并保存' : '保存记录');
    }
    if (pause) await mine(page);
    else await page.getByRole('tab', { name: '今日', exact: true }).click();
    if (only) await queuePrivacy(page, null);
    const previous = await raw(page);
    const first = JSON.parse(previous[key]);
    const [weight] = Object.values(first.parts).flat();
    if (!only) {
      expect(previous[old]).toBe(initial.raw[old]);
      expect(JSON.parse(previous['@body:replacing:' + id])).toEqual([
        id,
        before.revision,
        first.revision,
        old.slice(key.length + 6),
      ]);
      expect(JSON.parse(previous[weight])).toEqual({ [day]: { weight: 68.5 } });
    }
    const expectedOrder = only
      ? []
      : [
          ['queued', '@body:confirmed:replacing:' + id],
          ['queued', 0],
          ['refused', old],
        ];
    if (!stay)
      await page.evaluate(() =>
        addEventListener(
          'pagehide',
          () => {
            sessionStorage.setItem('test-order', JSON.stringify(window.order));
          },
          { once: true },
        ),
      );
    if (late) {
      expect(await page.evaluate(() => window.order)).toEqual(expectedOrder);
      await page.evaluate(() => window.releaseReader());
      await expect(button(page, '重试保存')).toBeVisible();
      expect(await authorization(page, 'replacing:' + id)).toBe(previous['@body:replacing:' + id]);
    }
    await (pause ? usage(page) : drink(page)).click();
    if (stay && !late) {
      expect(await page.evaluate(() => window.order)).toEqual(expectedOrder);
      if (pause) await expect(page.getByText(/暂停设置尚未保存/)).toBeVisible();
      await page.evaluate(() => window.releaseReader());
    }
    if (stay) {
      await expect.poll(async () => JSON.parse((await raw(page))[key]).revision).not.toBe(first.revision);
      await expect(button(page, '重试保存')).toHaveCount(0);
    }
    await page.reload();
    await active(page, name);
    const arrival = await page.evaluate(() => {
      const events = JSON.parse(sessionStorage.getItem('test-order'));
      sessionStorage.removeItem('test-order');
      return { ...window.arrival, events };
    });
    if (!stay) {
      expect(arrival.events).toEqual(expectedOrder);
      expect(arrival.raw[key]).toEqual(previous[key]);
      const transfer = JSON.parse(arrival.session['@body:handover']);
      expect(transfer).toEqual({
        id,
        epoch: initial.token.split(':')[0],
        revision: first.revision,
        entry: expect.any(String),
        changes: pause ? {} : { habits: { [day]: { 饮水: true } } },
        ...(pause && { paused: true }),
      });
    }
    const after = await privacyState(page);
    const later = JSON.parse(after.raw[key]);
    const kept = { ...initial.raw, [key]: after.raw[key], [weight]: previous[weight] };
    if (!only) delete kept[old];
    if (!pause) {
      const [water] = later.parts['habits:' + day.slice(0, 7)];
      kept[water] = JSON.stringify({ [day]: { 饮水: true } });
      await expect(drink(page)).toBeChecked();
    } else {
      await expect(drink(page)).toHaveCount(0);
      await expect(page.getByText('已暂停使用健康档案')).toBeVisible();
    }
    expect(later.paused).toBe(pause);
    expect(later.privacyRevision).toBe(pause ? later.revision : first.privacyRevision);
    expect(later.member).toEqual(before.member);
    expect(after).toEqual({
      raw: kept,
      keys: [0, 1],
      token: initial.token.split(':')[0] + ':' + later.revision,
      session: {},
    });
    await page.close();
    const fresh = await context.newPage();
    await fresh.goto('/');
    await active(fresh, name);
    expect(await privacyState(fresh)).toEqual(after);
    if (pause) {
      await mine(fresh);
      await usage(fresh).click();
      await expect(usage(fresh)).toBeChecked();
      await fresh.reload();
      await active(fresh, name);
      await drink(fresh).click();
      await fresh.reload();
      await expect(drink(fresh)).toBeChecked();
      const result = await privacyState(fresh);
      const saved = JSON.parse(result.raw[key]);
      expect(saved.privacyRevision).not.toBe(later.privacyRevision);
      expect(result.token).toBe(initial.token.split(':')[0] + ':' + saved.revision);
      expect(result.raw[weight]).toBe(previous[weight]);
    }
    await require('node:fs/promises').writeFile(
      info.outputPath('verified.json'),
      JSON.stringify({ initial, previous, arrival, after }),
    );
  });
}

// Drive navigation from the transaction itself, independently of button
// text and React rendering. A successful request is not a committed write.
async function interceptPrivacy(page, abort) {
  await page.evaluate((abort) => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, k) {
      const result = put.apply(this, arguments);
      if (k !== 0) return result;
      IDBObjectStore.prototype.put = put;
      const tx = this.transaction;
      const events = (window.order = []);
      result.addEventListener('success', () => {
        events.push('success');
        if (abort) tx.abort();
      });
      tx.addEventListener('abort', () => events.push('abort'));
      tx.addEventListener('complete', () => {
        events.push('complete');
        sessionStorage.setItem('test-order', JSON.stringify(events));
        location.reload();
      });
      return result;
    };
  }, abort);
}

for (const abort of [true, false]) {
  test(
    'A1 暂停恢复 • 暂停和重新启用，' + (abort ? '请求成功后中止再重试' : '提交事件内立即刷新'),
    async ({ page }, info) => {
      await setup(page);
      await press(page, '生成我的计划');
      await active(page, '虚构甲');
      let prior = await privacyState(page);
      const trace = [prior];
      for (const paused of [true, false]) {
        await mine(page);
        await interceptPrivacy(page, abort);
        if (abort) {
          await usage(page).click();
          await expect(button(page, '重试保存')).toBeVisible();
          await expect(usage(page)).not.toBeChecked();
          if (paused) await expect(usage(page)).toBeDisabled();
          const events = await page.evaluate(() => window.order);
          expect(events).toEqual(['success', 'abort']);
          const failed = await privacyState(page);
          expect(failed).toEqual(prior);
          trace.push({ events, failed });
          await press(page, '重试保存');
          await expect(button(page, '重试保存')).toHaveCount(0);
          await page.reload();
        } else {
          await Promise.all([page.waitForEvent('framenavigated'), usage(page).click()]);
        }
        await active(page, '虚构甲');
        if (!abort) {
          const events = await page.evaluate(() => {
            const order = JSON.parse(sessionStorage.getItem('test-order'));
            sessionStorage.removeItem('test-order');
            return order;
          });
          expect(events).toEqual(['success', 'complete']);
          trace.push({ events });
        }
        const now = await privacyState(page),
          saved = JSON.parse(now.raw[head]),
          before = JSON.parse(prior.raw[head]);
        expect(saved).toEqual({
          ...before,
          paused,
          revision: saved.revision,
          privacyRevision: saved.revision,
        });
        expect(saved.revision).not.toBe(before.revision);
        expect(now).toEqual({
          ...prior,
          token: prior.token.split(':')[0] + ':' + saved.revision,
          raw: { ...prior.raw, [head]: now.raw[head] },
        });
        if (paused) await expect(drink(page)).toHaveCount(0);
        trace.push(now);
        prior = now;
      }
      await drink(page).click();
      await page.reload();
      await expect(drink(page)).toBeChecked();
      trace.push(await privacyState(page));
      await require('node:fs/promises').writeFile(
        info.outputPath('transactions.json'),
        JSON.stringify(trace),
      );
    },
  );
}

test('A1 暂停恢复 • 启用仍在排队即刷新，重复、篡改和跨窗临时项不能解除暂停', async ({
  page,
  context,
}, info) => {
  await setup(page);
  await press(page, '生成我的计划');
  await active(page, '虚构甲');
  await mine(page);
  await usage(page).click();
  await expect(usage(page)).toBeEnabled();
  const paused = await privacyState(page);
  expect(JSON.parse(paused.raw[head]).paused).toBe(true);
  await page.addInitScript(() => {
    window.arrival = { ...sessionStorage };
  });
  await queuePrivacy(page, null);
  await usage(page).click();
  await page.reload();
  await active(page, '虚构甲');
  await mine(page);
  await expect(page.getByText(/上次启用未确认/)).toBeVisible();
  const item = await page.evaluate(() => JSON.parse(window.arrival['@body:handover']));
  expect(item).toMatchObject({ paused: false, changes: {}, revision: JSON.parse(paused.raw[head]).revision });
  const injections = [
    item,
    { ...item, epoch: 'obsolete' },
    { ...item, privacyRevision: 'older' },
    { ...item, id: 'other' },
    { ...item, changes: { habits: {} } },
    { ...item, entry: 'other' },
    { ...item, unexpected: true },
    'broken',
  ];
  const other = await context.newPage();
  await other.goto('/');
  await active(other, '虚构甲');
  for (const [target, edit] of [[other, item], ...injections.map((e) => [page, e])]) {
    await target.evaluate(
      (edit) =>
        sessionStorage.setItem('@body:handover', typeof edit === 'string' ? edit : JSON.stringify(edit)),
      edit,
    );
    await target.reload();
    await active(target, '虚构甲');
    await expect(drink(target)).toHaveCount(0);
    expect(await privacyState(target)).toEqual(paused);
  }
  await other.close();
  await mine(page);
  await usage(page).click();
  await expect(usage(page)).toBeChecked();
  await page.reload();
  await drink(page).click();
  await page.reload();
  await expect(drink(page)).toBeChecked();
  const result = await privacyState(page);
  await require('node:fs/promises').writeFile(
    info.outputPath('handover.json'),
    JSON.stringify({ paused, item, injections, result }),
  );
});

test('A1 暂停恢复 • 仅有启用头和前序版本凭据时重试只做核验', async ({ page }) => {
  await setup(page);
  await press(page, '生成我的计划');
  await active(page, '虚构甲');
  await mine(page);
  await usage(page).click();
  await expect(usage(page)).toBeEnabled();
  const prior = await privacyState(page);
  const member = JSON.parse(prior.raw[head]);
  expect(member.paused).toBe(true);
  // Simulate an interrupted rollback with a readable head but no
  // coordinator commit. A normal publication receipt is not consent.
  const revision = 'pending-1';
  const raw = {
    ...prior.raw,
    [head]: JSON.stringify({ ...member, paused: false, revision, privacyRevision: revision }),
  };
  await page.evaluate(
    ({ raw, receipt }) => {
      Object.assign(localStorage, raw);
      sessionStorage.setItem('@body:publication:' + navigation.currentEntry.key, JSON.stringify(receipt));
    },
    { raw, receipt: ['default', ...prior.token.split(':'), revision] },
  );
  await page.reload();
  await expect(page.getByText('已暂停使用健康档案')).toBeVisible();
  await expect(drink(page)).toHaveCount(0);
  await mine(page);
  await expect(usage(page)).toBeDisabled();
  await press(page, '重试保存');
  await expect(page.getByText(/无法核实上次启用/)).toBeVisible();
  await page.reload();
  await expect(page.getByText('已暂停使用健康档案')).toBeVisible();
  expect(await privacyState(page)).toEqual({ ...prior, raw });
});

// Open the second tab before the drink edit. Its profile and weight are
// equal but independently decoded, so re-staging the weight is observable.
async function watchPeerPause(page, mode, key) {
  await page.addInitScript(() => {
    window.arrival = { session: { ...sessionStorage }, raw: { ...localStorage } };
  });
  await page.evaluate(
    async ({ mode, key }) => {
      const events = (window.peerEvents = []);
      const set = Storage.prototype.setItem;
      let rejectOnce = mode === '拒写后重试';
      Storage.prototype.setItem = function (k, value) {
        if (this === localStorage) {
          events.push(k);
          if (rejectOnce && k === key && JSON.parse(value).paused) {
            rejectOnce = false;
            events.push('refused');
            throw new DOMException('Injected failure', 'QuotaExceededError');
          }
        }
        return set.apply(this, arguments);
      };
      if (!mode.endsWith('刷新') && mode !== '升级阻塞') return;
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function () {
        const req = open.apply(this, arguments);
        req.addEventListener('blocked', () => events.push('blocked'));
        if (typeof arguments[1] === 'number') events.push('upgrade');
        return req;
      };
      await new Promise((resolve, reject) => {
        const req = indexedDB.open('body-publication-lock');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const store = db.transaction('mutex', 'readonly').objectStore('mutex');
          let reading = true;
          window.endRead = () => {
            reading = false;
            db.close();
          };
          db.onversionchange = () => {
            events.push('versionchange');
            // A closing connection can finish its current transaction.
            if (mode !== '升级阻塞') db.close();
          };
          addEventListener('pagehide', () => {
            events.push(reading ? 'reading' : 'released');
            window.endRead();
            if (mode.endsWith('刷新')) sessionStorage.setItem('peer-order', JSON.stringify(events));
          });
          setTimeout(window.endRead, 5000);
          function read() {
            const item = store.get(0);
            item.onerror = () => reject(item.error);
            item.onsuccess = () => {
              resolve();
              if (reading) read();
            };
          }
          read();
        };
      });
    },
    { mode, key },
  );
}

for (const second of [false, true])
  for (const locks of [true, false])
    for (const mode of ['首次', '短读刷新', '响应升级后刷新', '拒写后重试', '升级阻塞', '打卡后才开页']) {
      test(`A1 双窗暂停 • ${mode} · ${second ? '乙' : '甲'} · Web Locks ${locks}`, async ({
        page,
        context,
      }, info) => {
        if (!locks)
          await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
        await family(page, !second);
        const name = second ? '虚构乙' : '虚构甲';
        if (mode === '响应升级后刷新') {
          await mine(page);
          await usage(page).click();
          await expect(usage(page)).toBeEnabled();
          await usage(page).click();
          await expect(usage(page)).toBeChecked();
          await page.getByRole('tab', { name: '今日', exact: true }).click();
        }
        const initial = await raw(page);
        const key = second ? Object.keys(initial).find((k) => /^@body:member:[^:]+$/.test(k)) : head;
        const original = JSON.parse(initial[key]);
        const [weight] = Object.values(original.parts).flat();
        const [day] = Object.keys(JSON.parse(initial[weight]));
        expect(JSON.parse(initial[weight])).toEqual({ [day]: { weight: second ? 62 : 67 } });
        const peer = await context.newPage();
        const open = async () => {
          await peer.goto('/');
          await active(peer, name);
          await mine(peer);
          await expect(usage(peer)).toBeChecked();
        };
        if (mode !== '打卡后才开页') await open();
        await drink(page).click();
        await expect(drink(page)).toBeChecked();
        await page.waitForFunction(
          (k) => Object.values(JSON.parse(localStorage[k]).parts).flat().length === 2,
          key,
        );
        if (mode === '打卡后才开页') await open();
        const prior = await privacyState(peer);
        const base = JSON.parse(prior.raw[key]);
        const [water] = base.parts['habits:' + day.slice(0, 7)];
        const epoch = prior.token.split(':')[0];
        expect(prior.token).toBe(epoch + ':' + base.revision);
        expect(base.revision).not.toBe(original.revision);
        expect(prior.raw).toEqual({
          ...initial,
          [key]: prior.raw[key],
          [water]: JSON.stringify({ [day]: { 饮水: true } }),
        });
        await watchPeerPause(peer, mode, key);
        await usage(peer).click();
        let events, arrival;
        if (mode.endsWith('刷新')) {
          if (mode === '响应升级后刷新')
            await peer.waitForFunction(() => window.peerEvents.includes('versionchange'));
          await peer.reload();
          await active(peer, name);
          arrival = await peer.evaluate(() => {
            const { 'peer-order': order, ...session } = window.arrival.session;
            sessionStorage.removeItem('peer-order');
            return {
              events: JSON.parse(order),
              session,
              raw: window.arrival.raw,
              nav: navigation.currentEntry.key,
            };
          });
          events = arrival.events;
          expect(events).toContain('upgrade');
          expect(events.at(-1)).toBe('reading');
          expect(events).not.toContain('blocked');
          if (mode === '响应升级后刷新') {
            expect(events).toContain('versionchange');
            expect(base.privacyRevision).toBe(original.revision);
          }
          expect(arrival.raw).toEqual(prior.raw);
          expect(Object.keys(arrival.session)).toEqual(['@body:handover']);
          expect(JSON.parse(arrival.session['@body:handover'])).toEqual({
            id: base.member.id,
            epoch,
            entry: arrival.nav + ':' + base.revision,
            revision: base.revision,
            ...(base.privacyRevision && { privacyRevision: base.privacyRevision }),
            changes: {},
            paused: true,
          });
        } else {
          if (mode === '拒写后重试' || mode === '升级阻塞') {
            await expect(peer.getByText(/本机暂停设置未确认/)).toBeVisible();
            await expect(usage(peer)).toBeDisabled();
            await expect(usage(peer)).not.toBeChecked();
            events = await peer.evaluate(() => {
              window.endRead?.();
              return window.peerEvents;
            });
            expect(events).toEqual(
              mode === '升级阻塞' ? ['upgrade', 'versionchange', 'blocked'] : [key, 'refused'],
            );
            expect(await privacyState(peer)).toEqual(prior);
            await press(peer, '重试保存');
          }
          await expect(usage(peer)).toBeEnabled();
          await expect(usage(peer)).not.toBeChecked();
          await expect(button(peer, '重试保存')).toHaveCount(0);
          events = await peer.evaluate(() => window.peerEvents);
          expect(events.filter((e) => e.startsWith('@body:'))).toEqual(
            mode === '拒写后重试' ? [key, key] : [key],
          );
          await peer.reload();
          await active(peer, name);
        }
        await expect(peer.getByText('已暂停使用健康档案')).toBeVisible();
        await expect(drink(peer)).toHaveCount(0);
        const paused = await privacyState(peer);
        const saved = JSON.parse(paused.raw[key]);
        expect(saved).toEqual({
          ...base,
          paused: true,
          revision: saved.revision,
          privacyRevision: saved.revision,
        });
        expect(saved.revision).not.toBe(base.revision);
        expect(paused).toEqual({
          raw: { ...prior.raw, [key]: paused.raw[key] },
          keys: [0, 1],
          token: epoch + ':' + saved.revision,
          session: {},
        });
        const fresh = await context.newPage();
        await fresh.goto('/');
        await active(fresh, name);
        await expect(fresh.getByText('已暂停使用健康档案')).toBeVisible();
        await expect(drink(fresh)).toHaveCount(0);
        expect(await privacyState(fresh)).toEqual(paused);
        await mine(fresh);
        await usage(fresh).click();
        await expect(usage(fresh)).toBeChecked();
        const enabled = await privacyState(fresh);
        const resumed = JSON.parse(enabled.raw[key]);
        expect(resumed).toEqual({ ...base, revision: resumed.revision, privacyRevision: resumed.revision });
        expect(resumed.revision).not.toBe(saved.revision);
        expect(enabled.raw).toEqual({ ...prior.raw, [key]: enabled.raw[key] });
        expect(enabled.token).toBe(epoch + ':' + resumed.revision);
        await fresh.reload();
        const stretch = fresh.getByRole('checkbox', { name: '拉伸', exact: true });
        await expect(drink(fresh)).toBeChecked();
        await stretch.click();
        await fresh.reload();
        await expect(stretch).toBeChecked();
        await expect(drink(fresh)).toBeChecked();
        const final = await privacyState(fresh);
        const last = JSON.parse(final.raw[key]);
        const [both] = last.parts['habits:' + day.slice(0, 7)];
        expect(last.revision).not.toBe(resumed.revision);
        expect(last.privacyRevision).toBe(resumed.revision);
        expect(last.parts).toEqual({ ...base.parts, ['habits:' + day.slice(0, 7)]: [both] });
        expect(JSON.parse(final.raw[both])).toEqual({ [day]: { 饮水: true, 拉伸: true } });
        expect(final).toEqual({
          raw: { ...initial, [key]: final.raw[key], [both]: final.raw[both] },
          token: epoch + ':' + last.revision,
          keys: [0, 1],
          session: {},
        });
        await require('node:fs/promises').writeFile(
          info.outputPath('peer-result.json'),
          JSON.stringify({ initial, prior, arrival, events, paused, enabled, final }),
        );
      });
    }

test('A1 双窗暂停 • 保留另一页已保存的饮水和草稿，拒收本页失败的草稿', async ({ page, context }, info) => {
  await setup(page);
  await press(page, '生成我的计划');
  await active(page, '虚构甲');
  const peer = await context.newPage();
  await peer.goto('/');
  await active(peer, '虚构甲');
  await mine(peer);
  await press(peer, '编辑档案');
  await peer.evaluate((head) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === head && JSON.parse(v).draft?.profile.name === '失败草稿') {
        Storage.prototype.setItem = write;
        throw new DOMException('Injected failure', 'QuotaExceededError');
      }
      return write.apply(this, arguments);
    };
  }, head);
  await peer.getByLabel('称呼', { exact: true }).fill('失败草稿');
  await expect(button(peer, '重试保存草稿')).toBeVisible();
  await press(peer, '返回');
  await drink(page).click();
  await expect(drink(page)).toBeChecked();
  await mine(page);
  await press(page, '编辑档案');
  await page.getByLabel('称呼', { exact: true }).fill('已存草稿');
  await page.waitForFunction((k) => JSON.parse(localStorage[k]).draft?.profile.name === '已存草稿', head);
  const prior = await privacyState(page);
  const base = JSON.parse(prior.raw[head]);
  expect(
    Object.values(base.parts)
      .flat()
      .map((k) => prior.raw[k])
      .join(''),
  ).toContain('"饮水":true');
  await usage(peer).click();
  await expect(usage(peer)).toBeEnabled();
  await expect(usage(peer)).not.toBeChecked();
  await expect(button(peer, '重试保存')).toBeVisible();
  await peer.reload();
  await expect(peer.getByText('已暂停使用健康档案')).toBeVisible();
  const result = await privacyState(peer);
  const saved = JSON.parse(result.raw[head]);
  expect(saved).toEqual({ ...base, paused: true, revision: saved.revision, privacyRevision: saved.revision });
  expect(saved.draft.profile.name).toBe('已存草稿');
  expect(result).toEqual({
    ...prior,
    token: prior.token.split(':')[0] + ':' + saved.revision,
    raw: { ...prior.raw, [head]: result.raw[head] },
  });
  await require('node:fs/promises').writeFile(
    info.outputPath('peer-draft.json'),
    JSON.stringify({ prior, result }),
  );
});

for (const operation of ['切换成员', '删除后同 ID 重建', '暂停后重新启用']) {
  test('A1 双窗暂停 • 早开页失权和重复交接不能覆盖' + operation, async ({ page, context }, info) => {
    await setup(page);
    await press(page, '生成我的计划');
    await active(page, '虚构甲');
    const early = await context.newPage();
    await early.goto('/');
    await active(early, '虚构甲');
    await mine(early);
    const prior = await privacyState(early);
    await drink(page).click();
    await expect(drink(page)).toBeChecked();
    const ticked = await privacyState(page);
    const consent = operation === '暂停后重新启用';
    const adding = operation === '切换成员';
    if (consent) {
      await mine(page);
      await usage(page).click();
      await expect(usage(page)).toBeEnabled();
      await usage(page).click();
      await expect(usage(page)).toBeChecked();
    } else {
      if (adding) {
        await press(page, '切换档案，当前为虚构甲');
        await press(page, '添加家人');
      } else {
        await mine(page);
        await press(page, '删除当前档案');
        await press(page, '确认永久删除');
        await press(page, '开始建档');
      }
      await press(page, '同意并继续');
      await page.getByLabel('称呼', { exact: true }).fill('虚构乙');
      for (let n = 0; n < 6; n++) await press(page, '下一步');
      await press(page, adding ? '完成家人建档' : '生成我的计划');
      await active(page, '虚构乙');
    }
    const latest = await privacyState(page);
    const key = adding ? Object.keys(latest.raw).find((k) => /^@body:member:[^:]+$/.test(k)) : head;
    const current = JSON.parse(latest.raw[key]);
    const old = JSON.parse(ticked.raw[head]);
    if (consent) {
      expect(current.privacyRevision).not.toBe(old.privacyRevision);
    } else {
      expect(latest.token.split(':')[0]).not.toBe(prior.token.split(':')[0]);
      await usage(early).click();
      await expect(early.getByText(/本机暂停设置未确认/)).toBeVisible();
      await expect(usage(early)).toBeDisabled();
      await press(early, '重试保存');
      await expect(early.getByText(/本机暂停设置未确认/)).toBeVisible();
      expect(await privacyState(early)).toEqual(latest);
    }
    // Give the stale request even the new head and this tab's exact navigation
    // key. It still has neither a new epoch nor a new consent period.
    const item = {
      id: old.member.id,
      epoch: prior.token.split(':')[0],
      revision: current.revision,
      privacyRevision: old.privacyRevision,
      changes: {},
      paused: true,
    };
    await early.evaluate((item) => {
      item.entry = navigation.currentEntry.key + ':' + item.revision;
      sessionStorage.setItem('@body:handover', JSON.stringify(item));
    }, item);
    await early.reload();
    await active(early, consent ? '虚构甲' : '虚构乙');
    await expect(drink(early)).toBeVisible();
    expect(await privacyState(early)).toEqual(latest);
    await require('node:fs/promises').writeFile(
      info.outputPath('stale-peer.json'),
      JSON.stringify({ prior, ticked, latest, item }),
    );
  });
}
