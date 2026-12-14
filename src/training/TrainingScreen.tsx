import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, History, Play } from 'lucide-react-native';
import { useBody } from '../store/body';
import type { Profile } from '../types';
import { between, Button, C, Card, figures, Hint, row, Tap, Title } from '../ui';
import { goals } from '../utils/calculations';
import { addDays, dateLabel, localDate, today } from '../utils/date';
import { dayGap, trainingWeek, undoAdjustment, type TrainingLog } from './model';
import SessionScreen from './SessionScreen';

type Mode = 'week' | 'session' | 'history';
type Props = { mode: Mode; date: string; onMode: (mode: Mode, date: string) => void };

const short = (day: string) => day.slice(5).replace('-', '/');

export default function TrainingScreen({ mode, date, onMode }: Props) {
  if (mode === 'history') return <Logbook onBack={() => onMode('week', today())} />;
  if (mode === 'session')
    return (
      <SessionScreen
        key={date}
        date={date}
        onWeek={() => onMode('week', date)}
        onHistory={() => onMode('history', date)}
        onNext={(next) => onMode('session', next)}
      />
    );
  return <Week date={date} onMode={onMode} />;
}

function Week({ date, onMode }: Omit<Props, 'mode'>) {
  const profile = useBody((s) => s.profile);
  const training = useBody((s) => s.training);
  const now = today();
  const [offset, setOffset] = useState(0);
  const base = Math.max(0, Math.floor(dayGap(profile.start, date) / 7)) + offset;
  const first = addDays(profile.start, base * 7);
  const week = trainingWeek(profile, training, first);
  const { days, completed, count } = week;
  return (
    <View style={s.stack}>
      <View style={[between, s.wrap]}>
        <Title>第 {base + 1} 周</Title>
        <Tap onPress={() => onMode('history', date)} style={[row, { gap: 6, minHeight: 44 }]}>
          <History color={C.blue} size={18} />
          <Text style={s.link}>训练日志</Text>
        </Tap>
      </View>
      <Card style={{ gap: 0, paddingVertical: 10 }}>
        <View style={[between, s.wrap, { paddingVertical: 12 }]}>
          <Tap
            accessibilityLabel="上一周"
            disabled={base <= 0}
            onPress={() => setOffset(offset - 1)}
            style={s.arrow}
          >
            <ChevronLeft color={C.ink} size={20} />
          </Tap>
          <View style={{ alignItems: 'center', gap: 4, flex: 1 }}>
            <Title style={[figures, { fontSize: 17 }]}>
              {short(first)} – {short(days[6].day)}
            </Title>
            <Hint>
              {week.stopped
                ? `已练 ${completed} 次 · 停止 ${week.stopped} 次`
                : count
                  ? `已练 ${completed} / ${count} 次`
                  : '暂无训练'}
            </Hint>
          </View>
          <Tap accessibilityLabel="下一周" onPress={() => setOffset(offset + 1)} style={s.arrow}>
            <ChevronRight color={C.ink} size={20} />
          </Tap>
        </View>
        <Conditions profile={profile} week={week} />
        {days.map((item) => {
          const current = item.day === now;
          const actionable = current && !item.completed && !item.rest && !item.stopped;
          const status = item.stopped ? '已停止' : item.started ? '' : item.day < now ? '未记录' : '';
          return (
            <Tap key={item.day} style={[row, s.day]} onPress={() => onMode('session', item.day)}>
              <View style={[s.date, current && { backgroundColor: C.blue }]}>
                <Text style={{ color: current ? 'white' : C.muted, fontSize: 15, fontWeight: '600' }}>
                  {current ? '今天' : '周' + '日一二三四五六'[localDate(item.day).getDay()]}
                </Text>
                <Text style={[figures, { fontSize: 18, color: current ? 'white' : C.ink }]}>
                  {item.day.slice(-2)}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[s.name, { color: current ? C.blue : item.rest ? C.muted : C.ink }]}>
                  {item.title}
                </Text>
                {!item.rest && (
                  <Hint>
                    {item.started
                      ? `已记 ${item.done} / ${item.total} 组`
                      : `${item.minutes} 分钟 · ${item.total} 组`}
                  </Hint>
                )}
              </View>
              {actionable ? (
                <View style={[row, { gap: 4 }]}>
                  <Text style={s.link}>{item.started ? '继续' : '开始'}</Text>
                  <Play size={14} fill={C.blue} color={C.blue} />
                </View>
              ) : item.completed ? (
                <Check accessibilityLabel="已结束" color={C.green} size={21} />
              ) : (
                <View style={row}>
                  {!item.rest && !!status && <Hint>{status}</Hint>}
                  <ChevronRight size={18} color={C.muted} />
                </View>
              )}
            </Tap>
          );
        })}
      </Card>
    </View>
  );
}

const equipmentLabel = (value: Profile['equipment']) => (value === '健身房' ? '健身房器械' : value);

