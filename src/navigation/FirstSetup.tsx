import React, { useEffect, useState } from 'react';
import { BackHandler, Platform, ScrollView, Text } from 'react-native';
import { Dialog, useDialog } from '../components/Dialog';
import SetupScreen from '../screens/SetupScreen';
import type { ProfileReceipt } from '../screens/profileReceipt';
import { useBody } from '../store/body';
import { Button, C, Card, Hint, Title } from '../ui';

// The first profile has no page behind it. A new relative can return to the
// previous member, but only after explicitly discarding any saved draft.
export default function FirstSetup({
  back,
  finish,
}: {
  back: () => void;
  finish: (result: ProfileReceipt | null) => void;
}) {
  const adding = useBody((s) => s.adding);
  const hasDraft = useBody((s) => !!s.draft);
  const cancelMember = useBody((s) => s.cancelMember);
  const switching = useBody((s) => s.switching);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState(false);
  async function leave() {
    if (!(await cancelMember({ discardUnsaved: confirm && hasDraft }))) {
      setConfirm(true);
      setError(true);
    }
  }
  function close() {
    if (switching || confirm) return;
    if (!adding) back();
    else if (hasDraft) setConfirm(true);
    else void leave();
  }
  const latestClose = React.useRef(close);
  React.useLayoutEffect(() => {
    latestClose.current = close;
  });
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      latestClose.current();
      return true;
    });
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) latestClose.current();
    };
    // Web TextInput stops bubbling key events. Dialog captures first at window.
    if (Platform.OS === 'web') document.addEventListener('keydown', escape, true);
    return () => {
      back.remove();
      if (Platform.OS === 'web') document.removeEventListener('keydown', escape, true);
    };
  }, []);
  return (
    <>
      <SetupScreen adding={adding} close={close} finish={finish} />
      {confirm && (
        <DiscardDraft
          hasDraft={hasDraft}
          error={error}
          close={() => {
            setConfirm(false);
            setError(false);
          }}
          leave={leave}
          busy={switching}
        />
      )}
    </>
  );
}

function DiscardDraft({
  hasDraft,
  error,
  close,
  leave,
  busy,
}: {
  hasDraft: boolean;
  error: boolean;
  close: () => void;
  leave: () => void;
  busy: boolean;
}) {
  const motion = useDialog(close);
  return (
    <Dialog motion={motion}>
      <Card style={{ width: '100%', maxWidth: 420, maxHeight: '94%' }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16 }}>
          <Title>{hasDraft ? '放弃添加这位家人？' : '返回原档案'}</Title>
          {hasDraft && <Hint>这次填写的草稿会被删除，已建好的档案不会受影响。</Hint>}
          {error && (
            <Text accessibilityRole="alert" style={{ color: C.red }}>
              无法返回原档案，请检查本机存储和其他窗口的更改。重新打开时只会恢复已保存的资料。
            </Text>
          )}
          <Button label="继续填写" onPress={motion.close} disabled={busy} />
          <Button label={hasDraft ? '放弃添加' : '重试返回'} variant="soft" onPress={leave} disabled={busy} />
        </ScrollView>
      </Card>
    </Dialog>
  );
}
