import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Platform, ScrollView, View } from 'react-native';
import { Freeze } from 'react-freeze';
import { Motion } from '../components/Motion';
import { triggerHaptic } from '../theme/motion';
import type { Meal } from '../food/model';
import { useBody } from '../store/body';
import { today } from '../utils/date';

export type Tab = '今日' | '训练' | '饮食' | '身体' | '我的';
type Mode = 'week' | 'history' | 'session';
export type Page = { date: string; mode: Mode; meal?: Meal; resetKey: number };
type Pages = Partial<Record<Tab, Page>>;
const root = (date: string, resetKey = 0): Page => ({ date, mode: 'week', resetKey });
export const isSubpage = (page: Page) => page.mode !== 'week' || !!page.meal;
const names = (pages: Pages) => Object.keys(pages) as Tab[];

function useTabs(initialNotice: string, dismissReceipt: () => void) {
  const { reduced } = useContext(Motion);
  const paused = useBody((s) => s.paused);
  const blocked = useBody((s) => s.blocked);
  const risk = useBody((s) => s.risk);
  const [currentDay, setCurrentDay] = useState(today);
  const [pages, setPages] = useState<Pages>(() => ({ 今日: root(currentDay) }));
  const [tab, setTab] = useState<Tab>('今日');
  // Origin-aware back stack: tracks which tab launched the current cross-tab subpage
  const [returnTo, setReturnTo] = useState<Tab | null>(null);
  const [trainingResume, setTrainingResume] = useState(0);
  const [coach, ask] = useState(false);
  const [notice, notify] = useState(initialNotice);
  const panes = useRef<Partial<Record<Tab, ScrollView | null>>>({});
  const resetScroll = useRef<Partial<Record<Tab, () => void>>>({});
  const page = pages[tab]!;
  const sub = isSubpage(page);
  const safety = paused ? 'paused' : blocked ? risk || 'special' : 'normal';

  const selected = useRef(tab);
  useLayoutEffect(() => {
    selected.current = tab;
  }, [tab]);

  const leave = useCallback(() => {
    Keyboard.dismiss();
    notify('');
    dismissReceipt();
    // Native Modal consumes navigation. On web a shortcut can still target
    // the bar behind a portal; increment resetKey ONLY when an open dialog needs unmounting.
    if (Platform.OS === 'web' && document.querySelector('[role="dialog"], [data-testid="dialog-panel"]')) {
      const activeTab = selected.current;
      setPages((old) => {
        const cur = old[activeTab];
        if (!cur) return old;
        return { ...old, [activeTab]: { ...cur, resetKey: cur.resetKey + 1 } };
      });
    }
  }, [dismissReceipt]);

  const open = useCallback(
    (target: Tab, date = today(), mode: Mode = 'week', meal?: Meal) => {
      leave();
      const now = today();
      const source = selected.current;
      const targetIsSub = mode !== 'week' || !!meal;
      const preview = source === '今日' && target === '饮食' && date > now;
      const resume = source === '今日' && target === '训练' && mode === 'session' && date === now;
      if (resume) setTrainingResume((value) => value + 1);

      // Record cross-tab origin so Back returns the user to where they clicked from
      if (target !== source && targetIsSub) {
        setReturnTo(source);
      } else if (target !== source && !targetIsSub) {
        setReturnTo(source === '今日' ? '今日' : null);
      } else if (target === source && !targetIsSub) {
        // Staying on target root after completing a subpage action clears subpage state
      }

      setPages((old) => {
        if (resume && old.训练?.mode === 'session' && old.训练.date === date) return old;
        const prevTarget = old[target];
        return {
          ...old,
          ...(preview && { 今日: root(now, old.今日?.resetKey ?? 0) }),
          [target]: {
            date,
            mode,
            meal,
            resetKey: prevTarget?.resetKey ?? 0,
          },
        };
      });
      setTab(target);
    },
    [leave],
  );

  // Explicit Back action: if user jumped into a subpage from another tab (e.g. 今日 -> 记午餐),
  // clean up the subpage and return directly to the origin tab with its scroll offset intact!
  const goBack = useCallback(() => {
    const activeTab = selected.current;
    const cur = pages[activeTab];
    if (!cur) return false;
    if (isSubpage(cur)) {
      leave();
      const origin = returnTo && returnTo !== activeTab && pages[returnTo] ? returnTo : null;
      setPages((old) => {
        const current = old[activeTab];
        if (!current) return old;
        return {
          ...old,
          [activeTab]: { date: current.date, mode: 'week', meal: undefined, resetKey: current.resetKey },
        };
      });
      setReturnTo(null);
      if (origin) setTab(origin);
      return true;
    }
    if (returnTo && returnTo !== activeTab && pages[returnTo]) {
      leave();
      const origin = returnTo;
      setReturnTo(null);
      setTab(origin);
      return true;
    }
    if (activeTab !== '今日') {
      leave();
      setReturnTo(null);
      if (!pages.今日) setPages((old) => ({ ...old, 今日: root(today()) }));
      setTab('今日');
      return true;
    }
    return false;
  }, [pages, returnTo, leave]);

  const select = useCallback(
    (target: Tab) => {
      ask(false);
      setReturnTo(null);
      if (target === tab && sub) {
        open(tab, page.date);
        return;
      }
      leave();
      if (target === tab) {
        resetScroll.current[tab]?.();
        panes.current[tab]?.scrollTo({ y: 0, animated: !reduced });
      } else {
        triggerHaptic('selection', reduced);
        if (!pages[target]) setPages((old) => ({ ...old, [target]: root(today()) }));
        setTab(target);
      }
    },
    [tab, sub, page.date, open, leave, reduced, pages],
  );

  useLayoutEffect(() => {
    if (!paused && !blocked) return;
    Keyboard.dismiss();
    if (paused) ask(false);
    dismissReceipt();
    notify('');
    setReturnTo(null);
    setPages((old) => {
      const next = { ...old };
      for (const name of names(old)) next[name] = root(old[name]!.date, old[name]!.resetKey + 1);
      return next;
    });
  }, [paused, blocked, risk, dismissReceipt]);

  const training = pages.训练;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function sync() {
      clearTimeout(timer);
      const time = new Date();
      const d = today(time);
      if (d !== currentDay) {
        const wasTraining = training?.mode === 'session' && training.date === currentDay;
        Keyboard.dismiss();
        ask(false);
        dismissReceipt();
        setReturnTo(null);
        setCurrentDay(d);
        setPages((old) => {
          const next = { ...old };
          for (const name of names(old)) {
            const p = old[name]!;
            const date = p.date === currentDay ? d : p.date;
            next[name] = { ...p, date, meal: undefined };
          }
          if (wasTraining) {
            next.训练 = root(d, old.训练?.resetKey ?? 0);
            next.今日 = root(d, old.今日?.resetKey ?? 0);
          }
          return next;
        });
        if (wasTraining && !blocked && !paused) {
          setTab('今日');
          notify('日期已变，已按档案更新今日安排。已记的组保留在原日期。');
        }
      }
      const midnight = new Date(time.getFullYear(), time.getMonth(), time.getDate() + 1);
      timer = setTimeout(sync, Math.min(15000, midnight.getTime() - time.getTime()));
    }
    sync();
    const sub = AppState.addEventListener('change', sync);
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [currentDay, training, blocked, paused, dismissReceipt]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => notify(''), 6000);
    return () => clearTimeout(id);
  }, [notice]);

  return {
    tab,
    returnTo,
    trainingResume,
    page,
    sub,
    select,
    open,
    goBack,
    paused,
    blocked,
    risk,
    currentDay,
    coach,
    ask,
    notice,
    notify,
    panes,
    resetScroll,
    safety,
    visited: names(pages),
    pages,
  };
}

