import React, { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { Motion, nativeDriver, type PressOrigin } from './Motion';
import { C } from '../ui';

type Bounds = { x: number; y: number; width: number; height: number };
type Frame = { dx: number; dy: number; sx: number; sy: number };
const duration = { enter: 300, exit: 240 };

// Measure only at the two ends. A failed or recycled trigger should never hold a page open.
function measure(host: View | null, source: PressOrigin, done: (frame: Frame | null) => void) {
  let live = true;
  const target = source?.current;
  const finish = (frame: Frame | null) => {
    if (!live) return;
    live = false;
    clearTimeout(timer);
    done(frame);
  };
  const timer = setTimeout(() => finish(null), 100);
  if (!target || !host) finish(null);
  else {
    let container: Bounds | undefined, button: Bounds | undefined;
    const resolve = () => {
      if (!container || !button) return;
      if (source.current !== target) return finish(null);
      const { width, height } = container;
      const x = button.x - container.x,
        y = button.y - container.y;
      if (
        ![x, y, width, height, button.width, button.height].every(Number.isFinite) ||
        width <= 0 ||
        height <= 0 ||
        x < 0 ||
        y < 0 ||
        x + button.width > width + 1 ||
        y + button.height > height + 1 ||
        button.width < 1 ||
        button.height < 1
      )
        return finish(null);
      finish({
        sx: button.width / width,
        sy: button.height / height,
        dx: x + (button.width - width) / 2,
        dy: y + (button.height - height) / 2,
      });
    };
    host.measureInWindow((x, y, width, height) => {
      container = { x, y, width, height };
      resolve();
    });
    target.measureInWindow((x, y, width, height) => {
      button = { x, y, width, height };
      resolve();
    });
  }
  return () => {
    live = false;
    clearTimeout(timer);
  };
}

// Transform the clip, then cancel that transform on its contents. Text and inputs
// retain their final size and stay mounted as the outline opens up around them.
function reveal(progress: Animated.Value, frame: Frame) {
  const between = (from: number, to: number) =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [from, to], extrapolate: 'clamp' });
  const x = between(frame.dx, 0),
    y = between(frame.dy, 0),
    sx = between(frame.sx, 1),
    sy = between(frame.sy, 1);
  return {
    shell: {
      transform: [{ translateX: x }, { translateY: y }, { scaleX: sx }, { scaleY: sy }],
      borderRadius: Animated.divide(between(16, 0), frame.sx >= frame.sy ? sx : sy),
      overflow: 'hidden' as const,
    },
    content: {
      transform: [
        { scaleY: Animated.divide(1, sy) },
        { scaleX: Animated.divide(1, sx) },
        { translateY: Animated.multiply(-1, y) },
        { translateX: Animated.multiply(-1, x) },
      ],
      opacity: progress.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 1, 1] }),
    },
  };
}

type Props = { source: PressOrigin; onClosed: () => void; children: (close: () => void) => React.ReactNode };
export function OriginPage({ source, onClosed, children }: Props) {
  const { reduced } = useContext(Motion);
  const host = useRef<View>(null);
  const [progress] = useState(() => new Animated.Value(0));
  const [phase, setPhase] = useState<'enter' | 'ready' | 'exit'>('enter');
  const [frame, setFrame] = useState<Frame | null | undefined>();
  const [bounds, setBounds] = useState('');
  const closed = useRef(onClosed);
  useLayoutEffect(() => {
    closed.current = onClosed;
  }, [onClosed]);
  const close = React.useCallback(() => {
    Keyboard.dismiss();
    setPhase('exit');
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && !event.isComposing && !event.defaultPrevented) close();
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
    if (phase === 'ready' || reduced || !bounds) return;
    return measure(host.current, source, setFrame);
  }, [phase, bounds, source, reduced]);
  useEffect(() => {
    if (phase === 'ready') return;
    const finish = () => {
      if (phase === 'exit') closed.current();
      else {
        setPhase('ready');
        setFrame(undefined);
      }
    };
    if (reduced) {
      progress.setValue(phase === 'exit' ? 0 : 1);
      finish();
      return;
    }
    if (frame === undefined) return;
    const transition = Animated.timing(progress, {
      toValue: phase === 'enter' ? 1 : 0,
      duration: duration[phase],
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: nativeDriver,
      isInteraction: false,
    });
    transition.start(({ finished }) => {
      if (finished) finish();
    });
    return () => transition.stop();
  }, [phase, frame, progress, reduced]);

  const clip = useMemo(
    () => (frame && !reduced ? reveal(progress, frame) : null),
    [frame, progress, reduced],
  );
  const moving = phase !== 'ready';
  return (
    <View
      ref={host}
      collapsable={false}
      style={{ flex: 1 }}
      accessibilityViewIsModal
      onLayout={({ nativeEvent: { layout } }) => setBounds(layout.width + 'x' + layout.height)}
    >
      <Animated.View
        testID="page-reveal"
        pointerEvents={moving ? 'none' : 'auto'}
        accessibilityElementsHidden={moving}
        importantForAccessibility={moving ? 'no-hide-descendants' : 'auto'}
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: C.bg },
          clip ? clip.shell : { opacity: moving ? progress : 1 },
        ]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, clip?.content]}>{children(close)}</Animated.View>
      </Animated.View>
    </View>
  );
}
