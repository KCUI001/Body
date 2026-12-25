import React, { useContext, useEffect, useRef } from 'react';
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
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ArrowLeft } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, C, Card, fieldStyle, Hint, between, Link, radius, row, Tap, Title } from '../../ui';
import { Motion } from '../../components/Motion';
import { AnimatedProgressBar } from '../../components/ui/AnimatedProgressBar';
import { ChoiceChips } from '../../components/ui/ChoiceChips';
import { Collapsible } from '../../components/ui/Collapsible';
import { NumberStepper } from '../../components/ui/NumberStepper';
import { StatusBanner } from '../../components/ui/StatusBanner';
import { DURATION, EASE_OUT_R } from '../../theme/motion';
import { Avatar, avatarNames } from '../../components/Avatars';
import { avatarIds } from '../../types';
import type { Profile, Area } from '../../types';
import { normalizeDraft, type Draft, type TextField } from '../../store/defaults';
import { labels, range, TOTAL_WIZARD_STEPS, wizardSteps } from './reducer';
import ConsentBlock from './ConsentBlock';
import { diets, goals } from '../../utils/calculations';
import { areas } from '../../metrics/model';
import { warnings } from '../../utils/safety';
import { Brand } from '../../components/Brand';

const goalDescriptions: Record<Profile['goal'], string> = {
  lose: '循序制造温和热量缺口，保留肌肉线条',
  gain: '渐进负荷力量训练，充实肌肉与力量',
  maintain: '规律活动心肺与关节，保持充沛状态',
  endurance: '增强有氧心肺耐力与持续运动表现',
};

const dietDescriptions: Record<Profile['diet'], string> = {
  normal: '碳水、蛋白质与脂肪均衡搭配',
  'high-protein': '提高蛋白质占比，支持训练恢复',
  'low-carb': '适度控制精制碳水，平稳能量波动',
  vegetarian: '自动过滤食物库中的动物性食材',
};

const commonAllergens = ['牛奶', '花生', '海鲜', '鸡蛋', '坚果', '麸质'] as const;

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
  jumpTo?: (step: number) => void;
  saveDirect?: () => void;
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

function StepTransition({ step, children }: { step: number; children: React.ReactNode }) {
  const { reduced } = useContext(Motion);
  const prev = useRef(step);
  const tx = useSharedValue(0);
  const alpha = useSharedValue(1);

  useEffect(() => {
    if (prev.current === step) return;
    const dir = step > prev.current ? 1 : -1;
    prev.current = step;
    if (reduced) {
      tx.value = 0;
      alpha.value = 1;
      return;
    }
    tx.value = dir * 20;
    alpha.value = 0.35;
    tx.value = withTiming(0, { duration: DURATION.base, easing: EASE_OUT_R });
    alpha.value = withTiming(1, { duration: DURATION.base, easing: EASE_OUT_R });
  }, [step, reduced, tx, alpha]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: alpha.value,
    transform: [{ translateX: tx.value }],
  }));

  return <Animated.View style={[{ gap: 14 }, animStyle]}>{children}</Animated.View>;
}

