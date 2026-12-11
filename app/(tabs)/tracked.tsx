import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { c, useColors } from '../../src/theme';
import { Trip, tripFromId } from '../../src/data';
import { TripCard } from '../../src/ui';
import { useTracked } from '../../src/store';
import { useTranslation } from 'react-i18next';
import { ScreenMotion } from '../../src/motion';

export default function Tracked() {
  const router = useRouter();
  const ids = useTracked((s) => s.tracked);
  const colors = useColors();
  const { t } = useTranslation();
  const trips = ids.map(tripFromId).filter((t): t is Trip => !!t && t.dayOffset >= 0);
  return (
    <ScreenMotion><SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Text style={[s.h1, { color: colors.ink }]}>{t('tracked')}</Text>
      <FlashList
        data={trips}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 24, gap: 12 }}
        ListEmptyComponent={<View><Text style={[s.empty, { color: colors.muted }]}>{t('trackingEmpty')}</Text><Pressable accessibilityRole="button" onPress={() => router.push('/')} style={s.button}><Text style={s.buttonText}>{t('find')}</Text></Pressable></View>}
        ListFooterComponent={<Text style={[s.note, { color: colors.muted }]}>{t('disclaimer')}</Text>}
        renderItem={({ item }) => <TripCard trip={item} onPress={() => router.push(`/trip/${item.id}`)} />}
      />
    </SafeAreaView></ScreenMotion>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 32, fontWeight: '700', color: c.ink, paddingHorizontal: 24, paddingTop: 16 },
  empty: { color: c.muted, textAlign: 'center', marginTop: 32, fontSize: 15 },
  note: { color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 24 },
  button: { marginTop: 16, minHeight: 48, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }, buttonText: { color: '#fff', fontWeight: '600' },
});
