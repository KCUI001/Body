import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import CustomButton from '../components/CustomButton';
import { useUserStore } from '../store/userStore';
import { RootStackParamList } from '../navigation/AppNavigator';
import { colors, fontSizes, spacing, borderRadius } from '../theme/colors';
import { calculateBMI, getBMIStatus, calculateDailyCalories, getGoalCalorieAdjustment } from '../utils/calculations';

type Props = NativeStackScreenProps<RootStackParamList, 'Complete'>;

export const CompleteScreen: React.FC<Props> = ({ navigation }) => {
  const { userData, resetData } = useUserStore();

  const bmi = calculateBMI(parseFloat(userData.height) || 0, parseFloat(userData.weight) || 0);
  const bmiStatus = getBMIStatus(bmi);
  const baseCalories = calculateDailyCalories(
    userData.gender as 'male' | 'female',
    parseFloat(userData.height) || 0, parseFloat(userData.weight) || 0,
    parseInt(userData.age) || 25, userData.frequency
  );
  const targetCalories = baseCalories + getGoalCalorieAdjustment(userData.goal);

  const goalMap: Record<string, string> = { lose: '🔥 减脂瘦身', gain: '💪 增肌塑形', maintain: '⚖️ 保持健康', endurance: '🏃 提升耐力' };
  const freqMap: Record<string, string> = { '1-2': '每周 1-2 次', '3-4': '每周 3-4 次', '5+': '每周 5 次以上' };
  const dietMap: Record<string, string> = { normal: '🍚 正常饮食', 'high-protein': '🥩 高蛋白', 'low-carb': '🥑 低碳水', vegetarian: '🥗 素食' };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.successIcon}>✅</Text>
        <Text style={styles.title}>设置完成！</Text>
        <Text style={styles.subtitle}>我们已为你准备好个性化建议</Text>

        <View style={styles.summaryCard}>
          <View style={styles.summaryItem}><Text style={styles.summaryLabel}>性别</Text><Text style={styles.summaryValue}>{userData.gender === 'male' ? '👨 男' : '👩 女'}</Text></View>
          <View style={styles.summaryItem}><Text style={styles.summaryLabel}>身体数据</Text><Text style={styles.summaryValue}>{userData.height}cm / {userData.weight}kg / {userData.age}岁</Text></View>
          <View style={styles.summaryItem}><Text style={styles.summaryLabel}>BMI</Text><Text style={styles.summaryValue}>{bmi} ({bmiStatus})</Text></View>
          <View style={styles.summaryItem}><Text style={styles.summaryLabel}>运动目的</Text><Text style={styles.summaryValue}>{goalMap[userData.goal]}</Text></View>
          <View style={styles.summaryItem}><Text style={styles.summaryLabel}>运动频率</Text><Text style={styles.summaryValue}>{freqMap[userData.frequency]}</Text></View>
          <View style={styles.summaryItem}><Text style={styles.summaryLabel}>饮食偏好</Text><Text style={styles.summaryValue}>{dietMap[userData.diet] || dietMap['normal']}</Text></View>
        </View>

        <View style={styles.recommendCard}>
          <Text style={styles.recommendTitle}>📊 每日推荐</Text>
          <View style={styles.recommendItem}><Text style={styles.recommendLabel}>目标卡路里</Text><Text style={styles.recommendValue}>{targetCalories} kcal</Text></View>
          <View style={styles.recommendItem}><Text style={styles.recommendLabel}>基础代谢</Text><Text style={styles.recommendValue}>{baseCalories} kcal</Text></View>
        </View>

        <CustomButton title="💪 生成我的健身计划" type="primary" onPress={() => navigation.navigate('Plan')} style={styles.planButton} />
        <CustomButton title="返回首页" type="secondary" onPress={() => { resetData(); navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] }); }} style={styles.homeButton} />
        <Text style={styles.comingSoon}>更多功能即将推出...</Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1 },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.xxxl, paddingBottom: spacing.xxxl * 2 },
  successIcon: { fontSize: 72, textAlign: 'center', marginBottom: spacing.lg },
  title: { fontSize: fontSizes.xxl, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: spacing.sm },
  subtitle: { fontSize: fontSizes.md, color: colors.textLight, textAlign: 'center', marginBottom: spacing.xxxl },
  summaryCard: { backgroundColor: colors.white, borderRadius: borderRadius.md, padding: spacing.xl, marginBottom: spacing.xl },
  summaryItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  summaryLabel: { fontSize: fontSizes.sm, color: colors.textLight },
  summaryValue: { fontSize: fontSizes.sm, fontWeight: '600', color: colors.text },
  recommendCard: { backgroundColor: colors.primaryLight, borderRadius: borderRadius.md, padding: spacing.xl, marginBottom: spacing.xxxl },
  recommendTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.primary, marginBottom: spacing.md },
  recommendItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.sm },
  recommendLabel: { fontSize: fontSizes.sm, color: colors.text },
  recommendValue: { fontSize: fontSizes.md, fontWeight: '700', color: colors.primary },
  homeButton: { width: '100%', marginBottom: spacing.lg },
  planButton: { width: '100%', marginBottom: spacing.md },
  comingSoon: { fontSize: fontSizes.sm, color: colors.textLight, textAlign: 'center' },
});

export default CompleteScreen;
