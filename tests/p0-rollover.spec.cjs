const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const press = (page, text) => page.getByText(text, { exact: true }).first().click();

for (const [timezoneId, offset] of [
  ['Asia/Taipei', '+08:00'],
  ['America/Los_Angeles', '-08:00'],
]) {
  test.describe(timezoneId, () => {
    test.use({ timezoneId });
    test('F2-1/F3-3 • 离线跨年关闭旧课，上一日的实际组数只留在日志', async ({ page, context }) => {
      const time = new Date('2026-12-31T23:58:00' + offset);
      await page.clock.install({ time });
      await page.goto('/');
      await page.clock.pauseAt(new Date('2026-12-31T23:59:52' + offset));
      await context.setOffline(true);
      await press(page, '开始训练');
      await press(page, '完成本组');
      await expect(page.getByText('结束休息')).toBeVisible();
      await page.clock.runFor(8100);
      await expect(page.getByText(/已按档案更新今日安排/)).toBeVisible();
      await expect(page.getByText('休息日', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('完成本组')).toHaveCount(0);
      await tab(page, '训练');
      await press(page, '训练日志');
      const old = page.getByText(/12月31日.*\s1 组/);
      await expect(old).toHaveCount(1);
      await old.click();
      await expect(page.getByText(/整课记录 1 \/ 12 组/)).toBeVisible();
    });
  });
}

test('F2-4/F6-4 • 关闭普通提醒不隐藏危险提示，身体和我的仍能查看', async ({ page }) => {
  await page.goto('/');
  await press(page, '先热身，疼痛时停下。');
  await press(page, '不再提示这一条');
  await page.getByLabel('问教练').click();
  await page.getByLabel('教练问题').fill('运动时胸闷');
  await page.getByLabel('发送问题').click();
  await page.getByLabel('关闭教练').click();
  for (const name of ['今日', '训练', '饮食', '身体', '我的']) {
    await tab(page, name);
    await expect(page.getByRole('alert').filter({ hasText: '立即停止运动' })).toBeVisible();
    await expect(page.getByText('不再提示这一条')).toHaveCount(0);
    await expect(page.getByText('目标怎么算？')).toHaveCount(0);
  }
});
