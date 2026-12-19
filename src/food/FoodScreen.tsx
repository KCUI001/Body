import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react-native';
import { useBody } from '../store/body';
import { addDays, today } from '../utils/date';
import { targetsFor } from '../utils/calculations';
import { Bowl } from '../components/Bowl';
import { between, Button, Card, C, figures, fieldStyle, Hint, Link, row, Tap } from '../ui';
import type { Macros } from '../types';
import { conflict, meals, searchFoods, totals, type FoodData, type Order, type Meal } from './model';
import { mealDisplay, nutrients } from './nutritionDisplay';
import { PortionSheet, type Selection } from './PortionSheet';

type Props = {
  date: string;
  meal?: Meal;
  onMeal: (meal?: Meal) => void;
  targets: Macros | null;
  rest: boolean;
  onDate: (date: string) => void;
};

const orders: Order[] = ['常用', '热量低', '蛋白质高', '自定义'];

function TargetDetails({ targets, rest }: { targets: Macros; rest: boolean }) {
  const profile = useBody((s) => s.profile);
  const other = targetsFor(profile, !rest);
  if (!other) return null;
  const training = rest ? other : targets;
  const recovery = rest ? targets : other;
  return (
    <>
      <Text style={s.heading}>训练日和休息日的目标</Text>
      <Hint>
        训练日 {training.kcal} 千卡 · 碳水 {training.carbs} 克
      </Hint>
      <Hint>
        休息日 {recovery.kcal} 千卡 · 碳水 {recovery.carbs} 克
      </Hint>
      <Hint>
        为了给训练提供能量，训练日多预留 {training.kcal - recovery.kcal} 千卡，折合{' '}
        {training.carbs - recovery.carbs} 克碳水。蛋白质和脂肪目标不变。
      </Hint>
      <Hint>三餐按 3∶4∶3 分配热量，加餐也计入全天摄入。</Hint>
    </>
  );
}

function DailyBudget({ values, targets, rest }: Pick<Props, 'targets' | 'rest'> & { values: Macros }) {
  const [details, setDetails] = useState(false);
  const DetailArrow = details ? ChevronUp : ChevronDown;
  const remaining = targets ? targets.kcal - values.kcal : null;
  return (
    <Card>
      <View>
        <View style={[between, { columnGap: 8, flexWrap: 'wrap' }]}>
          <Text style={s.heading}>
            {remaining === null ? '已记录 ' : remaining < 0 ? '超出 ' : '还剩 '}
            <Text style={[figures, { fontSize: 28 }]}>
              {remaining === null ? values.kcal : Math.abs(remaining)}
            </Text>{' '}
            千卡
          </Text>
          <Tap
            style={[row, { minHeight: 44, gap: 3 }]}
            accessibilityLabel="营养明细"
            accessibilityState={{ expanded: details }}
            onPress={() => setDetails(!details)}
          >
            <Text style={s.details}>{details ? '收起' : '明细'}</Text>
            <DetailArrow size={17} color={C.blue} />
          </Tap>
        </View>
        {targets ? (
          <Hint>
            {rest ? '休息日' : '训练日'} · 已摄入 {values.kcal} / {targets.kcal} 千卡
          </Hint>
        ) : (
          <Hint>当前档案暂不估算营养目标。</Hint>
        )}
      </View>
      <View style={{ gap: 12 }}>
        {nutrients.map(([key, label, color]) => (
          <View key={key} style={{ gap: 6 }}>
            <View style={[between, { alignItems: 'flex-start', gap: 6 }]}>
              <Text style={s.name}>{label}</Text>
              <Text style={[figures, s.amount, { flexShrink: 1, textAlign: 'right' }]}>
                {values[key]}
                {targets && ' / ' + targets[key]} 克
              </Text>
            </View>
            {targets && (
              <View style={s.track}>
                <View
                  style={{
                    backgroundColor: color,
                    width: `${Math.min(100, (values[key] / Math.max(targets[key], 1)) * 100)}%`,
                    height: 7,
                  }}
                />
              </View>
            )}
          </View>
        ))}
      </View>
      {remaining !== null && remaining < 0 && <Hint>偶尔超出没关系，不用刻意少吃。</Hint>}
      {details && (
        <View style={[s.divider, { paddingTop: 12, gap: 8 }]}>
          {targets && <TargetDetails targets={targets} rest={rest} />}
          <Hint>
            营养值按可食部分估算，非医疗建议。内置数据来自美国农业部 FoodData Central（SR Legacy，2018 年）。
          </Hint>
        </View>
      )}
    </Card>
  );
}

