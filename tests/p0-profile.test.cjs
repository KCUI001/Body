const { test } = require('node:test');
const assert = require('node:assert/strict');
const { profileReceipt } = require('../src/screens/profileReceipt');
const {
  emptyTraining,
  getSession,
  recordSet,
  finishTraining,
  stopTraining,
} = require('../src/training/model');
const { addDays } = require('../src/utils/date');
const { advance } = require('../src/screens/onboarding/reducer');
const { draftFor } = require('../src/store/defaults');
const { targetsFor } = require('../src/utils/calculations');

const date = '2026-12-28';
const profile = {
  start: date,
  age: 30,
  height: 165,
  weight: 60,
  gender: 'female',
  goal: 'maintain',
  diet: 'normal',
  equipment: '徒手',
  experience: '初学',
  days: 3,
  minutes: 35,
  restrictions: [],
  skipped: [],
  special: false,
};
const state = (delta = {}, training = emptyTraining) => ({
  profile: { ...profile, ...delta },
  training,
  metrics: { recovery: {} },
  demo: false,
  paused: false,
  blocked: false,
});

test('已有档案逐步通过不确认跳过项，改称呼后课程和营养目标保持不变，旧五步草稿自动对齐七步', () => {
  for (const skipped of [[], [3], [1, 2, 3, 4]]) {
    const before = state({ skipped, name: '原称呼' }).profile;
    let draft = draftFor({ ...before, name: '新称呼' });
    for (let step = 0; step < 7; step++) {
      const next = advance(draft, false, step === 0);
      assert.equal(next.step, step + 1);
      draft = { ...draft, ...next };
    }
    assert.deepEqual(draft.profile, { ...before, name: '新称呼' });
    assert.deepEqual(targetsFor(draft.profile, false), targetsFor(before, false));
    assert.deepEqual(getSession(draft.profile, emptyTraining, date), getSession(before, emptyTraining, date));
  }
  // Legacy 5-step draft (without wizard:7) maps step 4 -> 6 seamlessly
  const legacy = { profile, step: 4, numbers: { age: '30', height: '165', weight: '60' } };
  assert.equal(advance(legacy, false, true).step, 7);
});

test('明确重选只清除当前步，主动跳过不重复，保留跳过仍验证数值', () => {
  const draft = draftFor({ ...profile, skipped: [1, 3, 4] }, 5);
  assert.deepEqual(advance(draft, false, true).profile.skipped, [1, 4]);
  assert.deepEqual(advance(draft, true, true).profile.skipped, [1, 3, 4]);
  assert.deepEqual(advance({ ...draft, step: 3 }, true, false).profile.skipped, [1, 3, 4, 2]);
  assert.match(advance({ ...draft, step: 1, numbers: { age: '111' } }, false, false).error, /核对年龄/);
});

test('同热量换高蛋白或少碳水，两类日目标均反映配比，素食不虚报调整', () => {
  const { nutrition, plan } = profileReceipt(state(), state({ diet: 'high-protein' }), date);
  assert.match(nutrition.summary, /2010 千卡，配比已调整/);
  assert.deepEqual(
    nutrition.rows.map((row) => row.values.map((x) => x.value)),
    [
      ['2010 千卡', '96 → 119 克', '263 → 240 克', '64 克'],
      ['1910 千卡', '96 → 119 克', '238 → 215 克', '64 克'],
    ],
  );
  assert.deepEqual(plan.changes, []);
  const low = profileReceipt(state(), state({ diet: 'low-carb' }), date);
  assert.equal(low.nutrition.rows[0].values[3].value, '64 → 72 克');
  const veg = profileReceipt(state(), state({ diet: 'vegetarian' }), date);
  assert.match(veg.nutrition.summary, /目标不变/);
  assert.deepEqual(veg.edits, ['饮食偏好 均衡 → 素食']);
});

test('估算开始、暂停和始终不可用时不填零，不自定估算条件', () => {
  const incomplete = state({ weight: 0 });
  const lost = profileReceipt(state(), incomplete, date).nutrition;
  assert.match(lost.summary, /今日起暂停/);
  assert.match(lost.rows[0].title, /原目标/);
  assert.equal(lost.rows[0].values[0].value, '2010 千卡');
  const available = profileReceipt(incomplete, state(), date).nutrition;
  assert.match(available.summary, /今日起可估算/);
  assert.match(available.rows[1].title, /新目标/);
  const skipped = profileReceipt(incomplete, state({ skipped: [3] }), date);
  assert.deepEqual(skipped.nutrition.rows, []);
  assert.match(skipped.nutrition.reason, /健康限制/);
  assert.match(skipped.plan.notes.join(), /入门徒手/);
  const fresh = profileReceipt({ ...state(), demo: true }, state({ skipped: [3] }), date);
  assert.match(fresh.plan.notes.join(), /健康限制未确认.*入门徒手/);
  assert.doesNotMatch(fresh.plan.summary, /按个人档案/);
  assert.match(fresh.nutrition.summary, /暂不估算营养目标，仍可记餐/);
  assert.match(lost.summary, /待补体重/);
  assert.match(profileReceipt(state(), state({ age: 80 }), date).nutrition.reason, /不适合通用估算/);
});

