import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated as RNAnimated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { radius } from '../theme/radius';
import { projectVelocity, rubberband, SPRING_SHEET, triggerHaptic } from '../theme/motion';
import { EASE_OUT, Motion, nativeDriver } from './Motion';

const webDialogs: object[] = [];

export function useWebDialog(close: () => void, origin?: React.RefObject<View>) {
  const latestClose = useRef(close);
  React.useLayoutEffect(() => {
    latestClose.current = close;
  }, [close]);
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const entry = {};
    const trigger = origin?.current ?? document.activeElement;
    webDialogs.push(entry);
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.isComposing ||
        event.defaultPrevented ||
        webDialogs[webDialogs.length - 1] !== entry
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) latestClose.current();
    };
    // Capture before the containing page's back handler.
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('keydown', escape, true);
      const wasTop = webDialogs[webDialogs.length - 1] === entry;
      webDialogs.splice(webDialogs.indexOf(entry), 1);
      if (!wasTop || !(trigger instanceof HTMLElement) || trigger === document.body) return;
      const remaining = webDialogs[webDialogs.length - 1];
      // Wait for the Modal focus trap and the underlying layer's inert state to settle.
      requestAnimationFrame(() => {
        if (
          webDialogs[webDialogs.length - 1] === remaining &&
          trigger.isConnected &&
          !trigger.closest('[inert], [aria-hidden="true"]')
        )
          trigger.focus({ preventScroll: true });
      });
    };
  }, [origin]);
}

// Keep the native window mounted until the exit finishes. A second tap/back must
// never submit the same record twice or steal the pending navigation action.
export function useDialog(onClosed: () => void, { submitDuration = 140 }: { submitDuration?: number } = {}) {
  const { reduced } = useContext(Motion);
  const [progress] = useState(() => new RNAnimated.Value(0));
  const [closing, setClosing] = useState(false);
  const leaving = useRef(false);
  const shown = useRef(false);
  useEffect(() => () => progress.stopAnimation(), [progress]);
  const pending = useRef<(() => void) | undefined>();
  function complete() {
    const done = pending.current;
    pending.current = undefined;
    done?.();
  }
  React.useLayoutEffect(() => {
    if (reduced && (shown.current || leaving.current)) {
      progress.setValue(leaving.current ? 0 : 1);
      complete();
    }
  }, [progress, reduced]);
  function play(open: boolean, duration: number, done?: () => void) {
    pending.current = done;
    const toValue = open ? 1 : 0;
    if (reduced) {
      progress.setValue(toValue);
      complete();
      return;
    }
    RNAnimated.timing(progress, {
      toValue,
      duration,
      easing: EASE_OUT,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    }).start(({ finished }) => {
      if (finished && !open) complete();
    });
  }
  function show() {
    if (shown.current || leaving.current) return;
    shown.current = true;
    play(true, 210);
  }
  function dismiss(after?: () => void, commit?: () => void) {
    if (leaving.current) return;
    leaving.current = true;
    if (commit) triggerHaptic('light', reduced);
    // Persist while the original screen is still mounted, even if it is backgrounded mid-exit.
    commit?.();
    setClosing(true);
    Keyboard.dismiss();
    play(false, commit ? submitDuration : 150, () => {
      onClosed();
      after?.();
    });
  }
  return {
    progress,
    show,
    closing,
    dismiss,
    close: () => dismiss(),
    submit: (commit: () => void, after?: () => void) => dismiss(after, commit),
  };
}

export function Dialog({
  motion,
  sheet = true,
  backdropClose = true,
  children,
}: {
  motion: ReturnType<typeof useDialog>;
  sheet?: boolean;
  backdropClose?: boolean;
  children: React.ReactNode;
}) {
  const { progress, show, close, closing } = motion;
  useWebDialog(close);
  const { reduced } = useContext(Motion);
  const { width, height } = useWindowDimensions();
  const isBottomSheet = sheet && width < 640;
  const slideOffset = isBottomSheet ? 28 : 14;
  const shift = useMemo(
    () => progress.interpolate({ inputRange: [0, 1], outputRange: [slideOffset, 0] }),
    [progress, slideOffset],
  );

  // UI-thread drag-to-dismiss on the sheet grabber header
  const dragY = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const sheetSpan = Math.max(280, height * 0.65);

  const snapHomeHaptic = () => triggerHaptic('light', reduced);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!reduced && isBottomSheet && !closing)
        .activeOffsetY([-10, 10])
        .onStart(() => {
          cancelAnimation(dragY);
          dragStart.value = dragY.value;
        })
        .onUpdate((e) => {
          const next = dragStart.value + e.translationY;
          dragY.value = next >= 0 ? next : rubberband(next, 120);
        })
        .onEnd((e) => {
          const projected = dragY.value + projectVelocity(e.velocityY);
          if (dragY.value > 72 || projected > sheetSpan * 0.35) {
            dragY.value = withSpring(
              sheetSpan,
              {
                duration: 240,
                dampingRatio: 1,
                velocity: e.velocityY,
                overshootClamping: true,
              },
              (finished) => {
                if (finished) runOnJS(close)();
              },
            );
          } else {
            dragY.value = withSpring(0, { ...SPRING_SHEET, velocity: e.velocityY });
            runOnJS(snapHomeHaptic)();
          }
        }),
    [reduced, isBottomSheet, closing, dragY, dragStart, sheetSpan, close],
  );

  const dragStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.value }],
  }));

  return (
    <Modal
      transparent
      hardwareAccelerated
      animationType="none"
      onShow={show}
      onRequestClose={Platform.OS === 'web' ? undefined : close}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <RNAnimated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop, opacity: progress }]}
        />
        <SafeAreaView
          style={{ flex: 1 }}
          accessibilityViewIsModal
          accessibilityElementsHidden={closing}
          importantForAccessibility={closing ? 'no-hide-descendants' : 'auto'}
          pointerEvents={closing ? 'none' : 'auto'}
        >
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <RNAnimated.View
              testID="dialog-panel"
              style={{
                flex: 1,
                paddingHorizontal: isBottomSheet ? 8 : 14,
                paddingTop: 14,
                paddingBottom: isBottomSheet ? 8 : 14,
                alignItems: 'center',
                justifyContent: isBottomSheet ? 'flex-end' : 'center',
                opacity: progress,
                transform: reduced ? [] : [{ translateY: shift }],
              }}
            >
              {backdropClose && (
                <Pressable
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  aria-hidden
                  onPress={close}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <Animated.View
                style={[
                  {
                    width: '100%',
                    alignItems: 'center',
                    maxHeight: '96%',
                  },
                  isBottomSheet && dragStyle,
                ]}
              >
                {isBottomSheet && (
                  <GestureDetector gesture={pan}>
                    <View
                      accessibilityElementsHidden
                      importantForAccessibility="no"
                      aria-hidden
                      style={s.grabberHit}
                    >
                      <View style={s.grabberPill} />
                    </View>
                  </GestureDetector>
                )}
                {children}
              </Animated.View>
            </RNAnimated.View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const s = StyleSheet.create({
  grabberHit: {
    width: 120,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: -4,
    zIndex: 2,
  },
  grabberPill: {
    width: 38,
    height: 4.5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
});
