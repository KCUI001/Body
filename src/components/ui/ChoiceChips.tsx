import React, { useContext } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Check } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { triggerHaptic } from '../../theme/motion';
import { Motion } from '../Motion';
import { Tap, row } from '../../ui';

export function ChoiceChips<T extends string | number>({
  values,
  value,
  onPick,
  labels,
  descriptions,
  compact = false,
  cards = false,
  showCheck = true,
  style,
}: {
  values: readonly T[];
  value?: T | readonly T[];
  onPick: (picked: T) => void;
  labels?: Partial<Record<T, string>>;
  descriptions?: Partial<Record<T, string>>;
  compact?: boolean;
  cards?: boolean;
  showCheck?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { reduced } = useContext(Motion);
  return (
    <View style={[cards ? s.cardStack : s.wrap, compact && { gap: 6 }, style]}>
      {values.map((item) => {
        const selected = Array.isArray(value) ? value.includes(item) : value === item;
        const title = labels?.[item] ?? String(item);
        const desc = descriptions?.[item];
        return (
          <Tap
            key={String(item)}
            accessibilityLabel={title}
            accessibilityState={{ selected }}
            onPress={() => {
              triggerHaptic('selection', reduced);
              onPick(item);
            }}
            style={[
              cards ? s.optionCard : s.chip,
              compact && !cards && { paddingHorizontal: 10, minHeight: 44 },
              selected && s.selected,
            ]}
          >
            {cards ? (
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.label, selected && s.selectedText]}>{title}</Text>
                {!!desc && <Text style={s.desc}>{desc}</Text>}
              </View>
            ) : (
              <Text style={[s.label, selected && s.selectedText]}>{title}</Text>
            )}
            {showCheck && selected && <Check color={colors.blue} size={cards ? 18 : 15} strokeWidth={2.6} />}
          </Tap>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    ...row,
    flexWrap: 'wrap',
    gap: 8,
  },
  cardStack: {
    gap: 10,
  },
  chip: {
    ...row,
    gap: 6,
    minHeight: 46,
    minWidth: 48,
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  optionCard: {
    ...row,
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 58,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  selected: {
    backgroundColor: colors.pale,
    borderColor: colors.blue,
  },
  label: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '500',
    color: colors.ink,
  },
  selectedText: {
    color: colors.blue,
    fontWeight: '700',
  },
  desc: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
});
