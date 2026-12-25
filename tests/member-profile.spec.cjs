const { test, expect } = require('@playwright/test');
const { defaultProfile, emptyDemoData, draftFor } = require('../src/store/defaults.ts');

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const tap = (p, name) => button(p, name).click();
const tab = (p, name) => p.getByRole('tab', { name, exact: true }).click();
const nameField = (p) => p.getByLabel('称呼', { exact: true });
const key = '@body:local:v3';
const read = (p) => p.evaluate((k) => JSON.parse(localStorage[k]), key);
const profile = {
  ...defaultProfile(),
  name: '小林',
  gender: 'female',
  age: 30,
  height: 165,
  weight: 60,
  restrictions: ['肩'],
  allergies: ['花生'],
  skipped: [1, 2, 3, 4],
};

async function family(p, draft = null, name = profile.name) {
  const rows = {};
  for (let order = 1; order <= 5; order++) {
    const id = order === 5 ? 'default' : 'mtest-' + order;
    rows[order === 5 ? key : '@body:member:' + id] = JSON.stringify({
      member: { id, order },
      version: 3,
      revision: 'test-' + order,
      parts: {},
      paused: false,
      data: emptyDemoData({ ...profile, name: order === 5 || order === 4 ? name : '成员' + order }),
      draft: order === 5 ? draft : null,
    });
  }
  await p.goto('/');
  await expect(button(p, '开始建档')).toBeVisible();
  await p.evaluate((rows) => Object.assign(localStorage, rows), rows);
  await p.reload();
  await tab(p, '我的');
  return rows;
}

test('删除确认在离开、后台、取消后失效，同名长称呼只删除已核对的成员', async ({ page: p }) => {
  const name = '一二三四五六七八九十一二三四五六';
  const rows = await family(p, null, name);
  const show = () => tap(p, '删除当前档案');
  const confirm = button(p, '确认永久删除');
  await show();
  await tab(p, '今日');
  await tab(p, '我的');
  await expect(confirm).toHaveCount(0);
  await show();
  await tap(p, '编辑档案');
  await tap(p, '返回');
  await expect(button(p, '删除当前档案')).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await show();
  await p.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(confirm).toHaveCount(0);
  await show();
  await tap(p, '取消');
  await expect(confirm).toHaveCount(0);
  await show();
  await p.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  expect(await p.evaluate(() => ({ ...localStorage }))).toEqual(rows);
  await show();
  await expect(p.getByText('永久删除「' + name + ' · 1」？')).toBeVisible();
  await confirm.evaluate((el) => {
    el.click();
    el.click();
  });
  await expect(button(p, '切换档案，当前为' + name)).toBeVisible();
  delete rows[key];
  expect(await p.evaluate(() => ({ ...localStorage }))).toEqual(rows);
});

test('示例不提供快捷修改，也没有可删除的正式档案', async ({ page: p }) => {
  await p.goto('/');
  await tap(p, '先看示例');
  await tab(p, '我的');
  await expect(button(p, '建立我的档案')).toBeVisible();
  await expect(button(p, '修改称呼与头像')).toHaveCount(0);
  await expect(button(p, '删除当前档案')).toHaveCount(0);
});

test('快捷改名和头像只同步草稿中的对应字段，重开并续填仍保留新称呼', async ({ page: p }) => {
  const draft = draftFor({ ...profile, name: '未完成', goal: 'gain', restrictions: [] }, 6);
  await family(p, draft);
  await tap(p, '修改称呼与头像');
  await nameField(p).fill('一二三四五六七八九十一二三四五六七');
  const name = '一二三四五六七八九十一二三四五六';
  await expect(nameField(p)).toHaveValue(name);
  await tap(p, '头像，雾蓝短发');
  await tap(p, '保存称呼与头像');
  const identity = { name, avatarId: 'sky-02' };
  await expect.poll(async () => (await read(p)).data.profile).toEqual({ ...profile, ...identity });
  const resumed = { ...draft, profile: { ...draft.profile, ...identity } };
  expect((await read(p)).draft).toEqual(resumed);
  await p.reload();
  await tab(p, '我的');
  await tap(p, '继续填写档案');
  await tap(p, '保存档案');
  await expect(button(p, '切换档案，当前为' + name)).toBeVisible();
  expect((await read(p)).data.profile).toEqual(resumed.profile);
});

