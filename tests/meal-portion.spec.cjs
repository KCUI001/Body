const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Taipei' });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const diet = (p) => p.getByRole('tab', { name: '饮食', exact: true }).click();
const grams = (p) => p.getByLabel('实际份量（克）');
const head = (p) => p.evaluate(() => localStorage.getItem('@body:local:v3'));

async function create(p) {
  await p.clock.install({ time: new Date('2026-12-14T10:00:00+08:00') });
  await p.goto('/');
  await button(p, '开始建档').click();
  await button(p, '同意并继续').click();
  await p.getByLabel('称呼').fill('虚构小禾');
  await button(p, '女').click();
  await button(p, '下一步').click();
  await p.getByLabel('年龄').fill('31');
  await p.getByLabel('身高').fill('165');
  await p.getByLabel('体重').fill('60');
  for (let i = 0; i < 5; i++) await button(p, '下一步').click();
  await p.getByLabel('过敏和忌口').fill('牛奶');
  await button(p, '生成我的计划').click();
  await diet(p);
}

async function total(p, count, kcal) {
  await expect(p.getByTestId('dialog-panel')).toHaveCount(0);
  await expect(p.getByLabel(new RegExp('^早餐，' + count + ' 项，' + kcal + ' / '))).toBeVisible();
  await expect(p.getByText(new RegExp('已摄入 ' + kcal + ' / '))).toBeVisible();
}

for (const reducedMotion of ['no-preference', 'reduce']) {
  test('过敏提示、取消和补记连点，发布失败后重试并重开 • ' + reducedMotion, async ({ page: p }) => {
    await p.emulateMedia({ reducedMotion });
    await create(p);
    await button(p, '前一天').click();
    await button(p, '添加早餐').click();
    await expect(p.getByText('补记 2026-12-13 早餐')).toBeVisible();
    const search = p.getByLabel('搜索食物');
    const milk = p.getByText('全脂牛奶', { exact: true });
    await expect(milk).toHaveCount(0);
    await search.fill('全脂牛奶');
    await expect(p.getByText('注意忌口或过敏原「牛奶」', { exact: true })).toBeVisible();
    await milk.click();
    await expect(p.getByRole('dialog')).toContainText('注意忌口或过敏原「牛奶」');
    await grams(p).fill('50');
    await p.keyboard.press('Escape');
    await expect(p.getByTestId('dialog-panel')).toHaveCount(0);
    await expect(search).toHaveValue('全脂牛奶');
    await milk.click();
    await expect(grams(p)).toHaveValue('250');
    await grams(p).fill('200');
    const before = await head(p);
    expect(before).toBeTruthy();
    // Fail the publication, after staging the meal. The previous head must
    // remain readable and retry must publish the pending choice only once.
    await p.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === '@body:local:v3') {
          Storage.prototype.setItem = set;
          throw new DOMException('Storage full', 'QuotaExceededError');
        }
        return set.call(this, key, value);
      };
    });
    await button(p, '记入早餐').evaluate((el) => {
      el.click();
      el.click();
    });
    await total(p, 1, 122);
    await expect(p.getByRole('alert')).toContainText('记录尚未保存到本机');
    expect(await head(p)).toEqual(before);
    await button(p, '重试保存').click();
    await expect(button(p, '重试保存')).toHaveCount(0);
    expect(await head(p)).not.toEqual(before);
    await p.reload();
    await diet(p);
    await expect(p.getByText(/已摄入 0 \/ /)).toBeVisible();
    await button(p, '前一天').click();
    await total(p, 1, 122);
    await p.getByLabel(/^早餐，1 项/).click();
    await expect(button(p, '修改全脂牛奶，200克')).toBeVisible();
  });
}

test('早餐追加、编辑和替换需逐项核对份量和合计', async ({ page: p }) => {
  await create(p);
  async function add(name, amount) {
    await button(p, '添加早餐').click();
    await p.getByText(name, { exact: true }).click();
    await grams(p).fill(amount);
  }
  await add('白米饭', '100');
  await button(p, '记入早餐').click();
  await total(p, 1, 130);
  await add('水煮鸡蛋', '100');
  await button(p, '追加到早餐').click();
  await total(p, 2, 285);
  await p.getByLabel(/^早餐，2 项/).click();
  await button(p, '修改白米饭，100克').click();
  await grams(p).fill('50');
  await button(p, '保存份量').click();
  await total(p, 2, 220);
  await expect(button(p, '修改白米饭，50克')).toBeVisible();
  await add('白米饭', '200');
  await button(p, '替换整餐').click();
  await expect(p.getByText('替换后，这餐原来的 2 条记录会被移除。')).toBeVisible();
  await button(p, '取消').click();
  await expect(grams(p)).toHaveValue('200');
  await expect(p.getByText('早餐已有 2 项')).toBeVisible();
  await button(p, '替换整餐').click();
  await button(p, '确认替换').click();
  await total(p, 1, 260);
  await p.reload();
  await diet(p);
  await total(p, 1, 260);
  await p.getByLabel(/^早餐，1 项/).click();
  await expect(button(p, '修改白米饭，200克')).toBeVisible();
});
