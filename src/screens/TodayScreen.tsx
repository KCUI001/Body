import React, { useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Droplets,
  Layers,
  Lightbulb,
  Moon,
  PersonStanding,
  Play,
  Plus,
} from 'lucide-react-native';
import { getSession, sessionWithFeedback } from '../training/model';
import { Meal, meals, totals } from '../food/model';
import { mealDisplay, nutrients } from '../food/nutritionDisplay';
import { Bowl } from '../components/Bowl';
import { useBody, Habit } from '../store/body';
import { addDays, localDate, today, weekOf, dateLabel } from '../utils/date';
import { completeness, missing, targetsFor } from '../utils/calculations';
import { Card, Title, C, Tap, Hint, Link, figures, row, between } from '../ui';

type Props = {
  date: string;
  setDate: (d: string) => void;
  train: (session: boolean) => void;
  eat: (m?: Meal) => void;
  setup: () => void;
};
const habits = [
  ['饮水', Droplets, '#3383EE', '#E8F3FF'],
  ['拉伸', PersonStanding, '#E7792E', '#FFF1E4'],
  ['睡眠', Moon, '#8054D7', '#F1EDFF'],
] as const;
function useLayout() {
  const { width, fontScale } = useWindowDimensions();
  return {
    wide: width >= 1050 && fontScale < 1.4,
    small: width < 540,
    tiny: width < 375 || fontScale >= 1.25,
    enlarged: fontScale > 1.15,
  };
}
function Training({ date, train }: Pick<Props, 'date' | 'train'>) {
  const { training, profile } = useBody();
  const { small, tiny, enlarged } = useLayout();
  const t = getSession(profile, training, date);
  const now = date === today();
  const ended = t.completed || t.stopped;
  const label = t.rest
    ? '查看周计划'
    : ended
      ? '查看记录'
      : !now
        ? '查看训练'
        : t.started
          ? '继续训练'
          : '开始训练';
  const paused = t.title === '暂停训练' || t.stopped;
  const stacked = small || enlarged;
  const primary = now && !t.rest && !ended;
  return (
    <View style={[!stacked && between, { gap: 16, paddingVertical: small ? 6 : 14, paddingHorizontal: 4 }]}>
      <View style={{ gap: 9, flexShrink: 1 }}>
        {ended && (
          <Text style={[s.detail, { color: t.completed ? C.green : C.red }]}>
            {t.completed ? '训练已结束' : '训练已停止'}
          </Text>
        )}
        <Text
          accessibilityRole="header"
          style={{ color: paused ? C.red : C.ink, fontWeight: '800', fontSize: tiny ? 24 : small ? 27 : 31 }}
        >
          {t.title}
        </Text>
        {t.rest ? (
          <Text style={[s.detail, paused && { color: C.red }]}>
            {t.title === '休息日' ? '给身体一点恢复时间。' : t.note}
          </Text>
        ) : (
          <View style={[row, { gap: 16, flexWrap: 'wrap' }]}>
            {!ended && (
              <View style={s.metric}>
                <Clock3 size={17} color={C.blue} />
                <Text style={s.detail}>{t.minutes} 分钟</Text>
              </View>
            )}
            <View style={s.metric}>
              <Layers size={16} color={C.blue} />
              <Text style={s.detail}>
                {t.started ? t.done + ' / ' + t.total + ' 组' : t.exercises.length + ' 个动作'}
              </Text>
            </View>
          </View>
        )}
        {t.stopped && <Text style={[s.detail, { color: C.red }]}>{t.note}</Text>}
      </View>
      <Tap
        style={[row, s.action, { backgroundColor: primary ? C.blue : C.pale }]}
        onPress={() => train(!t.rest)}
      >
        {primary && <Play size={16} color="white" fill="white" />}
        <Text style={{ color: primary ? 'white' : C.blue, fontSize: 16, fontWeight: '700', flexShrink: 1 }}>
          {label}
        </Text>
        {!primary && <ArrowRight size={17} color={C.blue} />}
      </Tap>
    </View>
  );
}

function Progress({ fraction, color }: { fraction: number; color: string }) {
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: C.bg }}>
      <View
        style={{
          height: 6,
          borderRadius: 3,
          backgroundColor: color,
          width: `${Math.min(100, fraction * 100)}%`,
        }}
      />
    </View>
  );
}

