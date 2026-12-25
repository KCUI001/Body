import React, { useEffect, useState } from 'react';
import { TabActive, TrainingResume } from '../navigation/TabHost';
import { AppState, Keyboard, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  ShieldAlert,
  Timer,
} from 'lucide-react-native';
import { areas, updateRecovery } from '../metrics/model';
import { useBody } from '../store/body';
import type { Area } from '../types';
import { AnimatedProgressBar } from '../components/ui/AnimatedProgressBar';
import { ChoiceChips } from '../components/ui/ChoiceChips';
import { InfoTip } from '../components/ui/Collapsible';
import { StatusBanner } from '../components/ui/StatusBanner';
import { between, Button, C, Card, fieldStyle, figures, Hint, Link, radius, row, Tap, Title } from '../ui';
import { dateLabel, today } from '../utils/date';
import {
  finishTraining,
  getSession,
  pending,
  planKey,
  recordSet,
  replaceCurrent,
  skipRest,
  stopTraining,
  trainingFeedback,
  undoAdjustment,
  undoSet,
  type Exercise,
  type Fatigue,
  type Pain,
  type TrainingData,
} from './model';

type Props = { date: string; onWeek: () => void; onHistory: () => void; onNext: (date: string) => void };
type SetInput = { reps: string; kg: string };

function target(x: Exercise) {
  if (x.unit === '次' || x.reps < 60) return x.reps + '\u00a0' + x.unit;
  const seconds = x.reps % 60;
  return Math.floor(x.reps / 60) + (seconds ? `\u00a0分 ${seconds}\u00a0秒` : '\u00a0分钟');
}

