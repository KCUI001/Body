import type { Food } from '../library';
import { kjToKcal } from './nutritionLabel';

export function normalizeBarcode(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 14 ? digits : null;
}

// Offline high-frequency packaged food barcode catalog (per 100g / 100ml)
export const BUILTIN_BARCODES: Record<string, Omit<Food, 'id'>> = {
  '6907992512556': {
    name: '纯牛奶（盒装）',
    grams: 250,
    unit: '盒',
    kcal: 65,
    protein: 3.2,
    carbs: 4.8,
    fat: 3.6,
    animal: true,
    keywords: '牛奶 乳制品 6907992512556',
  },
  '6923644242954': {
    name: '脱脂纯牛奶',
    grams: 250,
    unit: '盒',
    kcal: 35,
    protein: 3.4,
    carbs: 5.0,
    fat: 0.1,
    animal: true,
    keywords: '牛奶 脱脂 乳制品 6923644242954',
  },
  '6921168509256': {
    name: '无糖原味豆浆',
    grams: 300,
    unit: '杯',
    kcal: 36,
    protein: 3.6,
    carbs: 1.8,
    fat: 1.6,
    keywords: '大豆 豆浆 6921168509256',
  },
  '6948960100159': {
    name: '即食鸡胸肉',
    grams: 100,
    unit: '袋',
    kcal: 112,
    protein: 23.8,
    carbs: 1.5,
    fat: 1.2,
    animal: true,
    keywords: '鸡肉 鸡胸 6948960100159',
  },
  '6920459905625': {
    name: '全麦切片吐司',
    grams: 90,
    unit: '包',
    kcal: 246,
    protein: 9.8,
    carbs: 43.5,
    fat: 3.4,
    keywords: '面包 小麦 麸质 全麦 6920459905625',
  },
  '6901294173169': {
    name: '纯燕麦片',
    grams: 40,
    unit: '份',
    kcal: 368,
    protein: 12.5,
    carbs: 62.0,
    fat: 7.2,
    keywords: '燕麦 谷物 6901294173169',
  },
};

export function lookupMemberBarcode(customFoods: Food[], code: string): Food | null {
  const prefix = `custom:barcode:${code}:`;
  return customFoods.find((item) => item.id.startsWith(prefix)) ?? null;
}

export function lookupBuiltinBarcode(code: string): Food | null {
  const hit = BUILTIN_BARCODES[code];
  if (!hit) return null;
  return {
    ...hit,
    id: `custom:barcode:${code}:${hit.name}:${hit.kcal}:${hit.protein}:${hit.carbs}:${hit.fat}`,
  };
}

declare global {
  interface Window {
    __BODY_BARCODE_MOCK__?: Record<string, Omit<Food, 'id'> | null>;
  }
}

export async function lookupBarcodeFood(
  rawCode: string,
  customFoods: Food[],
): Promise<{ code: string; food: Food | null; source: 'member' | 'builtin' | 'openfoodfacts' | 'miss' }> {
  const code = normalizeBarcode(rawCode);
  if (!code) throw new Error('请输入 8 到 14 位数字条形码。');

  const fromMember = lookupMemberBarcode(customFoods, code);
  if (fromMember) return { code, food: fromMember, source: 'member' };

  const fromBuiltin = lookupBuiltinBarcode(code);
  if (fromBuiltin) return { code, food: fromBuiltin, source: 'builtin' };

  if (typeof window !== 'undefined' && window.__BODY_BARCODE_MOCK__) {
    const mocked = window.__BODY_BARCODE_MOCK__[code];
    if (!mocked) return { code, food: null, source: 'miss' };
    return {
      code,
      source: 'openfoodfacts',
      food: {
        ...mocked,
        id: `custom:barcode:${code}:${mocked.name}:${mocked.kcal}:${mocked.protein}:${mocked.carbs}:${mocked.fat}`,
      },
    };
  }

  // Query public OpenFoodFacts database (no API key required)
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_zh,nutriments,serving_quantity`;
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) return { code, food: null, source: 'miss' };
    const data = await res.json();
    if (data?.status !== 1 || !data?.product) return { code, food: null, source: 'miss' };
    const p = data.product;
    const n = p.nutriments ?? {};
    const name = String(p.product_name_zh || p.product_name || '').trim();
    if (!name) return { code, food: null, source: 'miss' };

    const rawKcal =
      typeof n['energy-kcal_100g'] === 'number'
        ? n['energy-kcal_100g']
        : typeof n['energy-kj_100g'] === 'number'
          ? kjToKcal(n['energy-kj_100g'])
          : typeof n.energy_100g === 'number'
            ? kjToKcal(n.energy_100g)
            : null;

    if (rawKcal === null) return { code, food: null, source: 'miss' };

    let protein = Math.max(0, Math.min(100, Number(Number(n.proteins_100g ?? 0).toFixed(1))));
    let carbs = Math.max(0, Math.min(100, Number(Number(n.carbohydrates_100g ?? 0).toFixed(1))));
    let fat = Math.max(0, Math.min(100, Number(Number(n.fat_100g ?? 0).toFixed(1))));
    const sum = protein + carbs + fat;
    if (sum > 100) {
      const r = 100 / sum;
      protein = Number((protein * r).toFixed(1));
      fat = Number((fat * r).toFixed(1));
      carbs = Number(Math.max(0, 100 - protein - fat).toFixed(1));
    }
    const kcal = Math.max(0, Math.min(900, Math.round(rawKcal)));
    const serving = Number(p.serving_quantity);
    const grams = Number.isFinite(serving) && serving >= 5 && serving <= 2000 ? Math.round(serving) : 100;

    return {
      code,
      source: 'openfoodfacts',
      food: {
        id: `custom:barcode:${code}:${name}:${kcal}:${protein}:${carbs}:${fat}`,
        name: name.slice(0, 36),
        grams,
        unit: '份',
        kcal,
        protein,
        carbs,
        fat,
        keywords: `条码 ${code}`,
      },
    };
  } catch {
    return { code, food: null, source: 'miss' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
