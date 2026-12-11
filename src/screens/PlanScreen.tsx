import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useUserStore } from '../store/userStore';
import { matchPlan, goalLabels, MatchedPlan } from '../utils/planMatcher';
import { colors } from '../theme/colors';

type Tab = 'plan' | 'diet' | 'tips';

function parseFrequency(freq: string): number {
  if (freq === '1-2') return 2;
  if (freq === '3-4') return 4;
  if (freq === '5+') return 5;
  return 3;
}

export default function PlanScreen() {
  const navigation = useNavigation<any>();
  const { userData } = useUserStore();
  const [tab, setTab] = useState<Tab>('plan');

  const matched: MatchedPlan | null = useMemo(() => {
    if (!userData.goal) return null;
    // 转换为 matchPlan 需要的格式
    const profile = {
      gender: userData.gender as 'male' | 'female',
      height: parseFloat(userData.height) || 0,
      weight: parseFloat(userData.weight) || 0,
      age: parseInt(userData.age) || 25,
      goal: userData.goal as any,
      frequency_per_week: parseFrequency(userData.frequency),
      diet_preference: userData.diet,
    };
    return matchPlan(profile);
  }, [userData]);

  if (!matched) {
    return (
      <View style={styles.container}>
        <Text>请先完成信息收集</Text>
      </View>
    );
  }

  const { plan, matchScore, personalAdjustments } = matched;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* 标题 */}
        <View style={styles.header}>
          <Text style={styles.headerEmoji}>💪</Text>
          <Text style={styles.headerTitle}>{plan.name}</Text>
          <View style={styles.matchBadge}>
            <Text style={styles.matchText}>匹配度 {matchScore}%</Text>
          </View>
        </View>

        <Text style={styles.desc}>{plan.description}</Text>

        {/* 用户画像摘要 */}
        <View style={styles.profileCard}>
          <Text style={styles.profileTitle}>你的画像</Text>
          <View style={styles.profileRow}>
            <Text style={styles.profileLabel}>目标</Text>
            <Text style={styles.profileValue}>
              {goalLabels[userData.goal] || userData.goal}
            </Text>
          </View>
          <View style={styles.profileRow}>
            <Text style={styles.profileLabel}>频率</Text>
            <Text style={styles.profileValue}>每周{parseFrequency(userData.frequency)}天</Text>
          </View>
          <View style={styles.profileRow}>
            <Text style={styles.profileLabel}>级别</Text>
            <Text style={styles.profileValue}>
              {plan.level === 'beginner' ? '新手' : plan.level === 'intermediate' ? '进阶' : '高级'}
            </Text>
          </View>
        </View>

        {/* 个性化调整提示 */}
        {personalAdjustments.length > 0 && (
          <View style={styles.adjustCard}>
            <Text style={styles.adjustTitle}>🔧 个性化调整</Text>
            {personalAdjustments.map((t, i) => (
              <Text key={i} style={styles.adjustItem}>• {t}</Text>
            ))}
          </View>
        )}

        {/* Tab 切换 */}
        <View style={styles.tabBar}>
          {(['plan', 'diet', 'tips'] as Tab[]).map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tab, tab === t && styles.tabActive]}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === 'plan' ? '训练计划' : t === 'diet' ? '饮食方案' : '训练原则'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* 训练计划 */}
        {tab === 'plan' && (
          <View>
            {plan.weeklyPlan.map((day, idx) => (
              <View key={idx} style={styles.dayCard}>
                <View style={styles.dayHeader}>
                  <Text style={styles.dayName}>{day.day}</Text>
                  <Text style={styles.dayTheme}>{day.theme}</Text>
                  <Text style={styles.dayDuration}>⏱ {day.duration}</Text>
                </View>
                {day.exercises.length > 0 && (
                  <View style={styles.exerciseList}>
                    {day.exercises.map((ex, j) => (
                      <View key={j} style={styles.exerciseItem}>
                        <View style={styles.exerciseMain}>
                          <Text style={styles.exerciseName}>{ex.name}</Text>
                          <Text style={styles.exerciseMeta}>
                            {ex.sets}组 × {ex.reps} · 休 {ex.rest}
                          </Text>
                        </View>
                        {ex.tip ? (
                          <Text style={styles.exerciseTip}>💡 {ex.tip}</Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                )}
                {day.cardio && (
                  <View style={styles.cardioBox}>
                    <Text style={styles.cardioText}>
                      🏃 {day.cardio.type} · {day.cardio.duration}
                      {day.cardio.intensity ? ` · ${day.cardio.intensity}` : ''}
                    </Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}

        {/* 饮食方案 */}
        {tab === 'diet' && (
          <View>
            <View style={styles.dietHeader}>
              <Text style={styles.dietCalories}>
                📊 每日 {plan.dietPlan.dailyCalories} 千卡
              </Text>
              <Text style={styles.dietMacro}>
                蛋白 {plan.dietPlan.macroSplit.protein} · 
                碳水 {plan.dietPlan.macroSplit.carbs} · 
                脂肪 {plan.dietPlan.macroSplit.fat}
              </Text>
            </View>
            {plan.dietPlan.meals.map((meal, idx) => (
              <View key={idx} style={styles.mealCard}>
                <View style={styles.mealHeader}>
                  <Text style={styles.mealName}>{meal.meal}</Text>
                  <Text style={styles.mealCals}>{meal.calories} 千卡</Text>
                </View>
                <Text style={styles.mealMacro}>
                  P{meal.protein}g · C{meal.carbs}g · F{meal.fat}g
                </Text>
                <Text style={styles.mealExample}>🍽 {meal.example}</Text>
              </View>
            ))}
            {plan.dietPlan.supplements && plan.dietPlan.supplements.length > 0 && (
              <View style={styles.supplementCard}>
                <Text style={styles.supplementTitle}>💊 推荐补剂</Text>
                <Text style={styles.supplementText}>
                  {plan.dietPlan.supplements.join(' · ')}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* 训练原则 */}
        {tab === 'tips' && (
          <View>
            <View style={styles.tipSection}>
              <Text style={styles.tipSectionTitle}>📚 训练原则</Text>
              {plan.principles.map((p, i) => (
                <Text key={i} style={styles.tipItem}>• {p}</Text>
              ))}
            </View>
            {plan.progression && (
              <View style={styles.tipSection}>
                <Text style={styles.tipSectionTitle}>📈 进阶建议</Text>
                <Text style={styles.tipItem}>{plan.progression}</Text>
              </View>
            )}
            {plan.deloadSchedule && (
              <View style={styles.tipSection}>
                <Text style={styles.tipSectionTitle}>🔄 减载安排</Text>
                <Text style={styles.tipItem}>{plan.deloadSchedule}</Text>
              </View>
            )}
            <View style={styles.tipSection}>
              <Text style={styles.tipSectionTitle}>🥗 饮食提示</Text>
              {plan.dietPlan.tips.map((t, i) => (
                <Text key={i} style={styles.tipItem}>• {t}</Text>
              ))}
            </View>
          </View>
        )}

        {/* 底部按钮 */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.btnSecondary}
            onPress={() => navigation.navigate('Complete')}
          >
            <Text style={styles.btnSecondaryText}>返回摘要</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingBottom: 40 },
  header: {
    alignItems: 'center',
    paddingTop: 40,
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  headerEmoji: { fontSize: 48 },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginTop: 4,
  },
  matchBadge: {
    marginTop: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 20,
  },
  matchText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  desc: {
    marginHorizontal: 24,
    marginTop: 12,
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  profileCard: {
    margin: 16,
    padding: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  profileTitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 8,
    fontWeight: '600',
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  profileLabel: { color: colors.textSecondary, fontSize: 14 },
  profileValue: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  adjustCard: {
    marginHorizontal: 16,
    padding: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#3B82F6',
  },
  adjustTitle: { fontSize: 14, fontWeight: '600', color: '#1E40AF', marginBottom: 4 },
  adjustItem: { fontSize: 13, color: '#1E40AF', lineHeight: 20 },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 4,
    elevation: 2,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.primary },
  tabText: { fontSize: 13, color: colors.textSecondary, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  dayCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  dayHeader: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9', paddingBottom: 8, marginBottom: 8 },
  dayName: { fontSize: 16, fontWeight: 'bold', color: colors.primary },
  dayTheme: { fontSize: 14, color: colors.textPrimary, marginTop: 2 },
  dayDuration: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  exerciseList: {},
  exerciseItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  exerciseMain: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  exerciseName: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  exerciseMeta: { fontSize: 12, color: colors.primary },
  exerciseTip: { fontSize: 12, color: colors.textSecondary, marginTop: 4, fontStyle: 'italic' },
  cardioBox: {
    marginTop: 8,
    padding: 8,
    backgroundColor: '#F0FDF4',
    borderRadius: 8,
  },
  cardioText: { fontSize: 13, color: '#16A34A' },
  dietHeader: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    alignItems: 'center',
    elevation: 2,
  },
  dietCalories: { fontSize: 20, fontWeight: 'bold', color: colors.primary },
  dietMacro: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  mealCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 14,
    backgroundColor: '#fff',
    borderRadius: 12,
    elevation: 2,
  },
  mealHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  mealName: { fontSize: 15, fontWeight: 'bold', color: colors.textPrimary },
  mealCals: { fontSize: 14, color: colors.primary, fontWeight: '600' },
  mealMacro: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  mealExample: { fontSize: 13, color: colors.textSecondary, marginTop: 6, lineHeight: 18 },
  supplementCard: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
  },
  supplementTitle: { fontSize: 14, fontWeight: 'bold', color: '#92400E', marginBottom: 4 },
  supplementText: { fontSize: 13, color: '#92400E' },
  tipSection: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 14,
    backgroundColor: '#fff',
    borderRadius: 12,
    elevation: 2,
  },
  tipSectionTitle: { fontSize: 15, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 8 },
  tipItem: { fontSize: 13, color: colors.textSecondary, lineHeight: 22 },
  footer: { alignItems: 'center', marginTop: 20 },
  btnSecondary: {
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  btnSecondaryText: { color: colors.primary, fontWeight: '600', fontSize: 14 },
});
