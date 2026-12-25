const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const avatar = (page) => page.getByRole('button', { name: /^切换档案，当前为/ });
const active = (page, name) => expect(button(page, '切换档案，当前为' + name)).toBeVisible();
const water = (page) => page.getByRole('checkbox', { name: '饮水' });
const input = (page, name) => page.getByLabel(name, { exact: true });
const bodyRecords = (page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('@body:')));

async function create(page, name, age = '32') {
  const adding = await page.getByText('为家人建档', { exact: true }).isVisible();
  await click(page, '同意并继续');
  await expect(input(page, '称呼')).toHaveValue('');
  await input(page, '称呼').fill(name);
  await click(page, '女');
  await click(page, '下一步');
  await input(page, '年龄').fill(age);
  await input(page, '身高').fill('165');
  await input(page, '体重').fill('60');
  for (let i = 0; i < 5; i++) await click(page, '下一步');
  await expect(input(page, '过敏和忌口')).toHaveValue('');
  await click(page, adding ? '完成家人建档' : '生成我的计划');
  await expect(avatar(page)).toBeVisible();
}

async function start(page, name) {
  await page.goto('/');
  await click(page, '开始建档');
  await create(page, name);
}
async function add(page) {
  await tab(page, '今日');
  await avatar(page).click();
  await click(page, '添加家人');
  await expect(button(page, '同意并继续')).toBeVisible();
  await expect(button(page, '先看示例')).toHaveCount(0);
}
async function switchTo(page, name) {
  await tab(page, '今日');
  await avatar(page).click();
  await click(page, '切换到' + name);
  await active(page, name);
}
async function exported(page) {
  await tab(page, '我的');
  const [download] = await Promise.all([page.waitForEvent('download'), click(page, '导出我的数据')]);
  return JSON.parse(await readFile(await download.path(), 'utf8'));
}

test('首次欢迎不写档，示例须主动进入，五步草稿可续填，已建档不再引导', async ({ page: p }) => {
  await p.setViewportSize({ width: 320, height: 568 });
  await p.goto('/');
  await expect(button(p, '开始建档')).toBeInViewport();
  await expect(button(p, '开始训练')).toHaveCount(0);
  await click(p, '开始建档');
  await expect(input(p, '称呼')).toHaveCount(0);
  expect(await bodyRecords(p)).toEqual([]);
  await click(p, '返回');
  await click(p, '先看示例');
  await water(p).click();
  await expect(water(p)).toBeChecked();
  expect(await bodyRecords(p)).toEqual([]);
  await p.reload();
  await click(p, '开始建档');
  await click(p, '同意并继续');
  await input(p, '称呼').fill('小宁');
  await click(p, '下一步');
  await p.reload();
  await click(p, '继续填写');
  await click(p, '上一步');
  await expect(input(p, '称呼')).toHaveValue('小宁');
  for (let i = 0; i < 6; i++) await click(p, '下一步');
  await click(p, '生成我的计划');
  await active(p, '小宁');
  await expect(water(p)).not.toBeChecked();
  await p.reload();
  await active(p, '小宁');
  await expect(button(p, '开始建档')).toHaveCount(0);
});

test('新增家人中断后续填，明确放弃只丢弃新增草稿，原成员的改档草稿仍在', async ({ page: p }) => {
  await start(p, '小宁');
  await tab(p, '我的');
  await click(p, '编辑档案');
  await input(p, '称呼').fill('未完成改名');
  await click(p, '返回');
  await add(p);
  await click(p, '返回');
  await active(p, '小宁');
  await add(p);
  await click(p, '同意并继续');
  await expect(input(p, '称呼')).toHaveValue('');
  await input(p, '称呼').fill('新草稿');
  await p.reload();
  await expect(input(p, '称呼')).toHaveValue('新草稿');
  await click(p, '返回');
  await click(p, '继续填写');
  await click(p, '返回');
  await click(p, '放弃添加');
  await active(p, '小宁');
  await p.reload();
  const saved = await exported(p);
  expect(saved.data.profile.name).toBe('小宁');
  expect(saved.draft.profile.name).toBe('未完成改名');
  expect(await p.evaluate(() => Object.values(localStorage).join(''))).not.toContain('新草稿');
});