function Conditions({
  profile,
  week,
}: {
  profile: Profile & { venue?: string };
  week: ReturnType<typeof trainingWeek>;
}) {
  const [open, setOpen] = useState(false);
  const { days, minutes, experience, equipment, restrictions, skipped, venue } = profile;
  const { count, min, max, unavailable, shortened, retained, stopped } = week;
  const duration = min === max ? min : `${min}–${max}`;
  const generic = skipped.includes(3);
  const matches = !generic && !skipped.includes(2) && count === days && min === minutes && max === minutes;
  return (
    <View style={[s.divider, { gap: 5, paddingTop: 14, paddingBottom: 6 }]}>
      {matches ? (
        <Text style={s.name}>
          本周 {count} 天 · 每次约 {duration} 分钟
        </Text>
      ) : (
        <>
          <Hint>
            档案　每周 {days} 天 · 每次 {minutes} 分钟{skipped.includes(2) ? '（待确认）' : ''}
          </Hint>
          <Text style={s.name}>安排　{count ? `${count} 天 · 每次约 ${duration} 分钟` : '暂无可用课程'}</Text>
        </>
      )}
      {generic && <Hint>健康限制待确认，暂用初学徒手通用计划。请先补齐档案，确认适合运动再开始。</Hint>}
      {!!restrictions.length && (
        <Hint>
          已避开涉及{restrictions.join('、')}的动作。
          {shortened && '可选动作较少，已缩短课时。'}
          {!!unavailable && `有 ${unavailable} 天没有合适的动作，当天暂停训练。`}
        </Hint>
      )}
      {!!stopped && <Hint>另有 {stopped} 次训练已停止。</Hint>}
      {retained && <Hint>档案已变更，原有训练记录已保留。</Hint>}
      <Tap
        style={[between, { minHeight: 48 }]}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
      >
        <Text style={s.link}>训练条件</Text>
        {open ? <ChevronUp color={C.blue} size={18} /> : <ChevronDown color={C.blue} size={18} />}
      </Tap>
      {open && (
        <View style={{ gap: 4, paddingBottom: 10 }}>
          <Hint>
            目标　{goals[profile.goal]}
            {skipped.includes(1) ? '（待确认）' : ''}
          </Hint>
          <Hint>
            经验　{experience}
            {skipped.includes(2) ? '（待确认）' : ''}
          </Hint>
          <Hint>
            场地　{venue || '未填写'}
            {venue ? '（仅作记录）' : ''}
          </Hint>
          <Hint>限制　{restrictions.join('、') || (generic ? '待确认' : '未标记')}</Hint>
          <Hint>
            可用器械　{equipmentLabel(equipment)}
            {skipped.includes(2) ? '（待确认）' : ''}
          </Hint>
          {!!week.equipment.length && <Hint>计划用到　{week.equipment.map(equipmentLabel).join('、')}</Hint>}
        </View>
      )}
    </View>
  );
}

