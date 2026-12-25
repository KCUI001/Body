const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 390, height: 844 } });
const press = (p, text) => p.getByText(text, { exact: true }).first().click();
const tab = (p, name) => p.getByRole('tab', { name, exact: true }).click();
const enter = (p, name, value) => p.getByLabel(name, { exact: true }).fill(value);
const see = (p, text) => expect(p.getByText(text, { exact: true }).first()).toBeVisible();

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await see(page, '开始训练');
});

test('建档、断点续填、训练反馈、导出和删除', async ({ page: p }) => {
  await press(p, '示例 · 建档');
  await press(p, '同意并继续');
  await enter(p, '称呼', '小夏');
  await press(p, '女');
  await press(p, '下一步');
  await enter(p, '年龄', '30');
  await enter(p, '身高', '169');
  await enter(p, '体重', '62.5');
  await press(p, '下一步');
  await press(p, '增肌');
  await press(p, '下一步');
  await see(p, '每周能抽出多少时间？');
  await p.reload();
  await press(p, '继续填写');
  await see(p, '每周能抽出多少时间？');
  await press(p, '25');
  await press(p, '下一步');
  await press(p, '下一步');
  await press(p, '下一步');
  await enter(p, '过敏和忌口', '花生');
  await press(p, '生成我的计划');
  await see(p, '25 分钟');
  await expect(p.getByText('1,136', { exact: true })).toHaveCount(0);
  await p.getByRole('checkbox', { name: '饮水' }).click();
  await press(p, '开始训练');
  await press(p, '完成本组');
  await see(p, '结束休息');
  await p.reload();
  await expect(p.getByRole('checkbox', { name: '饮水' })).toBeChecked();
  await press(p, '继续训练');
  await press(p, '结束休息');
  await press(p, '提前结束');
  await press(p, '很累');
  await press(p, '没有不适，结束训练');
  await see(p, '训练已结束');
  await tab(p, '我的');
  const [dl] = await Promise.all([p.waitForEvent('download'), press(p, '导出我的数据')]);
  const data = JSON.parse(await require('node:fs/promises').readFile(await dl.path(), 'utf8')).data;
  expect(data.profile.name).toBe('小夏');
  expect(data.profile.allergies).toEqual(['花生']);
  expect(Object.values(data.training.logs)[0].fatigue).toBe('很累');
  expect(data.food.log).toEqual({});
  await press(p, '删除当前档案');
  await press(p, '确认永久删除');
  await see(p, '开始建档');
  await p.reload();
  await see(p, '开始建档');
});
test('快记一餐、追加和身体数据回看', async ({ page: p }) => {
  await p.getByLabel('记录晚餐').click();
  await enter(p, '搜索食物', '白米饭');
  await press(p, '白米饭');
  await press(p, '记入晚餐');
  await p.getByLabel('添加晚餐').click();
  await press(p, '白米饭');
  await see(p, '替换整餐');
  await press(p, '追加到晚餐');
  await tab(p, '今日');
  await see(p, '1,526');
  await tab(p, '身体');
  await press(p, '记数据');
  await enter(p, '体重，单位 kg', '60.8');
  await press(p, '保存记录');
  await expect(p.getByText(/60\.8\s*kg/).first()).toBeVisible();
  await p.reload();
  await press(p, '先看示例');
  await see(p, '1,136');
});
test('跟练中问教练，危险信号停止两类计划', async ({ page: p }) => {
  await press(p, '开始训练');
  await p.getByLabel('问教练').click();
  await press(p, '想换个动作');
  await press(p, '换成坐姿起立');
  await see(p, '坐姿起立');
  await p.getByLabel('问教练').click();
  await enter(p, '教练问题', '胸闷气促，能继续训练吗？');
  await p.getByLabel('发送问题').click();
  await p.getByLabel('关闭教练').click();
  await see(p, '已暂停训练和饮食建议');
  await tab(p, '饮食');
  await see(p, '已暂停训练和饮食建议');
  await expect(p.getByLabel('添加早餐')).toHaveCount(0);
});
test('训练中遇到疼痛，立即停止，严重情况持续拦截', async ({ page: p }) => {
  await press(p, '开始训练');
  await press(p, '疼痛或不适');
  await see(p, '已停止训练');
  await expect(p.getByText('完成本组')).toHaveCount(0);
  await press(p, '膝');
  await press(p, '剧烈');
  await see(p, '已暂停训练和饮食建议');
  await tab(p, '今日');
  await expect(p.getByText('开始训练')).toHaveCount(0);
  await tab(p, '身体');
  await expect(p.getByText(/重度.*受限/)).toBeVisible();
});

