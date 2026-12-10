import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView, TextInput, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import ProgressBar from '../components/ProgressBar';
import OptionButton from '../components/OptionButton';
import CustomButton from '../components/CustomButton';
import { useUserStore } from '../store/userStore';
import { RootStackParamList } from '../navigation/AppNavigator';
import { colors, fontSizes, spacing, borderRadius } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'Setup'>;

export const SetupScreen: React.FC<Props> = ({ navigation }) => {
  const { userData, currentStep, totalSteps, setField, nextStep, prevStep, completeSetup } = useUserStore();
  const [heightInput, setHeightInput] = useState(userData.height);
  const [weightInput, setWeightInput] = useState(userData.weight);
  const [ageInput, setAgeInput] = useState(userData.age);

  const validateStep = (step: number): boolean => {
    switch (step) {
      case 1:
        if (!userData.gender) { Alert.alert('提示', '请选择你的性别'); return false; } break;
      case 2: {
        const h = parseFloat(heightInput), w = parseFloat(weightInput), a = parseInt(ageInput);
        if (!h || h < 100 || h > 250) { Alert.alert('提示', '请输入有效的身高 (100-250 cm)'); return false; }
        if (!w || w < 30 || w > 200) { Alert.alert('提示', '请输入有效的体重 (30-200 kg)'); return false; }
        if (!a || a < 10 || a > 100) { Alert.alert('提示', '请输入有效的年龄 (10-100)'); return false; }
        setField('height', heightInput); setField('weight', weightInput); setField('age', ageInput); break;
      }
      case 3:
        if (!userData.goal) { Alert.alert('提示', '请选择你的运动目的'); return false; } break;
      case 4:
        if (!userData.frequency) { Alert.alert('提示', '请选择你的运动频率'); return false; } break;
      case 5:
        if (!userData.diet) setField('diet', 'normal'); break;
    }
    return true;
  };

  const handleNext = async () => {
    if (!validateStep(currentStep)) return;
    if (currentStep < totalSteps) { nextStep(); }
    else { await completeSetup(); navigation.replace('Complete'); }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <View>
            <Text style={styles.stepTitle}>你的性别</Text>
            <OptionButton icon="👨" label="男" selected={userData.gender === 'male'} onPress={() => setField('gender', 'male')} />
            <OptionButton icon="👩" label="女" selected={userData.gender === 'female'} onPress={() => setField('gender', 'female')} />
          </View>
        );
      case 2:
        return (
          <View>
            <Text style={styles.stepTitle}>基本身体数据</Text>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>身高 (cm)</Text>
              <TextInput style={styles.input} value={heightInput} onChangeText={setHeightInput} placeholder="例如 170" placeholderTextColor={colors.textLight} keyboardType="numeric" maxLength={3} />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>体重 (kg)</Text>
              <TextInput style={styles.input} value={weightInput} onChangeText={setWeightInput} placeholder="例如 65" placeholderTextColor={colors.textLight} keyboardType="decimal-pad" maxLength={4} />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>年龄</Text>
              <TextInput style={styles.input} value={ageInput} onChangeText={setAgeInput} placeholder="例如 25" placeholderTextColor={colors.textLight} keyboardType="numeric" maxLength={3} />
            </View>
          </View>
        );
      case 3:
        return (
          <View>
            <Text style={styles.stepTitle}>你的运动目的</Text>
            <OptionButton icon="🔥" label="减脂瘦身" description="减少脂肪，塑造线条" selected={userData.goal === 'lose'} onPress={() => setField('goal', 'lose')} />
            <OptionButton icon="💪" label="增肌塑形" description="增加肌肉量" selected={userData.goal === 'gain'} onPress={() => setField('goal', 'gain')} />
            <OptionButton icon="⚖️" label="保持健康" description="维持当前状态" selected={userData.goal === 'maintain'} onPress={() => setField('goal', 'maintain')} />
            <OptionButton icon="🏃" label="提升耐力" description="增强心肺功能" selected={userData.goal === 'endurance'} onPress={() => setField('goal', 'endurance')} />
          </View>
        );
      case 4:
        return (
          <View>
            <Text style={styles.stepTitle}>每周运动频率</Text>
            <OptionButton icon="🌱" label="偶尔运动" description="每周 1-2 次" selected={userData.frequency === '1-2'} onPress={() => setField('frequency', '1-2')} />
            <OptionButton icon="🌿" label="规律运动" description="每周 3-4 次" selected={userData.frequency === '3-4'} onPress={() => setField('frequency', '3-4')} />
            <OptionButton icon="🌳" label="高频运动" description="每周 5 次以上" selected={userData.frequency === '5+'} onPress={() => setField('frequency', '5+')} />
          </View>
        );
      case 5:
        return (
          <View>
            <Text style={styles.stepTitle}>饮食偏好</Text>
            <Text style={styles.hint}>选择适合你的饮食类型，帮助我们给出更好的建议</Text>
            <OptionButton icon="🍚" label="正常饮食" selected={userData.diet === 'normal'} onPress={() => setField('diet', 'normal')} />
            <OptionButton icon="🥩" label="高蛋白" selected={userData.diet === 'high-protein'} onPress={() => setField('diet', 'high-protein')} />
            <OptionButton icon="🥑" label="低碳水" selected={userData.diet === 'low-carb'} onPress={() => setField('diet', 'low-carb')} />
            <OptionButton icon="🥗" label="素食" selected={userData.diet === 'vegetarian'} onPress={() => setField('diet', 'vegetarian')} />
          </View>
        );
      default: return null;
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <ProgressBar current={currentStep} total={totalSteps} />
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {renderStep()}
        </ScrollView>
        <View style={styles.navButtons}>
          {currentStep > 1 && <CustomButton title="上一步" type="secondary" onPress={prevStep} style={styles.navButton} />}
          <CustomButton title={currentStep === totalSteps ? '完成' : '下一步'} onPress={handleNext} style={styles.navButton} />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  content: { flex: 1 },
  stepTitle: { fontSize: fontSizes.xl, fontWeight: '600', color: colors.text, marginBottom: spacing.xxl, textAlign: 'center' },
  hint: { fontSize: fontSizes.sm, color: colors.textLight, textAlign: 'center', marginBottom: spacing.xl },
  inputGroup: { marginBottom: spacing.xl },
  inputLabel: { fontSize: fontSizes.sm, color: colors.text, marginBottom: spacing.sm, fontWeight: '500' },
  input: { paddingVertical: spacing.lg, paddingHorizontal: spacing.xl, fontSize: fontSizes.md, borderWidth: 2, borderColor: colors.border, borderRadius: borderRadius.sm, backgroundColor: colors.cardBg, color: colors.text },
  navButtons: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.xl, paddingBottom: spacing.xxl },
  navButton: { flex: 1 },
});

export default SetupScreen;
