import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#0B1421' },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  stack: { padding: 18, gap: 14, paddingBottom: 48 },
  card: { padding: 18, gap: 12, backgroundColor: '#152337', borderRadius: 22 },
  hero: {
    color: '#F4F6FA',
    fontSize: 30,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  title: { fontSize: 18, color: '#F4F6FA', fontWeight: '600' },
  body: { color: '#B9C7D8', fontSize: 15, lineHeight: 23 },
  accent: { color: '#78E8CE', fontSize: 14, fontWeight: '600' },
  input: {
    padding: 14,
    borderWidth: 1,
    borderColor: '#476079',
    borderRadius: 12,
    color: 'white',
    fontSize: 18,
  },
});
export function Action({
  text,
  on,
  active = false,
  disabled = false,
}: {
  text: string;
  on: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={on}
      style={({ pressed }) => ({
        backgroundColor: active ? '#78E8CE' : '#243851',
        borderRadius: 14,
        paddingHorizontal: 14,
        minHeight: 46,
        justifyContent: 'center',
        alignItems: 'center',
        opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
      })}
    >
      <Text
        style={{
          color: active ? '#081C24' : '#F5F9FF',
          fontSize: 15,
          fontWeight: '600',
        }}
      >
        {text}
      </Text>
    </Pressable>
  );
}
export function Box({ children }: React.PropsWithChildren) {
  return <View style={s.card}>{children}</View>;
}