test('快捷编辑取消不写，存储不足时显示未保存并可重试，暂停时入口隐藏', async ({ page: p }) => {
  const rows = await family(p);
  await tap(p, '修改称呼与头像');
  await nameField(p).fill('取消改名');
  await tap(p, '取消');
  await expect(nameField(p)).toHaveCount(0);
  expect(await p.evaluate(() => ({ ...localStorage }))).toEqual(rows);
  await tap(p, '修改称呼与头像');
  await tap(p, '头像，薄荷发带');
  await p.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('@body:')) {
        Storage.prototype.setItem = write;
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return write.call(this, key, value);
    };
  });
  await tap(p, '保存称呼与头像');
  await expect(button(p, '重试保存')).toBeInViewport();
  expect((await read(p)).data.profile).toEqual(profile);
  await tap(p, '重试保存');
  await expect.poll(async () => (await read(p)).data.profile).toEqual({ ...profile, avatarId: 'mint-01' });
  await p.getByLabel('使用本机健康档案').click();
  await expect(button(p, '修改称呼与头像')).toHaveCount(0);
  await expect(button(p, '导出我的数据')).toBeVisible();
  await tap(p, '删除当前档案');
  await tap(p, '确认永久删除');
  await expect(button(p, '切换档案，当前为小林')).toBeVisible();
});

test('七步编辑只确认主动重选的健康限制，显式跳过优先', async ({ page: p }) => {
  await family(p);
  await tap(p, '编辑档案');
  for (let i = 0; i < 4; i++) await tap(p, '下一步');
  await tap(p, '进阶');
  await tap(p, '跳过这一步');
  await tap(p, '否');
  await tap(p, '下一步');
  await tap(p, '保存档案');
  await expect
    .poll(async () => (await read(p)).data.profile)
    .toEqual({ ...profile, experience: '进阶', skipped: [1, 2, 4] });
});

// Count added inputs even if React removes them again in the same frame.
async function measure(p, label) {
  await button(p, label).evaluate((el) => {
    el.addEventListener(
      'click',
      () => {
        const start = performance.now();
        let last = start,
          max = 0,
          long = 0,
          mounts = 0;
        const observer = new MutationObserver((records) => {
          for (const record of records)
            for (const node of record.addedNodes) {
              const age = 'input[aria-label="年龄"]';
              if (node.matches?.(age) || node.querySelector?.(age)) mounts++;
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
        function frame() {
          const now = performance.now();
          if (now - last > 50) long++;
          max = Math.max(max, now - last);
          last = now;
          const name =
            document.querySelector('[aria-label="切换档案，当前为小雨"]') ??
            document.querySelector('[aria-label="编辑档案"]');
          if (
            name?.textContent.includes('小雨') &&
            name.getClientRects().length &&
            !document.querySelector('input[aria-label="称呼"]')
          ) {
            observer.disconnect();
            window.rename = { ms: Math.round(now - start), max: Math.round(max), long, mounts };
          } else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      },
      { capture: true, once: true },
    );
  });
  await tap(p, label);
  await p.waitForFunction(() => window.rename, undefined, { timeout: 4000 });
  return p.evaluate(() => window.rename);
}

for (const quick of [false, true]) {
  test((quick ? '快捷' : '五步') + '改名只改称呼，不回挂首步', async ({ page: p }) => {
    const rows = await family(p);
    await tap(p, quick ? '修改称呼与头像' : '编辑档案');
    await nameField(p).fill('小雨');
    if (!quick) for (let i = 0; i < 6; i++) await tap(p, '下一步');
    const result = await measure(p, quick ? '保存称呼与头像' : '保存档案');
    console.log(quick ? '快捷' : '五步', result);
    expect(result.mounts).toBe(0);
    await expect.poll(async () => (await read(p)).data.profile.name).toBe('小雨');
    const after = await read(p);
    const before = JSON.parse(rows[key]);
    before.data.profile.name = '小雨';
    expect(after).toEqual({ ...before, revision: after.revision });
    delete rows[key];
    expect(await p.evaluate(() => ({ ...localStorage }))).toMatchObject(rows);
  });
}