export default function SetupSteps(props: Props) {
  const { draft: rawDraft, adding, creating, legacy, needsSave, leave, agree, preview, next, jumpTo } = props;
  const draft = rawDraft ? normalizeDraft(rawDraft) : null;
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  const pane = React.useRef<ScrollView>(null);

  const step = draft?.step ?? 0;
  const currentMeta = wizardSteps[step] ?? wizardSteps[0];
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
          contentContainerStyle={{ padding: stacked ? 12 : 18, alignItems: 'center' }}
        >
          <View style={{ width: '100%', maxWidth: 580, gap: 14 }}>
            <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
              <Tap onPress={leave} style={{ ...row, minHeight: 44, gap: 5 }}>
                <ArrowLeft size={20} color={C.ink} />
                <Text style={{ fontSize: 16, color: C.ink }}>返回</Text>
              </Tap>
              <Brand size={28} />
            </View>

            <Card style={[stacked && { padding: 14 }, { gap: 14 }]}>
              {draft && (
                <>
                  <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
                    <Text style={[s.label, { color: C.blue }]}>
                      {adding ? '家人档案' : currentMeta.label}　{step + 1} / {TOTAL_WIZARD_STEPS}
                    </Text>
                    {!needsSave && step > 0 && (
                      <Link label="跳过这一步" onPress={() => next(true)} />
                    )}
                  </View>
                  <View
                    accessibilityRole="progressbar"
                    accessibilityLabel="建档进度"
                    aria-valuemin={0}
                    aria-valuemax={TOTAL_WIZARD_STEPS}
                    aria-valuenow={step + 1}
                    accessibilityValue={{ min: 0, max: TOTAL_WIZARD_STEPS, now: step + 1 }}
                  >
                    <AnimatedProgressBar
                      height={6}
                      fraction={(step + 1) / TOTAL_WIZARD_STEPS}
                      color={C.blue}
                      trackColor={C.line}
                    />
                  </View>
                  {!creating && jumpTo && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={{ gap: 6 }}
                    >
                      {wizardSteps.map((item, idx) => {
                        const active = idx === step;
                        return (
                          <Tap
                            key={item.label}
                            haptic="selection"
                            accessibilityState={{ selected: active }}
                            onPress={() => jumpTo(idx)}
                            style={[s.stepTab, active && s.stepTabActive]}
                          >
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: active ? '700' : '500',
                                color: active ? C.blue : C.muted,
                              }}
                            >
                              {item.label}
                            </Text>
                          </Tap>
                        );
                      })}
                    </ScrollView>
                  )}
                </>
              )}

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
                <StepTransition step={step}>
                  <Form {...props} draft={draft} stacked={stacked} autoFocus={focusName.current} />
                </StepTransition>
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
  saveDirect,
  flushDraft,
  preview,
  stacked,
  autoFocus,
}: Props & { draft: Draft; stacked: boolean; autoFocus: boolean }) {
  const { profile: p, step, numbers } = draft;
  const allergy = draft.allergyText ?? p.allergies.join('、');
  const input = preview ? privateInput : {};
  const meta = wizardSteps[step] ?? wizardSteps[0];

  function toggleQuickAllergen(word: string) {
    const currentList = allergy
      .split(/[、,，；;\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    const nextList = currentList.includes(word)
      ? currentList.filter((item) => item !== word)
      : [...currentList, word];
    text('allergies', nextList.join('、'));
  }

  return (
    <>
      <Title style={{ fontSize: 22, lineHeight: 30 }}>{meta.title}</Title>
      {unsaved && retry && (
        <StatusBanner
          tone="danger"
          role="alert"
          text={
            adding
              ? '草稿未保存。如果其他窗口也在添加家人，请先核对那里的草稿。检查本机空间后重试，保存成功才能继续。'
              : '草稿未写入，请检查本机存储空间。'
          }
          action={<Link label="重试保存草稿" onPress={retry} />}
        />
      )}

      {step === 0 && (
        <>
          <View style={s.group}>
            <Text style={s.label}>称呼（选填）</Text>
            <TextInput
              {...input}
              style={fieldStyle}
              value={p.name}
              maxLength={16}
              accessibilityLabel="称呼"
              autoFocus={autoFocus}
              placeholder="怎么称呼你？"
              placeholderTextColor={C.muted}
              onChangeText={(name) => text('name', name)}
              onBlur={flushDraft}
            />
          </View>
          <View style={s.group}>
            <Text style={s.label}>选择头像</Text>
            <View style={[row, { flexWrap: 'wrap', gap: 8 }]}>
              {avatarIds.map((id) => {
                const selected = p.avatarId === id;
                return (
                  <Tap
                    key={id}
                    haptic="selection"
                    accessibilityLabel={'头像，' + avatarNames[id]}
                    accessibilityState={{ selected }}
                    onPress={() => edit({ avatarId: selected ? undefined : id })}
                    style={[s.avatarChip, selected && { borderColor: C.blue, backgroundColor: C.pale }]}
                  >
                    <Avatar id={id} size={40} />
                  </Tap>
                );
              })}
            </View>
          </View>
          <View style={s.group}>
            <Text style={s.label}>生理性别</Text>
            <ChoiceChips
              values={['male', 'female'] as const}
              labels={{ male: '男', female: '女' }}
              value={p.gender}
              onPick={(gender) => edit({ gender })}
            />
          </View>
        </>
      )}

      {step === 1 && (
        <>
          <NumberStepper
            label={labels.age}
            value={numbers.age}
            onChange={(v) => text('age', v)}
            unit={range.age[2]}
            min={range.age[0]}
            max={range.age[1]}
            step={1}
            defaultSeed={28}
            onBlur={flushDraft}
            inputProps={input}
          />
          <NumberStepper
            label={labels.height}
            value={numbers.height}
            onChange={(v) => text('height', v)}
            unit={range.height[2]}
            min={range.height[0]}
            max={range.height[1]}
            step={1}
            defaultSeed={168}
            onBlur={flushDraft}
            inputProps={input}
          />
          <NumberStepper
            label={labels.weight}
            value={numbers.weight}
            onChange={(v) => text('weight', v)}
            unit={range.weight[2]}
            min={range.weight[0]}
            max={range.weight[1]}
            step={0.5}
            decimals={1}
            defaultSeed={60}
            quickSteps={[-1, 1]}
            onBlur={flushDraft}
            inputProps={input}
          />
          {(!p.gender || !numbers.age || !numbers.height || !numbers.weight) && (
            <Hint>暂缺项可留空，稍后补齐即可估算每日热量。</Hint>
          )}
        </>
      )}

      {step === 2 && (
        <ChoiceChips
          cards
          values={Object.keys(goals) as Profile['goal'][]}
          labels={goals}
          descriptions={goalDescriptions}
          value={p.goal}
          onPick={(goal) => edit({ goal })}
        />
      )}

      {step === 3 && <ScheduleConditions profile={p} edit={edit} />}

      {step === 4 && <EquipmentConditions profile={p} edit={edit} />}

      {step === 5 && (
        <>
          <View style={s.group}>
            <Text style={s.label}>避开不适部位（可多选，无则留空）</Text>
            <ChoiceChips values={areas} value={p.restrictions} onPick={restrict} />
          </View>
          <View style={s.group}>
            <Text style={s.label}>是否处于孕产期、哺乳期，或患有严重慢性病、进食障碍？</Text>
            <ChoiceChips
              values={['否', '是'] as const}
              value={p.special ? '是' : '否'}
              onPick={(x) => edit({ special: x === '是' })}
            />
          </View>
          {p.special || (p.age > 0 && p.age < 18) ? (
            <StatusBanner tone="danger" text={warnings.special} />
          ) : (
            <StatusBanner
              tone="warning"
              text="如有胸痛、气促、晕厥，请立即停止运动并联系当地急救服务。"
            />
          )}
        </>
      )}

      {step === 6 && (
        <>
          <ChoiceChips
            cards
            values={Object.keys(diets) as Profile['diet'][]}
            labels={diets}
            descriptions={dietDescriptions}
            value={p.diet}
            onPick={(diet) => edit({ diet })}
          />
          <View style={s.group}>
            <Text style={s.label}>过敏和忌口（选填）</Text>
            <ChoiceChips
              compact
              values={commonAllergens}
              value={p.allergies}
              onPick={toggleQuickAllergen}
            />
            <TextInput
              {...input}
              style={fieldStyle}
              accessibilityLabel="过敏和忌口"
              value={allergy}
              maxLength={120}
              placeholder="其他忌口用顿号分隔，如芒果、香菜"
              placeholderTextColor={C.muted}
              onChangeText={(x) => text('allergies', x)}
              onBlur={flushDraft}
            />
          </View>
        </>
      )}

      {!!error && <StatusBanner tone="danger" role="alert" text={error} />}

      <View style={[!stacked && row, { gap: 10, marginTop: 4 }]}>
        {step > 0 && <Button variant="soft" label="上一步" onPress={back} />}
        <Button
          style={!stacked && { flex: 1 }}
          label={
            step < TOTAL_WIZARD_STEPS - 1
              ? '下一步'
              : adding
                ? '完成家人建档'
                : creating
                  ? '生成我的计划'
                  : '保存档案'
          }
          disabled={needsSave}
          onPress={() => next()}
        />
      </View>

      {!creating && saveDirect && step < TOTAL_WIZARD_STEPS - 1 && (
        <Button variant="ghost" size="sm" label="直接保存当前修改" disabled={needsSave} onPress={saveDirect} />
      )}

      {adding && (
        <View style={{ alignItems: 'center' }}>
          <Link label="取消" onPress={leave} />
        </View>
      )}
    </>
  );
}

function ScheduleConditions({ profile: p, edit }: Pick<Props, 'edit'> & { profile: Profile }) {
  const [expanded, setExpanded] = React.useState(false);
  return (
    <>
      <View style={s.group}>
        <Text style={s.label}>每周天数</Text>
        <ChoiceChips compact values={[1, 2, 3, 4, 5, 6] as const} value={p.days} onPick={(days) => edit({ days })} />
      </View>
      <View style={s.group}>
        <Text style={s.label}>每次时长（分钟）</Text>
        <ChoiceChips
          compact
          values={[15, 25, 35, 45, 60] as const}
          value={p.minutes}
          onPick={(minutes) => edit({ minutes })}
        />
      </View>
      <Collapsible
        label={p.venue && !expanded ? '更多设置 · ' + p.venue : '更多设置'}
        accent
        open={expanded}
        onToggle={() => setExpanded(!expanded)}
      >
        <View style={s.group}>
          <Text style={s.label}>训练场地（选填）</Text>
          <ChoiceChips
            compact
            values={['居家', '户外', '健身房', '不固定', ''] as const}
            labels={{ '': '不填写' }}
            value={p.venue ?? ''}
            onPick={(venue) => edit({ venue: venue || undefined })}
          />
        </View>
      </Collapsible>
    </>
  );
}

function EquipmentConditions({ profile: p, edit }: Pick<Props, 'edit'> & { profile: Profile }) {
  return (
    <>
      <View style={s.group}>
        <Text style={s.label}>可用器械</Text>
        <ChoiceChips
          values={['徒手', '哑铃', '健身房'] as const}
          labels={{ 健身房: '健身房器械' }}
          value={p.equipment}
          onPick={(equipment) => edit({ equipment })}
        />
      </View>
      <View style={s.group}>
        <Text style={s.label}>训练经验</Text>
        <ChoiceChips
          cards
          values={['初学', '进阶'] as const}
          descriptions={{
            初学: '刚起步或久未运动，从稳定基础动作循序建立习惯',
            进阶: '熟悉力量动作要领，安排更高容量与复合训练',
          }}
          value={p.experience}
          onPick={(experience) => edit({ experience })}
        />
      </View>
    </>
  );
}

const s = StyleSheet.create({
  group: { gap: 8 },
  label: { fontSize: 16, fontWeight: '600', color: C.ink },
  avatarChip: {
    padding: 3,
    borderWidth: 2,
    borderRadius: radius.full,
    borderColor: 'transparent',
  },
  stepTab: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: radius.full,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTabActive: {
    backgroundColor: C.pale,
  },
});
