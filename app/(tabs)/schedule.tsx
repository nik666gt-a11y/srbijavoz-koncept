import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, TextInput, RefreshControl } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { c, r, useColors } from '../../src/theme';
import { fmt, isBgVozStation, isPublishedBgStation, isPublishedBgTimetableValid } from '../../src/data';
import { StationField, StatusBadge } from '../../src/ui';
import { useQuery } from '@tanstack/react-query';
import { trainApi } from '../../src/api';
import { useTranslation } from 'react-i18next';
import { useState as useTextState } from 'react';
import { ScreenMotion } from '../../src/motion';

export default function Schedule() {
  const router = useRouter();
  const [st, setSt] = useState('beograd');
  const [arrivals, setArrivals] = useState(false); const [number, setNumber] = useTextState(''); const { t, i18n } = useTranslation();
  const colors = useColors();
  const { data = [], refetch, isRefetching, dataUpdatedAt } = useQuery({ queryKey: ['board', st, arrivals], queryFn: () => trainApi.departures(st, arrivals), refetchInterval: 30_000 });
  const list = data.filter((trip) => String(trip.number).includes(number));
  return (
    <ScreenMotion><SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Text style={[s.h1, { color: colors.ink }]}>{t('schedule')}</Text>
      <View style={[s.pick, { backgroundColor: colors.surface }]}><StationField label={t('station')} value={st} onChange={setSt} accent /></View>
      <View style={s.modes}><Pressable accessibilityRole="button" onPress={() => setArrivals(false)} style={[s.mode, { backgroundColor: arrivals ? colors.soft : colors.ink }]}><Text style={[s.modeText, { color: arrivals ? colors.ink : colors.bg }]}>{t('departures')}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setArrivals(true)} style={[s.mode, { backgroundColor: arrivals ? colors.ink : colors.soft }]}><Text style={[s.modeText, { color: arrivals ? colors.bg : colors.ink }]}>{t('arrivals')}</Text></Pressable></View>
      <TextInput value={number} onChangeText={setNumber} keyboardType="number-pad" placeholder={t('trainNumber')} placeholderTextColor={colors.muted} style={[s.search, { backgroundColor: colors.surface, color: colors.ink }]} />
      <Text style={[s.updated, { color: colors.muted }]}>{isPublishedBgStation(st) ? t('publishedTimetable') : isBgVozStation(st) ? t('bgBranchScheduleUnavailable') : dataUpdatedAt ? t('updatedAt', { time: new Date(dataUpdatedAt).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' }) }) : t('loading')}</Text>
      {(!isBgVozStation(st) || isPublishedBgStation(st)) && <Text style={[s.updated, { color: colors.muted }]}>{data.some((trip) => trip.publishedSchedule) || isPublishedBgStation(st) ? isPublishedBgTimetableValid(0) ? t('publishedScheduleNote') : t('publishedScheduleExpired') : t('illustrative')}</Text>}
      <FlashList
        data={list}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 24, gap: 8 }}
        ListEmptyComponent={<Text style={[s.empty, { color: colors.muted }]}>{t('noDepartures')}</Text>}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/trip/${item.id}`)} style={[s.row, { backgroundColor: colors.surface }]}>
            <Text style={[s.time, { color: colors.ink }]}>{fmt(arrivals ? item.arrive : item.depart)}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[s.dest, { color: colors.ink }]}>{arrivals ? item.from.name : item.to.name}</Text>
              <Text style={[s.sub, { color: colors.muted }]}>{item.type} {item.number}{item.platform ? ` · ${t('platform', { number: item.platform })}` : ''}</Text>
            </View>
            <StatusBadge trip={item} />
          </Pressable>
        )}
      />
    </SafeAreaView></ScreenMotion>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 32, fontWeight: '700', color: c.ink, paddingHorizontal: 24, paddingTop: 16 },
  pick: { marginHorizontal: 24, marginTop: 12, backgroundColor: c.surface, borderRadius: r.card, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.surface, borderRadius: 16, padding: 14, minHeight: 64 },
  time: { fontSize: 20, fontWeight: '700', color: c.ink, width: 60 },
  dest: { fontSize: 16, fontWeight: '600', color: c.ink },
  sub: { fontSize: 12, color: c.muted },
  empty: { color: c.muted, textAlign: 'center', marginTop: 32 },
  modes: { flexDirection: 'row', gap: 8, marginHorizontal: 24, marginTop: 12 }, mode: { flex: 1, backgroundColor: c.soft, borderRadius: 14, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, modeText: { color: c.ink, fontWeight: '600' }, search: { marginHorizontal: 24, marginTop: 8, backgroundColor: c.surface, borderRadius: 14, height: 48, paddingHorizontal: 16, color: c.ink },
  updated: { paddingHorizontal: 24, paddingTop: 6, fontSize: 12 },
});
