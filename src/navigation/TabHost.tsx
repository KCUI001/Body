import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Platform, ScrollView, View } from 'react-native';
import { Freeze } from 'react-freeze';
import type { Meal } from '../food/model';
import { useBody } from '../store/body';
import { today } from '../utils/date';

export type Tab = '今日' | '训练' | '饮食' | '身体' | '我的';
type Mode = 'week' | 'history' | 'session';
export type Page = { date: string; mode: Mode; meal?: Meal; revision: number; restoreRoot?: boolean };
type Pages = Partial<Record<Tab, Page>>;
const root = (date: string): Page => ({ date, mode: 'week', revision: 0 });
const isSubpage = (page: Page) => page.mode !== 'week' || !!page.meal;
const names = (pages: Pages) => Object.keys(pages) as Tab[];

function useTabs(initialNotice: string, dismissReceipt: () => void) {
  const paused = useBody((s) => s.paused);
  const blocked = useBody((s) => s.blocked);
  const risk = useBody((s) => s.risk);
  const [currentDay, setCurrentDay] = useState(today);
  const [pages, setPages] = useState<Pages>(() => ({ 今日: root(currentDay) }));
  const [tab, setTab] = useState<Tab>('今日');
  const [trainingResume, setTrainingResume] = useState(0);
  const [coach, ask] = useState(false);
  const [notice, notify] = useState(initialNotice);
  const panes = useRef<Partial<Record<Tab, ScrollView | null>>>({});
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
    // the bar behind a portal, even on the first frame before Modal.onShow sets role="dialog".
    if (Platform.OS === 'web' && document.querySelector('[role="dialog"], [data-testid="dialog-panel"]')) {
      const tab = selected.current;
      setPages((old) => ({ ...old, [tab]: { ...old[tab], revision: old[tab]!.revision + 1 } }));
    }
  }, [dismissReceipt]);

  const open = useCallback(
    (target: Tab, date = today(), mode: Mode = 'week', meal?: Meal) => {
      leave();
      // Opening the future meal plan hands that read-only preview to Food.
      // Home returns to its actionable day. Ordinary tab selection never does this.
      const now = today();
      const source = selected.current;
      const preview = source === '今日' && target === '饮食' && date > now;
      const resume = source === '今日' && target === '训练' && mode === 'session' && date === now;
      // Only an explicit resume cancels an unconfirmed early finish. Keep the page and scroll position.
      if (resume) setTrainingResume((value) => value + 1);
      setPages((old) => {
        if (resume && old.训练?.mode === 'session' && old.训练.date === date) return old;
        return {
          ...old,
          ...(preview && { 今日: root(now) }),
          [target]: {
            date,
            mode,
            meal,
            revision: (old[target]?.revision ?? 0) + 1,
            restoreRoot: target === source && mode === 'week' && !meal && isSubpage(old[source]!),
          },
        };
      });
      setTab(target);
    },
    [leave],
  );

  const select = (target: Tab) => {
    ask(false);
    if (target === tab && sub) return open(tab, page.date);
    leave();
    if (target === tab) panes.current[tab]?.scrollTo({ y: 0, animated: false });
    else {
      if (!pages[target]) setPages((old) => ({ ...old, [target]: root(today()) }));
      setTab(target);
    }
  };

  useLayoutEffect(() => {
    if (!paused && !blocked) return;
    Keyboard.dismiss();
    if (paused) ask(false);
    dismissReceipt();
    notify('');
    setPages((old) => {
      const next = { ...old };
      for (const name of names(old)) next[name] = root(old[name]!.date);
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
        setCurrentDay(d);
        setPages((old) => {
          const next = { ...old };
          for (const name of names(old)) {
            const p = old[name]!;
            const date = p.date === currentDay ? d : p.date;
            next[name] = { ...p, date, meal: undefined };
          }
          if (wasTraining) {
            next.训练 = root(d);
            next.今日 = root(d);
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
    trainingResume,
    page,
    sub,
    select,
    open,
    paused,
    blocked,
    risk,
    currentDay,
    coach,
    ask,
    notice,
    notify,
    panes,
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
// Only the inert pane and its scroll container stay in the document.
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
  const { panes, tab, currentDay, safety } = tabs;
  const active = name === tab;
  const page = tabs.pages[name]!;
  const layer = useRef<View>(null);
  const bind = useCallback(
    (node: ScrollView | null) => {
      panes.current[name] = node;
    },
    [panes, name],
  );
  const y = useRef(0);
  const rootY = useRef(0);
  useLayoutEffect(() => {
    const node = layer.current;
    if (Platform.OS !== 'web' || !(node instanceof HTMLElement)) return;
    if (!active && document.activeElement instanceof HTMLElement && node.contains(document.activeElement))
      document.activeElement.blur();
    node.inert = !active;
  }, [active]);
  useLayoutEffect(() => {
    rootY.current = 0;
  }, [currentDay, safety]);
  useLayoutEffect(() => {
    y.current = page.restoreRoot ? rootY.current : 0;
    if (!isSubpage(page)) rootY.current = y.current;
  }, [page]);
  useLayoutEffect(() => {
    if (active) panes.current[name]?.scrollTo({ y: y.current, animated: false });
  }, [active, name, panes, page.revision, currentDay, safety]);
  // Suspend store-driven renders in the hidden subtree. The session needs
  // the active context update to stop its own timer before going offscreen.
  const content = <Freeze freeze={!active && page.mode !== 'session'}>{children}</Freeze>;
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
          y.current = Math.max(0, event.nativeEvent.contentOffset.y);
          if (!isSubpage(page)) rootY.current = y.current;
        }}
        contentContainerStyle={{ paddingHorizontal: padding, paddingBottom: 30, alignItems: 'center' }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ width: '100%', maxWidth: name === '今日' ? 1112 : 760, gap: 14 }}>
          <TabActive.Provider value={active && focused}>
            {Platform.OS === 'web' ? (
              <WebContent active={active} key={currentDay + safety + page.revision}>
                {content}
              </WebContent>
            ) : (
              <React.Fragment key={currentDay + safety + page.revision}>{content}</React.Fragment>
            )}
          </TabActive.Provider>
        </View>
      </ScrollView>
    </View>
  );
}
