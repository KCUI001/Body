// 健身计划匹配引擎
// 根据用户画像从模板库中选择最优计划 + 个性化微调

import { WorkoutPlan, workoutPlans, adjustDietByPreference } from '../data/workoutPlans';

export interface UserProfile {
  gender: 'male' | 'female' | '';
  height: number;
  weight: number;
  age: number;
  goal: string;
  frequency_per_week: number;
  diet_preference?: string;
}

export interface MatchedPlan {
  plan: WorkoutPlan;
  matchScore: number;      // 匹配分 0-100
  personalAdjustments: string[]; // 根据用户数据做的个性化调整
}

export function matchPlan(profile: UserProfile): MatchedPlan {
  const candidates = workoutPlans.filter(
    (p) => p.goal === profile.goal
  );

  if (candidates.length === 0) {
    // 找不到精确匹配，用默认
    const defaultPlan = workoutPlans.find((p) => p.goal === 'maintain')!;
    return finalize(defaultPlan, profile, 60);
  }

  // 频率匹配（差1档可以接受）
  let best: WorkoutPlan | null = null;
  let bestScore = 0;

  for (const plan of candidates) {
    let score = 100;

    // 频率匹配：完全一致 +10 分，差1档 0 分，差2档 -20 分
    const freqDiff = Math.abs(plan.frequency_per_week - profile.frequency_per_week);
    if (freqDiff === 0) score += 10;
    else if (freqDiff === 1) score += 0;
    else score -= 20;

    // 级别推断：BMI 和 运动经验
    const bmi = calculateBMI(profile.height, profile.weight);
    const experienceScore = inferExperience(profile);
    if (plan.level === experienceScore) score += 5;

    score = Math.max(0, Math.min(100, score));
    if (score > bestScore) {
      bestScore = score;
      best = plan;
    }
  }

  if (!best) best = candidates[0];

  return finalize(best, profile, bestScore);
}

function finalize(plan: WorkoutPlan, profile: UserProfile, score: number): MatchedPlan {
  const adjustments: string[] = [];
  let finalPlan = plan;

  // 饮食偏好微调
  if (profile.diet_preference && profile.diet_preference !== 'normal') {
    finalPlan = {
      ...finalPlan,
      dietPlan: adjustDietByPreference(finalPlan.dietPlan, profile.diet_preference),
    };
    const prefNames: Record<string, string> = {
      high_protein: '高蛋白',
      low_carb: '低碳水',
      vegetarian: '素食',
    };
    adjustments.push(`已根据你的${prefNames[profile.diet_preference] || ''}偏好调整饮食方案`);
  }

  // 年龄调整
  if (profile.age >= 50) {
    adjustments.push('建议每组次数略减，多做热身和拉伸');
  } else if (profile.age <= 18) {
    adjustments.push('注意渐进负荷，避免过度训练');
  }

  // BMI 调整
  const bmi = calculateBMI(profile.height, profile.weight);
  if (bmi < 18.5 && profile.goal === 'fat_loss') {
    adjustments.push('你的BMI偏低，减脂期间注意不要过度节食');
  } else if (bmi >= 28 && profile.goal === 'muscle_gain') {
    adjustments.push('体脂偏高，建议先减脂再冲增肌');
  }

  return {
    plan: finalPlan,
    matchScore: score,
    personalAdjustments: adjustments,
  };
}

function calculateBMI(height: number, weight: number): number {
  const h = height / 100;
  return weight / (h * h);
}

function inferExperience(profile: UserProfile): 'beginner' | 'intermediate' | 'advanced' {
  if (profile.frequency_per_week >= 5) return 'advanced';
  if (profile.frequency_per_week >= 4) return 'intermediate';
  return 'beginner';
}

// 目标中文映射
export const goalLabels: Record<string, string> = {
  fat_loss: '减脂',
  muscle_gain: '增肌',
  maintain: '保持健康',
  endurance: '提升耐力',
};
