import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, Plus, UserRound } from 'lucide-react-native';
import { Avatar, resolveAvatarId } from '../components/Avatars';
import { useWebDialog } from '../components/Dialog';
import { EASE_OUT, Motion, nativeDriver } from '../components/Motion';
import { useBody } from '../store/body';
import { memberRole, type Member } from '../store/family';
import { between, C, radius, row, shadows } from '../ui';
import { OpenTab } from './TabHost';

// Names are optional and need not be unique. Always use the member ID for operations.
function labels(members: Member[]) {
  const names = members.map(({ name }, i) => name.trim() || '成员 ' + (i + 1));
  const taken = new Set(names);
  return members.map(({ id, avatarId }, i) => {
    const name = names[i];
    let label = name;
    if (names.indexOf(name) !== names.lastIndexOf(name)) {
      let suffix = i + 1;
      do {
        label = name + ' · ' + suffix++;
      } while (taken.has(label));
      taken.add(label);
    }
    return { id, name, label, suffix: label.slice(name.length), avatarId: resolveAvatarId(avatarId, id) };
  });
}

export function useMemberLabel() {
  const members = useBody((s) => s.members);
  const activeId = useBody((s) => s.activeId);
  const demo = useBody((s) => s.demo);
  return React.useMemo(
    () => (demo ? '建档草稿' : (labels(members).find((item) => item.id === activeId)?.label ?? '当前成员')),
    [demo, members, activeId],
  );
}

type Item = ReturnType<typeof labels>[number];
type Anchor = React.RefObject<View>;
type Dismiss = (after?: () => void) => void;

function MemberTrigger({
  anchor,
  current,
  open,
  show,
}: {
  anchor: Anchor;
  current?: Item;
  open: boolean;
  show: () => void;
}) {
  const switching = useBody((s) => s.switching);
  const name = current?.label ?? '示例体验';
  return (
    <Pressable
      ref={anchor}
      accessibilityRole="button"
      accessibilityLabel={'切换档案，当前为' + name}
      aria-expanded={open}
      accessibilityState={{ expanded: open }}
      disabled={switching}
      onPress={show}
      style={[row, { gap: 10, flexShrink: 1, minWidth: 0 }]}
    >
      <Avatar id={resolveAvatarId(current?.avatarId, current?.id ?? null)} size={44} />
      <View style={{ gap: 3, minWidth: 0, flexShrink: 1 }}>
        <View style={[row, { minWidth: 0 }]}>
          <Text numberOfLines={1} style={[s.name, { flexShrink: 1, minWidth: 0 }]}>
            {current?.name ?? '小满'}
          </Text>
          {!!current?.suffix && (
            <Text numberOfLines={1} style={[s.name, { flexShrink: 0 }]}>
              {current.suffix}
            </Text>
          )}
          <Text style={{ color: C.ink, fontSize: 12, marginLeft: 5 }}>▼</Text>
        </View>
        <View style={[row, s.badge]}>
          <UserRound size={13} color={C.badgeMintText} />
          <Text style={{ fontSize: 12, color: C.badgeMintText, fontWeight: '600', flexShrink: 1 }}>
            {current ? memberRole(current.id) : '示例体验'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export function MemberPicker({ setup, profile = false }: { setup: () => void; profile?: boolean }) {
  const members = useBody((s) => s.members);
  const activeId = useBody((s) => s.activeId);
  const list = labels(members);
  const current = list.find((item) => item.id === activeId);
  const [open, setOpen] = useState(false);
  const anchor = useRef<View>(null);
  const { active } = React.useContext(Motion);
  const session = useBody((s) => s.sessionKey);
  const openTab = React.useContext(OpenTab);
  useEffect(() => {
    if (profile || !session || Platform.OS !== 'web') return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled && document.activeElement === document.body) anchor.current?.focus();
    });
    return () => {
      cancelled = true;
    };
  }, [profile, session]);
  const close = useCallback(() => {
    setOpen(false);
  }, []);
  const show = () => {
    Keyboard.dismiss();
    setOpen(true);
  };
  return (
    <>
      {profile ? (
        <Pressable
          ref={anchor}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={show}
          style={[between, { minHeight: 44, gap: 8 }]}
        >
          <Text style={s.name}>家人管理</Text>
          <ChevronRight color={C.blue} size={20} />
        </Pressable>
      ) : (
        <MemberTrigger anchor={anchor} current={current} open={open} show={show} />
      )}
      {open && (
        <AnchoredPopover anchor={anchor} close={close}>
          {(dismiss, closing) => (
            <MemberList
              list={list}
              manage={() => openTab?.('我的')}
              setup={() => {
                active.current = anchor;
                try {
                  setup();
                } finally {
                  active.current = null;
                }
              }}
              dismiss={dismiss}
              closing={closing}
            />
          )}
        </AnchoredPopover>
      )}
    </>
  );
}

