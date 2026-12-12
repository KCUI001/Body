import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  ActivityIndicator,
  View,
  Image,
  ScrollView,
  Text,
  StyleSheet,
  useWindowDimensions,
  AppState,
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
import { Title, Hint, Button, Link, Card, Tap, C, between, row } from '../ui';
import { dateLabel, today } from '../utils/date';
import { targetsFor } from '../utils/calculations';
import { warnings } from '../utils/safety';
import { getSession } from '../training/model';
import TrainingScreen from '../training/TrainingScreen';
import BodyScreen from '../metrics/BodyScreen';
import FoodScreen from '../food/FoodScreen';
import type { Meal } from '../food/model';
import ProfileScreen, { DeleteData } from '../screens/ProfileScreen';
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
type Tab = (typeof tabs)[number][0];
type Mode = 'week' | 'history' | 'session';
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
  const { demo, draft, profile, paused } = useBody();
  const wide = useWindowDimensions().width > 1180;
  return (
    <View style={side ? [s.side, { width: wide ? 218 : 182 }] : s.bottom}>
      {side && (
        <Tap
          accessibilityLabel="回到今日"
          onPress={() => pick('今日')}
          style={{ marginLeft: wide ? 17 : 7, marginBottom: 42 }}
        >
          <Brand size={39} />
        </Tap>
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
        <View style={{ marginTop: 'auto', gap: 14 }}>
          <Tap
            style={[
              row,
              { gap: 11, paddingTop: 21, paddingHorizontal: 6, borderTopWidth: 1, borderTopColor: C.line },
            ]}
            onPress={demo ? setup : () => pick('我的')}
          >
            <Avatar />
            <View style={{ flex: 1, gap: 4 }}>
              <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '600', color: C.ink }}>
                {demo ? '示例体验' : paused ? '已暂停' : profile.name || '我的档案'}
              </Text>
              <Text style={{ fontSize: 15, color: C.blue }}>
                {demo ? (draft ? '继续填写' : '建立档案') : '档案设置'}
              </Text>
            </View>
            <ChevronRight color={C.muted} size={16} />
          </Tap>
        </View>
      )}
    </View>
  );
}
function Avatar() {
  const { demo, profile } = useBody();
  return demo ? (
    <Image source={require('../../assets/avatar.jpg')} style={{ width: 42, height: 42, borderRadius: 22 }} />
  ) : (
    <View
      style={{
        width: 42,
        height: 42,
        backgroundColor: C.pale,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Title style={{ color: C.blue }}>{Array.from(profile.name)[0] || '我'}</Title>
    </View>
  );
}

function Main({
  route,
  navigation,
  origin,
  receipt,
  dismissReceipt,
}: NativeStackScreenProps<Routes, 'Main'> & {
  origin: React.MutableRefObject<PressOrigin>;
  receipt: ProfileReceipt | null;
  dismissReceipt: () => void;
}) {
  const { active } = React.useContext(Motion);
  const { width, height, fontScale } = useWindowDimensions();
  const side = width >= 870 && height >= 560;
  const { profile, training, blocked, demo, draft, paused, unsaved, retry, risk } = useBody();
  const [tab, setTab] = useState<Tab>('今日');
  const [mode, setMode] = useState<Mode>('week');
  const [meal, setMeal] = useState<Meal>();
  // The selected preview can already be tomorrow. Midnight still needs to
  // render the new day so that preview-only controls become available.
  const [currentDay, setCurrentDay] = useState(today);
  const [date, setDate] = useState(currentDay);
  const [coach, ask] = useState(false);
  const [notice, notify] = useState(route.params?.notice || '');
  const pane = useRef<ScrollView>(null);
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
  const top = () => pane.current?.scrollTo({ y: 0, animated: false });
  const setup = () => {
    if (!navigation.isFocused()) return;
    origin.current = active.current;
    navigation.navigate('Setup');
  };
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function sync() {
      clearTimeout(timer);
      const time = new Date();
      const d = today(time);
      if (d !== currentDay) {
        const wasTraining = mode === 'session' && date === currentDay;
        setCurrentDay(d);
        if (wasTraining) {
          setTab('今日');
          pane.current?.scrollTo({ y: 0, animated: false });
          if (!blocked && !paused) notify('日期已变，已按档案更新今日安排。已记的组保留在原日期。');
        }
        setDate(d);
        setMode('week');
        setMeal(undefined);
        ask(false);
      }
      // Also recheck after time zone / system clock changes and on return from background.
      const midnight = new Date(time.getFullYear(), time.getMonth(), time.getDate() + 1);
      timer = setTimeout(sync, Math.min(15000, midnight.getTime() - time.getTime()));
    }
    sync();
    const sub = AppState.addEventListener('change', sync);
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [currentDay, date, mode, blocked, paused]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => notify(''), 6000);
    return () => clearTimeout(id);
  }, [notice]);
  function pick(t: Tab, d = today(), m: Mode = 'week', item?: Meal) {
    top();
    dismissReceipt();
    setTab(t);
    setMode(m);
    setMeal(item);
    setDate(d);
    notify('');
  }
  function train(session: boolean) {
    pick('训练', date, session ? 'session' : 'week');
  }
  function eat(m?: Meal) {
    pick('饮食', date, 'week', date > today() ? undefined : m);
  }
  const home = tab === '今日';
  const sub = mode !== 'week' || !!meal;
  const page = mode === 'session' ? '跟练' : mode === 'history' ? '训练日志' : meal ? '记录' + meal : tab;
  useEffect(() => {
    const handle = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      if (sub) pick(tab, date);
      else if (!home) pick('今日');
      else return false;
      return true;
    });
    return () => handle.remove();
  });
  useEffect(() => {
    if (blocked) {
      top();
      dismissReceipt();
    }
  }, [blocked, dismissReceipt]);
  const nav = <Nav tab={tab} pick={(t) => pick(t)} setup={setup} side={side} />;
  const rest = getSession(profile, training, date).rest;
  const unavailable = blocked && tab !== '身体' && tab !== '我的';
  const hours = new Date().getHours();
  const hello =
    hours < 6 ? '夜深了' : hours < 11 ? '早上好' : hours < 14 ? '中午好' : hours < 18 ? '下午好' : '晚上好';
  const compact = width < 540;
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
                {sub && (
                  <Tap accessibilityLabel="返回" hitSlop={8} onPress={() => pick(tab, date)}>
                    <ArrowLeft color={C.ink} size={22} />
                  </Tap>
                )}
                <View style={{ gap: 6, flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    accessibilityRole="header"
                    style={{ fontSize: compact ? 23 : 29, fontWeight: '800', color: C.ink }}
                  >
                    {home
                      ? date === today() && !blocked && !paused
                        ? hello + (profile.name ? '，' + profile.name : '')
                        : '今日'
                      : page}
                  </Text>
                  {home && (
                    <View style={[row, { gap: 7 }]}>
                      <CalendarDays size={15} color={C.muted} />
                      <Text style={{ fontSize: 15, color: C.muted }}>{dateLabel(date)}</Text>
                      {date !== today() && <Link label="今天" onPress={() => setDate(today())} />}
                    </View>
                  )}
                </View>
              </View>
              <View style={[row, { gap: compact ? 8 : 16 }]}>
                {demo && (
                  <Tap style={[row, { gap: 4, minHeight: 40 }]} onPress={setup}>
                    <Text style={{ color: compact ? C.blue : C.muted, fontSize: 15 }}>
                      {draft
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
                    {width / fontScale >= 390 && (
                      <Text style={{ color: C.blue, fontSize: 15, fontWeight: '600' }}>问教练</Text>
                    )}
                  </Tap>
                )}
              </View>
            </View>
          </View>
          <ScrollView
            ref={pane}
            contentContainerStyle={{
              paddingHorizontal: compact ? 16 : side && width >= 1200 ? 40 : 26,
              paddingBottom: 30,
              alignItems: 'center',
            }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ width: '100%', maxWidth: home ? 1112 : 760, gap: 14 }}>
              {blocked && !paused && !unavailable && (
                <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 16, lineHeight: 24 }}>
                  {warnings[risk ?? 'special']}
                </Text>
              )}
              {unsaved && (
                <Card>
                  <Hint style={{ color: C.red }}>记录尚未保存到本机，请检查存储空间。</Hint>
                  <Link label="重试保存" onPress={retry} />
                </Card>
              )}
              {notice !== '' && (
                <Tap
                  style={[between, { backgroundColor: C.pale, padding: 14, borderRadius: 14 }]}
                  onPress={() => notify('')}
                >
                  <Hint style={{ flex: 1, color: C.blue }}>{notice}</Hint>
                  <X size={17} color={C.blue} />
                </Tap>
              )}
              {home &&
                !demo &&
                !blocked &&
                !paused &&
                receipt &&
                receipt.date === date &&
                date === today() && (
                  <ProfileReceiptCard receipt={receipt} close={dismissReceipt} unsaved={unsaved} />
                )}
              {paused && tab !== '我的' ? (
                <Card>
                  <Title>已暂停使用健康档案</Title>
                  <Link label="去隐私设置" onPress={() => pick('我的')} />
                </Card>
              ) : unavailable ? (
                <StopNotice setup={setup} />
              ) : home ? (
                <TodayScreen
                  date={date}
                  setDate={(d) => {
                    setDate(d);
                    top();
                  }}
                  train={train}
                  eat={eat}
                  setup={setup}
                />
              ) : tab === '训练' ? (
                <TrainingScreen mode={mode} date={date} onMode={(m, d) => pick('训练', d, m)} />
              ) : tab === '饮食' ? (
                <FoodScreen
                  date={date}
                  meal={meal}
                  onMeal={eat}
                  onDate={setDate}
                  rest={rest}
                  targets={targetsFor(profile, rest)}
                />
              ) : tab === '身体' ? (
                <BodyScreen onEditProfile={setup} />
              ) : (
                <ProfileScreen
                  setup={setup}
                  done={() => {
                    pick('今日');
                    notify('本机数据已删除，当前为示例。');
                  }}
                />
              )}
              {!paused && tab !== '我的' && !unavailable && (
                <Text style={{ color: C.muted, textAlign: 'center', fontSize: 15, marginTop: 4 }}>
                  {demo ? '示例记录仅本次有效 · ' : ''}非医疗建议
                </Text>
              )}
            </View>
          </ScrollView>
          {coach && (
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
  const origin = useRef<PressOrigin>(null);
  const [receipt, setReceipt] = useState<ProfileReceipt | null>(null);
  const dismissReceipt = React.useCallback(() => setReceipt(null), []);
  const { ready, failed, hydrate, legacy, draft, demo } = useBody();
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
          <DeleteData done={() => {}} />
        </Card>
      </SafeAreaView>
    );
  if (!ready) return <ActivityIndicator style={{ flex: 1 }} color={C.blue} />;
  return (
    <MotionProvider>
      <NavigationContainer theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: C.bg } }}>
        <Stack.Navigator initialRouteName="Main" screenOptions={{ headerShown: false, animation: 'none' }}>
          <Stack.Screen
            name="Main"
            initialParams={{
              notice: legacy
                ? '找到旧版档案，点「继续填写」可核对并沿用。'
                : draft && demo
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
    </MotionProvider>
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
