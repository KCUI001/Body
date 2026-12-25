const { test, expect } = require('@playwright/test');
test.use({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const entry = '预览首次打开样式';
const banner = '预览模式 · 仅用虚构资料';
const button = (p, name) => p.getByRole('button', { name, exact: true });
const press = (p, name) => button(p, name).click();
const input = (p, name) => p.getByLabel(name, { exact: true });
const tab = (p, name) => p.getByRole('tab', { name, exact: true }).click();
const snapshot = (p) => p.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
const member = (p, name) => expect(button(p, '切换档案，当前为' + name)).toBeVisible();

async function create(p, name = '甲') {
  if (name === '甲') {
    await p.goto('/');
    await press(p, '开始建档');
  } else {
    await tab(p, '今日');
    await press(p, '切换档案，当前为甲');
    await press(p, '添加家人');
    await expect(p.getByText(/请先征得家人同意/)).toBeVisible();
  }
  await expect(input(p, '称呼')).toHaveCount(0);
  await press(p, '同意并继续');
  await input(p, '称呼').fill(name);
  await press(p, '女');
  await press(p, '下一步');
  await input(p, '年龄').fill('30');
  await input(p, '身高').fill('168');
  await input(p, '体重').fill('60');
  for (let i = 0; i < 5; i++) await press(p, '下一步');
  await press(p, name === '甲' ? '生成我的计划' : '完成家人建档');
  await member(p, name);
}

// Open a read-only observer before installing spies, never an app store or a new writer.
async function observeMutex(p) {
  const observer = await p.evaluateHandle(async () => {
    const request = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const db = await request(indexedDB.open('body-publication-lock'));
    db.onversionchange = () => db.close();
    return {
      close: () => db.close(),
      read: async () => {
        const store = db.transaction('mutex', 'readonly').objectStore('mutex');
        return JSON.stringify([
          db.version,
          ...(await Promise.all([request(store.getAllKeys()), request(store.getAll())])),
        ]);
      },
    };
  });
  return {
    read: () => observer.evaluate((o) => o.read()),
    close: () => observer.evaluate((o) => o.close()),
  };
}

async function watch(p) {
  const events = [];
  p.on('download', () => events.push('download'));
  await p.exposeFunction('previewEffect', (name) => events.push(name));
  await p.evaluate(() => {
    function spy(obj, key, include = () => true) {
      const original = obj[key];
      obj[key] = function (...args) {
        if (include(...args)) {
          const target = key === 'open' ? args[0] : key === 'transaction' ? this.name + ':' + args[0] : key;
          window.previewEffect(key === 'open' || key === 'transaction' ? key + ':' + target : key);
        }
        return original?.apply(this, args);
      };
    }
    for (const method of ['setItem', 'removeItem', 'clear']) spy(Storage.prototype, method);
    spy(IDBFactory.prototype, 'open');
    spy(IDBFactory.prototype, 'deleteDatabase');
    spy(IDBDatabase.prototype, 'transaction', (_, mode) => mode === 'readwrite');
    spy(URL, 'createObjectURL');
    spy(navigator, 'share');
    spy(HTMLAnchorElement.prototype, 'click');
  });
  return events;
}
async function beforeConsent(p) {
  await expect(p.getByRole('progressbar', { name: '建档进度' })).toHaveAttribute('aria-valuenow', '1');
  await expect(p.locator('input,textarea,[contenteditable=true]')).toHaveCount(0);
  await expect(button(p, '跳过这一步')).toHaveCount(0);
  await expect(p.getByText(/未单独加密，共用者都能查看/)).toBeVisible();
}
test('窄屏首启和说明不写入，同意后同页聚焦称呼', async ({ page: p }) => {
  await p.setViewportSize({ width: 320, height: 568 });
  await p.goto('/');
  await expect(button(p, '开始建档')).toBeInViewport();
  await expect(p.getByText('Body 波弟')).toBeVisible();
  const before = await snapshot(p);
  const events = await watch(p);
  await press(p, '仅存本机 · 查看说明');
  await expect(p.getByText(/已导出的文件不会自动删除/)).toBeVisible();
  await press(p, '关闭说明');
  await press(p, '开始建档');
  await beforeConsent(p);
  await press(p, '查看详细说明');
  await expect(p.getByText(/示例记录不会带入/)).toBeVisible();
  await press(p, '关闭说明');
  await press(p, '返回');
  await press(p, '开始建档');
  await beforeConsent(p);
  expect(await snapshot(p)).toEqual(before);
  expect(events).toEqual([]);
  await press(p, '同意并继续');
  await expect(input(p, '称呼')).toBeFocused();
});

test('双成员、暂停、训练组、餐次与修改中草稿在十轮预览和冷启动后逐键一致', async ({ page: p }) => {
  test.setTimeout(150000);
  await create(p);
  await p.getByLabel('记录晚餐').click();
  await p.getByText('白米饭', { exact: true }).click();
  await press(p, '记入晚餐');
  await tab(p, '今日');
  await press(p, '开始训练');
  await press(p, '完成本组');
  await expect(button(p, '结束休息')).toBeVisible();
  await tab(p, '我的');
  await input(p, '使用本机健康档案').click();
  await create(p, '乙');
  await tab(p, '我的');
  await press(p, '编辑档案');
  await input(p, '称呼').fill('未完成改名');
  await press(p, '返回');
  // Capture the scroll baseline only after the edit screen has returned focus to this member.
  await expect(button(p, '继续填写档案')).toBeFocused();
  await button(p, entry).scrollIntoViewIfNeeded();
  await expect.poll(async () => JSON.stringify((await snapshot(p)).local)).toContain('未完成改名');
  const before = await snapshot(p);
  const first = JSON.parse(before.local['@body:local:v3']);
  expect(first.paused).toBe(true);
  expect(Object.keys(first.parts)).toEqual(
    expect.arrayContaining([expect.stringMatching(/^meals:/), expect.stringMatching(/^sessions:/)]),
  );
  const observer = await observeMutex(p);
  const mutex = await observer.read();
  const events = await watch(p);
  const scroll = () => p.getByTestId('scroll-我的').evaluate((el) => el.scrollTop);
  const y = await scroll();
  expect(y).toBeGreaterThan(0);
  for (let i = 0; i < 10; i++) {
    await press(p, entry);
    await expect(p.getByText(banner)).toBeVisible();
    await press(p, '先看示例');
    await expect(p.getByText(/小满的一天/)).toBeVisible();
    await expect(button(p, '导出我的数据')).toHaveCount(0);
    await press(p, '返回');
    await press(p, '开始建档');
    await beforeConsent(p.getByRole('dialog'));
    await press(p, '同意并继续');
    await expect(input(p, '称呼')).toHaveValue('');
    await expect(input(p, '称呼')).toHaveAttribute('autocomplete', 'off');
    await press(p, '头像，薄荷发带');
    await expect(button(p, '头像，薄荷发带')).toHaveAttribute('aria-selected', 'true');
    await input(p, '称呼').fill('虚构' + i);
    await press(p, '下一步');
    await input(p, '年龄').fill('999');
    await press(p, '下一步');
    await expect(p.getByRole('alert')).toContainText('请核对年龄');
    await input(p, '年龄').fill('25');
    await press(p, '下一步');
    await press(p, '跳过这一步');
    await press(p, '上一步');
    await press(p, '增肌');
    await press(p, '下一步');
    await press(p, '25');
    await press(p, '下一步');
    await press(p, '下一步');
    await press(p, '膝');
    await press(p, '下一步');
    await input(p, '过敏和忌口').fill('花生');
    await press(p, '生成我的计划');
    await expect(p.getByText('虚构' + i + ' · 增肌')).toBeVisible();
    if (i === 9) await press(p, '退出预览');
    else {
      await press(p, '再试一次');
      await press(p, '开始建档');
      await beforeConsent(p.getByRole('dialog'));
      await press(p, '同意并继续');
      await expect(input(p, '称呼')).toHaveValue('');
      await input(p, '称呼').fill('中途退出');
      if (i % 2) await press(p, '退出');
      else await p.keyboard.press('Escape');
    }
    await expect(button(p, entry)).toBeFocused();
    await expect(p.getByText('乙', { exact: true })).toBeVisible();
    expect(await scroll()).toBe(y);
    expect(await observer.read()).toEqual(mutex);
    expect(await snapshot(p)).toEqual(before);
    expect(events).toEqual([]);
  }
  await press(p, entry);
  await press(p, '开始建档');
  await press(p, '同意并继续');
  await input(p, '称呼').fill('刷新清空');
  expect(events).toEqual([]);
  await observer.close();
  await p.reload();
  await member(p, '乙');
  await expect(p.getByText(banner)).toHaveCount(0);
  expect(await snapshot(p)).toEqual(before);
  // The production pagehide listener may release its previously held publication lock.
  expect([[], ['transaction:body-publication-lock:mutex']]).toContainEqual(events);
});

test('示例中预览退出不带入个人资料', async ({ page: p }) => {
  await p.goto('/');
  await press(p, '先看示例');
  await tab(p, '我的');
  const before = await snapshot(p);
  const events = await watch(p);
  await press(p, entry);
  await press(p, '开始建档');
  await press(p, '同意并继续');
  await input(p, '称呼').fill('虚构');
  await press(p, '退出');
  await expect(p.getByText('示例档案')).toBeVisible();
  expect(await snapshot(p)).toEqual(before);
  expect(events).toEqual([]);
});

test('保存失败时禁用预览，保存成功后可在暂停状态预览', async ({ page: p }) => {
  await create(p);
  await p.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('@body:')) {
        Storage.prototype.setItem = write;
        throw new DOMException('full', 'QuotaExceededError');
      }
      return write.call(this, key, value);
    };
  });
  await p.getByRole('checkbox', { name: '饮水' }).click();
  await expect(button(p, '重试保存')).toBeVisible();
  await tab(p, '我的');
  await expect(button(p, entry)).toBeDisabled();
  await press(p, '重试保存');
  await expect(button(p, entry)).toBeEnabled();
  await input(p, '使用本机健康档案').click();
  await expect.poll(async () => JSON.parse((await snapshot(p)).local['@body:local:v3']).paused).toBe(true);
  const before = await snapshot(p);
  const events = await watch(p);
  await press(p, entry);
  await press(p, '开始建档');
  await press(p, '退出');
  await expect(input(p, '使用本机健康档案')).not.toBeChecked();
  expect(await snapshot(p)).toEqual(before);
  expect(events).toEqual([]);
});

