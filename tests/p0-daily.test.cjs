const test = require('node:test');
const assert = require('node:assert/strict');
const { mealDisplay } = require('../src/food/nutritionDisplay');
const { meals } = require('../src/food/model');

const entry = (kcal) => ({ food: { kcal, protein: 0, carbs: 0, fat: 0 }, grams: 50 });

test('三餐按全天目标分配，加餐只记摄入，餐次先汇总再取整', () => {
  const targets = { kcal: 2310, protein: 111, carbs: 300, fat: 74 };
  const portions = [entry(121), entry(121)];
  const rows = meals.map((meal) => mealDisplay(meal, portions, targets));
  assert.deepEqual(
    rows.map((row) => row.target),
    [693, 924, 693, null],
  );
  assert.deepEqual(
    rows.map((row) => row.amount),
    ['121 / 693', '121 / 924', '121 / 693', 121],
  );
  assert.equal(mealDisplay('早餐', [], targets).amount, '0 / 693');
});

test('目标不可用时，区分未记、已记零千卡和实际摄入', () => {
  assert.equal(mealDisplay('早餐', [], null).amount, null);
  assert.equal(mealDisplay('早餐', [entry(0)], null).amount, 0);
  assert.equal(mealDisplay('早餐', [entry(120)], null).amount, 60);
});
