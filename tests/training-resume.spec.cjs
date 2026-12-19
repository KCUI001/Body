const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const press = (page, name) => button(page, name).click();
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const reps = (page) => page.getByLabel('实际次数');
const kg = (page) => page.getByLabel('总负重（kg）');

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-14T12:00:00+08:00') });
  await openDemo(page);
});

async function edit(page) {
  await reps(page).fill('13');
  await kg(page).fill('7.5');
}

async function secondSet(page) {
  await press(page, '开始训练');
  await press(page, '完成本组');
  await press(page, '结束休息');
  await expect(page.getByText('第 2 / 2 组')).toBeVisible();
  await edit(page);
}

async function expectDefaults(page) {
  await expect(reps(page)).toHaveValue('8');
  await expect(kg(page)).toHaveValue('0');
}

for (const entry of ['底栏训练', '今日继续训练']) {
  test(entry + '保留第二组草稿，连点只新增一组并在日志显示实际输入', async ({ page }) => {
    await secondSet(page);
    await tab(page, '今日');
    await expect(page.getByText('1 / 12 组', { exact: true })).toBeVisible();
    if (entry === '底栏训练') await tab(page, '训练');
    else await press(page, '继续训练');

    await expect(page.getByText('全课已做 1 / 12 组')).toBeVisible();
    await expect(page.getByText('第 2 / 2 组')).toBeVisible();
    await expect(reps(page)).toHaveValue('13');
    await expect(kg(page)).toHaveValue('7.5');
    await button(page, '完成本组').evaluate((el) => {
      el.click();
      el.click();
    });
    await expect(page.getByText('全课已做 2 / 12 组')).toBeVisible();
    await press(page, '结束休息');
    await expectDefaults(page);
    await press(page, '查看训练日志');
    await page.getByText(/12月14日.*\s2 组/).click();
    await expect(page.getByText(/整课记录 2 \/ 12 组/)).toBeVisible();
    await expect(page.getByText('8 次', { exact: true })).toBeVisible();
    await expect(page.getByText('7.5 kg × 13 次', { exact: true })).toBeVisible();
  });
}

test('未记首组时保留未输完的负重及校验', async ({ page }) => {
  await press(page, '开始训练');
  await reps(page).fill('13');
  await kg(page).fill('7.');
  await tab(page, '今日');
  await press(page, '开始训练');
  await expect(reps(page)).toHaveValue('13');
  await expect(kg(page)).toHaveValue('7.');
  await expect(button(page, '完成本组')).toBeDisabled();
});

test('未记首组前课程变化，即使首个动作相同也重置输入', async ({ page }) => {
  await press(page, '开始训练');
  await expect(page.getByText('徒手深蹲')).toBeVisible();
  await edit(page);
  await tab(page, '身体');
  for (const name of ['更新限制', '肩', '轻度', '保存限制']) await press(page, name);
  await expect(page.getByTestId('dialog-panel')).toHaveCount(0);
  await tab(page, '训练');
  await expect(page.getByText('调整后的训练')).toBeVisible();
  await expect(page.getByText('徒手深蹲')).toBeVisible();
  await expectDefaults(page);
});

test('从今日续练仍按原截止时间休息，到时显示下一组', async ({ page }) => {
  await page.clock.pauseAt(new Date('2026-12-14T12:01:00+08:00'));
  await press(page, '开始训练');
  await press(page, '完成本组');
  await expect(page.getByText('2:00', { exact: true })).toBeVisible();
  await tab(page, '今日');
  await page.clock.fastForward(15000);
  await press(page, '继续训练');
  await expect(page.getByText('1:45', { exact: true })).toBeVisible();
  await expect(reps(page)).toHaveCount(0);
  await tab(page, '今日');
  await page.clock.fastForward(105000);
  await press(page, '继续训练');
  await expect(button(page, '结束休息')).toHaveCount(0);
  await expect(page.getByText('第 2 / 2 组')).toBeVisible();
  await expectDefaults(page);
});

test('换动作再换回、撤销上一组均不带回失效输入', async ({ page }) => {
  await secondSet(page);
  for (const action of ['坐姿起立', '徒手深蹲']) {
    await press(page, '换动作');
    await press(page, '换成' + action);
    await expect(page.getByText(action, { exact: true })).toBeVisible();
    await expectDefaults(page);
    await edit(page);
  }
  await press(page, '撤销上一组');
  await expect(page.getByText('第 1 / 2 组')).toBeVisible();
  await expectDefaults(page);
});

