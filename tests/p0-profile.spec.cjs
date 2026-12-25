const { test, expect } = require('@playwright/test');
const { openDemo } = require('./preview.cjs');
const { readFile } = require('node:fs/promises');

test.use({ viewport: { width: 320, height: 740 }, timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const tap = (p, name) => button(p, name).click();
const mine = (p) => p.getByRole('tab', { name: '我的' }).click();
const expand = (p) => tap(p, '查看目标和课程详情');
const next = async (p, count) => {
  for (let i = 0; i < count; i++) await tap(p, '下一步');
};
const load = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('@body:local:v3')));
const profile = {
  start: '2026-12-28',
  name: '测试',
  gender: 'female',
  age: 30,
  height: 165,
  weight: 60,
  goal: 'maintain',
  days: 3,
  minutes: 35,
  experience: '初学',
  equipment: '徒手',
  restrictions: [],
  special: false,
  diet: 'normal',
  allergies: [],
  skipped: [],
};

async function openV2(p, overrides = {}, draft = null) {
  const data = {
    profile,
    food: { log: {}, custom: [] },
    training: { logs: {}, dismissed: [] },
    metrics: { entries: {}, recovery: {} },
    habits: {},
    hidden: [],
    risk: null,
    ...overrides,
  };
  await p.evaluate((v) => localStorage.setItem('@body:local:v2', JSON.stringify(v)), {
    version: 2,
    data,
    draft,
    paused: false,
  });
  await p.reload();
  await p.waitForFunction(
    () => localStorage.getItem('@body:local:v3') && !localStorage.getItem('@body:local:v2'),
  );
}

test.beforeEach(async ({ page }) => {
  // Already Monday locally, still Sunday in UTC.
  await page.clock.install({ time: new Date('2026-12-27T16:30:00Z') });
  await openDemo(page);
  await expect(button(page, '开始训练')).toBeVisible();
});

test('场地随草稿恢复，选择健身房不改徒手，首建不比较示例，可导出和清除场地', async ({ page: p }) => {
  await tap(p, '示例 · 建档');
  await tap(p, '同意并继续');
  await next(p, 3);
  await expect(button(p, '更多设置')).toHaveAttribute('aria-expanded', 'false');
  await expect(button(p, '健身房')).toHaveCount(0);
  await tap(p, '更多设置');
  await expect(button(p, '更多设置')).toHaveAttribute('aria-expanded', 'true');
  for (const venue of ['居家', '户外', '健身房', '不固定', '不填写']) {
    await expect(button(p, venue)).toBeVisible();
  }
  await tap(p, '健身房');
  await p.reload();
  await tap(p, '继续填写');
  await tap(p, '更多设置 · 健身房');
  await expect(button(p, '健身房')).toHaveAttribute('aria-selected', 'true');
  await next(p, 1);
  await expect(button(p, '徒手')).toHaveAttribute('aria-selected', 'true');
  await next(p, 2);
  await tap(p, '生成我的计划');
  await expand(p);
  await expect(p.getByText(/暂不估算营养目标/)).toBeVisible();
  await expect(p.getByText(/→|本次修改/)).toHaveCount(0);
  await mine(p);
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    p.getByText('导出我的数据', { exact: true }).click(),
  ]);
  const saved = JSON.parse(await readFile(await download.path(), 'utf8')).data;
  expect(saved.profile).toMatchObject({ venue: '健身房', equipment: '徒手', start: profile.start });
  expect(saved.training.logs).toEqual({});
  await tap(p, '编辑档案');
  await next(p, 3);
  await tap(p, '更多设置 · 健身房');
  await tap(p, '不填写');
  await next(p, 3);
  await tap(p, '保存档案');
  await expect(p.getByText(/课程不变/)).toBeVisible();
  expect((await load(p)).data.profile).not.toHaveProperty('venue');
  await mine(p);
  await tap(p, '删除当前档案');
  await tap(p, '确认永久删除');
  await expect(button(p, '开始建档')).toBeVisible();
  expect(await load(p)).toBeNull();
});

test('旧档同热量换饮食，窄屏展开可核对三大营养素，回执不定时消失', async ({ page: p }) => {
  await openV2(p);
  await mine(p);
  await tap(p, '编辑档案');
  await next(p, 3);
  await tap(p, '更多设置');
  await expect(button(p, '不填写')).toHaveAttribute('aria-selected', 'true');
  await next(p, 3);
  await tap(p, '高蛋白');
  await tap(p, '保存档案');
  await expect(p.getByText(/2010 千卡，配比已调整/)).toBeVisible();
  await expand(p);
  await p.clock.fastForward(7100);
  await expect(p.getByText(/饮食偏好 均衡 → 高蛋白/)).toBeVisible();
  await expect(p.getByText('96 → 119 克')).toHaveCount(2);
  await expect(p.getByText('263 → 240 克')).toBeVisible();
  await expect(p.getByText('238 → 215 克')).toBeVisible();
  await expect(p.getByText('64 克')).toHaveCount(2);
  await expect(p.getByText(/课程不变/)).toBeVisible();
  expect(
    await p.getByText('263 → 240 克').evaluate((el) => el.getBoundingClientRect().right <= innerWidth),
  ).toBe(true);
  await tap(p, '关闭档案回执');
  await expect(p.getByText('档案已更新')).toHaveCount(0);
  await p.reload();
  expect((await load(p)).data.profile.diet).toBe('high-protein');
  await expect(button(p, '查看目标和课程详情')).toHaveCount(0);
});

