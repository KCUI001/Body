import React, { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { EASE_OUT, Motion, nativeDriver, type PressOrigin } from './Motion';
import { C } from '../ui';

type Props = { source: PressOrigin; onClosed: () => void; children: (close: () => void) => React.ReactNode };
export function OriginPage({ source, onClosed, children }: Props) {
  const { reduced } = useContext(Motion);
  const origin = useRef(source);
  const host = useRef<View>(null);
  const [progress] = useState(() => new Animated.Value(0));
  const [phase, setPhase] = useState<'enter' | 'ready' | 'exit'>('enter');
  const closed = useRef(onClosed);
  useLayoutEffect(() => {
    closed.current = onClosed;
  }, [onClosed]);
  const close = React.useCallback(() => {
    Keyboard.dismiss();
    setPhase('exit');
  }, []);
  useLayoutEffect(() => {
    if (Platform.OS === 'web') {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && !event.isComposing && !event.defaultPrevented) {
          event.preventDefault();
          close();
        }
      };
      document.addEventListener('keydown', onKey);
      return () => document.removeEventListener('keydown', onKey);
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [close]);

  useLayoutEffect(() => {
    if (phase === 'ready') return;
    const finish = () => {
      if (phase === 'enter') {
        setPhase('ready');
        return;
      }
      const trigger = origin.current?.current;
      closed.current();
      // An instant Escape can finish before the navigator removes inert.
      // Restore only a dropped focus, never override a later user selection.
      if (Platform.OS === 'web' && trigger instanceof HTMLElement) {
        requestAnimationFrame(() => {
          if (
            document.activeElement === document.body &&
            trigger === origin.current?.current &&
            trigger.isConnected &&
            !trigger.closest('[inert]')
          ) {
            trigger.focus({ preventScroll: true });
          }
        });
      }
    };
    if (reduced) {
      progress.setValue(phase === 'exit' ? 0 : 1);
      finish();
      return;
    }
    const transition = Animated.timing(progress, {
      toValue: phase === 'enter' ? 1 : 0,
      duration: phase === 'enter' ? 180 : 130,
      easing: EASE_OUT,
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    transition.start(({ finished }) => {
      if (finished) finish();
    });
    return () => transition.stop();
  }, [phase, progress, reduced]);

  useLayoutEffect(() => {
    const page = host.current;
    if (phase !== 'ready' || Platform.OS !== 'web' || !(page instanceof HTMLElement)) return;
    // Start keyboard navigation inside the sheet, even on an instantaneous open.
    page.tabIndex = -1;
    if (!page.contains(document.activeElement)) page.focus({ preventScroll: true });
  }, [phase]);

  const shift = useMemo(() => progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }), [progress]);
  const moving = phase !== 'ready';
  return (
    <View ref={host} style={{ flex: 1 }} accessibilityViewIsModal>
      <Animated.View
        testID="page-reveal"
        pointerEvents={moving ? 'none' : 'auto'}
        accessibilityElementsHidden={moving}
        importantForAccessibility={moving ? 'no-hide-descendants' : 'auto'}
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: C.bg, opacity: progress, transform: reduced ? [] : [{ translateY: shift }] },
        ]}
      >
        {children(close)}
      </Animated.View>
    </View>
  );
}
