import type { Food } from '../library';

export type ParsedNutritionLabel = {
  name: string;
  basisGrams: number; // e.g., 100 for "每100g/ml", or 30 for "每份(30g)"
  servingGrams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fromKj: boolean;
};

export function kjToKcal(kj: number): number {
  return Math.round(kj / 4.184);
}

function clampMacro(value: number, max: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Number(Math.min(max, value).toFixed(1));
}

// Deterministic offline parser for Chinese (GB 28050) & English nutrition fact labels.
// Automatically converts kJ -> kcal and normalizes per-serving values to per-100g.
export function parseNutritionLabelText(raw: string, fallbackName = ''): ParsedNutritionLabel | null {
  const text = raw.replace(/\r/g, '\n').replace(/，/g, ',').replace(/：/g, ':');
  if (!text.trim()) return null;

  // Detect basis: "每份(30克)" / "每份 25g" vs default 100g/100ml
  let basisGrams = 100;
  let servingGrams = 100;
  const hasPer100 = /每\s*100\s*(?:克|毫升|g|ml)/i.test(text) || /per\s*100\s*(?:g|ml)/i.test(text);
  const servingMatch =
    /每份(?:\s*[（(]?\s*(\d+(?:\.\d+)?)\s*(?:克|毫升|g|ml)\s*[)）]?)/i.exec(text) ??
    /serving\s*size[:\s]*(\d+(?:\.\d+)?)\s*(?:g|ml)/i.exec(text);
  if (servingMatch) {
    const parsedServing = Number(servingMatch[1]);
    if (parsedServing >= 5 && parsedServing <= 1000) {
      servingGrams = Math.round(parsedServing);
      if (!hasPer100) basisGrams = parsedServing;
    }
  }

  // Extract Energy (kJ or kcal)
  let kcalRaw: number | null = null;
  let fromKj = false;
  const energyKj =
    /(?:能量|热量|energy)[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(?:千焦|kj\b)/i.exec(text) ??
    /(\d+(?:\.\d+)?)\s*(?:千焦|kj\b)/i.exec(text);
  const energyKcal =
    /(?:能量|热量|卡路里|calories|energy)[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(?:千卡|大卡|(?:kcal|cal)\b)/i.exec(
      text,
    ) ?? /(\d+(?:\.\d+)?)\s*(?:千卡|大卡|kcal\b)/i.exec(text);

  if (energyKcal) {
    kcalRaw = Number(energyKcal[1]);
  } else if (energyKj) {
    kcalRaw = Number(energyKj[1]) / 4.184;
    fromKj = true;
  }

  const findNutrient = (pattern: RegExp): number | null => {
    const m = pattern.exec(text);
    return m ? Number(m[1]) : null;
  };

  const proteinRaw = findNutrient(/(?:蛋白质|protein)[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(?:克|g)?/i);
  const fatRaw = findNutrient(/(?:脂肪|总脂肪|total\s*fat|fat)[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(?:克|g)?/i);
  const carbsRaw = findNutrient(
    /(?:碳水化合物|碳水|total\s*carbohydrate|carbohydrate|carbs)[^\d\n]{0,16}(\d+(?:\.\d+)?)\s*(?:克|g)?/i,
  );

  if (kcalRaw === null && proteinRaw === null && fatRaw === null && carbsRaw === null) {
    return null;
  }

  const scale = 100 / basisGrams;
  let protein = clampMacro((proteinRaw ?? 0) * scale, 100);
  let fat = clampMacro((fatRaw ?? 0) * scale, 100);
  let carbs = clampMacro((carbsRaw ?? 0) * scale, 100);

  const macroSum = protein + fat + carbs;
  if (macroSum > 100) {
    const ratio = 100 / macroSum;
    protein = Number((protein * ratio).toFixed(1));
    fat = Number((fat * ratio).toFixed(1));
    carbs = Number(Math.max(0, 100 - protein - fat).toFixed(1));
  }

  const estimatedKcal = protein * 4 + carbs * 4 + fat * 9;
  const kcalPer100g = Math.min(
    900,
    Math.max(0, Math.round(kcalRaw !== null ? kcalRaw * scale : estimatedKcal)),
  );

  // Try to infer a clean product title from the first non-nutrient line if fallbackName is empty
  let inferredName = fallbackName.trim();
  if (!inferredName) {
    const firstLine = text
      .split('\n')
      .map((l) => l.trim())
      .find(
        (l) =>
          l.length >= 2 &&
          l.length <= 24 &&
          !/营养成分|项目|每100|每份|能量|蛋白质|脂肪|碳水|钠|NRV/i.test(l),
      );
    inferredName = firstLine || '包装食品';
  }

  return {
    name: inferredName,
    basisGrams,
    servingGrams,
    kcalPer100g,
    proteinPer100g: protein,
    carbsPer100g: carbs,
    fatPer100g: fat,
    fromKj,
  };
}

export function foodFromParsedLabel(parsed: ParsedNutritionLabel, barcode?: string): Food {
  const cleanName = parsed.name.trim() || '包装食品';
  const prefix = barcode ? `custom:barcode:${barcode}` : 'custom:label';
  const id = [
    prefix,
    cleanName,
    parsed.kcalPer100g,
    parsed.proteinPer100g,
    parsed.carbsPer100g,
    parsed.fatPer100g,
  ].join(':');
  return {
    id,
    name: cleanName,
    grams: parsed.servingGrams || 100,
    unit: '份',
    kcal: parsed.kcalPer100g,
    protein: parsed.proteinPer100g,
    carbs: parsed.carbsPer100g,
    fat: parsed.fatPer100g,
    keywords: barcode ? `条码 ${barcode}` : '营养表',
  };
}
