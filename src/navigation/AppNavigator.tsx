import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  ActivityIndicator,
  View,
  Text,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { NavigationContainer, DefaultTheme, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  Dumbbell,
  House,
  Sparkles,
  UserRound,
  Utensils,
  X,
} from 'lucide-react-native';
import { MotionProvider, Motion, type PressOrigin } from '../components/Motion';
import { OriginPage } from '../components/OriginPage';
import { Brand } from '../components/Brand';
import Coach, { StopNotice } from '../components/Coach';
import { useBody } from '../store/body';
import { FigureStyle, Title, Hint, Button, Link, Card, Tap, C, between, row } from '../ui';
import { dateLabel, today } from '../utils/date';
import { targetsFor } from '../utils/calculations';
import { warnings } from '../utils/safety';
import { getSession } from '../training/model';
import TrainingScreen from '../training/TrainingScreen';
import BodyScreen from '../metrics/BodyScreen';
import FoodScreen from '../food/FoodScreen';
import type { Meal } from '../food/model';
import ProfileScreen from '../screens/ProfileScreen';
import { TabHost, TabPane, type Tabs, type Tab, type Page } from './TabHost';
import FirstSetup from './FirstSetup';
import { MemberPicker, useMemberLabel } from './MemberPicker';
import WelcomeScreen from '../screens/WelcomeScreen';
import SetupScreen from '../screens/SetupScreen';
import ProfileReceiptCard from '../screens/ProfileReceiptCard';
import type { ProfileReceipt } from '../screens/profileReceipt';
import TodayScreen from '../screens/TodayScreen';

const tabs = [
  ['今日', House],
  ['训练', Dumbbell],
  ['饮食', Utensils],
  ['身体', ChartNoAxesCombined],
  ['我的', UserRound],
] as const;
type Routes = { Main: { notice?: string } | undefined; Setup: undefined };
const Stack = createNativeStackNavigator<Routes>();

function Nav({
  tab,
  pick,
  side,
  setup,
}: {
  tab: Tab;
  pick: (t: Tab) => void;
  side: boolean;
  setup: () => void;
}) {
  const wide = useWindowDimensions().width > 1180;
  return (
    <View style={side ? [s.side, { width: wide ? 218 : 182 }] : s.bottom}>
      {side && (
        <View style={{ marginBottom: 28 }}>
          <MemberPicker key={tab} side setup={setup} />
        </View>
      )}
      {tabs.map(([name, Icon]) => {
        const on = tab === name;
        const color = on ? C.blue : C.muted;
        return (
          <Tap
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={name}
            key={name}
            onPress={() => pick(name)}
            style={
              side
                ? [row, s.nav, { paddingHorizontal: wide ? 21 : 16, backgroundColor: on ? C.pale : 'white' }]
                : s.tab
            }
          >
            <Icon color={color} size={22} strokeWidth={on ? 2.4 : 1.9} />
            <Text style={{ fontSize: side ? 16 : 14, fontWeight: on ? '700' : '500', color }}>{name}</Text>
          </Tap>
        );
      })}
      {side && (
        <Tap
          accessibilityLabel="回到今日"
          onPress={() => pick('今日')}
          style={{ marginLeft: wide ? 17 : 7, marginTop: 'auto' }}
        >
          <Brand size={32} />
        </Tap>
      )}
    </View>
  );
}

function FoodPage(props: Omit<React.ComponentProps<typeof FoodScreen>, 'rest' | 'targets'>) {
  const profile = useBody((s) => s.profile);
  const training = useBody((s) => s.training);
  const rest = React.useMemo(
    () => getSession(profile, training, props.date).rest,
    [profile, training, props.date],
  );
  return <FoodScreen {...props} rest={rest} targets={targetsFor(profile, rest)} />;
}

const Content = React.memo(function Content({
  tab,
  page,
  currentDay,
  open,
  setup,
}: {
  tab: Tab;
  page: Page;
  currentDay: string;
  open: Tabs['open'];
  setup: () => void;
}) {
  const { date, mode, meal } = page;
  const eat = (m?: Meal) => open('饮食', date, 'week', date > today() ? undefined : m);
  if (tab === '今日')
    return (
      <TodayScreen
        date={date}
        setDate={(d) => open('今日', d)}
        currentDay={currentDay}
        train={(session) => open('训练', date, session ? 'session' : 'week')}
        eat={eat}
        setup={setup}
      />
    );
  if (tab === '训练') return <TrainingScreen mode={mode} date={date} onMode={(m, d) => open('训练', d, m)} />;
  if (tab === '饮食')
    return <FoodPage date={date} meal={meal} onMeal={eat} onDate={(d) => open('饮食', d)} />;
  if (tab === '身体') return <BodyScreen onEditProfile={setup} />;
  return <ProfileScreen setup={setup} />;
});

