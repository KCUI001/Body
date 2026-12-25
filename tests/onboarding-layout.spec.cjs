const { test, expect } = require('@playwright/test');

test.use({ reducedMotion: 'reduce' });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const next = (page) => button(page, '下一步');

async function start(page) {
  await page.goto('/');
  await button(page, '开始建档').click();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(button(page, '跳过这一步')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^头像，/ })).toHaveCount(0);
  await expect(page.getByText(/只存本机.*未单独加密.*共用者都能查看/)).toBeVisible();
  await button(page, '同意并继续').click();
}

test('390×844 默认字号训练条件页首屏完整露出下一步', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  await next(page).click();
  await next(page).click();
  await next(page).click();
  await expect(page.getByText('每周天数', { exact: true })).toBeVisible();
  await expect(button(page, '更多设置')).toHaveAttribute('aria-expanded', 'false');
  await expect(next(page)).toBeInViewport({ ratio: 1 });
  const box = await next(page).boundingBox();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  await testInfo.attach('下一步按钮 CSS 像素坐标', {
    body: JSON.stringify(box),
    contentType: 'application/json',
  });
  const path = testInfo.outputPath('training-390x844.png');
  await page.screenshot({ path });
  await testInfo.attach('390×844 默认字号', { path, contentType: 'image/png' });
});

// React Native Web uses pixel styles. Scale both font sizes and explicit line heights.
async function doubleFont(page) {
  await page.locator('div, span, input').evaluateAll((nodes) => {
    const styles = nodes
      .filter((el) => el.matches('input') || [...el.childNodes].some((node) => node.nodeType === 3))
      .filter((el) => !el.dataset.doubled)
      .map((el) => {
        const { fontSize, lineHeight } = getComputedStyle(el);
        return [el, parseFloat(fontSize), parseFloat(lineHeight)];
      });
    for (const [el, fontSize, lineHeight] of styles) {
      el.dataset.doubled = 'true';
      el.style.fontSize = fontSize * 2 + 'px';
      if (Number.isFinite(lineHeight)) el.style.lineHeight = lineHeight * 2 + 'px';
    }
  });
}

async function reachable(locator) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeInViewport({ ratio: 1 });
  expect(
    await locator.evaluate((el) => {
      const { left, right, x, y, width, height } = el.getBoundingClientRect();
      return (
        left >= 0 &&
        right <= innerWidth &&
        el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      );
    }),
  ).toBe(true);
}

for (const scale of [100, 200]) {
  test('320×568 ' + scale + '% 字号下可填写、读错误、展开场地和继续', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await start(page);
    await next(page).click();
    const scaleText = async () => {
      if (scale === 200) await doubleFont(page);
    };
    const age = page.getByRole('textbox', { name: '年龄', exact: true });
    await scaleText();
    await reachable(age);
    await age.fill('111');
    await reachable(next(page));
    await next(page).click();
    const error = page.getByRole('alert').filter({ hasText: '请核对年龄' });
    await expect(error).toBeAttached();
    await scaleText();
    await reachable(error);
    const alert = await error.boundingBox();
    expect((await next(page).boundingBox()).y).toBeGreaterThanOrEqual(alert.y + alert.height);
    await age.fill('30');
    await next(page).click();
    await next(page).click();
    await scaleText();
    if (scale === 200)
      await expect(page.getByText('每周天数', { exact: true })).toHaveCSS('font-size', '32px');
    await button(page, '更多设置').click();
    await scaleText();
    await reachable(button(page, '户外'));
    await button(page, '户外').click();
    await reachable(next(page));
    await next(page).click();
    await scaleText();
    await reachable(button(page, '健身房器械'));
    await button(page, '健身房器械').click();
    await reachable(next(page));
    await next(page).click();
    await expect(page.getByText('哪些部位需要保护？')).toBeVisible();
  });
}
