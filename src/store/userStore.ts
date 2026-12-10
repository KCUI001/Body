import { create } from 'zustand';
import type { UserData } from '../utils/storage';
import { saveUserData, loadUserData } from '../utils/storage';

interface UserState {
  userData: UserData;
  isSetupComplete: boolean;
  currentStep: number;
  totalSteps: number;
  setField: (field: keyof UserData, value: string) => void;
  nextStep: () => void;
  prevStep: () => void;
  completeSetup: () => Promise<void>;
  loadSavedData: () => Promise<void>;
  resetData: () => void;
}

const initialUserData: UserData = {
  gender: '', height: '', weight: '', age: '', goal: '', frequency: '', diet: '',
};

export const useUserStore = create<UserState>((set, get) => ({
  userData: initialUserData,
  isSetupComplete: false,
  currentStep: 1,
  totalSteps: 5,

  setField: (field, value) => set(s => ({ userData: { ...s.userData, [field]: value } })),
  nextStep: () => {
    const { currentStep, totalSteps } = get();
    if (currentStep < totalSteps) set({ currentStep: currentStep + 1 });
  },
  prevStep: () => {
    if (get().currentStep > 1) set({ currentStep: get().currentStep - 1 });
  },
  completeSetup: async () => {
    await saveUserData(get().userData);
    set({ isSetupComplete: true });
  },
  loadSavedData: async () => {
    const saved = await loadUserData();
    if (saved) set({ userData: saved, isSetupComplete: true });
  },
  resetData: () => set({ userData: initialUserData, isSetupComplete: false, currentStep: 1 }),
}));
