import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Brand } from '../../components/Brand';
import { StatusBanner } from '../../components/ui/StatusBanner';
import { FigureStyle, Button, C, Hint, Tap } from '../../ui';
import { steps } from '../../utils/calculations';
import { PrivacyDetails } from './ConsentBlock';
import { wizardSteps } from './reducer';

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
  const stepName =
    draftStep !== undefined ? (wizardSteps[draftStep]?.label ?? steps[draftStep] ?? '基本资料') : undefined;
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
          <Hint style={{ fontSize: 16, lineHeight: 24, textAlign: 'center', marginBottom: 10 }}>
            {legacy
              ? '可核对并沿用旧版档案。'
              : stepName !== undefined
                ? '上次填到「' + stepName + '」。'
                : '安排训练，记录饮食。'}
          </Hint>
          {unsaved && <StatusBanner tone="danger" text="草稿未写入，请检查本机存储空间。" />}
          <Button
            size="lg"
            label={draftStep !== undefined || legacy ? '继续填写' : '开始建档'}
            onPress={start}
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