test('校验建档数据，保留通用计划和隐私开关', async ({ page: p }) => {
  await press(p, '示例 · 建档');
  await press(p, '同意并继续');
  await press(p, '下一步');
  await enter(p, '身高', '999');
  await press(p, '下一步');
  await expect(p.getByText(/请核对身高/)).toBeVisible();
  await enter(p, '身高', '');
  for (let i = 0; i < 6; i++) await press(p, '跳过这一步');
  await expect(p.getByText(/待补充/)).toBeVisible();
  await expect(p.getByText(/还可摄入/)).toHaveCount(0);
  await tab(p, '我的');
  await p.getByLabel('使用本机健康档案').click();
  await tab(p, '今日');
  await see(p, '已暂停使用健康档案');
  await p.reload();
  await see(p, '已暂停使用健康档案');
  await press(p, '去隐私设置');
  await p.getByLabel('使用本机健康档案').click();
  await tab(p, '今日');
  await see(p, '开始训练');
});

test('旧版档案回填，未成年人不生成饮食和训练目标', async ({ page: p }) => {
  await p.evaluate(() =>
    localStorage.setItem(
      '@fitlife:user_data',
      JSON.stringify({
        gender: 'male',
        height: '180',
        weight: '68',
        age: '16',
        frequency: '5+',
        diet: 'normal',
        goal: 'lose',
      }),
    ),
  );
  await p.reload();
  await press(p, '继续填写');
  await press(p, '同意并继续');
  await press(p, '下一步');
  await expect(p.getByLabel('年龄')).toHaveValue('16');
  for (let i = 0; i < 5; i++) await press(p, '下一步');
  await press(p, '生成我的计划');
  await see(p, '已暂停训练和饮食建议');
  await p.reload();
  await see(p, '已暂停训练和饮食建议');
  await tab(p, '我的');
  await expect(p.getByText(/每周 5 天/)).toBeVisible();
});
test('训练与休息首页无大图，首屏可见主行动和饮食余量', async ({ page: p }) => {
  const hero = p.locator('img[src*="run."], img[src*="rest."]');
  for (const width of [320, 390, 768, 1440]) {
    await p.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await expect(p.getByLabel('切换档案，当前为示例体验')).toBeInViewport();
    const start = p.getByText('开始训练', { exact: true });
    expect(await start.evaluate((el) => el.getBoundingClientRect().right <= innerWidth)).toBe(true);
    await expect(p.getByRole('heading', { name: '记这一餐' })).toBeInViewport();
    await expect(p.getByText('开始训练', { exact: true })).toBeInViewport();
    await expect(p.getByText('已摄入 1,136 千卡 · 还可摄入 924 千卡', { exact: true })).toBeInViewport();
    await expect(hero).toHaveCount(0);
    await p
      .getByLabel(/日.*休息$/)
      .first()
      .click();
    await expect(p.getByText('休息日', { exact: true })).toBeInViewport();
    await expect(p.getByText('查看周计划', { exact: true })).toBeInViewport();
    const remaining = p.getByText('已摄入 0 千卡 · 还可摄入 1,960 千卡', { exact: true });
    await expect(remaining.or(p.getByText('还可摄入 1,960 千卡', { exact: true })).first()).toBeInViewport();
    await expect(hero).toHaveCount(0);
    await press(p, '回到今天');
  }
});
