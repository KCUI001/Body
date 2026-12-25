const { test, expect } = require('@playwright/test');
const { writeFile } = require('node:fs/promises');

test.use({ timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const press = (page, name) => button(page, name).click();
const tab = (page, name) => page.getByRole('tab', { name, exact: true });

async function saveProfile(page, name, submit) {
  await press(page, '同意并继续');
  await page.getByLabel('称呼', { exact: true }).fill(name);
  await press(page, '女');
  await press(page, '下一步');
  for (const [field, value] of [
    ['年龄', '32'],
    ['身高', '165'],
    ['体重', '60'],
  ]) {
    await page.getByLabel(field, { exact: true }).fill(value);
  }
  for (let i = 0; i < 5; i++) await press(page, '下一步');
  await press(page, submit);
}

async function start(page, hour) {
  await page.clock.install({ time: new Date('2026-12-21T' + hour + ':00:00+08:00') });
  await page.goto('/');
  await press(page, '开始建档');
  await saveProfile(page, '小宁', '生成我的计划');
}

for (const [width, height, hour, meal] of [
  [320, 568, '08', '早餐'],
  [390, 844, '12', '午餐'],
]) {
  test(`${width}×${height} 正式档案带回执时首屏可记餐和开练，返回可续练`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await start(page, hour);
    await expect(page.getByText('档案已更新')).toBeVisible();
    await expect(button(page, meal)).toHaveAttribute('aria-selected', 'true');
    const log = button(page, '记' + meal);
    const train = button(page, '开始训练');
    const bottomTab = tab(page, '今日');
    for (const action of [log, train]) {
      await expect(action).toBeInViewport({ ratio: 1 });
      expect(
        await action.evaluate((el) => {
          const box = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        }),
      ).toBe(true);
    }
    const boxes = {
      viewport: { width, height },
      meal: await log.boundingBox(),
      training: await train.boundingBox(),
      bottomTab: await bottomTab.boundingBox(),
    };
    const layout = info.outputPath('first-screen-layout.json');
    await writeFile(layout, JSON.stringify(boxes, null, 2));
    await info.attach('first-screen-layout', { path: layout, contentType: 'application/json' });
    await page.screenshot({ path: info.outputPath('first-screen.png') });
    await log.click();
    await expect(page.getByLabel('搜索食物')).toBeVisible();
    await expect(page.getByRole('heading', { name: '记录' + meal, exact: true })).toBeVisible();
    await bottomTab.click();
    await train.click();
    await press(page, '完成本组');
    await bottomTab.click();
    await expect(button(page, '继续训练')).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(/已完成 1 \/ \d+ 组/)).toBeVisible();
    await press(page, '继续训练');
    await expect(page.getByText(/全课已做 1 \/ \d+ 组/)).toBeVisible();
  });
}

test('今日和我的打开同一列表，仅当前成员可管理，取消删除后重启保留成员', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page, '18');
  await tab(page, '我的').click();
  await press(page, '家人管理');
  await press(page, '添加家人');
  await saveProfile(page, '阿岚', '完成家人建档');

  const panel = page.getByTestId('member-popover');
  const current = () => panel.getByRole('button', { name: '当前档案，阿岚，管理', exact: true });
  await press(page, '切换档案，当前为阿岚');
  await expect(current()).toContainText('管理');
  await expect(panel.getByRole('button', { name: '切换到小宁' })).toContainText('切换');
  await expect(panel.getByRole('button', { name: /删除/ })).toHaveCount(0);
  await current().click();
  await expect(tab(page, '我的')).toHaveAttribute('aria-selected', 'true');
  await expect(button(page, '编辑档案')).toBeVisible();
  await press(page, '修改称呼与头像');
  await page.getByLabel('称呼', { exact: true }).fill('小岚');
  await press(page, '保存称呼与头像');
  await press(page, '家人管理');
  await press(page, '当前档案，小岚，管理');
  await press(page, '删除当前档案');
  await expect(page.getByText('永久删除「小岚」？')).toBeVisible();
  await expect(page.getByText(/档案、草稿、训练、饮食和身体记录都将删除/)).toBeVisible();
  await press(page, '取消');
  await press(page, '家人管理');
  await press(page, '切换到小宁');
  await expect(button(page, '切换档案，当前为小宁')).toBeVisible();
  await page.reload();
  await press(page, '切换档案，当前为小宁');
  await expect(panel.getByRole('button', { name: '切换到小岚' })).toBeVisible();
});
