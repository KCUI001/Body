const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 320, height: 720 } });
const press = (page, text) => page.getByText(text, { exact: true }).first().click();
const profile = (page) => page.getByRole('tab', { name: '我的', exact: true }).click();
const original = { '@fitlife:user_data': '{"age":"29", "height":"171","extra":"虚构原件"}' };
const stored = (page) => page.evaluate(() => ({ ...localStorage }));

async function legacyWelcome(page) {
  await page.goto('/');
  await expect(page.getByText('开始建档', { exact: true })).toBeVisible();
  await page.evaluate((data) => Object.assign(localStorage, data), original);
  await page.reload();
  await expect(page.getByText('可核对并沿用旧版档案。')).toBeVisible();
}

test('A1 • 仅有未核旧档时，示例页可继续核对，没有独立草稿可删', async ({ page }) => {
  await legacyWelcome(page);
  await press(page, '先看示例');
  await profile(page);
  await expect(page.getByText('导出我的数据')).toBeVisible();
  await expect(page.getByText('删除建档草稿')).toHaveCount(0);
  await press(page, '继续填写档案');
  await expect(page.getByText('核对旧版档案')).toBeVisible();
  await expect(page.getByLabel('年龄', { exact: true })).toHaveCount(0);
  expect(await stored(page)).toEqual(original);
});

test('A1 • 取消不改原件与草稿，只删已存草稿后立即和重启都可核对原件', async ({ page }) => {
  await legacyWelcome(page);
  await press(page, '继续填写');
  await press(page, '同意并继续');
  await press(page, '下一步');
  await page.getByLabel('年龄', { exact: true }).fill('37');
  await page.reload();
  await press(page, '先看示例');
  await profile(page);
  const before = await stored(page);
  expect(JSON.parse(before['@body:local:v3'])).toMatchObject({
    data: null,
    draft: { numbers: { age: '37' } },
    member: { id: 'default' },
  });
  expect(before).toMatchObject(original);
  await press(page, '删除建档草稿');
  await expect(page.getByText(/旧版档案仍会保留/)).toBeVisible();
  await press(page, '取消');
  expect(await stored(page)).toEqual(before);
  await press(page, '删除建档草稿');
  await press(page, '确认永久删除');
  await expect(page.getByText('先看示例')).toBeVisible();
  expect(await stored(page)).toEqual(original);
  await expect(page.getByText('可核对并沿用旧版档案。')).toBeVisible();
  await press(page, '继续填写');
  await expect(page.getByText('核对旧版档案')).toBeVisible();
  await page.reload();
  await press(page, '继续填写');
  await expect(page.getByText('核对旧版档案')).toBeVisible();
  expect(await stored(page)).toEqual(original);
  await press(page, '同意并继续');
  await press(page, '下一步');
  await expect(page.getByLabel('年龄', { exact: true })).toHaveValue('29');
});

test('A1 • 同一窗口保存草稿后删除失败可重试，重新同意后能从原件再次填写', async ({ page }) => {
  await legacyWelcome(page);
  await press(page, '继续填写');
  await press(page, '同意并继续');
  await press(page, '下一步');
  await page.getByLabel('年龄', { exact: true }).fill('37');
  await page.getByRole('button', { name: '返回', exact: true }).click();
  await press(page, '先看示例');
  await profile(page);
  await press(page, '删除建档草稿');
  const before = await stored(page);
  await page.evaluate(() => {
    const remove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key) {
      if (key !== '@body:local:v3') return remove.call(this, key);
      Storage.prototype.removeItem = remove;
      throw Error('busy');
    };
  });
  await press(page, '确认永久删除');
  await expect(page.getByText(/未能删除/)).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await press(page, '确认永久删除');
  await expect(page.getByText('先看示例')).toBeVisible();
  expect(await stored(page)).toEqual(original);
  await press(page, '继续填写');
  await press(page, '同意并继续');
  await press(page, '下一步');
  await expect(page.getByLabel('年龄', { exact: true })).toHaveValue('29');
  const resumed = await stored(page);
  expect(resumed).toMatchObject(original);
  expect(JSON.parse(resumed['@body:local:v3']).draft.numbers.age).toBe('29');
});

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
  await press(page, '下一步');
  for (let i = 0; i < 6; i++) await press(page, '跳过这一步');
  await profile(page);
  await page.getByLabel('使用本机健康档案').click();
  await expect(page.getByText(/仍可导出或删除/)).toBeVisible();
  await expect(page.getByText('导出我的数据')).toBeVisible();
  await expect(page.getByText('删除当前档案')).toBeVisible();
  await expect(page.getByText('目标怎么算？')).toHaveCount(0);
  const access = page.getByLabel('查看系统权限');
  await expect(access).toHaveText('系统权限');
  await access.click();
  for (const phrase of ['不读取设备数据', '拍照或扫码记餐时按需申请', '不发送系统通知']) {
    await expect(page.getByText(new RegExp(phrase))).toBeVisible();
  }
  await expect(access).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await expect(page.getByText('已暂停使用健康档案')).toBeVisible();
});
