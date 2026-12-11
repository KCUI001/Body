// 健身计划模板库
// 基于科学训练原则 + 权威来源整理
// 覆盖 4 种目标 × 3 种频率 = 12 套基础模板

export interface Exercise {
  name: string;
  sets: number;
  reps: string;      // 可以是 "8-12" 或 "60秒"
  rest: string;      // 组间休息，如 "60秒" "2min"
  tip?: string;      // 动作要领
}

export interface DayPlan {
  day: string;           // 周一、周二...
  theme: string;         // 训练主题，如 "胸+三头" "有氧+HIIT"
  duration: string;      // 时长，如 "45分钟"
  focus?: string;        // 肌肉群
  exercises: Exercise[];
  cardio?: {
    type: string;        // 有氧类型
    duration: string;    // 时长
    intensity?: string;  // 强度说明
  };
}

export interface MealPlan {
  meal: string;          // 早餐/午餐/晚餐
  calories: number;      // 建议热量（千卡）
  protein: number;       // 蛋白 (g)
  carbs: number;         // 碳水 (g)
  fat: number;           // 脂肪 (g)
  example: string;       // 示例
}

export interface DietPlan {
  dailyCalories: number;
  macroSplit: { protein: string; carbs: string; fat: string };
  meals: MealPlan[];
  tips: string[];
  supplements?: string[];
}

export interface WorkoutPlan {
  id: string;
  name: string;              // 计划名称
  goal: 'fat_loss' | 'muscle_gain' | 'maintain' | 'endurance';
  level: 'beginner' | 'intermediate' | 'advanced';
  frequency_per_week: number;  // 每周训练天数
  description: string;
  weeklyPlan: DayPlan[];
  dietPlan: DietPlan;
  principles: string[];      // 训练原则
  progression?: string;      // 进阶建议
  deloadSchedule?: string;   // 减载安排
}

// ============ 减脂系列 ============

