import React, { useContext, useRef, useState, useEffect } from 'react';
import { Animated, Keyboard, KeyboardAvoidingView, Modal, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EASE_OUT, Motion, nativeDriver } from './Motion';

// Keep the native window mounted until the exit finishes. A second tap/back must
// never submit the same record twice or steal the pending navigation action.
export function useDialog(onClosed: () => void, { submitDuration = 130 }: { submitDuration?: number } = {}) {
  const { reduced } = useContext(Motion);
  const [progress] = useState(() => new Animated.Value(0));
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
    Animated.timing(progress, {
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
    play(true, 180);
  }
  function dismiss(after?: () => void, commit?: () => void) {
    if (leaving.current) return;
    leaving.current = true;
    // Persist while the original screen is still mounted, even if it is backgrounded mid-exit.
    commit?.();
    setClosing(true);
    Keyboard.dismiss();
    play(false, commit ? submitDuration : 130, () => {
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
  children,
}: {
  motion: ReturnType<typeof useDialog>;
  children: React.ReactNode;
}) {
  const { progress, show, close, closing } = motion;
  const { reduced } = useContext(Motion);
  const shift = React.useMemo(
    () => progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }),
    [progress],
  );
  return (
    <Modal transparent hardwareAccelerated animationType="none" onShow={show} onRequestClose={close}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(18,32,63,0.4)', opacity: progress }]}
      />
      <SafeAreaView
        style={{ flex: 1 }}
        accessibilityViewIsModal
        accessibilityElementsHidden={closing}
        importantForAccessibility={closing ? 'no-hide-descendants' : 'auto'}
        pointerEvents={closing ? 'none' : 'auto'}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <Animated.View
            testID="dialog-panel"
            style={{
              flex: 1,
              padding: 14,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: progress,
              transform: reduced ? [] : [{ translateY: shift }],
            }}
          >
            {children}
          </Animated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
