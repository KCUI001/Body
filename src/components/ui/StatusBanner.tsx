import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { row } from '../../ui';

type Tone = 'danger' | 'warning' | 'info' | 'success';

const palette: Record<Tone, { bg: string; border: string; fg: string; Icon: typeof Info }> = {
  danger: { bg: colors.redSoft, border: colors.redBorder, fg: colors.red, Icon: TriangleAlert },
  warning: { bg: colors.amberSoft, border: colors.amberBorder, fg: colors.amber, Icon: CircleAlert },
  info: { bg: colors.pale, border: colors.paleStrong, fg: colors.blueStrong, Icon: Info },
  success: { bg: colors.greenSoft, border: colors.greenBorder, fg: colors.green, Icon: CircleCheck },
};

export function StatusBanner({
  tone = 'danger',
  text,
  action,
  role,
  style,
}: {
  tone?: Tone;
  text: string;
  action?: React.ReactNode;
  role?: 'alert';
  style?: StyleProp<ViewStyle>;
}) {
  const { bg, border, fg, Icon } = palette[tone];
  return (
    <View
      style={[
        s.banner,
        { backgroundColor: bg, borderColor: border },
        style,
      ]}
    >
      <View style={[row, { alignItems: 'flex-start', gap: 10 }]}>
        <Icon size={18} color={fg} style={{ marginTop: 2 }} />
        <Text
          accessibilityRole={role}
          style={[s.copy, { color: fg, flex: 1 }]}
        >
          {text}
        </Text>
      </View>
      {action}
    </View>
  );
}

const s = StyleSheet.create({
  banner: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 8,
  },
  copy: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
});
