import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  ActivityIndicator,
  View,
  Text,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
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
import { StatusBanner } from '../components/ui/StatusBanner';
import { DURATION, EASE_OUT_R } from '../theme/motion';
import { radius } from '../theme/radius';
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
import { PhotoMealSheet } from '../food/photo/PhotoMealSheet';
import { VisionSettingsCard } from '../food/photo/VisionSettingsCard';
import ProfileScreen from '../screens/ProfileScreen';
import { TabHost, TabPane, isSubpage, type Tabs, type Tab, type Page } from './TabHost';
import FirstSetup from './FirstSetup';
import { MemberPicker } from './MemberPicker';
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

function Nav({ tab, pick, side }: { tab: Tab; pick: (t: Tab) => void; side: boolean }) {
  const wide = useWindowDimensions().width > 1180;
  return (
    <View style={side ? [s.side, { width: wide ? 218 : 182 }] : s.bottom}>
      {tabs.map(([name, Icon]) => {
        const on = tab === name;
        const color = on ? C.blue : C.muted;
        return (
          <Tap
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={name}
            feedback={on ? 'none' : 'scale'}
            key={name}
            onPress={() => pick(name)}
            style={
              side
                ? [row, s.nav, { paddingHorizontal: wide ? 21 : 16, backgroundColor: on ? C.pale : C.surface }]
                : s.tab
            }
          >
            <Icon color={color} size={22} strokeWidth={on ? 2.4 : 1.9} />
            <Text style={{ fontSize: side ? 16 : 13, fontWeight: on ? '700' : '500', color }}>{name}</Text>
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

function AnimatedSubpageStage({ page, children }: { page: Page; children: React.ReactNode }) {
  const inSub = isSubpage(page);
  const routeKey = `${page.mode}:${page.meal ?? ''}`;
  const prevKey = useRef(routeKey);
  const prevSub = useRef(inSub);
  const offset = useSharedValue(0);
  const alpha = useSharedValue(1);

  useEffect(() => {
    if (prevKey.current === routeKey) return;
    const enteringSub = inSub && !prevSub.current;
    prevKey.current = routeKey;
    prevSub.current = inSub;
    offset.value = enteringSub ? 14 : -10;
    alpha.value = 0.76;
    offset.value = withTiming(0, { duration: DURATION.base, easing: EASE_OUT_R });
    alpha.value = withTiming(1, { duration: DURATION.base, easing: EASE_OUT_R });
  }, [routeKey, inSub, offset, alpha]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: alpha.value,
    transform: [{ translateX: offset.value }],
  }));

  return <Animated.View style={[{ gap: 14 }, animatedStyle]}>{children}</Animated.View>;
}

// Smooth UI-thread subpage enter/return transition without unmounting or blocking pointer events.
function SubpageStage({ page, children }: { page: Page; children: React.ReactNode }) {
  const { reduced } = useContext(Motion);
  if (reduced) return <View style={{ gap: 14 }}>{children}</View>;
  return <AnimatedSubpageStage page={page}>{children}</AnimatedSubpageStage>;
}

const Content = React.memo(function Content({
  tab,
  page,
  currentDay,
  onTrendDate,
  open,
  onPhotoMeal,
  setup,
}: {
  tab: Tab;
  page: Page;
  currentDay: string;
  onTrendDate: (date: string) => void;
  open: Tabs['open'];
  onPhotoMeal: (date: string, meal: Meal) => void;
  setup: () => void;
}) {
  const { date, mode, meal } = page;
  const eat = (m?: Meal) => open('饮食', date, 'week', date > today() ? undefined : m);
  const photo = date <= today() ? (m: Meal) => onPhotoMeal(date, m) : undefined;
  if (tab === '今日')
    return (
      <TodayScreen
        date={date}
        setDate={(d) => open('今日', d)}
        currentDay={currentDay}
        train={(session) => open('训练', date, session ? 'session' : 'week')}
        eat={eat}
        onPhotoMeal={photo}
        setup={setup}
      />
    );
  if (tab === '训练')
    return (
      <SubpageStage page={page}>
        <TrainingScreen mode={mode} date={date} onMode={(m, d) => open('训练', d, m)} />
      </SubpageStage>
    );
  if (tab === '饮食')
    return (
      <SubpageStage page={page}>
        <FoodPage date={date} meal={meal} onMeal={eat} onPhotoMeal={photo} onDate={(d) => open('饮食', d)} />
      </SubpageStage>
    );
  if (tab === '身体') return <BodyScreen onEditProfile={setup} onTrendDate={onTrendDate} />;
  return <ProfileScreen setup={setup} visionSection={<VisionSettingsCard />} />;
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
  const demo = useBody((s) => s.demo);
  const hasDraft = useBody((s) => !!s.draft);
  const unsaved = useBody((s) => s.unsaved);
  const retry = useBody((s) => s.retry);
  const {
    tab,
    returnTo,
    page: { date, mode, meal },
    sub,
    select,
    open,
    goBack,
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
  const trendDate = useRef(currentDay);
  const onTrendDate = React.useCallback((day: string) => {
    trendDate.current = day;
  }, []);
  const [photoTarget, setPhotoTarget] = useState<{ date: string; meal: Meal } | null>(null);
  const openPhotoMeal = React.useCallback((targetDate: string, targetMeal: Meal) => {
    setPhotoTarget({ date: targetDate, meal: targetMeal });
  }, []);
  const home = tab === '今日';
  const pageTitle = mode === 'session' ? '跟练' : mode === 'history' ? '训练日志' : meal ? '记录' + meal : tab;
  const showBack = sub || (!!returnTo && returnTo !== tab);

  const onBack = useRef<() => boolean>(() => false);
  React.useLayoutEffect(() => {
    onBack.current = () => {
      if (!navigation.isFocused()) return false;
      return goBack();
    };
  });
  useEffect(() => {
    if (!focused) return;
    const handle = BackHandler.addEventListener('hardwareBackPress', () => onBack.current());
    return () => handle.remove();
  }, [focused]);

  const nav = <Nav key={currentDay + tabs.safety} tab={tab} pick={select} side={side} />;
  const compact = width < 540;
  const narrow = width / fontScale < 370;
  const secondLine = home && width / fontScale < 440;
  const setupAction = (
    <Tap style={[row, { gap: 4, minHeight: 44 }]} onPress={setup}>
      <Text style={{ color: compact ? C.blue : C.muted, fontSize: 15, fontWeight: compact ? '600' : '500' }}>
        {hasDraft ? '继续填写' : compact ? '示例 · 建档' : side ? '使用我的档案' : '示例 · 建立档案'}
      </Text>
      {!compact && <ChevronRight size={15} color={C.muted} />}
    </Tap>
  );
  const dateText = narrow ? dateLabel(date).replace('  星期', ' 周') : dateLabel(date);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: side ? C.bg : C.surface }}>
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
                  paddingTop: compact ? 14 : 26,
                  paddingBottom: home ? 0 : compact ? 14 : 22,
                },
              ]}
            >
              <View style={[row, { gap: 8, flex: 1 }]}>
                {home && !sub && focused && <MemberPicker key={currentDay + tabs.safety} setup={setup} />}
                {showBack && (
                  <Tap accessibilityLabel="返回" hitSlop={8} onPress={goBack} style={s.backBtn}>
                    <ArrowLeft color={C.ink} size={22} />
                  </Tap>
                )}
                {!home && (
                  <Text
                    numberOfLines={1}
                    accessibilityRole="header"
                    style={{
                      flex: 1,
                      fontSize: compact ? (narrow ? 20 : 22) : 26,
                      fontWeight: '700',
                      color: C.ink,
                    }}
                  >
                    {pageTitle}
                  </Text>
                )}
              </View>
              <View style={[row, { gap: compact ? 8 : 16 }]}>
                {!secondLine && demo && setupAction}
                {!paused && (
                  <Tap
                    accessibilityLabel="问教练"
                    style={[row, s.coach, { paddingHorizontal: compact ? 11 : 16 }]}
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
            {home && (
              <View
                style={[
                  between,
                  {
                    alignSelf: 'center',
                    width: '100%',
                    maxWidth: 1112,
                    flexWrap: 'wrap',
                    paddingVertical: secondLine && demo ? 0 : 6,
                  },
                ]}
              >
                <View style={[row, { gap: 5, flexWrap: 'wrap', flexShrink: 1 }]}>
                  {!compact && <CalendarDays size={15} color={C.muted} />}
                  <Text style={{ fontSize: 13, fontWeight: '500', color: C.muted }}>{dateText}</Text>
                  {date !== today() && <Link label="今天" onPress={() => open('今日')} />}
                </View>
                {secondLine && demo && setupAction}
              </View>
            )}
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
                  <StatusBanner tone="danger" role="alert" text={warnings[risk ?? 'special']} />
                )}
                {visible && unsaved && (
                  <StatusBanner
                    tone="danger"
                    role="alert"
                    text={
                      '记录尚未保存到本机，请检查存储空间。' +
                      (Platform.OS === 'web'
                        ? '如果其他窗口已更改或删除档案，请先核对。重新打开时只会显示已保存的记录。'
                        : '')
                    }
                    action={<Link label="重试保存" onPress={retry} />}
                  />
                )}
                {visible && notice !== '' && (
                  <Tap
                    style={[between, { backgroundColor: C.pale, padding: 14, borderRadius: radius.md }]}
                    onPress={() => notify('')}
                  >
                    <Hint style={{ flex: 1, color: C.blue, fontSize: 14 }}>{notice}</Hint>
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
                    onTrendDate={onTrendDate}
                    open={open}
                    onPhotoMeal={openPhotoMeal}
                    setup={setup}
                  />
                )}
                {!gated && demo && name === '今日' && (
                  <Text style={{ color: C.muted, textAlign: 'center', fontSize: 12 }}>
                    当前为示例体验 · 建立档案后独立保存
                  </Text>
                )}
              </TabPane>
            );
          })}
          {photoTarget && !paused && !blocked && focused && (
            <PhotoMealSheet
              date={photoTarget.date}
              initialMeal={photoTarget.meal}
              close={() => setPhotoTarget(null)}
              saved={(savedMeal, count) => {
                notify(`已将 ${count} 项食物记入${savedMeal}`);
              }}
            />
          )}
          {coach && !paused && focused && (
            <Coach
              page={pageTitle}
              date={tab === '身体' ? trendDate.current : date}
              close={() => ask(false)}
              train={(day) => open('训练', day, 'session')}
              eat={(day, m) => open('饮食', day, 'week', day > today() ? undefined : m)}
              notify={notify}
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
            notice: legacy ? '找到旧版档案，点「继续填写」可核对并沿用。' : '',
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
    backgroundColor: C.surface,
    paddingTop: 36,
    paddingBottom: 27,
    paddingHorizontal: 18,
    gap: 9,
    borderRightWidth: 1,
    borderColor: C.line,
  },
  bottom: {
    flexDirection: 'row',
    backgroundColor: C.surface,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderColor: C.line,
  },
  nav: { gap: 15, minHeight: 52, borderRadius: radius.md },
  tab: { alignItems: 'center', justifyContent: 'center', gap: 3, flex: 1, minHeight: 50 },
  coach: { backgroundColor: C.surface, minHeight: 42, borderRadius: radius.full, gap: 7 },
  backBtn: { minWidth: 40, minHeight: 44, justifyContent: 'center', paddingRight: 4 },
});
