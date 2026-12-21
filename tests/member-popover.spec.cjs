const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');
test.use({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const press = (p, name) => button(p, name).click();
const tab = (p, name) => p.getByRole('tab', { name, exact: true }).click();
const trigger = (p) => p.getByRole('button', { name: /^切换档案，当前为/ });
const panel = (p) => p.getByTestId('member-popover');
async function doubleFont(locator) {
  await locator.evaluate((el) => {
    for (const text of el.querySelectorAll('div[dir="auto"]')) {
      text.style.fontSize = 2 * parseFloat(getComputedStyle(text).fontSize) + 'px';
    }
  });
}
async function finish(p, action) {
  for (let i = 0; i < 4; i++) await press(p, '下一步');
  await press(p, action);
  await expect(trigger(p)).toBeVisible();
}
async function create(p, name, adding = false) {
  if (adding) {
    await trigger(p).click();
    await press(p, '添加家人');
  } else {
    await p.goto('/');
    await press(p, '开始建档');
  }
  await expect(p.getByRole('button', { name: /^头像，/ })).toHaveCount(0);
  await press(p, '同意并继续');
  await expect(p.getByRole('button', { name: /^头像，/ })).toHaveCount(8);
  await p.getByLabel('称呼', { exact: true }).fill(name);
  await press(p, adding ? '头像，水青马尾' : '头像，珊瑚丸子头');
  await finish(p, adding ? '完成家人建档' : '生成我的计划');
}
async function anchored(p, width, height) {
  await expect(panel(p)).toBeVisible();
  await expect(panel(p)).toHaveCSS('background-color', 'rgb(30, 34, 41)');
  await expect(panel(p).locator('..')).toHaveCSS('opacity', '1');
  await expect
    .poll(async () => {
      const a = await trigger(p).boundingBox();
      const b = await panel(p).boundingBox();
      return Math.abs(b.y - a.y - a.height - 6) + Math.abs(b.x - a.x);
    })
    .toBeLessThan(1.2);
  const box = await panel(p).boundingBox();
  expect(box.width).toBe(288);
  expect(box.x + box.width).toBeLessThanOrEqual(width - 12);
  expect(box.y + box.height).toBeLessThanOrEqual(height - 11);
}

test('仅今日内容区显示身份入口，缩放窗口仍锚定，外侧点按不透传', async ({ page: p }) => {
  await p.goto('/');
  await press(p, '先看示例');
  for (const width of [320, 390, 768, 1440]) {
    const height = width === 320 ? 568 : 844;
    await p.setViewportSize({ width, height });
    await expect(trigger(p)).toHaveCount(1);
    await expect
      .poll(async () => (await trigger(p).boundingBox()).x)
      .toBeGreaterThanOrEqual(width === 1440 ? 218 : 12);
    expect((await trigger(p).boundingBox()).y).toBeLessThan(50);
    await trigger(p).press('Enter');
    await anchored(p, width, height);
    await expect(button(p, '建立我的档案')).toBeFocused();
    await p.keyboard.press('Escape');
    await expect(trigger(p)).toBeFocused();
    await trigger(p).press('Space');
    await anchored(p, width, height);
    const coach = await button(p, '问教练').boundingBox();
    await p.mouse.click(coach.x + 10, coach.y + 10);
    await expect(p.getByRole('dialog')).toHaveCount(0);
    for (const t of ['训练', '饮食', '身体', '我的']) {
      await tab(p, t);
      await expect(trigger(p)).toHaveCount(0);
    }
    await tab(p, '今日');
  }
  await trigger(p).click();
  await p.setViewportSize({ width: 320, height: 568 });
  await expect.poll(async () => (await trigger(p).boundingBox()).x).toBe(16);
  await anchored(p, 320, 568);
});

test('头像保存、改档、导出与切换后重开，同名尾号保留，键盘在菜单内循环', async ({ page: p }) => {
  const name = '长昵称长昵称长昵称长昵称长昵称';
  await create(p, name);
  await p.reload();
  await expect(trigger(p).locator('svg').first().locator('circle').first()).toHaveAttribute(
    'fill',
    '#FFE8E5',
  );
  await tab(p, '我的');
  await press(p, '编辑档案');
  await expect(button(p, '头像，珊瑚丸子头')).toHaveAttribute('aria-selected', 'true');
  await press(p, '头像，暖杏圆眼镜');
  await finish(p, '保存档案');
  await tab(p, '我的');
  const [download] = await Promise.all([p.waitForEvent('download'), press(p, '导出我的数据')]);
  expect(JSON.parse(await readFile(await download.path(), 'utf8')).data.profile.avatarId).toBe('peach-03');
  await tab(p, '今日');
  await create(p, name, true);
  await p.reload();
  await expect(trigger(p)).toContainText('家人');
  expect((await trigger(p).locator('svg').first().boundingBox()).width).toBe(44);
  await doubleFont(trigger(p));
  const suffix = trigger(p).getByText('· 2', { exact: true });
  await expect(suffix).toBeInViewport();
  const title = await trigger(p).getByText(name, { exact: true }).boundingBox();
  const tail = await suffix.boundingBox();
  // CJK and numeric glyphs use different fallback fonts. Compare line centers.
  expect(tail.height).toBeLessThanOrEqual(title.height + 1);
  expect(Math.abs(tail.y + tail.height / 2 - title.y - title.height / 2)).toBeLessThan(1);
  expect(await suffix.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(tail.x + tail.width).toBeLessThan((await button(p, '问教练').boundingBox()).x);
  await trigger(p).press('Enter');
  await expect(button(p, '当前档案，' + name + ' · 2，管理')).toBeFocused();
  await p.keyboard.press('Tab');
  await expect(button(p, '添加家人')).toBeFocused();
  await p.keyboard.press('ArrowDown');
  await expect(button(p, '切换到' + name + ' · 1')).toBeFocused();
  await p.keyboard.press('Enter');
  await expect(trigger(p)).toContainText('主用户');
  await expect(trigger(p)).toBeFocused();
  await expect(trigger(p).locator('svg').first().locator('circle').first()).toHaveAttribute(
    'fill',
    '#FFEAD5',
  );
});

test('200% 字体下同头像家人的英文长名末尾 01 和 02 完整可见', async ({ page: p }) => {
  const names = ['FamilyMember01', 'FamilyMember02'];
  await create(p, '甲');
  for (const name of names) await create(p, name, true);
  await trigger(p).click();
  await press(p, '切换到甲');
  await press(p, '切换档案，当前为甲');
  await doubleFont(panel(p));
  await anchored(p, 320, 568);

  const box = await panel(p).boundingBox();
  const [scrollWidth, clientWidth] = await panel(p)
    .locator('div')
    .first()
    .evaluate((el) => [el.scrollWidth, el.clientWidth]);
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  for (const name of names) {
    const item = button(p, '切换到' + name);
    await expect(item.locator('svg').first().locator('circle').first()).toHaveAttribute('fill', '#DDF4F7');
    const label = item.getByText(name, { exact: true });
    await expect(label).toHaveCSS('font-size', '34px');
    const tail = await label.evaluate((el) => {
      const text = el.firstChild;
      const range = document.createRange();
      range.setStart(text, text.length - 2);
      range.setEnd(text, text.length);
      const { left, right, top, bottom } = range.getBoundingClientRect();
      return { value: range.toString(), left, right, top, bottom };
    });
    const row = await item.boundingBox();
    expect(tail.value).toBe(name.slice(-2));
    expect(tail.right).toBeGreaterThan(tail.left);
    expect(tail.bottom).toBeGreaterThan(tail.top);
    expect(tail.left).toBeGreaterThanOrEqual(Math.max(box.x, row.x));
    expect(tail.right).toBeLessThanOrEqual(Math.min(box.x + box.width, row.x + row.width));
    expect(tail.top).toBeGreaterThanOrEqual(Math.max(box.y, row.y));
    expect(tail.bottom).toBeLessThanOrEqual(Math.min(box.y + box.height, row.y + row.height));
  }
});

test('200% 字体可滚至添加及共用提示，短窗口降级仍可操作', async ({ page: p }) => {
  await create(p, '非常非常非常长的姓名甲');
  await create(p, '非常非常非常长的姓名乙', true);
  await trigger(p).click();
  const scroll = panel(p).locator('div').first();
  await doubleFont(panel(p));
  await anchored(p, 320, 568);
  await expect.poll(() => scroll.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
  await p.setViewportSize({ width: 320, height: 176 });
  const hint = p.getByText(/每个人的记录分开保存/);
  await hint.scrollIntoViewIfNeeded();
  await expect(hint).toBeInViewport();
  expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await press(p, '添加家人');
  await expect(button(p, '同意并继续')).toBeVisible();
});

test('另一标签暂停乙，未收到通知的旧页切甲被拒并提示刷新，手动刷新后可切换', async ({ page: p, context }) => {
  await create(p, '甲');
  await create(p, '乙', true);
  const stale = await context.newPage();
  // Simulate delayed storage delivery, keeping the old page on its previous revision.
  await stale.addInitScript(() => window.addEventListener('storage', (e) => e.stopImmediatePropagation()));
  await stale.goto('/');
  await expect(button(stale, '切换档案，当前为乙')).toBeVisible();
  await tab(p, '我的');
  await p.getByLabel('使用本机健康档案').click();
  await expect
    .poll(() =>
      p.evaluate(() =>
        Object.keys(localStorage).some((k) => k.startsWith('@body:') && JSON.parse(localStorage[k]).paused),
      ),
    )
    .toBe(true);
  await trigger(stale).click();
  await press(stale, '切换到甲');
  await expect(panel(stale).getByRole('alert')).toHaveText(
    '未能打开档案。当前仍在使用「乙」。若其他窗口更改过档案，请确认已保存并刷新后重试。',
  );
  await expect(button(stale, '当前档案，乙，管理')).toHaveAttribute('aria-selected', 'true');
  await stale.reload();
  await expect(stale.getByText('已暂停使用健康档案')).toBeVisible();
  await trigger(stale).click();
  await press(stale, '切换到甲');
  await expect(button(stale, '切换档案，当前为甲')).toBeVisible();
});
