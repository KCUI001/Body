const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const press = (p, name) => button(p, name).click();
const nameField = (p) => p.getByLabel('称呼', { exact: true });
const data = (p) => p.evaluate(() => ({ ...localStorage }));
const active = (p, name) => expect(button(p, '切换档案，当前为' + name)).toBeVisible();

async function setup(p, name, adding = false, weight = '') {
  if (!adding) {
    await p.goto('/');
    await press(p, '开始建档');
  }
  await press(p, '同意并继续');
  await nameField(p).fill(name);
  if (weight) await p.getByLabel('体重', { exact: true }).fill(weight);
  for (let i = 0; i < 4; i++) await press(p, '下一步');
  await press(p, adding ? '完成家人建档' : '生成我的计划');
  await active(p, name);
}
async function begin(p, name = '甲') {
  await press(p, '切换档案，当前为' + name);
  await press(p, '添加家人');
  await expect(button(p, '同意并继续')).toBeVisible();
}

async function simultaneous(locators) {
  const buttons = await Promise.all(locators.map((l) => l.elementHandle()));
  // Align renderer clocks so Playwright dispatch latency does not serialize the clicks.
  const when = Date.now() + 55;
  await Promise.all(
    buttons.map((b) =>
      b.evaluate((el, at) => {
        while (performance.timeOrigin + performance.now() < at) {}
        el.click();
      }, when),
    ),
  );
}

for (const locks of [true, false]) {
  test(
    '两页同时同意添加家人，只发布一份可续填草稿，冲突页不能覆盖' + (locks ? '' : '（无 Web Locks）'),
    async ({ page, context }) => {
      if (!locks) {
        await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
      }
      await setup(page, '甲');
      const original = await data(page);
      const other = await context.newPage();
      await other.goto('/');
      const pages = [page, other];
      await Promise.all(pages.map((p) => begin(p)));
      await simultaneous(pages.map((p) => button(p, '同意并继续')));
      await Promise.all(pages.map((p) => expect(nameField(p)).toBeVisible()));
      const retries = pages.map((p) => button(p, '重试保存草稿'));
      await expect
        .poll(async () =>
          Promise.all(retries.map((r) => r.isVisible())).then((v) => v.filter(Boolean).length),
        )
        .toBe(1);
      const lost = (await retries[0].isVisible()) ? 0 : 1;
      await nameField(pages[1 - lost]).fill('保留的草稿');
      await nameField(pages[lost]).fill('冲突的草稿');
      await retries[lost].click();
      await expect(retries[lost]).toBeVisible();
      const stored = await data(page);
      expect(stored).toMatchObject(original);
      const additions = Object.keys(stored).filter((k) => k.startsWith('@body:member:'));
      expect(additions).toHaveLength(1);
      expect(JSON.parse(stored[additions[0]])).toMatchObject({
        member: { order: 2 },
        data: null,
        draft: { profile: { name: '保留的草稿' } },
      });
      await Promise.all(pages.map((p) => p.reload()));
      await Promise.all(pages.map((p) => expect(nameField(p)).toHaveValue('保留的草稿')));
      await press(page, '返回');
      await press(page, '放弃添加');
      await active(page, '甲');
      expect(await data(page)).toEqual(original);
    },
  );
}
for (const otherAction of ['切换到乙', '同意并继续', '确认永久删除']) {
  test(
    '无 Web Locks 时切换到甲与另一页同刻' + otherAction + '，仅一方生效，重开一致',
    async ({ page, context }) => {
      await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
      await setup(page, '甲');
      await begin(page);
      await setup(page, '乙', true);
      await begin(page, '乙');
      await setup(page, '丙', true);
      const other = await context.newPage();
      await other.goto('/');
      await press(page, '切换档案，当前为丙');
      if (otherAction === '同意并继续') await begin(other, '丙');
      else if (otherAction === '确认永久删除') {
        await other.getByRole('tab', { name: '我的', exact: true }).click();
        await press(other, '删除当前档案');
      } else await press(other, '切换档案，当前为丙');
      await simultaneous([button(page, '切换到甲'), button(other, otherAction)]);
      const pages = [page, other];
      const error = (p) => p.getByText(/未能打开档案|重试保存草稿|未能删除/).first();
      await expect
        .poll(async () => (await Promise.all(pages.map((p) => error(p).isVisible()))).filter(Boolean).length)
        .toBe(1);
      const firstWon = await error(other).isVisible();
      const winner = firstWon ? page : other;
      const adding = !firstWon && otherAction === '同意并继续';
      const expected = firstWon ? '甲' : '乙';
      if (adding) await expect(nameField(winner)).toBeVisible();
      else await active(winner, expected);
      const heads = Object.entries(await data(winner))
        .filter(([k]) => k.startsWith('@body:') && !k.includes(':part:'))
        .map(([, v]) => JSON.parse(v));
      const orders = heads.map((h) => h.member.order);
      expect(new Set(orders).size).toBe(orders.length);
      expect(orders.length).toBe(adding ? 4 : !firstWon && otherAction === '确认永久删除' ? 2 : 3);
      await Promise.all(pages.map((p) => p.reload()));
      for (const p of pages) {
        if (adding) await expect(nameField(p)).toBeVisible();
        else await active(p, expected);
      }
    },
  );
}