function DayLog({ date, onDate, rest, targets, onMeal }: Props) {
  const food = useBody((s) => s.food);
  const [selection, setSelection] = useState<Selection>();
  const [expanded, setExpanded] = useState<Meal>();
  const now = today();
  const future = date > now;
  const MealRow = future ? View : Tap;
  return (
    <View style={{ gap: 16 }}>
      <View style={between}>
        <Tap style={s.icon} accessibilityLabel="前一天" onPress={() => onDate(addDays(date, -1))}>
          <ChevronLeft color={C.ink} size={21} />
        </Tap>
        <View style={[row, { flex: 1, flexWrap: 'wrap', justifyContent: 'center', columnGap: 10 }]}>
          <Text style={s.heading}>
            {date === now ? '今天  ' : ''}
            {date.slice(0, 4) !== now.slice(0, 4) && date.slice(0, 4) + '年'}
            {Number(date.slice(5, 7))}月{Number(date.slice(8))}日
          </Text>
          {date !== now && <Link label="回到今天" onPress={() => onDate(today())} />}
        </View>
        <Tap
          style={s.icon}
          accessibilityLabel="后一天"
          disabled={date >= now}
          onPress={() => onDate(addDays(date, 1))}
        >
          <ChevronRight color={date >= now ? C.muted : C.ink} size={21} />
        </Tap>
      </View>
      <DailyBudget values={totals(food, date)} targets={targets} rest={rest} />
      {future && <Hint>可先看安排，当天再记录。</Hint>}
      <Card style={{ gap: 0, paddingVertical: 6 }}>
        {meals.map((meal, index) => {
          const entries = food.log[date]?.[meal] ?? [];
          const { target: budget, amount } = mealDisplay(meal, entries, targets);
          const open = expanded === meal;
          const Arrow = open ? ChevronUp : ChevronDown;
          const recorded = amount === null ? '未记录' : amount + ' 千卡';
          const planned = budget !== null ? '目标 ' + budget + ' 千卡' : '暂无目标';
          return (
            <View key={meal} style={[s.group, index > 0 && s.divider]}>
              <View style={row}>
                <MealRow
                  accessibilityLabel={
                    !future && entries.length ? `${meal}，${entries.length} 项，${recorded}` : undefined
                  }
                  accessibilityState={entries.length ? { expanded: open } : undefined}
                  style={[row, { gap: 12, flex: 1 }]}
                  onPress={
                    future
                      ? undefined
                      : () => (entries.length ? setExpanded(open ? undefined : meal) : onMeal(meal))
                  }
                >
                  <Bowl meal={meal} size={48} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={[row, { gap: 6, flexWrap: 'wrap' }]}>
                      <Text style={s.heading}>{meal}</Text>
                      {!!entries.length && <Arrow size={18} color={C.muted} />}
                    </View>
                    <Hint>{future ? planned : recorded}</Hint>
                    {!future && !open && entries.length > 0 && (
                      <View style={[row, { gap: 4 }]}>
                        <Text numberOfLines={1} style={{ flexShrink: 1, color: C.muted, fontSize: 14 }}>
                          {entries
                            .slice(0, 2)
                            .map(({ food }) => food.name)
                            .join('、')}
                        </Text>
                        {entries.length > 2 && (
                          <Text style={{ flexShrink: 0, color: C.muted, fontSize: 14 }}>
                            等 {entries.length} 项
                          </Text>
                        )}
                      </View>
                    )}
                  </View>
                </MealRow>
                {!future && (
                  <Tap accessibilityLabel={'添加' + meal} style={s.icon} onPress={() => onMeal(meal)}>
                    <View style={s.add}>
                      <Plus color={C.blue} size={20} />
                    </View>
                  </Tap>
                )}
              </View>
              {open &&
                entries.map(({ food: item, grams }, i) => (
                  <Tap
                    key={i}
                    style={[row, { minHeight: 44, gap: 8 }]}
                    onPress={() => setSelection({ meal, item, index: i })}
                    accessibilityLabel={'修改' + item.name + '，' + grams + '克'}
                  >
                    <Text style={[s.name, { flex: 1 }]}>{item.name}</Text>
                    <Hint>{grams} 克</Hint>
                    <Pencil color={C.muted} size={15} />
                  </Tap>
                ))}
            </View>
          );
        })}
      </Card>
      {selection && <PortionSheet date={date} selection={selection} close={() => setSelection(undefined)} />}
    </View>
  );
}

const pageSize = 16;

function Library({ date, meal, onMeal }: Props & { meal: Meal }) {
  // Keep the covered list stable while the sheet opens and while the write
  // updates the log. Cancelling resumes live results without losing the query.
  const [choice, setChoice] = useState<{ selection: Selection; food: FoodData }>();
  const food = useBody((s) => choice?.food ?? s.food);
  const select = React.useCallback((selection: Selection) => setChoice({ selection, food }), [food]);
  return (
    <Card>
      <LibraryContent date={date} meal={meal} food={food} select={select} />
      {choice && (
        <PortionSheet
          date={date}
          selection={choice.selection}
          close={() => setChoice(undefined)}
          saved={() => onMeal()}
        />
      )}
    </Card>
  );
}

