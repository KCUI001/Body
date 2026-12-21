import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { X } from 'lucide-react-native';
import { between, Button, Card, C, fieldStyle, figures, Hint, Link, row, Tap, Title } from '../ui';
import { Dialog, useDialog } from '../components/Dialog';
import { useBody } from '../store/body';
import type { Food } from './library';
import { conflict, customFood, LabelData, Meal, record, summary, validGrams, writeMeal } from './model';

export type Selection = { meal: Meal; item?: Food; index?: number; name?: string };
type Props = {
  date: string;
  selection: Selection;
  close: () => void;
  fromCoach?: boolean;
  saved?: () => void;
};

const fields = [
  ['kcal', '热量（千卡）'],
  ['protein', '蛋白质（克）'],
  ['carbs', '碳水（克）'],
  ['fat', '脂肪（克）'],
] as const;

export function PortionSheet({ date, selection, close, saved, fromCoach }: Props) {
  const food = useBody((s) => s.food);
  const profile = useBody((s) => s.profile);
  const patch = useBody((s) => s.patch);
  // Keep the submit lock through the shorter exit. Back and cancel use the normal timing.
  const motion = useDialog(close, { submitDuration: 70 });
  const [showSource, setShowSource] = useState(false);
  const { meal, item, index } = selection;
  const [entries] = useState(() => food.log[date]?.[meal] ?? []);
  const [amount, setAmount] = useState(
    String(index !== undefined ? entries[index].grams : (item?.grams ?? 100)),
  );
  const [confirm, setConfirm] = useState<'replace' | 'delete'>();
  const [label, setLabel] = useState<LabelData>({
    name: selection.name ?? '',
    kcal: '',
    protein: '',
    carbs: '',
    fat: '',
  });
  const selected = item ?? customFood(label);
  const note = selected && conflict(selected, profile);
  const entry = selected && validGrams(amount) ? { food: selected, grams: Number(amount) } : null;
  const macros = entry && summary([entry]);

  function submit(mode: 'append' | 'replace' | number) {
    if (!entry) return;
    motion.submit(() => patch({ food: record(food, date, meal, entry, mode) }), saved);
  }
  function remove() {
    motion.submit(() =>
      patch({
        food: writeMeal(
          food,
          date,
          meal,
          entries.filter((_, i) => i !== index),
        ),
      }),
    );
  }
  function choose(value: string) {
    setConfirm(undefined);
    setAmount(value.replace(',', '.'));
  }

  return (
    <Dialog motion={motion}>
      <View style={{ width: '100%', maxWidth: 480, maxHeight: '100%' }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: 'white', borderRadius: 20 }}
        >
          <Card>
            <View style={between}>
              <Title style={{ flex: 1 }}>{item?.name ?? '新建食物'}</Title>
              <Tap onPress={motion.close} accessibilityLabel="关闭" style={s.close}>
                <X size={21} color={C.ink} />
              </Tap>
            </View>
            {fromCoach && (
              <Hint>
                {date} · {meal}
              </Hint>
            )}
            {!item && (
              <>
                <TextInput
                  style={fieldStyle}
                  placeholder="食物名称"
                  placeholderTextColor={C.muted}
                  accessibilityLabel="食物名称"
                  value={label.name}
                  maxLength={36}
                  onChangeText={(name) => setLabel({ ...label, name })}
                />
                <Hint>按包装标签填写每 100 克的营养值。</Hint>
                <View style={[row, { flexWrap: 'wrap', gap: 12 }]}>
                  {fields.map(([field, text]) => (
                    <View key={field} style={{ flexBasis: '46%', flexGrow: 1, gap: 5 }}>
                      <Text style={s.text}>{text}</Text>
                      <TextInput
                        style={fieldStyle}
                        accessibilityLabel={text}
                        value={label[field]}
                        onChangeText={(v) => {
                          setConfirm(undefined);
                          setLabel({ ...label, [field]: v.replace(',', '.') });
                        }}
                        keyboardType="decimal-pad"
                        maxLength={6}
                      />
                    </View>
                  ))}
                </View>
                {Object.values(label).every(Boolean) && !selected && (
                  <Text style={s.warning}>
                    请核对名称和数值。每 100 克最多 900 千卡，三项营养素合计不超过 100
                    克。数字最多保留两位小数。
                  </Text>
                )}
              </>
            )}
            {note && <Text style={s.warning}>{note}。这里仅记录已吃的食物。</Text>}
            {item && (
              <View style={{ gap: 8 }}>
                <Hint>
                  1 {item.unit}约 {item.grams} 克（可食部分）
                </Hint>
                <View style={[row, { gap: 8 }]}>
                  {[0.5, 1, 2].map((m) => {
                    const active = Number(amount) === m * item.grams;
                    return (
                      <Tap
                        key={m}
                        style={[s.choice, active && { backgroundColor: C.pale }]}
                        accessibilityState={{ selected: active }}
                        onPress={() => choose(String(m * item.grams))}
                      >
                        <Text style={[s.text, active && { color: C.blue, fontWeight: '700' }]}>
                          {m === 0.5 ? '半' : m}
                          {item.unit}
                        </Text>
                      </Tap>
                    );
                  })}
                </View>
              </View>
            )}
            <View style={[row, { gap: 14 }]}>
              <Text style={[s.text, { flexShrink: 0 }]}>实际份量</Text>
              <TextInput
                style={[fieldStyle, { flex: 1, minWidth: 0, textAlign: 'right' }]}
                accessibilityLabel="实际份量（克）"
                value={amount}
                keyboardType="decimal-pad"
                onChangeText={choose}
                selectTextOnFocus
                maxLength={7}
              />
              <Text style={s.text}>克</Text>
            </View>
            {!validGrams(amount) && (
              <Text style={s.warning}>份量应大于 0 克，不超过 5000 克，最多保留两位小数。</Text>
            )}
            {macros && (
              <View style={{ gap: 4 }}>
                <Text style={s.text}>
                  这份约 <Text style={[figures, { fontSize: 24 }]}>{macros.kcal}</Text> 千卡
                </Text>
                <View style={[row, { flexWrap: 'wrap', columnGap: 10 }]}>
                  <Hint>蛋白质 {macros.protein} 克</Hint>
                  <Hint>碳水 {macros.carbs} 克</Hint>
                  <Hint>脂肪 {macros.fat} 克</Hint>
                </View>
              </View>
            )}
            {item && !item.id.startsWith('custom:') && (
              <View>
                <Tap
                  onPress={() => setShowSource(!showSource)}
                  accessibilityState={{ expanded: showSource }}
                  style={{ minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }}
                >
                  <Text style={{ color: C.blue, fontSize: 15 }}>
                    {showSource ? '收起来源' : '营养数据来源'}
                  </Text>
                </Tap>
                {showSource && <Hint>USDA SR Legacy 2018，编号 {item.id}</Hint>}
              </View>
            )}
            {confirm ? (
              <>
                <Text style={s.text}>
                  {confirm === 'replace'
                    ? '替换后，这餐原来的 ' + entries.length + ' 条记录会被移除。'
                    : '从' + meal + '删除这条记录？'}
                </Text>
                <Button
                  variant="danger"
                  label={confirm === 'replace' ? '确认替换' : '确认删除'}
                  onPress={confirm === 'replace' ? () => submit('replace') : remove}
                />
                <Link label="取消" onPress={() => setConfirm(undefined)} />
              </>
            ) : index !== undefined ? (
              <>
                <Button label="保存份量" disabled={!entry} onPress={() => submit(index)} />
                <Tap
                  style={{ minHeight: 36, alignItems: 'center', justifyContent: 'center' }}
                  onPress={() => setConfirm('delete')}
                >
                  <Text style={s.warning}>删除这条记录</Text>
                </Tap>
              </>
            ) : entries.length ? (
              <>
                <Hint>
                  {meal}已有 {entries.length} 项
                </Hint>
                <Button label={'追加到' + meal} disabled={!entry} onPress={() => submit('append')} />
                <Button
                  variant="soft"
                  label="替换整餐"
                  disabled={!entry}
                  onPress={() => setConfirm('replace')}
                />
              </>
            ) : (
              <Button label={'记入' + meal} disabled={!entry} onPress={() => submit('append')} />
            )}
          </Card>
        </ScrollView>
      </View>
    </Dialog>
  );
}

const s = StyleSheet.create({
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  choice: {
    flex: 1,
    backgroundColor: C.bg,
    minHeight: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: { fontSize: 16, color: C.ink },
  warning: { fontSize: 15, color: C.red, lineHeight: 23 },
});
