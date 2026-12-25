const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 320, height: 680 }, timezoneId: 'Asia/Taipei' });
const panel = (p) => p.getByTestId('dialog-panel');
const tap = (p, text) => p.getByText(text, { exact: true }).click();
const open = (p) => p.getByLabel('问教练', { exact: true }).click();
async function ask(p, text) {
  await p.getByLabel('教练问题').fill(text);
  await p.getByLabel('发送问题').click();
}
async function twice(p, name) {
  await panel(p)
    .getByRole('button', { name, exact: true })
    .evaluate((button) => {
      button.click();
      button.click();
    });
}

test.beforeEach(async ({ page }) => {
  // Local Saturday, still Friday in UTC.
  await page.clock.install({ time: new Date('2026-12-12T00:30:00+08:00') });
  await openDemo(page);
  await expect(page.getByLabel('问教练', { exact: true })).toBeVisible();
});

test('教练按本地日期补记加餐，取消不写，连点只写一次，追加和替换须确认', async ({ page: p }) => {
  await p.getByRole('tab', { name: '饮食' }).click();
  await p.getByLabel('前一天').click();
  await p.getByLabel('添加加餐').click();
  await open(p);
  await expect(panel(p)).toContainText(/12月11日.*记录加餐/);
  await tap(panel(p), '加餐记了什么？');
  await expect(panel(p)).toContainText('加餐还没有记录');
  await expect(panel(p)).toContainText('热量已记 0 千卡');
  await ask(p, '白米饭');
  await tap(panel(p), '查看依据');
  await expect(panel(p)).toContainText('USDA SR Legacy 2018，编号 169757');
  await expect(panel(p)).toContainText('2026-12-11');
  await tap(panel(p), '收起依据');
  await tap(panel(p), '记入加餐 · 确认份量');
  await expect(p.getByLabel('实际份量（克）')).toHaveValue('150');
  await p.getByLabel('关闭', { exact: true }).click();
  await expect(panel(p)).toContainText('你问：白米饭');
  await expect(panel(p)).toContainText('加餐还没有记录');
  await twice(p, '记入加餐 · 确认份量');
  const grams = p.getByLabel('实际份量（克）');
  await grams.fill('0');
  await expect(panel(p).getByRole('button', { name: '记入加餐' })).toBeDisabled();
  await grams.fill('100');
  await twice(p, '记入加餐');
  await expect(p.getByLabel('加餐，1 项，130 千卡', { exact: true })).toBeVisible();
  await open(p);
  await ask(p, '加餐吃了香蕉');
  await expect(panel(p)).toContainText('加餐已记 130 千卡');
  await ask(p, '依据是什么？');
  await expect(panel(p)).toContainText('加餐 · 白米饭 100 克');
  await tap(panel(p), '记入加餐 · 确认份量');
  await grams.fill('100');
  await twice(p, '追加到加餐');
  await expect(p.getByLabel('加餐，2 项，219 千卡')).toBeVisible();
  await p.getByLabel('添加加餐').click();
  await open(p);
  await ask(p, '豆腐');
  await tap(panel(p), '记入加餐 · 确认份量');
  await tap(panel(p), '替换整餐');
  await expect(panel(p)).toContainText('原来的 2 条记录会被移除');
  await tap(panel(p), '取消');
  await expect(panel(p)).toContainText('加餐已有 2 项');
  await tap(panel(p), '替换整餐');
  await tap(panel(p), '确认替换');
  await expect(p.getByLabel('加餐，1 项，76 千卡')).toBeVisible();
  await tap(p, '回到今天');
  await open(p);
  await ask(p, '加餐记了什么？');
  await expect(panel(p)).toContainText('加餐还没有记录');
  await expect(panel(p)).toContainText('热量已记 1136 千卡');
});

