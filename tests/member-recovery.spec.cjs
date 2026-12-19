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
  for (let step = 0; step < 4; step++) await press(p, '下一步');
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
  await expect(page.getByLabel('年龄', { exact: true })).toHaveValue('34');
  await expect(page.getByLabel('称呼', { exact: true })).toHaveValue('');
});

async function family(page, switchBack = true) {
  await setup(page);
  await press(page, '生成我的计划');
  await press(page, '切换档案，当前为虚构甲');
  await press(page, '添加家人');
  await press(page, '同意并继续');
  await page.getByLabel('称呼', { exact: true }).fill('虚构乙');
  await page.getByLabel('体重', { exact: true }).fill('62');
  for (let step = 0; step < 4; step++) await press(page, '下一步');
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
