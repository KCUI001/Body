import React from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Brand } from '../components/Brand';
import { useBody } from '../store/body';
import { FigureStyle, Button, C, Hint } from '../ui';
import { steps } from '../utils/calculations';

function MorningTrack() {
  return (
    <Svg width={184} height={104} viewBox="0 0 184 104" fill="none">
      <Circle cx={121} cy={38} r={24} fill="#FFD28B" />
      <Path d="M2 67Q46 9 102 53Q147 25 182 67Z" fill="#DCE8FF" />
      <Path d="M2 67Q47 33 99 58Q137 40 182 67Z" fill="#A2C7FF" />
      <Path d="M110 55C23 66 142 77 24 100H91C165 73 47 67 110 55Z" fill={C.blue} />
      <Path d="M98 58C50 69 152 78 59 98" stroke="white" strokeWidth={2} strokeDasharray="6 5" />
      <Path d="M46 22l8 3 6-6M69 12l5 2 4-4" stroke={C.blue} strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}

export default function WelcomeScreen({ start, preview }: { start: () => void; preview: () => void }) {
  React.useContext(FigureStyle);
  const draftStep = useBody((s) => s.draft?.step);
  const legacy = useBody((s) => s.legacy);
  const unsaved = useBody((s) => s.unsaved);
  const { width } = useWindowDimensions();
  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.page}>
          <Brand />
          <View style={s.intro}>
            <MorningTrack />
            <Text accessibilityRole="header" style={[s.title, { fontSize: width < 360 ? 29 : 34 }]}>
              {draftStep !== undefined || legacy ? '欢迎回来' : '你好，我是波弟'}
            </Text>
            <Hint style={s.description}>
              {legacy
                ? '找到旧版档案，点「继续填写」可核对并沿用。'
                : draftStep !== undefined
                  ? '上次填到「' + steps[draftStep] + '」，从这里接着来。'
                  : '今天练什么，吃多少？\n五步建档，一起安排运动和饮食。'}
            </Hint>
          </View>
          <View style={s.actions}>
            {unsaved && <Hint style={{ color: C.red }}>草稿未写入，请检查本机存储空间。</Hint>}
            <Hint style={{ textAlign: 'center' }}>无需注册，档案仅保存在本机</Hint>
            <Button
              label={draftStep !== undefined || legacy ? '继续填写' : '开始建档'}
              onPress={start}
              style={{ minHeight: 54 }}
            />
            <Button variant="soft" label="先看示例" onPress={preview} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'white' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  page: { width: '100%', maxWidth: 440, flexGrow: 1, justifyContent: 'space-between', gap: 32 },
  intro: { alignItems: 'center', gap: 16 },
  title: { color: C.ink, fontWeight: '700', textAlign: 'center' },
  description: { color: C.muted, fontSize: 17, lineHeight: 27, textAlign: 'center', maxWidth: 310 },
  actions: { gap: 12 },
});
