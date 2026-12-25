import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Camera, Check, ImagePlus, Minus, Plus, ScanBarcode, FileText, X } from 'lucide-react-native';
import { Dialog, useDialog } from '../../components/Dialog';
import { ChoiceChips } from '../../components/ui/ChoiceChips';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatusBanner } from '../../components/ui/StatusBanner';
import { useBody } from '../../store/body';
import { between, Button, C, Card, fieldStyle, figures, Hint, Link, radius, row, Tap, Title } from '../../ui';
import { conflict, meals, recordBatch, summary, type Entry, type Meal } from '../model';
import { BUILTIN_BARCODES, lookupBarcodeFood } from './barcode';
import { foodFromParsedLabel, parseNutritionLabelText } from './nutritionLabel';
import { defaultVisionConfig, loadVisionConfig, saveVisionConfig, type VisionConfig } from './settings';
import { compressAndStripExif } from './imagePrep';
import { recognizeFoodPhoto, type RecognizedDish } from './vision';

type Mode = 'dish' | 'barcode' | 'label';
const modeList: readonly Mode[] = ['dish', 'barcode', 'label'];
const modeLabels: Record<Mode, string> = {
  dish: '拍饭菜识菜',
  barcode: '扫包装条码',
  label: '营养成分表',
};

const sampleBarcodes = [
  ['6907992512556', '纯牛奶'],
  ['6948960100159', '即食鸡胸'],
  ['6920459905625', '全麦吐司'],
] as const;

