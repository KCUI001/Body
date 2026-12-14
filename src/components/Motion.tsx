import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Easing, Platform, View } from 'react-native';

export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const nativeDriver = Platform.OS !== 'web';
export type PressOrigin = React.RefObject<View> | null;
export const Motion = React.createContext<{
  reduced: boolean;
  active: React.MutableRefObject<PressOrigin>;
}>({ reduced: true, active: { current: null } });

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const active = useRef<PressOrigin>(null);
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let initial = true;
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      initial = false;
      setReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (initial) setReduced(value);
      })
      .catch(() => {});
    return () => {
      initial = false;
      sub?.remove();
    };
  }, []);
  const value = useMemo(() => ({ reduced, active }), [reduced]);
  return <Motion.Provider value={value}>{children}</Motion.Provider>;
}
