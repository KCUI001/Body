const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 320, height: 680 }, timezoneId: 'Asia/Taipei' });
const tap = (page, text) => page.getByText(text, { exact: true }).click();
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const see = (page, text) => expect(page.getByText(text)).toBeVisible();
const absent = (page, text) => expect(page.getByText(text)).toHaveCount(0);
const setDay = (page, date) => page.clock.setFixedTime(new Date(date + 'T12:00:00+08:00'));

async function openProfile(page, changes = {}) {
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
    ...changes,
  };
  await setDay(page, profile.start);
  await page.addInitScript((profile) => {
    if (localStorage.getItem('@body:local:v3')) return;
    const data = {
      profile,
      training: { logs: {}, dismissed: [] },
      food: { log: {}, custom: [] },
      metrics: { entries: {}, recovery: {} },
      habits: {},
      hidden: [],
      risk: null,
    };
    localStorage.setItem('@body:local:v2', JSON.stringify({ version: 2, data, draft: null, paused: false }));
  }, profile);
  await page.goto('/');
  await page.waitForFunction(() => !!localStorage.getItem('@body:local:v3'));
}

async function endEarly(page) {
  await tap(page, '提前结束');
  await tap(page, '很累');
  await tap(page, '没有不适，结束训练');
  await see(page, '训练已结束');
}

test('连点只记一组，退出和重载均续记下一组，跨周调整接受后仍可撤销', async ({ page }) => {
  await openProfile(page);
  await tap(page, '开始训练');
  await page.getByRole('button', { name: '完成本组' }).evaluate((button) => {
    button.click();
    button.click();
  });
  await see(page, '全课已做 1 / 10 组');
  await tap(page, '返回周计划');
  await tap(page, '继续');
  await see(page, '第 2 / 2 组');
  await page.reload();
  await tap(page, '继续训练');
  await see(page, '第 2 / 2 组');
  await tap(page, '结束休息');
  await tap(page, '完成本组');
  await see(page, '全课已做 2 / 10 组');
  await see(page, '靠墙俯卧撑');
  await endEarly(page);
  await see(page, /下次训练\s*12月26日/);
  await absent(page, '撤销调整');

  await setDay(page, '2026-12-26');
  await page.reload();
  await tap(page, '开始训练');
  await tap(page, '完成本组');
  await endEarly(page);
  await see(page, /下次训练\s*2027年1月2日/);
  await see(page, '全身力量训练');
  await see(page, /力量每组\s*8\s次 → 6\s次/);
  await expect(page.getByText('撤销调整')).toBeInViewport();
  await tap(page, '接受调整并查看下次训练');
  await expect(page.getByText('2 组 × 6 次')).toHaveCount(5);
  await absent(page, '完成本组');
  await page.reload();
  await tap(page, '查看记录');
  await see(page, /力量每组\s*8\s次 → 6\s次/);
  await tap(page, '撤销调整');
  await see(page, /已撤销/);
  await see(page, /力量每组\s*8\s次$/);
  await absent(page, '撤销调整');
  await tap(page, '查看下次训练');
  await expect(page.getByText('2 组 × 8 次')).toHaveCount(5);
  await page.reload();
  await tab(page, '训练');
  await page.getByLabel('上一周').click();
  await tap(page, '全身力量训练');
  await see(page, /已记录 2 \/ 10 组/);
  await absent(page, /下次训练|撤销调整/);
});

test('训练偏好与实际安排一致时只显示一行时长与天数', async ({ page }) => {
  await openProfile(page, { days: 3, minutes: 35 });
  await tab(page, '训练');
  await see(page, '本周 3 天 · 每次约 35 分钟');
  await absent(page, /档案\s*每周/);
  await tap(page, '训练条件');
  await see(page, /经验\s*初学/);
});

test('核对周计划差异，略过受限有氧日及休息日，疼痛停练不提供下次建议', async ({ page }) => {
  await openProfile(page, { days: 4, minutes: 35, venue: '居家', restrictions: ['膝'] });
  await tab(page, '训练');
  await see(page, /档案\s*每周 4 天 · 每次 35 分钟/);
  await see(page, /安排\s*3 天 · 每次约 12 分钟/);
  await see(page, /避开涉及膝的动作.*缩短课时.*1 天没有合适的动作/);
  await tap(page, '训练条件');
  await see(page, /场地\s*居家/);
  await see(page, /计划用到\s*徒手/);
  await tap(page, '开始');
  await tap(page, '完成本组');
  await endEarly(page);
  await see(page, /下次训练\s*12月22日/);
  await see(page, '调整后的训练');
  await tap(page, '查看下次训练');
  await absent(page, /平地快走|徒手深蹲|完成本组/);
  await setDay(page, '2026-12-22');
  await page.reload();
  await tap(page, '开始训练');
  await tap(page, '疼痛或不适');
  await tap(page, '肩');
  await tap(page, '轻微');
  await see(page, /^训练已停止$/);
  await absent(page, /下次训练|完成本组|撤销调整/);
  await tap(page, '查看周计划');
  await see(page, /另有 1 次训练已停止/);
  await page.getByLabel('下一周').click();
  await see(page, '暂无可用课程');
  await absent(page, '开始');
});

