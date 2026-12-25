import React, { useContext, useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ChevronDown, Info, X } from 'lucide-react-native';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { DURATION, EASE_OUT_R, triggerHaptic } from '../../theme/motion';
import { Motion } from '../Motion';
import { Dialog, useDialog } from '../Dialog';
import { Button, Card, Tap, Title, between, row } from '../../ui';

function AnimatedChevron({ open, color }: { open: boolean; color: string }) {
  const rotation = useSharedValue(open ? 180 : 0);

  useEffect(() => {
    rotation.value = withTiming(open ? 180 : 0, { duration: DURATION.fast, easing: EASE_OUT_R });
  }, [open, rotation]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <Animated.View style={iconStyle}>
      <ChevronDown size={18} color={color} />
    </Animated.View>
  );
}

export function Collapsible({
  label,
  open,
  onToggle,
  accessibilityLabel,
  accent = false,
  children,
  style,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  accessibilityLabel?: string;
  accent?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { reduced } = useContext(Motion);
  const iconColor = accent ? colors.blue : colors.muted;

  return (
    <View style={style}>
      <Tap
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          triggerHaptic('selection', reduced);
          onToggle();
        }}
        style={[between, { minHeight: 44, gap: 8 }]}
      >
        <Text style={[s.title, accent && { color: colors.blue }]}>{label}</Text>
        {reduced ? (
          <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
            <ChevronDown size={18} color={iconColor} />
          </View>
        ) : (
          <AnimatedChevron open={open} color={iconColor} />
        )}
      </Tap>
      {open && <View style={{ gap: 8, paddingTop: 4 }}>{children}</View>}
    </View>
  );
}

// Compact progressive-disclosure trigger for secondary disclaimers, sources, and formulas.
export function InfoTip({
  title,
  accessibilityLabel,
  children,
}: {
  title: string;
  accessibilityLabel?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Tap
        feedback="opacity"
        hitSlop={8}
        accessibilityLabel={accessibilityLabel ?? title}
        onPress={() => setOpen(true)}
        style={s.infoBtn}
      >
        <Info size={16} color={colors.muted} />
      </Tap>
      {open && (
        <InfoModal title={title} close={() => setOpen(false)}>
          {children}
        </InfoModal>
      )}
    </>
  );
}

function InfoModal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const motion = useDialog(close);
  return (
    <Dialog motion={motion} sheet>
      <Card style={{ width: '100%', maxWidth: 460, gap: 12 }}>
        <View style={between}>
          <View style={[row, { gap: 8, flex: 1 }]}>
            <Info size={19} color={colors.blue} />
            <Title style={{ flex: 1 }}>{title}</Title>
          </View>
          <Tap accessibilityLabel="关闭" onPress={motion.close} style={s.close}>
            <X size={20} color={colors.ink} />
          </Tap>
        </View>
        <View style={{ gap: 8 }}>{children}</View>
        <Button variant="soft" label="知道了" onPress={motion.close} />
      </Card>
    </Dialog>
  );
}

const s = StyleSheet.create({
  title: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  infoBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