type MainProps = NativeStackScreenProps<Routes, 'Main'> & {
  origin: React.MutableRefObject<PressOrigin>;
  receipt: ProfileReceipt | null;
  dismissReceipt: () => void;
};

function Main(props: MainProps) {
  const demo = useBody((s) => s.demo);
  const activeId = useBody((s) => s.activeId);
  return (
    <TabHost
      key={String(demo) + ':' + activeId}
      initialNotice={props.route.params?.notice || ''}
      dismissReceipt={props.dismissReceipt}
    >
      {(tabs) => <MainLayout {...props} tabs={tabs} />}
    </TabHost>
  );
}

function MainLayout({ navigation, origin, receipt, dismissReceipt, tabs }: MainProps & { tabs: Tabs }) {
  React.useContext(FigureStyle);
  const { active } = React.useContext(Motion);
  const { width, height, fontScale } = useWindowDimensions();
  const side = width >= 870 && height >= 560;
  const demoName = useBody((s) => (s.demo ? s.profile.name : ''));
  const demo = useBody((s) => s.demo);
  const hasDraft = useBody((s) => !!s.draft);
  const unsaved = useBody((s) => s.unsaved);
  const retry = useBody((s) => s.retry);
  const member = useMemberLabel();
  const {
    tab,
    page: { date, mode, meal },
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
  } = tabs;
  const mainLayer = useRef<View>(null);
  const focused = useIsFocused();
  React.useLayoutEffect(() => {
    // The transparent stack keeps this screen mounted for the return transition.
    // On web it must also leave the tab order while the other page is on top.
    const layer = mainLayer.current;
    if (Platform.OS !== 'web' || !(layer instanceof HTMLElement)) return;
    layer.inert = !focused;
    if (focused) {
      origin.current?.current?.focus();
      origin.current = null;
    }
  }, [focused, origin]);
  const setup = React.useCallback(() => {
    if (!navigation.isFocused()) return;
    origin.current = active.current;
    navigation.navigate('Setup');
  }, [navigation, origin, active]);
  const train = (session: boolean) => open('训练', date, session ? 'session' : 'week');
  const eat = (m?: Meal) => open('饮食', date, 'week', date > today() ? undefined : m);
  const home = tab === '今日';
  const page = mode === 'session' ? '跟练' : mode === 'history' ? '训练日志' : meal ? '记录' + meal : tab;
  const onBack = useRef<() => boolean>(() => false);
  React.useLayoutEffect(() => {
    onBack.current = () => {
      if (!navigation.isFocused()) return false;
      if (sub) open(tab, date);
      else if (!home) select('今日');
      else return false;
      return true;
    };
  });
  useEffect(() => {
    if (!focused) return;
    const handle = BackHandler.addEventListener('hardwareBackPress', () => onBack.current());
    return () => handle.remove();
  }, [focused]);
  const nav = <Nav key={currentDay + tabs.safety} tab={tab} pick={select} setup={setup} side={side} />;
  const hours = new Date().getHours();
  const hello =
    hours < 6 ? '夜深了' : hours < 11 ? '早上好' : hours < 14 ? '中午好' : hours < 18 ? '下午好' : '晚上好';
  const compact = width < 540;
  const narrow = width / fontScale < 370;
  const greeting = demo ? (narrow ? hello : hello + '，' + demoName) : hello + '，' + member;
  const dateText = narrow ? dateLabel(date).replace('  星期', ' 周') : dateLabel(date);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: side ? C.bg : 'white' }}>
      <View
        ref={mainLayer}
        style={{ flex: 1, flexDirection: side ? 'row' : 'column', backgroundColor: C.bg }}
      >
        {side && nav}
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: compact ? 16 : side && width >= 1200 ? 40 : 26 }}>
            <View
              style={[
                between,
                {
                  alignSelf: 'center',
                  width: '100%',
                  maxWidth: home ? 1112 : 760,
                  gap: 8,
                  paddingTop: compact ? 15 : 28,
                  paddingBottom: compact ? 16 : 24,
                },
              ]}
            >
              <View style={[row, { gap: 9, flex: 1 }]}>
                {!side && !sub && (
                  <MemberPicker key={tab + currentDay + tabs.safety} side={false} setup={setup} />
                )}
                {sub && (
                  <Tap accessibilityLabel="返回" hitSlop={8} onPress={() => open(tab, date)}>
                    <ArrowLeft color={C.ink} size={22} />
                  </Tap>
                )}
                <View style={{ gap: 6, flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    accessibilityRole="header"
                    style={{ fontSize: compact ? (narrow ? 19 : 21) : 27, fontWeight: '700', color: C.ink }}
                  >
                    {home ? (date === today() && !blocked && !paused ? greeting : '今日') : page}
                  </Text>
                  {home && (
                    <View style={[row, { gap: 5, flexWrap: 'wrap' }]}>
                      {!compact && <CalendarDays size={15} color={C.muted} />}
                      <Text style={{ fontSize: compact ? 14 : 15, color: C.muted }}>{dateText}</Text>
                      {date !== today() && <Link label="今天" onPress={() => open('今日')} />}
                    </View>
                  )}
                </View>
              </View>
              <View style={[row, { gap: compact ? 8 : 16 }]}>
                {demo && (
                  <Tap style={[row, { gap: 4, minHeight: 40 }]} onPress={setup}>
                    <Text style={{ color: compact ? C.blue : C.muted, fontSize: 15 }}>
                      {hasDraft
                        ? '继续填写'
                        : compact
                          ? '示例 · 建档'
                          : side
                            ? '使用我的档案'
                            : '示例 · 建立档案'}
                    </Text>
                    {!compact && <ChevronRight size={15} color={C.muted} />}
                  </Tap>
                )}
                {!paused && (
                  <Tap
                    accessibilityLabel="问教练"
                    style={[row, s.coach, { paddingHorizontal: compact ? 11 : 17 }]}
                    onPress={() => ask(true)}
                  >
                    <Sparkles size={18} color={C.blue} strokeWidth={2.2} />
                    {width / fontScale >= (demo ? 440 : 380) && (
                      <Text style={{ color: C.blue, fontSize: 15, fontWeight: '600' }}>问教练</Text>
                    )}
                  </Tap>
                )}
              </View>
            </View>
          </View>
          {tabs.visited.map((name) => {
            const visible = name === tab;
            const unavailable = blocked && name !== '身体' && name !== '我的';
            const gated = (paused && name !== '我的') || unavailable;
            return (
              <TabPane
                key={name}
                name={name}
                tabs={tabs}
                focused={focused}
                padding={compact ? 16 : side && width >= 1200 ? 40 : 26}
              >
                {visible && blocked && !paused && !unavailable && (
                  <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 16, lineHeight: 24 }}>
                    {warnings[risk ?? 'special']}
                  </Text>
                )}
                {visible && unsaved && (
                  <Card>
                    <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 15, lineHeight: 23 }}>
                      记录尚未保存到本机，请检查存储空间。
                      {Platform.OS === 'web' &&
                        '如果其他窗口已更改或删除档案，请先核对。重新打开时只会显示已保存的记录。'}
                    </Text>
                    <Link label="重试保存" onPress={retry} />
                  </Card>
                )}
                {visible && notice !== '' && (
                  <Tap
                    style={[between, { backgroundColor: C.pale, padding: 14, borderRadius: 14 }]}
                    onPress={() => notify('')}
                  >
                    <Hint style={{ flex: 1, color: C.blue }}>{notice}</Hint>
                    <X size={17} color={C.blue} />
                  </Tap>
                )}
                {visible &&
                  home &&
                  !demo &&
                  !blocked &&
                  !paused &&
                  receipt &&
                  receipt.date === date &&
                  date === today() && (
                    <ProfileReceiptCard receipt={receipt} close={dismissReceipt} unsaved={unsaved} />
                  )}
                {gated ? (
                  visible &&
                  (paused ? (
                    <Card>
                      <Title>已暂停使用健康档案</Title>
                      <Link label="去隐私设置" onPress={() => open('我的')} />
                    </Card>
                  ) : (
                    <StopNotice setup={setup} />
                  ))
                ) : (
                  <Content
                    tab={name}
                    page={tabs.pages[name]!}
                    currentDay={currentDay}
                    open={open}
                    setup={setup}
                  />
                )}
                {!gated && name !== '我的' && (
                  <Text style={{ color: C.muted, textAlign: 'center', fontSize: 15, marginTop: 4 }}>
                    {demo ? '示例记录仅本次有效 · ' : ''}非医疗建议
                  </Text>
                )}
              </TabPane>
            );
          })}
          {coach && !paused && focused && (
            <Coach
              page={page}
              date={date}
              close={() => ask(false)}
              train={() => train(true)}
              eat={eat}
              setup={setup}
            />
          )}
        </View>
        {!side && nav}
      </View>
    </SafeAreaView>
  );
}
export default function AppNavigator() {
  const ready = useBody((s) => s.ready);
  const failed = useBody((s) => s.failed);
  const hydrate = useBody((s) => s.hydrate);
  const sessionKey = useBody((s) => s.sessionKey);
  useEffect(() => {
    hydrate();
  }, [hydrate]);
  if (failed)
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: 'center' }}>
        <Card>
          <Title>无法读取本机记录</Title>
          <Hint>为保护原数据，已暂停写入。请检查存储空间后重试。</Hint>
          <Button label="重新读取" onPress={hydrate} />
        </Card>
      </SafeAreaView>
    );
  if (!ready) return <ActivityIndicator style={{ flex: 1 }} color={C.blue} />;
  return (
    <MotionProvider>
      <MemberSession key={sessionKey} />
    </MotionProvider>
  );
}

