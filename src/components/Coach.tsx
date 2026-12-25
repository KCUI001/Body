import React, { useState } from 'react';
import { ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Dialog, useDialog } from './Dialog';
import { ArrowUp, ShieldAlert, Sparkles, X } from 'lucide-react-native';
import { useBody } from '../store/body';
import { useMemberLabel } from '../navigation/MemberPicker';
import { replaceCurrent } from '../training/model';
import { PortionSheet } from '../food/PortionSheet';
import type { Meal } from '../food/model';
import { answerFor, coachContext, questions, type Action, type Context, type Reply } from '../coach/model';
import { warnings } from '../utils/safety';
import { profileRisk } from '../utils/calculations';
import { today, dateLabel } from '../utils/date';
import { Button, C, Card, Title, Hint, Link, Tap, between, row, fieldStyle, radius } from '../ui';
import { StatusBanner } from './ui/StatusBanner';

export function StopNotice({ setup }: { setup: () => void }) {
  const profile = useBody((s) => s.profile);
  const risk = useBody((s) => s.risk);
  const patch = useBody((s) => s.patch);
  const [confirm, set] = useState(false);
  return (
    <Card>
      <ShieldAlert color={C.red} size={30} />
      <Title style={{ color: C.red }}>已暂停训练和饮食建议</Title>
      <Text accessibilityRole="alert" style={{ color: C.red, lineHeight: 24, fontSize: 16 }}>
        {warnings[risk || 'special']}
      </Text>
      <Hint>在「身体」查看或记录受限部位。</Hint>
      {profileRisk(profile) ? (
        <Button label="核对个人档案" variant="soft" onPress={setup} />
      ) : confirm ? (
        <View style={{ gap: 12 }}>
          <Hint>仍有不适请勿恢复。须经专业人员确认适合运动和饮食管理后再继续。</Hint>
          <Button label="已获专业确认，恢复计划" variant="soft" onPress={() => patch({ risk: null })} />
          <Link label="继续暂停" onPress={() => set(false)} />
        </View>
      ) : (
        <Link label="了解恢复条件" onPress={() => set(true)} />
      )}
    </Card>
  );
}
type Props = {
  close: () => void;
  page: string;
  date: string;
  notify: (notice: string) => void;
  eat: (day: string, m?: Meal) => void;
  train: (day: string) => void;
  setup: () => void;
};
type Portion = Extract<Action, { kind: 'portion' }> & { date: string };

type Answer = Reply & { question: string; basedOn: Context };
type Thread = { answer: Answer; details: boolean; text: string };

export default function Coach(props: Props) {
  const [date, setDate] = useState(props.date);
  const [thread, restore] = useState<Thread>();
  const [portion, select] = useState<Portion>();
  const blocked = useBody((s) => s.blocked);
  const paused = useBody((s) => s.paused);
  if (paused) return null;
  if (portion && !blocked && date === portion.date && date <= today())
    return (
      <PortionSheet
        fromCoach
        date={date}
        selection={portion}
        close={() => select(undefined)}
        saved={() => {
          props.close();
          props.eat(date);
          props.notify(date + ' · ' + portion.meal + ' 已记录');
        }}
      />
    );
  return (
    <Conversation
      key={date}
      {...props}
      date={date}
      thread={thread}
      reset={() => {
        restore(undefined);
        setDate(today());
      }}
      select={(p, t) => {
        restore(t);
        select(p);
      }}
    />
  );
}