for (const action of ['下一步', '跳过这一步']) {
  test('已跳过的健康限制改肩后续填，' + action + '保留对应确认状态', async ({ page: p }) => {
    await openV2(p, { profile: { ...profile, skipped: [1, 2, 3, 4] } });
    await mine(p);
    await tap(p, '编辑档案');
    await next(p, 5);
    await tap(p, '肩');
    await tap(p, '返回');
    await p.reload();
    await mine(p);
    await tap(p, '继续填写档案');
    await expect(button(p, '肩')).toHaveAttribute('aria-selected', 'true');
    await tap(p, action);
    await tap(p, '保存档案');
    const skipped = action === '下一步' ? [1, 2, 4] : [1, 2, 3, 4];
    expect((await load(p)).data.profile).toMatchObject({ restrictions: ['肩'], skipped });
    await expect(p.getByText(/健康限制未确认/)).toHaveCount(action === '下一步' ? 0 : 1);
  });
}

test('跟练已记一组再加膝部限制，本次留档，下次依真实日期和动作生效', async ({ page: p }) => {
  await openV2(p);
  await tap(p, '开始训练');
  await tap(p, '完成本组');
  await expect(button(p, '结束休息')).toBeVisible();
  await mine(p);
  await tap(p, '编辑档案');
  await next(p, 5);
  await tap(p, '膝');
  await next(p, 1);
  await tap(p, '保存档案');
  await expect(p.getByText(/本次训练已停止，保留已记的 1 组/)).toBeVisible();
  await expect(button(p, '继续训练')).toHaveCount(0);
  await expand(p);
  await expect(p.getByText(/下一课.*12月30日.*调整后的训练/)).toBeVisible();
  await expect(p.getByText(/移除.*坐姿起立/)).toBeVisible();
  await expect(p.getByText(/35 分钟.*12 组 → 调整后的训练.*12 分钟.*4 组/).first()).toBeVisible();
  await p.reload();
  await expect(p.getByText('训练已停止')).toBeVisible();
  await expect(p.getByText('1 / 12 组')).toBeVisible();
});

test('旧草稿未含恢复限制，回执使用实际保留的限制，不声称重排', async ({ page: p }) => {
  await openV2(
    p,
    {
      profile: { ...profile, restrictions: ['膝'] },
      metrics: { entries: {}, recovery: { 膝: { phase: '恢复中', date: profile.start } } },
    },
    { step: 4, profile, numbers: { age: '30', height: '165', weight: '60' } },
  );
  await mine(p);
  await tap(p, '继续填写档案');
  await tap(p, '保存档案');
  await expect(p.getByText(/膝部仍受恢复记录限制/)).toBeVisible();
  await expect(p.getByText(/课程不变/)).toBeVisible();
  expect((await load(p)).data.profile.restrictions).toEqual(['膝']);
  await expand(p);
  await expect(p.getByText(/本次修改/)).toHaveCount(0);
});

test('保存后被拦截只显示安全提示，核对后不与受限档案比较', async ({ page: p }) => {
  await openV2(p);
  await mine(p);
  await tap(p, '编辑档案');
  await next(p, 5);
  await tap(p, '是');
  await next(p, 1);
  await tap(p, '保存档案');
  await expect(p.getByText('已暂停训练和饮食建议')).toBeInViewport();
  await expect(button(p, '查看目标和课程详情')).toHaveCount(0);
  await tap(p, '核对个人档案');
  await next(p, 5);
  await tap(p, '否');
  await next(p, 1);
  await tap(p, '保存档案');
  await expand(p);
  await expect(p.getByText(/今日目标 2010 千卡/)).toBeVisible();
  await expect(p.getByText(/→|本次修改/)).toHaveCount(0);
});

test('写入失败时优先显示重试入口，重试后才显示已更新', async ({ page: p }) => {
  await openV2(p);
  await mine(p);
  await tap(p, '编辑档案');
  await next(p, 6);
  await tap(p, '少碳水');
  await p.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === '@body:local:v3' && !JSON.parse(value).draft) {
        Storage.prototype.setItem = write;
        throw new DOMException('Test storage full', 'QuotaExceededError');
      }
      return write.call(this, key, value);
    };
  });
  await tap(p, '保存档案');
  await expect(button(p, '重试保存')).toBeInViewport();
  await expect(p.getByText('档案仅在本次生效')).toBeVisible();
  expect((await load(p)).data.profile.diet).toBe('normal');
  await tap(p, '重试保存');
  await expect(p.getByText('档案已更新')).toBeVisible();
  expect((await load(p)).data.profile.diet).toBe('low-carb');
});
