import React, { useState } from 'react';
import { View, Text, Switch, Linking, Platform, Pressable } from 'react-native';
import { Download, Trash2, ShieldCheck, ChevronRight, UserRound } from 'lucide-react-native';
import PreviewHost from './onboarding/PreviewHost';
import { headFor, memberPrefix, firstId } from '../store/local';
import { useBody } from '../store/body';
import { TabActive } from '../navigation/TabHost';
import { useMemberLabel } from '../navigation/MemberPicker';
import {
  calculateBMI,
  activity,
  offset,
  goals,
  diets,
  targetsFor,
  completeness,
} from '../utils/calculations';
import { exportData } from '../utils/export';
import { ruleVersion } from '../utils/safety';
import { Button, Card, Title, C, Tap, Hint, Link, between, row } from '../ui';
import Constants from 'expo-constants';

type Session = ReturnType<typeof useBody.getState>;
function available(s: Session) {
  return s.ready && !s.failed && !s.unsaved && !s.switching && !s.risk;
}
function PreviewEntry() {
  const active = React.useContext(TabActive);
  const [stale, setStale] = useState(false);
  const enabled = useBody(available) && active && !stale;
  const trigger = React.useRef<View>(null);
  const [open, setOpen] = useState(false);
  const generation = React.useRef(0);
  React.useLayoutEffect(() => {
    if (!enabled) setOpen(false);
    return () => {
      generation.current++;
    };
  }, [enabled]);
  const exit = React.useCallback(() => setOpen(false), []);
  async function enter() {
    const before = useBody.getState();
    if (!enabled || !available(before)) return;
    const run = ++generation.current;
    // Wait for production writes from an earlier editor before mounting any preview UI.
    await before.flushDraft();
    if (run === generation.current && trigger.current && before === useBody.getState()) setOpen(true);
  }
  React.useLayoutEffect(() => {
    if (!open) return;
    const { sessionKey, activeId, paused } = useBody.getState();
    const unsubscribe = useBody.subscribe((s) => {
      if (!available(s) || s.sessionKey !== sessionKey || s.activeId !== activeId || s.paused !== paused)
        exit();
    });
    const button = trigger.current;
    if (Platform.OS !== 'web' || !(button instanceof HTMLElement))
      return () => {
        unsubscribe();
        button?.focus();
      };
    // RN Web portals sit outside the app root. Keep the mounted tabs out of keyboard navigation.
    const root = button.closest<HTMLElement>('#root');
    const inert = root?.inert;
    const hidden = root?.getAttribute('aria-hidden');
    if (root) {
      root.inert = true;
      root.setAttribute('aria-hidden', 'true');
    }
    function changedMember() {
      setStale(true);
      exit();
    }
    function storage({ key, oldValue, newValue }: StorageEvent) {
      if (key === null) return changedMember();
      if (
        key !== headFor(firstId) &&
        !(key.startsWith(memberPrefix) && !key.slice(memberPrefix.length).includes(':'))
      )
        return;
      try {
        if (
          !oldValue ||
          !newValue ||
          JSON.parse(oldValue).member?.order !== JSON.parse(newValue).member?.order
        )
          changedMember();
      } catch {
        changedMember();
      }
    }
    window.addEventListener('storage', storage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', storage);
      if (root) {
        root.inert = !!inert;
        if (hidden == null) root.removeAttribute('aria-hidden');
        else root.setAttribute('aria-hidden', hidden);
      }
      if (button.isConnected && !button.closest('[inert]')) button.focus({ preventScroll: true });
    };
  }, [open, exit]);
  return (
    <>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel="预览首次打开样式"
        disabled={!enabled}
        onPress={enter}
        style={({ pressed }) => [
          between,
          {
            gap: 10,
            padding: 16,
            backgroundColor: C.pale,
            borderRadius: 16,
            opacity: !enabled || pressed ? 0.55 : 1,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ color: C.blue, fontSize: 16, fontWeight: '600' }}>预览首次打开样式</Text>
          <Hint>使用虚构资料，不影响真实档案</Hint>
        </View>
        <ChevronRight color={C.muted} size={18} />
      </Pressable>
      {stale && (
        <Text accessibilityRole="alert" style={{ color: C.red, fontSize: 16, lineHeight: 24 }}>
          其他窗口更改了成员，请刷新页面后核对当前档案。
        </Text>
      )}
      {open && enabled && <PreviewHost exit={exit} />}
    </>
  );
}

function DeleteData({ member }: { member: string }) {
  const erase = useBody((s) => s.erase);
  const demo = useBody((s) => s.demo);
  const legacy = useBody((s) => s.legacy);
  const unconfirmed = useBody((s) => s.removalUnconfirmed);
  const switching = useBody((s) => s.switching);
  const [confirm, set] = useState(false);
  const [error, fail] = useState(false);
  const [busy, wait] = useState(false);
  async function remove() {
    wait(true);
    if (!(await erase())) {
      fail(true);
      wait(false);
    }
  }
  return confirm ? (
    <View style={{ gap: 12 }}>
      <Title style={{ color: C.red }}>永久删除「{member}」？</Title>
      <Hint>
        {demo
          ? '这份建档草稿将被删除，无法恢复。'
          : '这位成员的档案、草稿、训练、饮食和身体记录都将删除，无法恢复。'}
        {demo && legacy && '旧版档案仍会保留，可重新核对。'}
        其他成员和已导出的文件不受影响。
      </Hint>
      {error && (
        <Hint style={{ color: C.red }}>
          {unconfirmed
            ? demo
              ? '无法确认删除结果。请重新打开并核对档案。'
              : '无法确认是否已全部删除。请先在此重试，再重新打开并核对档案。'
            : '未能删除。请检查存储空间及其他窗口的更改，重新打开并核对档案后再试。'}
        </Hint>
      )}
      <Button variant="danger" disabled={busy || switching} label="确认永久删除" onPress={remove} />
      <Button variant="soft" disabled={busy} label="取消" onPress={() => set(false)} />
    </View>
  ) : (
    <Tap style={[row, { gap: 10, minHeight: 44 }]} onPress={() => set(true)}>
      <Trash2 color={C.red} size={20} />
      <Text style={{ color: C.red, fontSize: 16, flexShrink: 1 }}>
        {demo ? '删除建档草稿' : '删除当前档案'}
      </Text>
    </Tap>
  );
}
function SystemAccess() {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Tap
        accessibilityLabel="查看系统权限"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[between, { gap: 8, minHeight: 44 }]}
      >
        <Text style={{ fontSize: 16, color: C.ink, flex: 1 }}>系统权限</Text>
        <ChevronRight
          size={18}
          color={C.muted}
          style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}
        />
      </Tap>
      {open && (
        <>
          <Hint>系统健康数据　不读取设备数据，身体测量需手动记录。</Hint>
          <Hint>相机　不调用相机，记餐可搜索或自定义食物。</Hint>
          <Hint>通知　不发送系统通知，教练提醒只在应用内显示。</Hint>
        </>
      )}
    </View>
  );
}