export default function SessionScreen({ date, onWeek, onHistory, onNext }: Props) {
  const profile = useBody((s) => s.profile);
  const training = useBody((s) => s.training);
  const patch = useBody((s) => s.patch);
  const blocked = useBody((s) => s.blocked);
  const active = React.useContext(TabActive);
  const compact = useWindowDimensions().height < 640;
  const resume = React.useContext(TrainingResume);
  const [early, setEarly] = useState<{ key: string; input: SetInput; resume?: number }>();
  const [planOpen, setPlanOpen] = useState(() => date !== today());
  const session = getSession(profile, training, date);
  const log = training.logs[date];
  const current = pending(session);
  const now = today();
  const preview = date !== now;
  const setKey =
    !blocked && !preview && current
      ? [planKey(profile), session.done, current.exercise.name, current.index].join(':')
      : undefined;
  if (early && early.key !== setKey) setEarly(undefined);
  const save = (next: TrainingData) => {
    if (date !== today()) return onWeek();
    if (training === useBody.getState().training && next !== training) patch({ training: next });
  };
  const pain = () => {
    Keyboard.dismiss();
    patch({ training: stopTraining(profile, training, date) });
  };
  if (blocked) return null;
  if (!preview && log?.status === 'pain') return <PainForm date={date} />;

  if (session.rest || session.completed || session.stopped) {
    const feedback = session.completed ? trainingFeedback(profile, training, date, now) : undefined;
    const next = feedback?.next;
    return (
      <Card>
        <View style={{ gap: 4 }}>
          <Title>{session.completed ? '训练已结束' : session.stopped ? '训练已停止' : session.title}</Title>
          <Hint>
            {dateLabel(date)}
            {log ? '　已记录 ' + session.done + ' / ' + session.total + ' 组' : ''}
          </Hint>
        </View>
        {feedback ? (
          <View style={s.entry} accessibilityLiveRegion="polite">
            {next && (
              <>
                <Text style={s.blue}>
                  下次训练　{next.date.slice(0, 4) !== date.slice(0, 4) ? next.date.slice(0, 4) + '年' : ''}
                  {dateLabel(next.date)}
                </Text>
                <Title>{next.title}</Title>
                <Hint>
                  约 {next.minutes} 分钟 · {next.exercises.length} 个动作 · {next.total} 组
                </Hint>
                {feedback.targets.map(({ exercise, before }) => (
                  <Text key={exercise.unit} style={s.copy}>
                    {exercise.unit === '次' ? '力量每组' : exercise.name}　{before && target(before) + ' → '}
                    {target(exercise)}
                  </Text>
                ))}
              </>
            )}
            <Hint>{feedback.reason}</Hint>
          </View>
        ) : session.completed ? (
          <Text style={s.copy}>
            {log.title} · {log.fatigue ?? '已记录'}
          </Text>
        ) : (
          <Text style={s.copy}>{session.note}</Text>
        )}
        {!preview && !!log?.pain && (
          <Hint>已标记{log.pain.area}部受限，后续会避开相关动作。可在「身体」更新恢复情况。</Hint>
        )}
        {next && (
          <Button
            label={feedback.adjusted ? '接受调整并查看下次训练' : '查看下次训练'}
            onPress={() => onNext(next.date)}
          />
        )}
        {feedback?.adjusted && (
          <Button label="撤销调整" variant="soft" onPress={() => save(undoAdjustment(training, date))} />
        )}
        <View style={[between, s.wrap]}>
          {next ? (
            <Link label="查看周计划" onPress={onWeek} />
          ) : (
            <Button label="查看周计划" onPress={onWeek} />
          )}
          {!!log && <Link label="查看训练日志" onPress={onHistory} arrow />}
        </View>
      </Card>
    );
  }
  if (!preview && (!current || early?.resume === resume))
    return (
      <Feedback
        done={session.done}
        total={session.total}
        onPain={pain}
        onBack={() => {
          if (!current) save(undoSet(training, date));
          else if (early) setEarly({ ...early, resume: undefined });
        }}
        onFinish={(fatigue) => save(finishTraining(training, date, fatigue, profile.skipped.includes(3)))}
      />
    );

  return (
    <View style={s.stack}>
      {setKey && current && (
        <Card elevated style={{ padding: compact ? 12 : 18, gap: compact ? 6 : 12 }}>
          <View style={[between, s.wrap]}>
            <Title style={{ fontSize: compact ? 22 : 24, lineHeight: compact ? 28 : 32, flexShrink: 1 }}>
              {current.exercise.name}
            </Title>
            <Tap haptic="warning" onPress={pain} hitSlop={5} style={[row, { gap: 5, minHeight: 44 }]}>
              <ShieldAlert size={17} color={C.red} />
              <Text style={s.alert}>疼痛或不适</Text>
            </Tap>
          </View>
          <View style={{ gap: compact ? 4 : 6 }}>
            <View style={[between, s.wrap]}>
              <Text style={s.blue}>
                第 {current.index + 1} / {current.exercise.sets} 组
              </Text>
              <Text style={s.meta} accessibilityLiveRegion="polite">
                全课已做 {session.done} / {session.total} 组
              </Text>
            </View>
            <View style={[row, { gap: 4 }]}>
              {session.exercises.map((x) => {
                const count = log?.sets.filter((r) => r.pattern === x.pattern).length ?? 0;
                return (
                  <AnimatedProgressBar
                    key={x.name}
                    height={compact ? 6 : 8}
                    fraction={count / Math.max(1, x.sets)}
                    trackColor={C.line}
                    style={{ flex: x.sets }}
                  />
                );
              })}
            </View>
          </View>
          {!!session.note && <Hint>{session.note}</Hint>}
          <SetEditor
            key={setKey}
            initial={early?.input}
            active={active}
            exercise={current.exercise}
            restUntil={log?.restUntil ?? 0}
            previousKg={
              log?.sets
                .slice()
                .reverse()
                .find((x) => x.name === current.exercise.name)?.kg ?? 0
            }
            onSkip={() => save(skipRest(training, date))}
            onSwap={() => save(replaceCurrent(profile, training, date))}
            onRecord={(reps, kg) => save(recordSet(profile, training, date, reps, kg))}
            onUndo={() => save(undoSet(training, date))}
            onEnd={session.done > 0 ? (input) => setEarly({ key: setKey, input, resume }) : undefined}
          />
        </Card>
      )}
      <Card style={{ gap: 10 }}>
        <View style={between}>
          <Tap
            haptic="selection"
            style={[row, { gap: 8, minHeight: 44, flex: 1 }]}
            accessibilityState={{ expanded: planOpen }}
            onPress={() => setPlanOpen(!planOpen)}
          >
            <View style={[between, s.wrap, { flex: 1 }]}>
              <Title>{session.title}</Title>
              <Hint>
                {session.minutes} 分钟 · {session.exercises.length} 个动作
              </Hint>
            </View>
            {planOpen ? <ChevronUp color={C.muted} size={20} /> : <ChevronDown color={C.muted} size={20} />}
          </Tap>
          <InfoTip title="课程时长与参考依据" accessibilityLabel="查看课程参考依据">
            <Hint>预计时间包含热身、组间休息与练后放松。</Hint>
            <Hint>动作编排参考 Body 资料库、ACSM 2026、NHS 与 Mayo Clinic，仅供健康成年人参考，非医疗建议。</Hint>
          </InfoTip>
        </View>
        {preview && (
          <Hint>
            {dateLabel(date)}　{date > today() ? '训练当天可记录。' : '往期记录请查看日志。'}
            {session.note}
          </Hint>
        )}
        {planOpen &&
          session.exercises.map((x) => (
            <ActionRow
              key={x.name}
              exercise={x}
              active={current?.exercise === x && !preview}
              count={log?.sets.filter((r) => r.pattern === x.pattern).length ?? 0}
            />
          ))}
        <View style={[between, s.wrap]}>
          <Link label="返回周计划" onPress={onWeek} />
          <Link label="查看训练日志" onPress={onHistory} arrow />
        </View>
      </Card>
    </View>
  );
}