type Rect = { x: number; y: number; width: number; height: number };
function measure(view: View, done: (rect: Rect) => void) {
  if (Platform.OS === 'web' && view instanceof HTMLElement) done(view.getBoundingClientRect());
  else view.measureInWindow((x, y, width, height) => done({ x, y, width, height }));
}

function AnchoredPopover({
  anchor,
  close,
  children,
}: {
  anchor: Anchor;
  close: () => void;
  children: (dismiss: Dismiss, closing: React.MutableRefObject<boolean>) => React.ReactNode;
}) {
  const host = useRef<View>(null);
  const seq = useRef(0);
  const [layout, setLayout] = useState<{
    width: number;
    left: number;
    top: number;
    maxHeight: number;
    ax: number;
  }>();
  const [panelHeight, setPanelHeight] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const closing = useRef(false);
  const { reduced } = React.useContext(Motion);
  const { width, height, fontScale } = useWindowDimensions();

  // SafeAreaView places the measured host inside the insets, including the margin.
  const remeasure = useCallback(() => {
    const token = ++seq.current;
    const button = anchor.current,
      container = host.current;
    if (!button) return close();
    if (!container) return;
    measure(container, (h) =>
      measure(button, (a) => {
        if (token !== seq.current || closing.current) return;
        if (!a.width || !a.height || !anchor.current || a.y + a.height <= 0 || a.x + a.width <= 0)
          return close();
        if (!h.width || !h.height) return;
        const keyboardTop =
          Platform.OS === 'web' ? window.visualViewport?.height : Keyboard.metrics()?.screenY;
        const bottom = Math.min(h.height, (keyboardTop ?? Infinity) - h.y - 12);
        if (bottom <= 0) return Keyboard.dismiss();
        const w = Math.min(288, h.width);
        const x = a.x - h.x;
        const left = Math.max(0, Math.min(x, h.width - w));
        const below = a.y - h.y + a.height + 6;
        if (bottom - below < 112) Keyboard.dismiss();
        const top = bottom - below < 112 ? 0 : Math.max(0, below);
        setLayout({ width: w, left, top, maxHeight: bottom - top, ax: x + 22 - left });
      }),
    );
  }, [anchor, close]);

  useLayoutEffect(() => {
    remeasure();
    const viewport = Platform.OS === 'web' ? window.visualViewport : null;
    viewport?.addEventListener('resize', remeasure);
    const show = Keyboard.addListener('keyboardDidShow', remeasure);
    const hide = Keyboard.addListener('keyboardDidHide', remeasure);
    const observer =
      Platform.OS === 'web' && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(remeasure) : null;
    if (observer && anchor.current instanceof HTMLElement) observer.observe(anchor.current);
    return () => {
      seq.current++;
      observer?.disconnect();
      viewport?.removeEventListener('resize', remeasure);
      show.remove();
      hide.remove();
    };
  }, [remeasure, width, height, fontScale, anchor]);

  const ready = panelHeight > 0;
  useLayoutEffect(() => {
    if (!ready || closing.current) return;
    if (reduced) progress.setValue(1);
    else
      Animated.timing(progress, {
        toValue: 1,
        duration: 180,
        easing: EASE_OUT,
        useNativeDriver: nativeDriver,
      }).start();
    if (Platform.OS !== 'web') return;
    const container = host.current;
    if (!(container instanceof HTMLElement)) return;
    const items = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[role="button"]:not([aria-disabled="true"])'));
    const frame = requestAnimationFrame(() => {
      const buttons = items();
      (buttons.find((b) => b.getAttribute('aria-selected') === 'true') ?? buttons[0])?.focus();
    });
    function move(e: KeyboardEvent) {
      if (!['ArrowDown', 'ArrowUp', 'Tab'].includes(e.key)) return;
      e.preventDefault();
      const buttons = items();
      const index = buttons.indexOf(document.activeElement as HTMLElement);
      const delta = e.key === 'ArrowUp' || e.shiftKey ? -1 : 1;
      buttons[(index + delta + buttons.length) % buttons.length]?.focus();
    }
    document.addEventListener('keydown', move, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', move, true);
    };
  }, [ready, reduced, progress]);
  useEffect(() => () => progress.stopAnimation(), [progress]);

  const dismiss: Dismiss = (after) => {
    if (closing.current || useBody.getState().switching) return;
    closing.current = true;
    const finish = () => {
      close();
      after?.();
    };
    if (reduced || !ready) return finish();
    Animated.timing(progress, {
      toValue: 0,
      duration: 120,
      easing: EASE_OUT,
      useNativeDriver: nativeDriver,
    }).start(({ finished }) => {
      if (finished) finish();
    });
  };
  const from = (value: number, end = 0) =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [value, end] });
  const requestClose = () => dismiss();
  useWebDialog(requestClose, anchor);
  return (
    <Modal
      transparent
      statusBarTranslucent
      animationType="none"
      onShow={remeasure}
      onRequestClose={Platform.OS === 'web' ? undefined : requestClose}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="关闭档案列表"
        onPress={() => dismiss()}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={{ flex: 1 }} pointerEvents="box-none" accessibilityViewIsModal>
        <View
          ref={host}
          collapsable={false}
          pointerEvents="box-none"
          onLayout={remeasure}
          style={{ flex: 1, margin: 12 }}
        >
          {layout && (
            <Animated.View
              pointerEvents={ready ? 'auto' : 'none'}
              style={{
                position: 'absolute',
                width: layout.width,
                left: layout.left,
                top: layout.top,
                maxHeight: layout.maxHeight,
                opacity: progress,
                transform: [
                  { translateX: from(0.04 * (layout.ax - layout.width / 2)) },
                  { translateY: from(-0.02 * panelHeight) },
                ],
              }}
            >
              <Animated.View
                testID="member-popover"
                onLayout={(e) => setPanelHeight(e.nativeEvent.layout.height)}
                style={[s.panel, { maxHeight: layout.maxHeight, transform: [{ scale: from(0.96, 1) }] }]}
              >
                {children(dismiss, closing)}
              </Animated.View>
            </Animated.View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function MemberList({
  list,
  manage,
  setup,
  dismiss,
  closing,
}: {
  list: Item[];
  manage: () => void;
  setup: () => void;
  dismiss: Dismiss;
  closing: React.MutableRefObject<boolean>;
}) {
  const activeId = useBody((s) => s.activeId);
  const switching = useBody((s) => s.switching);
  const demo = useBody((s) => s.demo);
  const hasDraft = useBody((s) => !!s.draft);
  const paused = useBody((s) => s.paused);
  const unsaved = useBody((s) => s.unsaved);
  const [error, setError] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const currentName = list.find((item) => item.id === activeId)?.label;
  const add = demo ? (hasDraft ? '继续填写' : '建立我的档案') : '添加家人';
  async function select(id?: string) {
    const state = useBody.getState();
    if (closing.current || state.switching || state.activeId !== activeId) return;
    if (id && id === activeId) return dismiss(manage);
    if (state.unsaved) return;
    if (demo) return dismiss(setup);
    setError(false);
    if (!(await (id ? state.switchMember(id) : state.beginMember()))) setError(true);
  }
  return (
    <ScrollView ref={scroll} style={{ borderRadius: 18 }} contentContainerStyle={{ paddingHorizontal: 14 }}>
      {(error || unsaved) && (
        <Text
          accessibilityRole="alert"
          onLayout={() => scroll.current?.scrollTo({ y: 0, animated: false })}
          style={{ color: C.popoverAlert, fontSize: 14, paddingVertical: 12 }}
        >
          {unsaved
            ? '有记录尚未保存，请关闭列表并重试保存。'
            : '未能打开档案。当前仍在使用「' +
              currentName +
              '」。若其他窗口更改过档案，请确认已保存并' +
              (Platform.OS === 'web' ? '刷新' : '重新打开') +
              '后重试。'}
        </Text>
      )}
      {paused && (
        <Text style={s.explanation}>当前档案已暂停。可在「我的」隐私设置重新启用，或切换家人。</Text>
      )}
      {list.map((member) => {
        const current = member.id === activeId;
        return (
          <Pressable
            key={member.id}
            accessibilityRole="button"
            accessibilityLabel={current ? '当前档案，' + member.label + '，管理' : '切换到' + member.label}
            aria-selected={current}
            accessibilityState={{ selected: current }}
            disabled={switching || (unsaved && !current)}
            onPress={() => select(member.id)}
            style={s.entry}
          >
            <Avatar id={member.avatarId} size={36} />
            <View style={[row, { flex: 1, minWidth: 0, flexWrap: 'wrap', gap: 6 }]}>
              <Text style={s.memberName}>{member.label}</Text>
              {memberRole(member.id) === '主用户' && (
                <View style={[row, s.owner]}>
                  <UserRound size={13} color={C.popoverAccent} />
                  <Text style={{ color: C.popoverAccent, fontSize: 12 }}>主用户</Text>
                </View>
              )}
            </View>
            <Text style={s.entryAction}>{current ? '管理' : '切换'}</Text>
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={add}
        disabled={switching || unsaved}
        onPress={() => select()}
        style={s.entry}
      >
        <View style={{ width: 36, alignItems: 'center' }}>
          <Plus size={21} color="white" />
        </View>
        <Text style={{ color: C.onPrimary, fontSize: 16, flex: 1 }}>{add}</Text>
      </Pressable>
      <Text style={s.explanation}>
        {demo
          ? '先建立自己的档案，再添加家人。示例记录不会带入。'
          : '每个人的记录分开保存。使用这台设备的人都能切换查看，请先征得家人同意。'}
      </Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  name: { fontSize: 18, fontWeight: '700', color: C.ink },
  entryAction: { color: C.popoverAccent, fontSize: 15, fontWeight: '600', flexShrink: 0 },
  explanation: { fontSize: 13, color: C.popoverMuted, paddingVertical: 12 },
  memberName: {
    color: C.onPrimary,
    fontSize: 17,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
    ...(Platform.OS === 'web' && { overflowWrap: 'anywhere' }),
  },
  badge: {
    alignSelf: 'flex-start',
    gap: 3,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: C.badgeMintBorder,
    backgroundColor: C.badgeMintBg,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  panel: {
    borderRadius: radius.lg,
    backgroundColor: C.popoverBg,
    ...shadows.popover,
  },
  entry: {
    ...row,
    gap: 10,
    minHeight: 54,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.popoverBorder,
  },
  owner: {
    gap: 3,
    borderColor: C.popoverOwnerBorder,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
});
