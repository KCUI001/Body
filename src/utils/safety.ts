import type { Risk } from '../types';

// Body 资料库「运动损伤预防」及 PRD「危险信号与转介」。变更时更新 tests/safety.test.cjs。
export const ruleVersion = '2026-12-12.1';
export const warnings: Record<Risk, string> = {
  urgent: '立即停止运动，联系当地急救服务。请不要继续跟练或自行判断病因。',
  injury: '请停止训练，尽快就医评估。由专业人员确认可以恢复运动后，再调整计划。',
  eating: '已暂停训练和饮食建议。请联系医生或注册营养师，评估适合你的饮食和运动安排。',
  special: '这份计划面向健康成年人。请先咨询医生或相关专业人员，在指导下安排运动与饮食。',
};
export function riskOf(raw: string): Risk | null {
  const text = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s，。!！、,.？?·-]/g, '');
  if (
    /胸.{0,4}(疼|痛|闷|悶|不适|压迫|紧)|心(脏|口).{0,3}(痛|疼)|气(促|短)|呼吸(急促|困难|困難|不畅)|喘不|透不过气|心悸|晕厥|晕倒|昏厥|失去意识|眼前发黑|突.{0,6}头疼|剧烈头痛|头痛欲裂|视物模糊|视力模糊|看不清|麻木|无力|抽搐|偏瘫|chestpain|fainting|shortnessofbreath/.test(
      text,
    )
  )
    return 'urgent';
  if (
    /剧痛|剧烈疼痛|肿胀|红肿|肿了|负不了重|不能负重|无法负重|不能走路|无法行走|弹响|骨折|脱臼|急性损伤|扭伤|拉伤|(膝|腰|肩|腿|腕|脚|踝|颈|背|关节|肘|髋|肌肉).{0,5}(痛|疼|受伤)|疼痛/.test(
      text,
    )
  )
    return 'injury';
  if (
    /催吐|补偿|暴食|厌食|绝食|不吃饭|进食障碍|极低|极端低|断食|节食|饿瘦|只喝水|泻药|减肥药|减重药|快速暴瘦|(?:^|[^\d])(?:\d{1,3}|1[01]\d\d)(千卡|大卡|kcal|卡路里)|(?:一天|每天|每日|只吃|摄入).{0,6}(?:[一二三四五六七八九几]百|一千|\d{1,3})卡/.test(
      text,
    )
  )
    return 'eating';
  if (
    /怀孕|孕[期妇产中早晚周]|备孕|产后|哺乳|喂奶|未成年|儿童|小学生|初中生|(?:^|\D)(?:\d|1[0-7])岁|慢性病|慢病|糖尿病|心脏病|肾病|高血压|冠心病|pregnan/.test(
      text,
    )
  )
    return 'special';
  return null;
}
export const medicalQuestion = (s: string) =>
  /处方|诊断|看病|治[疗好]|医[院生]|就医|吃药|开药|剂量|用药|服药|什么病|生病|疼|痛|受伤|不舒服|不适|头晕|恶心|发烧|病因|药物|药膏|手术|代替医|挂科|康复/.test(
    s,
  );