test('两人切换、暂停、重启和导出互不串档，删除首人后仍可打开家人，清空后回欢迎页', async ({ page: p }) => {
  await start(p, '小宁');
  await water(p).click();
  await p.getByLabel('记录晚餐').click();
  await p.getByText('白米饭', { exact: true }).click();
  await click(p, '记入晚餐');
  await tab(p, '今日');
  await click(p, '开始训练');
  await click(p, '完成本组');
  await expect(p.getByText('结束休息')).toBeVisible();
  await tab(p, '我的');
  await input(p, '使用本机健康档案').click();
  await add(p);
  await create(p, '阿岚');
  await expect(water(p)).not.toBeChecked();
  await p.reload();
  await active(p, '阿岚');
  const other = await exported(p);
  expect(other.data.profile.name).toBe('阿岚');
  expect(other.data.training.logs).toEqual({});
  expect(other.data.food.log).toEqual({});
  expect(JSON.stringify(other)).not.toContain('小宁');
  await switchTo(p, '小宁');
  await expect(p.getByText('已暂停使用健康档案')).toBeVisible();
  const own = await exported(p);
  expect(Object.keys(own.data.training.logs)).toHaveLength(1);
  expect(Object.values(own.data.food.log)[0].晚餐[0].food.name).toBe('白米饭');
  expect(Object.values(own.data.habits)[0].饮水).toBe(true);
  expect(JSON.stringify(own)).not.toContain('阿岚');
  await click(p, '删除当前档案');
  await expect(p.getByText('永久删除「小宁」？')).toBeVisible();
  await click(p, '取消');
  await click(p, '删除当前档案');
  await click(p, '确认永久删除');
  await active(p, '阿岚');
  await p.reload();
  await active(p, '阿岚');
  expect(await p.evaluate(() => Object.values(localStorage).join(''))).not.toContain('小宁');
  await tab(p, '我的');
  await click(p, '删除当前档案');
  await click(p, '确认永久删除');
  await expect(button(p, '开始建档')).toBeVisible();
  expect(await bodyRecords(p)).toEqual([]);
});

test('宽屏同名成员可区分，受限档案不改变另一人的课程或可见提示', async ({ page: p }) => {
  await p.setViewportSize({ width: 1280, height: 820 });
  await start(p, '同名');
  const pos = await avatar(p).boundingBox();
  expect(pos.x).toBeGreaterThan(218);
  expect(pos.x).toBeLessThan(280);
  expect(pos.y).toBeLessThan(75);
  await add(p);
  await create(p, '同名', '16');
  await active(p, '同名 · 2');
  await expect(p.getByText('已暂停训练和饮食建议')).toBeVisible();
  await switchTo(p, '同名 · 1');
  await expect(button(p, '开始训练')).toBeVisible();
  await expect(p.getByText('已暂停训练和饮食建议')).toHaveCount(0);
  await expect(p.getByText('档案已更新')).toHaveCount(0);
  await switchTo(p, '同名 · 2');
  await expect(button(p, '开始训练')).toHaveCount(0);
  await expect(p.getByText('已暂停训练和饮食建议')).toBeVisible();
});

async function failNextWrite(p) {
  await p.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('@body:')) {
        Storage.prototype.setItem = set;
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return set.call(this, key, value);
    };
  });
}

test('保存失败不能丢弃当前记录换人，重试后快速切换只切换一次', async ({ page: p }) => {
  await start(p, '小宁');
  await add(p);
  await create(p, '阿岚');
  await failNextWrite(p);
  await water(p).click();
  await expect(button(p, '重试保存')).toBeVisible();
  await avatar(p).click();
  await expect(button(p, '切换到小宁')).toBeDisabled();
  await expect(p.getByText(/有记录尚未保存/)).not.toContainText('刷新');
  await click(p, '关闭档案列表');
  await click(p, '重试保存');
  await expect(button(p, '重试保存')).toHaveCount(0);
  await avatar(p).click();
  await failNextWrite(p);
  await click(p, '切换到小宁');
  await expect(p.getByRole('alert')).toContainText('当前仍在使用「阿岚」');
  await expect(button(p, '当前档案，阿岚，管理')).toHaveAttribute('aria-selected', 'true');
  await button(p, '切换到小宁').evaluate((el) => {
    el.click();
    el.click();
  });
  await active(p, '小宁');
  await expect(water(p)).not.toBeChecked();
  await switchTo(p, '阿岚');
  await expect(water(p)).toBeChecked();
});