function Conversation({
  close,
  page,
  date,
  eat,
  train,
  setup,
  select,
  thread,
  reset,
}: Props & { thread?: Thread; reset: () => void; select: (p: Portion, t: Thread) => void }) {
  // Finish the first dialog's exit before mounting the shared portion editor.
  const next = React.useRef<Portion>();
  const submitting = React.useRef(false);
  const motion = useDialog(() => {
    const portion = next.current;
    if (!portion) return close();
    const state = useBody.getState();
    if (state.blocked || state.paused || portion.date > today()) return close();
    if (answer) select(portion, { answer, details, text });
  });
  const profile = useBody((s) => s.profile);
  const training = useBody((s) => s.training);
  const food = useBody((s) => s.food);
  const blocked = useBody((s) => s.blocked);
  const demo = useBody((s) => s.demo);
  const { width } = useWindowDimensions();
  const now = today();
  const context = React.useMemo(
    () => coachContext(page, date, { profile, training, food }, now),
    [page, date, profile, training, food, now],
  );
  const ex = context.current?.exercise;
  const member = useMemberLabel();
  const empty =
    !training.logs[date] && !Object.values(food.log[date] ?? {}).some((entries) => entries?.length);
  const year = date.slice(0, 4) !== now.slice(0, 4) ? date.slice(0, 4) + '年' : '';
  const caption = [
    demo ? '示例' : member,
    (date === now ? '今天 ' : '') + year + dateLabel(date),
    page === '跟练' && ex ? '跟练 / ' + ex.name : (context.meal || date !== now) && page,
  ]
    .filter(Boolean)
    .join(' · ');
  const [text, change] = useState(thread?.text ?? '');
  const [answer, reply] = useState<Answer | undefined>(thread?.answer);
  const [details, expand] = useState(thread?.details ?? false);
  const pane = React.useRef<ScrollView>(null);
  const choices = questions(context).slice(0, context.meal || page === '跟练' ? 2 : 3);

  function send(q: string) {
    const state = useBody.getState();
    if (!q.trim() || state.blocked || state.paused || motion.closing) return;
    change('');
    pane.current?.scrollTo({ y: 0, animated: false });
    expand(false);
    if (answer?.source && /^(依据是什么|为什么|查看依据|依据|来源)[？?]?$/.test(q.trim())) {
      expand(true);
      return;
    }
    const basedOn = coachContext(page, date, state);
    const result = answerFor(q, basedOn);
    if (result.risk) {
      reply(undefined);
      state.stop(result.risk);
    } else reply({ ...result, question: q, basedOn });
  }

  function adopt() {
    const state = useBody.getState();
    if (!answer?.action || state.blocked || state.paused || submitting.current || motion.closing) return;
    // All store edits replace immutable snapshots. Refresh a stale answer instead of
    // applying it to a different set, food, meal or local day.
    const { basedOn, action } = answer;
    if (
      today() !== basedOn.now ||
      state.profile !== basedOn.profile ||
      state.training !== basedOn.training ||
      state.food !== basedOn.food
    ) {
      send(answer.question);
      return;
    }
    // A second press may arrive after the synchronous swap and before the closing render.
    submitting.current = true;
    switch (action.kind) {
      case 'portion':
        motion.submit(() => {
          next.current = { ...action, date };
        });
        break;
      case 'eat':
        motion.dismiss(() => eat(date, action.meal));
        break;
      case 'train':
        motion.dismiss(() => train(date));
        break;
      case 'swap':
        motion.submit(
          () => state.patch({ training: replaceCurrent(state.profile, state.training, date) }),
          () => train(date),
        );
        break;
    }
  }

  return (
    <Dialog motion={motion}>
      <View
        style={{
          maxWidth: 500,
          width: '100%',
          maxHeight: '96%',
          backgroundColor: C.surface,
          paddingVertical: 18,
          paddingHorizontal: width < 360 ? 14 : 20,
          gap: 12,
          borderRadius: radius.lg,
        }}
      >
        <View style={between}>
          <View style={[row, { gap: 9 }]}>
            <Sparkles color={C.blue} size={22} />
            <Title>问教练</Title>
          </View>
          <Tap accessibilityLabel="关闭教练" hitSlop={10} onPress={motion.close}>
            <X size={23} color={C.ink} />
          </Tap>
        </View>
        <ScrollView ref={pane} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
          {blocked ? (
            <StopNotice setup={() => motion.dismiss(setup)} />
          ) : (
            <>
              <View style={{ gap: 4 }}>
                <Hint>{caption}</Hint>
                {date > now ? (
                  <Hint>未来日期只读，不能记餐。</Hint>
                ) : (
                  empty && <Hint>当天暂无训练或饮食记录。</Hint>
                )}
                {date !== now && <Link label="切回今天" onPress={reset} />}
              </View>
              {answer ? (
                <View style={{ gap: 12 }}>
                  <Hint>你问：{answer.question}</Hint>
                  {answer.warning && <StatusBanner tone="danger" text={answer.warning} />}
                  <Text style={{ fontSize: 16, color: C.ink, lineHeight: 26 }}>{answer.text}</Text>
                  {answer.action && (
                    <Button label={answer.action.label} disabled={!!text.trim()} onPress={adopt} />
                  )}
                  {details && answer.source && <Hint>{answer.source}</Hint>}
                  <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
                    {answer.source && (
                      <Tap
                        style={{ justifyContent: 'center', minHeight: 44 }}
                        accessibilityState={{ expanded: details }}
                        onPress={() => expand(!details)}
                      >
                        <Text style={{ fontSize: 16, color: C.blue }}>
                          {details ? '收起依据' : '查看依据'}
                        </Text>
                      </Tap>
                    )}
                    <Tap
                      style={{ justifyContent: 'center', minHeight: 44 }}
                      onPress={() => {
                        reply(undefined);
                        pane.current?.scrollTo({ y: 0, animated: false });
                      }}
                    >
                      <Text style={{ fontSize: 16, color: C.blue }}>换个问题</Text>
                    </Tap>
                  </View>
                </View>
              ) : (
                <>
                  {(context.meal || page === '饮食') && date <= now && (
                    <Hint>输入完整食物名，核对份量后记录。</Hint>
                  )}
                  <View style={{ gap: 8, flexDirection: 'row', flexWrap: 'wrap' }}>
                    {choices.map((q) => (
                      <Tap
                        key={q}
                        onPress={() => send(q)}
                        style={{
                          maxWidth: '100%',
                          minHeight: 44,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                          borderRadius: radius.full,
                          backgroundColor: C.pale,
                        }}
                      >
                        <Text style={{ color: C.blueStrong, fontSize: 15, fontWeight: '500' }}>{q}</Text>
                      </Tap>
                    ))}
                  </View>
                </>
              )}
              <Hint style={{ fontSize: 12 }}>本机问答不留存对话 · 急症请立即就医</Hint>
            </>
          )}
        </ScrollView>
        {!blocked && (
          <View style={[row, { gap: 10 }]}>
            <TextInput
              style={[fieldStyle, { flex: 1 }]}
              value={text}
              maxLength={300}
              onChangeText={change}
              placeholder="问训练或饮食"
              placeholderTextColor={C.muted}
              accessibilityLabel="教练问题"
              onSubmitEditing={() => send(text)}
              returnKeyType="send"
            />
            <Tap
              accessibilityLabel="发送问题"
              disabled={!text.trim()}
              style={{ padding: 11, backgroundColor: C.blue, borderRadius: 24 }}
              onPress={() => send(text)}
            >
              <ArrowUp color="white" size={22} />
            </Tap>
          </View>
        )}
      </View>
    </Dialog>
  );
}
