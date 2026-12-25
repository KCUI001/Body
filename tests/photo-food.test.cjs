const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseNutritionLabelText, foodFromParsedLabel, kjToKcal } = require('../src/food/photo/nutritionLabel');
const { lookupBarcodeFood, lookupMemberBarcode, normalizeBarcode } = require('../src/food/photo/barcode');
const { alignDishesWithLibrary } = require('../src/food/photo/vision');
const { emptyFood, recordBatch, totals, conflict } = require('../src/food/model');

test('营养成分表离线解析自动将千焦换算为千卡，并支持按每份克数折算每100克数值', () => {
  const cnLabel = `
    高蛋白希腊酸奶
    营养成分表
    项目 每100克 NRV%
    能量 418.4 千焦 5%
    蛋白质 9.6 克 16%
    脂肪 2.5 克 4%
    碳水化合物 8.2 克 3%
    钠 55 毫克 3%
  `;
  const parsed = parseNutritionLabelText(cnLabel);
  assert.ok(parsed);
  assert.equal(parsed.name, '高蛋白希腊酸奶');
  assert.equal(parsed.fromKj, true);
  assert.equal(parsed.kcalPer100g, 100);
  assert.equal(parsed.proteinPer100g, 9.6);
  assert.equal(parsed.fatPer100g, 2.5);
  assert.equal(parsed.carbsPer100g, 8.2);

  // Per-serving (每份 30克) normalization to per-100g
  const perServing = parseNutritionLabelText(
    '项目 每份(25克)\n能量 500kJ\n蛋白质 6.0g\n脂肪 3.0g\n碳水化合物 12.0g',
    '坚果燕麦棒',
  );
  assert.ok(perServing);
  assert.equal(perServing.servingGrams, 25);
  assert.equal(perServing.kcalPer100g, Math.round((500 / 4.184) * 4));
  assert.equal(perServing.proteinPer100g, 24);
  assert.equal(perServing.fatPer100g, 12);
  assert.equal(perServing.carbsPer100g, 48);

  const built = foodFromParsedLabel(perServing, '6912345678901');
  assert.match(built.id, /^custom:barcode:6912345678901:/);
  assert.equal(built.grams, 25);
  assert.equal(kjToKcal(418.4), 100);
});

test('条形码优先命中成员已绑定的自建条码与内置高频包装库，非法条码被拒绝', async () => {
  assert.equal(normalizeBarcode('690-7992-512556'), '6907992512556');
  assert.equal(normalizeBarcode('12345'), null);

  const builtin = await lookupBarcodeFood('6907992512556', []);
  assert.equal(builtin.source, 'builtin');
  assert.equal(builtin.food.name, '纯牛奶（盒装）');
  assert.equal(builtin.food.grams, 250);

  const customBound = foodFromParsedLabel(
    parseNutritionLabelText('能量 1200千焦 蛋白质 20克 脂肪 4克 碳水化合物 35克', '自建蛋白饼干'),
    '6999999888887',
  );
  const memberHit = await lookupBarcodeFood('6999999888887', [customBound]);
  assert.equal(memberHit.source, 'member');
  assert.equal(memberHit.food.name, '自建蛋白饼干');
  assert.equal(lookupMemberBarcode([customBound], '6999999888887').id, customBound.id);
});

test('一图多菜识别优先对齐本机标准词条，继承过敏与素食校验，并支持原子批量记餐', () => {
  const aligned = alignDishesWithLibrary(
    [
      {
        name: '白米饭',
        estimatedGrams: 150,
        kcalPer100g: 130,
        proteinPer100g: 2.6,
        carbsPer100g: 28,
        fatPer100g: 0.3,
      },
      {
        name: '宫保花生鸡丁',
        estimatedGrams: 180,
        kcalPer100g: 195,
        proteinPer100g: 18.5,
        carbsPer100g: 9.2,
        fatPer100g: 9.5,
        animal: true,
      },
    ],
    [],
  );

  assert.equal(aligned.length, 2);
  assert.equal(aligned[0].matchedLocal, true);
  assert.equal(aligned[0].grams, 150);
  assert.equal(aligned[1].matchedLocal, false);

  // Allergy & vegetarian safety check on AI-recognized dish
  const warnAllergy = conflict(aligned[1].food, { allergies: ['花生'], diet: 'normal' });
  assert.match(warnAllergy, /花生/);
  const warnVeg = conflict(aligned[1].food, { allergies: [], diet: 'vegetarian' });
  assert.match(warnVeg, /动物性食材/);

  // Batch record into meal log and custom foods
  const updated = recordBatch(
    emptyFood,
    '2026-12-25',
    '午餐',
    aligned.map((d) => ({ food: d.food, grams: d.grams })),
  );
  assert.equal(updated.log['2026-12-25'].午餐.length, 2);
  assert.equal(updated.custom.length, 1);
  assert.equal(updated.custom[0].name, '宫保花生鸡丁');
  assert.ok(totals(updated, '2026-12-25', '午餐').kcal > 500);
});
