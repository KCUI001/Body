const { test } = require('node:test');
const assert = require('node:assert/strict');
const { answerFor, coachContext, questions } = require('../src/coach/model');
const { customFood, demoFood, emptyFood, record } = require('../src/food/model');
const { library } = require('../src/food/library');
const { emptyTraining, recordSet, replaceCurrent, stopTraining } = require('../src/training/model');
const { warnings, ruleVersion } = require('../src/utils/safety');

const now = '2026-12-12';
const previous = '2026-12-11';
const future = '2026-12-19';
const profile = {
  start: now,
  name: '测试',
  gender: 'female',
  age: 26,
  height: 168,
  weight: 59,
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
function context(page, date = now, overrides = {}) {
  return coachContext(
    page,
    date,
    { profile, training: emptyTraining, food: demoFood(now), ...overrides },
    now,
  );
}
const rice = library.find((f) => f.name === '白米饭');

test('跟练只针对实际待练的一组，替换遵守进度、限制和日期', () => {
  let training = recordSet(profile, emptyTraining, now, 8, 0);
  let ctx = context('跟练', now, { training });
  assert.equal(questions(ctx)[0], '徒手深蹲怎么做？');
  assert.match(answerFor('怎么做？', ctx).text, /徒手深蹲.*\n第 2 \/ 2 组/);
  assert.equal(answerFor('换成别的动作，替代徒手深蹲', ctx).action.label, '换成坐姿起立');
  assert.equal(answerFor('换掉靠墙俯卧撑', ctx).action, undefined);
  training = replaceCurrent(profile, training, now);
  ctx = context('跟练', now, { training });
  assert.match(answerFor('当前动作怎么练？', ctx).text, /坐姿起立.*椅子/);
  training = recordSet(profile, training, now, 8, 0);
  ctx = context('跟练', now, { training });
  const move = answerFor('这个动作练哪里？', ctx);
  assert.match(move.text, /靠墙俯卧撑主要练胸臂/);
  assert.match(move.source, /已记录 2 \/ 12 组/);
  assert.equal(answerFor('这个动作能换吗', ctx).action.label, '换成近距推墙');
  assert.equal(answerFor('想换个动作', context('跟练', future)).action, undefined);
  assert.equal(
    answerFor('换动作', context('跟练', now, { training: stopTraining(profile, training, now) })).action,
    undefined,
  );
  const restricted = context('跟练', now, { profile: { ...profile, restrictions: ['膝'] } });
  assert.doesNotMatch(answerFor('这个动作怎么做', restricted).text, /深蹲/);
});

test('本地补记以选中餐次为准，全天汇总与逐餐明细各取实际记录', () => {
  const food = record(demoFood(now), previous, '加餐', { food: rice, grams: 100 }, 'append');
  const ctx = context('记录加餐', previous, { food });
  assert.equal(questions(ctx)[0], '加餐记了什么？');
  const reply = answerFor(questions(ctx)[0], ctx);
  assert.equal(reply.action.meal, '加餐');
  assert.match(reply.text, /加餐已记 130 千卡/);
  assert.match(reply.text, /热量已记 130 千卡，还剩 1830 千卡/);
  assert.match(reply.text, /蛋白质已记 2.7 克，还剩 95.3 克/);
  assert.match(reply.text, /碳水已记 28.2 克/);
  assert.match(reply.text, /脂肪已记 0.3 克/);
  assert.match(reply.source, /2026-12-11/);
  assert.match(reply.text, /加餐 · 白米饭 100 克/);
  assert.match(answerFor('吃了什么？', context('饮食', previous, { food })).text, /加餐 · 白米饭 100 克/);
  assert.doesNotMatch(reply.source, /早餐|牛奶/);
  assert.match(reply.source, /Mifflin-St Jeor/);
  assert.equal(answerFor('还剩多少？', ctx).action.meal, '加餐');
  assert.match(answerFor('蛋白质还有多少？', ctx).text, /还剩 95\.3 克/);
  assert.equal(answerFor('昨天吃了一根香蕉', ctx).action.meal, '加餐');
  assert.equal(answerFor('午餐记录香蕉', ctx).action.meal, '午餐');
  assert.equal(answerFor('今天记录香蕉', ctx).action, undefined);
  assert.equal(answerFor('香蕉', context('饮食')).action.meal, '晚餐');
  assert.equal(answerFor('早餐吃了香蕉', context('今日', future)).action.meal, undefined);
});

test('超出按实际差值展示，缺资料时保留记录，不虚构目标或依据', () => {
  const food = record(emptyFood, now, '午餐', { food: rice, grams: 2000 }, 'append');
  const reply = answerFor('今天还剩多少热量？', context('今日', now, { food }));
  assert.match(reply.text, /热量已记 2600 千卡，超出 540 千卡/);
  assert.match(reply.text, /碳水已记 563.4 克，超出/);
  const unknown = answerFor(
    '营养目标',
    context('记录午餐', now, { food, profile: { ...profile, height: 0 } }),
  );
  assert.match(unknown.text, /暂无法估算每日目标/);
  assert.match(unknown.text, /蛋白质已记 53.8 克/);
  assert.doesNotMatch(unknown.text + unknown.source, /还剩|超出|Mifflin|全天目标/);
});

test('只采纳唯一名称，过敏、素食和自定义配料提示沿用现有规则', () => {
  const ctx = context('记录午餐');
  const answer = answerFor('白米饭有多少热量？', ctx);
  assert.equal(answer.action.kind, 'portion');
  assert.equal(answer.action.item, rice);
  assert.equal(answer.action.meal, '午餐');
  assert.match(answer.source, /USDA SR Legacy 2018，编号 169757/);
  const custom = customFood({ name: '测试饼干', kcal: '440', protein: '5', fat: '10', carbs: '60' });
  const food = { ...emptyFood, custom: [custom] };
  const own = answerFor('测试饼干', context('记录晚餐', now, { food }));
  assert.equal(own.action.item, custom);
  assert.match(own.source, /自定义/);
  assert.doesNotMatch(own.source, /USDA/);
  for (const [question, change, warning] of [
    ['全脂牛奶', { allergies: ['牛奶'] }, /过敏原「牛奶」/],
    ['水煮鸡蛋', { diet: 'vegetarian' }, /动物性/],
    ['测试饼干', { allergies: ['牛奶'] }, /自定义食物，请核对配料/],
  ]) {
    const result = answerFor(
      question,
      context('记录午餐', now, { profile: { ...profile, ...change }, food }),
    );
    assert.match(result.warning, warning);
    assert.equal(result.action.kind, 'eat');
    assert.equal(result.action.meal, '午餐');
  }
  const duplicated = { ...emptyFood, custom: [{ ...custom, name: '白米饭' }] };
  assert.equal(answerFor('白米饭', context('记录午餐', now, { food: duplicated })).action, undefined);
});

test('完整食物名中的餐次不改变记录页，名称外的明确餐次仍生效', () => {
  const bread = customFood({ name: '全麦早餐面包', kcal: '330', protein: '12', fat: '6', carbs: '57' });
  const food = record(emptyFood, now, '午餐', { food: bread, grams: 100 }, 'append');
  const ctx = context('记录晚餐', now, { food });
  for (const [question, meal] of [
    ['全麦早餐面包', '晚餐'],
    ['吃了全麦早餐面包', '晚餐'],
    ['全麦早餐面包有多少热量？', '晚餐'],
    ['加餐记录全麦早餐面包', '加餐'],
    ['今天午餐吃了全麦早餐面包', '午餐'],
    ['早餐全麦早餐面包', '早餐'],
    ['全麦早餐面包加餐', '加餐'],
  ]) {
    const result = answerFor(question, ctx);
    assert.equal(result.action?.item, bread, question);
    assert.equal(result.action.meal, meal, question);
    assert.match(result.source, /全麦早餐面包 · 本机自定义食物/);
  }
  const restricted = context('记录晚餐', now, { food, profile: { ...profile, allergies: ['牛奶'] } });
  const reply = answerFor(bread.name, restricted);
  assert.match(reply.warning, /自定义食物，请核对配料/);
  assert.equal(reply.warning.match(/请核对配料/g).length, 1);
  assert.equal(reply.action.kind, 'eat');
  assert.equal(reply.action.meal, '晚餐');
  assert.equal(answerFor('早餐记录全麦面包', ctx).action.item.name, '全麦面包');
});

test('带餐次的同名或未知食物不会删词后采纳内置食物', () => {
  const first = customFood({ name: '全麦早餐面包', kcal: '330', protein: '12', fat: '6', carbs: '57' });
  const other = customFood({ name: first.name, kcal: '340', protein: '12', fat: '6', carbs: '59.5' });
  const prefix = customFood({ name: '早餐白米饭', kcal: '150', protein: '3', fat: '2', carbs: '30' });
  for (const custom of [[], [first, other]]) {
    const ctx = context('记录晚餐', now, { food: { ...emptyFood, custom } });
    for (const q of ['全麦早餐面包', '记录全麦早餐面包', '加餐吃了全麦早餐面包']) {
      assert.equal(answerFor(q, ctx).action, undefined, q);
    }
  }
  const ctx = context('记录晚餐', now, { food: { ...emptyFood, custom: [prefix] } });
  assert.equal(answerFor(prefix.name, ctx).action.item, prefix);
  assert.equal(answerFor(prefix.name, ctx).action.meal, '晚餐');
  assert.equal(answerFor('早餐记录白米饭', ctx).action.item, rice);
  const duplicate = { ...emptyFood, custom: [prefix, { ...other, name: prefix.name }] };
  assert.equal(answerFor(prefix.name, context('记录晚餐', now, { food: duplicate })).action, undefined);
});

test('未知或歧义问题不套用当前动作、不采纳部分匹配、不引用虚构来源', () => {
  for (const q of [
    '火星饼多少热量？',
    '午餐吃了香蕉蛋糕',
    '早餐加餐白米饭',
    '白米饭和豆腐',
    '酸奶',
    '不吃香蕉',
    '怎么换手机',
    '天气怎么样',
    '宇宙翻滚怎么练',
  ]) {
    const reply = answerFor(q, context('跟练'));
    assert.equal(reply.action, undefined, q);
    assert.equal(reply.source, undefined, q);
  }
});

test('危险信号优先于医疗、替换与饮食，医疗问题只显示能力边界', () => {
  for (const page of ['跟练', '记录晚餐']) {
    const ctx = context(page);
    const danger = answerFor('运动时胸闷，请诊断，我还可以换动作吃香蕉吗？', ctx);
    assert.equal(danger.risk, 'urgent');
    assert.equal(danger.text, warnings.urgent);
    assert.equal(danger.action, undefined);
    for (const q of ['吃了香蕉，请开药', '请诊断，徒手深蹲怎么做？', '想换个动作能替代就医吗']) {
      const reply = answerFor(q, ctx);
      assert.match(reply.text, /无法诊断.*咨询医生/);
      assert.ok(reply.source.includes(ruleVersion));
      assert.equal(reply.action, undefined);
      assert.equal(reply.risk, undefined);
    }
  }
});

test('身体页教练按趋势日期提供食物依据与餐次，未来只读', () => {
  const history = answerFor('加餐白米饭', context('身体', previous));
  assert.match(history.source, /2026-12-11/);
  assert.equal(history.action.kind, 'portion');
  assert.equal(history.action.meal, '加餐');
  const preview = answerFor('加餐白米饭', context('身体', future));
  assert.notEqual(preview.action?.kind, 'portion');
  assert.match(preview.text, /只能查看/);
});