function SetEditor({
  initial,
  active,
  exercise: x,
  restUntil,
  previousKg,
  onSkip,
  onSwap,
  onRecord,
  onUndo,
  onEnd,
}: {
  initial?: SetInput;
  active: boolean;
  exercise: Exercise;
  restUntil: number;
  previousKg: number;
  onSkip: () => void;
  onSwap: () => void;
  onRecord: (reps: number, kg: number) => void;
  onUndo: () => void;
  onEnd?: (input: SetInput) => void;
}) {
  const { fontScale } = useWindowDimensions();
  const stackInputs = fontScale > 1.25;
  const [now, setNow] = useState(Date.now);
  const [reps, setReps] = useState(initial?.reps ?? String(x.reps));
  const [kg, setKg] = useState(initial?.kg ?? String(previousKg));
  const [swap, setSwap] = useState(false);
  const resting = restUntil > now;
  const seconds = Math.ceil((restUntil - now) / 1000);
  useEffect(() => {
    if (!active || !resting) return;
    let timer: ReturnType<typeof setInterval>;
    const sync = (state: string) => {
      clearInterval(timer);
      if (state !== 'active') return;
      setNow(Date.now());
      if (restUntil > Date.now()) timer = setInterval(() => setNow(Date.now()), 500);
    };
    sync(AppState.currentState);
    const sub = AppState.addEventListener('change', sync);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [active, resting, restUntil]);

  const invalidWeight = !/^\d+([.,]\d{1,2})?$/.test(kg) || Number(kg.replace(',', '.')) > 500;
  const max = x.unit === '秒' ? 7200 : 300;
  const invalidReps = !/^\d+$/.test(reps) || Number(reps) < 1 || Number(reps) > max;
  const repStep = x.unit === '秒' ? 5 : 1;

  function stepReps(delta: number) {
    const cur = /^\d+$/.test(reps) ? Number(reps) : x.reps;
    setReps(String(Math.min(max, Math.max(1, cur + delta))));
  }
  function stepKg(delta: number) {
    const parsed = Number(kg.replace(',', '.'));
    const cur = Number.isFinite(parsed) ? parsed : previousKg;
    setKg(String(Math.min(500, Math.max(0, Number((cur + delta).toFixed(2))))));
  }

  return (
    <>
      {resting && (
        <View style={[between, s.restCard]}>
          <View style={[row, { gap: 8 }]}>
            <Timer color={C.blue} size={22} />
            <Text style={s.blue}>组间休息</Text>
            <Text style={[figures, { color: C.blue, fontSize: 24 }]}>
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </Text>
          </View>
          <Link label="结束休息" onPress={onSkip} />
        </View>
      )}
      <View style={{ gap: 4 }}>
        <Text style={s.copy}>
          <Text style={s.blue}>要点　</Text>
          {x.tip}
        </Text>
        <Hint>注意：{x.mistake}</Hint>
      </View>
      <View style={[between, s.wrap]}>
        <View style={{ gap: 2 }}>
          <Text style={[s.copy, { fontWeight: '700', fontSize: 18 }]}>
            目标 {target(x)}{' '}
            <Text style={{ fontWeight: '500', fontSize: 14, color: C.muted }}>· 休 {x.rest} 秒</Text>
          </Text>
          <Hint>
            {x.muscle} · {x.weight}
          </Hint>
        </View>
        <Tap
          haptic="selection"
          onPress={() => setSwap(!swap)}
          style={[row, { gap: 6, minHeight: 44 }]}
          accessibilityState={{ expanded: swap }}
        >
          <ArrowLeftRight color={C.blue} size={16} />
          <Text style={s.blue}>换动作</Text>
        </Tap>
      </View>
      {swap && (
        <View style={{ gap: 8 }}>
          <Hint>{x.reason} 保留已完成的组。</Hint>
          <Button variant="soft" label={'换成' + x.alternative} onPress={onSwap} />
        </View>
      )}
      {!resting && (
        <>
          <View style={[row, { flexWrap: 'wrap', alignItems: 'flex-start', gap: 8 }]}>
            <View style={[s.field, stackInputs && { flexBasis: '100%' }]}>
              <Hint>{x.unit === '次' ? '实际次数' : '实际秒数'}</Hint>
              <View style={s.stepperBox}>
                <Tap
                  haptic="selection"
                  accessibilityLabel={x.unit === '次' ? '减少次数' : '减少秒数'}
                  onPress={() => stepReps(-repStep)}
                  style={s.miniStep}
                >
                  <Minus size={16} color={C.blue} />
                </Tap>
                <TextInput
                  accessibilityLabel={x.unit === '次' ? '实际次数' : '实际秒数'}
                  value={reps}
                  onChangeText={setReps}
                  style={[figures, s.value]}
                  selectTextOnFocus
                  keyboardType="number-pad"
                />
                <Tap
                  haptic="selection"
                  accessibilityLabel={x.unit === '次' ? '增加次数' : '增加秒数'}
                  onPress={() => stepReps(repStep)}
                  style={s.miniStep}
                >
                  <Plus size={16} color={C.blue} />
                </Tap>
              </View>
            </View>
            {x.unit === '次' && (
              <View style={[s.field, stackInputs && { flexBasis: '100%' }]}>
                <Hint>总负重（kg）</Hint>
                <View style={s.stepperBox}>
                  <Tap
                    haptic="selection"
                    accessibilityLabel="减少负重"
                    onPress={() => stepKg(-2.5)}
                    style={s.miniStep}
                  >
                    <Minus size={16} color={C.blue} />
                  </Tap>
                  <TextInput
                    accessibilityLabel="总负重（kg）"
                    value={kg}
                    onChangeText={setKg}
                    style={[figures, s.value]}
                    selectTextOnFocus
                    keyboardType="decimal-pad"
                  />
                  <Tap
                    haptic="selection"
                    accessibilityLabel="增加负重"
                    onPress={() => stepKg(2.5)}
                    style={s.miniStep}
                  >
                    <Plus size={16} color={C.blue} />
                  </Tap>
                </View>
              </View>
            )}
          </View>
          {invalidReps ? (
            <StatusBanner tone="danger" role="alert" text={`请输入 1 到 ${max} 之间的整数。`} />
          ) : (
            invalidWeight && (
              <StatusBanner
                tone="danger"
                role="alert"
                text="负重请填 0 到 500 之间的数，可保留两位小数。徒手填 0。"
              />
            )
          )}
          <Button
            label="完成本组"
            disabled={invalidReps || invalidWeight}
            onPress={() => {
              Keyboard.dismiss();
              onRecord(Number(reps), Number(kg.replace(',', '.')));
            }}
          />
        </>
      )}
      {onEnd && (
        <View style={[between, s.wrap]}>
          <Link label="撤销上一组" onPress={onUndo} />
          <Link label="提前结束" onPress={() => onEnd({ reps, kg })} />
        </View>
      )}
    </>
  );
}

function ActionRow({ exercise: x, active, count }: { exercise: Exercise; active: boolean; count: number }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={s.entry}>
      <Tap
        haptic="selection"
        style={[row, { gap: 12 }]}
        onPress={() => setExpanded(!expanded)}
        accessibilityState={{ expanded }}
      >
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[s.copy, { color: active ? C.blue : C.ink, fontWeight: '600' }]}>
            {x.name}
            {active ? '　当前' : ''}
          </Text>
          <Hint>
            {x.sets} 组 × {target(x)}
          </Hint>
        </View>
        {count === x.sets && <Check color={C.green} size={18} />}
        {expanded ? <ChevronUp color={C.muted} size={18} /> : <ChevronDown color={C.muted} size={18} />}
      </Tap>
      {expanded && (
        <View style={{ gap: 4 }}>
          <Hint>
            {x.muscle} · {x.weight} · 休息 {x.rest} 秒
          </Hint>
          <Text style={s.copy}>{x.tip}</Text>
          <Hint>{x.mistake}</Hint>
          <Hint>
            替代动作　{x.alternative}。{x.reason}
          </Hint>
        </View>
      )}
    </View>
  );
}

