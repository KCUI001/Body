import React, { useState, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import {
  ArrowRight,
  Scale,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Lightbulb,
  Moon,
  PersonStanding,
  Play,
  Plus,
} from 'lucide-react-native';
import { getSession, sessionWithFeedback } from '../training/model';
import { Meal, meals, totals } from '../food/model';
import { mealDisplay, nutrients } from '../food/nutritionDisplay';
import { MeasurementEditor } from '../metrics/BodyScreen';
import { Bowl } from '../components/Bowl';
import { useBody, Habit } from '../store/body';
import { addDays, localDate, today, weekOf, dateLabel } from '../utils/date';
import { completeness, missing, targetsFor } from '../utils/calculations';
import { Card, Title, C, Tap, Hint, Link, FigureStyle, row, between } from '../ui';

type Props = {
  currentDay: string;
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
type Day = Pick<Props, 'date' | 'currentDay'>;
type Session = ReturnType<typeof getSession>;

function useWeek(date: string) {
  const profile = useBody((s) => s.profile);
  const training = useBody((s) => s.training);
  const weekStart = addDays(date, -((localDate(date).getDay() + 6) % 7));
  return useMemo(() => {
    const days = weekOf(weekStart).map((date) => {
      const session = getSession(profile, training, date);
      return { date, session, rest: session.rest, completed: session.completed };
    });
    return {
      days,
      count: days.filter(({ date }) => training.logs[date]?.status === 'finished').length,
      planned: days.filter(({ rest }) => !rest).length,
    };
  }, [weekStart, profile, training]);
}

const Training = React.memo(function Training({
  date,
  currentDay,
  train,
  session: t,
}: Day & Pick<Props, 'train'> & { session: Session }) {
  const { small, enlarged } = useLayout();
  const now = date === currentDay;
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
  const primary = now && !t.rest && !ended;
  const inline = primary && !enlarged;
  return (
    <Card elevated style={[inline && between, { gap: 8, padding: small ? 12 : 18 }]}>
      <View style={[{ gap: 3 }, inline && { flex: 1, minWidth: 0 }]}>
        {ended && (
          <Text style={[s.detail, { color: t.completed ? C.green : C.red }]}>
            {t.completed ? '训练已结束' : '训练已停止'}
          </Text>
        )}
        <View style={inline ? { gap: 3 } : [between, s.wrap]}>
          <Text accessibilityRole="header" style={[s.heading, paused && { color: C.red }]}>
            {t.title}
          </Text>
          {!t.rest && (
            <Text style={s.detail}>
              {t.started ? '已完成 ' + t.done + ' / ' + t.total + ' 组' : t.minutes + ' 分钟'}
            </Text>
          )}
        </View>
        {t.rest && (
          <Text style={[s.detail, paused && { color: C.red }]}>
            {t.title === '休息日' ? '给身体一点恢复时间。' : t.note}
          </Text>
        )}
        {t.stopped && <Text style={[s.detail, { color: C.red }]}>{t.note}</Text>}
      </View>
      <Tap
        style={[
          row,
          s.action,
          { backgroundColor: primary ? C.blue : C.pale },
          inline && { paddingHorizontal: 12 },
        ]}
        onPress={() => train(!t.rest)}
      >
        {primary && <Play size={16} color="white" fill="white" />}
        <Text style={{ color: primary ? 'white' : C.blue, fontSize: 16, fontWeight: '700', flexShrink: 1 }}>
          {label}
        </Text>
        {!primary && <ArrowRight size={17} color={C.blue} />}
      </Tap>
    </Card>
  );
});

function MealShortcut({ date, currentDay, eat, rest }: Day & Pick<Props, 'eat'> & { rest: boolean }) {
  const food = useBody((s) => s.food);
  const profile = useBody((s) => s.profile);
  const [choice, choose] = useState<Meal>();
  const hour = new Date().getHours();
  const meal = choice ?? (hour < 11 ? '早餐' : hour < 17 ? '午餐' : '晚餐');
  const eaten = totals(food, date).kcal;
  const target = targetsFor(profile, rest);
  const remaining = target ? target.kcal - eaten : null;
  const format = (kcal: number) => kcal.toLocaleString('en-US');
  return (
    <Card style={{ gap: 4, padding: 12 }}>
      <Text accessibilityRole="header" style={s.heading}>
        {date === currentDay ? '记这一餐' : '补记这一餐'}
      </Text>
      <Text style={s.detail}>
        已摄入 {format(eaten)}{'\u00a0'}千卡
        {remaining === null
          ? ' · 暂无营养目标'
          : ' · ' + (remaining < 0 ? '超出 ' : '还可摄入 ') + format(Math.abs(remaining)) + '\u00a0千卡'}
      </Text>
      <View style={[row, { flexWrap: 'wrap', gap: 4 }]}>
        {meals.map((option) => (
          <Tap
            key={option}
            accessibilityState={{ selected: meal === option }}
            onPress={() => choose(option)}
            style={[s.mealOption, meal === option && { backgroundColor: C.pale }]}
          >
            <Text style={{ color: meal === option ? C.blue : C.muted, fontWeight: '600', fontSize: 15 }}>
              {option}
            </Text>
          </Tap>
        ))}
      </View>
      <Tap style={[row, s.action, { backgroundColor: C.blue }]} onPress={() => eat(meal)}>
        <Text style={s.primaryText}>记{meal}</Text>
      </Tap>
    </Card>
  );
}

function QuickWeight({ date, currentDay }: Day) {
  const [measuring, measure] = useState(false);
  if (date > currentDay) return null;
  return (
    <View>
      <Tap style={s.quick} onPress={() => measure(true)}>
        <Scale size={18} color={C.blue} />
        <Text style={s.quickText}>记体重</Text>
      </Tap>
      {measuring && (
        <MeasurementEditor initial={date} close={() => measure(false)} saved={() => measure(false)} />
      )}
    </View>
  );
}

function Progress({ fraction, color }: { fraction: number; color: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: C.bg }}>
      <View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: color,
          width: `${Math.min(100, fraction * 100)}%`,
        }}
      />
    </View>
  );
}