const fatLossBeginner3x: WorkoutPlan = {
  id: 'fat-loss-beginner-3x',
  name: '减脂 · 新手3天版',
  goal: 'fat_loss',
  level: 'beginner',
  frequency_per_week: 3,
  description: '每周3天全身训练 + 2-3天轻量有氧，适合刚开始运动的减脂新手',
  principles: [
    '组间休息30-60秒，提高代谢密度',
    '每次训练都覆盖所有大肌群',
    '渐进超负荷靠加重量，不靠加组数',
    '减脂期需保留肌肉：每公斤体重1.8-2.4g蛋白质',
  ],
  weeklyPlan: [
    {
      day: '周一',
      theme: '全身A（复合动作优先）',
      duration: '40-45分钟',
      exercises: [
        { name: '高脚杯深蹲', sets: 3, reps: '12-15', rest: '60秒', tip: '膝盖方向与脚尖一致，下蹲至大腿平行地面' },
        { name: '俯卧撑（跪姿/标准）', sets: 3, reps: '8-12', rest: '60秒', tip: '身体成直线，核心收紧' },
        { name: '哑铃划船', sets: 3, reps: '12-15', rest: '60秒', tip: '拉肘向后，挤压肩胛骨' },
        { name: '平板支撑', sets: 3, reps: '30-45秒', rest: '45秒', tip: '腰腹收紧，不要塌腰或撅屁股' },
        { name: '罗马尼亚硬拉', sets: 3, reps: '6-8', rest: '90秒', tip: '膝盖微屈，髋主导后移，感受腘绳肌拉伸' },
      ],
      cardio: { type: '快走/慢跑', duration: '15分钟', intensity: 'Zone 2（能说话但不能唱歌）' },
    },
    { day: '周二', theme: '休息或轻活动', duration: '自由安排', exercises: [], cardio: { type: '快走/散步', duration: '30-60分钟', intensity: '轻松' } },
    {
      day: '周三',
      theme: '有氧 + HIIT',
      duration: '30-40分钟',
      exercises: [],
      cardio: { type: 'HIIT', duration: '20分钟', intensity: '30秒全力跑 / 90秒快走 × 8组' },
    },
    { day: '周四', theme: '休息', duration: '-', exercises: [] },
    {
      day: '周五',
      theme: '全身B',
      duration: '40-45分钟',
      exercises: [
        { name: '哑铃箭步蹲', sets: 3, reps: '8-10/腿', rest: '60秒', tip: '跨步要大，下蹲时前后腿各90度' },
        { name: '哑铃肩推', sets: 3, reps: '12-15', rest: '60秒', tip: '核心收紧，推至手臂自然伸直' },
        { name: '绳索夹胸', sets: 3, reps: '12-15', rest: '60秒', tip: '挤压胸肌，肘关节微屈' },
        { name: '卷腹', sets: 3, reps: '15-20', rest: '45秒', tip: '用腹部力量起身，不要靠脖子' },
        { name: '开合跳', sets: 3, reps: '30秒', rest: '30秒', tip: '持续保持心率' },
      ],
      cardio: { type: '跳绳', duration: '10分钟', intensity: '中高强度' },
    },
    { day: '周六', theme: '休息或核心训练', duration: '可选', exercises: [{ name: '侧平板支撑', sets: 2, reps: '30秒/侧', rest: '30秒' }] },
    { day: '周日', theme: '全身C + 步行', duration: '30分钟训练 + 8000步', exercises: [
      { name: '壶铃摇摆', sets: 3, reps: '15', rest: '60秒', tip: '髋主导，手臂只是钩子' },
      { name: '俯身哑铃划船', sets: 3, reps: '12', rest: '60秒' },
      { name: '靠墙静蹲', sets: 3, reps: '60秒', rest: '45秒' },
    ] },
  ],
  dietPlan: {
    dailyCalories: 1800,
    macroSplit: { protein: '35%', carbs: '40%', fat: '25%' },
    meals: [
      { meal: '早餐', calories: 450, protein: 40, carbs: 45, fat: 15, example: '燕麦粥 + 水煮蛋2个 + 牛奶 + 一根香蕉' },
      { meal: '午餐', calories: 600, protein: 50, carbs: 60, fat: 20, example: '糙米饭1碗 + 鸡胸肉/鱼肉200g + 西兰花胡萝卜沙拉' },
      { meal: '晚餐', calories: 550, protein: 45, carbs: 50, fat: 18, example: '红薯/玉米1份 + 瘦牛肉/豆腐 + 绿叶蔬菜' },
      { meal: '加餐', calories: 200, protein: 20, carbs: 15, fat: 8, example: '希腊酸奶 + 坚果一小把 / 蛋白粉冲饮' },
    ],
    tips: [
      '热量赤字300-500大卡/天，不要太激进',
      '多喝水（2-3L/天），促进代谢',
      '餐前喝一杯水，增加饱腹感',
      '精制碳水减半，换成粗粮',
    ],
    supplements: ['乳清蛋白粉（可选）', '维生素D3（建议）', '鱼油（可选）'],
  },
};

