import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChevronDown, X } from 'lucide-react-native';
import { between, C, Card, Hint, row, Tap, Title } from '../ui';
import { dateLabel } from '../utils/date';
import type { ProfileReceipt } from './profileReceipt';

export default function ProfileReceiptCard({
  receipt: { edits, nutrition, plan },
  unsaved,
  close,
}: {
  receipt: ProfileReceipt;
  unsaved: boolean;
  close: () => void;
}) {
  const [expanded, expand] = useState(false);
  return (
    <Card style={{ paddingHorizontal: 12, paddingVertical: 4, gap: 2 }}>
      <View style={between}>
        <Tap
          style={[row, { flex: 1, gap: 6 }]}
          accessibilityLabel={expanded ? '收起详情' : '查看目标和课程详情'}
          accessibilityState={{ expanded }}
          onPress={() => expand(!expanded)}
        >
          <Title style={{ flexShrink: 1, fontSize: 16 }}>{unsaved ? '档案仅在本次生效' : '档案已更新'}</Title>
          <ChevronDown
            size={18}
            color={C.blue}
            style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
          />
        </Tap>
        <Tap accessibilityLabel="关闭档案回执" onPress={close} style={s.close}>
          <X size={19} color={C.muted} />
        </Tap>
      </View>
      <View accessibilityLiveRegion="polite" style={{ gap: 2, paddingBottom: 4 }}>
        {plan.notes.map((note) => (
          <Hint key={note} style={{ color: C.red }}>
            {note}
          </Hint>
        ))}
        <Hint style={s.summary}>{nutrition.summary}</Hint>
        <Hint style={s.summary}>{plan.summary}</Hint>
      </View>
      {expanded && (
        <View style={{ gap: 16, paddingBottom: 12 }}>
          {!!edits.length && <Hint>本次修改　{edits.join('，')}</Hint>}
          <View style={s.section}>
            <Title style={s.title}>营养目标</Title>
            <Hint>{nutrition.reason}</Hint>
            {nutrition.rows.map(({ title, values }) => (
              <View key={title} style={{ gap: 4 }}>
                <Text style={s.title}>{title}</Text>
                {values.map(({ name, value, changed }) => (
                  <View key={name} style={[between, { flexWrap: 'wrap', columnGap: 8 }]}>
                    <Hint>{name}</Hint>
                    <Hint style={changed ? s.strong : s.copy}>{value}</Hint>
                  </View>
                ))}
              </View>
            ))}
          </View>
          <View style={s.section}>
            <Title style={s.title}>训练安排</Title>
            {!!plan.reason && <Hint>{plan.reason}</Hint>}
            <Hint style={s.copy}>{plan.next}</Hint>
            {plan.changes.map(({ date, title, lines }) => (
              <View key={date} style={{ gap: 4 }}>
                <Hint style={s.strong}>{dateLabel(date)}</Hint>
                <Hint style={s.copy}>{title}</Hint>
                {lines.map((line) => (
                  <Hint key={line}>{line}</Hint>
                ))}
              </View>
            ))}
          </View>
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  section: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, gap: 10 },
  title: { fontSize: 16, color: C.ink, fontWeight: '700' },
  copy: { color: C.ink },
  summary: { color: C.ink, fontSize: 14, lineHeight: 19 },
  strong: { color: C.ink, fontWeight: '700' },
});
