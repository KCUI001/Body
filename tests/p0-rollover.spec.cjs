const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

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
      await openDemo(page);
      await new Promise((r) => setTimeout(r, 180));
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

test.describe('饮食页的本地日期', () => {
  test.use({ timezoneId: 'Asia/Taipei' });

  test('F2/F4 • 预览明天至午夜，离线记餐后重开只在新的一天看到这顿饭', async ({ page, context }) => {
    await page.clock.install({ time: new Date('2026-12-14T23:58:00+08:00') });
    await openDemo(page);
    await press(page, '示例 · 建档');
    await press(page, '同意并继续');
    await press(page, '下一步');
    for (let step = 0; step < 6; step++) await press(page, '跳过这一步');
    await expect(page.getByLabel('切换档案，当前为成员 1')).toBeVisible();
    await new Promise((r) => setTimeout(r, 180));
    await page.clock.pauseAt(new Date('2026-12-14T23:59:52+08:00'));
    await page.getByLabel(/12月15日.*休息/).click();
    await page.getByLabel('查看午餐').click();
    await expect(page.getByText('回到今天')).toBeVisible();
    await expect(page.getByLabel('添加晚餐')).toHaveCount(0);
    await context.setOffline(true);
    await page.clock.runFor(8100);
    await expect(page.getByText(/^今天\s+12月15日$/)).toBeVisible();
    await expect(page.getByText('回到今天')).toHaveCount(0);
    await expect(page.getByText('可先看安排，当天再记录。')).toHaveCount(0);
    await page.clock.resume();
    await page.getByLabel('添加晚餐').click();
    await expect(page.getByText(/补记/)).toHaveCount(0);
    await press(page, '白米饭');
    await press(page, '记入晚餐');
    await expect(page.getByText('已记录 195 千卡')).toBeVisible();
    await context.setOffline(false);
    await page.reload();
    await tab(page, '饮食');
    await expect(page.getByText(/^今天\s+12月15日$/)).toBeVisible();
    await expect(page.getByText('已记录 195 千卡')).toBeVisible();
    await page.getByLabel('前一天').click();
    await expect(page.getByText('12月14日', { exact: true })).toBeVisible();
    await expect(page.getByText('已记录 0 千卡')).toBeVisible();
  });

  test('F4 • 系统时钟跳变后立即点回到今天，使用点击时的本地日历', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-14T12:00:00+08:00') });
    await openDemo(page);
    await tab(page, '饮食');
    await page.getByLabel('前一天').click();
    await page.clock.pauseAt(new Date('2026-12-14T12:01:00+08:00'));
    await page.clock.setSystemTime(new Date('2026-12-15T12:00:00+08:00'));
    await press(page, '回到今天');
    await expect(page.getByText(/^今天\s+12月15日$/)).toBeVisible();
  });
});

test('F2-4/F6-4 • 关闭普通提醒不隐藏危险提示，身体和我的仍能查看', async ({ page }) => {
  await openDemo(page);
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

test.describe('隐藏页跨日', () => {
  test.use({ timezoneId: 'Asia/Taipei' });
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-14T23:58:00+08:00') });
    await openDemo(page);
    await new Promise((r) => setTimeout(r, 180));
    await page.clock.pauseAt(new Date('2026-12-14T23:59:52+08:00'));
  });

  test('隐藏跟练保留原日组数，关闭旧教练并回到新今日，历史饮食不前移', async ({ page }) => {
    await press(page, '开始训练');
    await press(page, '完成本组');
    await tab(page, '饮食');
    await page.getByLabel('前一天').click();
    await page.getByLabel('添加晚餐').click();
    await page.getByLabel('问教练').click();
    await expect(page.getByLabel('教练问题')).toBeVisible();
    await page.clock.runFor(8100);
    await expect(page.getByText(/已记的组保留在原日期/)).toBeVisible();
    await expect(page.getByTestId('dialog-panel')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: '今日', selected: true })).toBeVisible();
    await tab(page, '饮食');
    await expect(page.getByText('12月13日', { exact: true })).toBeVisible();
    await expect(page.getByLabel('搜索食物')).toHaveCount(0);
    await tab(page, '训练');
    await press(page, '训练日志');
    await expect(page.getByText(/12月14日.*\s1 组/)).toBeVisible();
  });

  test('隐藏的明日饮食预览在午夜变为可写，今日同步推进', async ({ page }) => {
    await page.getByLabel(/12月15日.*休息/).click();
    await page.getByLabel('查看午餐').click();
    await expect(page.getByLabel('添加午餐')).toHaveCount(0);
    await tab(page, '身体');
    await page.clock.runFor(8100);
    await tab(page, '饮食');
    await expect(page.getByText(/^今天\s+12月15日$/)).toBeVisible();
    await expect(page.getByLabel('添加午餐')).toBeVisible();
    await tab(page, '今日');
    await expect(page.getByLabel('记录午餐')).toBeVisible();
    await expect(page.getByText(/12月15日.*星期二/)).toBeVisible();
  });
});
