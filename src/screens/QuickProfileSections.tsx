import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronRight, X } from 'lucide-react-native';
import { Dialog, useDialog } from '../components/Dialog';
import { ChoiceChips } from '../components/ui/ChoiceChips';
import { NumberStepper } from '../components/ui/NumberStepper';
import { StatusBanner } from '../components/ui/StatusBanner';
import { areas } from '../metrics/model';
import { TabActive } from '../navigation/TabHost';
import { useBody } from '../store/body';
import type { Area, Profile } from '../types';
import { completeness, diets, goals } from '../utils/calculations';
import { warnings } from '../utils/safety';
import { between, Button, C, Card, fieldStyle, Hint, radius, row, Tap, Title } from '../ui';
import { labels, range, validateNumbers } from './onboarding/reducer';

type SectionId = 'body' | 'goal' | 'schedule' | 'health' | 'diet';

const commonAllergens = ['牛奶', '花生', '海鲜', '鸡蛋', '坚果', '麸质'] as const;

export function QuickProfileSections() {
  const active = React.useContext(TabActive);
  const p = useBody((s) => s.profile);
  const ready = useBody((s) => s.ready && !s.demo && !s.paused && !s.switching && !s.failed && !s.unsaved);
  const [section, setSection] = useState<SectionId | null>(null);
  const progress = completeness(p);

  React.useLayoutEffect(() => {
    if (!ready || !active) setSection(null);
  }, [ready, active]);

  const genderText = p.gender === 'male' ? '男' : p.gender === 'female' ? '女' : '性别待补';
  const bodySummary = [
    genderText,
    p.age ? `${p.age} 岁` : null,
    p.height ? `${p.height} cm` : null,
    p.weight ? `${p.weight} kg` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const rows: { id: SectionId; title: string; summary: string }[] = [
    {
      id: 'body',
      title: '身体指标',
      summary: bodySummary + (progress < 100 ? `（完整度 ${progress}%）` : ''),
    },
    {
      id: 'goal',
      title: '运动目标',
      summary: goals[p.goal],
    },
    {
      id: 'schedule',
      title: '训练安排',
      summary: `每周 ${p.days} 天 · 每次 ${p.minutes} 分钟 · ${p.equipment} · ${p.experience}`,
    },
    {
      id: 'health',
      title: '健康保护',
      summary: p.restrictions.length
        ? `受限部位　${p.restrictions.join('、')}`
        : p.special
          ? '已标记特殊健康状态'
          : '无受限部位',
    },
    {
      id: 'diet',
      title: '饮食与忌口',
      summary:
        `${diets[p.diet]}饮食` +
        (p.allergies.length ? ` · 过敏和忌口　${p.allergies.join('、')}` : ''),
    },
  ];

  return (
    <View style={{ gap: 2, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6 }}>
      {rows.map((item, idx) => (
        <Tap
          key={item.id}
          haptic="selection"
          disabled={!ready || !active}
          accessibilityLabel={`快改${item.title}，当前${item.summary}`}
          onPress={() => setSection(item.id)}
          style={[between, s.rowItem, idx > 0 && s.divider]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={s.rowTitle}>{item.title}</Text>
            <Text style={s.rowValue}>{item.summary}</Text>
          </View>
          <ChevronRight size={17} color={C.muted} />
        </Tap>
      ))}
      {section && ready && active && (
        <SectionSheet section={section} close={() => setSection(null)} />
      )}
    </View>
  );
}

function SectionSheet({ section, close }: { section: SectionId; close: () => void }) {
  const motion = useDialog(close, { submitDuration: 120 });
  const [{ activeId, sessionKey, profile: initialProfile, metrics }] = useState(() => useBody.getState());
  const [draftP, setDraftP] = useState<Profile>(() => ({ ...initialProfile }));
  const [numbers, setNumbers] = useState(() => ({
    age: String(initialProfile.age || ''),
    height: String(initialProfile.height || ''),
    weight: String(initialProfile.weight || ''),
  }));
  const [allergyText, setAllergyText] = useState(() => initialProfile.allergies.join('、'));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const edit = (delta: Partial<Profile>) => {
    setError('');
    setDraftP((prev) => ({ ...prev, ...delta }));
  };

  function toggleRestriction(area: Area) {
    setError('');
    if (
      metrics.recovery[area] &&
      metrics.recovery[area]?.phase !== '已恢复' &&
      initialProfile.restrictions.includes(area)
    ) {
      setError('请在「身体」里更新' + area + '部的恢复情况，再解除限制。');
      return;
    }
    const list = draftP.restrictions;
    edit({ restrictions: list.includes(area) ? list.filter((x) => x !== area) : [...list, area] });
  }

  function updateAllergies(raw: string) {
    setError('');
    setAllergyText(raw);
    edit({ allergies: raw.split(/[、,，；;\s]+/).filter(Boolean) });
  }

  function toggleQuickAllergen(word: string) {
    const list = allergyText
      .split(/[、,，；;\s]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const next = list.includes(word) ? list.filter((x) => x !== word) : [...list, word];
    updateAllergies(next.join('、'));
  }

  async function save() {
    if (saving) return;
    const current = useBody.getState();
    if (
      current.switching ||
      current.demo ||
      current.paused ||
      current.unsaved ||
      current.activeId !== activeId ||
      current.sessionKey !== sessionKey
    ) {
      setError('档案状态已变更，请关闭后重新核对。');
      return;
    }
    let nextP = { ...draftP };
    if (section === 'body') {
      const checked = validateNumbers(numbers, nextP);
      if ('error' in checked) {
        setError(checked.error);
        return;
      }
      nextP = checked.profile;
    }
    const clearedDomain =
      section === 'goal' ? 1 : section === 'schedule' ? 2 : section === 'health' ? 3 : section === 'diet' ? 4 : 0;
    if (clearedDomain > 0) {
      nextP = { ...nextP, skipped: nextP.skipped.filter((i) => i !== clearedDomain) };
    }
    setSaving(true);
    const ok = await current.activate(nextP);
    setSaving(false);
    if (!ok) {
      setError('保存未完成，请检查存储空间后重试。');
      return;
    }
    motion.close();
  }

  const sheetTitles: Record<SectionId, string> = {
    body: '修改身体指标',
    goal: '修改运动目标',
    schedule: '修改训练安排',
    health: '修改健康保护',
    diet: '修改饮食与忌口',
  };

  return (
    <Dialog motion={motion} sheet>
      <View style={{ width: '100%', maxWidth: 460, maxHeight: '94%' }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: C.surface, borderRadius: radius.lg }}
        >
          <Card>
            <View style={between}>
              <Title style={{ flex: 1 }}>{sheetTitles[section]}</Title>
              <Tap accessibilityLabel="关闭" onPress={motion.close} style={s.close}>
                <X size={21} color={C.ink} />
              </Tap>
            </View>

            {section === 'body' && (
              <>
                <View style={s.group}>
                  <Text style={s.label}>生理性别</Text>
                  <ChoiceChips
                    values={['male', 'female'] as const}
                    labels={{ male: '男', female: '女' }}
                    value={draftP.gender}
                    onPick={(gender) => edit({ gender })}
                  />
                </View>
                <NumberStepper
                  label={labels.age}
                  value={numbers.age}
                  onChange={(age) => {
                    setError('');
                    setNumbers((prev) => ({ ...prev, age }));
                  }}
                  unit={range.age[2]}
                  min={range.age[0]}
                  max={range.age[1]}
                  defaultSeed={28}
                />
                <NumberStepper
                  label={labels.height}
                  value={numbers.height}
                  onChange={(height) => {
                    setError('');
                    setNumbers((prev) => ({ ...prev, height }));
                  }}
                  unit={range.height[2]}
                  min={range.height[0]}
                  max={range.height[1]}
                  decimals={1}
                  defaultSeed={168}
                />
                <NumberStepper
                  label={labels.weight}
                  value={numbers.weight}
                  onChange={(weight) => {
                    setError('');
                    setNumbers((prev) => ({ ...prev, weight }));
                  }}
                  unit={range.weight[2]}
                  min={range.weight[0]}
                  max={range.weight[1]}
                  step={0.5}
                  decimals={1}
                  defaultSeed={60}
                  quickSteps={[-1, 1]}
                />
              </>
            )}

            {section === 'goal' && (
              <ChoiceChips
                cards
                values={Object.keys(goals) as Profile['goal'][]}
                labels={goals}
                value={draftP.goal}
                onPick={(goal) => edit({ goal })}
              />
            )}

            {section === 'schedule' && (
              <>
                <View style={s.group}>
                  <Text style={s.label}>每周天数</Text>
                  <ChoiceChips
                    compact
                    values={[1, 2, 3, 4, 5, 6] as const}
                    value={draftP.days}
                    onPick={(days) => edit({ days })}
                  />
                </View>
                <View style={s.group}>
                  <Text style={s.label}>每次时长（分钟）</Text>
                  <ChoiceChips
                    compact
                    values={[15, 25, 35, 45, 60] as const}
                    value={draftP.minutes}
                    onPick={(minutes) => edit({ minutes })}
                  />
                </View>
                <View style={s.group}>
                  <Text style={s.label}>可用器械</Text>
                  <ChoiceChips
                    compact
                    values={['徒手', '哑铃', '健身房'] as const}
                    labels={{ 健身房: '健身房器械' }}
                    value={draftP.equipment}
                    onPick={(equipment) => edit({ equipment })}
                  />
                </View>
                <View style={s.group}>
                  <Text style={s.label}>训练经验</Text>
                  <ChoiceChips
                    compact
                    values={['初学', '进阶'] as const}
                    value={draftP.experience}
                    onPick={(experience) => edit({ experience })}
                  />
                </View>
                <View style={s.group}>
                  <Text style={s.label}>训练场地（选填）</Text>
                  <ChoiceChips
                    compact
                    values={['居家', '户外', '健身房', '不固定', ''] as const}
                    labels={{ '': '不填写' }}
                    value={draftP.venue ?? ''}
                    onPick={(venue) => edit({ venue: venue || undefined })}
                  />
                </View>
              </>
            )}

            {section === 'health' && (
              <>
                <View style={s.group}>
                  <Text style={s.label}>受限部位（可多选）</Text>
                  <ChoiceChips values={areas} value={draftP.restrictions} onPick={toggleRestriction} />
                </View>
                <View style={s.group}>
                  <Text style={s.label}>特殊健康情况（孕产期、慢性病或进食障碍）</Text>
                  <ChoiceChips
                    values={['否', '是'] as const}
                    value={draftP.special ? '是' : '否'}
                    onPick={(x) => edit({ special: x === '是' })}
                  />
                </View>
                {draftP.special && <StatusBanner tone="danger" text={warnings.special} />}
              </>
            )}

            {section === 'diet' && (
              <>
                <ChoiceChips
                  cards
                  values={Object.keys(diets) as Profile['diet'][]}
                  labels={diets}
                  value={draftP.diet}
                  onPick={(diet) => edit({ diet })}
                />
                <View style={s.group}>
                  <Text style={s.label}>过敏和忌口</Text>
                  <ChoiceChips
                    compact
                    values={commonAllergens}
                    value={draftP.allergies}
                    onPick={toggleQuickAllergen}
                  />
                  <TextInput
                    style={fieldStyle}
                    accessibilityLabel="过敏和忌口"
                    value={allergyText}
                    maxLength={120}
                    placeholder="用顿号分隔，如花生、牛奶"
                    placeholderTextColor={C.muted}
                    onChangeText={updateAllergies}
                  />
                </View>
              </>
            )}

            {!!error && <StatusBanner tone="danger" role="alert" text={error} />}
            <Button label="保存这项修改" disabled={saving} onPress={save} />
            <Button variant="soft" label="取消" disabled={saving} onPress={motion.close} />
          </Card>
        </ScrollView>
      </View>
    </Dialog>
  );
}

const s = StyleSheet.create({
  rowItem: {
    minHeight: 52,
    paddingVertical: 9,
    gap: 10,
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: C.ink,
  },
  rowValue: {
    fontSize: 13,
    lineHeight: 19,
    color: C.muted,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: {
    gap: 8,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: C.ink,
  },
});
