import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Check, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react-native';
import { Dialog, useDialog } from '../components/Dialog';
import { ChoiceChips } from '../components/ui/ChoiceChips';
import { Collapsible } from '../components/ui/Collapsible';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { StatusBanner } from '../components/ui/StatusBanner';
import { useBody } from '../store/body';
import type { Area } from '../types';
import { between, Button, C, Card, fieldStyle, figures, Hint, Link, radius, row, Tap, Title } from '../ui';
import { addDays, today } from '../utils/date';
import { goals, targetsFor } from '../utils/calculations';
import { warnings } from '../utils/safety';
import {
  areas,
  checkEntry,
  Draft,
  Field,
  fields,
  labels,
  latestWeight,
  Metric,
  Phase,
  repeatedWeight,
  series,
  Severity,
  units,
  updateRecovery,
  validDay,
  Values,
} from './model';
import Trend from './Trend';

const modes: Metric[] = [...fields, 'bmi'];
const periods = [7, 28, 84] as const;
const periodLabels: Record<(typeof periods)[number], string> = { 7: '7天', 28: '4周', 84: '12周' };
const phases: Phase[] = ['受限', '恢复中', '已恢复'];
const levels: Severity[] = ['轻度', '中度', '重度'];
const short = (date: string) => date.slice(5).replace('-', '/');

