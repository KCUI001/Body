const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 390, height: 844 } });
test('食物库分批显示，排序和搜索针对全部结果并重置页数', async ({ page }) => {
  await openDemo(page);
  await page.getByLabel('记录晚餐').click();
  const rows = page.getByText(/千卡　蛋白质/);
  const more = page.getByText('显示更多食物', { exact: true });
  await expect(rows).toHaveCount(16);
  await more.click();
  await expect(rows).toHaveCount(32);
  await more.click();
  await expect(rows).toHaveCount(44);
  await expect(more).toHaveCount(0);
  await page.getByText('热量低', { exact: true }).click();
  await expect(rows).toHaveCount(16);
  await expect(rows.first()).toContainText('1 千卡');
  await page.getByText('常用', { exact: true }).click();
  await expect(page.getByText('绿茶（无糖）')).toHaveCount(0);
  await more.click();
  await page.getByLabel('搜索食物').fill('绿茶');
  await expect(rows).toHaveCount(1);
  await page.getByLabel('清空搜索').click();
  await expect(rows).toHaveCount(16);
  await page.getByLabel('搜索食物').fill('绿茶');
  await page.getByText('绿茶（无糖）').click();
  await expect(page.getByText('记入晚餐')).toBeVisible();
});
