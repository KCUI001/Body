import React, { useContext } from 'react';
import { StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { triggerHaptic } from '../../theme/motion';
import { Motion } from '../Motion';
import { FigureStyle, Tap, between, row } from '../../ui';

export function NumberStepper({
  label,
  value,
  onChange,
  unit,
  step = 1,
  min = 0,
  max = 999,
  decimals = 0,
  defaultSeed,
  placeholder = '—',
  quickSteps,
  onBlur,
  inputProps,
  style,
}: {
  label: string;
  value: string;
  onChange: (raw: string) => void;
  unit: string;
  step?: number;
  min?: number;
  max?: number;
  decimals?: number;
  defaultSeed?: number;
  placeholder?: string;
  quickSteps?: readonly number[];
  onBlur?: () => void;
  inputProps?: Partial<React.ComponentProps<typeof TextInput>>;
  style?: StyleProp<ViewStyle>;
}) {
  const { reduced } = useContext(Motion);
  const figures = React.useContext(FigureStyle);

  function nudge(delta: number) {
    triggerHaptic('selection', reduced);
    const parsed = Number(value.replace(',', '.'));
    const current = value.trim() !== '' && Number.isFinite(parsed) ? parsed : (defaultSeed ?? min);
    const next = Math.min(max, Math.max(min, Number((current + delta).toFixed(decimals))));
    onChange(decimals > 0 ? String(Number(next.toFixed(decimals))) : String(Math.round(next)));
  }

  return (
    <View style={[s.box, style]}>
      <View style={[between, { gap: 8, flexWrap: 'wrap' }]}>
        <Text style={s.label}>{label}</Text>
        {quickSteps && (
          <View style={[row, { gap: 6 }]}>
            {quickSteps.map((delta) => (
              <Tap
                key={delta}
                feedback="scale"
                accessibilityLabel={`${label}${delta > 0 ? '加' : '减'}${Math.abs(delta)}${unit}`}
                onPress={() => nudge(delta)}
                style={s.quickPill}
              >
                <Text style={s.quickText}>
                  {delta > 0 ? `+${delta}` : String(delta)}
                </Text>
              </Tap>
            ))}
          </View>
        )}
      </View>
      <View style={s.controlRow}>
        <Tap
          accessibilityLabel={`减少${label}`}
          onPress={() => nudge(-step)}
          style={s.stepBtn}
        >
          <Minus size={19} color={colors.blue} strokeWidth={2.5} />
        </Tap>
        <View style={s.inputWrap}>
          <TextInput
            {...inputProps}
            accessibilityLabel={label}
            value={value}
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
            maxLength={decimals > 0 ? 6 : 4}
            selectTextOnFocus
            onChangeText={(raw) => onChange(raw.replace(',', '.'))}
            onBlur={onBlur}
            style={[figures, s.input]}
          />
          <Text style={s.unit}>{unit}</Text>
        </View>
        <Tap
          accessibilityLabel={`增加${label}`}
          onPress={() => nudge(step)}
          style={s.stepBtn}
        >
          <Plus size={19} color={colors.blue} strokeWidth={2.5} />
        </Tap>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 12,
    gap: 8,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  controlRow: {
    ...row,
    justifyContent: 'space-between',
    gap: 10,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  inputWrap: {
    ...row,
    flex: 1,
    justifyContent: 'center',
    gap: 6,
  },
  input: {
    minWidth: 68,
    minHeight: 44,
    fontSize: 24,
    fontWeight: '800',
    color: colors.ink,
    textAlign: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  unit: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.muted,
  },
  quickPill: {
    minHeight: 32,
    minWidth: 44,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  quickText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.blue,
  },
});
