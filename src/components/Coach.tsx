import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowUp, ShieldAlert, Sparkles, X } from 'lucide-react-native';
import { useBody } from '../store/body';
import { currentExercise, getSession, replaceCurrent } from '../training/model';
import { Meal, totals, meals } from '../food/model';
import { riskOf, warnings, medicalQuestion, ruleVersion } from '../utils/safety';
import { targetsFor, profileRisk } from '../utils/calculations';
import { today, dateLabel } from '../utils/date';
import { Button, C, Card, Title, Hint, Link, Tap, between, row, fieldStyle } from '../ui';

export function StopNotice({ setup }: { setup: () => void }) {
  const { profile, risk, patch } = useBody();
  const [confirm, set] = useState(false);
  return (
    <Card>
      <ShieldAlert color={C.red} size={30} />
      <Title style={{ color: C.red }}>已暂停训练和饮食建议</Title>
      <Text accessibilityRole="alert" style={{ color: C.red, lineHeight: 26, fontSize: 17 }}>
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
  eat: (m?: Meal) => void;
  train: () => void;
  setup: () => void;
};
type Reply = { text: string; source: string; action?: string; run?: () => void };
export default function Coach({ close, page, date, eat, train, setup }: Props) {
  const { profile, training, food, stop, patch, blocked, demo } = useBody();
  const session = getSession(profile, training, date);
  const ex = currentExercise(profile, training, date);
  const [text, change] = useState('');
  const [answer, reply] = useState<Reply>();
  const [question, ask] = useState('');
  const [details, expand] = useState(false);
  const pane = React.useRef<ScrollView>(null);
  const exercise = ex ? ex.name + '怎么做？' : '查看训练安排';
  const choices = [
    date === today() ? '今天还剩多少热量？' : '这天的营养目标',
    exercise,
    ...(ex ? ['想换个动作'] : []),
    '训练量怎么调？',
  ];
  if (page !== '饮食' && !page.startsWith('记录')) choices.unshift(choices.splice(1, 1)[0]);
  function send(q: string) {
    if (!q.trim() || blocked) return;
    change('');
    pane.current?.scrollTo({ y: 0, animated: false });
    ask(q);
    expand(false);
    const risk = riskOf(q);
    if (risk) {
      stop(risk);
      reply(undefined);
      return;
    }
    const source = 'Body 资料库 / 健身与力量训练 · 核心动作技术，结合本次课程';
    if (medicalQuestion(q))
      return reply({
        text: '我无法诊断、开药或判断是否需要就医。请咨询医生，正在运动请先停下。',
        source: 'Body 资料库 / 运动损伤预防 · 风险筛查',
      });
    const requested = session.exercises.find((x) => q.includes(x.name));
    if (requested && !/换|替代/.test(q))
      return reply({
        text:
          requested.name +
          '主要练' +
          requested.muscle +
          '。' +
          requested.tip +
          ' ' +
          requested.mistake +
          ' 安排 ' +
          requested.sets +
          ' 组，每组 ' +
          requested.reps +
          ' ' +
          requested.unit +
          '。',
        source,
        action: '查看训练',
        run: train,
      });
    if (/训练量|疲劳|加量|减量|太累|轻松/.test(q))
      return reply({
        text: '按最近两次的完成度和疲劳感调整。只有一次记录时维持原计划。可在训练日志查看原因或撤销。',
        source: 'Body 训练计划 / 反馈调整规则',
        action: '查看训练',
        run: train,
      });
    if (/吃|饮食|热量|千卡|营养|餐|碳水|蛋白|脂肪|食物/.test(q)) {
      const target = targetsFor(profile, session.rest),
        sum = totals(food, date);
      const meal: Meal = /早/.test(q)
        ? '早餐'
        : /午/.test(q)
          ? '午餐'
          : /晚/.test(q)
            ? '晚餐'
            : meals.find((m) => !food.log[date]?.[m]?.length) || '加餐';
      const text = target
        ? '目标 ' +
          target.kcal +
          ' 千卡，已记录 ' +
          sum.kcal +
          ' 千卡。' +
          (sum.kcal > target.kcal
            ? '已超出参考值，无需刻意补偿。'
            : '还剩 ' +
              (target.kcal - sum.kcal) +
              ' 千卡，蛋白质还差 ' +
              Math.round(Math.max(0, target.protein - sum.protein)) +
              ' 克。')
        : '已记录 ' + sum.kcal + ' 千卡。暂无法估算每日目标。';
      return reply({
        text,
        source: 'Body 资料库 / 营养学 · Mifflin-St Jeor 公式，以及本机饮食记录。估算方法见「我的」。',
        action: date > today() ? '查看饮食目标' : '记录' + meal,
        run: () => eat(meal),
      });
    }
    if (ex && /换|替代|别的/.test(q))
      return reply({
        text: ex.name + '可以换成' + ex.alternative + '。' + ex.reason,
        source,
        action: date === today() ? '换成' + ex.alternative : undefined,
        run: () => {
          patch({ training: replaceCurrent(profile, training, date) });
          train();
        },
      });
    if (
      /今天练|训练安排|练什么|当前动作|怎么练|这节课|运动计划|训练计划/.test(q) ||
      (ex && q.includes(ex.name))
    )
      return reply({
        text: ex
          ? session.title +
            '，约 ' +
            session.minutes +
            ' 分钟。当前动作是' +
            ex.name +
            '，主要练' +
            ex.muscle +
            '。' +
            ex.tip +
            ' ' +
            ex.mistake
          : session.note || '这节课已记录。',
        source,
        action: '查看训练',
        run: train,
      });
    reply({
      text: '我暂时答不上来。试试问动作要领或剩余热量。',
      source: '仅查找本机课程和饮食记录，未连接在线模型。',
    });
  }
  return (
    <Modal visible animationType="fade" transparent onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#111C375F' }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, padding: 14, alignItems: 'center', justifyContent: 'center' }}
        >
          <View
            style={{
              maxWidth: 500,
              width: '100%',
              maxHeight: '98%',
              backgroundColor: 'white',
              padding: 20,
              gap: 14,
              borderRadius: 22,
            }}
          >
            <View style={between}>
              <View style={[row, { gap: 9 }]}>
                <Sparkles color={C.blue} size={22} />
                <Title>问教练</Title>
              </View>
              <Tap accessibilityLabel="关闭教练" hitSlop={10} onPress={close}>
                <X size={23} color={C.ink} />
              </Tap>
            </View>
            <ScrollView ref={pane} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
              {blocked ? (
                <StopNotice
                  setup={() => {
                    close();
                    setup();
                  }}
                />
              ) : (
                <>
                  <Hint>
                    {demo ? '示例 · ' : ''}
                    {dateLabel(date)}　{page}
                    {page === '跟练' && ex ? ' / ' + ex.name : ''}
                  </Hint>
                  {answer ? (
                    <View style={{ gap: 12 }}>
                      <Text style={{ fontSize: 16, color: C.blue, fontWeight: '600', lineHeight: 24 }}>
                        {question}
                      </Text>
                      <Text style={{ fontSize: 16, color: C.ink, lineHeight: 26 }}>{answer.text}</Text>
                      {details && (
                        <Hint>
                          {answer.source}　版本 {ruleVersion}
                        </Hint>
                      )}
                      {answer.action && (
                        <Button
                          label={answer.action}
                          onPress={() => {
                            close();
                            answer.run?.();
                          }}
                        />
                      )}
                      <View style={[between, { flexWrap: 'wrap', gap: 8 }]}>
                        <Tap
                          style={{ justifyContent: 'center', minHeight: 44 }}
                          accessibilityState={{ expanded: details }}
                          onPress={() => expand(!details)}
                        >
                          <Text style={{ fontSize: 16, color: C.blue }}>
                            {details ? '收起依据' : '查看依据'}
                          </Text>
                        </Tap>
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
                    <View style={{ gap: 8, flexDirection: 'row', flexWrap: 'wrap' }}>
                      {choices.map((q) => (
                        <Tap
                          key={q}
                          onPress={() => send(q)}
                          style={{
                            maxWidth: '100%',
                            minHeight: 44,
                            paddingHorizontal: 13,
                            paddingVertical: 12,
                            borderRadius: 15,
                            backgroundColor: C.pale,
                          }}
                        >
                          <Text style={{ color: '#254FBF', fontSize: 16 }}>{q}</Text>
                        </Tap>
                      ))}
                    </View>
                  )}
                  <Hint>本机问答，不上传、不保存。非医疗建议，急症请联系当地急救服务。</Hint>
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
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