test('锁已释放但另一页仍只看到旧键时，拒绝发布和重试，取消后仍可重新添加', async ({ page, context }) => {
  await setup(page, '甲');
  const other = await context.newPage();
  await other.goto('/');
  await Promise.all([page, other].map((p) => begin(p)));
  // Keep the other renderer's key enumeration at its pre-publication view.
  await other.evaluate(() => {
    const key = Storage.prototype.key;
    Storage.prototype.key = function (i) {
      const name = key.call(this, i);
      return name?.startsWith('@body:member:') ? null : name;
    };
  });
  await press(page, '同意并继续');
  await nameField(page).fill('保留');
  const before = await data(page);
  await press(other, '同意并继续');
  await expect(button(other, '重试保存草稿')).toBeVisible();
  await press(other, '重试保存草稿');
  await expect(button(other, '重试保存草稿')).toBeVisible();
  await other.reload();
  await expect(nameField(other)).toHaveValue('保留');
  expect(await data(other)).toEqual(before);
  await press(page, '返回');
  await press(page, '放弃添加');
  await begin(page);
  await press(page, '同意并继续');
  await nameField(page).fill('下一份');
  await page.reload();
  await expect(nameField(page)).toHaveValue('下一份');
});

test('跨页版本已提交后本机写满，原页可以重试并立即刷新续填', async ({ page }) => {
  await setup(page, '甲');
  const before = await data(page);
  await begin(page);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k.startsWith('@body:member:')) {
        Storage.prototype.setItem = write;
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return write.call(this, k, v);
    };
  });
  await press(page, '同意并继续');
  await expect(button(page, '重试保存草稿')).toBeVisible();
  expect(await data(page)).toEqual(before);
  await press(page, '重试保存草稿');
  await expect(button(page, '重试保存草稿')).toHaveCount(0);
  await nameField(page).fill('重试');
  await page.reload();
  await expect(nameField(page)).toHaveValue('重试');
});

test('缺少受限动作列表的目标不会被提升为默认档案，刷新仍打开原人', async ({ page: p }) => {
  await setup(p, '甲');
  await begin(p);
  await setup(p, '乙', true);
  await p.evaluate(() => {
    const key = '@body:local:v3';
    const a = JSON.parse(localStorage.getItem(key));
    delete a.data.profile.restrictions;
    localStorage.setItem(key, JSON.stringify(a));
  });
  const original = await data(p);
  await p.reload();
  await active(p, '乙');
  await press(p, '切换档案，当前为乙');
  await press(p, '切换到甲');
  await expect(p.getByText(/未能打开档案/)).toBeVisible();
  expect(await data(p)).toEqual(original);
  await p.reload();
  await active(p, '乙');
  expect(await data(p)).toEqual(original);
});