function Editor({
  title,
  motion,
  children,
}: {
  title: string;
  motion: ReturnType<typeof useDialog>;
  children: React.ReactNode;
}) {
  return (
    <Dialog motion={motion} sheet>
      <ScrollView
        style={s.dialog}
        contentContainerStyle={{ padding: 18, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={between}>
          <Title>{title}</Title>
          <Tap accessibilityLabel="关闭" style={s.icon} onPress={motion.close}>
            <X size={21} color={C.ink} />
          </Tap>
        </View>
        {children}
      </ScrollView>
    </Dialog>
  );
}

export function MeasurementEditor({
  initial,
  quickWeight = false,
  close,
  saved,
}: {
  initial: string;
  quickWeight?: boolean;
  close: () => void;
  saved: (day: string, metric: Metric) => void;
}) {
  const motion = useDialog(close);
  const metrics = useBody((s) => s.metrics);
  const profile = useBody((s) => s.profile);
  const patch = useBody((s) => s.patch);
  const { width, fontScale } = useWindowDimensions();
  const stackFields = Math.min(width - 68, 400) < 200 * fontScale;
  const now = today();
  const [day, setDay] = useState(initial);
  const [draft, setDraft] = useState<Draft>({});
  const [moreOpen, setMoreOpen] = useState(!quickWeight);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);

  const update = (date: string, next = draft) => {
    setNotice('');
    setConfirm(false);
    setDay(date);
    setDraft(next);
  };
  const current: Values | undefined = metrics.entries[day];
  const lastKnownWeight = current?.weight ?? latestWeight(metrics) ?? (profile.weight || 60);

  function nudgeWeight(delta: number) {
    const raw = draft.weight ?? '';
    const parsed = Number(raw.replace(',', '.'));
    const base = raw.trim() !== '' && Number.isFinite(parsed) ? parsed : lastKnownWeight;
    const nextVal = Math.min(350, Math.max(25, Number((base + delta).toFixed(1))));
    update(day, { ...draft, weight: String(nextVal) });
  }

  const save = () => {
    const checked = checkEntry(metrics, day, draft, today());
    if ('error' in checked) return setNotice(checked.error);
    if (checked.confirm && !confirm) {
      setNotice(checked.confirm);
      setConfirm(true);
      return;
    }
    const weight = latestWeight(checked.result);
    const changed = fields.find((key) => current?.[key] !== checked.result.entries[day][key]);
    motion.submit(
      () =>
        patch({
          metrics: checked.result,
          ...(weight && latestWeight(metrics) !== weight ? { profile: { ...profile, weight } } : {}),
        }),
      () => saved(day, changed ?? 'weight'),
    );
  };

  const valid = validDay(day, now);
  const quickDays = [
    [now, '今天'],
    [addDays(now, -1), '昨天'],
    [addDays(now, -2), '前天'],
  ] as const;
  const extraFields = fields.filter((f) => f !== 'weight');

  return (
    <Editor title={quickWeight ? '记体重' : '记录身体数据'} motion={motion}>
      <View style={[between, { flexWrap: 'wrap', gap: 6 }]}>
        <View style={[row, { gap: 6, flexWrap: 'wrap' }]}>
          {quickDays.map(([d, text]) => {
            const active = day === d;
            return (
              <Tap
                key={d}
                haptic="selection"
                accessibilityState={{ selected: active }}
                onPress={() => update(d)}
                style={[s.dayPill, active && { backgroundColor: C.pale, borderColor: C.blue }]}
              >
                <Text style={{ fontSize: 13, fontWeight: active ? '700' : '500', color: active ? C.blue : C.muted }}>
                  {text}
                </Text>
              </Tap>
            );
          })}
        </View>
        {day !== now && <Link label="回到今天" onPress={() => update(now)} />}
      </View>
      <View style={[row, { gap: 6 }]}>
        <Tap
          style={s.icon}
          disabled={!valid || day === '1900-01-01'}
          accessibilityLabel="前一天"
          onPress={() => update(addDays(day, -1))}
        >
          <ChevronLeft size={20} color={C.ink} />
        </Tap>
        <TextInput
          value={day}
          accessibilityLabel="测量日期，按年月日输入八位数字"
          onChangeText={(text) =>
            update(
              text
                .replace(/\D/g, '')
                .slice(0, 8)
                .replace(/^(\d{4})(\d{1,2})(\d{0,2})$/, (_, y, m, d) => y + '-' + m + (d ? '-' + d : '')),
            )
          }
          style={[fieldStyle, { flex: 1, textAlign: 'center', paddingHorizontal: 4 }]}
          keyboardType="number-pad"
          placeholder="年-月-日"
          placeholderTextColor={C.muted}
          selectTextOnFocus
        />
        <Tap
          style={s.icon}
          disabled={!valid || day === now}
          accessibilityLabel="后一天"
          onPress={() => update(addDays(day, 1))}
        >
          <ChevronRight size={20} color={C.ink} />
        </Tap>
      </View>

      {/* Primary focused Weight input with tactile quick-adjust steppers */}
      <View style={s.weightFocusBox}>
        <View style={[between, { flexWrap: 'wrap', gap: 6 }]}>
          <Text style={s.label}>体重（kg）</Text>
          <View style={[row, { gap: 6 }]}>
            {([-0.5, 0.5] as const).map((delta) => (
              <Tap
                key={delta}
                haptic="selection"
                accessibilityLabel={`体重${delta > 0 ? '加' : '减'}0.5kg`}
                onPress={() => nudgeWeight(delta)}
                style={s.deltaPill}
              >
                <Text style={{ fontSize: 13, fontWeight: '600', color: C.blue }}>
                  {delta > 0 ? '+0.5' : '-0.5'}
                </Text>
              </Tap>
            ))}
          </View>
        </View>
        <View style={[row, { gap: 8 }]}>
          <Tap
            haptic="selection"
            accessibilityLabel="体重减0.1kg"
            onPress={() => nudgeWeight(-0.1)}
            style={s.stepSquare}
          >
            <Minus size={18} color={C.blue} />
          </Tap>
          <TextInput
            accessibilityLabel={'体重，单位 ' + units.weight}
            keyboardType="decimal-pad"
            style={[figures, fieldStyle, s.weightInput]}
            value={draft.weight ?? ''}
            onChangeText={(text) => update(day, { ...draft, weight: text })}
            placeholder={current?.weight != null ? '原值 ' + current.weight : String(lastKnownWeight)}
            placeholderTextColor={C.muted}
            selectTextOnFocus
          />
          <Tap
            haptic="selection"
            accessibilityLabel="体重加0.1kg"
            onPress={() => nudgeWeight(0.1)}
            style={s.stepSquare}
          >
            <Plus size={18} color={C.blue} />
          </Tap>
        </View>
      </View>

      <Collapsible
        label={moreOpen ? '收起体脂与围度' : '顺便记体脂与围度（选填）'}
        accent
        open={moreOpen}
        onToggle={() => setMoreOpen(!moreOpen)}
      >
        <View style={{ gap: 10 }}>
          {extraFields.map((key) => (
            <View key={key} style={stackFields ? { gap: 6 } : [row, { gap: 12 }]}>
              <Text style={[s.label, { minWidth: 56 }]}>{labels[key]}</Text>
              <View style={[row, { gap: 8 }, !stackFields && { flex: 1 }]}>
                <TextInput
                  accessibilityLabel={labels[key] + '，单位 ' + units[key]}
                  keyboardType="decimal-pad"
                  style={[fieldStyle, { flex: 1 }]}
                  value={draft[key] ?? ''}
                  onChangeText={(text) => update(day, { ...draft, [key]: text })}
                  placeholder={current?.[key] != null ? '原值 ' + current[key] : '选填'}
                  placeholderTextColor={C.muted}
                />
                <Text style={{ minWidth: 28, fontSize: 14, color: C.muted }}>{units[key]}</Text>
              </View>
            </View>
          ))}
        </View>
      </Collapsible>

      {!!notice && <StatusBanner tone={confirm ? 'warning' : 'danger'} text={notice} />}
      <Button onPress={save} label={confirm ? '确认数值并保存' : '保存记录'} />
    </Editor>
  );
}

function RecoveryEditor({ initial, close }: { initial?: Area; close: () => void }) {
  const motion = useDialog(close);
  const metrics = useBody((s) => s.metrics);
  const profile = useBody((s) => s.profile);
  const patch = useBody((s) => s.patch);
  const stop = useBody((s) => s.stop);
  const risk = useBody((s) => s.risk);
  const [part, setPart] = useState(initial);
  const [severity, setSeverity] = useState<Severity>();
  const [phase, setPhase] = useState<Phase>();
  const active = !!part && profile.restrictions.includes(part);
  const previous = part && metrics.recovery?.[part];
  const state = phase ?? (active && previous?.phase === '恢复中' ? '恢复中' : '受限');
  const level = severity ?? (active && previous?.phase !== '已恢复' ? previous?.severity : undefined);
  const recovered = state === '已恢复';
  const save = () => {
    if (!part || (!level && !recovered)) return;
    const next = updateRecovery(metrics, profile.restrictions, part, level, state, today());
    motion.submit(() => {
      const change = { metrics: next.metrics, profile: { ...profile, restrictions: next.restrictions } };
      if (next.stop) stop(risk === 'urgent' ? 'urgent' : 'injury', change);
      else patch(change);
    });
  };
  return (
    <Editor title="更新训练限制" motion={motion}>
      <Text style={s.label}>受限部位</Text>
      <ChoiceChips
        compact
        values={areas}
        value={part}
        onPick={(area) => {
          if (part && area !== part) {
            setSeverity(undefined);
            setPhase(undefined);
          }
          setPart(area);
        }}
      />
      <Text style={s.label}>恢复情况</Text>
      <ChoiceChips
        compact
        values={phases.filter((p) => active || p !== '已恢复')}
        value={state}
        onPick={setPhase}
      />
      {!recovered && (
        <>
          <Text style={s.label}>受限程度</Text>
          <ChoiceChips compact values={levels} value={level} onPick={setSeverity} />
        </>
      )}
      {risk && (
        <StatusBanner
          tone="danger"
          role="alert"
          text={`${warnings[risk]} 更改部位记录不会解除安全暂停。`}
        />
      )}
      {recovered ? (
        <Hint>仅在专业人员确认该部位已恢复后解除限制。其他部位的记录不变。</Hint>
      ) : level === '重度' ? (
        <StatusBanner tone="danger" text="请先停止运动，尽快就医评估。保存后会暂停计划。" />
      ) : (
        <Hint>恢复期间仍会避开受限部位。</Hint>
      )}
      <Button
        label={recovered ? '确认解除限制' : '保存限制'}
        onPress={save}
        disabled={!part || (!level && !recovered)}
      />
    </Editor>
  );
}

const Recovery = React.memo(function Recovery() {
  const profile = useBody((s) => s.profile);
  const metrics = useBody((s) => s.metrics);
  const [editing, setEditing] = useState<Area | 'new'>();
  const parts = areas.filter(
    (a) => profile.restrictions.includes(a) || metrics.recovery?.[a]?.phase === '已恢复',
  );
  return (
    <Card style={{ gap: 8 }}>
      <View style={[between, { flexWrap: 'wrap' }]}>
        <Title>伤病与恢复</Title>
        <Link label="更新限制" onPress={() => setEditing('new')} />
      </View>
      {!parts.length && <Hint>未记录受限部位</Hint>}
      {parts.map((area) => {
        const detail = metrics.recovery?.[area];
        const limited = profile.restrictions.includes(area);
        const reported = limited && detail?.severity && detail.phase !== '已恢复';
        return (
          <Tap key={area} style={[between, s.record]} onPress={() => setEditing(area)}>
            <Text style={[s.label, { flex: 1 }]}>{area}</Text>
            <View style={[row, { gap: 8 }]}>
              {!limited && <Check size={17} color={C.green} />}
              <Hint>{reported ? detail.severity + ' · ' + detail.phase : limited ? '受限' : '已恢复'}</Hint>
              <ChevronRight size={18} color={C.muted} />
            </View>
          </Tap>
        );
      })}
      {editing && (
        <RecoveryEditor
          initial={editing === 'new' ? undefined : editing}
          close={() => setEditing(undefined)}
        />
      )}
    </Card>
  );
});

function WeightReview({ earlier, latest, weight }: { earlier: string; latest: string; weight: number }) {
  const profile = useBody((s) => s.profile);
  const blocked = useBody((s) => s.blocked);
  const paused = useBody((s) => s.paused);
  const [open, setOpen] = useState(false);
  if (blocked || paused) return null;
  const workout = targetsFor(profile, false);
  const rest = targetsFor(profile, true);
  if (!workout || !rest) return null;
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, gap: 6 }}>
      <Tap
        accessibilityLabel="核对热量目标"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[between, { minHeight: 44, flexWrap: 'wrap', gap: 6 }]}
      >
        <Text style={s.label}>最近两次体重均为 {weight} kg</Text>
        <View style={[row, { gap: 2 }]}>
          <Text style={[s.tabText, s.highlight]}>{open ? '收起' : '核对热量目标'}</Text>
          <ChevronRight
            size={16}
            color={C.blue}
            style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}
          />
        </View>
      </Tap>
      {open && (
        <>
          <Hint>
            {earlier} 和 {latest} 的读数相同，未据此调整目标。
          </Hint>
          <Text style={[s.measurement, { lineHeight: 24 }]}>
            训练日 {workout.kcal} 千卡　休息日 {rest.kcal} 千卡
          </Text>
          <Hint>
            按当前档案估算（{goals[profile.goal]}，每周训练 {profile.days} 天）。可在「我的」核对计算依据。
          </Hint>
        </>
      )}
    </View>
  );
}