const Nutrition = React.memo(function Nutrition({
  date,
  currentDay,
  eat,
  setup,
  rest,
}: Day & Pick<Props, 'eat' | 'setup'> & { rest: boolean }) {
  const figures = React.useContext(FigureStyle);
  const food = useBody((s) => s.food);
  const profile = useBody((s) => s.profile);
  const demo = useBody((s) => s.demo);
  const { small, tiny, enlarged } = useLayout();
  const missingFields = demo ? [] : missing(profile);
  const future = date > currentDay;
  const eaten = totals(food, date);
  const target = targetsFor(profile, rest);
  const remaining = target ? target.kcal - eaten.kcal : null;
  const stackMeals = enlarged || eaten.kcal >= 10000;
  const compactMeal = small && !stackMeals;
  return (
    <Card
      style={{
        padding: tiny ? 14 : small ? 17 : 24,
        gap: small ? 12 : 20,
        flexGrow: 1,
        justifyContent: 'space-between',
      }}
    >
      <View style={{ gap: 6 }}>
        <View style={[between, s.wrap]}>
          <Title>{date === currentDay ? '今日营养' : '营养记录'}</Title>
          <Link label="饮食详情" arrow onPress={() => eat()} />
        </View>
        {remaining !== null ? (
          <Text style={s.detail}>
            {remaining < 0 ? '超出' : '还可摄入'}{' '}
            <Text
              style={[
                figures,
                {
                  fontSize: tiny ? 29 : 34,
                  lineHeight: tiny ? 38 : 44,
                  color: remaining < 0 ? C.red : C.blue,
                },
              ]}
            >
              {Math.abs(remaining).toLocaleString('en-US')}
            </Text>{'\u00a0'}
            千卡
          </Text>
        ) : (
          <Hint>暂无营养目标，仅显示实际摄入。</Hint>
        )}
        {target && <Progress fraction={eaten.kcal / target.kcal} color={C.blue} />}
        <View style={[between, s.wrap]}>
          <Text style={s.unit}>
            已摄入 <Text style={[figures, s.num]}>{eaten.kcal.toLocaleString('en-US')}</Text>{'\u00a0'}千卡
          </Text>
          {target && (
            <Text style={s.unit}>
              目标 <Text style={[figures, s.num]}>{target.kcal.toLocaleString('en-US')}</Text>{'\u00a0'}千卡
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
              <Text style={[figures, s.detail]}>{eaten[key]} 克</Text>
            </View>
            {target && <Progress fraction={eaten[key] / target[key]} color={color} />}
          </View>
        ))}
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, gap: 10 }}>
        <View style={[between, s.wrap]}>
          <Text style={{ color: C.ink, fontWeight: '600', fontSize: 15 }}>三餐</Text>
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
});
const Week = React.memo(function Week({
  date,
  currentDay: now,
  setDate,
  week,
}: Day & Pick<Props, 'setDate'> & { week: ReturnType<typeof useWeek> }) {
  const { small, tiny } = useLayout();
  const figures = React.useContext(FigureStyle);
  const { days, count, planned } = week;
  return (
    <Card style={{ padding: small ? 14 : 22, gap: 14 }}>
      <View style={[between, s.wrap]}>
        <Title>
          {days.some((day) => day.date === now) ? '本周训练' : localDate(date).getMonth() + 1 + '月训练'}
        </Title>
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
      <View style={[between, tiny && { flexWrap: 'wrap', justifyContent: 'center' }]}>
        {days.map(({ date: d, completed, rest }, i) => {
          const selected = d === date;
          return (
            <Tap
              key={d}
              accessibilityLabel={dateLabel(d) + (completed ? ' 已完成训练' : rest ? ' 休息' : ' 训练')}
              accessibilityState={{ selected }}
              onPress={() => setDate(d)}
              style={{
                flex: 1,
                flexBasis: tiny ? '24%' : 0,
                maxWidth: tiny ? '25%' : 45,
                alignItems: 'center',
                paddingTop: 10,
                paddingBottom: 5,
                borderRadius: 15,
                gap: 6,
                backgroundColor: selected ? C.blue : 'transparent',
              }}
            >
              <Text style={{ fontSize: 15, color: selected ? 'white' : C.muted }}>{'一二三四五六日'[i]}</Text>
              <Text style={[figures, { fontSize: 17, lineHeight: 23, color: selected ? 'white' : C.ink }]}>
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
      <View style={[between, s.wrap]}>
        <Hint>
          已完成{' '}
          <Text style={[figures, s.num]}>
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
});
const Habits = React.memo(function Habits({ date, currentDay }: Day) {
  const patch = useBody((s) => s.patch);

  const future = date > currentDay;
  const [history, show] = useState(false);
  const dates = useMemo(
    () => Array.from({ length: history ? 7 : 1 }, (_, i) => addDays(date, -i)),
    [date, history],
  );
  const entries = useBody(useShallow((s) => dates.map((d) => s.habits[d])));
  const items = entries[0] || {};
  function toggle(name: Habit) {
    const log = useBody.getState().habits;
    const items = log[date] || {};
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
        dates.map((d, index) => (
          <View style={[between, s.wrap]} key={d}>
            <Hint>{d.slice(5)}</Hint>
            <Hint>
              {habits
                .filter(([n]) => entries[index]?.[n])
                .map(([n]) => n)
                .join('、') || '未打卡'}
            </Hint>
          </View>
        ))}
    </Card>
  );
});
const Reminder = React.memo(function Reminder({ date, currentDay, session }: Day & { session: Session }) {
  const profile = useBody((s) => s.profile);
  const training = useBody((s) => s.training);
  const hidden = useBody((s) => s.hidden);
  const patch = useBody((s) => s.patch);
  const [expanded, show] = useState(false);
  const t = useMemo(
    () => (session.completed ? sessionWithFeedback(profile, training, date, currentDay) : session),
    [session, profile, training, date, currentDay],
  );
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
});
export default function TodayScreen(props: Props) {
  const { date, currentDay, train, eat, setup, setDate } = props;
  const week = useWeek(date);
  const session = week.days.find((day) => day.date === date)!.session;
  const day = { date, currentDay };
  const { wide } = useLayout();
  const gaps = wide ? 20 : 12;
  const actions = (
    <>
      {date <= currentDay && <MealShortcut key={date} {...day} eat={eat} rest={session.rest} />}
      <Training {...day} train={train} session={session} />
      <QuickWeight key={date} {...day} />
    </>
  );
  if (!wide)
    return (
      <View style={{ gap: gaps }}>
        {actions}
        <Nutrition {...day} eat={eat} setup={setup} rest={session.rest} />
        <Week {...day} setDate={setDate} week={week} />
        <Habits {...day} />
        <Reminder {...day} session={session} />
      </View>
    );
  return (
    <View style={{ gap: gaps }}>
      <View style={{ flexDirection: 'row', gap: gaps }}>
        <View style={{ flex: 1.58, gap: gaps }}>
          {actions}
          <Nutrition {...day} eat={eat} setup={setup} rest={session.rest} />
          <Reminder {...day} session={session} />
        </View>
        <View style={{ flex: 1, gap: gaps }}>
          <Week {...day} setDate={setDate} week={week} />
          <Habits {...day} />
        </View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  heading: { fontSize: 19, fontWeight: '700', color: C.ink, flexShrink: 1 },
  primaryText: { fontSize: 16, fontWeight: '700', color: 'white', flexShrink: 1 },
  mealOption: {
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quick: { ...row, flex: 1, gap: 7, justifyContent: 'center', backgroundColor: C.pale, borderRadius: 14 },
  quickText: { flexShrink: 1, fontSize: 15, fontWeight: '600', color: C.blue },
  unit: { fontSize: 14, color: C.muted },
  wrap: { flexWrap: 'wrap', gap: 6 },
  detail: { fontSize: 15, color: C.muted, flexShrink: 1 },
  action: {
    justifyContent: 'center',
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingVertical: 8,
    minHeight: 44,
    gap: 8,
  },
  num: { fontSize: 16, lineHeight: 22 },
  chevron: {
    width: 30,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: C.bg,
  },
});