const fatLossBeginner4x: WorkoutPlan = {
  ...fatLossBeginner3x,
  id: 'fat-loss-beginner-4x',
  name: '减脂 · 新手4天版',
  frequency_per_week: 4,
  description: '每周4天（2天上肢 + 2天下肢 + 有氧），适合有一定时间基础的减脂新手',
  weeklyPlan: [
    { day: '周一', theme: '上肢（推）', duration: '45分钟', exercises: [
      { name: '哑铃卧推', sets: 3, reps: '10-12', rest: '60秒' },
      { name: '哑铃肩推', sets: 3, reps: '12-15', rest: '60秒' },
      { name: '绳索侧平举', sets: 3, reps: '15-20', rest: '45秒' },
      { name: '俯卧撑', sets: 3, reps: '力竭', rest: '60秒' },
    ], cardio: { type: '跑步机快走', duration: '15分钟' } },
    { day: '周二', theme: '下肢（股四头）', duration: '45分钟', exercises: [
      { name: '高脚杯深蹲', sets: 4, reps: '12-15', rest: '60秒' },
      { name: '保加利亚分蹲', sets: 3, reps: '10-12/腿', rest: '60秒' },
      { name: '腿举', sets: 3, reps: '12-15', rest: '60秒' },
      { name: '站姿提踵', sets: 4, reps: '15-20', rest: '45秒' },
    ], cardio: { type: '椭圆机', duration: '10分钟' } },
    { day: '周三', theme: '休息或轻有氧', duration: '30分钟', exercises: [], cardio: { type: '快走/骑行', duration: '30分钟' } },
    { day: '周四', theme: '上肢（拉）', duration: '45分钟', exercises: [
      { name: '高位下拉', sets: 4, reps: '10-12', rest: '60秒' },
      { name: '坐姿绳索划船', sets: 3, reps: '12-15', rest: '60秒' },
      { name: '二头弯举', sets: 3, reps: '12-15', rest: '45秒' },
      { name: '绳索面拉', sets: 3, reps: '15', rest: '45秒' },
    ], cardio: { type: '跳绳', duration: '10分钟' } },
    { day: '周五', theme: '下肢（后链）', duration: '45分钟', exercises: [
      { name: '罗马尼亚硬拉', sets: 4, reps: '8-10', rest: '90秒' },
      { name: '杠铃臀桥', sets: 3, reps: '12-15', rest: '60秒' },
      { name: '仰卧腿弯举', sets: 3, reps: '12-15', rest: '60秒' },
      { name: '平板支撑', sets: 3, reps: '45-60秒', rest: '45秒' },
    ], cardio: { type: 'HIIT', duration: '15分钟', intensity: '20秒全力 / 40秒休息 × 10组' } },
    { day: '周六', theme: '休息', duration: '-', exercises: [] },
    { day: '周日', theme: '休息', duration: '-', exercises: [] },
  ],
};

// ============ 增肌系列 ============

