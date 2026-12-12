import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react-native';
import { useBody } from '../store/body';
import type { Area } from '../types';
import { between, Button, C, Card, fieldStyle, figures, Hint, Link, row, Tap, Title } from '../ui';
import { addDays, today } from '../utils/date';
import {
  areas,
  checkEntry,
  Draft,
  fields,
  labels,
  latestWeight,
  Metric,
  Phase,
  series,
  Severity,
  units,
  updateRecovery,
  validDay,
  Values,
} from './model';
import Trend from './Trend';

const modes: Metric[] = [...fields, 'bmi'];
const periods = [7, 28, 84];
const phases: Phase[] = ['受限', '恢复中', '已恢复'];
const levels: Severity[] = ['轻度', '中度', '重度'];
const short = (date: string) => date.slice(5).replace('-', '/');

function Editor({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  return (
    <Modal visible transparent onRequestClose={close} animationType="fade">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.overlay}>
        <ScrollView
          style={s.dialog}
          contentContainerStyle={{ padding: 20, gap: 16 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={between}>
            <Title>{title}</Title>
            <Tap accessibilityLabel="关闭" style={s.icon} onPress={close}>
              <X size={21} color={C.ink} />
            </Tap>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function MeasurementEditor({
  initial,
  close,
  saved,
}: {
  initial: string;
  close: () => void;
  saved: (day: string, metric: Metric) => void;
}) {
  const { metrics, profile, patch } = useBody();
  const now = today();
  const [day, setDay] = useState(initial);
  const [draft, setDraft] = useState<Draft>({});
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);
  const update = (date: string, next = draft) => {
    setNotice('');
    setConfirm(false);
    setDay(date);
    setDraft(next);
  };
  const current: Values | undefined = metrics.entries[day];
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
    patch({
      metrics: checked.result,
      ...(weight && latestWeight(metrics) !== weight ? { profile: { ...profile, weight } } : {}),
    });
    saved(day, changed ?? 'weight');
  };
  const valid = validDay(day, now);
  return (
    <Editor title="记录身体数据" close={close}>
      <View style={between}>
        <Text style={s.label}>测量日期</Text>
        <Link label="回到今天" onPress={() => update(now)} />
      </View>
      <View style={[row, { gap: 6 }]}>
        <Tap
          style={s.icon}
          disabled={!valid || day === '1900-01-01'}
          accessibilityLabel="前一天"
          onPress={() => update(addDays(day, -1))}
        >
          <ChevronLeft size={22} color={C.ink} />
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
          style={[fieldStyle, { flex: 1, textAlign: 'center' }]}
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
          <ChevronRight size={22} color={C.ink} />
        </Tap>
      </View>
      <Hint>
        {current ? '只填想修改的项目，留空会保留原值。' : '只填量过的项目，体脂率可用体脂秤的估算值。'}
      </Hint>
      {fields.map((key) => (
        <View key={key} style={[row, { gap: 12 }]}>
          <Text style={[s.label, { width: 66 }]}>{labels[key]}</Text>
          <TextInput
            accessibilityLabel={labels[key] + '，单位 ' + units[key]}
            keyboardType="decimal-pad"
            style={[fieldStyle, { flex: 1 }]}
            value={draft[key] ?? ''}
            onChangeText={(text) => update(day, { ...draft, [key]: text })}
            placeholder={current?.[key] != null ? '原值 ' + current[key] : '选填'}
            placeholderTextColor={C.muted}
          />
          <Text style={{ width: 28, color: C.muted }}>{units[key]}</Text>
        </View>
      ))}
      {!!notice && <Hint style={{ color: C.red }}>{notice}</Hint>}
      <Button onPress={save} label={confirm ? '确认数值并保存' : '保存记录'} />
    </Editor>
  );
}

function RecoveryEditor({ initial, close }: { initial?: Area; close: () => void }) {
  const { metrics, profile, patch, stop, risk } = useBody();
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
    patch({ metrics: next.metrics, profile: { ...profile, restrictions: next.restrictions } });
    if (next.stop) stop(risk === 'urgent' ? 'urgent' : 'injury');
    close();
  };
  return (
    <Editor title="更新训练限制" close={close}>
      <Text style={s.label}>受限部位</Text>
      <View style={s.wrap}>
        {areas.map((area) => (
          <Tap
            key={area}
            style={[s.choice, part === area && s.selected]}
            onPress={() => {
              if (part && area !== part) {
                setSeverity(undefined);
                setPhase(undefined);
              }
              setPart(area);
            }}
            accessibilityState={{ selected: part === area }}
          >
            <Text style={[s.label, part === area && s.highlight]}>{area}</Text>
          </Tap>
        ))}
      </View>
      <Text style={s.label}>恢复情况</Text>
      <View style={s.wrap}>
        {phases
          .filter((p) => active || p !== '已恢复')
          .map((p) => (
            <Tap
              key={p}
              style={[s.choice, p === state && s.selected]}
              onPress={() => setPhase(p)}
              accessibilityState={{ selected: p === state }}
            >
              <Text style={[s.label, p === state && s.highlight]}>{p}</Text>
            </Tap>
          ))}
      </View>
      {!recovered && (
        <>
          <Text style={s.label}>受限程度</Text>
          <View style={s.wrap}>
            {levels.map((l) => (
              <Tap
                key={l}
                style={[s.choice, l === level && s.selected]}
                onPress={() => setSeverity(l)}
                accessibilityState={{ selected: l === level }}
              >
                <Text style={[s.label, l === level && s.highlight]}>{l}</Text>
              </Tap>
            ))}
          </View>
        </>
      )}
      {recovered ? (
        <Hint>保存后会从档案移除该部位的限制。请先确认可以恢复相关训练。</Hint>
      ) : level === '重度' ? (
        <Hint style={{ color: C.red }}>请先停止运动，尽快就医评估。保存后会暂停计划。</Hint>
      ) : (
        <Hint>训练计划会避开受限部位，恢复中仍会保留限制。</Hint>
      )}
      <Button
        label={recovered ? '确认解除限制' : '保存限制'}
        onPress={save}
        disabled={!part || (!level && !recovered)}
      />
    </Editor>
  );
}

function Recovery() {
  const { profile, metrics } = useBody();
  const [editing, setEditing] = useState<Area | 'new'>();
  const parts = areas.filter(
    (a) => profile.restrictions.includes(a) || metrics.recovery?.[a]?.phase === '已恢复',
  );
  return (
    <Card style={{ gap: 8 }}>
      <View style={between}>
        <Title>伤病与恢复</Title>
        <Link label="更新限制" onPress={() => setEditing('new')} />
      </View>
      {!parts.length && <Hint>暂未记录受限部位。有旧伤或动作限制时，在这里更新训练计划。</Hint>}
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
}

export default function BodyScreen({ onEditProfile }: { onEditProfile: () => void }) {
  const { metrics, profile } = useBody();
  const [metric, setMetric] = useState<Metric>('weight');
  const [days, setDays] = useState(28);
  const [day, setDay] = useState<string>();
  const [edit, setEdit] = useState<string>();
  const [count, setCount] = useState(5);
  const now = today();
  const points = series(metrics, metric, profile.height, now, days);
  const measured = points.filter((p) => p.value !== undefined);
  const selected = points.find((p) => p.date === day) ?? measured[measured.length - 1];
  const records = Object.keys(metrics.entries).sort().reverse();
  const needsHeight = metric === 'bmi' && !profile.height;
  const saved = (date: string, key: Metric) => {
    setEdit(undefined);
    setMetric(key);
    setDay(date);
    if (date < points[0].date) setDays(84);
  };
  return (
    <View style={{ gap: 16 }}>
      <Card style={{ gap: 12 }}>
        <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
          <Title>测量趋势</Title>
          <Tap onPress={() => setEdit(now)} style={s.add}>
            <Plus color="white" size={18} />
            <Text style={{ color: 'white', fontSize: 15, fontWeight: '600' }}>记数据</Text>
          </Tap>
        </View>
        <View style={[row, { borderBottomColor: C.line, borderBottomWidth: 1 }]}>
          {modes.map((key) => (
            <Tap
              key={key}
              accessibilityState={{ selected: key === metric }}
              onPress={() => {
                setMetric(key);
                setDay(undefined);
              }}
              style={[s.tab, metric === key && { borderBottomColor: C.blue }]}
            >
              <Text style={[s.tabText, metric === key && s.highlight]}>{labels[key]}</Text>
            </Tap>
          ))}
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
              <Hint>{needsHeight ? '还缺身高' : '这段时间没有记录'}</Hint>
            )}
          </View>
          <View style={[row, { backgroundColor: C.bg, borderRadius: 12, padding: 3 }]}>
            {periods.map((n) => (
              <Tap
                key={n}
                style={[s.period, days === n && { backgroundColor: 'white' }]}
                accessibilityState={{ selected: n === days }}
                onPress={() => {
                  setDays(n);
                  setDay(undefined);
                }}
              >
                <Text style={[s.tabText, days === n && s.highlight]}>{n === 7 ? '7天' : n / 7 + '周'}</Text>
              </Tap>
            ))}
          </View>
        </View>
        {measured.length ? (
          <>
            <Trend
              points={points}
              active={points.indexOf(selected)}
              onSelect={(i) => setDay(points[i].date)}
            />
            <Hint>
              记录 {measured.length} / {days} 天{measured.length < days ? '，灰色短线代表缺测日' : ''}。
            </Hint>
          </>
        ) : needsHeight ? (
          <Button label="去档案填写身高" onPress={onEditProfile} variant="soft" />
        ) : (
          <Hint>
            点「记数据」填{metric === 'bmi' ? '体重' : labels[metric]}。之前测过的数值也可以按日期补录。
          </Hint>
        )}
        {day && day < points[0].date && <Hint>{day} 的记录已保存，可在下方「测量记录」中查看。</Hint>}
        {metric === 'bmi' && <Hint>身体质量指数（BMI）按当天体重（kg）除以当前身高（米）的平方计算。</Hint>}
      </Card>
      <Recovery />
      {!!records.length && (
        <Card style={{ gap: 10 }}>
          <Title>测量记录</Title>
          {records.slice(0, count).map((date) => {
            const entry = metrics.entries[date];
            return (
              <Tap key={date} style={[row, s.record]} onPress={() => setEdit(date)}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={s.label}>{date === now ? '今天' : date}</Text>
                  <Hint>
                    {fields
                      .filter((key) => entry[key] != null)
                      .map((key) => labels[key] + ' ' + entry[key] + ' ' + units[key])
                      .join('　')}
                  </Hint>
                </View>
                <ChevronRight size={18} color={C.muted} />
              </Tap>
            );
          })}
          {records.length > count && <Link label="查看更早记录" onPress={() => setCount(count + 15)} />}
        </Card>
      )}
      {edit && <MeasurementEditor initial={edit} close={() => setEdit(undefined)} saved={saved} />}
    </View>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(18,32,63,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  dialog: {
    backgroundColor: 'white',
    flexGrow: 0,
    width: '100%',
    maxWidth: 440,
    maxHeight: '92%',
    borderRadius: 20,
  },
  icon: { alignItems: 'center', justifyContent: 'center', width: 44, minHeight: 44 },
  label: { fontSize: 16, color: C.ink, fontWeight: '600' },
  add: { ...row, paddingHorizontal: 15, gap: 5, borderRadius: 13, minHeight: 44, backgroundColor: C.blue },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: { fontSize: 14, color: C.muted, fontWeight: '500' },
  highlight: { color: C.blue, fontWeight: '700' },
  period: {
    minWidth: 43,
    minHeight: 36,
    paddingHorizontal: 6,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  record: {
    paddingTop: 12,
    paddingBottom: 4,
    borderTopColor: C.line,
    borderTopWidth: 1,
    minHeight: 46,
    gap: 8,
  },
  wrap: { ...row, flexWrap: 'wrap', gap: 8 },
  choice: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    backgroundColor: C.bg,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: C.pale },
});
