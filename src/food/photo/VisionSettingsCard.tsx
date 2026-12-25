import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Camera } from 'lucide-react-native';
import { Collapsible } from '../../components/ui/Collapsible';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { StatusBanner } from '../../components/ui/StatusBanner';
import { Button, C, Card, fieldStyle, Hint, Link, row, Title } from '../../ui';
import {
  clearVisionConfig,
  defaultVisionConfig,
  loadVisionConfig,
  saveVisionConfig,
  type VisionConfig,
  type VisionProvider,
} from './settings';

const providers: readonly VisionProvider[] = ['gemini', 'openai'];
const providerLabels: Record<VisionProvider, string> = {
  gemini: 'Gemini 视觉',
  openai: '兼容 OpenAI 接口',
};

export function VisionSettingsCard() {
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<VisionConfig>(defaultVisionConfig);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    let mounted = true;
    void loadVisionConfig().then((loaded) => {
      if (mounted) setConfig(loaded);
    });
    return () => {
      mounted = false;
    };
  }, []);

  async function save() {
    const trimmed: VisionConfig = {
      ...config,
      apiKey: config.apiKey.trim(),
      endpoint: config.endpoint.trim(),
      model:
        config.model.trim() || (config.provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'),
    };
    await saveVisionConfig(trimmed);
    setConfig(trimmed);
    setSavedNotice('已保存在本机（不会随导出档案泄露）。');
  }

  async function clearAll() {
    await clearVisionConfig();
    setConfig(defaultVisionConfig());
    setSavedNotice('已清除本机视觉密钥与拍照授权。');
  }

  const hasKey = Boolean(config.apiKey.trim());

  return (
    <Card style={{ gap: 8 }}>
      <View style={[row, { gap: 10 }]}>
        <Camera size={21} color={C.blue} />
        <Title style={{ flex: 1 }}>拍照与扫码记餐</Title>
      </View>
      <Hint>
        扫商品条形码、粘贴营养成分表读数免配密钥开箱即用；拍熟食餐盘 AI 识菜可在此配置视觉接口密钥（仅存本机，不随数据导出）。
      </Hint>
      <Collapsible
        label={hasKey ? 'AI 视觉接口（已配置密钥）' : '配置 AI 视觉接口（可选）'}
        accent
        open={open}
        onToggle={() => {
          setSavedNotice('');
          setOpen(!open);
        }}
      >
        <View style={{ gap: 10 }}>
          <SegmentedControl
            compact
            options={providers}
            labels={providerLabels}
            value={config.provider}
            onChange={(provider) => {
              setSavedNotice('');
              setConfig((prev) => ({
                ...prev,
                provider,
                model:
                  provider === 'gemini'
                    ? prev.model === 'gpt-4o-mini'
                      ? 'gemini-2.5-flash'
                      : prev.model
                    : prev.model === 'gemini-2.5-flash'
                      ? 'gpt-4o-mini'
                      : prev.model,
              }));
            }}
          />
          <View style={s.field}>
            <Text style={s.label}>API Key</Text>
            <TextInput
              style={fieldStyle}
              accessibilityLabel="视觉接口 API Key"
              placeholder={config.provider === 'gemini' ? '填入 Gemini API Key' : '填入 Bearer API Key'}
              placeholderTextColor={C.muted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              value={config.apiKey}
              onChangeText={(apiKey) => {
                setSavedNotice('');
                setConfig((prev) => ({ ...prev, apiKey }));
              }}
            />
          </View>
          <View style={s.field}>
            <Text style={s.label}>模型名称</Text>
            <TextInput
              style={fieldStyle}
              accessibilityLabel="视觉模型名称"
              placeholder={config.provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini / Qwen2.5-VL'}
              placeholderTextColor={C.muted}
              autoCapitalize="none"
              autoCorrect={false}
              value={config.model}
              onChangeText={(model) => {
                setSavedNotice('');
                setConfig((prev) => ({ ...prev, model }));
              }}
            />
          </View>
          <View style={s.field}>
            <Text style={s.label}>自定义接口地址（选填，留空用官方默认）</Text>
            <TextInput
              style={fieldStyle}
              accessibilityLabel="自定义视觉接口地址"
              placeholder={
                config.provider === 'gemini'
                  ? 'https://generativelanguage.googleapis.com'
                  : 'https://api.openai.com/v1'
              }
              placeholderTextColor={C.muted}
              autoCapitalize="none"
              autoCorrect={false}
              value={config.endpoint}
              onChangeText={(endpoint) => {
                setSavedNotice('');
                setConfig((prev) => ({ ...prev, endpoint }));
              }}
            />
          </View>
          {!!savedNotice && <StatusBanner tone="success" text={savedNotice} />}
          <Button label="保存接口配置" onPress={save} />
          {(hasKey || config.consented) && (
            <Link label="清除本机密钥与拍照授权" onPress={clearAll} />
          )}
        </View>
      </Collapsible>
    </Card>
  );
}

const s = StyleSheet.create({
  field: { gap: 4 },
  label: { fontSize: 14, fontWeight: '600', color: C.ink },
});
