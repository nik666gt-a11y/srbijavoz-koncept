import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { c, fontSize, useColors } from '../src/theme';
import { bgVozNetworkPath, dayInfo, filterTrips, isPublishedBgPath, isPublishedBgTimetableValid, stationById, stationName, TrainType, Status } from '../src/data';
import { TripCard } from '../src/ui';
import { useQuery } from '@tanstack/react-query';
import { trainApi } from '../src/api';
import { useTranslation } from 'react-i18next';
import { useTracked } from '../src/store';
import { ScreenMotion } from '../src/motion';

export default function Results() {
  const router = useRouter();
  const p = useLocalSearchParams<{ from: string; to: string; day?: string }>();
  const [d, setD] = useState(Number(p.day ?? 0));
  const { t, i18n } = useTranslation();
  const [sort, setSort] = useState<'time' | 'duration'>('time');
  const [filterOpen, setFilterOpen] = useState(false);
  const [types, setTypes] = useState<TrainType[]>([]);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const colors = useColors();
  const largeText = useTracked((state) => state.settings.largeText);
  const { data: loaded, isLoading, isError, refetch } = useQuery({ queryKey: ['search', p.from, p.to, d], queryFn: () => trainApi.search(p.from, p.to, d) });
  const trips = useMemo(() => filterTrips(loaded ?? [], { types, statuses, sort }), [loaded, sort, types, statuses]);
  const usesPublishedTimetable = isPublishedBgPath(p.from, p.to);
  const usesBgVozNetwork = bgVozNetworkPath(p.from, p.to) !== undefined;
  return (
    <ScreenMotion><SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={s.head}>
        <Pressable onPress={() => router.back()} accessibilityLabel="Nazad" style={s.back}>
          <Feather name="chevron-left" size={24} color={colors.ink} />
        </Pressable>
        <View>
          <Text style={[s.title, { color: colors.ink, fontSize: fontSize(18, largeText) }]}>{stationName(stationById(p.from), i18n.language)} → {stationName(stationById(p.to), i18n.language)}</Text>
          <Text style={[s.sub, { color: colors.muted }]}>{dayInfo(d, i18n.language).label}</Text>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.strip}>
        {Array.from({ length: 30 }, (_, o) => (
          <Pressable key={o} onPress={() => setD(o)} style={[s.day, { backgroundColor: colors.surface }, d === o && { backgroundColor: colors.ink }]}>
            <Text style={[s.dow, { color: colors.muted }, d === o && { color: colors.bg }]}>{dayInfo(o, i18n.language).dow}</Text>
            <Text style={[s.dom, { color: colors.ink }, d === o && { color: colors.bg }]}>{dayInfo(o, i18n.language).dom}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={s.sort}><Pressable accessibilityRole="button" onPress={() => setSort('time')}><Text style={[s.sortText, { color: colors.ink }]}>{t('sortTime')}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setSort('duration')}><Text style={[s.sortText, { color: colors.ink }]}>{t('sortDuration')}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setFilterOpen(true)}><Text style={[s.sortText, { color: colors.accent }]}>{t('filters')}{types.length + statuses.length ? ` · ${types.length + statuses.length}` : ''}</Text></Pressable></View>
      <Text style={[s.note, { color: colors.muted }]}>{usesPublishedTimetable ? isPublishedBgTimetableValid(d) ? t('publishedScheduleNote') : t('publishedScheduleExpired') : usesBgVozNetwork ? t('bgBranchScheduleUnavailable') : t('illustrative')}</Text>
      {isError && loaded && <Text style={[s.offline, { color: colors.warning }]}>{t('noConnection')} · prikazani su sačuvani podaci</Text>}
      <FlashList
        data={trips}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 24, gap: 12 }}
        ListEmptyComponent={isLoading ? <Text style={[s.note, { color: colors.muted }]}>Učitavanje…</Text> : isError ? <Pressable onPress={() => void refetch()}><Text style={[s.note, { color: colors.accent }]}>{t('retry')}</Text></Pressable> : <Text style={[s.note, { color: colors.muted }]}>{t('noTrains')}</Text>}
        renderItem={({ item }) => <TripCard trip={item} onPress={() => router.push(`/trip/${item.id}`)} />}
      />
      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}><View style={s.sheetBackdrop}><View style={[s.sheet, { backgroundColor: colors.surface }]}><View style={s.sheetHead}><Text style={[s.sheetTitle, { color: colors.ink }]}>{t('filters')}</Text><Pressable accessibilityLabel={t('close')} onPress={() => setFilterOpen(false)} style={s.close}><Feather name="x" size={22} color={colors.ink} /></Pressable></View><Text style={[s.filterLabel, { color: colors.muted }]}>{t('trainType')}</Text>{(['Soko', 'InterCity', 'Regio', 'BG:VOZ'] as TrainType[]).map((type) => <Pressable key={type} onPress={() => setTypes((prev) => prev.includes(type) ? prev.filter((x) => x !== type) : [...prev, type])} style={s.filterRow}><Text style={[s.filterText, { color: colors.ink }]}>{type}</Text><Text style={{ color: colors.ink }}>{types.includes(type) ? '✓' : '○'}</Text></Pressable>)}<Text style={[s.filterLabel, { color: colors.muted }]}>{t('status')}</Text>{([{ id: 'scheduled', label: t('scheduled') }, { id: 'onTime', label: t('onTime') }, { id: 'delayed', label: t('late') }, { id: 'cancelled', label: t('cancelled') }] as const).map(({ id, label }) => <Pressable key={id} onPress={() => setStatuses((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])} style={s.filterRow}><Text style={[s.filterText, { color: colors.ink }]}>{label}</Text><Text style={{ color: colors.ink }}>{statuses.includes(id) ? '✓' : '○'}</Text></Pressable>)}<View style={s.sheetActions}><Pressable onPress={() => { setTypes([]); setStatuses([]); }} style={s.reset}><Text style={{ color: colors.ink }}>{t('clear')}</Text></Pressable><Pressable onPress={() => setFilterOpen(false)} style={[s.apply, { backgroundColor: colors.accent }]}><Text style={s.applyText}>{t('showTrains', { count: trips.length })}</Text></Pressable></View></View></View></Modal>
    </SafeAreaView></ScreenMotion>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 8 },
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: c.ink, fontFamily: 'SpaceGrotesk_700Bold' },
  sub: { fontSize: 13, color: c.muted },
  strip: { flexDirection: 'row', gap: 6, paddingHorizontal: 24, paddingTop: 20 },
  day: { width: 60, height: 72, borderRadius: 16, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  dow: { fontSize: 12, color: c.muted },
  dom: { fontSize: 22, fontWeight: '700', color: c.ink, fontFamily: 'SpaceGrotesk_700Bold' },
  sort: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 12 }, sortText: { color: c.ink, fontSize: 14, padding: 8 }, note: { color: c.muted, textAlign: 'center', padding: 12, fontSize: 12 },
  offline: { color: c.warning, textAlign: 'center', paddingVertical: 6, fontSize: 13, fontWeight: '600' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000066' }, sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 }, sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, sheetTitle: { fontSize: 22, fontWeight: '700' }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, filterLabel: { marginTop: 10, marginBottom: 4, fontSize: 13, fontWeight: '600' }, filterRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, filterText: { fontSize: 15 }, sheetActions: { flexDirection: 'row', gap: 12, marginTop: 12 }, reset: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', backgroundColor: c.soft, borderRadius: 14 }, apply: { flex: 2, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 14 }, applyText: { color: '#fff', fontWeight: '600' },
});
