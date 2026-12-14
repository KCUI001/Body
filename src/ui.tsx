import React from 'react';
import {
  Animated,
  Easing,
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
import { Motion, nativeDriver } from './components/Motion';
import { ChevronRight } from 'lucide-react-native';

export const C = {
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
export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return (
    <View style={[{ backgroundColor: 'white', borderRadius: 20, padding: 20, gap: 16 }, style]}>
      {children}
    </View>
  );
}
export function Title({ style, children }: { style?: StyleProp<TextStyle>; children: React.ReactNode }) {
  return <Text style={[{ fontSize: 19, fontWeight: '700', color: C.ink }, style]}>{children}</Text>;
}
export function Hint({ style, children }: { style?: StyleProp<TextStyle>; children: React.ReactNode }) {
  return <Text style={[{ fontSize: 15, lineHeight: 23, color: C.muted }, style]}>{children}</Text>;
}
export function Tap({
  style,
  disabled,
  children,
  onPress,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { reduced, active } = React.useContext(Motion);
  const target = React.useRef<View>(null);
  const [wash] = React.useState(() => new Animated.Value(0));
  const [hover, setHover] = React.useState(false);
  React.useEffect(() => {
    wash.setValue(0);
    return () => wash.stopAnimation();
  }, [wash, disabled, reduced]);
  const shade = (toValue: number, duration: number) => {
    if (reduced) wash.setValue(toValue);
    else
      Animated.timing(wash, {
        toValue,
        duration,
        easing: Easing.out(Easing.quad),
        useNativeDriver: nativeDriver,
        isInteraction: false,
      }).start();
  };
  return (
    <Pressable
      ref={target}
      accessibilityRole="button"
      disabled={disabled}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      {...props}
      onPressIn={(event) => {
        shade(0.06, 90);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        shade(0, 200);
        onPressOut?.(event);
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
      aria-checked={props.accessibilityState?.checked}
      aria-selected={props.accessibilityState?.selected}
      aria-expanded={props.accessibilityState?.expanded}
      style={[style, { opacity: disabled ? 0.45 : hover && Platform.OS === 'web' ? 0.85 : 1 }]}
    >
      {children}
      {!disabled && (
        <Animated.View
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: StyleSheet.flatten(style)?.borderRadius ?? 10,
              backgroundColor: C.ink,
              opacity: wash,
            },
          ]}
        />
      )}
    </Pressable>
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
  return (
    <Tap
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
      <Text style={{ color: variant === 'soft' ? C.blue : 'white', fontSize: 16, fontWeight: '700' }}>
        {label}
      </Text>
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
    <Tap hitSlop={6} onPress={onPress} style={[row, { minHeight: 36, gap: 2 }]}>
      <Text style={{ fontWeight: '600', color: C.blue, fontSize: 15, flexShrink: 1 }}>{label}</Text>
      {arrow && <ChevronRight size={16} color={C.blue} />}
    </Tap>
  );
}