const water = (p) => p.getByRole('checkbox', { name: '饮水', exact: true });
for (const locks of [true, false]) {
  for (const [trained, order] of [
    [true, '同刻'],
    [false, '同刻'],
    [true, '先打卡'],
    [true, '先停练'],
    [true, '另一页停练'],
  ]) {
    test(`同人并发保存 · ${locks ? 'Web Locks' : '无 Web Locks'} · ${trained ? '已记一组' : '未开练'} · ${order}`, async ({
      page,
      context,
    }) => {
      if (!locks)
        await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
      await setup(page, '甲');
      const original = await data(page);
      await begin(page);
      await setup(page, '乙', true, '60');
      if (trained) {
        await press(page, '开始训练');
        await press(page, '完成本组');
        await expect(button(page, '结束休息')).toBeVisible();
        await page.reload();
        await expect(button(page, '继续训练')).toBeVisible();
      }
      const other = await context.newPage();
      if (order === '先停练') {
        // Exercise a suspended tab that has not received the safety notice yet.
        await other.addInitScript(() =>
          window.addEventListener('storage', (e) => e.stopImmediatePropagation()),
        );
      }
      await other.goto('/');
      await active(other, '乙');
      const [reporter, checker] = order === '另一页停练' ? [other, page] : [page, other];
      await reporter.getByLabel('问教练').click();
      await reporter.getByLabel('教练问题').fill('运动时胸闷');
      const send = reporter.getByLabel('发送问题');
      const drink = water(checker);
      const before = await data(page);
      const head = Object.keys(before).find((k) => k.startsWith('@body:member:') && !k.includes(':part:'));
      if (order === '同刻' || order === '另一页停练') await simultaneous([send, drink]);
      else {
        const first = order === '先停练' ? send : drink;
        await first.click();
        await expect.poll(async () => (await data(other))[head]).not.toEqual(before[head]);
        await (first === send ? drink : send).click();
      }
      await expect
        .poll(
          async () => {
            const saved = await data(page);
            const { data: member, parts } = JSON.parse(saved[head]);
            const rows = (type) =>
              Object.entries(parts)
                .filter(([k]) => k.startsWith(type + ':'))
                .flatMap(([, keys]) => Object.values(JSON.parse(keys.map((k) => saved[k]).join('') || '{}')));
            return [
              member.risk,
              rows('habits')[0]?.饮水,
              rows('sessions').map((s) => [s.status, s.sets.length]),
            ];
          },
          { timeout: 3000 },
        )
        .toEqual(['urgent', true, trained ? [['stopped', 1]] : []]);
      const saved = await data(page);
      expect(saved).toMatchObject(original);
      for (const k of Object.values(JSON.parse(saved[head]).parts).flat()) expect(saved[k]).toBeTruthy();
      await expect(checker.getByText('已暂停训练和饮食建议')).toBeVisible();
      for (const p of [page, other]) await expect(button(p, '重试保存')).toHaveCount(0);
      await Promise.all([page.reload(), other.reload()]);
      for (const p of [page, other]) {
        await active(p, '乙');
        await expect(p.getByText('已暂停训练和饮食建议')).toBeVisible();
        await expect(button(p, '开始训练')).toHaveCount(0);
        await expect(button(p, '继续训练')).toHaveCount(0);
      }
    });
  }
}

for (const locks of [true, false]) {
  test(
    '后开的一页首次打卡后立刻刷新，保留修改并清理暂存' + (locks ? '' : '（无 Web Locks）'),
    async ({ page, context }) => {
      if (!locks)
        await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
      await setup(page, '甲');
      const other = await context.newPage();
      await other.goto('/');
      await active(other, '甲');
      await water(other).click();
      await other.reload();
      await expect(water(other)).toBeChecked();
      expect(await other.evaluate(() => sessionStorage.getItem('@body:handover'))).toBeNull();
      await page.reload();
      await expect(water(page)).toBeChecked();
    },
  );
}

