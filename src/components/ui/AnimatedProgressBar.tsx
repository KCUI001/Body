import React, { useContext, useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { DURATION, EASE_OUT_R } from '../../theme/motion';
import { Motion } from '../Motion';

function ReanimatedFill({
  clamped,
  color,
  height,
}: {
  clamped: number;
  color: string;
  height: number;
}) {
  const progress = useSharedValue(clamped);

  useEffect(() => {
    progress.value = withTiming(clamped, { duration: DURATION.base, easing: EASE_OUT_R });
  }, [clamped, progress]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.value * 1000) / 10}%`,
  }));

  return (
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
  );
}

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
      {reduced ? (
        <View
          style={{
            height,
            borderRadius: radius.xs,
            backgroundColor: color,
            width: `${Math.round(clamped * 1000) / 10}%`,
          }}
        />
      ) : (
        <ReanimatedFill clamped={clamped} color={color} height={height} />
      )}
    </View>
  );
}
