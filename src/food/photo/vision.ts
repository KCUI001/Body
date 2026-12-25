import { library, type Food } from '../library';
import type { VisionConfig } from './settings';

export type RawVisionDish = {
  name: string;
  estimatedGrams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  animal?: boolean;
};

export type RecognizedDish = {
  key: string;
  food: Food;
  grams: number;
  selected: boolean;
  matchedLocal: boolean;
};

declare global {
  interface Window {
    __BODY_VISION_MOCK__?: (mode: 'dish' | 'label') => Promise<RawVisionDish[]> | RawVisionDish[];
  }
}

export function alignDishesWithLibrary(rawDishes: RawVisionDish[], customFoods: Food[]): RecognizedDish[] {
  const catalog = [...customFoods, ...library];
  return rawDishes
    .filter((d) => d && typeof d.name === 'string' && d.name.trim().length > 0)
    .slice(0, 8)
    .map((dish, idx) => {
      const cleanName = dish.name.trim().slice(0, 32);
      const lower = cleanName.toLowerCase();
      const grams = Math.min(3000, Math.max(5, Math.round(Number(dish.estimatedGrams) || 100)));

      // Prefer exact local USDA / custom match so historical IDs & allergen keywords stay authoritative
      const exact = catalog.find((item) => item.name.toLowerCase() === lower);
      if (exact) {
        return {
          key: `${exact.id}:${idx}`,
          food: exact,
          grams,
          selected: true,
          matchedLocal: true,
        };
      }

      let protein = Math.max(0, Math.min(100, Number(Number(dish.proteinPer100g || 0).toFixed(1))));
      let fat = Math.max(0, Math.min(100, Number(Number(dish.fatPer100g || 0).toFixed(1))));
      let carbs = Math.max(0, Math.min(100, Number(Number(dish.carbsPer100g || 0).toFixed(1))));
      const sum = protein + fat + carbs;
      if (sum > 100) {
        const r = 100 / sum;
        protein = Number((protein * r).toFixed(1));
        fat = Number((fat * r).toFixed(1));
        carbs = Number(Math.max(0, 100 - protein - fat).toFixed(1));
      }
      const kcal = Math.max(0, Math.min(900, Math.round(Number(dish.kcalPer100g) || protein * 4 + carbs * 4 + fat * 9)));
      const id = `custom:photo:${cleanName}:${kcal}:${protein}:${carbs}:${fat}`;

      return {
        key: `${id}:${idx}`,
        food: {
          id,
          name: cleanName,
          grams: 100,
          unit: '份',
          kcal,
          protein,
          carbs,
          fat,
          ...(dish.animal ? { animal: true } : {}),
        },
        grams,
        selected: true,
        matchedLocal: false,
      };
    });
}

const VISION_PROMPT_DISH = `你是一位严谨的营养分析助手。请识别照片中所有可食用的饭菜、饮品或水果，拆分为独立食物条目，返回严格 JSON 数组（不要 Markdown 代码块，不要多余解释）：
[{"name":"中文食物名","estimatedGrams":估算可食克数整数,"kcalPer100g":每100克千卡整数,"proteinPer100g":每100克蛋白质克数,"carbsPer100g":每100克碳水克数,"fatPer100g":每100克脂肪克数,"animal":是否含肉蛋奶动物食材布尔值}]
若照片中没有食物，返回 []。`;

const VISION_PROMPT_LABEL = `请读取照片中的食品营养成分表（若标千焦 kJ 请除以 4.184 换算为千卡 kcal；若按每份标注请换算为每 100 克/毫升数值，并将单份克数填入 estimatedGrams），返回严格 JSON 数组（不要 Markdown）：
[{"name":"包装食品名称","estimatedGrams":单份克数整数,"kcalPer100g":每100克千卡整数,"proteinPer100g":每100克蛋白质克数,"carbsPer100g":每100克碳水克数,"fatPer100g":每100克脂肪克数,"animal":false}]`;

function extractJsonArray(rawText: string): RawVisionDish[] {
  const cleaned = rawText.replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end < start) {
    throw new Error('未能解析识别结果，请换个角度重拍或改用手动搜索。');
  }
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  if (!Array.isArray(parsed)) throw new Error('识别结果格式异常。');
  return parsed;
}

export async function recognizeFoodPhoto(
  base64Jpeg: string,
  mode: 'dish' | 'label',
  config: VisionConfig,
  customFoods: Food[],
): Promise<RecognizedDish[]> {
  if (typeof window !== 'undefined' && window.__BODY_VISION_MOCK__) {
    const mocked = await window.__BODY_VISION_MOCK__(mode);
    return alignDishesWithLibrary(mocked, customFoods);
  }

  if (!config.apiKey.trim()) {
    throw new Error('请先在下方或「我的 → 拍照识餐设置」填入视觉 API Key，或使用免 Key 的「扫条码 / 贴营养表」。');
  }

  const prompt = mode === 'label' ? VISION_PROMPT_LABEL : VISION_PROMPT_DISH;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 22000) : null;

  try {
    if (config.provider === 'gemini') {
      const model = config.model.trim() || 'gemini-2.5-flash';
      const base = (config.endpoint.trim() || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
      const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller?.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inlineData: { mimeType: 'image/jpeg', data: base64Jpeg } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`视觉接口请求失败（HTTP ${res.status}），请检查 API Key 或网络连接。`);
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
      return alignDishesWithLibrary(extractJsonArray(text), customFoods);
    }

    // OpenAI-compatible Vision endpoint (OpenAI / Qwen-VL / SiliconFlow / Doubao / self-hosted gateway)
    const base = (config.endpoint.trim() || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      signal: controller?.signal,
      body: JSON.stringify({
        model: config.model.trim() || 'gpt-4o-mini',
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64Jpeg}` } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`视觉接口请求失败（HTTP ${res.status}），请核对接口地址、模型名与密钥。`);
    }
    const data = await res.json();
    const text = String(data?.choices?.[0]?.message?.content ?? '');
    return alignDishesWithLibrary(extractJsonArray(text), customFoods);
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('识别超时，请检查网络或重试。');
    }
    throw err instanceof Error ? err : new Error('识别未完成，请重试或改用手动搜索。');
  } finally {
    if (timer) clearTimeout(timer);
  }
}
