import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Brand } from '../../components/Brand';
import { FigureStyle, Button, C, Hint, Tap } from '../../ui';
import { steps } from '../../utils/calculations';
import { PrivacyDetails } from './ConsentBlock';

type Props = {
  start: () => void;
  preview: () => void;
  draftStep?: number;
  legacy?: boolean;
  unsaved?: boolean;
  embedded?: boolean;
};
export default function WelcomeView({ start, preview, draftStep, legacy, unsaved, embedded }: Props) {
  React.useContext(FigureStyle);
  const [details, show] = React.useState(false);
  return (
    <SafeAreaView edges={embedded ? [] : undefined} style={{ flex: 1, backgroundColor: C.surface }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', padding: 20 }}>
        <View
          style={{
            width: '100%',
            maxWidth: 420,
            flexGrow: 1,
            justifyContent: 'center',
            gap: 12,
            paddingVertical: 24,
          }}
        >
          {/* Brand includes a horizontal wordmark. Frame only its square mark above the bilingual title. */}
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            aria-hidden
            style={{
              alignSelf: 'center',
              alignItems: 'flex-start',
              justifyContent: 'center',
              width: 92,
              height: 92,
              overflow: 'hidden',
            }}
          >
            <Brand size={92} />
          </View>
          <Text
            accessibilityRole="header"
            style={{ fontWeight: '800', fontSize: 36, textAlign: 'center', color: C.ink }}
          >
            Body 波弟
          </Text>
          <Hint style={{ fontSize: 18, lineHeight: 28, textAlign: 'center', marginBottom: 28 }}>
            {legacy
              ? '找到旧版档案，点「继续填写」可核对并沿用。'
              : draftStep !== undefined
                ? '上次填到「' + steps[draftStep] + '」，从这里接着来。'
                : '今天练什么，吃什么？'}
          </Hint>
          {unsaved && <Hint style={{ color: C.red }}>草稿未写入，请检查本机存储空间。</Hint>}
          <Button
            label={draftStep !== undefined || legacy ? '继续填写' : '开始建档'}
            onPress={start}
            style={{ minHeight: 54 }}
          />
          <Tap
            feedback="opacity"
            onPress={preview}
            style={{ alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 14 }}
          >
            <Text style={{ fontSize: 16, fontWeight: '600', color: C.blue }}>先看示例</Text>
          </Tap>
        </View>
        <Tap feedback="opacity" onPress={() => show(true)} style={{ justifyContent: 'center' }}>
          <Hint>仅存本机 · 查看说明</Hint>
        </Tap>
      </ScrollView>
      {details && <PrivacyDetails close={() => show(false)} />}
    </SafeAreaView>
  );
}