function Nutrition({ date, eat, setup }: Pick<Props, 'date' | 'eat' | 'setup'>) {
  const { food, profile, training, demo } = useBody();
  const { small, tiny, enlarged } = useLayout();
  const missingFields = demo ? [] : missing(profile);
  const future = date > today();
  const eaten = totals(food, date);
  const target = targetsFor(profile, getSession(profile, training, date).rest);
  const remaining = target ? target.kcal - eaten.kcal : null;
  const stackMeals = enlarged || eaten.kcal >= 10000;
  const compactMeal = small && !stackMeals;
  return (
    <Card
      style={{
        padding: tiny ? 14 : small ? 17 : 24,
        gap: small ? 14 : 21,
        flexGrow: 1,
        justifyContent: 'space-between',
      }}
    >
      <View style={{ gap: 6 }}>
        <View style={[between, s.wrap]}>
          <Title>{date === today() ? '今日营养' : '营养记录'}</Title>
          <Link label="饮食详情" arrow onPress={() => eat()} />
        </View>
        {remaining !== null ? (
          <Text style={s.detail}>
            {remaining < 0 ? '超出' : '还可摄入'}{' '}
            <Text style={[figures, { fontSize: tiny ? 26 : 30, color: C.blue }]}>
              {Math.abs(remaining).toLocaleString('en-US')}
            </Text>{' '}
            千卡
          </Text>
        ) : (
          <Hint>暂无营养目标，仅显示实际摄入。</Hint>
        )}
        {target && <Progress fraction={eaten.kcal / target.kcal} color={C.blue} />}
        <View style={[between, s.wrap]}>
          <Text style={s.unit}>
            已摄入 <Text style={s.num}>{eaten.kcal.toLocaleString('en-US')}</Text> 千卡
          </Text>
          {target && (
            <Text style={s.unit}>
              目标 <Text style={s.num}>{target.kcal.toLocaleString('en-US')}</Text> 千卡
            </Text>
          )}
        </View>
      </View>
      {missingFields.length > 0 ? (
        <Tap onPress={setup} style={{ gap: 5, minHeight: 48 }}>
          <View style={[between, s.wrap]}>
            <Text style={{ color: C.ink, fontSize: 15, fontWeight: '600' }}>
              档案待补充 · 已填 {completeness(profile)}%
            </Text>
            <View style={[row, { gap: 4 }]}>
              <Text style={{ color: C.blue, fontSize: 15, fontWeight: '600' }}>去补填</Text>
              <ArrowRight color={C.blue} size={17} />
            </View>
          </View>
          <Hint>{missingFields.join('、')}</Hint>
        </Tap>
      ) : (
        !target && <Link label="核对档案" arrow onPress={setup} />
      )}
      <View style={{ flexDirection: stackMeals ? 'column' : 'row', gap: small ? 12 : 20 }}>
        {nutrients.map(([key, name, color]) => (
          <View
            key={key}
            style={{ flex: stackMeals ? undefined : 1, gap: 7, justifyContent: 'space-between' }}
          >
            <View style={[!compactMeal && between, { flexWrap: 'wrap', gap: 4 }]}>
              <Text style={{ fontSize: 15, color: C.ink, fontWeight: '600' }}>{name}</Text>
              <Text style={s.detail}>{eaten[key]} 克</Text>
            </View>
            {target && <Progress fraction={eaten[key] / target[key]} color={color} />}
          </View>
        ))}
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, gap: 10 }}>
        <View style={[between, s.wrap]}>
          <Text style={{ color: C.ink, fontWeight: '600', fontSize: 15 }}>三餐热量</Text>
          <Text style={s.unit}>
            {future
              ? target
                ? '目标（千卡）'
                : '暂无目标'
              : target
                ? '已记 / 目标（千卡）'
                : '已记（千卡）'}
          </Text>
        </View>
        <View style={{ flexDirection: stackMeals ? 'column' : 'row', gap: 8 }}>
          {meals.slice(0, 3).map((meal) => {
            const { kcal, target: budget, amount } = mealDisplay(meal, food.log[date]?.[meal] ?? [], target);
            const value = future ? budget : (amount ?? '未记录');
            return (
              <Tap
                key={meal}
                accessibilityLabel={(future ? '查看' : '记录') + meal}
                accessibilityHint={[
                  !future && (kcal === null ? '未记录' : '已记 ' + kcal + ' 千卡'),
                  budget !== null && '目标 ' + budget + ' 千卡',
                ]
                  .filter(Boolean)
                  .join('，')}
                onPress={() => eat(date > today() ? undefined : meal)}
                style={{
                  flex: stackMeals ? undefined : 1,
                  minHeight: 48,
                  gap: compactMeal ? 5 : 10,
                  alignItems: 'center',
                  flexDirection: compactMeal ? 'column' : 'row',
                  justifyContent: stackMeals ? 'flex-start' : 'center',
                }}
              >
                <Bowl meal={meal} size={small ? 40 : 48} />
                <View
                  style={[
                    {
                      gap: 4,
                      alignItems: compactMeal ? 'center' : 'flex-start',
                      maxWidth: '100%',
                      flexShrink: 1,
                    },
                    stackMeals && { ...between, flex: 1, flexWrap: 'wrap' },
                  ]}
                >
                  <View style={{ ...row, gap: 4 }}>
                    <Text style={{ fontWeight: '600', fontSize: 15, color: C.ink }}>{meal}</Text>
                    {kcal === null && !future && <Plus color={C.blue} size={15} />}
                  </View>
                  {value !== null && (
                    <Text style={[s.unit, { textAlign: 'center', fontVariant: ['tabular-nums'] }]}>
                      {value}
                    </Text>
                  )}
                </View>
              </Tap>
            );
          })}
        </View>
      </View>
    </Card>
  );
}
function Week({ date, setDate }: Pick<Props, 'date' | 'setDate'>) {
  const { profile, training } = useBody();
  const { small } = useLayout();
  const days = weekOf(date);
  const count = days.filter((d) => training.logs[d]?.status === 'finished').length;
  const now = today();
  const planned = days.filter((d) => !getSession(profile, training, d).rest).length;
  return (
    <Card style={{ padding: small ? 14 : 22, gap: 14 }}>
      <View style={[between, s.wrap]}>
        <Title>{days.includes(now) ? '本周训练' : localDate(date).getMonth() + 1 + '月训练'}</Title>
        <View style={[row, { gap: 8 }]}>
          {date !== now && <Link label="回到今天" onPress={() => setDate(now)} />}
          <Tap
            accessibilityLabel="上一周"
            hitSlop={5}
            style={s.chevron}
            onPress={() => setDate(addDays(date, -7))}
          >
            <ChevronLeft size={18} color={C.muted} />
          </Tap>
          <Tap
            accessibilityLabel="下一周"
            hitSlop={5}
            style={s.chevron}
            onPress={() => setDate(addDays(date, 7))}
          >
            <ChevronRight size={18} color={C.muted} />
          </Tap>
        </View>
      </View>
      <View style={between}>
        {days.map((d, i) => {
          const selected = d === date;
          const { completed, rest } = getSession(profile, training, d);
          return (
            <Tap
              key={d}
              accessibilityLabel={dateLabel(d) + (completed ? ' 已完成训练' : rest ? ' 休息' : ' 训练')}
              accessibilityState={{ selected }}
              onPress={() => setDate(d)}
              style={{
                flex: 1,
                maxWidth: 45,
                alignItems: 'center',
                paddingTop: 10,
                paddingBottom: 5,
                borderRadius: 15,
                gap: 6,
                backgroundColor: selected ? C.blue : 'transparent',
              }}
            >
              <Text style={{ fontSize: 15, color: selected ? 'white' : C.muted }}>{'一二三四五六日'[i]}</Text>
              <Text style={[figures, { fontSize: 17, color: selected ? 'white' : C.ink }]}>
                {localDate(d).getDate()}
              </Text>
              <View style={{ height: 16, justifyContent: 'center' }}>
                {completed ? (
                  <Check color={selected ? 'white' : C.green} size={16} strokeWidth={2.5} />
                ) : !rest ? (
                  <View
                    style={{
                      height: 6,
                      width: 6,
                      borderRadius: 3,
                      backgroundColor: selected ? 'white' : C.blue,
                    }}
                  />
                ) : null}
              </View>
            </Tap>
          );
        })}
      </View>
      <View style={between}>
        <Hint>
          已完成{' '}
          <Text style={s.num}>
            {count} / {planned}
          </Text>{' '}
          次
        </Hint>
        <View style={[row, { gap: 6 }]}>
          <View style={{ height: 6, width: 6, borderRadius: 3, backgroundColor: C.blue }} />
          <Hint>训练日</Hint>
        </View>
      </View>
    </Card>
  );
}
function Habits({ date }: { date: string }) {
  const { habits: log, patch } = useBody();
  const items = log[date] || {};
  const future = date > today();
  const [history, show] = useState(false);
  function toggle(name: Habit) {
    patch({ habits: { ...log, [date]: { ...items, [name]: !items[name] } } });
  }
  return (
    <Card style={{ gap: 10, padding: 22, flexGrow: 1, justifyContent: 'space-between' }}>
      <View style={[between, s.wrap]}>
        <Title>习惯打卡</Title>
        <Link label={history ? '收起' : '历史记录'} arrow={!history} onPress={() => show(!history)} />
      </View>
      {future && <Hint>当天可以打卡。</Hint>}
      {habits.map(([name, Icon, color, bg]) => {
        const done = !!items[name];
        return (
          <Tap
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done }}
            accessibilityLabel={name}
            key={name}
            onPress={() => toggle(name)}
            disabled={future}
            style={[row, { gap: 13, minHeight: 57 }]}
          >
            <View style={{ backgroundColor: bg, padding: 11, borderRadius: 15 }}>
              <Icon size={23} color={color} />
            </View>
            <Text style={{ flex: 1, fontWeight: '600', fontSize: 17, color: C.ink }}>{name}</Text>
            <View
              style={{
                width: 25,
                height: 25,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: done ? 0 : 1.6,
                borderColor: '#C9D2DE',
                backgroundColor: done ? C.blue : 'white',
              }}
            >
              {done && <Check size={16} color="white" strokeWidth={3} />}
            </View>
          </Tap>
        );
      })}
      {history &&
        Array.from({ length: 7 }, (_, i) => addDays(date, -i)).map((d) => (
          <View style={[between, s.wrap]} key={d}>
            <Hint>{d.slice(5)}</Hint>
            <Hint>
              {habits
                .filter(([n]) => log[d]?.[n])
                .map(([n]) => n)
                .join('、') || '未打卡'}
            </Hint>
          </View>
        ))}
    </Card>
  );
}
function Reminder({ date }: { date: string }) {
  const { profile, training, hidden, patch } = useBody();
  const [expanded, show] = useState(false);
  const t = sessionWithFeedback(profile, training, date, today());
  const id = t.rest ? 'rest' : t.started ? 'feedback' : 'prepare';
  if (hidden.includes(id) || t.stopped || (t.rest && t.title !== '休息日')) return null;
  const copy = t.completed
    ? ['训练已记录。', t.note]
    : t.rest
      ? ['休息日不用补练。', '两次训练之间留了恢复时间。']
      : t.started
        ? ['练完后记下感受。', '最近两次的完成情况和疲劳程度会影响下次训练量。']
        : ['先热身，疼痛时停下。', '从小幅度的活动开始，慢慢进入训练状态。'];
  return (
    <Card style={{ gap: 10, backgroundColor: '#E7EEFF', padding: 22, flexGrow: 1, justifyContent: 'center' }}>
      <Tap
        style={[row, { gap: 10, minHeight: 40 }]}
        onPress={() => show(!expanded)}
        accessibilityState={{ expanded }}
      >
        <Lightbulb size={21} color={C.blue} />
        <Text style={{ color: '#244EC7', fontSize: 16, fontWeight: '600', flex: 1 }}>{copy[0]}</Text>
        <ChevronRight
          color={C.blue}
          size={19}
          style={{ transform: [{ rotate: expanded ? '90deg' : '0deg' }] }}
        />
      </Tap>
      {expanded && (
        <>
          <Hint>{copy[1]}</Hint>
          <Link label="不再提示这一条" onPress={() => patch({ hidden: [...hidden, id] })} />
        </>
      )}
    </Card>
  );
}
export default function TodayScreen(props: Props) {
  const { date } = props;
  const { wide } = useLayout();
  const gaps = wide ? 22 : 16;
  if (!wide)
    return (
      <View style={{ gap: gaps }}>
        <Training {...props} />
        <Nutrition {...props} />
        <Week {...props} />
        <Habits date={date} />
        <Reminder date={date} />
      </View>
    );
  return (
    <View style={{ gap: gaps }}>
      <View style={{ flexDirection: 'row', gap: gaps }}>
        <View style={{ flex: 1.58, gap: gaps }}>
          <Training {...props} />
          <Nutrition {...props} />
          <Reminder date={date} />
        </View>
        <View style={{ flex: 1, gap: gaps }}>
          <Week {...props} />
          <Habits date={date} />
        </View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  unit: { fontSize: 14, color: C.muted },
  wrap: { flexWrap: 'wrap', gap: 6 },
  detail: { fontSize: 15, color: C.muted, flexShrink: 1 },
  metric: { ...row, gap: 6, maxWidth: '100%' },
  action: {
    justifyContent: 'center',
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 10,
    minHeight: 48,
    gap: 8,
  },
  num: { ...figures, fontSize: 16 },
  chevron: {
    width: 30,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: C.bg,
  },
});