const muscleGainBeginner3x: WorkoutPlan = {
  id: 'muscle-gain-beginner-3x',
  name: '增肌 · 新手3天全身版',
  goal: 'muscle_gain',
  level: 'beginner',
  frequency_per_week: 3,
  description: '每周3天全身训练，所有大肌群每周3次刺激，适合增肌新手（8-12周周期）',
  principles: [
    '复合动作为主，每次覆盖所有大肌群',
    '渐进超负荷：上肢+2.5kg / 下肢+5kg',
    '每次训练45-55分钟',
    '正热量盈余250-500大卡/天',
    '蛋白1.6-2.0g/kg体重',
  ],
  weeklyPlan: [
    { day: '周一', theme: '全身A', duration: '45-55分钟', exercises: [
      { name: '杠铃深蹲', sets: 3, reps: '6-8', rest: '90-120秒', tip: '膝盖稳定，核心收紧' },
      { name: '杠铃卧推', sets: 3, reps: '6-10', rest: '90-120秒', tip: '控制下放慢，推起时爆发' },
      { name: '哑铃划船', sets: 3, reps: '8-12', rest: '90秒', tip: '背部发力，拉肘向后' },
      { name: '站姿推举', sets: 3, reps: '6-8', rest: '90秒' },
      { name: '平板支撑', sets: 3, reps: '45-60秒', rest: '60秒' },
    ] },
    { day: '周二', theme: '休息', duration: '-', exercises: [] },
    { day: '周三', theme: '全身B', duration: '45-55分钟', exercises: [
      { name: '罗马尼亚硬拉', sets: 3, reps: '6-8', rest: '120秒', tip: '感受腘绳肌拉伸，用髋主导' },
      { name: '上斜哑铃卧推', sets: 3, reps: '8-10', rest: '90秒' },
      { name: '高位下拉', sets: 3, reps: '10-12', rest: '90秒', tip: '先沉肩再下拉' },
      { name: '哑铃箭步蹲', sets: 3, reps: '8-10/腿', rest: '90秒' },
      { name: '农夫走', sets: 3, reps: '30米', rest: '60秒', tip: '挺胸收核心，自然摆臂' },
    ] },
    { day: '周四', theme: '休息', duration: '-', exercises: [] },
    { day: '周五', theme: '全身C', duration: '45-55分钟', exercises: [
      { name: '箱式深蹲', sets: 3, reps: '8-10', rest: '90秒' },
      { name: '哑铃卧推', sets: 3, reps: '8-12', rest: '90秒' },
      { name: '俯身哑铃划船', sets: 3, reps: '8-10', rest: '90秒' },
      { name: '哑铃侧平举', sets: 3, reps: '15-20', rest: '60秒' },
      { name: '卷腹', sets: 3, reps: '15-20', rest: '45秒' },
    ] },
    { day: '周六', theme: '休息', duration: '-', exercises: [] },
    { day: '周日', theme: '休息', duration: '-', exercises: [] },
  ],
  dietPlan: {
    dailyCalories: 2600,
    macroSplit: { protein: '30%', carbs: '50%', fat: '20%' },
    meals: [
      { meal: '早餐', calories: 650, protein: 45, carbs: 75, fat: 18, example: '燕麦片 + 全蛋3个 + 牛奶 + 香蕉2根 + 花生酱1勺' },
      { meal: '午餐', calories: 800, protein: 55, carbs: 100, fat: 22, example: '糙米饭2碗 + 鸡胸肉/牛肉250g + 炒时蔬 + 牛油果半个' },
      { meal: '晚餐', calories: 700, protein: 50, carbs: 80, fat: 20, example: '红薯/山药 + 三文鱼/瘦牛肉 + 西兰花 + 橄榄油拌沙拉' },
      { meal: '训练后加餐', calories: 450, protein: 40, carbs: 60, fat: 10, example: '蛋白粉 + 香蕉/面包 + 杏仁' },
    ],
    tips: [
      '热量盈余300-500大卡，肌肉稳步增长',
      '训练后30分钟内补充蛋白+碳水',
      '每天热量分5-6餐，保持胰岛素稳定',
      '充足睡眠7-9小时（肌肉在睡眠中生长）',
    ],
    supplements: ['乳清蛋白粉', '肌酸一水合物（5g/天）', '维生素D3', '鱼油'],
  },
  progression: '每8周增加训练量或重量，3个月后可进阶到4天Upper/Lower分化',
  deloadSchedule: '每训练8-10周安排1周减载（组数减半，重量减20%）',
};

