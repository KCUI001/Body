import React, { useContext, useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { DURATION, EASE_OUT_R } from '../../theme/motion';
import { Motion } from '../Motion';

export function AnimatedProgressBar({
  fraction,
  color = colors.blue,
  trackColor = colors.bg,
  height = 8,
  style,
}: {
  fraction: number;
  color?: string;
  trackColor?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { reduced } = useContext(Motion);
  const clamped = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  const progress = useSharedValue(clamped);

  useEffect(() => {
    if (reduced) {
      progress.value = clamped;
    } else {
      progress.value = withTiming(clamped, { duration: DURATION.base, easing: EASE_OUT_R });
    }
  }, [clamped, progress, reduced]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.value * 1000) / 10}%`,
  }));

  return (
    <View
      style={[
        {
          height,
          borderRadius: radius.xs,
          backgroundColor: trackColor,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          {
            height,
            borderRadius: radius.xs,
            backgroundColor: color,
          },
          fillStyle,
        ]}
      />
    </View>
  );
}