for (const action of ['暂停', '风险', '删除', '切换']) {
  test('外页' + action + '立即销毁预览且本页无写入', async ({ page: p, context }) => {
    await create(p);
    if (action === '切换') await create(p, '乙');
    await tab(p, '我的');
    const other = await context.newPage();
    await other.goto('/');
    await member(other, action === '切换' ? '乙' : '甲');
    const events = await watch(p);
    await press(p, entry);
    await press(p, '开始建档');
    await press(p, '同意并继续');
    await input(p, '称呼').fill('不可写入');
    expect(events).toEqual([]);
    if (action === '切换') {
      await press(other, '切换档案，当前为乙');
      await press(other, '切换到甲');
    } else if (action === '风险') {
      await tab(other, '身体');
      for (const label of ['更新限制', '膝', '重度', '保存限制'])
        await other.getByText(label, { exact: true }).click();
    } else {
      await tab(other, '我的');
      if (action === '暂停') await input(other, '使用本机健康档案').click();
      else {
        await press(other, '删除当前档案');
        await press(other, '确认永久删除');
      }
    }
    await expect(p.getByText(banner)).toHaveCount(0);
    await expect(input(p, '称呼')).toHaveCount(0);
    if (action === '删除' || action === '切换') await expect(p.getByText(/其他窗口更改了成员/)).toBeVisible();
    if (action === '暂停') await expect(p.getByText('已暂停使用健康档案')).toBeVisible();
    if (action === '风险') await expect(button(p, entry)).toBeDisabled();
    expect(JSON.stringify(await snapshot(p))).not.toContain('不可写入');
    // An external safety update invokes production refreshCurrent, which reopens only the mutex.
    expect(
      action === '删除' || action === '切换'
        ? [[]]
        : [[], ['open:body-publication-lock', 'transaction:body-publication-lock:mutex']],
    ).toContainEqual(events);
  });
}