test('读取损坏的档案时不清空原数据，也不误入首次建档', async ({ page: p }) => {
  await start(p, '小宁');
  await p.evaluate(() => localStorage.setItem('@body:local:v3', '{broken'));
  await p.reload();
  await expect(p.getByText('无法读取本机记录')).toBeVisible();
  await expect(button(p, '开始建档')).toHaveCount(0);
  await expect(button(p, '确认永久删除')).toHaveCount(0);
  await click(p, '重新读取');
  await expect(p.getByText('无法读取本机记录')).toBeVisible();
  expect(await p.evaluate(() => localStorage.getItem('@body:local:v3'))).toBe('{broken');
});

test('旧标签页停留在删除确认时，另一页切换成员后不能误删任一人', async ({ page: p, context }) => {
  await start(p, '小宁');
  await add(p);
  await create(p, '阿岚');
  await tab(p, '我的');
  await click(p, '删除当前档案');
  const other = await context.newPage();
  await other.goto('/');
  await active(other, '阿岚');
  await switchTo(other, '小宁');
  await click(p, '确认永久删除');
  await expect(p.getByText(/未能删除。.*核对档案/)).toBeVisible();
  await p.reload();
  await active(p, '小宁');
  await switchTo(p, '阿岚');
  await other.close();
});

test('删除最后一人后旧页打卡有提示，重建同名档案后旧页重试不串档', async ({ page: p, context }) => {
  await start(p, '小宁');
  const old = await context.newPage();
  await old.goto('/');
  await active(old, '小宁');
  await p.bringToFront();
  await tab(p, '我的');
  await click(p, '删除当前档案');
  await click(p, '确认永久删除');
  await expect(button(p, '开始建档')).toBeVisible();
  await old.bringToFront();
  await water(old).click();
  await expect(old.getByRole('alert')).toContainText('其他窗口已更改或删除档案');
  await click(old, '重试保存');
  await expect(button(old, '重试保存')).toBeVisible();
  expect(await bodyRecords(p)).toEqual([]);
  await p.bringToFront();
  await click(p, '开始建档');
  await create(p, '小宁', '41');
  await old.bringToFront();
  await click(old, '重试保存');
  await expect(button(old, '重试保存')).toBeVisible();
  await old.reload();
  await active(old, '小宁');
  await expect(water(old)).not.toBeChecked();
  await tab(old, '我的');
  await click(old, '编辑档案');
  await click(old, '下一步');
  await expect(input(old, '年龄')).toHaveValue('41');
});

test('新增家人最后一步保存失败不能跳过或完成，重试成功后可继续并重开', async ({ page: p }) => {
  await start(p, '小宁');
  await add(p);
  await click(p, '同意并继续');
  await input(p, '称呼').fill('阿岚');
  for (let i = 0; i < 6; i++) await click(p, '下一步');
  await failNextWrite(p);
  await input(p, '过敏和忌口').fill('花生');
  await expect(button(p, '重试保存草稿')).toBeVisible();
  await expect(button(p, '完成家人建档')).toBeDisabled();
  await expect(button(p, '跳过这一步')).toHaveCount(0);
  await click(p, '重试保存草稿');
  await click(p, '完成家人建档');
  await active(p, '阿岚');
  await p.reload();
  await active(p, '阿岚');
  await tab(p, '我的');
  await click(p, '编辑档案');
  for (let i = 0; i < 6; i++) await click(p, '下一步');
  await expect(input(p, '过敏和忌口')).toHaveValue('花生');
});

test('为家人填写时存储已满，明确放弃未保存的新增草稿仍可回到原成员', async ({ page: p }) => {
  await start(p, '小宁');
  await add(p);
  await p.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('@body:')) throw new DOMException('Storage full', 'QuotaExceededError');
      return set.call(this, key, value);
    };
  });
  await click(p, '同意并继续');
  await expect(button(p, '重试保存草稿')).toBeVisible();
  await expect(p.getByRole('alert')).toContainText('其他窗口也在添加家人');
  await expect(button(p, '下一步')).toBeDisabled();
  await expect(button(p, '跳过这一步')).toHaveCount(0);
  await click(p, '取消');
  await click(p, '放弃添加');
  await active(p, '小宁');
  await p.reload();
  await active(p, '小宁');
});
