import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fontSizes, spacing } from '../theme/colors';
import { APP_VERSION } from '../utils/version';

interface Props { onAgree: () => void; }

export const PrivacyConsent: React.FC<Props> = ({ onAgree }) => (
  <SafeAreaView style={styles.safe}>
    <ScrollView style={styles.container}>
      <Text style={styles.title}>欢迎使用 Body</Text>
      <Text style={styles.subtitle}>在开始之前，请阅读以下内容</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📋 我们收集的信息</Text>
        <Text style={styles.sectionText}>
          · 性别、身高、体重、年龄等基本身体数据{'\n'}
          · 运动目的、运动频率、饮食偏好{'\n'}
          · 你主动记录的运动和饮食内容
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🔒 数据存储</Text>
        <Text style={styles.sectionText}>
          · 所有数据保存在你的设备本地{'\n'}
          · 我们不会上传到任何服务器（除非你主动登录账户）{'\n'}
          · 你可以随时删除所有数据
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📱 相机权限</Text>
        <Text style={styles.sectionText}>
          · 仅在你使用拍照功能时申请{'\n'}
          · 照片仅用于食物识别，不上传{'\n'}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🩺 健康声明</Text>
        <Text style={styles.sectionText}>
          · 本应用提供的建议仅供参考{'\n'}
          · 不能替代专业医疗意见{'\n'}
          · 如有健康问题，请咨询医生
        </Text>
      </View>

      <TouchableOpacity style={styles.agreeButton} onPress={onAgree}>
        <Text style={styles.agreeText}>我已阅读并同意</Text>
      </TouchableOpacity>

      <Text style={styles.version}>Body v{APP_VERSION}</Text>
    </ScrollView>
  </SafeAreaView>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, padding: spacing.xxl },
  title: { fontSize: fontSizes.xxl, fontWeight: '700', color: colors.primary, textAlign: 'center', marginBottom: spacing.sm },
  subtitle: { fontSize: fontSizes.md, color: colors.textLight, textAlign: 'center', marginBottom: spacing.xxxl },
  section: { backgroundColor: colors.white, borderRadius: 12, padding: spacing.xl, marginBottom: spacing.lg },
  sectionTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  sectionText: { fontSize: fontSizes.sm, color: colors.text, lineHeight: 22 },
  agreeButton: { backgroundColor: colors.primary, borderRadius: 10, paddingVertical: spacing.lg, alignItems: 'center', marginTop: spacing.xxxl, marginBottom: spacing.lg },
  agreeText: { color: colors.white, fontSize: fontSizes.md, fontWeight: '600' },
  version: { textAlign: 'center', fontSize: fontSizes.xs, color: colors.textLight },
});

export default PrivacyConsent;
