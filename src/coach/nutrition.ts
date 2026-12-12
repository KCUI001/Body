import { library, type Food } from '../food/library';
import { conflict, meals, totals, type FoodData, type Meal } from '../food/model';
import type { Macros } from '../types';
import { diets, goals, targetsFor } from '../utils/calculations';
import type { Context, Reply } from './model';

const nutrients = [
  ['kcal', '热量', '千卡'],
  ['protein', '蛋白质', '克'],
  ['carbs', '碳水', '克'],
  ['fat', '脂肪', '克'],
] as const;

function balance(sum: Macros, target: Macros | null) {
  return nutrients
    .map(([key, name, unit]) => {
      const logged = name + '已记 ' + sum[key] + ' ' + unit;
      if (!target) return logged;
      const left = Number((target[key] - sum[key]).toFixed(1));
      return logged + '，' + (left < 0 ? '超出 ' : '还剩 ') + Math.abs(left) + ' ' + unit;
    })
    .join('\n');
}

function values(item: Macros) {
  return nutrients.map(([key, name, unit]) => name + ' ' + item[key] + ' ' + unit).join('，');
}

function stripRequest(query: string) {
  return query
    .replace(/^(今天|昨天|明天)/, '')
    .replace(/^(帮我|我想|我|想)/, '')
    .replace(/^(记录|记下|记了|记|添加|加(?!餐)|吃了|吃|喝了|喝)/, '')
    .replace(/^([半一两二]|[0-9.]+)(份|碗|根|个|块|杯|片|克|g)/, '')
    .replace(/的?(有多少热量|多少热量|多少千卡|热量|营养成分|蛋白质|碳水|脂肪)$/, '');
}

function foodMatches(text: string, food: FoodData): { item: Food; meal?: Meal }[] {
  const key = (s: string) => s.normalize('NFKC').replace(/\s/g, '').toLowerCase();
  const foods = [...food.custom, ...library];
  function lookup(query: string) {
    const exact = foods.filter((f) => key(f.name) === query);
    const name = stripRequest(query);
    if (exact.length || !name || name === query) return exact;
    return foods.filter((f) => key(f.name) === name);
  }

  // A meal word may be part of the full name. Keep duplicate hits ambiguous
  // and never splice a meal out of the middle to construct a different food.
  const query = key(text);
  const full = lookup(query);
  if (full.length) return full.map((item) => ({ item }));
  const request = stripRequest(query);
  return meals.flatMap((meal) => {
    const names = new Set<string>();
    if (request.startsWith(meal)) names.add(request.slice(meal.length));
    if (request.endsWith(meal)) names.add(request.slice(0, -meal.length));
    return [...names].flatMap((name) => lookup(name).map((item) => ({ item, meal })));
  });
}

export function nutritionReply(q: string, context: Context): Reply | undefined {
  const { date, now, page, meal, profile, food, session } = context;
  const matches = foodMatches(q, food);
  if (matches.length > 1) return { text: '有多个匹配的食物，请在食物库核对后再记录。' };
  const match = matches[0];
  const named = match ? [] : meals.filter((m) => q.includes(m));
  if (named.length > 1) return { text: '请一次选一个餐次，分别核对记录。' };
  const focus = match?.meal ?? named[0] ?? meal;
  const destination = focus ?? meals.find((m) => !food.log[date]?.[m]?.length) ?? '加餐';
  const text = named.length ? q.replace(named[0], '') : q;
  const item = match?.item;
  const showLog = /吃了什么|吃了哪些|记了什么|记录了什么|记了哪些|饮食记录/.test(text);
  if (!item && !showLog) {
    const diary =
      /还剩|剩余|余量|记了多少|摄入|已记|超了|超出|还差|还缺|目标|还有多少|还可以吃多少|还能吃多少/.test(
        text,
      );
    const general = /^(今天|这天|这餐|这顿|我的)?(饮食|热量|营养|碳水|蛋白质?|脂肪|记录)$/.test(text);
    const inContext = focus || page === '饮食' || /饮食|热量|千卡|营养|碳水|蛋白|脂肪/.test(text);
    if (!general && !(named.length && !text) && !(diary && inContext)) return;
  }

  const sum = totals(food, date);
  const target = targetsFor(profile, session.rest);
  const reference = session.rest ? '休息日' : '训练日';
  const log = meals.flatMap((m) => {
    const rows = food.log[date]?.[m];
    if (!rows?.length) return [];
    const items = rows.map((e) => e.food.name + ' ' + e.grams + ' 克').join('、');
    return [{ meal: m, text: m + ' · ' + items }];
  });
  const profileNote = [goals[profile.goal], '每周 ' + profile.days + ' 天', diets[profile.diet]].join('、');
  const source = [
    item &&
      (item.id.startsWith('custom:')
        ? item.name + ' · 本机自定义食物，按录入的标签值计算。'
        : item.name + ' · USDA SR Legacy 2018，编号 ' + item.id + '。'),
    date + ' · 本机饮食记录，按实际份量合计。',
    ...log.filter((entry) => !showLog || (focus && focus !== entry.meal)).map((entry) => entry.text),
    target && '全天参考 · ' + values(target) + '。',
    target &&
      `按当前档案（${profileNote}）用 Mifflin-St Jeor 公式估算静息消耗，再由 Body 按活动、目标和训练安排调整。`,
  ]
    .filter(Boolean)
    .join('\n');
  const selected = log.find((entry) => entry.meal === focus);
  const mealText =
    focus &&
    (selected
      ? focus + '已记 ' + totals(food, date, focus).kcal + ' 千卡' + (showLog ? '。' : '，明细见依据。')
      : focus + '还没有记录。');
  const contents = focus ? selected?.text : log.map((entry) => entry.text).join('\n') || '当天还没有记录。';
  const warning = item && conflict(item, profile);
  const future = date > now;
  const lines = [
    item && item.name + '（每 100 克）\n' + values(item) + '。',
    mealText,
    showLog && contents,
    target ? reference + ' · 全天目标 ' + target.kcal + ' 千卡' : '暂无法估算每日目标，仅显示实际记录。',
    balance(sum, target),
    target && sum.kcal > target.kcal && '无需刻意补偿。',
    future && '这一天还未到，只能查看。',
  ];
  const reply: Reply = { text: lines.filter(Boolean).join('\n'), source };
  if (warning) {
    const check = warning.endsWith('请核对配料') ? '' : '请核对配料，';
    reply.warning = warning + '。' + check + '已吃的食物可在饮食页自行记录。';
  }
  if (future) reply.action = { kind: 'eat', label: '查看饮食' };
  else if (item && !warning) {
    reply.action = { kind: 'portion', meal: destination, item, label: '记入' + destination + ' · 确认份量' };
  } else {
    reply.action = { kind: 'eat', meal: destination, label: '查看' + destination + '食物库' };
  }
  return reply;
}