function Feedback({
  done,
  total,
  onPain,
  onFinish,
  onBack,
}: {
  done: number;
  total: number;
  onPain: () => void;
  onBack: () => void;
  onFinish: (fatigue: Fatigue) => void;
}) {
  const [fatigue, setFatigue] = useState<Fatigue>('适中');
  return (
    <Card>
      <Title>这次训练感觉如何？</Title>
      <Hint>
        已记录 {done} / {total} 组
      </Hint>
      <ChoiceChips values={['轻松', '适中', '很累'] as const} value={fatigue} onPick={setFatigue} />
      <Button variant="danger" label="有疼痛或不适" onPress={onPain} />
      <Button label="没有不适，结束训练" onPress={() => onFinish(fatigue)} />
      <Link label={done === total ? '撤销最后一组' : '继续训练'} onPress={onBack} />
    </Card>
  );
}

function PainForm({ date }: { date: string }) {
  const training = useBody((s) => s.training);
  const profile = useBody((s) => s.profile);
  const metrics = useBody((s) => s.metrics);
  const patch = useBody((s) => s.patch);
  const stop = useBody((s) => s.stop);
  const [area, setArea] = useState<Area>();
  const submit = (level: Pain['level']) => {
    if (!area) return;
    const severity = level === '剧烈' ? '重度' : level === '明显' ? '中度' : '轻度';
    const update = updateRecovery(metrics, profile.restrictions, area, severity, '受限', date);
    const change = {
      profile: { ...profile, restrictions: update.restrictions },
      metrics: update.metrics,
      training: stopTraining(profile, training, date, { area, level }),
    };
    if (update.stop || area === '其他' || level === '明显') stop('injury', change);
    else patch(change);
  };
  return (
    <Card>
      <Title style={{ color: C.red }}>已停止训练</Title>
      <StatusBanner
        tone="danger"
        text="如果胸痛、气促、晕厥、突然麻木无力、关节剧痛或无法负重，请立即就医。紧急情况请拨打当地急救电话。"
      />
      <Button
        variant="danger"
        label="有以上情况，暂停所有计划"
        onPress={() => {
          stop('urgent', { training: stopTraining(profile, training, date, undefined, true) });
        }}
      />
      <Text style={s.copy}>哪里不舒服？</Text>
      <ChoiceChips values={areas} value={area} onPick={setArea} />
      {!!area && (
        <>
          <Text style={s.copy}>疼痛有多强？</Text>
          <Hint>选好后记录受限部位，恢复运动前请先接受专业评估。</Hint>
          <ChoiceChips values={['轻微', '明显', '剧烈'] as const} onPick={submit} />
        </>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  stack: { gap: 14 },
  wrap: { flexWrap: 'wrap', gap: 8 },
  copy: { fontSize: 16, lineHeight: 23, color: C.ink },
  meta: { fontSize: 14, color: C.muted, fontWeight: '500' },
  blue: { fontSize: 15, color: C.blue, fontWeight: '600' },
  alert: { fontSize: 15, color: C.red, fontWeight: '600' },
  restCard: {
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: C.pale,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  entry: { borderTopWidth: 1, borderColor: C.line, gap: 8, paddingTop: 12 },
  field: { flexGrow: 1, flexBasis: 116, minWidth: 0, gap: 4 },
  stepperBox: {
    ...row,
    backgroundColor: C.bg,
    borderRadius: radius.md,
    paddingHorizontal: 0,
    gap: 0,
  },
  miniStep: {
    width: 34,
    minWidth: 34,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  value: {
    ...fieldStyle,
    flex: 1,
    minHeight: 44,
    paddingVertical: 6,
    textAlign: 'center',
    paddingHorizontal: 2,
    fontSize: 20,
    lineHeight: 26,
    backgroundColor: 'transparent',
  },
});