function Logbook({ onBack }: { onBack: () => void }) {
  const training = useBody((s) => s.training);
  const patch = useBody((s) => s.patch);
  const logs = training.logs;
  const [filter, setFilter] = useState('全部');
  const [open, setOpen] = useState('');
  const [period, setPeriod] = useState(0);
  const end = addDays(today(), -period * 28);
  const begin = addDays(end, -27);
  const { dates, muscles } = React.useMemo(() => {
    const dates = Object.keys(logs)
      .filter((date) => logs[date].status !== 'active' || logs[date].sets.length)
      .sort()
      .reverse();
    const muscles = ['全部', ...new Set(dates.flatMap((d) => logs[d].sets.map((x) => x.muscle)))];
    return { dates, muscles };
  }, [logs]);
  const filtered = dates
    .filter((date) => date >= begin && date <= end)
    .map((date) => ({
      date,
      sets: logs[date].sets.filter((x) => filter === '全部' || filter === x.muscle),
    }))
    .filter((item) => filter === '全部' || item.sets.length);
  const weeks = [3, 2, 1, 0].map((index) => {
    const start = addDays(end, -7 * index - 6);
    const count = filtered.reduce(
      (sum, item) => sum + (item.date >= start && item.date <= addDays(start, 6) ? item.sets.length : 0),
      0,
    );
    return { start, count };
  });
  const max = Math.max(1, ...weeks.map((item) => item.count));
  return (
    <View style={s.stack}>
      {!dates.length ? (
        <Card>
          <Title>还没记录过训练</Title>
          <Button label="查看训练安排" onPress={onBack} />
        </Card>
      ) : (
        <>
          <View style={[row, s.wrap]}>
            {muscles.map((muscle) => (
              <Tap
                key={muscle}
                onPress={() => setFilter(muscle)}
                accessibilityState={{ selected: muscle === filter }}
                style={[s.filter, { backgroundColor: muscle === filter ? C.blue : 'white' }]}
              >
                <Text
                  style={{ color: muscle === filter ? 'white' : C.muted, fontWeight: '600', fontSize: 16 }}
                >
                  {muscle}
                </Text>
              </Tap>
            ))}
          </View>
          <Card>
            <View style={[between, s.wrap]}>
              <Tap
                style={s.arrow}
                accessibilityLabel="前四周"
                disabled={!dates.some((d) => d < begin)}
                onPress={() => setPeriod(period + 1)}
              >
                <ChevronLeft color={C.ink} size={20} />
              </Tap>
              <View style={{ alignItems: 'center', gap: 3, flex: 1 }}>
                <Title style={{ fontSize: 17 }}>{period === 0 ? '近 4 周训练量' : '训练量'}</Title>
                <Hint style={{ textAlign: 'center' }}>
                  {begin.slice(0, 4)}/{short(begin)} – {short(end)}
                </Hint>
              </View>
              <Tap
                style={s.arrow}
                accessibilityLabel="后四周"
                disabled={!period}
                onPress={() => setPeriod(period - 1)}
              >
                <ChevronRight color={C.ink} size={20} />
              </Tap>
            </View>
            <View style={[row, { alignItems: 'flex-end', gap: 10 }]}>
              {weeks.map(({ start, count }) => (
                <View key={start} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
                  <Text style={s.name}>{count} 组</Text>
                  <View
                    style={{
                      backgroundColor: count ? C.blue : C.line,
                      height: Math.max(2, (76 * count) / max),
                      width: '62%',
                      borderRadius: 5,
                    }}
                  />
                  <Text accessibilityLabel={short(start) + ' 起'} style={{ color: C.muted, fontSize: 15 }}>
                    {short(start)}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
          <Card style={{ gap: 0, paddingVertical: 6 }}>
            {!filtered.length && <Hint style={{ paddingVertical: 14 }}>此时段暂无记录</Hint>}
            {filtered.map(({ date, sets }, i) => {
              const log = logs[date];
              const volume = sets.reduce((sum, set) => sum + (set.unit === '次' ? set.reps * set.kg : 0), 0);
              return (
                <View key={date} style={i ? s.divider : undefined}>
                  <Tap
                    style={[between, { gap: 10, paddingVertical: 16 }]}
                    onPress={() => setOpen(open === date ? '' : date)}
                    accessibilityState={{ expanded: open === date }}
                  >
                    <View style={{ flex: 1, gap: 5 }}>
                      <Text style={s.name}>{log.title}</Text>
                      <View style={[row, s.wrap]}>
                        <Hint>
                          {dateLabel(date)}　{sets.length} 组
                        </Hint>
                        {volume > 0 && <Hint>累计负重 {Number(volume.toFixed(1))} kg</Hint>}
                      </View>
                    </View>
                    {open === date ? (
                      <ChevronDown color={C.blue} size={18} />
                    ) : (
                      <ChevronRight color={C.muted} size={18} />
                    )}
                  </Tap>
                  {open === date && (
                    <>
                      <LogDetails log={log} filter={filter} />
                      {!!log.adjustment?.delta && !log.adjustment.undone && (
                        <Button
                          label="撤销调整"
                          style={{ marginBottom: 16 }}
                          variant="soft"
                          onPress={() => patch({ training: undoAdjustment(training, date) })}
                        />
                      )}
                    </>
                  )}
                </View>
              );
            })}
          </Card>
        </>
      )}
    </View>
  );
}

export function LogDetails({ log, filter = '全部' }: { log: TrainingLog; filter?: string }) {
  const status =
    log.status === 'finished'
      ? log.fatigue
      : log.status === 'active'
        ? '未结束'
        : log.pain
          ? '因疼痛停止 · ' + log.pain.area + ' · ' + log.pain.level
          : '已停止';
  return (
    <View style={{ gap: 10, paddingBottom: 12 }}>
      <Hint>
        {status}　整课记录 {log.sets.length} / {log.total} 组
      </Hint>
      {log.sets.map(
        (set, i) =>
          (filter === '全部' || set.muscle === filter) && (
            <View key={i} style={[between, s.wrap]}>
              <Text style={{ color: C.ink, fontSize: 16 }}>
                {i + 1}. {set.name}
              </Text>
              <Hint>
                {set.kg ? set.kg + ' kg × ' : ''}
                {set.reps} {set.unit}
              </Hint>
            </View>
          ),
      )}
      {!!log.adjustment && <Hint>当时的反馈　{log.adjustment.reason}</Hint>}
    </View>
  );
}

const s = StyleSheet.create({
  stack: { gap: 16 },
  wrap: { flexWrap: 'wrap', gap: 8 },
  arrow: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: C.bg,
  },
  link: { fontWeight: '600', color: C.blue, fontSize: 16 },
  name: { fontSize: 17, fontWeight: '600', color: C.ink },
  day: { minHeight: 76, gap: 12, paddingVertical: 10, borderTopWidth: 1, borderColor: C.line },
  date: {
    minWidth: 46,
    minHeight: 52,
    borderRadius: 14,
    gap: 2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: C.bg,
  },
  divider: { borderTopWidth: 1, borderColor: C.line },
  filter: { borderRadius: 12, justifyContent: 'center', paddingHorizontal: 14, minHeight: 44 },
});
