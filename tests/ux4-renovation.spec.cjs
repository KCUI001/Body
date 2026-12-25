const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const press = (page, name) => button(page, name).click();
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const scroll = (page, name) => page.getByTestId('scroll-' + name);

test('跨页记餐返回直达原页并保留滚动高度，页内打卡与展开不跳回顶部', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-14T12:30:00+08:00') });
  await openDemo(page);

  // Scroll TodayScreen down significantly so Habits & Meal bowls are in view
  await scroll(page, '今日').evaluate((el) => {
    el.scrollTop = 320;
    el.dispatchEvent(new Event('scroll'));
  });

  // Toggling habits or expanding history on TodayScreen must NOT jump scroll back to y = 0
  await page.getByRole('checkbox', { name: '饮水' }).click();
  expect(await scroll(page, '今日').evaluate((el) => el.scrollTop)).toBeGreaterThan(150);

  // Record exact scroll position right before cross-tab subpage jump
  const savedY = await scroll(page, '今日').evaluate((el) => el.scrollTop);
  expect(savedY).toBeGreaterThan(150);

  // Jump from TodayScreen -> Food subpage, then hit top-left Back: must return directly to TodayScreen at savedY!
  await press(page, '记录晚餐');
  await expect(page.getByLabel('搜索食物')).toBeVisible();
  await press(page, '返回');
  await expect(page.getByTestId('tab-今日')).toBeVisible();
  await expect.poll(() => scroll(page, '今日').evaluate((el) => el.scrollTop)).toBe(savedY);
});

test('七步微向导步进建档、分组单抽屉秒改档案与单焦点记体重', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T10:00:00+08:00') });
  await page.goto('/');
  await press(page, '开始建档');
  await press(page, '同意并继续');

  // Step 1/7: Identity & gender
  await page.getByLabel('称呼', { exact: true }).fill('小辰');
  await press(page, '男');
  await press(page, '下一步');

  // Step 2/7: Body metrics with interactive NumberStepper
  await press(page, '加 1 岁'); // seeds from 28 -> 29
  await expect(page.getByLabel('年龄', { exact: true })).toHaveValue('29');
  await page.getByLabel('身高', { exact: true }).fill('176');
  await page.getByLabel('体重', { exact: true }).fill('70');
  await press(page, '快加 1 kg');
  await expect(page.getByLabel('体重', { exact: true })).toHaveValue('71');
  await press(page, '下一步');

  // Steps 3..6
  for (let i = 0; i < 4; i++) await press(page, '下一步');

  // Step 7/7: Diet & quick allergen chip
  await press(page, '花生');
  await expect(page.getByLabel('过敏和忌口', { exact: true })).toHaveValue('花生');
  await press(page, '生成我的计划');

  await expect(button(page, '切换档案，当前为小辰')).toBeVisible();

  // Quick single-focus weight sheet on TodayScreen (circumferences collapsed by default)
  await press(page, '记体重');
  await expect(page.getByLabel('腰围，单位 cm')).toHaveCount(0);
  await press(page, '体重加0.5kg');
  await press(page, '保存记录');
  await expect(page.getByTestId('dialog-panel')).toHaveCount(0);

  // Single-drawer modular quick profile edit on ProfileScreen without re-walking 7 steps
  await tab(page, '我的');
  await page.getByRole('button', { name: /^快改运动目标/ }).click();
  await press(page, '增肌');
  await press(page, '保存这项修改');
  await expect(page.getByRole('button', { name: /^快改运动目标.*增肌/ })).toBeVisible();
});

test('三合一拍照记餐：首次授权告知、AI 一图多菜与过敏预警、扫包装条码与营养表千焦换算', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T12:15:00+08:00') });
  await page.addInitScript(() => {
    window.__BODY_VISION_MOCK__ = async () => [
      {
        name: '白米饭',
        estimatedGrams: 150,
        kcalPer100g: 130,
        proteinPer100g: 2.6,
        carbsPer100g: 28,
        fatPer100g: 0.3,
      },
      {
        name: '花生宫保鸡丁',
        estimatedGrams: 160,
        kcalPer100g: 190,
        proteinPer100g: 18,
        carbsPer100g: 9,
        fatPer100g: 9,
        animal: true,
      },
    ];
  });

  await page.goto('/');
  await press(page, '开始建档');
  await press(page, '同意并继续');
  await page.getByLabel('称呼', { exact: true }).fill('小满测试');
  await press(page, '女');
  await press(page, '下一步');
  await page.getByLabel('年龄', { exact: true }).fill('27');
  await page.getByLabel('身高', { exact: true }).fill('165');
  await page.getByLabel('体重', { exact: true }).fill('56');
  for (let i = 0; i < 5; i++) await press(page, '下一步');
  await press(page, '花生');
  await press(page, '生成我的计划');

  // Launch PhotoMealSheet from TodayScreen
  await press(page, '拍照记餐');
  await expect(page.getByText(/开启前请确认以下隐私与数据使用方式/)).toBeVisible();
  await press(page, '同意并开启快速记餐');

  // 1) AI multi-dish recognition + allergy conflict banner + gram adjustment
  await press(page, '使用示例餐盘识别');
  await expect(page.getByText(/注意忌口或过敏原「花生」/)).toBeVisible();
  await press(page, '白米饭增加20克');
  await expect(page.getByText('170g', { exact: true })).toBeVisible();

  // 2) Barcode lookup (no LLM needed)
  await press(page, '扫包装条码');
  await page.getByLabel('商品条形码').fill('6948960100159');
  await press(page, '查询条码');
  await expect(page.getByText('即食鸡胸肉')).toBeVisible();

  // 3) Nutrition label kJ -> kcal automatic parsing
  await press(page, '营养成分表');
  await page.getByLabel('包装食品名称').fill('高纤能量棒');
  await page
    .getByLabel('营养成分表文字')
    .fill('每100克 能量 1673.6千焦 蛋白质 15克 脂肪 5克 碳水化合物 70克');
  await press(page, '解析营养表文字');
  await expect(page.getByText('高纤能量棒')).toBeVisible();

  // Batch commit all 4 items into Lunch
  await press(page, '确认记入午餐（4 项）');
  await expect(page.getByTestId('dialog-panel')).toHaveCount(0);
  await expect(page.getByText('已将 4 项食物记入午餐')).toBeVisible();
});
