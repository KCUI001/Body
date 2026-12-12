import React, { useContext, useRef, useState, useEffect } from 'react';
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Modal, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Motion, nativeDriver } from './Motion';

// Keep the native window mounted until the exit finishes. A second tap/back must
// never submit the same record twice or steal the pending navigation action.
export function useDialog(onClosed: () => void) {
  const { reduced } = useContext(Motion);
  const [progress] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const [closing, setClosing] = useState(false);
  const leaving = useRef(false);
  const shown = useRef(false);
  useEffect(() => () => progress.stopAnimation(), [progress]);
  function play(open: boolean, done?: () => void) {
    const toValue = open ? 1 : 0;
    if (reduced) {
      progress.setValue(toValue);
      done?.();
      return;
    }
    Animated.timing(progress, {
      toValue,
      duration: open ? 180 : 150,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: nativeDriver,
      isInteraction: false,
    }).start(({ finished }) => {
      if (finished) done?.();
    });
  }
  function show() {
    if (shown.current || leaving.current) return;
    shown.current = true;
    play(true);
  }
  function dismiss(after?: () => void, commit?: () => void) {
    if (leaving.current) return;
    leaving.current = true;
    // Persist while the original screen is still mounted, even if it is backgrounded mid-exit.
    commit?.();
    setClosing(true);
    Keyboard.dismiss();
    play(false, () => {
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
    () => progress.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }),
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
