import React from 'react';
import {
  Pressable,
  PressableProps,
  StyleProp,
  Text,
  TextStyle,
  View,
  ViewStyle,
  Platform,
} from 'react-native';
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
export const figures: TextStyle = { color: C.ink, fontFamily: 'Manrope', fontVariant: ['tabular-nums'] };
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
  return <Text style={[{ fontSize: 14, lineHeight: 22, color: C.muted }, style]}>{children}</Text>;
}
export function Tap({
  style,
  disabled,
  children,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const [hover, setHover] = React.useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      {...props}
      aria-checked={props.accessibilityState?.checked}
      aria-selected={props.accessibilityState?.selected}
      aria-expanded={props.accessibilityState?.expanded}
      style={({ pressed }) => [
        style,
        { opacity: disabled ? 0.45 : pressed ? 0.63 : hover && Platform.OS === 'web' ? 0.82 : 1 },
      ]}
    >
      {children}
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
    <Tap hitSlop={6} onPress={onPress} style={[row, { minHeight: 32, gap: 2 }]}>
      <Text style={{ fontWeight: '600', color: C.blue, fontSize: 14 }}>{label}</Text>
      {arrow && <ChevronRight size={16} color={C.blue} />}
    </Tap>
  );
}
