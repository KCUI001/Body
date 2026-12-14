const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 320, height: 568 }, timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const press = (page, name) => page.getByRole('button', { name, exact: true }).click();
const pane = (page, name) => page.getByTestId('tab-' + name);
const scroll = (page, name) => page.getByTestId('scroll-' + name);
const position = (page, name) => scroll(page, name).evaluate((el) => el.scrollTop);
const yesterday = async (page) => {
  await tab(page, '饮食');
  await press(page, '前一天');
  await expect(page.getByText('12月13日', { exact: true })).toBeVisible();
};
const today = async (page) => {
  await expect(page.locator('[data-testid^="tab-"]')).toHaveCount(1);
  await expect(pane(page, '今日')).toBeVisible();
  await tab(page, '饮食');
  await expect(page.getByText(/^今天\s+12月14日$/)).toBeVisible();
  expect(await position(page, '饮食')).toBe(0);
};

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-14T10:00:00+08:00') });
  await openDemo(page);
});

for (const width of [320, 1200]) {
  test(width + ' • 懒挂载，保留日期、卷动与局部展开，隐藏页退出键盘顺序，重按回顶', async ({ page }) => {
    await page.setViewportSize({ width, height: 568 });
    await expect(page.locator('[data-testid^="tab-"]')).toHaveCount(1);
    await yesterday(page);
    await press(page, '营养明细');
    const detail = await page.getByLabel('营养明细').elementHandle();
    const bottom = await scroll(page, '饮食').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
      return el.scrollTop;
    });
    expect(bottom).toBeGreaterThan(0);
    await tab(page, '训练');
    await expect(pane(page, '饮食')).toHaveJSProperty('inert', true);
    await expect(pane(page, '饮食')).toHaveCSS('display', 'none');
    await expect(pane(page, '饮食')).toHaveCSS('pointer-events', 'none');
    await detail.evaluate((el) => el.focus());
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      await expect(page.locator('[inert] :focus')).toHaveCount(0);
    }
    await tab(page, '饮食');
    await expect(pane(page, '饮食')).toHaveJSProperty('inert', false);
    expect(await detail.evaluate((el) => el.isConnected && el.getAttribute('aria-expanded'))).toBe('true');
    await expect(page.getByText('12月13日', { exact: true })).toBeVisible();
    await expect.poll(() => position(page, '饮食')).toBe(bottom);
    await tab(page, '饮食');
    await expect.poll(() => position(page, '饮食')).toBe(0);
    await tab(page, '今日');
    await press(page, '记录晚餐');
    await expect(page.getByLabel('搜索食物')).toBeVisible();
    expect(await position(page, '饮食')).toBe(0);
    await tab(page, '饮食');
    await expect(page.getByText(/^今天\s+12月14日$/)).toBeVisible();
  });
}

async function create(page, name) {
  await press(page, '同意并继续');
  await page.getByLabel('称呼').fill(name);
  for (let i = 0; i < 4; i++) await press(page, '下一步');
  await press(page, name === '小甲' ? '生成我的计划' : '完成家人建档');
  await expect(page.getByLabel('切换档案，当前为' + name)).toBeVisible();
}

test('示例转正、新增与切换家人均销毁所有旧页和历史选择', async ({ page }) => {
  await yesterday(page);
  await tab(page, '训练');
  await press(page, '示例 · 建档');
  await create(page, '小甲');
  await today(page);
  await yesterday(page);
  await tab(page, '今日');
  await press(page, '切换档案，当前为小甲');
  await press(page, '添加家人');
  await create(page, '小乙');
  await today(page);
  await yesterday(page);
  await tab(page, '身体');
  await tab(page, '今日');
  await press(page, '切换档案，当前为小乙');
  await press(page, '切换到小甲');
  await today(page);
});

test('暂停与危险信号接管已访问的页面，恢复后无旧表单', async ({ page }) => {
  await press(page, '示例 · 建档');
  await create(page, '小甲');
  await yesterday(page);
  await press(page, '添加晚餐');
  await page.getByLabel('搜索食物').fill('牛奶');
  await tab(page, '身体');
  await tab(page, '训练');
  await tab(page, '我的');
  await page.getByLabel('使用本机健康档案').click();
  for (const name of ['训练', '今日', '身体', '饮食']) {
    await tab(page, name);
    await expect(page.getByText('已暂停使用健康档案')).toBeVisible();
    await expect(page.getByLabel('问教练')).toHaveCount(0);
  }
  await press(page, '去隐私设置');
  await page.getByLabel('使用本机健康档案').click();
  await tab(page, '饮食');
  await expect(page.getByLabel('搜索食物')).toHaveCount(0);
  await press(page, '问教练');
  await page.getByLabel('教练问题').fill('运动时胸闷');
  await press(page, '发送问题');
  await press(page, '关闭教练');
  for (const name of ['今日', '训练', '饮食', '身体', '我的']) {
    await tab(page, name);
    await expect(page.getByRole('alert').filter({ hasText: '立即停止运动' })).toBeVisible();
    await expect(page.getByLabel('添加晚餐')).toHaveCount(0);
    await expect(page.getByLabel('完成本组')).toHaveCount(0);
  }
});

test('跟练隐藏时停止休息轮询，返回时按绝对时间恢复，重复点击退出子页', async ({ page }) => {
  await page.evaluate(() => {
    const start = window.setInterval,
      stop = window.clearInterval;
    window.restTimers = new Set();
    window.setInterval = (handler, delay, ...args) => {
      const id = start(handler, delay, ...args);
      if (delay === 500) window.restTimers.add(id);
      return id;
    };
    window.clearInterval = (id) => {
      window.restTimers.delete(id);
      stop(id);
    };
  });
  const timers = () => page.evaluate(() => window.restTimers.size);
  await press(page, '开始训练');
  await press(page, '完成本组');
  await expect.poll(timers).toBe(1);
  await tab(page, '今日');
  await expect.poll(timers).toBe(0);
  await page.clock.fastForward(180000);
  await tab(page, '训练');
  await expect(page.getByText('完成本组')).toBeVisible();
  await expect(page.getByText('结束休息')).toHaveCount(0);
  await tab(page, '训练');
  await press(page, '训练日志');
  await tab(page, '训练');
  await expect(page.getByLabel('下一周')).toBeVisible();
});

test('普通切页保留首页预览和食物搜索，跳转时卸载份量弹窗', async ({ page }) => {
  await page.getByLabel(/12月15日.*休息/).click();
  await tab(page, '饮食');
  await press(page, '添加晚餐');
  await page.getByLabel('搜索食物').fill('白米饭');
  await tab(page, '今日');
  await expect(page.getByLabel('查看晚餐')).toBeVisible();
  await tab(page, '饮食');
  await expect(page.getByLabel('搜索食物')).toHaveValue('白米饭');
  await page.getByText('白米饭', { exact: true }).click();
  await expect(page.getByLabel('实际份量（克）')).toBeVisible();
  // Trigger a navigation event even though the modal intercepts pointer taps.
  await page.locator('[role=tab][aria-label="身体"]').evaluate((el) => el.click());
  await expect(pane(page, '身体')).toBeVisible();
  await expect(page.getByTestId('dialog-panel')).toHaveCount(0);
  await tab(page, '饮食');
  await expect(page.getByTestId('dialog-panel')).toHaveCount(0);
});
