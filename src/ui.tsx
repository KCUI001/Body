import React from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  PressableProps,
  StyleProp,
  Text,
  TextStyle,
  View,
  ViewStyle,
  Platform,
} from 'react-native';
import { ChevronRight, TriangleAlert } from 'lucide-react-native';
import { EASE_OUT, Motion, nativeDriver } from './components/Motion';
import { colors, monoFont, radius, shadows, spacing, typography } from './theme';
import { triggerHaptic, type HapticKind } from './theme/motion';

export const C = colors;
export { colors, spacing, radius, shadows, typography };
export const row: ViewStyle = { flexDirection: 'row', alignItems: 'center' };
export const between: ViewStyle = { ...row, justifyContent: 'space-between' };

// Brand and FoodScreen also read this live binding. Replace the style object
// once the font loads so native style diffing can still see the previous value.
export let figures: TextStyle = {
  color: C.ink,
  fontFamily: monoFont,
  fontVariant: ['tabular-nums'],
};
export const FigureStyle = React.createContext(figures);
export function enableManrope() {
  if (figures.fontFamily !== 'Manrope') figures = { ...figures, fontFamily: 'Manrope' };
  return figures;
}

export const fieldStyle: TextStyle = {
  minWidth: 0,
  paddingHorizontal: 14,
  paddingVertical: 11,
  minHeight: 48,
  backgroundColor: C.bg,
  borderRadius: radius.md,
  fontSize: 16,
  color: C.ink,
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.surface,
    borderRadius: radius.lg,
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: C.cardBorder,
  },
  elevated: {
    ...shadows.raised,
  },
});

export function Card({
  style,
  children,
  elevated = false,
}: {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  elevated?: boolean;
}) {
  return <View style={[styles.card, style, elevated && styles.elevated]}>{children}</View>;
}

export function Title({ style, children }: { style?: StyleProp<TextStyle>; children: React.ReactNode }) {
  return <Text style={[typography.cardTitle, style]}>{children}</Text>;
}

// Upgraded to crisp 13.5px secondary metadata scale so hints stop competing with 16px primary body text.
export function Hint({ style, children }: { style?: StyleProp<TextStyle>; children: React.ReactNode }) {
  return <Text style={[typography.meta, style]}>{children}</Text>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Keep larger caller targets and leave any existing transform intact.
function pressLayout(style: StyleProp<ViewStyle>) {
  let minWidth = 44,
    minHeight = 44,
    transformed = false;
  function read(value: unknown) {
    if (Array.isArray(value)) return value.forEach(read);
    if (!value || typeof value !== 'object') return;
    const item = value as ViewStyle;
    if (typeof item.minWidth === 'number') minWidth = Math.max(44, item.minWidth);
    if (typeof item.minHeight === 'number') minHeight = Math.max(44, item.minHeight);
    if (item.transform) transformed = true;
  }
  read(style);
  return { target: { minWidth, minHeight }, transformed };
}

export function Tap({
  feedback = 'scale',
  haptic,
  style,
  disabled,
  children,
  onPress,
  onPressIn,
  onPressOut,
  onBlur,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & {
  feedback?: 'scale' | 'opacity' | 'none';
  haptic?: HapticKind | false;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const { reduced, active } = React.useContext(Motion);
  const target = React.useRef<View>(null);
  const [press] = React.useState(() => new Animated.Value(0));
  const [hover, setHover] = React.useState(false);
  React.useEffect(() => {
    press.setValue(0);
    return () => press.stopAnimation();
  }, [press, disabled, reduced, feedback]);
  const layout = React.useMemo(() => pressLayout(style), [style]);
  const scale = feedback === 'scale' && !reduced && !layout.transformed;
  const hovering = hover && Platform.OS === 'web';
  const animation = React.useMemo(
    () => ({
      transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }],
      opacity: press.interpolate({ inputRange: [0, 1], outputRange: [hovering ? 0.85 : 1, 0.72] }),
    }),
    [press, hovering],
  );
  const animatePress = (toValue: number, duration: number) => {
    if (disabled || feedback === 'none') return;
    if (reduced) press.setValue(toValue);
    else
      Animated.timing(press, {
        toValue,
        duration,
        easing: EASE_OUT,
        useNativeDriver: nativeDriver,
        isInteraction: false,
      }).start();
  };
  return (
    <AnimatedPressable
      ref={target}
      accessibilityRole="button"
      disabled={disabled}
      pressRetentionOffset={12}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      {...props}
      onPressIn={(event) => {
        animatePress(1, 90);
        if (haptic) triggerHaptic(haptic, reduced);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animatePress(0, 140);
        onPressOut?.(event);
      }}
      onBlur={(event) => {
        press.setValue(0);
        onBlur?.(event);
      }}
      onPress={
        onPress &&
        ((event) => {
          // Only synchronous navigation may claim this particular press as its origin.
          active.current = target;
          try {
            onPress(event);
          } finally {
            active.current = null;
          }
        })
      }
      aria-checked={props['aria-checked'] ?? props.accessibilityState?.checked}
      aria-selected={props['aria-selected'] ?? props.accessibilityState?.selected}
      aria-expanded={props['aria-expanded'] ?? props.accessibilityState?.expanded}
      style={[
        style,
        layout.target,
        !disabled &&
          feedback !== 'none' &&
          (scale ? { transform: animation.transform } : { opacity: animation.opacity }),
        disabled ? { opacity: 0.45 } : hovering && (scale || feedback === 'none') ? { opacity: 0.85 } : null,
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'soft' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const danger = variant === 'danger';
  const soft = variant === 'soft';
  const ghost = variant === 'ghost';
  const textColor = soft || ghost ? C.blue : C.onPrimary;
  const bg =
    variant === 'primary'
      ? C.blue
      : danger
        ? C.red
        : soft
          ? C.pale
          : 'transparent';
  const minHeight = size === 'sm' ? 44 : size === 'lg' ? 52 : 48;
  const text = (
    <Text
      style={{
        color: textColor,
        fontSize: size === 'sm' ? 15 : 16,
        fontWeight: '700',
        textAlign: 'center',
        flexShrink: 1,
      }}
    >
      {label}
    </Text>
  );
  return (
    <Tap
      feedback={danger || ghost ? 'opacity' : 'scale'}
      haptic={danger ? 'warning' : 'light'}
      accessibilityLabel={danger ? label : undefined}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          alignItems: 'center',
          justifyContent: 'center',
          minHeight,
          paddingHorizontal: size === 'sm' ? 12 : 16,
          paddingVertical: size === 'sm' ? 8 : 10,
          borderRadius: radius.md,
          backgroundColor: bg,
        },
        style,
      ]}
    >
      {danger ? (
        <View style={[row, { gap: 8, maxWidth: '100%', justifyContent: 'center' }]}>
          <TriangleAlert color={C.onPrimary} size={18} />
          {text}
        </View>
      ) : (
        text
      )}
    </Tap>
  );
}

export function Link({
  label,
  onPress,
  arrow = false,
}: {
  label: string;
  onPress: () => void;
  arrow?: boolean;
}) {
  return (
    <Tap feedback="opacity" hitSlop={6} onPress={onPress} style={[row, { minHeight: 44, gap: 2 }]}>
      <Text style={{ fontWeight: '600', color: C.blue, fontSize: 15, flexShrink: 1 }}>{label}</Text>
      {arrow && <ChevronRight size={16} color={C.blue} />}
    </Tap>
  );
}
