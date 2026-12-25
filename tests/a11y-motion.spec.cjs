const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');

const button = (page, name) => page.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true });
const input = (page, name) => page.getByLabel(name, { exact: true });
const dialog = (page) => page.getByTestId('dialog-panel');

test.use({ timezoneId: 'Asia/Taipei', viewport: { width: 390, height: 844 } });

// Simulate text-only scaling without enlarging the viewport or changing fixed hit targets.
async function enlargeText(page) {
  await page.evaluate(() => {
    const id = 'double-text-size';
    document.getElementById(id)?.remove();
    const rules = [];
    for (const sheet of document.styleSheets) {
      for (const rule of sheet.cssRules) {
        if (!(rule instanceof CSSStyleRule)) continue;
        const declarations = ['font-size', 'line-height'].flatMap((property) => {
          const value = rule.style.getPropertyValue(property);
          return /^\d+(\.\d+)?px$/.test(value)
            ? [property + ':' + parseFloat(value) * 2 + 'px !important']
            : [];
        });
        if (declarations.length) rules.push(rule.selectorText + '{' + declarations.join(';') + '}');
      }
    }
    const style = document.createElement('style');
    style.id = id;
    style.textContent = rules.join('\n');
    document.head.append(style);
    const scaleInline = (root) => {
      const nodes = [...root.querySelectorAll('[dir="auto"], input, textarea')];
      if (root.matches('[dir="auto"], input, textarea')) nodes.push(root);
      for (const node of nodes) {
        for (const property of ['font-size', 'line-height']) {
          const value = node.style.getPropertyValue(property);
          if (/^\d+(\.\d+)?px$/.test(value) && node.style.getPropertyPriority(property) !== 'important')
            node.style.setProperty(property, parseFloat(value) * 2 + 'px', 'important');
        }
      }
    };
    scaleInline(document.body);
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof HTMLElement) scaleInline(node);
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
}

for (const reducedMotion of ['no-preference', 'reduce']) {
  test('隐私详情 Esc 只关当前层并归还焦点 • ' + reducedMotion, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/');
    await button(page, '开始建档').click();
    const details = button(page, '查看详细说明');
    await details.press('Enter');
    await expect(dialog(page)).toHaveCSS('opacity', '1');
    await page.keyboard.down('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await page.keyboard.down('Escape');
    await page.keyboard.up('Escape');
    await expect(button(page, '同意并继续')).toBeVisible();
    await expect(details).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button(page, '开始建档')).toBeVisible();

    await button(page, '先看示例').click();
    await tab(page, '我的').click();
    await button(page, '预览首次打开样式').click();
    await button(page, '开始建档').click();
    await details.click();
    await expect(dialog(page)).toHaveCSS('opacity', '1');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(details).toBeFocused();
    await expect(page.getByText('预览模式 · 仅用虚构资料')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('预览模式 · 仅用虚构资料')).toHaveCount(0);
  });

  test('底栏已选项保持大小，未选项有按压反馈 • ' + reducedMotion, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await openDemo(page);
    const today = tab(page, '今日');
    const food = tab(page, '饮食');
    const scale = (item) => item.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
    await today.hover();
    await page.mouse.down();
    expect(await scale(today)).toBe(1);
    await page.mouse.up();
    await expect(today).toHaveAttribute('aria-selected', 'true');
    await food.hover();
    await page.mouse.down();
    if (reducedMotion === 'reduce') {
      await expect(food).toHaveCSS('opacity', '0.72');
      expect(await scale(food)).toBe(1);
    } else {
      await expect.poll(() => scale(food)).toBeCloseTo(0.96, 2);
    }
    expect(await scale(today)).toBe(1);
    await page.mouse.up();
    await expect(food).toHaveAttribute('aria-selected', 'true');
    expect(await scale(food)).toBe(1);
  });
}

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test('200% 字号下续填、换人、记组、记餐与危险确认 • ' + viewport.width, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.clock.install({ time: new Date('2026-12-14T10:00:00+08:00') });
    await page.goto('/');
    await button(page, '开始建档').click();
    await button(page, '同意并继续').click();
    const name = input(page, '称呼');
    const originalFont = await name.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    await enlargeText(page);
    await name.fill('虚构小禾');
    await expect(name).toHaveCSS('font-size', originalFont * 2 + 'px');
    await button(page, '女').click();
    await button(page, '下一步').click();
    await enlargeText(page);
    await input(page, '年龄').fill('31');
    await input(page, '身高').fill('165');
    await input(page, '体重').fill('60');
    await button(page, '下一步').click();
    await page.reload();
    await button(page, '继续填写').click();
    await enlargeText(page);
    for (let i = 0; i < 4; i++) await button(page, '下一步').click();
    await button(page, '生成我的计划').click();

    const member = button(page, '切换档案，当前为虚构小禾');
    await member.click();
    await expect(page.getByTestId('member-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('member-popover')).toHaveCount(0);
    await expect(member).toBeFocused();
    await member.click();
    await button(page, '添加家人').click();
    await button(page, '同意并继续').click();
    await input(page, '称呼').fill('虚构家人');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toContainText('放弃添加这位家人？');
    await expect(dialog(page)).toHaveCSS('opacity', '1');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await expect(input(page, '称呼')).toHaveValue('虚构家人');
    await page.keyboard.press('Escape');
    await button(page, '放弃添加').click();
    await expect(member).toBeVisible();

    await page.getByText('开始训练', { exact: true }).click();
    const reps = input(page, '实际次数');
    await reps.fill('0');
    const keyboardViewport = { ...viewport, height: viewport.height - 160 };
    await page.setViewportSize(keyboardViewport);
    const error = page.getByRole('alert').filter({ hasText: '之间的整数' });
    await error.scrollIntoViewIfNeeded();
    await expect(error).toBeInViewport({ ratio: 1 });
    const done = button(page, '完成本组');
    await expect(done).toBeDisabled();
    await reps.fill('6');
    await done.click();
    await expect(page.getByText(/全课已做 1 \/ /)).toBeVisible();
    await button(page, '结束休息').click();
    await reps.focus();
    await button(page, '疼痛或不适').click();
    await expect(page.getByText('已停止训练', { exact: true })).toBeVisible();
    await page.setViewportSize(viewport);

    await tab(page, '饮食').click();
    await button(page, '添加早餐').click();
    await page.getByText('白米饭', { exact: true }).click();
    await input(page, '实际份量（克）').fill('80');
    await page.setViewportSize(keyboardViewport);
    await button(page, '记入早餐').click();
    await expect(page.getByLabel(/^早餐，1 项，104/)).toBeVisible();
    await page.setViewportSize(viewport);

    await tab(page, '我的').click();
    const usage = page.getByRole('switch', { name: '使用本机健康档案' });
    expect((await usage.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await page.getByText('关闭后暂停计划、记录和教练，保留本机数据。').click();
    await expect(usage).toBeChecked();
    await usage.press('Space');
    await expect(usage).not.toBeChecked();
    const remove = button(page, '删除当前档案');
    await remove.click();
    const confirm = button(page, '确认永久删除');
    await confirm.scrollIntoViewIfNeeded();
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await expect(confirm.locator('svg')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(remove).toBeVisible();
  });
}
