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
import { EASE_OUT, Motion, nativeDriver } from './components/Motion';
import { ChevronRight, TriangleAlert } from 'lucide-react-native';

export const C = {
  mint: '#12947F',
  mintSoft: '#E2F7F1',
  mintLine: '#9EE1CE',
  surface: '#FFFFFF',
  border: '#E6EBF2',
  ink: '#18233B',
  muted: '#616D83',
  blue: '#315EED',
  pale: '#EBF1FF',
  line: '#E6EBF2',
  bg: '#F4F6FA',
  red: '#B53137',
  green: '#108064',
};
export const row: ViewStyle = { flexDirection: 'row', alignItems: 'center' };
export const between: ViewStyle = { ...row, justifyContent: 'space-between' };
// Brand and FoodScreen also read this live binding. Replace the style object
// once the font loads so native style diffing can still see the previous value.
export let figures: TextStyle = {
  color: C.ink,
  fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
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
  paddingVertical: 12,
  minHeight: 48,
  backgroundColor: C.bg,
  borderRadius: 12,
  fontSize: 16,
  color: C.ink,
};
const styles = StyleSheet.create({
  card: {
    backgroundColor: C.surface,
    borderRadius: 20,
    padding: 20,
    gap: 16,
    borderWidth: 1,
    borderColor: 'rgba(24,35,59,0.05)',
  },
  elevated: {
    shadowColor: C.ink,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
    overflow: 'visible',
    ...(Platform.OS === 'web' && {
      boxShadow: '0 2px 4px rgba(24,35,59,0.03), 0 8px 24px rgba(24,35,59,0.06)',
    }),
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
  return <Text style={[{ fontSize: 19, fontWeight: '700', color: C.ink }, style]}>{children}</Text>;
}
export function Hint({ style, children }: { style?: StyleProp<TextStyle>; children: React.ReactNode }) {
  return <Text style={[{ fontSize: 15, lineHeight: 23, color: C.muted }, style]}>{children}</Text>;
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
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      {...props}
      onPressIn={(event) => {
        animatePress(1, 80);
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
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'soft' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const danger = variant === 'danger';
  const text = (
    <Text
      style={{
        color: variant === 'soft' ? C.blue : 'white',
        fontSize: 16,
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
      feedback={danger ? 'opacity' : 'scale'}
      accessibilityLabel={danger ? label : undefined}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 48,
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderRadius: 14,
          backgroundColor: variant === 'primary' ? C.blue : variant === 'danger' ? C.red : C.pale,
        },
        style,
      ]}
    >
      {danger ? (
        <View style={[row, { gap: 8, maxWidth: '100%', justifyContent: 'center' }]}>
          <TriangleAlert color="white" size={18} />
          {text}
        </View>
      ) : text}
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