for (const locks of [true, false]) {
  for (const [mode, weight, reverse] of [
    ['同刻', ''],
    ['同刻', '60'],
    ['同刻', '', true],
    ['同刻', '60', true],
    ['先保存', '60'],
    ['先删除', ''],
  ]) {
    const timing = reverse ? '同刻，删除页后打开' : mode;
    const parts = weight ? '有测量分片' : '无测量分片';
    test(`删除与打卡 · ${locks ? 'Web Locks' : '无 Web Locks'} · ${timing} · ${parts}`, async ({
      page,
      context,
    }) => {
      if (!locks)
        await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
      await setup(page, '甲');
      const original = await data(page);
      await begin(page);
      await setup(page, '乙', true, weight);
      const other = await context.newPage();
      await other.goto('/');
      await active(other, '乙');
      const writer = reverse ? page : other;
      const deleting = reverse ? other : page;
      const before = await data(writer);
      const head = Object.keys(before).find((k) => k.startsWith('@body:member:') && !k.includes(':part:'));
      expect(Object.keys(JSON.parse(before[head]).parts).some((k) => k.startsWith('measurements:'))).toBe(
        !!weight,
      );
      await deleting.getByRole('tab', { name: '我的', exact: true }).click();
      await press(deleting, '删除当前档案');
      const remove = button(deleting, '确认永久删除');
      const check = water(writer);
      const error = deleting.getByText(/未能删除。/);
      const retry = button(writer, '重试保存');
      // Pin the losing renderer's old view even after the winner commits.
      // Reads stay stale, but any attempted write still hits real storage.
      if (mode !== '同刻') {
        await (mode === '先保存' ? deleting : writer).evaluate(() => {
          const old = { ...localStorage };
          const keys = Object.keys(old);
          Object.defineProperty(Storage.prototype, 'length', { get: () => keys.length });
          Storage.prototype.key = (i) => keys[i] ?? null;
          Storage.prototype.getItem = (key) => old[key] ?? null;
        });
      }
      if (mode === '同刻') await simultaneous([remove, check]);
      else if (mode === '先保存') {
        await check.click();
        await expect.poll(async () => (await data(writer))[head]).not.toBe(before[head]);
        await remove.click();
      } else {
        await remove.click();
        await active(deleting, '甲');
        await check.click();
      }
      await expect(button(deleting, '切换档案，当前为甲').or(error)).toBeVisible();
      const deleted = !(await error.isVisible());
      if (mode !== '同刻') expect(deleted).toBe(mode === '先删除');
      if (deleted) {
        await expect(retry).toBeVisible();
        await retry.click();
        await expect(retry).toBeVisible();
        expect(await data(writer)).toEqual(original);
      } else {
        await expect(check).toBeChecked();
        await expect(retry).toHaveCount(0);
        const saved = await data(writer);
        expect(saved).toMatchObject(original);
        const parts = JSON.parse(saved[head]).parts;
        for (const key of Object.values(parts).flat()) expect(saved[key]).toBeTruthy();
        expect(Object.keys(parts).some((k) => k.startsWith('habits:'))).toBe(true);
        await remove.click();
        await expect(error).toBeVisible();
        expect(await data(writer)).toEqual(saved);
      }
      const pages = [deleting, writer];
      await Promise.all(pages.map((p) => p.reload()));
      for (const p of pages) {
        await active(p, deleted ? '甲' : '乙');
        if (deleted) expect(await data(p)).toEqual(original);
        else await expect(water(p)).toBeChecked();
      }
    });
  }
}

for (const locks of [true, false]) {
  test(
    '另一页只读，切回原页打卡后立即刷新仍能恢复' + (locks ? '' : '（无 Web Locks）'),
    async ({ page, context }) => {
      if (!locks)
        await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }));
      await setup(page, '甲');
      const other = await context.newPage();
      await other.goto('/');
      await active(other, '甲');
      await page.bringToFront();
      await water(page).click();
      await page.reload();
      await expect(water(page)).toBeChecked();
    },
  );
}

test('新增档案输入后和打卡后立即刷新都能恢复最后一次修改', async ({ page }) => {
  await setup(page, '甲');
  await begin(page);
  await press(page, '同意并继续');
  await nameField(page).fill('新成员');
  await nameField(page).pressSequentially('12345');
  await page.reload();
  await expect(nameField(page)).toHaveValue('新成员12345');
  for (let i = 0; i < 4; i++) await press(page, '下一步');
  await press(page, '完成家人建档');
  await active(page, '新成员12345');
  await water(page).click();
  await page.reload();
  await active(page, '新成员12345');
  await expect(water(page)).toBeChecked();
});
