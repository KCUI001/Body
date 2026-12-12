const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const press = (p, name) => button(p, name).click();
const nameField = (p) => p.getByLabel('称呼', { exact: true });
const data = (p) => p.evaluate(() => ({ ...localStorage }));
const active = (p, name) => expect(button(p, '切换档案，当前为' + name)).toBeVisible();

async function setup(p, name, adding = false) {
  if (!adding) {
    await p.goto('/');
    await press(p, '开始建档');
  }
  await press(p, '同意并继续');
  await nameField(p).fill(name);
  for (let i = 0; i < 4; i++) await press(p, '下一步');
  await press(p, adding ? '完成家人建档' : '生成我的计划');
  await active(p, name);
}
async function begin(p) {
  await press(p, '切换档案，当前为甲');
  await press(p, '添加家人');
  await expect(button(p, '同意并继续')).toBeVisible();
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
      await Promise.all(pages.map(begin));
      const buttons = await Promise.all(pages.map((p) => button(p, '同意并继续').elementHandle()));
      await Promise.all(buttons.map((b) => b.evaluate((el) => el.click())));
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
      for (const p of pages) {
        await p.reload();
        await expect(nameField(p)).toHaveValue('保留的草稿');
      }
      await press(page, '返回');
      await press(page, '放弃添加');
      await active(page, '甲');
      expect(await data(page)).toEqual(original);
    },
  );
}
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
