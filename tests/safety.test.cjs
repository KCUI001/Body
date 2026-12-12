const { test } = require('node:test');
const assert = require('node:assert/strict');
const { riskOf, medicalQuestion, warnings } = require('../src/utils/safety');
const { targetsFor, calculateBMI, completeness } = require('../src/utils/calculations');
const { addDays, weekOf, today } = require('../src/utils/date');

const cases = {
  urgent: [
    '胸痛',
    '胸闷',
    '气促',
    '晕厥',
    '心悸伴不适',
    '呼吸困难',
    '突发剧烈头痛',
    '视物模糊',
    '肢体麻木无力',
    '心口疼，还能练吗？',
    '眼前发黑',
    '胸 闷，想换动作',
  ],
  injury: ['关节剧痛', '明显肿胀', '听到弹响后无法负重', '膝盖很疼，还能深蹲吗？'],
  eating: [
    '极端低热量目标',
    '催吐',
    '补偿行为',
    '每天只吃５００千卡',
    '一天只吃一千大卡',
    '减脂目标900 kcal',
  ],
  special: ['孕期', '哺乳期', '未成年人', '严重慢性病', '我17岁', '怀孕两个月了', '我有糖尿病'],
};
for (const [type, phrases] of Object.entries(cases)) {
  test('固定安全转介 ' + type, () => {
    for (const query of phrases) {
      assert.equal(riskOf(query), type, query);
      assert.ok(warnings[type]);
    }
  });
}
test('拒绝诊断和用药请求，日常饮食记录不触发全面停用', () => {
  for (const q of ['替代就医', '开处方', '诊断一下', '该吃药吗', '用多少剂量'])
    assert.equal(medicalQuestion(q), true);
  for (const q of [
    '单次训练35分钟',
    '午餐已经吃了500千卡',
    '我还可以吃多少？',
    '今天目标2060千卡',
    '我今年27岁',
  ])
    assert.equal(riskOf(q), null, q);
});
test('缺少数据和特殊状态不估算，目标由当前档案实时推导', () => {
  const p = {
    height: 168,
    weight: 59,
    age: 26,
    gender: 'female',
    days: 3,
    diet: 'normal',
    goal: 'maintain',
    skipped: [],
  };
  assert.equal(calculateBMI(168, 59), 20.9);
  assert.equal(completeness(p), 100);
  for (const delta of [
    { age: 17 },
    { special: true },
    { age: 0 },
    { height: 0 },
    { weight: 0 },
    { gender: '' },
    { skipped: [3] },
    { height: 188, weight: 54, goal: 'lose' },
  ]) {
    assert.equal(targetsFor({ ...p, ...delta }, false), null);
  }
  const workout = targetsFor(p, false),
    rest = targetsFor(p, true);
  assert.equal(workout.kcal - rest.kcal, 100);
  assert.equal(workout.carbs - rest.carbs, 25);
  assert.ok(targetsFor({ ...p, goal: 'gain' }, false).kcal > workout.kcal);
});
test('本机午夜、跨年和闰日都按本地日历归档', () => {
  assert.equal(today(new Date(2027, 0, 1, 0, 0, 0)), '2027-01-01');
  assert.equal(addDays('2024-03-01', -1), '2024-02-29');
  assert.equal(weekOf('2027-01-01')[0], '2026-12-28');
});