export function TabHost({
  initialNotice,
  dismissReceipt,
  children,
}: {
  initialNotice: string;
  dismissReceipt: () => void;
  children: (tabs: ReturnType<typeof useTabs>) => React.ReactNode;
}) {
  const tabs = useTabs(initialNotice, dismissReceipt);
  return (
    <OpenTab.Provider value={tabs.open}>
      <TrainingResume.Provider value={tabs.trainingResume}>{children(tabs)}</TrainingResume.Provider>
    </OpenTab.Provider>
  );
}

export type Tabs = ReturnType<typeof useTabs>;
export const OpenTab = React.createContext<Tabs['open'] | null>(null);
export const TabActive = React.createContext(true);
export const TrainingResume = React.createContext(0);

// Keep the same React tree and DOM nodes, but take inactive content out of
// the document (including labels, form controls and browser text searches).
function WebContent({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [container] = useState(() => {
    const element = document.createElement('div');
    element.style.display = 'contents';
    return element;
  });
  const mount = useRef<View>(null);
  useLayoutEffect(() => {
    const host = mount.current;
    if (active && host instanceof HTMLElement) host.appendChild(container);
    return () => container.remove();
  }, [active, container]);
  return (
    <View ref={mount} style={{ gap: 14 }}>
      {require('react-dom').createPortal(children, container)}
    </View>
  );
}

export function TabPane({
  name,
  tabs,
  padding,
  focused,
  children,
}: {
  name: Tab;
  tabs: Tabs;
  padding: number;
  focused: boolean;
  children: React.ReactNode;
}) {
  const { panes, resetScroll, tab, currentDay, safety } = tabs;
  const active = name === tab;
  const page = tabs.pages[name]!;
  const inSub = isSubpage(page);
  const subKey = `${page.mode}:${page.meal ?? ''}`;
  const layer = useRef<View>(null);

  const rootY = useRef(0);
  const subY = useRef(0);
  const prevSubKey = useRef(subKey);
  const prevDate = useRef(page.date);

  const bind = useCallback(
    (node: ScrollView | null) => {
      panes.current[name] = node;
    },
    [panes, name],
  );

  useLayoutEffect(() => {
    resetScroll.current[name] = () => {
      rootY.current = 0;
      subY.current = 0;
    };
    return () => {
      delete resetScroll.current[name];
    };
  }, [resetScroll, name]);

  useLayoutEffect(() => {
    const node = layer.current;
    if (Platform.OS !== 'web' || !(node instanceof HTMLElement)) return;
    if (!active && document.activeElement instanceof HTMLElement && node.contains(document.activeElement))
      document.activeElement.blur();
    node.inert = !active;
  }, [active]);

  useLayoutEffect(() => {
    rootY.current = 0;
    subY.current = 0;
  }, [currentDay, safety, page.resetKey]);

  // Switching the selected calendar day on Today updates the top hero cards, so bring Today to top.
  useLayoutEffect(() => {
    const dateChanged = prevDate.current !== page.date;
    prevDate.current = page.date;
    if (name === '今日' && !inSub && dateChanged) {
      rootY.current = 0;
      if (active) panes.current[name]?.scrollTo({ y: 0, animated: false });
    }
  }, [active, inSub, name, page.date, panes]);

  // Only reset subY when entering a new subpage. Root actions (changing date, toggling items)
  // preserve rootY so the user never experiences unexpected jumps to y = 0.
  useLayoutEffect(() => {
    const subChanged = prevSubKey.current !== subKey;
    prevSubKey.current = subKey;
    if (inSub && subChanged) {
      subY.current = 0;
    }
    if (active && subChanged) {
      const targetY = inSub ? subY.current : rootY.current;
      panes.current[name]?.scrollTo({ y: targetY, animated: false });
    }
  }, [active, inSub, subKey, name, panes]);

  // Restore exact saved scroll offset when switching back to an already-mounted tab
  useLayoutEffect(() => {
    if (!active) return;
    const targetY = inSub ? subY.current : rootY.current;
    panes.current[name]?.scrollTo({ y: targetY, animated: false });
  }, [active, name, panes, inSub, currentDay, safety, page.resetKey]);

  const content = <Freeze freeze={!active && page.mode !== 'session'}>{children}</Freeze>;
  const treeKey = `${currentDay}:${safety}:${page.resetKey}`;

  return (
    <View
      ref={layer}
      testID={'tab-' + name}
      style={{ flex: 1, display: active ? 'flex' : 'none' }}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    >
      <ScrollView
        ref={bind}
        testID={'scroll-' + name}
        scrollEventThrottle={16}
        onScroll={(event) => {
          if (!active) return;
          const offset = Math.max(0, event.nativeEvent.contentOffset.y);
          if (isSubpage(page)) subY.current = offset;
          else rootY.current = offset;
        }}
        contentContainerStyle={{ paddingHorizontal: padding, paddingBottom: 30, alignItems: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ width: '100%', maxWidth: name === '今日' ? 1112 : 760, gap: 14 }}>
          <TabActive.Provider value={active && focused}>
            {Platform.OS === 'web' ? (
              <WebContent active={active} key={treeKey}>
                {content}
              </WebContent>
            ) : (
              <React.Fragment key={treeKey}>{content}</React.Fragment>
            )}
          </TabActive.Provider>
        </View>
      </ScrollView>
    </View>
  );
}