const muscleGainIntermediate4x: WorkoutPlan = {
  id: 'muscle-gain-intermediate-4x',
  name: '增肌 · 中级4天Upper/Lower',
  goal: 'muscle_gain',
  level: 'intermediate',
  frequency_per_week: 4,
  description: '4天上下肢分化（2天上肢 + 2天下肢），适合有6个月以上训练经验者',
  principles: [
    '上下肢各2天，每肌群每周2次刺激',
    '复合动作大重量 + 孤立动作补容量',
    '组间休息：大重量复合2.5-3min，肌肥大60-90秒',
    '渐进超负荷：RPE 8-9 驱动',
  ],
  weeklyPlan: [
    { day: '周一', theme: '上肢A（推）', duration: '55-65分钟', exercises: [
      { name: '杠铃卧推', sets: 4, reps: '5-8', rest: '3min', tip: '大重量，RPE 8-9' },
      { name: '站姿推举', sets: 4, reps: '5-8', rest: '2.5min' },
      { name: '负重双杠臂屈伸', sets: 3, reps: '8-10', rest: '90秒' },
      { name: '绳索侧平举', sets: 4, reps: '15-20', rest: '60秒' },
      { name: '肱三头肌下压', sets: 3, reps: '12-15', rest: '60秒' },
    ] },
    { day: '周二', theme: '下肢A（股四头）', duration: '55-65分钟', exercises: [
      { name: '后蹲', sets: 4, reps: '5-8', rest: '3min', tip: '全程控制，RPE 8-9' },
      { name: '保加利亚分蹲', sets: 3, reps: '8-10/腿', rest: '2min' },
      { name: '腿举', sets: 4, reps: '10-12', rest: '90秒' },
      { name: '腿屈伸', sets: 3, reps: '12-15', rest: '60秒' },
      { name: '站姿提踵', sets: 4, reps: '15-20', rest: '60秒' },
    ] },
    { day: '周三', theme: '休息 / 轻有氧', duration: '可选', exercises: [], cardio: { type: 'Zone 2 有氧', duration: '20-30分钟', intensity: '能完整说话' } },
    { day: '周四', theme: '上肢B（拉）', duration: '55-65分钟', exercises: [
      { name: '传统硬拉', sets: 4, reps: '5-8', rest: '3min' },
      { name: '负重引体向上', sets: 4, reps: '5-8', rest: '2.5min', tip: '全程控制，拉起时胸靠近杠' },
      { name: '杠铃俯身划船', sets: 4, reps: '6-10', rest: '2min' },
      { name: '哑铃侧平举', sets: 4, reps: '15-20', rest: '60秒' },
      { name: '锤式弯举', sets: 3, reps: '12-15', rest: '60秒' },
    ] },
    { day: '周五', theme: '下肢B（后链）', duration: '55-65分钟', exercises: [
      { name: '罗马尼亚硬拉', sets: 4, reps: '8-10', rest: '2.5min', tip: '髋主导后移，感受腘绳肌拉伸' },
      { name: '杠铃臀桥', sets: 4, reps: '10-12', rest: '90秒', tip: '顶起时挤压臀部，骨盆后倾' },
      { name: '仰卧腿弯举', sets: 3, reps: '12-15', rest: '60秒' },
      { name: '坐姿腿屈伸', sets: 3, reps: '12-15', rest: '60秒' },
      { name: '农夫走', sets: 3, reps: '40米', rest: '60秒' },
    ] },
    { day: '周六', theme: '休息', duration: '-', exercises: [] },
    { day: '周日', theme: '休息', duration: '-', exercises: [] },
  ],
  dietPlan: {
    dailyCalories: 3000,
    macroSplit: { protein: '30%', carbs: '50%', fat: '20%' },
    meals: [
      { meal: '早餐', calories: 750, protein: 50, carbs: 90, fat: 20, example: '燕麦 + 全蛋3 + 蛋白粉 + 香蕉2 + 牛奶' },
      { meal: '午餐', calories: 900, protein: 60, carbs: 110, fat: 25, example: '糙米饭 + 牛肉/鸡胸250g + 蔬菜 + 牛油果' },
      { meal: '训练前30min', calories: 300, protein: 20, carbs: 40, fat: 8, example: '香蕉 + 蛋白粉 / 能量棒' },
      { meal: '训练后加餐', calories: 500, protein: 45, carbs: 65, fat: 10, example: '乳清蛋白 + 面包 + 花生酱' },
      { meal: '晚餐', calories: 550, protein: 40, carbs: 60, fat: 15, example: '红薯 + 三文鱼 + 西兰花 + 沙拉' },
    ],
    tips: [
      '训练前30分钟补充快碳+蛋白',
      '训练后2小时内是黄金合成窗口',
      '每天至少8杯水',
      '保证7-9小时睡眠',
    ],
    supplements: ['乳清蛋白粉', '肌酸5g/天', '维生素D3', '鱼油', '咖啡因（训练前）'],
  },
  progression: '每3周增加重量或次数，RPE稳定在8-9',
  deloadSchedule: '每训练6-8周安排1周减载',
};

// ============ 保持健康系列 ============

