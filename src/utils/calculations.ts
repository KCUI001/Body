export function calculateBMI(height: number, weight: number): number {
  const h = height / 100;
  return Number((weight / (h * h)).toFixed(1));
}

export function getBMIStatus(bmi: number): string {
  if (bmi < 18.5) return '偏瘦';
  if (bmi < 24) return '正常';
  if (bmi < 28) return '偏胖';
  return '肥胖';
}

export function calculateDailyCalories(
  gender: 'male' | 'female', height: number, weight: number, age: number, activityLevel: string
): number {
  let bmr: number;
  if (gender === 'male') {
    bmr = 88.362 + 13.397 * weight + 4.799 * height - 5.677 * age;
  } else {
    bmr = 447.593 + 9.247 * weight + 3.098 * height - 4.330 * age;
  }
  const mult = { '1-2': 1.2, '3-4': 1.4, '5+': 1.6 }[activityLevel] || 1.2;
  return Math.round(bmr * mult);
}

export function getGoalCalorieAdjustment(goal: string): number {
  return { lose: -300, gain: 300, maintain: 0, endurance: 200 }[goal] || 0;
}