const pageSize = 5;
const recordArrow = <ChevronRight size={18} color={C.muted} />;
const RecordRow = React.memo(function RecordRow({
  date,
  now,
  entry,
  metric,
  edit,
}: {
  date: string;
  now: string;
  entry: Values;
  metric: Metric;
  edit: (day: string) => void;
}) {
  const recorded = fields.filter((key) => entry[key] != null);
  const primary = metric !== 'bmi' && entry[metric] != null ? metric : recorded[0];
  const title = date === now ? '今天' : date;
  const describe = (key: Field) => labels[key] + ' ' + entry[key] + ' ' + units[key];
  return (
    <Tap
      style={[row, s.record]}
      onPress={() => edit(date)}
      accessibilityLabel={[title, ...recorded.map(describe)].join('，')}
    >
      <View style={[between, { flex: 1, flexWrap: 'wrap', gap: 4 }]}>
        <Text style={s.label}>{title}</Text>
        <Text style={s.measurement}>
          {primary && describe(primary)}
          {recorded.length > 1 && <Text style={s.more}> 等 {recorded.length} 项</Text>}
        </Text>
      </View>
      {recordArrow}
    </Tap>
  );
});

function PageLink({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Tap
      disabled={disabled}
      onPress={onPress}
      style={{ minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}
    >
      <Text style={[s.tabText, !disabled && s.highlight]}>{label}</Text>
    </Tap>
  );
}

const Pagination = React.memo(function Pagination({
  page,
  pages,
  go,
}: {
  page: number;
  pages: number;
  go: (n: number) => void;
}) {
  const [input, setInput] = useState('');
  const jump = Number(input);
  const valid = Number.isInteger(jump) && jump >= 1 && jump <= pages;
  function move(n: number) {
    setInput('');
    go(n);
  }
  return (
    <View style={{ gap: 8 }}>
      <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
        <PageLink label="上一页" disabled={page === 1} onPress={() => move(page - 1)} />
        <Text accessibilityLiveRegion="polite" style={s.label}>
          第 {page} / {pages} 页
        </Text>
        <PageLink label="下一页" disabled={page === pages} onPress={() => move(page + 1)} />
      </View>
      <View style={[row, { flexWrap: 'wrap', gap: 12 }]}>
        <Link label="首页" onPress={() => move(1)} />
        <TextInput
          accessibilityLabel="测量记录页码"
          keyboardType="number-pad"
          placeholder="页码"
          style={[fieldStyle, { flex: 1, minWidth: 74 }]}
          value={input}
          onChangeText={(v) => setInput(v.replace(/[^0-9]/g, ''))}
          onSubmitEditing={() => valid && move(jump)}
        />
        <PageLink label="跳转" disabled={!valid} onPress={() => move(jump)} />
        <Link label="末页" onPress={() => move(pages)} />
      </View>
    </View>
  );
});

export default function BodyScreen({
  onEditProfile,
  onTrendDate,
}: {
  onEditProfile: () => void;
  onTrendDate: (date: string) => void;
}) {
  const metrics = useBody((s) => s.metrics);
  const profile = useBody((s) => s.profile);
  const [metric, setMetric] = useState<Metric>('weight');
  const [days, setDays] = useState<(typeof periods)[number]>(28);
  const [day, setDay] = useState<string>();
  const [edit, setEdit] = useState<string>();
  const [requestedPage, setPage] = useState(1);
  const now = today();
  const points = React.useMemo(
    () => series(metrics, metric, profile.height, now, days),
    [metrics, metric, profile.height, now, days],
  );
  const measured = points.filter((p) => p.value !== undefined);
  const selected = points.find((p) => p.date === day) ?? measured[measured.length - 1];
  React.useLayoutEffect(() => onTrendDate(selected?.date ?? now), [selected?.date, now, onTrendDate]);
  const records = React.useMemo(() => Object.keys(metrics.entries).sort().reverse(), [metrics.entries]);
  const pages = Math.ceil(records.length / pageSize);
  const page = Math.min(requestedPage, pages);
  const pair = metric === 'weight' && repeatedWeight(metrics.entries, records, now);
  const needsHeight = metric === 'bmi' && !profile.height;

  const modesButtons = React.useMemo(
    () =>
      modes.map((key) => (
        <Tap
          key={key}
          haptic="selection"
          accessibilityState={{ selected: key === metric }}
          onPress={() => {
            setMetric(key);
            setDay(undefined);
          }}
          style={[s.tab, metric === key && { borderBottomColor: C.blue }]}
        >
          <Text style={[s.tabText, metric === key && s.highlight]}>{labels[key]}</Text>
        </Tap>
      )),
    [metric],
  );
  const saved = (date: string, key: Metric) => {
    setMetric(key);
    setDay(date);
    if (date < points[0].date) setDays(84);
  };
  return (
    <View style={{ gap: 14 }}>
      <Card elevated style={{ gap: 10, padding: 16 }}>
        <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
          <Title>测量趋势</Title>
          <Tap haptic="light" onPress={() => setEdit(now)} style={s.add}>
            <Plus color={C.onPrimary} size={18} />
            <Text style={{ color: C.onPrimary, fontSize: 15, fontWeight: '600' }}>记数据</Text>
          </Tap>
        </View>
        <View style={[row, { flexWrap: 'wrap', borderBottomColor: C.line, borderBottomWidth: 1 }]}>
          {modesButtons}
        </View>
        <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
          <View>
            {selected ? (
              <>
                <Text style={[figures, { fontSize: 32 }]}>
                  {selected.value?.toFixed(1) ?? '–'}{' '}
                  <Text style={{ color: C.muted, fontSize: 16 }}>{units[metric]}</Text>
                </Text>
                <Link
                  label={short(selected.date) + (selected.value == null ? '  补录' : '  编辑')}
                  onPress={() => setEdit(selected.date)}
                />
              </>
            ) : (
              <Hint>{needsHeight ? '缺少身高' : '暂无记录'}</Hint>
            )}
          </View>
          <SegmentedControl
            compact
            options={periods}
            labels={periodLabels}
            value={days}
            onChange={(n) => {
              setDays(n);
              setDay(undefined);
            }}
            style={{ minWidth: 148 }}
          />
        </View>
        {measured.length >= 2 ? (
          <>
            <Trend
              points={points}
              active={points.indexOf(selected)}
              onSelect={(i) => setDay(points[i].date)}
            />
            <View style={[row, { flexWrap: 'wrap', gap: 12, justifyContent: 'center' }]}>
              <Hint style={{ fontVariant: ['tabular-nums'] }}>
                已记 {measured.length} / {days} 天
              </Hint>
              {measured.length < days && (
                <View style={[row, { gap: 6 }]}>
                  <View style={{ width: 2, height: 9, backgroundColor: C.chartMissing }} />
                  <Hint>未记录</Hint>
                </View>
              )}
            </View>
          </>
        ) : measured.length === 1 ? (
          <Hint>这段时间只记了 1 次{labels[metric]}，再记一次就能看趋势。</Hint>
        ) : needsHeight ? (
          <Button label="去档案填写身高" onPress={onEditProfile} variant="soft" />
        ) : null}
        {day && day < points[0].date && <Hint>{day} 已保存，见下方记录。</Hint>}
        {metric === 'bmi' && <Hint>BMI = 当天体重（kg）÷ 当前身高（m）²</Hint>}
        {pair && <WeightReview key={pair.latest + pair.earlier + pair.weight} {...pair} />}
      </Card>
      <Recovery />
      {!!records.length && (
        <Card style={{ gap: 10 }}>
          <Title>测量记录</Title>
          {records.slice((page - 1) * pageSize, page * pageSize).map((date) => (
            <RecordRow
              key={date}
              date={date}
              now={now}
              metric={metric}
              entry={metrics.entries[date]}
              edit={setEdit}
            />
          ))}
          {pages > 1 && <Pagination page={page} pages={pages} go={setPage} />}
        </Card>
      )}
      {edit && <MeasurementEditor initial={edit} close={() => setEdit(undefined)} saved={saved} />}
    </View>
  );
}

const s = StyleSheet.create({
  dialog: {
    backgroundColor: C.surface,
    flexGrow: 0,
    width: '100%',
    maxWidth: 450,
    maxHeight: '94%',
    borderRadius: radius.lg,
  },
  icon: { alignItems: 'center', justifyContent: 'center', width: 44, minHeight: 44 },
  label: { fontSize: 16, color: C.ink, fontWeight: '600' },
  add: { ...row, paddingHorizontal: 14, gap: 5, borderRadius: radius.md, minHeight: 44, backgroundColor: C.blue },
  tab: {
    flexGrow: 1,
    minWidth: 44,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: { fontSize: 15, color: C.muted, fontWeight: '500' },
  measurement: { fontSize: 16, color: C.ink, fontVariant: ['tabular-nums'] },
  more: { color: C.muted, fontSize: 14 },
  highlight: { color: C.blue, fontWeight: '700' },
  record: {
    paddingVertical: 12,
    borderTopColor: C.line,
    borderTopWidth: 1,
    minHeight: 46,
    gap: 8,
  },
  dayPill: {
    minHeight: 36,
    minWidth: 52,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightFocusBox: {
    backgroundColor: C.bg,
    borderRadius: radius.md,
    padding: 12,
    gap: 10,
  },
  deltaPill: {
    minHeight: 32,
    minWidth: 48,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSquare: {
    width: 46,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightInput: {
    flex: 1,
    backgroundColor: C.surface,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
  },
});
