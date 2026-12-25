const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
const text = (page, value) => page.getByText(value, { exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-07T19:00:00+08:00') });
  await openDemo(page);
  await expect(text(page, '开始训练')).toBeVisible();
});

test('窄屏首屏显示课程和热量，首页与饮食页的三餐及练休目标一致', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(text(page, '全身力量训练')).toBeInViewport();
  await expect(text(page, '已摄入 1,136 千卡 · 还可摄入 924 千卡')).toBeInViewport({ ratio: 1 });
  await expect(text(page, '目标 2,060 千卡')).toBeVisible();
  await expect(text(page, '78.7 克')).toBeVisible();
  const meals = { 早餐: '470 / 618', 午餐: '666 / 824', 晚餐: '0 / 618' };
  for (const [name, amount] of Object.entries(meals)) {
    await expect(page.getByLabel('记录' + name)).toContainText(amount);
  }
  await text(page, '饮食详情').click();
  for (const amount of Object.values(meals)) await expect(text(page, amount + ' 千卡')).toBeVisible();
  await expect(text(page, '训练日 · 已摄入 1136 / 2060 千卡')).toBeInViewport();
  for (const value of ['还剩 924 千卡', '78.7 / 98 克', '124.4 / 271 克', '35.7 / 65 克'])
    await expect(text(page, value)).toBeInViewport();
  await expect(page.getByText(/^还剩 [\d.]+ 克$/)).toHaveCount(0);
  const breakfast = page.getByLabel(/^早餐，4 项/);
  await expect(breakfast).toContainText('燕麦');
  await expect(breakfast.getByText('等 4 项')).toBeVisible();
  const details = page.getByLabel('营养明细');
  await expect(details).toHaveAttribute('aria-expanded', 'false');
  await details.click();
  await expect(text(page, '训练日 2060 千卡 · 碳水 271 克')).toBeVisible();
  await expect(text(page, '休息日 1960 千卡 · 碳水 246 克')).toBeVisible();
  await expect(page.getByText(/给训练提供能量.*100 千卡.*25 克碳水/)).toBeVisible();
  await page.getByLabel('前一天').click();
  await expect(text(page, '休息日 · 已摄入 0 / 1960 千卡')).toBeVisible();
  await expect(text(page, '0 / 784 千卡')).toBeVisible();
  await expect(text(page, '0 / 246 克')).toBeVisible();
});

test('热量显示超额，宏量显示实际值与目标，删除餐次后同步还原', async ({ page }) => {
  await page.getByLabel('记录晚餐').click();
  await text(page, '白米饭').click();
  await page.getByLabel('实际份量（克）').fill('1200');
  await text(page, '记入晚餐').click();
  for (const value of ['超出 636 千卡', '111 / 98 克', '462.4 / 271 克', '39 / 65 克']) {
    await expect(text(page, value)).toBeVisible();
  }
  await tab(page, '今日');
  await expect(page.getByLabel('记录晚餐')).toContainText('1560 / 618');
  await text(page, '饮食详情').click();
  await text(page, '晚餐').click();
  await page.getByLabel('修改白米饭，1200克').click();
  await text(page, '删除这条记录').click();
  await text(page, '确认删除').click();
  await expect(text(page, '还剩 924 千卡')).toBeVisible();
  await expect(page.getByText(/超出/)).toHaveCount(0);
});

test('缺项可补填，未估算时记餐仍显示实际摄入，不给出练休差额', async ({ page }) => {
  await text(page, '示例 · 建档').click();
  await text(page, '同意并继续').click();
  await text(page, '女').click();
  await text(page, '下一步').click();
  await page.getByLabel('年龄').fill('28');
  await text(page, '下一步').click();
  for (let i = 0; i < 5; i++) await text(page, '跳过这一步').click();
  await expect(text(page, '档案待补充 · 已填 25%')).toBeVisible();
  await expect(text(page, '暂无营养目标，仅显示实际摄入。')).toBeVisible();
  await expect(text(page, '身高、体重、运动目标、训练条件、健康限制、饮食偏好')).toBeVisible();
  await expect(page.getByLabel('记录早餐')).toContainText('未记录');
  await text(page, '去补填').click();
  await text(page, '下一步').click();
  await expect(page.getByLabel('年龄')).toHaveValue('28');
  await text(page, '返回').click();
  await page.getByLabel('记录早餐').click();
  await text(page, '白米饭').click();
  await text(page, '记入早餐').click();
  await expect(text(page, '已记录 195 千卡')).toBeVisible();
  await expect(text(page, '42.3 克')).toBeVisible();
  await page.getByLabel('营养明细').click();
  await expect(page.getByText(/还剩|超出|训练日|休息日|\d+ \/ \d+ 千卡/)).toHaveCount(0);
  await tab(page, '今日');
  await expect(page.getByLabel('记录早餐')).toContainText('195');
  await expect(page.getByText(/还可摄入|目标 [\d,]+ 千卡/)).toHaveCount(0);
});

test('未来休息日仅预览，离线跨午夜关闭旧餐次并按本地日期切换目标', async ({ page }) => {
  await page.getByLabel(/12月8日.*休息/).click();
  await expect(text(page, '给身体一点恢复时间。')).toBeVisible();
  await expect(text(page, '目标 1,960 千卡')).toBeInViewport();
  await expect(page.getByLabel('查看午餐')).toContainText('784');
  await page.getByLabel('查看午餐').click();
  await expect(text(page, '目标 784 千卡')).toBeVisible();
  await expect(page.getByLabel('添加午餐')).toHaveCount(0);
  await tab(page, '今日');
  await page.getByLabel('记录晚餐').click();
  await text(page, '白米饭').click();
  await page.context().setOffline(true);
  await page.clock.fastForward('05:00:30');
  await expect(text(page, '记入晚餐')).toHaveCount(0);
  await expect(text(page, '休息日 · 已摄入 0 / 1960 千卡')).toBeVisible();
  await page.getByLabel('前一天').click();
  await expect(text(page, '训练日 · 已摄入 1136 / 2060 千卡')).toBeVisible();
});

for (const width of [320, 390]) {
  test(`${width} • 首页快捷入口可记体重和选餐，训练主操作在窄屏首屏内`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    const action = (name) => page.getByRole('button', { name, exact: true });
    for (const name of ['记晚餐', '开始训练']) await expect(action(name)).toBeInViewport({ ratio: 1 });
    await expect(action('晚餐')).toHaveAttribute('aria-selected', 'true');
    await text(page, '记体重').click();
    await expect(text(page, '记录身体数据')).toBeVisible();
    await page.getByLabel('关闭', { exact: true }).click();
    await action('加餐').click();
    await action('记加餐').click();
    await expect(page.getByLabel('搜索食物')).toBeVisible();
    await tab(page, '今日');
    await text(page, '开始训练').click();
    await expect(text(page, '疼痛或不适')).toBeInViewport();
    await expect(text(page, '完成本组')).toBeInViewport({ ratio: 1 });
  });
}
