import React from 'react';
import { Modal, ScrollView, Text, View, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { defaultProfile } from '../../store/defaults';
import { Button, C, Card, Title, Hint, Link, between } from '../../ui';
import { diets, goals } from '../../utils/calculations';
import WelcomeView from './WelcomeView';
import SetupSteps from './SetupSteps';
import { initial, previewReducer } from './reducer';

type Props = { exit: () => void };

// A render error discards the entire run without touching the underlying session.
export default class PreviewHost extends React.Component<Props> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.exit();
  }
  render() {
    return this.state.failed ? null : <Run exit={this.props.exit} />;
  }
}

function Run({ exit }: Props) {
  const [state, send] = React.useReducer(previewReducer, initial);
  const reset = () => send({ type: 'reset' });
  React.useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.stopPropagation();
      event.preventDefault();
      exit();
    };
    document.addEventListener('keydown', escape, true);
    return () => document.removeEventListener('keydown', escape, true);
  }, [exit]);
  const draft = state.page === 'form' ? state.draft : null;
  return (
    <Modal presentationStyle="fullScreen" animationType="none" onRequestClose={exit}>
      <SafeAreaView accessibilityViewIsModal style={{ flex: 1, backgroundColor: C.bg }}>
        <View
          style={[between, { backgroundColor: C.mintSoft, paddingHorizontal: 16, gap: 8, minHeight: 52 }]}
        >
          <Text style={{ flex: 1, fontWeight: '700', fontSize: 15, color: C.ink }}>
            预览模式 · 仅用虚构资料
          </Text>
          <Link label="退出" onPress={exit} />
        </View>
        {state.page === 'welcome' ? (
          <WelcomeView
            embedded
            start={() => send({ type: 'start' })}
            preview={() => send({ type: 'example' })}
          />
        ) : state.page === 'example' || state.page === 'done' ? (
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              padding: 20,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Card style={{ width: '100%', maxWidth: 440 }}>
              {state.page === 'example' ? (
                <>
                  <Title>小满的一天 · 虚构示例</Title>
                  <Hint>训练　居家徒手 · 25 分钟</Hint>
                  <Hint>早餐　燕麦、牛奶和香蕉</Hint>
                  <Button label="返回" onPress={reset} />
                </>
              ) : (
                <>
                  <Title>建档预览完成</Title>
                  <Text style={{ fontSize: 17, color: C.ink }}>
                    {state.profile.name || '体验者'} · {goals[state.profile.goal]}
                  </Text>
                  <Hint>
                    训练偏好　每周 {state.profile.days} 天，每次 {state.profile.minutes} 分钟
                  </Hint>
                  <Hint>饮食偏好　{diets[state.profile.diet]}</Hint>
                  <Hint>仅展示本次填写结果，退出后清空。</Hint>
                  <Button label="再试一次" onPress={reset} />
                  <Button label="退出预览" variant="soft" onPress={exit} />
                </>
              )}
            </Card>
          </ScrollView>
        ) : (
          <SetupSteps
            creating
            preview
            draft={draft}
            leave={reset}
            agree={() => send({ type: 'agree', profile: defaultProfile() })}
            error={state.page === 'form' ? state.error : ''}
            next={(skip) => send({ type: 'next', skip })}
            back={() => send({ type: 'back' })}
            edit={(delta) => send({ type: 'edit', delta })}
            text={(field, raw) => send({ type: 'text', field, raw })}
            restrict={(area) => {
              const list = draft?.profile.restrictions ?? [];
              send({
                type: 'edit',
                delta: {
                  restrictions: list.includes(area) ? list.filter((x) => x !== area) : [...list, area],
                },
              });
            }}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}