for (const allergy of ['牛奶', '']) {
  test(
    '教练识别全麦早餐面包，' + (allergy ? '保留忌口配料提示' : '确认后刷新仍归入晚餐'),
    async ({ page: p }) => {
      await tap(p, '示例 · 建档');
      await tap(p, '同意并继续');
      await tap(p, '下一步');
      for (let step = 0; step < 5; step++) await tap(p, '跳过这一步');
      if (allergy) await p.getByLabel('过敏和忌口').fill(allergy);
      await tap(p, '生成我的计划');
      await p.getByRole('tab', { name: '饮食' }).click();
      await p.getByLabel('添加午餐').click();
      await tap(p, '新建食物');
      await p.getByLabel('食物名称').fill('全麦早餐面包');
      await p.getByLabel('热量（千卡）').fill('330');
      await p.getByLabel('蛋白质（克）').fill('12');
      await p.getByLabel('碳水（克）').fill('57');
      await p.getByLabel('脂肪（克）').fill('6');
      await tap(panel(p), '记入午餐');
      await p.getByLabel('添加晚餐').click();
      await open(p);
      await ask(p, '全麦早餐面包');
      await expect(panel(p)).toContainText('全麦早餐面包（每 100 克）');
      await expect(panel(p)).toContainText('热量 330 千卡');
      await expect(panel(p)).not.toContainText('记入早餐');
      if (allergy) {
        await expect(panel(p)).toContainText('自定义食物，请核对配料');
        await expect(panel(p)).not.toContainText('确认份量');
        await expect(panel(p)).toContainText('查看晚餐食物库');
        return;
      }
      await tap(panel(p), '记入晚餐 · 确认份量');
      await expect(panel(p)).toContainText('全麦早餐面包');
      await expect(p.getByLabel('实际份量（克）')).toHaveValue('100');
      await tap(panel(p), '记入晚餐');
      await expect(p.getByLabel('晚餐，1 项，330 千卡')).toBeVisible();
      await p.reload();
      await p.getByRole('tab', { name: '饮食' }).click();
      await expect(p.getByLabel('午餐，1 项，330 千卡')).toBeVisible();
      await expect(p.getByLabel(/^早餐，/)).toHaveCount(0);
      await p.getByLabel('晚餐，1 项，330 千卡').click();
      await expect(p.getByLabel('修改全麦早餐面包，100克')).toBeVisible();
    },
  );
}

test('跟练追问实际进度，替换连点不反转，诊断和危险信号优先', async ({ page: p }) => {
  await tap(p, '开始训练');
  await tap(p, '完成本组');
  await open(p);
  await ask(p, '怎么做？');
  await expect(panel(p)).toContainText(/徒手深蹲主要练臀腿.*第 2 \/ 2 组/s);
  await tap(panel(p), '查看依据');
  await expect(panel(p)).toContainText('已记录 1 / 12 组');
  await ask(p, '这个动作可以换吗？');
  await twice(p, '换成坐姿起立');
  await expect(panel(p)).toHaveCount(0);
  await expect(p.getByText('坐姿起立', { exact: true }).first()).toBeVisible();
  await open(p);
  await expect(panel(p)).toContainText('跟练 / 坐姿起立');
  await ask(p, '晚餐吃了香蕉蛋糕');
  await expect(panel(p)).toContainText('暂时答不上来');
  await expect(panel(p)).not.toContainText('查看依据');
  await expect(panel(p)).not.toContainText('确认份量');
  await ask(p, '帮我诊断，坐姿起立能换动作吗？');
  await expect(panel(p)).toContainText('我无法诊断');
  await expect(panel(p)).not.toContainText('换成徒手深蹲');
  await ask(p, '胸闷，帮我诊断，还能换动作吗？晚餐吃香蕉');
  await expect(panel(p)).toContainText('立即停止运动');
  await expect(p.getByLabel('教练问题')).toHaveCount(0);
  await p.getByLabel('关闭教练').click();
  await p.getByRole('tab', { name: '饮食' }).click();
  await expect(p.getByText('已暂停训练和饮食建议')).toBeVisible();
  await expect(p.getByLabel('添加晚餐')).toHaveCount(0);
});

