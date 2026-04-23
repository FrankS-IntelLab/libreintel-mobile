import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native';
import { loadConfig, saveConfig } from '@/lib/store';
import { LLMConfig } from '@/lib/types';

const PRESETS: Record<string, { url: string; model: string }> = {
  dashscope: { url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', model: 'qwen-plus' },
  openai: { url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
};

export default function SettingsScreen() {
  const [cfg, setCfg] = useState<LLMConfig>({ url: '', key: '', model: '' });

  useEffect(() => { loadConfig().then(setCfg); }, []);

  const applyPreset = (key: string) => {
    const p = PRESETS[key];
    if (p) setCfg({ ...cfg, url: p.url, model: p.model });
  };

  const handleSave = async () => {
    await saveConfig(cfg);
    Alert.alert('Saved', 'LLM settings saved.');
  };

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <Text style={s.sectionTitle}>LLM Preset</Text>
      <View style={s.presetRow}>
        {['dashscope', 'openai'].map(k => (
          <TouchableOpacity key={k} style={s.presetBtn} onPress={() => applyPreset(k)}>
            <Text style={s.presetText}>{k === 'dashscope' ? 'DashScope (Qwen)' : 'OpenAI'}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={s.label}>API Endpoint</Text>
      <TextInput style={s.input} value={cfg.url} onChangeText={url => setCfg({ ...cfg, url })}
        placeholder="https://api.openai.com/v1/chat/completions" autoCapitalize="none" />

      <Text style={s.label}>API Key</Text>
      <TextInput style={s.input} value={cfg.key} onChangeText={key => setCfg({ ...cfg, key })}
        placeholder="sk-..." secureTextEntry autoCapitalize="none" />

      <Text style={s.label}>Model</Text>
      <TextInput style={s.input} value={cfg.model} onChangeText={model => setCfg({ ...cfg, model })}
        placeholder="gpt-4o-mini" autoCapitalize="none" />

      <TouchableOpacity style={s.saveBtn} onPress={handleSave}>
        <Text style={s.saveBtnText}>Save Settings</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fafafa' },
  content: { padding: 16 },
  sectionTitle: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  presetRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  presetBtn: { backgroundColor: '#e3f2fd', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 6 },
  presetText: { fontSize: 13, color: '#1a73e8' },
  label: { fontSize: 12, color: '#555', marginBottom: 4, marginTop: 12 },
  input: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 6, padding: 10,
    fontSize: 14, backgroundColor: '#fff',
  },
  saveBtn: {
    backgroundColor: '#1a73e8', borderRadius: 8, padding: 14,
    alignItems: 'center', marginTop: 24,
  },
  saveBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