export default function ProfileScreen({ setup }: { setup: () => void }) {
  const member = useMemberLabel();
  const p = useBody((s) => s.profile);
  const demo = useBody((s) => s.demo);
  const hasDraft = useBody((s) => !!s.draft);
  const storedDraft = useBody((s) => s.storedDraft);
  const blocked = useBody((s) => s.blocked);
  const hidden = useBody((s) => s.hidden);
  const paused = useBody((s) => s.paused);
  const privacyStatus = useBody((s) => s.privacyStatus);
  const patch = useBody((s) => s.patch);
  const [details, expand] = useState(false);
  const [error, fail] = useState(false);
  const progress = completeness(p);
  const editLabel = hasDraft ? '继续填写档案' : demo ? '建立我的档案' : '编辑档案';
  const targets = targetsFor(p, false);
  const rest = targetsFor(p, true);
  return (
    <View style={{ gap: 17 }}>
      {!paused && (
        <Card>
          <Tap
            style={[between, { flexWrap: 'wrap', gap: 10, minHeight: 44 }]}
            onPress={setup}
            accessibilityLabel={editLabel}
          >
            <View style={[row, { gap: 10, maxWidth: '100%' }]}>
              <UserRound size={24} color={C.blue} />
              <Title style={{ flexShrink: 1 }}>{demo ? '示例档案' : member}</Title>
            </View>
            <View style={[row, { gap: 3, maxWidth: '100%' }]}>
              <Text style={{ color: C.blue, fontSize: 16, fontWeight: '600', flexShrink: 1 }}>
                {editLabel}
              </Text>
              <ChevronRight color={C.blue} size={18} />
            </View>
          </Tap>
          <View style={{ gap: 6 }}>
            <View style={[row, { flexWrap: 'wrap', columnGap: 12 }]}>
              <Text style={{ fontSize: 16, color: C.ink }}>{goals[p.goal]}</Text>
              <Text style={{ fontSize: 16, color: C.ink }}>每周 {p.days} 天</Text>
              <Text style={{ fontSize: 16, color: C.ink }}>每次 {p.minutes} 分钟</Text>
            </View>
            {demo ? (
              <Hint>示例记录仅本次有效。</Hint>
            ) : (
              <>
                <Hint>
                  {p.experience}　{p.equipment}　{diets[p.diet]}饮食
                </Hint>
                {progress < 100 && <Hint>档案已填写 {progress}%</Hint>}
                {!!p.restrictions.length && (
                  <Hint style={{ color: C.ink }}>受限部位　{p.restrictions.join('、')}</Hint>
                )}
                {!!p.allergies.length && (
                  <Hint style={{ color: C.ink }}>过敏和忌口　{p.allergies.join('、')}</Hint>
                )}
              </>
            )}
          </View>
        </Card>
      )}
      {!blocked && !paused && (
        <Card style={{ gap: 8 }}>
          <Tap
            style={[between, { gap: 10, minHeight: 44 }]}
            onPress={() => expand(!details)}
            accessibilityState={{ expanded: details }}
          >
            <Title style={{ flex: 1 }}>目标怎么算？</Title>
            <ChevronRight
              size={20}
              color={C.muted}
              style={{ transform: [{ rotate: details ? '90deg' : '0deg' }] }}
            />
          </Tap>
          {details && (
            <>
              {p.weight > 0 && p.height > 0 && (
                <Hint>身体质量指数 BMI　{calculateBMI(p.height, p.weight)}</Hint>
              )}
              {targets && rest ? (
                <>
                  {(
                    [
                      ['训练日', targets],
                      ['休息日', rest],
                    ] as const
                  ).map(([label, values]) => (
                    <View key={label} style={{ gap: 2 }}>
                      <Text style={{ color: C.ink, fontSize: 16, fontWeight: '600' }}>
                        {label} {values.kcal} 千卡
                      </Text>
                      <Hint>
                        蛋白质 {values.protein} 克　脂肪 {values.fat} 克　碳水 {values.carbs} 克
                      </Hint>
                    </View>
                  ))}
                </>
              ) : (
                <Hint>资料不全、跳过健康限制或不适合通用估算时，只记录摄入量。个性化目标请咨询营养师。</Hint>
              )}
              <Hint>BMI 为体重（公斤）除以身高（米）的平方。静息能量按 Mifflin-St Jeor 成人公式估算。</Hint>
              <Hint>
                预设活动系数 {activity(p)}，按目标调整 {offset(p)} 千卡，三餐比例 3∶4∶3。实际需求因人而异。
              </Hint>
              <Hint>
                蛋白质占{p.diet === 'high-protein' ? '25%' : '20%'}，脂肪占
                {p.diet === 'low-carb' ? '34%' : '30%'}，其余为碳水。训练日另加 25 克碳水。
              </Hint>
              <Link
                label="公式原文"
                arrow
                onPress={() => Linking.openURL('https://pubmed.ncbi.nlm.nih.gov/2305711/')}
              />
            </>
          )}
        </Card>
      )}
      <Card style={{ gap: 12 }}>
        <View style={[row, { gap: 10 }]}>
          <ShieldCheck size={22} color={C.blue} />
          <Title style={{ flex: 1 }}>隐私与数据</Title>
        </View>
        <Hint>档案仅存本机，未单独加密，共用者可切换查看。清除应用或浏览器数据会删除所有成员的记录。</Hint>
        {!demo && (
          <View style={{ gap: 6 }}>
            <View style={[between, { gap: 10 }]}>
              <Text style={{ fontSize: 16, color: C.ink, flex: 1 }}>使用本机健康档案</Text>
              <Switch
                accessibilityLabel="使用本机健康档案"
                disabled={!!privacyStatus && privacyStatus !== 'resume-incomplete'}
                trackColor={{ true: C.blue }}
                value={!paused}
                onValueChange={(v) => patch({ paused: !v })}
              />
            </View>
            <Hint>
              {privacyStatus
                ? {
                    'pause-failed': '本页已暂停。本机暂停设置未确认，请重试保存。',
                    'resume-failed': '重新启用未确认，档案仍已暂停。请重试保存。',
                    pausing: '本页的计划、记录和教练已暂停。暂停设置尚未保存到本机。',
                    resuming: '正在确认重新启用，确认前仍保持暂停。',
                    'resume-incomplete': '上次启用未确认，档案仍已暂停。如需使用，请重新打开开关。',
                    unverified: '无法核实上次启用，本页仍保持暂停。请重试核验。',
                  }[privacyStatus]
                : paused
                  ? '计划、记录和教练已暂停。原数据保留，仍可导出或删除。'
                  : '关闭后暂停计划、记录和教练，保留本机数据。'}
            </Hint>
          </View>
        )}
        <SystemAccess />
        {(!demo || hasDraft) && (
          <>
            <Tap
              accessibilityLabel="导出我的数据"
              accessibilityHint={'仅导出「' + member + '」的数据。JSON 含个人信息，请妥善保管。'}
              style={[row, { gap: 10, minHeight: 44 }]}
              onPress={async () => {
                try {
                  await exportData();
                  fail(false);
                } catch {
                  fail(true);
                }
              }}
            >
              <Download color={C.blue} size={20} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: C.blue, fontSize: 16 }}>导出我的数据</Text>
                <Hint>仅导出「{member}」的数据。JSON 含个人信息，请妥善保管。</Hint>
              </View>
            </Tap>
            {error && <Hint style={{ color: C.red }}>无法导出，请检查设备的存储和分享功能。</Hint>}
            {(!demo || storedDraft) && <DeleteData key={demo ? 'draft' : 'member'} member={member} />}
          </>
        )}
        {!!hidden.length && <Link label="恢复已关闭的教练提醒" onPress={() => patch({ hidden: [] })} />}
      </Card>
      <PreviewEntry />
      <Hint style={{ textAlign: 'center', fontSize: 14, lineHeight: 21 }}>
        Body {Constants.expoConfig?.version}
        {Platform.OS === 'android' && Constants.expoConfig?.android?.versionCode
          ? '（构建 ' + Constants.expoConfig.android.versionCode + '）'
          : ''}
        {'　'}非医疗建议{'\n'}安全规则 {ruleVersion}
      </Hint>
    </View>
  );
}