// Do not carry a coach thread, a setup receipt, a selected day or a partially
// entered meal across members. Editing the active member keeps the same key.
function MemberSession() {
  const demo = useBody((s) => s.demo);
  const hasDraft = useBody((s) => !!s.draft);
  const legacy = useBody((s) => s.legacy);
  const adding = useBody((s) => s.adding);
  const [entry, setEntry] = useState(adding ? 'setup' : demo ? 'welcome' : 'main');
  const origin = useRef<PressOrigin>(null);
  const [receipt, setReceipt] = useState<ProfileReceipt | null>(null);
  const dismissReceipt = React.useCallback(() => setReceipt(null), []);
  const preview = () => setEntry('main');
  if (entry === 'welcome') return <WelcomeScreen start={() => setEntry('setup')} preview={preview} />;
  if (entry === 'setup')
    return (
      <FirstSetup
        back={() => setEntry('welcome')}
        finish={(result) => {
          setReceipt(result);
          setEntry('main');
        }}
      />
    );
  return (
    <NavigationContainer theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C.bg } }}>
      <Stack.Navigator initialRouteName="Main" screenOptions={{ headerShown: false, animation: 'none' }}>
        <Stack.Screen
          name="Main"
          initialParams={{
            notice: legacy
              ? '找到旧版档案，点「继续填写」可核对并沿用。'
              : hasDraft && demo
                ? '上次填写的档案已保存，可以继续填写。'
                : '',
          }}
        >
          {(props) => <Main {...props} origin={origin} receipt={receipt} dismissReceipt={dismissReceipt} />}
        </Stack.Screen>
        <Stack.Screen
          name="Setup"
          options={{
            presentation: 'transparentModal',
            gestureEnabled: false,
            contentStyle: { backgroundColor: 'transparent' },
          }}
        >
          {({ navigation }) => (
            <OriginPage source={origin.current} onClosed={() => navigation.goBack()}>
              {(close) => (
                <SetupScreen
                  close={close}
                  finish={(result) => {
                    setReceipt(result);
                    navigation.reset({ index: 0, routes: [{ name: 'Main', params: { notice: '' } }] });
                  }}
                />
              )}
            </OriginPage>
          )}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}
const s = StyleSheet.create({
  side: {
    backgroundColor: 'white',
    paddingTop: 36,
    paddingBottom: 27,
    paddingHorizontal: 18,
    gap: 9,
    borderRightWidth: 1,
    borderColor: C.line,
  },
  bottom: {
    flexDirection: 'row',
    backgroundColor: 'white',
    paddingVertical: 7,
    borderTopWidth: 1,
    borderColor: C.line,
  },
  nav: { gap: 15, minHeight: 52, borderRadius: 14 },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 4, flex: 1, minHeight: 50 },
  coach: { backgroundColor: 'white', minHeight: 41, borderRadius: 24, gap: 7 },
});
