import React from 'react';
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
import { ArrowLeft, Check, ChevronDown } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, C, Card, fieldStyle, Hint, between, Link, row, Tap, Title } from '../../ui';
import { Avatar, avatarNames } from '../../components/Avatars';
import { avatarIds } from '../../types';
import type { Profile, Area } from '../../types';
import type { Draft, TextField } from '../../store/defaults';
import { labels, range, type Field } from './reducer';
import ConsentBlock from './ConsentBlock';
import { diets, goals, steps } from '../../utils/calculations';
import { areas } from '../../metrics/model';
import { warnings } from '../../utils/safety';
import { Brand } from '../../components/Brand';

const titles = ['你的身体数据', '你希望怎样改变？', '你通常怎样训练？', '哪些部位需要保护？', '平时怎么吃？'];
function Choices<T extends string | number>({
  values,
  value,
  onPick,
  labels,
  compact,
}: {
  values: readonly T[];
  value: T | T[];
  onPick: (x: T) => void;
  labels?: Partial<Record<T, string>>;
  compact?: boolean;
}) {
  return (
    <View style={{ ...row, gap: compact ? 6 : 10, flexWrap: 'wrap' }}>
      {values.map((x) => {
        const selected = Array.isArray(value) ? value.includes(x) : x === value;
        return (
          <Tap
            key={x}
            accessibilityState={{ selected }}
            style={[
              s.chip,
              compact && { paddingHorizontal: 8 },
              selected && { backgroundColor: C.pale, borderColor: C.blue },
            ]}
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

type Props = {
  draft: Draft | null;
  adding?: boolean;
  creating: boolean;
  legacy?: boolean;
  unsaved?: boolean;
  needsSave?: boolean;
  retry?: () => void;
  error: string;
  leave: () => void;
  agree: () => void;
  text: (field: TextField, raw: string) => void;
  edit: (delta: Partial<Profile>) => void;
  restrict: (area: Area) => void;
  next: (skip?: boolean) => void;
  back: () => void;
  flushDraft?: () => void;
  preview?: boolean;
};
const privateInput = {
  autoComplete: 'off',
  autoCorrect: false,
  spellCheck: false,
  textContentType: 'none',
  importantForAutofill: 'noExcludeDescendants',
} as const;
export default function SetupSteps(props: Props) {
  const { draft, adding, legacy, needsSave, leave, agree, preview, next } = props;
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  const pane = React.useRef<ScrollView>(null);

  const step = draft?.step ?? 0;
  const focusName = React.useRef(false);
  React.useLayoutEffect(() => {
    pane.current?.scrollTo({ y: 0, animated: false });
  }, [step, !!draft]);
  return (
    <SafeAreaView edges={preview ? [] : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={pane}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: stacked ? 12 : 20, alignItems: 'center' }}
        >
          <View style={{ width: '100%', maxWidth: 610, gap: step === 2 ? 12 : 20 }}>
            <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
              <Tap onPress={leave} style={{ ...row, minHeight: 44, gap: 5 }}>
                <ArrowLeft size={20} color={C.ink} />
                <Text style={{ fontSize: 16, color: C.ink }}>返回</Text>
              </Tap>
              <Brand size={29} />
            </View>

            <Card style={[stacked && { padding: 16 }, step === 2 && { padding: 16, gap: 10 }]}>
              <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
                <Text style={[s.label, { color: C.blue }]}>
                  {adding ? '家人档案' : steps[step]}　{step + 1} / {steps.length}
                </Text>
                {draft && !needsSave && <Link label="跳过这一步" onPress={() => next(true)} />}
              </View>
              <View
                style={[row, { gap: 6 }]}
                accessibilityRole="progressbar"
                accessibilityLabel="建档进度"
                aria-valuemin={0}
                aria-valuemax={steps.length}
                aria-valuenow={step + 1}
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

              {!draft ? (
                <ConsentBlock
                  adding={adding}
                  legacy={legacy}
                  agree={() => {
                    focusName.current = true;
                    agree();
                  }}
                  leave={leave}
                />
              ) : (
                <Form {...props} draft={draft} stacked={stacked} autoFocus={focusName.current} />
              )}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function Form({
  draft,
  adding,
  creating,
  unsaved,
  needsSave,
  retry,
  error,
  leave,
  text,
  edit,
  restrict,
  next,
  back,
  flushDraft,
  preview,
  stacked,
  autoFocus,
}: Props & { draft: Draft; stacked: boolean; autoFocus: boolean }) {
  const { profile: p, step, numbers } = draft;
  const allergy = draft.allergyText ?? p.allergies.join('、');
  const input = preview ? privateInput : {};
  return (
    <>
      <Title style={{ fontSize: 25, marginVertical: 4 }}>{titles[step]}</Title>
      {unsaved && retry && (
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
              {...input}
              style={[fieldStyle, { flex: 1 }]}
              value={p.name}
              maxLength={16}
              accessibilityLabel="称呼"
              autoFocus={autoFocus}
              placeholder="选填"
              placeholderTextColor={C.muted}
              onChangeText={(name) => text('name', name)}
              onBlur={flushDraft}
            />
          </View>
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 4 }}
          >
            {avatarIds.map((id) => {
              const selected = p.avatarId === id;
              return (
                <Tap
                  key={id}
                  accessibilityLabel={'头像，' + avatarNames[id]}
                  accessibilityState={{ selected }}
                  onPress={() => edit({ avatarId: selected ? undefined : id })}
                  style={{
                    padding: 2,
                    borderWidth: 2,
                    borderRadius: 24,
                    borderColor: selected ? C.blue : 'transparent',
                  }}
                >
                  <Avatar id={id} size={36} />
                </Tap>
              );
            })}
          </ScrollView>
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
                {...input}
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
      {step === 2 && <TrainingConditions profile={p} edit={edit} />}
      {step === 3 && (
        <>
          <Hint>训练会避开所选部位。没有限制可留空。</Hint>
          <Choices values={areas} value={p.restrictions} onPick={restrict} />
          <Text style={s.label}>是否处于孕产期、哺乳期，或患有严重慢性病、进食障碍？</Text>
          <Choices
            values={['否', '是']}
            value={p.special ? '是' : '否'}
            onPick={(x) => edit({ special: x === '是' })}
          />
          {p.special || (p.age > 0 && p.age < 18) ? (
            <Hint style={{ color: C.red }}>{warnings.special}</Hint>
          ) : (
            <Hint style={{ color: C.red }}>如有胸痛、气促、晕厥，请立即停止运动并联系当地急救服务。</Hint>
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
            {...input}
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
        {step > 0 && <Button variant="soft" label="上一步" onPress={back} />}
        <Button
          style={!stacked && { flex: 1 }}
          label={step < 4 ? '下一步' : adding ? '完成家人建档' : creating ? '生成我的计划' : '保存档案'}
          disabled={needsSave}
          onPress={() => next()}
        />
      </View>
      {adding && (
        <View style={{ alignItems: 'center' }}>
          <Link label="取消" onPress={leave} />
        </View>
      )}
    </>
  );
}

function TrainingConditions({ profile: p, edit }: Pick<Props, 'edit'> & { profile: Profile }) {
  const [expanded, setExpanded] = React.useState(false);
  return (
    <>
      <View style={s.group}>
        <Text style={s.label}>每周天数</Text>
        <Choices compact values={[1, 2, 3, 4, 5, 6]} value={p.days} onPick={(days) => edit({ days })} />
      </View>
      <View style={s.group}>
        <Text style={s.label}>每次时长（分钟）</Text>
        <Choices
          compact
          values={[15, 25, 35, 45, 60]}
          value={p.minutes}
          onPick={(minutes) => edit({ minutes })}
        />
      </View>
      <View style={s.group}>
        <Text style={s.label}>可用器械</Text>
        <Choices
          compact
          values={['徒手', '哑铃', '健身房'] as const}
          labels={{ 健身房: '健身房器械' }}
          value={p.equipment}
          onPick={(equipment) => edit({ equipment })}
        />
      </View>
      <View style={s.group}>
        <Text style={s.label}>训练经验</Text>
        <Choices
          compact
          values={['初学', '进阶'] as const}
          value={p.experience}
          onPick={(experience) => edit({ experience })}
        />
      </View>
      <Tap
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={[row, { gap: 6, minHeight: 44 }]}
      >
        <Text style={[s.label, { flexShrink: 1, color: C.blue }]}>
          {p.venue && !expanded ? '更多设置 · ' + p.venue : '更多设置'}
        </Text>
        <ChevronDown
          size={18}
          color={C.blue}
          style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
        />
      </Tap>
      {expanded && (
        <View style={s.group}>
          <Text style={s.label}>训练场地（选填）</Text>
          <Hint>场地只做记录。</Hint>
          <Choices
            compact
            values={['居家', '户外', '健身房', '不固定', ''] as const}
            labels={{ '': '不填写' }}
            value={p.venue ?? ''}
            onPick={(venue) => edit({ venue: venue || undefined })}
          />
        </View>
      )}
    </>
  );
}

const s = StyleSheet.create({
  group: { gap: 6 },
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
