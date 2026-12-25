import React, { useContext, useEffect, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { shadows } from '../../theme/shadows';
import { DURATION, EASE_IN_OUT_R, triggerHaptic } from '../../theme/motion';
import { Motion } from '../Motion';
import { Tap } from '../../ui';

type LayoutBox = { x: number; width: number };

function AnimatedPill({
  layouts,
  valueKey,
}: {
  layouts: Record<string, LayoutBox>;
  valueKey: string;
}) {
  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);

  useEffect(() => {
    const box = layouts[valueKey];
    if (!box) return;
    if (pillW.value === 0) {
      pillX.value = box.x;
      pillW.value = box.width;
    } else {
      pillX.value = withTiming(box.x, { duration: DURATION.base, easing: EASE_IN_OUT_R });
      pillW.value = withTiming(box.width, { duration: DURATION.base, easing: EASE_IN_OUT_R });
    }
  }, [valueKey, layouts, pillX, pillW]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
    width: pillW.value,
  }));

  return <Animated.View pointerEvents="none" style={[s.pill, pillStyle]} />;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  labels,
  style,
  compact = false,
}: {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  labels?: Partial<Record<T, string>>;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}) {
  const { reduced } = useContext(Motion);
  const [layouts, setLayouts] = useState<Record<string, LayoutBox>>({});
  const valueKey = String(value);
  const ready = !reduced && Boolean(layouts[valueKey]);

  const onItemLayout = (key: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const old = prev[key];
      if (old && Math.abs(old.x - x) < 0.5 && Math.abs(old.width - width) < 0.5) return prev;
      return { ...prev, [key]: { x, width } };
    });
  };

  return (
    <View style={[s.track, style]}>
      {ready && <AnimatedPill layouts={layouts} valueKey={valueKey} />}
      {options.map((opt) => {
        const key = String(opt);
        const active = opt === value;
        return (
          <View key={key} onLayout={reduced ? undefined : onItemLayout(key)} style={{ flex: 1, minWidth: 44 }}>
            <Tap
              feedback="opacity"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (opt !== value) triggerHaptic('selection', reduced);
                onChange(opt);
              }}
              style={[
                s.item,
                compact && { minHeight: 38, paddingHorizontal: 6 },
                !ready && active && s.fallbackActive,
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  s.label,
                  compact && { fontSize: 14 },
                  active && s.activeLabel,
                ]}
              >
                {labels?.[opt] ?? String(opt)}
              </Text>
            </Tap>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 4,
    position: 'relative',
  },
  pill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    ...shadows.card,
  },
  fallbackActive: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
  },
  item: {
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.muted,
  },
  activeLabel: {
    color: colors.blue,
    fontWeight: '700',
  },
});