const maintain3x: WorkoutPlan = {
  id: 'maintain-3x',
  name: '保持健康 · 每周3天',
  goal: 'maintain',
  level: 'beginner',
  frequency_per_week: 3,
  description: '3天全身训练 + 日常活动，适合上班族维持体能和健康',
  principles: [
    '以复合动作为主，兼顾力量和心肺',
    '训练40-50分钟，不过度疲劳',
    '每天步行8000-10000步',
    '维持均衡饮食，不刻意节食',
  ],
  weeklyPlan: [
    { day: '周一', theme: '力量训练A', duration: '45分钟', exercises: [
      { name: '哑铃深蹲', sets: 3, reps: '12', rest: '60秒' },
      { name: '哑铃卧推', sets: 3, reps: '12', rest: '60秒' },
      { name: '哑铃划船', sets: 3, reps: '12', rest: '60秒' },
      { name: '平板支撑', sets: 3, reps: '45秒', rest: '45秒' },
      { name: '开合跳', sets: 3, reps: '30秒', rest: '30秒' },
    ], cardio: { type: '快走', duration: '10分钟' } },
    { day: '周二', theme: '日常活动', duration: '8000步', exercises: [], cardio: { type: '步行/骑行', duration: '30-60分钟' } },
    { day: '周三', theme: '休息', duration: '-', exercises: [] },
    { day: '周四', theme: '力量训练B', duration: '45分钟', exercises: [
      { name: '保加利亚分蹲', sets: 3, reps: '10/腿', rest: '60秒' },
      { name: '俯卧撑', sets: 3, reps: '10', rest: '60秒' },
      { name: '哑铃肩推', sets: 3, reps: '12', rest: '60秒' },
      { name: '登山跑', sets: 3, reps: '40秒', rest: '30秒' },
      { name: '卷腹', sets: 3, reps: '15', rest: '45秒' },
    ], cardio: { type: '跳绳', duration: '10分钟' } },
    { day: '周五', theme: '日常活动', duration: '8000步', exercises: [], cardio: { type: '步行/骑行', duration: '30分钟' } },
    { day: '周六', theme: '力量训练C + 有氧', duration: '60分钟', exercises: [
      { name: '壶铃摇摆', sets: 3, reps: '15', rest: '60秒' },
      { name: '罗马尼亚硬拉', sets: 3, reps: '10', rest: '60秒' },
      { name: '高位下拉', sets: 3, reps: '12', rest: '60秒' },
    ], cardio: { type: '慢跑/游泳', duration: '20分钟' } },
    { day: '周日', theme: '休息', duration: '-', exercises: [] },
  ],
  dietPlan: {
    dailyCalories: 2200,
    macroSplit: { protein: '25%', carbs: '50%', fat: '25%' },
    meals: [
      { meal: '早餐', calories: 550, protein: 35, carbs: 65, fat: 18, example: '全麦面包 + 鸡蛋 + 牛奶 + 水果' },
      { meal: '午餐', calories: 750, protein: 45, carbs: 85, fat: 25, example: '糙米饭 + 瘦肉/鱼 + 蔬菜沙拉 + 豆腐' },
      { meal: '晚餐', calories: 650, protein: 40, carbs: 65, fat: 22, example: '杂粮饭 + 鸡胸/牛肉 + 绿叶菜 + 橄榄油' },
      { meal: '加餐', calories: 250, protein: 15, carbs: 25, fat: 10, example: '酸奶 + 坚果 / 水果' },
    ],
    tips: [
      '均衡饮食，不过度节食',
      '每天吃够蔬菜和蛋白质',
      '减少精制糖和加工食品',
      '保持规律作息',
    ],
  },
};

// ============ 耐力系列 ============

