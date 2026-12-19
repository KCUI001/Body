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

for (const fault of ['单次拒绝', '连续拒绝后重开', '连续拒绝后原页重试', '删除后丢应答']) {
  test('A1 返修 • 正式首人' + fault + '，甲乙索引与分片一致', async ({ page }) => {
    await setup(page);
    await press(page, '生成我的计划');
    await press(page, '切换档案，当前为虚构甲');
    await press(page, '添加家人');
    await press(page, '同意并继续');
    await page.getByLabel('称呼', { exact: true }).fill('虚构乙');
    await page.getByLabel('体重', { exact: true }).fill('62');
    for (let step = 0; step < 4; step++) await press(page, '下一步');
    await press(page, '完成家人建档');
    await press(page, '切换档案，当前为虚构乙');
    await press(page, '切换到虚构甲');
    await active(page, '虚构甲');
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
