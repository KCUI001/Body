const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');
const { readFile } = require('node:fs/promises');

test.use({ viewport: { width: 390, height: 844 } });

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
  for (let i = 0; i < 4; i++) await press(other, '下一步');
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
