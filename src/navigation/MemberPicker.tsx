import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Check, ChevronDown, UserRound, UserRoundPlus, X } from 'lucide-react-native';
import { Dialog, useDialog } from '../components/Dialog';
import { useBody } from '../store/body';
import { C, Card, Hint, Tap, Title, between, row } from '../ui';

const colors = [
  [C.pale, C.blue],
  ['#DFF5ED', '#14745E'],
  ['#FFF0DE', '#985615'],
  ['#EFE9FD', '#704AB1'],
];

// Names are optional and need not be unique. Always use the member ID for operations.
function labels(members: { id: string; name: string }[]) {
  const names = members.map(({ name }, i) => name.trim() || '成员 ' + (i + 1));
  const taken = new Set(names);
  return members.map(({ id }, i) => {
    const name = names[i];
    let label = name;
    if (names.indexOf(name) !== names.lastIndexOf(name)) {
      let suffix = i + 1;
      do {
        label = name + ' · ' + suffix++;
      } while (taken.has(label));
      taken.add(label);
    }
    const initial = Array.from(members[i].name.trim())[0] || String(i + 1);
    return { id, label, initial, colors: colors[i % colors.length] };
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

type Member = ReturnType<typeof labels>[number];
function Portrait({ member }: { member?: Member }) {
  const [backgroundColor, color] = member?.colors ?? colors[0];
  return (
    <View
      style={{
        width: 42,
        height: 42,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 21,
        backgroundColor,
      }}
    >
      {member ? (
        <Text
          maxFontSizeMultiplier={1.25}
          numberOfLines={1}
          style={{ color, fontSize: 19, fontWeight: '700' }}
        >
          {member.initial}
        </Text>
      ) : (
        <UserRound color={color} size={22} />
      )}
    </View>
  );
}

export function MemberPicker({ side, setup }: { side: boolean; setup: () => void }) {
  const members = useBody((s) => s.members);
  const activeId = useBody((s) => s.activeId);
  const switching = useBody((s) => s.switching);
  const [open, setOpen] = useState(false);
  const list = labels(members);
  const current = list.find((item) => item.id === activeId);
  const name = current?.label ?? '示例体验';
  return (
    <>
      <Tap
        accessibilityLabel={'切换档案，当前为' + name}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        disabled={switching}
        style={[row, { minHeight: 46, minWidth: 46, gap: 10, paddingHorizontal: side ? 6 : 2 }]}
      >
        <Portrait member={current} />
        {side ? (
          <>
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: '700', color: C.ink }}>
                {name}
              </Text>
              <Text style={{ fontSize: 14, color: C.muted }}>切换档案</Text>
            </View>
            <ChevronDown color={C.muted} size={16} />
          </>
        ) : (
          <View
            style={{
              position: 'absolute',
              bottom: 0,
              right: 0,
              backgroundColor: 'white',
              padding: 2,
              borderRadius: 10,
            }}
          >
            <ChevronDown color={C.blue} size={13} strokeWidth={2.7} />
          </View>
        )}
      </Tap>
      {open && <MemberList list={list} setup={setup} close={() => setOpen(false)} />}
    </>
  );
}

function MemberList({ list, setup, close }: { list: Member[]; setup: () => void; close: () => void }) {
  const motion = useDialog(close);
  const activeId = useBody((s) => s.activeId);
  const beginMember = useBody((s) => s.beginMember);
  const switchMember = useBody((s) => s.switchMember);
  const switching = useBody((s) => s.switching);
  const demo = useBody((s) => s.demo);
  const hasDraft = useBody((s) => !!s.draft);
  const unsaved = useBody((s) => s.unsaved);
  const currentName = list.find((member) => member.id === activeId)?.label;
  const [error, setError] = useState(false);
  const busy = switching || motion.closing;
  async function select(id?: string) {
    if (busy || useBody.getState().switching) return;
    if (id === activeId) return motion.close();
    if (demo) return motion.dismiss(setup);
    setError(false);
    // Successful transitions replace the whole session, including this dialog.
    if (!(await (id ? switchMember(id) : beginMember()))) setError(true);
  }
  return (
    <Dialog motion={motion}>
      <Card style={{ width: '100%', maxWidth: 430, maxHeight: '94%', gap: 10 }}>
        <View style={between}>
          <Title style={{ fontSize: 21 }}>本机档案</Title>
          <Tap
            accessibilityLabel="关闭档案列表"
            onPress={motion.close}
            style={{ padding: 12, marginRight: -10 }}
          >
            <X size={20} color={C.muted} />
          </Tap>
        </View>
        {(error || unsaved) && (
          <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 15, lineHeight: 22 }}>
            {unsaved
              ? '有记录尚未保存，请关闭列表并重试保存。'
              : '未能打开档案。当前仍在使用「' + currentName + '」。请检查档案是否完整或已在其他窗口更改。'}
          </Text>
        )}
        <ScrollView contentContainerStyle={{ gap: 6 }}>
          {list.map((member) => {
            const current = member.id === activeId;
            return (
              <Tap
                key={member.id}
                accessibilityLabel={(current ? '当前档案，' : '切换到') + member.label}
                accessibilityState={{ selected: current }}
                disabled={busy || (unsaved && !current)}
                onPress={() => select(member.id)}
                style={[
                  row,
                  { gap: 12, padding: 12, borderRadius: 16, backgroundColor: current ? C.bg : 'white' },
                ]}
              >
                <Portrait member={member} />
                <Text style={{ flex: 1, color: C.ink, fontWeight: '600', fontSize: 17 }}>{member.label}</Text>
                {current && <Check color={C.blue} size={20} />}
              </Tap>
            );
          })}
          <Tap
            onPress={() => select()}
            disabled={busy || unsaved}
            style={[row, { gap: 12, padding: 12, minHeight: 60 }]}
          >
            <View style={{ width: 42, alignItems: 'center' }}>
              <UserRoundPlus size={23} color={C.blue} />
            </View>
            <Text style={{ fontSize: 17, fontWeight: '600', color: C.blue, flex: 1 }}>
              {demo ? (hasDraft ? '继续填写' : '建立我的档案') : '添加家人'}
            </Text>
          </Tap>
          <Hint style={{ paddingTop: 12, borderTopColor: C.line, borderTopWidth: 1 }}>
            {demo
              ? '先建立自己的档案，再添加家人。示例记录不会带入。'
              : '每个人的记录分开保存。使用这台设备的人都能切换查看，请先征得家人同意。'}
          </Hint>
        </ScrollView>
      </Card>
    </Dialog>
  );
}