const endurance4x: WorkoutPlan = {
  id: 'endurance-4x',
  name: '耐力提升 · 每周4天',
  goal: 'endurance',
  level: 'intermediate',
  frequency_per_week: 4,
  description: '提升心肺耐力和运动持久力，适合跑步爱好者或需要改善体能的人',
  principles: [
    '有氧训练为主，心率保持在 Zone 2-3',
    '加入间歇训练提升无氧耐力',
    '每周2次力量训练防止肌肉流失',
    '渐进增加训练量和强度',
  ],
  weeklyPlan: [
    { day: '周一', theme: '长距离有氧', duration: '45-60分钟', exercises: [], cardio: { type: '慢跑/骑行/游泳', duration: '45-60分钟', intensity: 'Zone 2（能完整说话）' } },
    { day: '周二', theme: '力量训练（全身）', duration: '40分钟', exercises: [
      { name: '壶铃摇摆', sets: 4, reps: '15', rest: '45秒' },
      { name: '深蹲跳', sets: 3, reps: '10', rest: '60秒' },
      { name: '俯卧撑', sets: 3, reps: '力竭', rest: '60秒' },
      { name: '平板支撑', sets: 3, reps: '60秒', rest: '45秒' },
    ] },
    { day: '周三', theme: '间歇训练（HIIT）', duration: '30分钟', exercises: [], cardio: { type: 'HIIT', duration: '30分钟', intensity: '30秒全力 / 60秒中速 × 12组' } },
    { day: '周四', theme: '休息或轻松有氧', duration: '30分钟', exercises: [], cardio: { type: '快走/拉伸', duration: '30分钟' } },
    { day: '周五', theme: '阈值训练', duration: '40分钟', exercises: [], cardio: { type: '跑步/骑行', duration: '40分钟', intensity: 'Zone 3（只能说短句）' } },
    { day: '周六', theme: '力量训练（核心+下肢）', duration: '40分钟', exercises: [
      { name: '箭步蹲跳', sets: 3, reps: '10/腿', rest: '60秒' },
      { name: '侧平板支撑', sets: 3, reps: '30秒/侧', rest: '45秒' },
      { name: '农夫走', sets: 4, reps: '30米', rest: '45秒' },
    ] },
    { day: '周日', theme: '长距离有氧（可选）', duration: '60-90分钟', exercises: [], cardio: { type: '慢跑/骑行', duration: '60-90分钟', intensity: 'Zone 2' } },
  ],
  dietPlan: {
    dailyCalories: 2400,
    macroSplit: { protein: '20%', carbs: '55%', fat: '25%' },
    meals: [
      { meal: '早餐', calories: 600, protein: 30, carbs: 80, fat: 15, example: '燕麦 + 鸡蛋 + 香蕉 + 牛奶' },
      { meal: '午餐', calories: 800, protein: 40, carbs: 100, fat: 22, example: '糙米饭 + 鱼肉/豆腐 + 蔬菜 + 橄榄油' },
      { meal: '训练前/中', calories: 300, protein: 10, carbs: 60, fat: 5, example: '运动饮料 + 能量胶' },
      { meal: '晚餐', calories: 700, protein: 35, carbs: 75, fat: 22, example: '红薯 + 鸡肉 + 绿叶菜 + 坚果' },
    ],
    tips: [
      '耐力训练碳水需求更高（55-60%）',
      '训练中补充电解质和水分',
      '训练后补充蛋白帮助恢复',
      '赛前2-3天增加碳水储备',
    ],
  },
};

// ============ 所有模板导出 ============

export const workoutPlans: WorkoutPlan[] = [
  fatLossBeginner3x,
  fatLossBeginner4x,
  muscleGainBeginner3x,
  muscleGainIntermediate4x,
  maintain3x,
  endurance4x,
];

// 饮食偏好微调：根据饮食偏好修改 dietPlan
export function adjustDietByPreference(baseDiet: DietPlan, preference: string): DietPlan {
  const diet = JSON.parse(JSON.stringify(baseDiet)) as DietPlan;

  switch (preference) {
    case 'high_protein': // 高蛋白
      diet.macroSplit.protein = '40%';
      diet.macroSplit.carbs = '35%';
      diet.macroSplit.fat = '25%';
      diet.tips.push('高蛋白模式：每餐确保20-30g蛋白');
      break;
    case 'low_carb': // 低碳水
      diet.macroSplit.protein = '35%';
      diet.macroSplit.carbs = '25%';
      diet.macroSplit.fat = '40%';
      diet.tips.push('低碳水模式：减少米饭面条，增加优质脂肪和蛋白');
      break;
    case 'vegetarian': // 素食
      diet.tips.push('素食者注意：多吃豆类、豆腐、藜麦补充蛋白，可考虑B12补剂');
      break;
    case 'normal':
    default:
      break;
  }

  return diet;
}
