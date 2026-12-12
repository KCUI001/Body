const test = require('node:test');
const assert = require('node:assert/strict');
const {
  conflict,
  customFood,
  demoFood,
  emptyFood,
  record,
  searchFoods,
  summary,
  totals,
  validGrams,
  writeMeal,
} = require('../src/food/model');
const { library } = require('../src/food/library');

const today = '2026-12-12';
const yesterday = '2026-12-11';
const regular = { allergies: [], diet: 'normal' };
const rice = { food: library.find((f) => f.id === '169757'), grams: 150 };
const egg = { food: library.find((f) => f.id === '173424'), grams: 50 };

test('food • scale per 100 g and round after summing', () => {
  assert.deepEqual(summary([rice]), { kcal: 195, protein: 4, carbs: 42.3, fat: 0.4 });
  assert.equal(summary([egg, egg]).kcal, 155);
  const demo = demoFood(today);
  assert.equal(totals(demo, today, '晚餐').kcal, 0);
  assert.equal(totals(demo, today).kcal, 1136);
  assert.equal(totals(demo, yesterday).kcal, 0);
});

test('food • append, edit, replace and remove only the chosen meal and local date', () => {
  const base = record(record(emptyFood, yesterday, '早餐', rice, 'append'), today, '早餐', egg, 'append');
  const added = record(base, today, '早餐', rice, 'append');
  assert.equal(totals(added, today).kcal, 273);
  assert.equal(totals(base, today).kcal, 78);
  const edited = record(added, today, '早餐', { ...rice, grams: 100 }, 1);
  assert.equal(totals(edited, today).kcal, 208);
  const replaced = record(edited, today, '早餐', rice, 'replace');
  assert.deepEqual(replaced.log[today].早餐, [rice]);
  const updated = writeMeal(replaced, today, '早餐', []);
  assert.equal(updated.log[today], undefined);
  assert.deepEqual(updated.log[yesterday].早餐, [rice]);
  assert.deepEqual(emptyFood, { log: {}, custom: [] });
});

test('food • search, frequency and sorting use a consistent per-100 g basis', () => {
  const used = record(emptyFood, today, '早餐', egg, 'append');
  assert.equal(searchFoods(used, regular, '', '常用')[0], egg.food);
  assert.equal(searchFoods(used, regular, ' 西红柿 ', '常用')[0].name, '番茄');
  for (const order of ['热量低', '蛋白质高']) {
    const result = searchFoods(used, regular, '', order);
    assert.ok(
      result
        .slice(1)
        .every((item, i) =>
          order === '热量低' ? result[i].kcal <= item.kcal : result[i].protein >= item.protein,
        ),
    );
  }
});

test('food • usage order follows edits and deletions, independent of search and old snapshots', () => {
  const old = writeMeal(emptyFood, today, '早餐', [egg, egg]);
  const first = (data) => searchFoods(data, regular, '', '常用')[0];
  assert.equal(first(old), egg.food);
  assert.equal(searchFoods(old, regular, '米饭', '常用')[0], rice.food);
  const edited = writeMeal(old, today, '早餐', [rice, rice]);
  assert.equal(first(edited), rice.food);
  assert.equal(first(old), egg.food);
  const added = writeMeal(edited, yesterday, '晚餐', [egg]);
  assert.equal(first(added), rice.food);
  assert.equal(first(writeMeal(added, today, '早餐', [])), egg.food);
});

test('food • avoid known allergens in suggestions, warn in explicit searches', () => {
  const profile = { diet: 'vegetarian', allergies: ['花生', '坚果', '大豆'] };
  const result = searchFoods(demoFood(today), profile, '', '常用');
  assert.ok(result.every((item) => !item.animal && !/花生|核桃|鸡蛋|豆腐|豆浆/.test(item.name)));
  const peanut = searchFoods(emptyFood, profile, '花生', '热量低')[0];
  assert.match(conflict(peanut, profile), /花生/);
  const milk = { diet: 'normal', allergies: ['对牛奶过敏'] };
  assert.ok(searchFoods(emptyFood, milk, '', '蛋白质高').every((item) => !/牛奶|酸奶/.test(item.name)));
});

test('food • numeric limits and reusable custom food with unknown ingredients', () => {
  for (const bad of ['0', '-5', '1.2.3', '0.001', '1e3', '', '5001']) assert.equal(validGrams(bad), false);
  assert.ok(validGrams('20.5'));
  const label = { name: '薄饼', kcal: '220', carbs: '35', protein: '11', fat: '4' };
  assert.equal(customFood({ ...label, carbs: '' }), null);
  assert.equal(customFood({ ...label, carbs: '98' }), null);
  assert.equal(customFood({ ...label, kcal: '1000' }), null);
  const entry = { food: customFood(label), grams: 120 };
  const data = record(
    record(emptyFood, today, '加餐', entry, 'append'),
    today,
    '加餐',
    { ...entry, food: customFood(label) },
    'append',
  );
  assert.equal(totals(data, today).kcal, 528);
  assert.deepEqual(searchFoods(data, regular, '', '自定义'), [entry.food]);
  assert.match(conflict(entry.food, { ...regular, allergies: ['牛奶'] }), /核对配料/);
});