export function PhotoMealSheet({
  date,
  initialMeal,
  close,
  saved,
}: {
  date: string;
  initialMeal: Meal;
  close: () => void;
  saved?: (meal: Meal, count: number) => void;
}) {
  const motion = useDialog(close, { submitDuration: 90 });
  const food = useBody((s) => s.food);
  const profile = useBody((s) => s.profile);
  const demo = useBody((s) => s.demo);
  const patch = useBody((s) => s.patch);

  const [config, setConfig] = useState<VisionConfig | null>(null);
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [mode, setMode] = useState<Mode>('dish');
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<RecognizedDish[]>([]);

  // Inline API key quick setup when user tries AI photo without key
  const [inlineKey, setInlineKey] = useState('');
  const [showKeyBox, setShowKeyBox] = useState(false);

  // Barcode state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanningLive, setScanningLive] = useState(false);
  const [unmatchedBarcode, setUnmatchedBarcode] = useState('');
  const [camPerm, requestCamPerm] = useCameraPermissions();

  // Nutrition label state
  const [labelName, setLabelName] = useState('');
  const [labelText, setLabelText] = useState('');

  useEffect(() => {
    let live = true;
    void loadVisionConfig().then((loaded) => {
      if (live) {
        setConfig(loaded);
        setInlineKey(loaded.apiKey);
      }
    });
    return () => {
      live = false;
    };
  }, []);

  async function acceptConsent() {
    const next: VisionConfig = { ...(config ?? defaultVisionConfig()), consented: true };
    await saveVisionConfig(next);
    setConfig(next);
  }

  async function saveInlineApiKey() {
    if (!inlineKey.trim()) {
      setError('请先输入有效的 API Key。');
      return;
    }
    const next: VisionConfig = {
      ...(config ?? defaultVisionConfig()),
      consented: true,
      apiKey: inlineKey.trim(),
    };
    await saveVisionConfig(next);
    setConfig(next);
    setShowKeyBox(false);
    setError('');
  }

  const hasMock = typeof window !== 'undefined' && Boolean(window.__BODY_VISION_MOCK__);
  const hasVisionKey = Boolean(config?.apiKey.trim()) || hasMock;

  async function pickAndRecognize(source: 'camera' | 'library', targetMode: 'dish' | 'label') {
    setError('');
    if (!hasVisionKey) {
      setShowKeyBox(true);
      setError(
        targetMode === 'label'
          ? '拍照自动读表需配置视觉 API Key；你也可以直接在下方粘贴手机相册提取的营养表文字（免 Key）。'
          : '拍现做饭菜需要配置 AI 视觉密钥；若是超市包装食品，可切到「扫包装条码」或「营养成分表」免 Key 使用。',
      );
      return;
    }

    try {
      if (source === 'camera' && Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError('未获得相机权限，可改用「从相册选图」或在系统设置中开启权限。');
          return;
        }
      }
      const pickerFn =
        source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      const picked = await pickerFn({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.8,
        exif: false,
      });
      if (picked.canceled || !picked.assets?.[0]?.uri) return;
      await runVisionOnUri(picked.assets[0].uri, targetMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法打开图片，请重试。');
    }
  }

  async function runVisionOnUri(uri: string, targetMode: 'dish' | 'label') {
    if (!config) return;
    setBusy(true);
    setError('');
    setPreviewUri(uri);
    try {
      const base64 = hasMock && uri.startsWith('mock://') ? '' : await compressAndStripExif(uri);
      const recognized = await recognizeFoodPhoto(base64, targetMode, config, food.custom);
      if (!recognized.length) {
        setError('未在照片中识别到清晰的食物，请换个角度或改用搜索。');
      }
      setItems(recognized);
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别未完成，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }

  async function handleBarcodeSearch(rawCode: string) {
    setError('');
    setUnmatchedBarcode('');
    setScanningLive(false);
    setBusy(true);
    try {
      const res = await lookupBarcodeFood(rawCode, food.custom);
      setBarcodeInput(res.code);
      if (!res.food) {
        setUnmatchedBarcode(res.code);
        setError(`暂未收录条码 ${res.code}，可切到「营养成分表」拍/贴背面标签自动绑定该条码。`);
        return;
      }
      const found = res.food;
      setItems((prev) => [
        ...prev.filter((x) => x.food.id !== found.id),
        {
          key: `${found.id}:${Date.now()}`,
          food: found,
          grams: found.grams,
          selected: true,
          matchedLocal: res.source !== 'openfoodfacts',
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '条形码格式有误。');
    } finally {
      setBusy(false);
    }
  }

  async function openLiveScanner() {
    setError('');
    if (!camPerm?.granted) {
      const res = await requestCamPerm();
      if (!res.granted) {
        setError('未获得相机权限，可直接在输入框填入包装条码数字查询。');
        return;
      }
    }
    setScanningLive(true);
  }

  function handleParseLabel() {
    setError('');
    const parsed = parseNutritionLabelText(labelText, labelName);
    if (!parsed) {
      setError('未能从文字中提取到能量或三大营养素，请确认包含如「能量 1800千焦 / 蛋白质 8.5克」等字样。');
      return;
    }
    const built = foodFromParsedLabel(parsed, unmatchedBarcode || undefined);
    setItems((prev) => [
      ...prev,
      {
        key: `${built.id}:${Date.now()}`,
        food: built,
        grams: built.grams,
        selected: true,
        matchedLocal: false,
      },
    ]);
    setLabelText('');
    setUnmatchedBarcode('');
  }

  function toggleItem(key: string) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, selected: !it.selected } : it)));
  }

  function adjustItemGrams(key: string, nextGrams: number) {
    const clamped = Math.min(5000, Math.max(5, Math.round(nextGrams)));
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, grams: clamped } : it)));
  }

  const selectedEntries: Entry[] = items
    .filter((it) => it.selected && it.grams > 0)
    .map((it) => ({ food: it.food, grams: it.grams }));
  const totalMacros = selectedEntries.length ? summary(selectedEntries) : null;

  function commitEntries() {
    if (!selectedEntries.length) return;
    motion.submit(
      () => patch({ food: recordBatch(food, date, meal, selectedEntries) }),
      () => saved?.(meal, selectedEntries.length),
    );
  }

  return (
    <Dialog motion={motion} sheet>
      <View style={{ width: '100%', maxWidth: 500, maxHeight: '95%' }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: C.surface, borderRadius: radius.lg }}
        >
          <Card>
            <View style={between}>
              <View style={[row, { gap: 8, flex: 1 }]}>
                <Camera size={21} color={C.blue} />
                <Title style={{ flex: 1 }}>快速拍照 / 扫码记餐</Title>
              </View>
              <Tap accessibilityLabel="关闭" onPress={motion.close} style={s.close}>
                <X size={21} color={C.ink} />
              </Tap>
            </View>

            {!config ? (
              <ActivityIndicator color={C.blue} style={{ paddingVertical: 20 }} />
            ) : !config.consented ? (
              <View style={{ gap: 12 }}>
                <Text style={s.body}>开启前请确认以下隐私与数据使用方式：</Text>
                <View style={s.consentBox}>
                  <Text style={s.bullet}>
                    1. 仅在你主动点击拍照、选图或扫码时读取单张画面，并在本机压缩及剥离定位等 EXIF 信息。
                  </Text>
                  <Text style={s.bullet}>
                    2. 「扫包装条形码」与「粘贴营养成分表读数」免大模型密钥；「拍饭菜识菜」仅将压缩后的食物图发往你配置的视觉接口，不附带个人健康档案。
                  </Text>
                  <Text style={s.bullet}>
                    3. 识别出的食物与克数需经你核对确认后，才会写入当前成员的本机饮食记录。
                  </Text>
                </View>
                <Button label="同意并开启快速记餐" onPress={acceptConsent} />
                <Button variant="soft" label="暂不使用" onPress={motion.close} />
              </View>
            ) : (
              <>
                <ChoiceChips
                  compact
                  showCheck={false}
                  values={meals}
                  value={meal}
                  onPick={setMeal}
                />

                <SegmentedControl
                  compact
                  options={modeList}
                  labels={modeLabels}
                  value={mode}
                  onChange={(nextMode) => {
                    setError('');
                    setScanningLive(false);
                    setMode(nextMode);
                  }}
                />

                {mode === 'dish' && (
                  <View style={{ gap: 10 }}>
                    <View style={[row, { gap: 10, flexWrap: 'wrap' }]}>
                      <Tap
                        haptic="light"
                        disabled={busy}
                        accessibilityLabel="拍照识别饭菜"
                        onPress={() => pickAndRecognize('camera', 'dish')}
                        style={[s.captureCard, { backgroundColor: C.blue }]}
                      >
                        <Camera size={22} color={C.onPrimary} />
                        <Text style={{ color: C.onPrimary, fontSize: 15, fontWeight: '700' }}>拍照识菜</Text>
                      </Tap>
                      <Tap
                        haptic="light"
                        disabled={busy}
                        accessibilityLabel="从相册选图识别"
                        onPress={() => pickAndRecognize('library', 'dish')}
                        style={[s.captureCard, { backgroundColor: C.pale }]}
                      >
                        <ImagePlus size={22} color={C.blue} />
                        <Text style={{ color: C.blue, fontSize: 15, fontWeight: '700' }}>相册选图</Text>
                      </Tap>
                    </View>
                    {hasMock && (
                      <Button
                        variant="soft"
                        size="sm"
                        label="使用示例餐盘识别"
                        disabled={busy}
                        onPress={() => runVisionOnUri('mock://meal-plate', 'dish')}
                      />
                    )}
                    {!hasVisionKey && !showKeyBox && (
                      <Tap onPress={() => setShowKeyBox(true)} style={s.keyHintBar}>
                        <Text style={{ fontSize: 13, color: C.blue, fontWeight: '600' }}>
                          尚未配置 AI 视觉密钥 · 点此快速填入（或切换上方「扫包装条码」）
                        </Text>
                      </Tap>
                    )}
                    {showKeyBox && (
                      <View style={s.inlineKeyBox}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>
                          填入 Gemini API Key（仅保存在本机）
                        </Text>
                        <TextInput
                          style={[fieldStyle, { backgroundColor: C.surface }]}
                          accessibilityLabel="快速填入视觉 API Key"
                          placeholder="AIza..."
                          placeholderTextColor={C.muted}
                          secureTextEntry
                          autoCapitalize="none"
                          value={inlineKey}
                          onChangeText={setInlineKey}
                        />
                        <View style={[row, { gap: 8 }]}>
                          <Button size="sm" label="保存密钥" onPress={saveInlineApiKey} style={{ flex: 1 }} />
                          <Button
                            size="sm"
                            variant="soft"
                            label="收起"
                            onPress={() => setShowKeyBox(false)}
                          />
                        </View>
                      </View>
                    )}
                  </View>
                )}

                {mode === 'barcode' && (
                  <View style={{ gap: 10 }}>
                    {scanningLive ? (
                      <View style={s.cameraFrame}>
                        <CameraView
                          style={{ height: 200, width: '100%' }}
                          facing="back"
                          barcodeScannerSettings={{
                            barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'],
                          }}
                          onBarcodeScanned={({ data }) => {
                            if (!busy && data) void handleBarcodeSearch(data);
                          }}
                        />
                        <Button
                          size="sm"
                          variant="soft"
                          label="关闭镜头"
                          onPress={() => setScanningLive(false)}
                        />
                      </View>
                    ) : (
                      <Button
                        variant="soft"
                        label="启动镜头扫包装条形码"
                        onPress={openLiveScanner}
                      />
                    )}
                    <View style={[row, { gap: 8 }]}>
                      <View style={[row, s.barcodeField]}>
                        <ScanBarcode size={18} color={C.muted} />
                        <TextInput
                          style={[fieldStyle, { flex: 1 }]}
                          accessibilityLabel="商品条形码"
                          placeholder="或直接输入 13 位商品条码"
                          placeholderTextColor={C.muted}
                          keyboardType="number-pad"
                          maxLength={14}
                          value={barcodeInput}
                          onChangeText={(t) => setBarcodeInput(t.replace(/\D/g, ''))}
                          onSubmitEditing={() => handleBarcodeSearch(barcodeInput)}
                        />
                      </View>
                      <Button
                        size="sm"
                        label="查询条码"
                        disabled={busy || barcodeInput.length < 8}
                        onPress={() => handleBarcodeSearch(barcodeInput)}
                      />
                    </View>
                    {(demo || Object.keys(BUILTIN_BARCODES).length > 0) && (
                      <View style={[row, { flexWrap: 'wrap', gap: 6 }]}>
                        <Hint>常见包装速查：</Hint>
                        {sampleBarcodes.map(([code, title]) => (
                          <Tap
                            key={code}
                            haptic="selection"
                            onPress={() => handleBarcodeSearch(code)}
                            style={s.samplePill}
                          >
                            <Text style={{ fontSize: 13, color: C.blue, fontWeight: '600' }}>{title}</Text>
                          </Tap>
                        ))}
                      </View>
                    )}
                  </View>
                )}

                {mode === 'label' && (
                  <View style={{ gap: 10 }}>
                    {unmatchedBarcode !== '' && (
                      <StatusBanner
                        tone="info"
                        text={`解析成功后将自动绑定条形码 ${unmatchedBarcode}，下次扫码秒出。`}
                      />
                    )}
                    <TextInput
                      style={fieldStyle}
                      accessibilityLabel="包装食品名称"
                      placeholder="食品名称（如：希腊酸奶）"
                      placeholderTextColor={C.muted}
                      maxLength={32}
                      value={labelName}
                      onChangeText={setLabelName}
                    />
                    <TextInput
                      style={[fieldStyle, { minHeight: 86, textAlignVertical: 'top' }]}
                      accessibilityLabel="营养成分表文字"
                      placeholder="粘贴手机相册识字提取的营养成分表（支持自动将千焦 kJ 换算为千卡 kcal，如：每100克 能量 1650千焦 蛋白质 12.5克 脂肪 6.2克 碳水化合物 68克）"
                      placeholderTextColor={C.muted}
                      multiline
                      value={labelText}
                      onChangeText={setLabelText}
                    />
                    <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
                      <Button
                        size="sm"
                        label="解析营养表文字"
                        disabled={!labelText.trim()}
                        onPress={handleParseLabel}
                        style={{ flex: 1 }}
                      />
                      {hasVisionKey && (
                        <Tap
                          haptic="light"
                          accessibilityLabel="拍营养成分表照片"
                          onPress={() => pickAndRecognize('camera', 'label')}
                          style={s.labelPhotoBtn}
                        >
                          <FileText size={16} color={C.blue} />
                          <Text style={{ fontSize: 14, fontWeight: '700', color: C.blue }}>拍营养表</Text>
                        </Tap>
                      )}
                    </View>
                  </View>
                )}

                {busy && (
                  <View style={[row, { justifyContent: 'center', gap: 10, paddingVertical: 10 }]}>
                    <ActivityIndicator color={C.blue} />
                    <Hint>正在本地压缩并识别营养数据…</Hint>
                  </View>
                )}

                {previewUri && !previewUri.startsWith('mock://') && (
                  <Image
                    source={{ uri: previewUri }}
                    style={{ width: '100%', height: 132, borderRadius: radius.md, backgroundColor: C.bg }}
                    resizeMode="cover"
                  />
                )}

                {!!error && <StatusBanner tone="danger" role="alert" text={error} />}

                {items.length > 0 && (
                  <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 10 }}>
                    <View style={between}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>
                        核对食物与克数（已选 {selectedEntries.length} 项）
                      </Text>
                      <Link label="清空列表" onPress={() => setItems([])} />
                    </View>
                    {items.map((it) => {
                      const itemMacros = summary([{ food: it.food, grams: it.grams }]);
                      const allergyNote = conflict(it.food, profile);
                      return (
                        <View key={it.key} style={s.dishCard}>
                          <View style={[between, { gap: 8 }]}>
                            <Tap
                              haptic="selection"
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: it.selected }}
                              accessibilityLabel={`勾选${it.food.name}`}
                              onPress={() => toggleItem(it.key)}
                              style={[row, { gap: 8, flex: 1 }]}
                            >
                              <View
                                style={[
                                  s.checkbox,
                                  it.selected && { backgroundColor: C.blue, borderWidth: 0 },
                                ]}
                              >
                                {it.selected && <Check size={14} color={C.onPrimary} strokeWidth={3} />}
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 15, fontWeight: '700', color: C.ink }}>
                                  {it.food.name}
                                </Text>
                                <Hint>
                                  {itemMacros.kcal} 千卡 · 蛋白 {itemMacros.protein}g · 碳水 {itemMacros.carbs}g · 脂肪{' '}
                                  {itemMacros.fat}g
                                </Hint>
                              </View>
                            </Tap>
                            <View style={[row, { gap: 4 }]}>
                              <Tap
                                haptic="selection"
                                accessibilityLabel={`${it.food.name}减少20克`}
                                onPress={() => adjustItemGrams(it.key, it.grams - 20)}
                                style={s.gramBtn}
                              >
                                <Minus size={15} color={C.blue} />
                              </Tap>
                              <Text style={[figures, { minWidth: 52, textAlign: 'center', fontSize: 15 }]}>
                                {it.grams}g
                              </Text>
                              <Tap
                                haptic="selection"
                                accessibilityLabel={`${it.food.name}增加20克`}
                                onPress={() => adjustItemGrams(it.key, it.grams + 20)}
                                style={s.gramBtn}
                              >
                                <Plus size={15} color={C.blue} />
                              </Tap>
                            </View>
                          </View>
                          {allergyNote && <StatusBanner tone="warning" text={allergyNote} />}
                        </View>
                      );
                    })}

                    {totalMacros && (
                      <View style={[between, s.totalBar]}>
                        <Text style={{ fontSize: 14, fontWeight: '600', color: C.ink }}>本批合计</Text>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: C.blue }}>
                          <Text style={[figures, { fontSize: 20, color: C.blue }]}>{totalMacros.kcal}</Text> 千卡
                        </Text>
                      </View>
                    )}

                    <Button
                      label={`确认记入${meal}（${selectedEntries.length} 项）`}
                      disabled={!selectedEntries.length || busy}
                      onPress={commitEntries}
                    />
                  </View>
                )}
              </>
            )}
          </Card>
        </ScrollView>
      </View>
    </Dialog>
  );
}

