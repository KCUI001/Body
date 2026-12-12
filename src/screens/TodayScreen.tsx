import React, { useState } from 'react';
import { View, ImageBackground, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Droplets,
  Dumbbell,
  Flame,
  Layers,
  Leaf,
  Lightbulb,
  Moon,
  PersonStanding,
  Play,
  Plus,
} from 'lucide-react-native';
import { getSession } from '../training/model';
import { Meal, meals, totals } from '../food/model';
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
  ['饮水', '记得补水', Droplets, '#3383EE', '#E8F3FF'],
  ['拉伸', '放松肌肉', PersonStanding, '#E7792E', '#FFF1E4'],
  ['睡眠', '按时休息', Moon, '#8054D7', '#F1EDFF'],
] as const;
function useLayout() {
  const { width, fontScale } = useWindowDimensions();
  return {
    wide: width >= 1050 && fontScale < 1.4,
    small: width < 540,
    tiny: width < 375 || fontScale >= 1.25,
  };
}
function Training({ date, train }: Pick<Props, 'date' | 'train'>) {
  const { training, profile } = useBody();
  const { small, tiny } = useLayout();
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
  const Ink = t.rest ? Leaf : Dumbbell;
  return (
    <ImageBackground
      source={t.rest ? require('../../assets/rest.jpg') : require('../../assets/run.jpg')}
      style={{
        backgroundColor: '#092A65',
        borderRadius: 20,
        overflow: 'hidden',
      }}
      imageStyle={{ borderRadius: 20, width: '100%', height: '100%' }}
    >
      <View
        style={{
          justifyContent: 'space-between',
          padding: small ? 20 : 30,
          minHeight: small ? 194 : 258,
          gap: small ? 14 : 22,
        }}
      >
        <View style={[row, { gap: 7 }]}>
          <Ink color="white" size={18} />
          <Text style={s.white}>
            {ended ? (t.completed ? '训练已结束' : '已停止') : now ? '今日训练' : '训练安排'}
          </Text>
        </View>
        <View style={{ gap: 11, width: '67%' }}>
          <Text style={{ color: 'white', fontWeight: '800', fontSize: tiny ? 22 : small ? 25 : 34 }}>
            {t.title}
          </Text>
          {t.rest ? (
            <Text style={s.white}>{t.note}</Text>
          ) : (
            <View style={[row, { gap: small ? 10 : 18, flexWrap: 'wrap' }]}>
              <View style={[row, { gap: 5 }]}>
                <Clock3 size={16} color="#fff" />
                <Text style={s.white}>{t.minutes} 分钟</Text>
              </View>
              <View style={[row, { gap: 5 }]}>
                <Layers size={16} color="#fff" />
                <Text style={s.white}>
                  {t.started ? t.done + ' / ' + t.total + ' 组' : t.exercises.length + ' 个动作'}
                </Text>
              </View>
            </View>
          )}
        </View>
        <Tap
          style={[
            row,
            {
              backgroundColor: 'white',
              alignSelf: 'flex-start',
              borderRadius: 24,
              paddingHorizontal: 21,
              minHeight: 44,
              gap: 8,
            },
          ]}
          onPress={() => train(!t.rest)}
        >
          {now && !t.rest && !ended && <Play size={16} color={C.blue} fill={C.blue} />}
          <Text style={{ color: C.blue, fontSize: 16, fontWeight: '700' }}>{label}</Text>
        </Tap>
      </View>
    </ImageBackground>
  );
}
const macros = [
  ['protein', '蛋白质', '#3A6CF7'],
  ['carbs', '碳水', '#F5A443'],
  ['fat', '脂肪', '#20B599'],
] as const;
function Nutrition({ date, eat, setup }: Pick<Props, 'date' | 'eat' | 'setup'>) {
  const { food, profile, training } = useBody();
  const { small, tiny } = useLayout();
  const eaten = totals(food, date);
  const target = targetsFor(profile, getSession(profile, training, date).rest);
  const remaining = target ? target.kcal - eaten.kcal : null;
  const size = tiny ? 110 : small ? 126 : 150;
  const progress = target ? Math.min(1, eaten.kcal / target.kcal) : 0;
  return (
    <Card
      style={{ padding: small ? 17 : 24, gap: small ? 16 : 21, flexGrow: 1, justifyContent: 'space-between' }}
    >
      <View style={between}>
        <Title>{date === today() ? '今日营养' : '营养记录'}</Title>
        <Link label="饮食详情" arrow onPress={() => eat()} />
      </View>
      <View style={[row, { gap: tiny ? 12 : small ? 21 : 36, paddingHorizontal: small ? 0 : 8 }]}>
        <View style={{ alignItems: 'center', justifyContent: 'center', width: size, minHeight: size }}>
          <Svg viewBox="0 0 160 160" width={size} height={size} style={StyleSheet.absoluteFill}>
            <Circle cx={80} cy={80} r={72} stroke="#E9EFFB" fill="none" strokeWidth={12} />
            {progress > 0 && (
              <Circle
                cx={80}
                cy={80}
                r={72}
                stroke={C.blue}
                fill="none"
                strokeLinecap="round"
                strokeWidth={12}
                strokeDasharray={[Math.PI * 144, Math.PI * 144]}
                strokeDashoffset={Math.PI * 144 * (1 - progress)}
                transform="rotate(-90 80 80)"
              />
            )}
          </Svg>
          <Flame color={C.blue} fill={C.blue} size={tiny ? 16 : 21} />
          <Text style={[figures, { fontSize: tiny ? 23 : small ? 27 : 32 }]}>
            {eaten.kcal.toLocaleString('en-US')}
          </Text>
          <Text style={{ fontSize: tiny ? 11 : 12, color: C.muted }}>已摄入千卡</Text>
        </View>
        <View style={{ flex: 1, gap: small ? 13 : 18 }}>
          {macros.map(([key, name, color]) => (
            <View key={key} style={{ gap: 7 }}>
              <View style={[between, { flexWrap: 'wrap' }]}>
                <Text style={{ fontSize: tiny ? 13 : 14, color: C.ink, fontWeight: '600' }}>{name}</Text>
                <Text style={{ fontSize: tiny ? 12 : 14, color: C.muted }}>
                  <Text style={{ fontWeight: '700', color: C.ink }}>{Math.round(eaten[key])}</Text>
                  {target ? ' / ' + target[key] : ''} g
                </Text>
              </View>
              <View style={{ height: 7, borderRadius: 6, backgroundColor: C.bg }}>
                <View
                  style={{
                    borderRadius: 6,
                    height: 7,
                    backgroundColor: color,
                    width: target ? `${Math.min(100, (100 * eaten[key]) / target[key])}%` : '0%',
                  }}
                />
              </View>
            </View>
          ))}
        </View>
      </View>
      {target && remaining !== null ? (
        <View style={[between, { flexWrap: 'wrap', gap: 4 }]}>
          <Hint>
            目标 <Text style={s.num}>{target.kcal.toLocaleString('en-US')}</Text> 千卡
          </Hint>
          <Hint>
            {remaining < 0 ? '超出' : '还可摄入'}{' '}
            <Text style={[s.num, { color: C.blue }]}>{Math.abs(remaining).toLocaleString('en-US')}</Text> 千卡
          </Hint>
        </View>
      ) : (
        <Tap onPress={setup}>
          <Hint>当前只记录摄入量。查看档案和估算条件</Hint>
        </Tap>
      )}
      <View
        style={[between, { borderTopWidth: 1, borderTopColor: C.line, paddingTop: small ? 14 : 21, gap: 8 }]}
      >
        {meals.slice(0, 3).map((meal, i) => {
          const kcal = totals(food, date, meal).kcal;
          const aim = target ? Math.round(target.kcal * [0.3, 0.4, 0.3][i]) : 0;
          return (
            <Tap
              key={meal}
              accessibilityLabel={'记录' + meal}
              onPress={() => eat(date > today() ? undefined : meal)}
              style={{
                flex: 1,
                gap: small ? 5 : 10,
                alignItems: 'center',
                flexDirection: small ? 'column' : 'row',
                justifyContent: 'center',
              }}
            >
              <Bowl meal={meal} size={small ? 40 : 48} />
              <View style={{ gap: 4, alignItems: small ? 'center' : 'flex-start' }}>
                <View style={{ ...row, gap: 4 }}>
                  <Text style={{ fontWeight: '600', fontSize: 15, color: C.ink }}>{meal}</Text>
                  {!kcal && date <= today() && <Plus color={C.blue} size={15} />}
                </View>
                <Text style={{ fontSize: 12, color: C.muted }}>
                  {kcal || 0}
                  {aim ? ' / ' + aim : ''} 千卡
                </Text>
              </View>
            </Tap>
          );
        })}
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
      <View style={between}>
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
              accessibilityLabel={dateLabel(d) + (rest ? ' 休息' : ' 训练')}
              accessibilityState={{ selected }}
              onPress={() => setDate(d)}
              style={{
                flex: 1,
                maxWidth: 45,
                alignItems: 'center',
                paddingVertical: 10,
                borderRadius: 15,
                gap: 6,
                backgroundColor: selected ? C.blue : 'transparent',
              }}
            >
              <Text style={{ fontSize: 13, color: selected ? 'white' : C.muted }}>{'一二三四五六日'[i]}</Text>
              <Text style={[figures, { fontSize: 17, color: selected ? 'white' : C.ink }]}>
                {localDate(d).getDate()}
              </Text>
              {completed ? (
                <View style={{ height: 6, justifyContent: 'center' }}>
                  <Check color={selected ? 'white' : C.green} size={13} strokeWidth={2.5} />
                </View>
              ) : (
                <View
                  style={{
                    height: 6,
                    width: 6,
                    borderRadius: 3,
                    backgroundColor: rest ? 'transparent' : selected ? 'white' : C.blue,
                  }}
                />
              )}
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
          <Hint style={{ fontSize: 13 }}>训练日</Hint>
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
      <View style={between}>
        <Title>习惯打卡</Title>
        <Link label={history ? '收起' : '历史记录'} arrow={!history} onPress={() => show(!history)} />
      </View>
      {future && <Hint>当天可以打卡。</Hint>}
      {habits.map(([name, hint, Icon, color, bg]) => {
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
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ fontWeight: '600', fontSize: 16, color: C.ink }}>{name}</Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>{hint}</Text>
            </View>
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
          <View style={between} key={d}>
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
  const t = getSession(profile, training, date);
  const id = t.rest ? 'rest' : t.started ? 'feedback' : 'prepare';
  if (hidden.includes(id) || t.stopped || (t.rest && t.title !== '休息日')) return null;
  const copy = t.completed
    ? ['训练已记录。', t.note]
    : t.rest
      ? ['休息日不用补练。', '计划已在训练课之间留出休息时间。']
      : t.started
        ? ['记下今天练完的感受。', '连续两次训练的完成情况和疲劳程度，会影响下一次的训练量。']
        : [
            '训练前先热身，让身体慢慢进入状态。',
            '这节课安排了' + t.exercises.length + ' 个动作。热身从小幅度的活动开始，有疼痛就停下。',
          ];
  return (
    <Card style={{ gap: 10, backgroundColor: '#E7EEFF', padding: 22, flexGrow: 1, justifyContent: 'center' }}>
      <Tap style={between} onPress={() => show(!expanded)} accessibilityState={{ expanded }}>
        <View style={[row, { gap: 8 }]}>
          <Lightbulb size={21} color={C.blue} />
          <Title style={{ color: '#244EC7', fontSize: 17 }}>教练提醒</Title>
        </View>
        <ChevronRight
          color={C.blue}
          size={19}
          style={{ transform: [{ rotate: expanded ? '90deg' : '0deg' }] }}
        />
      </Tap>
      <Hint style={{ color: '#384D79', fontSize: 15, lineHeight: 24 }}>{copy[0]}</Hint>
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
  const { date, setup } = props;
  const { demo, profile } = useBody();
  const { wide } = useLayout();
  const gaps = wide ? 22 : 16;
  const prompt = !demo && missing(profile).length > 0 && (
    <Tap
      onPress={setup}
      style={[between, { backgroundColor: 'white', padding: 16, borderRadius: 16, gap: 8 }]}
    >
      <Hint style={{ flex: 1 }}>
        档案完成 {completeness(profile)}%。当前使用通用设置，待补充{missing(profile).join('、')}。
      </Hint>
      <ArrowRight color={C.blue} size={18} />
    </Tap>
  );
  if (!wide)
    return (
      <View style={{ gap: gaps }}>
        <Training {...props} />
        <Nutrition {...props} />
        {prompt}
        <Week {...props} />
        <Habits date={date} />
        <Reminder date={date} />
      </View>
    );
  return (
    <View style={{ gap: gaps }}>
      {prompt}
      <View style={{ flexDirection: 'row', gap: gaps }}>
        <View style={{ flex: 1.58, gap: gaps }}>
          <Training {...props} />
          <Nutrition {...props} />
        </View>
        <View style={{ flex: 1, gap: gaps }}>
          <Week {...props} />
          <Habits date={date} />
          <Reminder date={date} />
        </View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  white: { fontSize: 14, fontWeight: '500', color: 'white' },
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
