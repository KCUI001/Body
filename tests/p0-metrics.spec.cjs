const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 320, height: 720 } });

const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const press = (page, text) => page.getByText(text, { exact: true }).first().click();

async function saveWeight(page, value, previousDay = false) {
  await press(page, '记数据');
  if (previousDay) await page.getByLabel('前一天').click();
  await page.getByLabel('体重，单位 kg').fill(value);
  await press(page, '保存记录');
  await expect(page.getByTestId('dialog-panel')).toHaveCount(0);
}

test('F5-2 • 离线补记同一体重可核对目标，展开不改档案，最新值改变后收起', async ({ page, context }) => {
  await openDemo(page);
  await press(page, '示例 · 建档');
  await press(page, '同意并继续');
  await press(page, '女');
  await press(page, '下一步');
  for (const [name, value] of [
    ['年龄', '26'],
    ['身高', '168'],
    ['体重', '59'],
  ]) {
    await page.getByLabel(name, { exact: true }).fill(value);
  }
  for (let i = 0; i < 5; i++) await press(page, '下一步');
  await press(page, '生成我的计划');
  await tab(page, '身体');
  await expect(page.getByText(/这段时间只记了 1 次体重/)).toBeVisible();
  const review = page.getByLabel('核对热量目标', { exact: true });
  await expect(review).toHaveCount(0);
  await context.setOffline(true);
  await saveWeight(page, '59', true);
  await expect(review).toBeVisible();
  const state = () => page.evaluate(() => localStorage.getItem('@body:local:v3'));
  const before = await state();
  await review.click();
  await expect(page.getByText(/未据此调整目标/)).toBeVisible();
  await expect(page.getByText(/训练日 2060 千卡.*休息日 1960 千卡/)).toBeVisible();
  await expect(review).toHaveAttribute('aria-expanded', 'true');
  expect(await state()).toBe(before);
  await context.setOffline(false);
  await page.reload();
  await tab(page, '身体');
  await expect(review).toHaveAttribute('aria-expanded', 'false');
  await saveWeight(page, '59.2');
  await expect(review).toHaveCount(0);
});

test('F5-2/3 • 危险信号优先，身体页不再提供热量复核，更新限制不会解除暂停', async ({ page }) => {
  await openDemo(page);
  await tab(page, '身体');
  await saveWeight(page, '59', true);
  await page.getByLabel('核对热量目标', { exact: true }).click();
  await page.getByLabel('问教练').click();
  await page.getByLabel('教练问题').fill('膝盖很疼，还能深蹲吗？');
  await page.getByLabel('发送问题').click();
  await page.getByLabel('关闭教练').click();
  await expect(page.getByLabel('核对热量目标', { exact: true })).toHaveCount(0);
  await press(page, '更新限制');
  await expect(page.getByText(/更改部位记录不会解除安全暂停/)).toBeVisible();
  await press(page, '膝');
  await press(page, '轻度');
  await press(page, '保存限制');
  await tab(page, '今日');
  await expect(page.getByText('已暂停训练和饮食建议')).toBeVisible();
});
