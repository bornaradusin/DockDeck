import { useMemo } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { parseDocument } from 'yaml';
import { Badge, T } from './kit';
import { mono, radius, usePalette } from './theme';

/** A compose file's editor: monospaced, line numbers, and the YAML checked as you type. */
export function CodeEditor({ value, onChange, minHeight = 360, editable = true }: { value: string; onChange?: (s: string) => void; minHeight?: number; editable?: boolean }) {
  const p = usePalette();
  const lines = value.split('\n').length;
  const problem = useMemo(() => {
    if (!value.trim()) return null;
    const doc = parseDocument(value);
    const e = doc.errors[0];
    if (!e) return null;
    const line = e.linePos?.[0]?.line;
    return `${line ? `Line ${line}: ` : ''}${e.message.split('\n')[0]}`;
  }, [value]);
  return (
    <View style={{ gap: 8 }}>
      <ScrollView horizontal style={{ backgroundColor: p.dark ? '#06080C' : '#0E1116', borderRadius: radius.lg }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', minHeight, paddingVertical: 12 }}>
          <View style={{ paddingHorizontal: 8, alignItems: 'flex-end' }}>
            {Array.from({ length: lines }, (_, i) => (
              <T key={i} size={12.5} color="#4B5568" mono style={{ lineHeight: 19 }}>
                {i + 1}
              </T>
            ))}
          </View>
          <TextInput
            value={value}
            onChangeText={onChange}
            editable={editable}
            multiline
            scrollEnabled={false}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            textAlignVertical="top"
            style={{ fontFamily: mono, fontSize: 12.5, lineHeight: 19, color: '#D5DCE8', minWidth: 600, paddingTop: 0, paddingBottom: 0, paddingRight: 16 }}
          />
        </View>
      </ScrollView>
      {problem ? <Badge label={problem} tone="red" icon="alert-circle" /> : value.trim() ? <Badge label="Valid YAML" tone="green" icon="checkmark-circle" /> : null}
    </View>
  );
}

/** "KEY=value" lines ↔ Portainer's [{ name, value }]. */
export function envToText(env: { name: string; value: string }[] | null | undefined): string {
  return (env ?? []).map((e) => `${e.name}=${e.value}`).join('\n');
}

export function textToEnv(text: string): { name: string; value: string }[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => ({ name: l.slice(0, l.indexOf('=')).trim(), value: l.slice(l.indexOf('=') + 1) }));
}
