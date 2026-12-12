import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { today } from './date';
import { personalData, useBody } from '../store/body';

export async function exportData() {
  const state = useBody.getState();
  const json = JSON.stringify(
    { version: 2, exportedAt: new Date(), data: state.demo ? null : personalData(state), draft: state.draft },
    null,
    2,
  );
  const name = 'Body-' + today() + '.json';
  if (Platform.OS === 'web') {
    const a = document.createElement('a');
    a.download = name;
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } else {
    if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync())) throw Error();
    const path = FileSystem.cacheDirectory + name;
    try {
      await FileSystem.writeAsStringAsync(path, json);
      await Sharing.shareAsync(path, { mimeType: 'application/json', UTI: 'public.json' });
    } finally {
      await FileSystem.deleteAsync(path, { idempotent: true });
    }
  }
}