const s = StyleSheet.create({
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { fontSize: 15, lineHeight: 22, color: C.ink, fontWeight: '600' },
  consentBox: {
    backgroundColor: C.bg,
    borderRadius: radius.md,
    padding: 14,
    gap: 8,
  },
  bullet: { fontSize: 14, lineHeight: 21, color: C.muted },
  captureCard: {
    flex: 1,
    minWidth: 128,
    minHeight: 68,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  keyHintBar: {
    backgroundColor: C.pale,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
  inlineKeyBox: {
    backgroundColor: C.bg,
    borderRadius: radius.md,
    padding: 12,
    gap: 8,
  },
  cameraFrame: {
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: C.bg,
    gap: 8,
    paddingBottom: 8,
  },
  barcodeField: {
    flex: 1,
    backgroundColor: C.bg,
    borderRadius: radius.md,
    paddingLeft: 10,
  },
  samplePill: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    backgroundColor: C.pale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelPhotoBtn: {
    ...row,
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: C.pale,
  },
  dishCard: {
    backgroundColor: C.bg,
    borderRadius: radius.md,
    padding: 10,
    gap: 8,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radius.xs,
    borderWidth: 1.5,
    borderColor: C.checkBorder,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gramBtn: {
    width: 34,
    minWidth: 34,
    minHeight: 36,
    borderRadius: radius.sm,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: C.pale,
  },
});
