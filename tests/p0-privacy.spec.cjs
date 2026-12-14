const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 320, height: 720 } });
const press = (page, text) => page.getByText(text, { exact: true }).first().click();
const profile = (page) => page.getByRole('tab', { name: '我的', exact: true }).click();

test('F1-2 • 可按训练和休息日分别复核热量与三大营养目标', async ({ page }) => {
  await openDemo(page);
  await profile(page);
  await press(page, '目标怎么算？');
  await expect(page.getByText(/身体质量指数 BMI.*20\.9/)).toBeVisible();
  await expect(page.getByText('训练日 2060 千卡')).toBeVisible();
  await expect(page.getByText('休息日 1960 千卡')).toBeVisible();
  for (const carbs of [271, 246]) {
    await expect(page.getByText(new RegExp(`蛋白质 98 克.*脂肪 65 克.*碳水 ${carbs} 克`))).toBeVisible();
  }
  await expect(page.getByText(/Mifflin-St Jeor/)).toBeVisible();
  await expect(page.getByText('公式原文')).toBeVisible();
});

test('F7-3 • 暂停本机档案仍可导出删除，区分未接入的系统能力', async ({ page }) => {
  await openDemo(page);
  await press(page, '示例 · 建档');
  await press(page, '同意并继续');
  for (let i = 0; i < 5; i++) await press(page, '跳过这一步');
  await profile(page);
  await page.getByLabel('使用本机健康档案').click();
  await expect(page.getByText(/仍可导出或删除/)).toBeVisible();
  await expect(page.getByText('导出我的数据')).toBeVisible();
  await expect(page.getByText('删除当前档案')).toBeVisible();
  await expect(page.getByText('目标怎么算？')).toHaveCount(0);
  const access = page.getByLabel('查看系统权限');
  await expect(access).toHaveText('系统权限');
  await access.click();
  for (const phrase of ['不读取设备数据', '不调用相机', '不发送系统通知']) {
    await expect(page.getByText(new RegExp(phrase))).toBeVisible();
  }
  await expect(access).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await expect(page.getByText('已暂停使用健康档案')).toBeVisible();
});
