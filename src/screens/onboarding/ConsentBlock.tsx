import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Dialog, useDialog } from '../../components/Dialog';
import { Button, C, Card, Hint, Link, Title } from '../../ui';

function Summary() {
  return (
    <>
      <Text style={{ fontSize: 16, lineHeight: 25, color: C.ink }}>
        用身体数据、训练条件、健康限制和饮食偏好安排训练、估算营养。档案、草稿和记录只存本机，不上传，未单独加密，共用者都能查看。
      </Text>
      <Hint>仅供健康成年人参考，非医疗建议。不适请停练并咨询专业人员。</Hint>
    </>
  );
}
export function PrivacyDetails({ close }: { close: () => void }) {
  const motion = useDialog(close);
  return (
    <Dialog motion={motion}>
      <Card style={{ width: '100%', maxWidth: 460, maxHeight: '94%' }}>
        <ScrollView contentContainerStyle={{ gap: 14 }}>
          <Title>隐私与使用说明</Title>
          <Summary />
          <Hint>请勿在共用设备上填写敏感信息。替家人填写前请先征得对方同意。</Hint>
          <Hint>训练场地选填，只做记录。示例记录不会带入个人档案。发现旧版档案时，请先核对资料再继续。</Hint>
          <Hint>你可以在「我的」暂停使用、导出或删除当前档案。暂停时保留本机数据。</Hint>
          <Hint>清除应用或浏览器数据会丢失所有成员的记录。已导出的文件不会自动删除，请妥善保管。</Hint>
          <Button label="关闭说明" onPress={motion.close} />
        </ScrollView>
      </Card>
    </Dialog>
  );
}
export default function ConsentBlock({
  adding,
  legacy,
  agree,
  leave,
}: {
  adding?: boolean;
  legacy?: boolean;
  agree: () => void;
  leave: () => void;
}) {
  const [details, show] = React.useState(false);
  return (
    <>
      <Title>{adding ? '为家人建档' : legacy ? '核对旧版档案' : '建立我的档案'}</Title>
      {adding && (
        <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: C.ink }}>
          请先征得家人同意，再替对方填写，记录分开保存。
        </Text>
      )}
      <Summary />
      <View style={{ alignItems: 'flex-start' }}>
        <Link label="查看详细说明" onPress={() => show(true)} />
      </View>
      <Button label="同意并继续" onPress={agree} />
      {adding && <Button label="取消" variant="soft" onPress={leave} />}
      {details && <PrivacyDetails close={() => show(false)} />}
    </>
  );
}