test('切换成员再切回、暂停档案和重载仅恢复已记的组', async ({ page }) => {
  const create = async (name, submit) => {
    await press(page, '同意并继续');
    await page.getByLabel('称呼').fill(name);
    for (let i = 0; i < 4; i++) await press(page, '下一步');
    await press(page, submit);
    await expect(button(page, '切换档案，当前为' + name)).toBeVisible();
  };
  await press(page, '示例 · 建档');
  await create('小甲', '生成我的计划');
  await secondSet(page);
  await tab(page, '今日');
  await press(page, '切换档案，当前为小甲');
  await press(page, '添加家人');
  await create('小乙', '完成家人建档');
  await secondSet(page);
  await tab(page, '今日');
  await press(page, '切换档案，当前为小乙');
  await press(page, '切换到小甲');
  await expect(button(page, '切换档案，当前为小甲')).toBeVisible();
  await press(page, '继续训练');
  await expect(page.getByText('第 2 / 2 组')).toBeVisible();
  await expectDefaults(page);
  await edit(page);
  await tab(page, '我的');
  await page.getByLabel('使用本机健康档案').click();
  await tab(page, '训练');
  await expect(page.getByText('已暂停使用健康档案')).toBeVisible();
  await press(page, '去隐私设置');
  await page.getByLabel('使用本机健康档案').click();
  await tab(page, '今日');
  await press(page, '继续训练');
  await expectDefaults(page);
  await edit(page);
  await page.reload();
  await press(page, '继续训练');
  await expect(page.getByText('第 2 / 2 组')).toBeVisible();
  await expectDefaults(page);
});

test('隐藏跟练跨日后重访原日，第二组草稿失效', async ({ page }) => {
  await secondSet(page);
  await tab(page, '今日');
  await page.clock.fastForward(12 * 60 * 60 * 1000);
  await expect(page.getByText(/已记的组保留在原日期/)).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-12-14T12:10:00+08:00'));
  await page.clock.fastForward(16000);
  await press(page, '继续训练');
  await expect(page.getByText('全课已做 1 / 12 组')).toBeVisible();
  await expectDefaults(page);
});

test('系统时间跳到次日，轮询前从底栏返回也只读', async ({ page }) => {
  await secondSet(page);
  await tab(page, '今日');
  await page.clock.pauseAt(new Date('2026-12-14T12:01:00+08:00'));
  await page.clock.setSystemTime(new Date('2026-12-15T12:01:00+08:00'));
  await tab(page, '训练');
  await expect(page.getByText('往期记录请查看日志')).toBeVisible();
  await expect(reps(page)).toHaveCount(0);
  await expect(kg(page)).toHaveCount(0);
  await expect(button(page, '完成本组')).toHaveCount(0);
});

for (const end of ['提前结束', '疼痛或不适']) {
  test(end + '后查看记录只保留第一组', async ({ page }) => {
    await secondSet(page);
    await press(page, end);
    if (end === '提前结束') await press(page, '没有不适，结束训练');
    else {
      await press(page, '肩');
      await press(page, '轻微');
    }
    await tab(page, '今日');
    await press(page, '查看记录');
    await expect(page.getByText(/已记录 1 \/ 12 组/)).toBeVisible();
    await expect(reps(page)).toHaveCount(0);
    await expect(button(page, '完成本组')).toHaveCount(0);
  });
}

test('危险信号拦截隐藏的跟练，两个入口均不可继续', async ({ page }) => {
  await secondSet(page);
  await tab(page, '今日');
  await press(page, '问教练');
  await page.getByLabel('教练问题').fill('运动时胸闷');
  await press(page, '发送问题');
  await press(page, '关闭教练');
  await expect(button(page, '继续训练')).toHaveCount(0);
  await tab(page, '训练');
  await expect(page.getByRole('alert').filter({ hasText: '立即停止运动' })).toBeVisible();
  await expect(reps(page)).toHaveCount(0);
  await expect(button(page, '完成本组')).toHaveCount(0);
});
