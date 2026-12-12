import React, { useState } from 'react';
import { View, Text, Switch, Linking } from 'react-native';
import { Download, Trash2, ShieldCheck, ChevronRight, UserRound } from 'lucide-react-native';
import { useBody } from '../store/body';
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

export function DeleteData({ done }: { done: () => void }) {
  const erase = useBody((s) => s.erase);
  const [confirm, set] = useState(false);
  const [error, fail] = useState(false);
  const [busy, wait] = useState(false);
  async function remove() {
    wait(true);
    if (await erase()) {
      set(false);
      done();
    } else {
      fail(true);
      wait(false);
    }
  }
  return confirm ? (
    <View style={{ gap: 12 }}>
      <Title style={{ color: C.red }}>删除这台设备上的全部 Body 数据？</Title>
      <Hint>档案、草稿、训练、饮食和身体记录会一并删除，无法恢复。你导出的文件不受影响。</Hint>
      {error && <Hint style={{ color: C.red }}>删除失败，请重试。</Hint>}
      <Button variant="danger" disabled={busy} label="确认永久删除" onPress={remove} />
      <Button variant="soft" disabled={busy} label="取消" onPress={() => set(false)} />
    </View>
  ) : (
    <Tap style={[row, { gap: 10, minHeight: 44 }]} onPress={() => set(true)}>
      <Trash2 color={C.red} size={20} />
      <Text style={{ color: C.red, fontSize: 16 }}>删除本机数据</Text>
    </Tap>
  );
}
export default function ProfileScreen({ setup, done }: { setup: () => void; done: () => void }) {
  const { profile: p, demo, draft, blocked, hidden, paused, patch } = useBody();
  const [details, expand] = useState(false);
  const [error, fail] = useState(false);
  const targets = targetsFor(p, false);
  const rest = targetsFor(p, true);
  return (
    <View style={{ gap: 17 }}>
      {!paused && (
        <Card>
          <Tap style={[row, { gap: 15 }]} onPress={setup}>
            <UserRound size={26} color={C.blue} />
            <View style={{ flex: 1, gap: 3 }}>
              <Title>{demo ? '示例档案' : p.name || '个人档案'}</Title>
              <Hint>
                {demo ? '试用记录仅在本次打开期间保留' : '已填写 ' + completeness(p) + '%　编辑目标和偏好'}
              </Hint>
            </View>
            <ChevronRight color={C.muted} size={22} />
          </Tap>
          <Hint>
            {goals[p.goal]}　每周 {p.days} 天，每次 {p.minutes} 分钟{'\n'}
            {p.experience}　{p.equipment}　{diets[p.diet]}饮食
          </Hint>
          {!demo && (
            <Hint>
              受限部位　{p.restrictions.join('、') || '未标记'}
              {p.allergies.length ? '\n过敏和忌口　' + p.allergies.join('、') : ''}
            </Hint>
          )}
          <Button label={draft ? '继续填写档案' : demo ? '建立我的档案' : '编辑档案'} onPress={setup} />
        </Card>
      )}
      {!blocked && !paused && (
        <Card>
          <View style={between}>
            <Title>目标怎么算？</Title>
            <Link label={details ? '收起' : '展开依据'} onPress={() => expand(!details)} />
          </View>
          {p.weight > 0 && p.height > 0 && <Hint>身体质量指数 BMI　{calculateBMI(p.height, p.weight)}</Hint>}
          {targets && rest ? (
            <Hint>
              训练日 {targets.kcal} 千卡　休息日 {rest.kcal} 千卡
            </Hint>
          ) : (
            <Hint>
              缺少身体数据、跳过健康限制或数据不适合通用估算时，只记录摄入量。需要个体化目标请咨询营养师。
            </Hint>
          )}
          {details && (
            <>
              <Hint>
                BMI 是体重（公斤）除以身高（米）的平方。静息能量按 Mifflin-St Jeor
                成人公式估算，日常活动系数暂取 {activity(p)}，再按目标调整 {offset(p)} 千卡。
              </Hint>
              <Hint>
                蛋白质按{p.diet === 'high-protein' ? '25%' : '20%'}、脂肪按
                {p.diet === 'low-carb' ? '34%' : '30%'}分配，其余为碳水。训练日另加 25
                克碳水。活动系数、目标调整和三餐比例（3∶4∶3）是应用预设，实际需求因人而异。
              </Hint>
              <Link
                label="查看静息能量公式原文"
                arrow
                onPress={() => Linking.openURL('https://pubmed.ncbi.nlm.nih.gov/2305711/')}
              />
            </>
          )}
        </Card>
      )}
      <Card>
        <View style={[row, { gap: 10 }]}>
          <ShieldCheck size={22} color={C.blue} />
          <Title>隐私与数据</Title>
        </View>
        <Hint>
          档案和记录只保存在本机，未单独加密。Body 不提供云端备份，清除应用或浏览器数据会丢失记录。Body
          不读取相机、系统健康数据或通知。
        </Hint>
        {!demo && (
          <View style={between}>
            <Text style={{ fontSize: 16, color: C.ink }}>使用本机健康档案</Text>
            <Switch
              accessibilityLabel="使用本机健康档案"
              trackColor={{ true: C.blue }}
              value={!paused}
              onValueChange={(v) => patch({ paused: !v })}
            />
          </View>
        )}
        {paused && <Hint>已暂停计划、记录和教练。原有数据会保留，随时可以重新开启。</Hint>}
        {(!demo || draft) && (
          <>
            <Hint>导出的 JSON 包含个人信息，请妥善保管。</Hint>
            <Tap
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
              <Text style={{ color: C.blue, fontSize: 16 }}>导出我的数据</Text>
            </Tap>
            {error && <Hint style={{ color: C.red }}>无法导出，请检查设备的存储和分享功能。</Hint>}
            <DeleteData done={done} />
          </>
        )}
        {!!hidden.length && <Link label="恢复已关闭的教练提醒" onPress={() => patch({ hidden: [] })} />}
      </Card>
      <Hint>
        Body {Constants.expoConfig?.version}　内容与安全规则 {ruleVersion}　非医疗建议
      </Hint>
    </View>
  );
}