test('相同日目标模板下，训练日变休息日仍按当天实际值比较，跨年列出增减课程', () => {
  const r = profileReceipt(state(), state({ days: 4 }), addDays(date, 2));
  assert.match(r.nutrition.summary, /2010 → 1910 千卡/);
  assert.match(r.nutrition.reason, /训练日改为休息日/);
  assert.equal(r.nutrition.rows[0].values[2].value, '263 → 238 克');
  assert.deepEqual(
    r.plan.changes.map((x) => x.date),
    ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-05'],
  );
  assert.match(r.plan.changes[0].title, /→ 休息日/);
  assert.match(r.plan.changes[1].title, /休息日 → 背部与臀腿/);
});

test('只改场地、限制排序或对当前徒手课程无影响的目标，不虚报课表变化', () => {
  const from = state({ restrictions: ['腕', '肩'] });
  const to = state({ venue: '健身房', restrictions: ['肩', '腕'], goal: 'gain' });
  const r = profileReceipt(from, to, date);
  assert.deepEqual(r.plan.changes, []);
  assert.match(r.plan.summary, /不变/);
  assert.deepEqual(r.edits, ['运动目标 保持健康 → 增肌', '场地 未填 → 健身房']);
  assert.match(r.nutrition.summary, /2010 → 2160 千卡/);
});

test('训练中改限制保留已记组数，一周一次也能看到下一课，所有受限时不虚构下一课', () => {
  const once = { days: 1 };
  const log = recordSet({ ...profile, ...once }, emptyTraining, date, 8, 0);
  const a = state(once, log);
  const r = profileReceipt(a, state({ ...once, restrictions: ['膝'] }, log), date);
  assert.match(r.plan.notes.join(), /已停止.*保留.*1 组/);
  assert.match(r.plan.next, /1月4日.*调整后的训练/);
  assert.deepEqual(
    r.plan.changes.map((x) => x.date),
    ['2027-01-04'],
  );
  assert.match(r.plan.changes[0].lines.join(), /移除.*徒手深蹲/);
  const none = profileReceipt(a, state({ ...once, restrictions: ['其他'] }, log), date);
  assert.match(none.plan.next, /没有可安排/);
  assert.match(none.plan.notes.join(), /没有合适的动作/);
  assert.equal(log.logs[date].sets.length, 1);
});

test('跟练中只换饮食或场地不会停练，也不把已开始的这课列为下一课', () => {
  const training = recordSet(profile, emptyTraining, date, 8, 0);
  const from = state({}, training);
  const to = state({ diet: 'high-protein', venue: '户外' }, training);
  const { plan } = profileReceipt(from, to, date);
  assert.deepEqual(plan.changes, []);
  assert.deepEqual(plan.notes, []);
  assert.match(plan.summary, /已记 1 组，进度保留/);
  assert.match(plan.next, /12月30日/);
});

test('已完成或疼痛停止的课不作为新课，经验变化列出真实组次和日期', () => {
  const started = recordSet(profile, emptyTraining, date, 8, 0);
  for (const training of [finishTraining(started, date, '适中'), stopTraining(profile, started, date)]) {
    const r = profileReceipt(state({}, training), state({ experience: '进阶' }, training), date);
    assert.equal(r.plan.changes[0].date, '2026-12-30');
    assert.match(r.plan.next, /12月30日/);
    assert.match(r.plan.changes[0].lines.join(), /2 组 × 8 次 → 3 组 × 10 次/);
  }
});

test('示例、暂停或被拦截的档案不做比较，也不向它们展示回执', () => {
  for (const flag of ['demo', 'paused', 'blocked']) {
    const hidden = { ...state({ weight: 90, equipment: '哑铃' }), [flag]: true };
    assert.equal(profileReceipt(state(), hidden, date), null);
    assert.deepEqual(
      profileReceipt(hidden, state(), date),
      profileReceipt({ ...state(), demo: true }, state(), date),
    );
    assert.doesNotMatch(JSON.stringify(profileReceipt(hidden, state(), date)), /→|哑铃|不变/);
  }
});
