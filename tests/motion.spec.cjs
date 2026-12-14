const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
const tap = (page, text) => page.getByText(text, { exact: true }).first().click();
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();

// Capture the transforms the browser applies, without pausing at a specific frame.
async function traceMotion(page) {
  await page.evaluate(() => {
    const samples = new Set();
    window.motionSamples = samples;
    const observer = new MutationObserver(() => {
      for (const id of ['dialog-panel', 'page-reveal']) {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (!el) continue;
        const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
        if (id === 'dialog-panel' && matrix.m42 > 0) samples.add('slide');
        const opacity = Number(getComputedStyle(el).opacity);
        if (
          id === 'page-reveal' &&
          matrix.a === 1 &&
          matrix.d === 1 &&
          matrix.f > 0 &&
          matrix.f < 12 &&
          opacity > 0 &&
          opacity < 1
        )
          samples.add('reveal');
      }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['style'],
    });
  });
}

for (const reduced of [false, true]) {
  test('建档展开与收回、教练弹窗与重开' + (reduced ? '（减少动态效果）' : ''), async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    await openDemo(page);
    const trigger = page.getByText('示例 · 建档', { exact: true });
    await expect(trigger).toBeVisible();
    await traceMotion(page);
    const sheet = page.getByTestId('page-reveal');
    await trigger.click();
    await expect(sheet).toHaveCSS('pointer-events', 'auto');
    await expect(sheet.getByText('同意并继续')).toBeVisible();
    await expect.poll(() => trigger.evaluate((el) => !!el.closest('[inert]'))).toBe(true);
    await page.keyboard.press('Tab');
    await expect(sheet.locator(':focus')).toHaveCount(1);
    const samples = () => page.evaluate(() => Array.from(window.motionSamples));
    expect(await samples()).toEqual(reduced ? [] : ['reveal']);
    await page.evaluate(() => window.motionSamples.clear());
    await tap(page, '返回');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: '示例 · 建档' })).toBeFocused();
    expect(await samples()).toEqual(reduced ? [] : ['reveal']);

    await trigger.click();
    await expect(sheet).toHaveCSS('pointer-events', 'auto');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('button', { name: '示例 · 建档' })).toBeFocused();

    const coach = page.getByLabel('问教练', { exact: true });
    const dialog = page.getByTestId('dialog-panel');
    await coach.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(dialog).toHaveCSS('opacity', '1');
    expect((await samples()).includes('slide')).toBe(!reduced);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await coach.click();
    await page.getByLabel('关闭教练').click();
    await expect(dialog).toHaveCount(0);
    await expect(coach).toBeEnabled();
  });
}

test('窄屏下按需展开动作、营养和食物来源，连点一次只记一份', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await openDemo(page);
  await tap(page, '开始训练');
  const second = page.getByText('靠墙俯卧撑', { exact: true });
  await expect(second).toHaveCount(0);
  await tap(page, '全身力量训练');
  await expect(second).toBeVisible();
  await tap(page, '全身力量训练');
  await expect(second).toHaveCount(0);
  await expect(page.getByText('疼痛或不适')).toBeVisible();
  await tab(page, '饮食');
  const details = page.getByLabel('营养明细');
  const source = page.getByText(/FoodData Central/);
  await expect(source).toHaveCount(0);
  await details.click();
  await expect(source).toBeVisible();
  await expect(details).toHaveAttribute('aria-expanded', 'true');
  await details.click();
  await page.getByLabel('添加晚餐').click();
  await tap(page, '白米饭');
  await tap(page, '营养数据来源');
  await expect(page.getByText(/USDA SR Legacy/)).toBeVisible();
  const submit = page.getByRole('button', { name: '记入晚餐', exact: true });
  await submit.evaluate((button) => {
    button.click();
    button.click();
  });
  await expect(page.getByTestId('dialog-panel')).toHaveCount(0);
  await tab(page, '今日');
  await expect(page.getByText('1,331', { exact: true })).toBeVisible();
});

test('按住时切换减动偏好，取消后恢复并保留触控范围', async ({ page }) => {
  await openDemo(page);
  const button = page.getByRole('button', { name: '示例 · 建档', exact: true });
  await button.hover();
  const box = await button.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  const scale = () => button.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
  await page.mouse.down();
  await expect.poll(scale).toBeCloseTo(0.96, 2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(scale).toBe(1);
  await page.mouse.move(0, 0);
  await page.mouse.up();
  await expect(button).toHaveCSS('opacity', '1');
  await expect(page.getByTestId('page-reveal')).toHaveCount(0);
});