test('未来日期只查看，明确指定餐次可覆盖记餐页默认值', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.getByLabel('下一周').click();
  await open(p);
  await expect(panel(p)).toContainText('未来日期只读');
  await ask(p, '晚餐白米饭');
  await expect(panel(p)).toContainText('只能查看');
  await expect(panel(p)).not.toContainText('确认份量');
  await tap(panel(p), '查看饮食');
  await expect(p.getByLabel('添加晚餐')).toHaveCount(0);
  await tap(p, '回到今天');
  await p.getByLabel('添加晚餐').click();
  await open(p);
  await ask(p, '早餐记录白米饭');
  await tap(panel(p), '记入早餐 · 确认份量');
  await expect(panel(p)).toHaveCSS('opacity', '1');
  await expect(panel(p)).toContainText('2026-12-12 · 早餐');
  await expect(panel(p)).toContainText('早餐已有 4 项');
  await expect(panel(p).getByRole('button', { name: '追加到早餐' })).toBeVisible();
});

test('过午夜后旧替换按钮失效，不改写昨天的课程', async ({ page: p }) => {
  await tap(p, '开始训练');
  await open(p);
  await tap(panel(p), '想换个动作');
  const swap = panel(p).getByRole('button', { name: '换成坐姿起立' });
  await expect(swap).toBeVisible();
  await p.clock.setSystemTime(new Date('2026-12-13T00:00:01+08:00'));
  await swap.click();
  await expect(swap).toHaveCount(0);
  await expect(panel(p)).toContainText('跟练 / 徒手深蹲');
  await p.clock.fastForward(16000);
  await expect(panel(p)).toHaveCount(0);
});

test('个人档案里的忌口不直接采纳，缺资料不估目标，暂停后无教练入口', async ({ page: p }) => {
  await tap(p, '示例 · 建档');
  await tap(p, '同意并继续');
  await tap(p, '下一步');
  for (let step = 0; step < 5; step++) await tap(p, '跳过这一步');
  await p.getByLabel('过敏和忌口').fill('牛奶');
  await tap(p, '生成我的计划');
  await p.getByRole('tab', { name: '饮食' }).click();
  await p.getByLabel('添加午餐').click();
  await open(p);
  await ask(p, '全脂牛奶');
  await expect(panel(p)).toContainText('注意忌口或过敏原「牛奶」');
  await expect(panel(p)).toContainText('暂无法估算每日目标');
  await expect(panel(p)).not.toContainText('确认份量');
  await tap(panel(p), '查看午餐食物库');
  await expect(p.getByLabel('搜索食物')).toBeVisible();
  await p.getByRole('tab', { name: '我的' }).click();
  await p.getByLabel('使用本机健康档案').click();
  await expect(p.getByLabel('问教练', { exact: true })).toHaveCount(0);
});

test('今日页选昨日后取消份量核对，原问题和日期仍在', async ({ page: p }) => {
  await p.getByLabel(/^12月11日/).click();
  await open(p);
  await expect(panel(p)).toContainText('示例 · 12月11日');
  await ask(p, '加餐白米饭');
  await tap(panel(p), '记入加餐 · 确认份量');
  await expect(panel(p)).toContainText('2026-12-11 · 加餐');
  await p.getByLabel('关闭', { exact: true }).click();
  await expect(panel(p)).toContainText('你问：加餐白米饭');
  await ask(p, '加餐记了什么？');
  await expect(panel(p)).toContainText('加餐还没有记录');
  await p.getByLabel('关闭教练').click();
  await expect(p.getByRole('tab', { name: '今日', selected: true })).toBeVisible();
  await expect(p.getByLabel(/^12月11日/)).toHaveAttribute('aria-selected', 'true');
});