const LibraryContent = React.memo(function LibraryContent({
  date,
  meal,
  food,
  select,
}: {
  date: string;
  meal: Meal;
  food: FoodData;
  select: (selection: Selection) => void;
}) {
  const profile = useBody((s) => s.profile);
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<Order>('常用');
  const [limit, setLimit] = useState(pageSize);
  function search(text: string) {
    setQuery(text);
    setLimit(pageSize);
  }
  const results = useMemo(() => searchFoods(food, profile, query, order), [food, profile, query, order]);
  return (
    <>
      {date !== today() && (
        <Text style={s.heading}>
          补记 {date} {meal}
        </Text>
      )}
      <View style={[row, { flexWrap: 'wrap', gap: 10 }]}>
        <View style={[row, s.search]}>
          <Search size={19} color={C.muted} />
          <TextInput
            style={[fieldStyle, { flex: 1, minWidth: 0 }]}
            accessibilityLabel="搜索食物"
            placeholder="搜索食物"
            placeholderTextColor={C.muted}
            value={query}
            onChangeText={search}
            maxLength={36}
          />
          {!!query && (
            <Tap accessibilityLabel="清空搜索" onPress={() => search('')} style={s.icon}>
              <X size={18} color={C.muted} />
            </Tap>
          )}
        </View>
        <Link label="新建食物" onPress={() => select({ meal, name: query.trim() })} />
      </View>
      <View style={[row, { flexWrap: 'wrap', gap: 4 }]}>
        {orders.map((kind) => (
          <Tap
            key={kind}
            accessibilityState={{ selected: order === kind }}
            style={[s.sort, order === kind && { backgroundColor: C.pale }]}
            onPress={() => {
              setOrder(kind);
              setLimit(pageSize);
            }}
          >
            <Text
              style={{
                color: order === kind ? C.blue : C.muted,
                fontSize: 15,
                fontWeight: order === kind ? '700' : '400',
              }}
            >
              {kind}
            </Text>
          </Tap>
        ))}
      </View>
      <View>
        {!!results.length && <Hint style={{ marginBottom: 8 }}>每 100 克</Hint>}
        {(profile.allergies.length > 0 || profile.diet === 'vegetarian') && (
          <Hint>常用列表已过滤已知忌口，仍需核对配料表。</Hint>
        )}
        {!results.length && <Hint>{query ? '没找到食物。' : '暂无食物。'}可按包装营养表新建。</Hint>}
        {results.slice(0, limit).map((item) => {
          const note = conflict(item, profile);
          return (
            <Tap
              key={item.id}
              style={[row, s.divider, { minHeight: 70, paddingVertical: 12, gap: 10 }]}
              onPress={() => select({ meal, item })}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.heading}>{item.name}</Text>
                <Hint>
                  {item.kcal} 千卡　蛋白质 {item.protein} 克
                </Hint>
                {note && <Text style={s.warning}>{note}</Text>}
              </View>
              <ChevronRight color={C.muted} size={18} />
            </Tap>
          );
        })}
      </View>
      {results.length > limit && (
        <Button variant="soft" label="显示更多食物" onPress={() => setLimit((n) => n + pageSize)} />
      )}
    </>
  );
});

export default function FoodScreen(props: Props) {
  return props.meal && props.date <= today() ? (
    <Library key={props.date + props.meal} {...props} meal={props.meal} />
  ) : (
    <DayLog key={props.date} {...props} />
  );
}

const s = StyleSheet.create({
  heading: { fontSize: 16, fontWeight: '700', color: C.ink },
  name: { fontSize: 16, lineHeight: 23, color: C.ink },
  details: { fontSize: 15, fontWeight: '600', color: C.blue },
  amount: { fontSize: 15, lineHeight: 23, fontVariant: ['tabular-nums'], color: C.muted },
  warning: { fontSize: 15, lineHeight: 23, color: C.red },
  search: { backgroundColor: C.bg, borderRadius: 12, paddingLeft: 12, flexGrow: 1, flexBasis: 150 },
  track: { height: 7, backgroundColor: C.bg, borderRadius: 8, overflow: 'hidden' },
  group: { paddingVertical: 14, gap: 4 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  sort: {
    minHeight: 44,
    minWidth: 44,
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderRadius: 10,
  },
  add: {
    backgroundColor: C.pale,
    borderRadius: 22,
    height: 38,
    width: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
});
