const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 320, height: 680 }, timezoneId: 'Asia/Taipei' });
const tap = (page, text) => page.getByText(text, { exact: true }).click();
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const see = (page, text) => expect(page.getByText(text)).toBeVisible();
const { readFile } = require('node:fs/promises');
const setDay = (page, date) => page.clock.setFixedTime(new Date(date + 'T12:00:00+08:00'));

async function openProfile(page) {
  const profile = {
    start: '2026-12-19',
    name: '测试',
    gender: 'female',
    age: 26,
    height: 168,
    weight: 59,
    goal: 'maintain',
    experience: '初学',
    equipment: '徒手',
    minutes: 25,
    days: 1,
    restrictions: [],
    special: false,
    skipped: [],
    diet: 'normal',
    allergies: [],
  };
  await setDay(page, profile.start);
  await page.addInitScript((profile) => {
    if (localStorage.getItem('@body:local:v3')) return;
    const entries = {};
    for (let i = 0; i < 365; i++) {
      const date = new Date(Date.UTC(2026, 11, 19 - i)).toISOString().slice(0, 10);
      entries[date] = { weight: 59 + (i % 3), waist: 70, hip: 90, fat: 22 };
    }
    const data = {
      profile,
      training: { logs: {}, dismissed: [] },
      food: { log: {}, custom: [] },
      metrics: { entries, recovery: {} },
      habits: {},
      hidden: [],
      risk: null,
    };
    localStorage.setItem('@body:local:v2', JSON.stringify({ version: 2, data, draft: null, paused: false }));
  }, profile);
  await page.goto('/');
  await page.waitForFunction(() => !!localStorage.getItem('@body:local:v3'));
}
test('365 天历史翻阅与趋势切换', async ({ page: p }) => {
  await openProfile(p);
  await tab(p, '身体');
  await see(p, '测量记录');
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await p.evaluate(() => {
    window.tasks = [];
    new PerformanceObserver((list) => window.tasks.push(...list.getEntries().map((e) => e.duration))).observe(
      { type: 'longtask' },
    );
  });
  for (const count of [5, 35, 155]) {
    if (count > 5) {
      await p.getByLabel('测量记录页码').fill(String(count / 5));
      await tap(p, '跳转');
      await see(p, '第 ' + count / 5 + ' / 73 页');
    }
    await cdp.send('Performance.enable');
    const duration = async () =>
      (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value;
    const begin = await duration();
    const stats = await p.evaluate(async () => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const times = [[], []];
      await frame();
      await frame();
      window.tasks = [];
      for (const name of ['腰围', '臀围', '体脂率', 'BMI', '体重', '7天', '4周', '7天', '4周']) {
        const el = Array.from(document.querySelectorAll('[role=button]')).find((b) => b.textContent === name);
        await frame();
        const start = performance.now();
        el.click();
        await Promise.resolve();
        document.body.getBoundingClientRect();
        if (el.getAttribute('aria-selected') !== 'true') throw Error(name + el.outerHTML.slice(0, 180));
        times[name.endsWith('周') || name.endsWith('天') ? 1 : 0].push(Math.round(performance.now() - start));
      }
      return { times, tasks: window.tasks };
    });
    console.log(count, Math.round(((await duration()) - begin) * 1000), JSON.stringify(stats));
  }

  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await tap(p, '上一页');
  await see(p, '第 30 / 73 页');
  await tap(p, '下一页');
  await see(p, '第 31 / 73 页');
  await tap(p, '末页');
  const last = p.getByLabel(/^2025-12-20，体重 60 kg，腰围 70 cm/);
  await last.click();
  await expect(p.getByLabel(/测量日期，/)).toHaveValue('2025-12-20');
  await p.getByLabel('腰围，单位 cm').fill('71');
  await tap(p, '保存记录');
  await see(p, '第 73 / 73 页');
  await expect(p.getByLabel(/^2025-12-20，体重 60 kg，腰围 71 cm/)).toBeVisible();
  await tap(p, '首页');
  await expect(p.getByLabel(/^今天，体重 59 kg/)).toBeVisible();
  await tab(p, '我的');
  const [download] = await Promise.all([p.waitForEvent('download'), tap(p, '导出我的数据')]);
  const { data } = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(Object.keys(data.metrics.entries)).toHaveLength(365);
  expect(data.metrics.entries['2025-12-20'].waist).toBe(71);
});

test('趋势选点与教练依据一致，取消保留问题，确认才补记', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await openProfile(p);
  await tab(p, '身体');
  await tap(p, '7天');
  const chart = p.getByLabel('按日期查看测量值');
  const box = await chart.boundingBox();
  await chart.click({ position: { x: 48 + ((box.width - 60) * 5) / 6, y: 70 } });
  await see(p, /12\/18\s+编辑/);
  const panel = p.getByTestId('dialog-panel');
  const open = () => p.getByLabel('问教练', { exact: true }).click();
  await open();
  await expect(panel).toContainText('测试 · 12月18日');
  await expect(panel).toContainText('当天暂无训练或饮食记录');
  await tap(panel, '切回今天');
  await expect(panel).toContainText('今天 12月19日');
  await p.getByLabel('关闭教练').click();
  await open();
  await p.getByLabel('教练问题').fill('加餐白米饭');
  await p.getByLabel('发送问题').click();
  await tap(panel, '查看依据');
  await expect(panel).toContainText('2026-12-18');
  const before = await p.evaluate(() => localStorage.getItem('@body:local:v3'));
  await tap(panel, '记入加餐 · 确认份量');
  await expect(panel).toContainText('2026-12-18 · 加餐');
  await p.getByLabel('关闭', { exact: true }).click();
  await expect(panel).toContainText('你问：加餐白米饭');
  await expect(panel).toContainText('收起依据');
  await expect(p.getByTestId('tab-身体')).toBeVisible();
  expect(await p.evaluate(() => localStorage.getItem('@body:local:v3'))).toBe(before);
  await tap(panel, '记入加餐 · 确认份量');
  await tap(panel, '记入加餐');
  await see(p, '2026-12-18 · 加餐 已记录');
  await expect(p.getByLabel(/加餐，1 项/)).toBeVisible();
  await tap(p, '回到今天');
  await expect(p.getByLabel(/加餐，1 项/)).toHaveCount(0);
});

test('切换家人后不沿用趋势页码、测量记录或教练回答', async ({ page: p }) => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await openProfile(p);
  await tab(p, '身体');
  await tap(p, '末页');
  await p.getByLabel('问教练', { exact: true }).click();
  await p.getByLabel('教练问题').fill('晚餐白米饭');
  await p.getByLabel('发送问题').click();
  await see(p, '你问：晚餐白米饭');
  await p.getByLabel('关闭教练').click();
  await tab(p, '今日');
  await p.getByLabel('切换档案，当前为测试').click();
  await tap(p, '添加家人');
  await tap(p, '同意并继续');
  await p.getByLabel('称呼').fill('小乙');
  for (let i = 0; i < 6; i++) await tap(p, '下一步');
  await tap(p, '完成家人建档');
  await tab(p, '身体');
  await expect(p.getByLabel('测量记录页码')).toHaveCount(0);
  await expect(p.getByLabel(/^2025-12-20，/)).toHaveCount(0);
  await p.getByLabel('问教练', { exact: true }).click();
  const panel = p.getByTestId('dialog-panel');
  await expect(panel).toContainText('小乙 · 今天');
  await expect(panel).not.toContainText('白米饭');
  await expect(panel).not.toContainText('确认份量');
});
