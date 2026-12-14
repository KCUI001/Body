import React, { useState } from 'react';
import {
  Text,
  View,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { ArrowLeft, Check, ShieldCheck } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FigureStyle, Button, C, Card, fieldStyle, Hint, between, Link, row, Tap, Title } from '../ui';
import { Profile } from '../types';
import { defaultProfile, draftFor, useBody, Draft } from '../store/body';
import { diets, goals, steps } from '../utils/calculations';
import { today } from '../utils/date';
import { profileReceipt, type ProfileReceipt } from './profileReceipt';
import { areas } from '../metrics/model';
import { warnings } from '../utils/safety';
import { Brand } from '../components/Brand';

const titles = ['你的身体数据', '你希望怎样改变？', '你通常怎样训练？', '哪些部位需要保护？', '平时怎么吃？'];
const labels = { age: '年龄', height: '身高', weight: '体重' };
const range = { age: [1, 110, '岁'], height: [100, 250, 'cm'], weight: [25, 350, 'kg'] } as const;
type Field = keyof typeof range;
function Choices<T extends string | number>({
  values,
  value,
  onPick,
  labels,
}: {
  values: readonly T[];
  value: T | T[];
  onPick: (x: T) => void;
  labels?: Partial<Record<T, string>>;
}) {
  return (
    <View style={{ ...row, gap: 10, flexWrap: 'wrap' }}>
      {values.map((x) => {
        const selected = Array.isArray(value) ? value.includes(x) : x === value;
        return (
          <Tap
            key={x}
            accessibilityState={{ selected }}
            style={[s.chip, selected && { backgroundColor: C.pale, borderColor: C.blue }]}
            onPress={() => onPick(x)}
          >
            <Text
              style={{
                flexShrink: 1,
                color: selected ? C.blue : C.ink,
                fontWeight: selected ? '700' : '500',
                fontSize: 16,
              }}
            >
              {labels?.[x] ?? x}
            </Text>
            {selected && <Check color={C.blue} size={15} />}
          </Tap>
        );
      })}
    </View>
  );
}
const toggle = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
export default function SetupScreen({
  close,
  finish,
  adding = false,
}: {
  adding?: boolean;
  close: () => void;
  finish: (receipt: ProfileReceipt | null) => void;
}) {
  React.useContext(FigureStyle);
  const hasDraft = useBody((s) => !!s.draft);
  const demo = useBody((s) => s.demo);
  const patch = useBody((s) => s.patch);
  const editDraftText = useBody((s) => s.editDraftText);
  const flushDraft = useBody((s) => s.flushDraft);
  // Hardware back and navigation dismissal can bypass the visible back button.
  React.useLayoutEffect(
    () => () => {
      void flushDraft();
    },
    [flushDraft],
  );
  function leave() {
    if (useBody.getState().switching) return;
    void flushDraft();
    close();
  }
  const activate = useBody((s) => s.activate);
  const legacy = useBody((s) => s.legacy);
  const unsaved = useBody((s) => s.unsaved);
  const retry = useBody((s) => s.retry);
  const finishing = React.useRef(false);
  const creating = demo || adding;
  const needsSave = adding && unsaved;
  const [consent, setConsent] = useState(!creating || (hasDraft && !legacy));
  const [error, setError] = useState('');
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  const pane = React.useRef<ScrollView>(null);
  const step = useBody((s) => s.draft?.step ?? 0);
  const empty = React.useMemo(defaultProfile, []);
  const p = useBody((s) => s.draft?.profile ?? (creating ? empty : s.profile));
  const raw = useBody((s) => (s.draft?.step === 0 ? s.draft.numbers : undefined));
  const numbers = raw ?? draftFor(p).numbers;
  function currentDraft() {
    const state = useBody.getState();
    return state.draft ?? draftFor(creating ? empty : state.profile);
  }
  const allergy = useBody((s) => s.draft?.allergyText) ?? p.allergies.join('、');
  const text = (field: Parameters<typeof editDraftText>[0], raw: string) => {
    setError('');
    editDraftText(field, raw);
  };
  const update = (delta: Partial<Draft>) => {
    setError('');
    patch({ draft: { ...currentDraft(), ...delta } });
  };
  const edit = (delta: Partial<Profile>) => update({ profile: { ...currentDraft().profile, ...delta } });
  const move = (newStep: number) => {
    void flushDraft();
    update({ step: newStep });
    pane.current?.scrollTo({ y: 0, animated: false });
  };
  async function next(skip = false) {
    if (useBody.getState().switching || needsSave) return;
    void flushDraft();
    const { step, profile: p, numbers } = currentDraft();
    let nextP = { ...p, skipped: p.skipped.filter((i) => i !== step) };
    if (step === 0) {
      for (const field of Object.keys(range) as Field[]) {
        const [min, max, unit] = range[field];
        const val = Number(numbers[field]);
        if (
          numbers[field] &&
          (!/^\d+(\.\d)?$/.test(numbers[field]) ||
            val < min ||
            val > max ||
            (field === 'age' && !Number.isInteger(val)))
        ) {
          setError(
            '请核对' +
              labels[field] +
              '，填写 ' +
              min +
              ' 到 ' +
              max +
              ' ' +
              unit +
              ' 之间的' +
              (field === 'age' ? '整数。' : '数值，最多一位小数。'),
          );
          return;
        }
        nextP[field] = val;
      }
    }
    if (skip && step > 0) nextP.skipped.push(step);
    if (step < 4) {
      update({ profile: nextP, step: step + 1 });
      pane.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    if (finishing.current) return;
    finishing.current = true;
    const before = useBody.getState();
    if (!(await activate(nextP)) || before.sessionKey !== useBody.getState().sessionKey) {
      finishing.current = false;
      return;
    }
    // Activation can retain restrictions from recovery records or replace the demo entirely.
    finish(profileReceipt(before, useBody.getState(), today()));
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={pane}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: stacked ? 12 : 20, alignItems: 'center' }}
        >
          <View style={{ width: '100%', maxWidth: 610, gap: 20 }}>
            <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
              <Tap onPress={leave} style={{ ...row, minHeight: 44, gap: 5 }}>
                <ArrowLeft size={20} color={C.ink} />
                <Text style={{ fontSize: 16, color: C.ink }}>返回</Text>
              </Tap>
              <Brand size={29} />
            </View>
            {!consent ? (
              <Card style={stacked && { padding: 16 }}>
                <View style={[row, { gap: 10 }]}>
                  <ShieldCheck color={C.blue} size={28} />
                  <Title style={{ fontSize: 23, flex: 1 }}>
                    {adding ? '为家人建档' : legacy ? '核对旧版档案' : '建立我的档案'}
                  </Title>
                </View>
                {adding && (
                  <Text style={s.label}>请先征得家人同意，再替对方填写。每个人的记录分开保存。</Text>
                )}
                <Text style={s.copy}>
                  波弟会根据身体数据、训练条件、健康限制和饮食偏好，安排训练并估算营养目标。场地选填，只做记录。
                  {legacy ? '可先核对旧版资料。' : !adding && '示例记录不会带入。'}
                </Text>
                <View style={{ gap: 8, backgroundColor: C.bg, padding: 14, borderRadius: 14 }}>
                  <Text style={s.copy}>档案、草稿和记录仅存本机，不上传。可在「我的」导出或删除。</Text>
                  <Text style={s.label}>共用这台设备的人都能切换档案，查看彼此的记录。</Text>
                  <Hint>数据未单独加密，请勿在共用设备上填写敏感信息。</Hint>
                </View>
                <Hint style={{ color: C.ink }}>
                  仅供健康成年人参考，非医疗建议。如有不适，请停止运动并咨询专业人员。
                </Hint>
                <Button
                  label="同意并继续"
                  onPress={() => {
                    setConsent(true);
                    patch({ draft: currentDraft() });
                    pane.current?.scrollTo({ y: 0, animated: false });
                  }}
                />
                {adding && <Button label="取消" variant="soft" onPress={leave} />}
              </Card>
            ) : (
              <Card style={stacked && { padding: 16 }}>
                <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
                  <Text style={[s.label, { color: C.blue }]}>
                    {adding ? '家人档案' : steps[step]}　{step + 1} / {steps.length}
                  </Text>
                  {!needsSave && <Link label="跳过这一步" onPress={() => next(true)} />}
                </View>
                <View
                  style={[row, { gap: 6 }]}
                  accessibilityRole="progressbar"
                  accessibilityLabel="建档进度"
                  accessibilityValue={{ min: 0, max: steps.length, now: step + 1 }}
                >
                  {steps.map((x, i) => (
                    <View
                      key={x}
                      style={{
                        flex: i === step ? 2 : 1,
                        height: 6,
                        borderRadius: 5,
                        backgroundColor: i === step ? C.blue : i < step ? '#93B8FF' : C.line,
                      }}
                    />
                  ))}
                </View>
                <Title style={{ fontSize: 25, marginVertical: 4 }}>{titles[step]}</Title>
                {unsaved && (
                  <View>
                    <Text accessibilityRole="alert" style={[s.copy, { color: C.red }]}>
                      {adding
                        ? '草稿未保存。如果其他窗口也在添加家人，请先核对那里的草稿。检查本机空间后重试，保存成功才能继续。'
                        : '草稿未写入，请检查本机存储空间。'}
                    </Text>
                    <Link label="重试保存草稿" onPress={retry} />
                  </View>
                )}
                {step === 0 && (
                  <>
                    <View style={[row, { gap: 10 }]}>
                      <Text style={s.label}>称呼</Text>
                      <TextInput
                        style={[fieldStyle, { flex: 1 }]}
                        value={p.name}
                        maxLength={16}
                        accessibilityLabel="称呼"
                        placeholder="选填"
                        placeholderTextColor={C.muted}
                        onChangeText={(name) => text('name', name)}
                        onBlur={flushDraft}
                      />
                    </View>
                    <View style={[row, { gap: 10, flexWrap: 'wrap' }]}>
                      <Text style={s.label}>生理性别</Text>
                      <Choices
                        values={['male', 'female'] as const}
                        labels={{ male: '男', female: '女' }}
                        value={p.gender}
                        onPick={(gender) => edit({ gender })}
                      />
                    </View>
                    {(Object.keys(labels) as Field[]).map((field) => (
                      <View key={field} style={{ ...row, gap: 10 }}>
                        <Text style={s.label}>{labels[field]}</Text>
                        <TextInput
                          style={[fieldStyle, { flex: 1 }]}
                          value={numbers[field]}
                          placeholder="—"
                          placeholderTextColor={C.muted}
                          maxLength={6}
                          accessibilityLabel={labels[field]}
                          keyboardType={field === 'age' ? 'number-pad' : 'decimal-pad'}
                          onChangeText={(v) => text(field, v)}
                          onBlur={flushDraft}
                        />
                        <Hint style={{ minWidth: 26 }}>{range[field][2]}</Hint>
                      </View>
                    ))}
                    {(!p.gender || !numbers.age || !numbers.height || !numbers.weight) && (
                      <Hint>缺少性别、年龄、身高或体重时，仍可记餐，但不估算热量目标。</Hint>
                    )}
                  </>
                )}
                {step === 1 && (
                  <Choices
                    values={Object.keys(goals) as Profile['goal'][]}
                    labels={goals}
                    value={p.goal}
                    onPick={(goal) => edit({ goal })}
                  />
                )}
                {step === 2 && (
                  <>
                    <Text style={s.label}>训练经验</Text>
                    <Choices
                      values={['初学', '进阶'] as const}
                      value={p.experience}
                      onPick={(experience) => edit({ experience })}
                    />
                    <Text style={s.label}>训练场地（选填）</Text>
                    <Choices
                      values={['居家', '户外', '健身房', '不固定', ''] as const}
                      labels={{ '': '不填写' }}
                      value={p.venue ?? ''}
                      onPick={(venue) => edit({ venue: venue || undefined })}
                    />
                    <Text style={s.label}>可用器械</Text>
                    <Hint>场地只做记录，请按实际能用的器械选择。</Hint>
                    <Choices
                      values={['徒手', '哑铃', '健身房'] as const}
                      labels={{ 健身房: '健身房器械' }}
                      value={p.equipment}
                      onPick={(equipment) => edit({ equipment })}
                    />
                    <Text style={s.label}>每周天数</Text>
                    <Choices values={[1, 2, 3, 4, 5, 6]} value={p.days} onPick={(days) => edit({ days })} />
                    <Text style={s.label}>每次时长（分钟）</Text>
                    <Choices
                      values={[15, 25, 35, 45, 60]}
                      value={p.minutes}
                      onPick={(minutes) => edit({ minutes })}
                    />
                  </>
                )}
                {step === 3 && (
                  <>
                    <Hint>训练会避开所选部位。没有限制可留空。</Hint>
                    <Choices
                      values={areas}
                      value={p.restrictions}
                      onPick={(area) => {
                        const { metrics, profile } = useBody.getState();
                        if (
                          !creating &&
                          metrics.recovery[area] &&
                          metrics.recovery[area]?.phase !== '已恢复' &&
                          profile.restrictions.includes(area)
                        ) {
                          setError('请在「身体」里更新' + area + '部的恢复情况，再解除限制。');
                          return;
                        }
                        edit({ restrictions: toggle(currentDraft().profile.restrictions, area) });
                      }}
                    />
                    <Text style={s.label}>是否处于孕产期、哺乳期，或患有严重慢性病、进食障碍？</Text>
                    <Choices
                      values={['否', '是']}
                      value={p.special ? '是' : '否'}
                      onPick={(x) => edit({ special: x === '是' })}
                    />
                    {p.special || (p.age > 0 && p.age < 18) ? (
                      <Hint style={{ color: C.red }}>{warnings.special}</Hint>
                    ) : (
                      <Hint style={{ color: C.red }}>
                        如有胸痛、气促、晕厥，请立即停止运动并联系当地急救服务。
                      </Hint>
                    )}
                  </>
                )}
                {step === 4 && (
                  <>
                    <Choices
                      values={Object.keys(diets) as Profile['diet'][]}
                      labels={diets}
                      value={p.diet}
                      onPick={(diet) => edit({ diet })}
                    />
                    <Text style={s.label}>过敏和忌口</Text>
                    <TextInput
                      style={fieldStyle}
                      accessibilityLabel="过敏和忌口"
                      value={allergy}
                      maxLength={120}
                      placeholder="如花生、牛奶"
                      placeholderTextColor={C.muted}
                      onChangeText={(x) => text('allergies', x)}
                      onBlur={flushDraft}
                    />
                    <Hint>用顿号分隔。食物库可能漏掉过敏原，请核对配料表。</Hint>
                  </>
                )}
                {!!error && (
                  <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 16, lineHeight: 24 }}>
                    {error}
                  </Text>
                )}
                <View style={[!stacked && row, { gap: 12, marginTop: 4 }]}>
                  {step > 0 && (
                    <Button variant="soft" label="上一步" onPress={() => move(currentDraft().step - 1)} />
                  )}
                  <Button
                    style={!stacked && { flex: 1 }}
                    label={
                      step < 4 ? '下一步' : adding ? '完成家人建档' : creating ? '生成我的计划' : '保存档案'
                    }
                    disabled={needsSave}
                    onPress={() => next()}
                  />
                </View>
                {adding && (
                  <View style={{ alignItems: 'center' }}>
                    <Link label="取消" onPress={leave} />
                  </View>
                )}
              </Card>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  label: { fontSize: 16, fontWeight: '600', color: C.ink },
  copy: { fontSize: 16, lineHeight: 24, color: C.ink },
  chip: {
    ...row,
    gap: 5,
    borderRadius: 12,
    maxWidth: '100%',
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 46,
    borderWidth: 1,
    borderColor: C.line,
  },
});