test('旧档场地留空，未确认健康限制只安排通用计划，休息日不能写组', async ({ page }) => {
  await openProfile(page, { days: 3, minutes: 60, equipment: '健身房', experience: '进阶', skipped: [3] });
  await tab(page, '训练');
  await tap(page, '训练条件');
  await see(page, /场地\s*未填写/);
  await see(page, /经验\s*进阶/);
  await see(page, /可用器械\s*健身房器械/);
  await see(page, /初学徒手通用计划/);
  await see(page, /安排\s*3 天 · 每次约 25 分钟/);
  await page.getByText('休息日', { exact: true }).first().click();
  await see(page, /不用补课/);
  await absent(page, /完成本组|下次训练/);
  await tap(page, '查看周计划');
  await tap(page, '开始');
  await tap(page, '完成本组');
  await endEarly(page);
  await see(page, /下次训练\s*12月21日/);
  await see(page, /通用计划暂不调量/);
  await absent(page, /接受调整|撤销调整/);
});

test('午夜后旧页面不能续写前一天的记录，重开只读查看已记的一组', async ({ page }) => {
  await openProfile(page);
  await tap(page, '开始训练');
  await tap(page, '完成本组');
  await tap(page, '结束休息');
  await see(page, '第 2 / 2 组');
  await setDay(page, '2026-12-20');
  await tap(page, '完成本组');
  await see(page, '训练日志');
  await page.reload();
  await tab(page, '训练');
  await see(page, '已记 1 / 10 组');
  await tap(page, '全身力量训练');
  await see(page, '往期记录请查看日志');
  await absent(page, /完成本组|下次训练/);
});

async function completeEasySessions(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openProfile(page, { start: '2026-12-14', minutes: 15 });
  const complete = async () => {
    await tap(page, '开始训练');
    for (let i = 0; i < 3; i++) {
      if (i) await tap(page, '结束休息');
      await tap(page, '完成本组');
    }
    await tap(page, '轻松');
    await tap(page, '没有不适，结束训练');
    await see(page, /已记录 3 \/ 3 组/);
  };
  await complete();
  await page.clock.setSystemTime(new Date('2026-12-21T12:00:00+08:00'));
  await page.reload();
  await complete();
  await see(page, /力量每组\s*8\s次 → 9\s次/);
}

async function changeRestriction(page, area) {
  await tab(page, '我的');
  await tap(page, '编辑档案');
  for (let i = 0; i < 3; i++) await tap(page, '下一步');
  await tap(page, area);
  await tap(page, '下一步');
  await tap(page, '保存档案');
}

const stale = /多做 1 次|有氧多 30 秒|已增加下次训练量|力量每组\s*9 次/;

test('完成后改档无课，首页、跟练和教练依据均不沿用旧加量', async ({ page }) => {
  await completeEasySessions(page);
  await changeRestriction(page, '其他');
  await tap(page, '训练已记录。');
  await see(page, '不再提示这一条');
  await absent(page, stale);
  await see(page, /当前没有可安排的训练/);
  await tap(page, '查看记录');
  await see(page, /当前没有可安排的训练/);
  await absent(page, /撤销调整|接受调整/);
  await page.getByLabel('问教练', { exact: true }).click();
  const panel = page.getByTestId('dialog-panel');
  await tap(panel, '查看训练安排');
  await tap(panel, '查看依据');
  await expect(panel).toContainText('2026-12-21');
  await expect(panel).not.toContainText(stale);
  await expect(panel).toContainText('当前没有可安排的训练');
});

test('首页显示实际加量目标，改档仍有课时按新计划，回看历史只显示记录', async ({ page }) => {
  await completeEasySessions(page);
  await tab(page, '今日');
  await tap(page, '训练已记录。');
  await see(page, /已增加下次训练量.*力量每组 9 次/);
  await changeRestriction(page, '膝');
  await tap(page, '训练已记录。');
  await see(page, /下次按最新计划安排/);
  await absent(page, stale);
  await tap(page, '查看记录');
  await see(page, /力量每组\s*8\s次$/);
  await absent(page, /撤销调整|接受调整/);
  await page.clock.setSystemTime(new Date('2026-12-22T12:00:00+08:00'));
  await page.reload();
  await page.getByLabel(/12月21日.*已完成训练/).click();
  await tap(page, '训练已记录。');
  await see(page, /已记录 3 \/ 3 组.*轻松/);
  await absent(page, /下次|多做 1 次|有氧多 30 秒/);
});
