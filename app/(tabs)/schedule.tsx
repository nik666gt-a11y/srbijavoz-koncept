import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, TextInput, RefreshControl } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { c, fontSize, r, useColors } from '../../src/theme';
import { TIMETABLE_VERSION, fmt, getCurrentPublishedTimetableInfo, getPublishedTimetableInfo, isBgVozStation, isPublishedBgStation, isPublishedBgTimetableValid, serviceDateKey } from '../../src/data';
import { StationField, StatusBadge } from '../../src/ui';
import { useQuery } from '@tanstack/react-query';
import { hasServer, trainApi } from '../../src/api';
import { useTranslation } from 'react-i18next';
import { useTracked } from '../../src/store';
import { applyLive, nowFraction } from '../../src/live';
import { ScreenMotion } from '../../src/motion';
import { routeColor, routeForTrip } from '../../src/routes';

export default function Schedule() {
  const router = useRouter();
  const [st, setSt] = useState('beograd');
  const [arrivals, setArrivals] = useState(false); const [number, setNumber] = useState(''); const { t } = useTranslation();
  const [nowMin, setNowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());
  const [scaleWidth, setScaleWidth] = useState(0);
  const colors = useColors();
  const largeText = useTracked((state) => state.settings.largeText);
  const feed = useTracked((state) => state.feed);
  const updates = feed.updates;
  const liveStatusText = !hasServer() ? t('liveNeedsServer') : feed.available ? t('liveConfigured') : t('liveFeedUnavailable');
  const liveStatusColor = hasServer() && feed.available ? colors.success : colors.warning;
  const serviceDate = serviceDateKey(0);
  const timetableInfo = getPublishedTimetableInfo(serviceDate) ?? getCurrentPublishedTimetableInfo();
  const { data = [], refetch, isRefetching } = useQuery({ queryKey: ['board', st, arrivals, serviceDate, TIMETABLE_VERSION], queryFn: () => trainApi.departures(st, arrivals), refetchInterval: 30_000 });
  const timetableValid = isPublishedBgStation(st) && isPublishedBgTimetableValid(0);
  const list = timetableValid ? applyLive(data, updates).filter((trip) => String(trip.number).includes(number)) : [];
  useEffect(() => {
    const timer = setInterval(() => { const now = new Date(); setNowMin(now.getHours() * 60 + now.getMinutes()); }, 30_000);
    return () => clearInterval(timer);
  }, []);
  const scaleStart = list[0]?.depart ?? nowMin;
  const scaleEnd = list.at(-1)?.depart ?? scaleStart + 1;
  const markerFraction = nowFraction(nowMin, scaleStart, scaleEnd);
  return (
    <ScreenMotion><SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Text style={[s.h1, { color: colors.ink }]}>{t('schedule')}</Text>
      <View style={[s.pick, { backgroundColor: colors.surface }]}><StationField label={t('station')} value={st} onChange={setSt} accent /></View>
      <View style={s.modes}><Pressable accessibilityRole="button" onPress={() => setArrivals(false)} style={[s.mode, { backgroundColor: arrivals ? colors.soft : colors.ink }]}><Text style={[s.modeText, { color: arrivals ? colors.ink : colors.bg }]}>{t('departures')}</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setArrivals(true)} style={[s.mode, { backgroundColor: arrivals ? colors.ink : colors.soft }]}><Text style={[s.modeText, { color: arrivals ? colors.bg : colors.ink }]}>{t('arrivals')}</Text></Pressable></View>
      <TextInput value={number} onChangeText={setNumber} keyboardType="number-pad" placeholder={t('trainNumber')} placeholderTextColor={colors.muted} style={[s.search, { backgroundColor: colors.surface, color: colors.ink }]} />
      <Text style={[s.updated, { color: colors.muted }]}>{isPublishedBgStation(st) ? t(timetableInfo.provisional ? 'publishedTimetable' : 'previousTimetable') : isBgVozStation(st) ? t('bgBranchScheduleUnavailable') : t('scheduleNotLoaded')}</Text>
      {isPublishedBgStation(st) && <Text style={[s.updated, { color: timetableValid ? colors.muted : colors.warning }]}>{timetableValid ? t('timetableValidity', { version: timetableInfo.version, from: timetableInfo.validFrom, to: timetableInfo.validTo }) : t('publishedScheduleExpired', { from: timetableInfo.validFrom, to: timetableInfo.validTo })}</Text>}
      {isPublishedBgStation(st) && timetableValid && <Text style={[s.updated, { color: colors.warning }]}>{t(timetableInfo.provisional ? 'publishedScheduleNote' : 'previousScheduleNote')}</Text>}
      <Text style={[s.updated, { color: liveStatusColor }]}>{liveStatusText}</Text>
      {list.length > 0 && <View style={[s.timeline, { backgroundColor: colors.surface }]} onLayout={(event) => setScaleWidth(event.nativeEvent.layout.width)}><Text style={[s.nowLabel, { color: colors.accent }]}>{t('nowMarker')} · {fmt(nowMin)}</Text><View style={[s.scale, { backgroundColor: colors.divider }]} /><View style={[s.marker, { backgroundColor: colors.accent, left: Math.max(0, Math.min(scaleWidth - 2, markerFraction * scaleWidth)) }]} /><View style={s.scaleEnds}><Text style={{ color: colors.muted }}>{fmt(scaleStart)}</Text><Text style={{ color: colors.muted }}>{fmt(scaleEnd)}</Text></View></View>}
      <FlashList
        data={list}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: 24, gap: 8 }}
        ListEmptyComponent={isPublishedBgStation(st) && !timetableValid ? null : <Text style={[s.empty, { color: colors.muted }]}>{isBgVozStation(st) && !isPublishedBgStation(st) ? t('bgBranchScheduleUnavailable') : t('noDepartures')}</Text>}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
        renderItem={({ item }) => {
          const route = routeForTrip(item);
          const routeTint = route ? routeColor(route, colors) : undefined;
          return <Pressable onPress={() => router.push(`/trip/${item.id}`)} style={[s.row, { backgroundColor: colors.surface, borderLeftWidth: routeTint || item.status === 'cancelled' ? 4 : 0, borderLeftColor: item.status === 'cancelled' ? colors.accent : routeTint ?? colors.accent }]}>
            <View style={{ width: 72 }}><Text style={[s.time, { color: colors.ink, fontSize: fontSize(20, largeText) }]}>{fmt(arrivals ? item.arrive : item.depart)}</Text><Text style={[s.source, { color: colors.muted }]}>{item.source === 'feed' ? t('sourceFeed', { time: item.sourceTime ?? '' }) : t('sourceSchedule')}</Text></View>
            <View style={{ flex: 1 }}>
              <View style={s.destRow}>
                {routeTint ? <View style={[s.routeDot, { backgroundColor: routeTint }]} /> : null}
                <Text style={[s.dest, { color: colors.ink }]}>{arrivals ? item.from.name : item.to.name}</Text>
              </View>
              <Text style={[s.sub, { color: colors.muted }]}>{item.type} {item.number}{item.platform ? ` · ${t('platform', { number: item.platform })}` : ''}</Text>
              {item.live?.reason ? <Text style={[s.sub, { color: item.status === 'cancelled' ? colors.accent : colors.muted }]}>{item.live.reason}</Text> : null}
            </View>
            <StatusBadge trip={item} />
          </Pressable>;
        }}
      />
    </SafeAreaView></ScreenMotion>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 32, fontWeight: '700', color: c.ink, paddingHorizontal: 24, paddingTop: 16 },
  pick: { marginHorizontal: 24, marginTop: 12, backgroundColor: c.surface, borderRadius: r.card, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.surface, borderRadius: 16, padding: 14, minHeight: 64 },
  time: { fontSize: 20, fontWeight: '700', color: c.ink, width: 72 }, source: { fontSize: 9, lineHeight: 12 },
  destRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeDot: { width: 8, height: 8, borderRadius: 4 },
  dest: { fontSize: 16, fontWeight: '600', color: c.ink },
  sub: { fontSize: 12, color: c.muted },
  empty: { color: c.muted, textAlign: 'center', marginTop: 32 },
  modes: { flexDirection: 'row', gap: 8, marginHorizontal: 24, marginTop: 12 }, mode: { flex: 1, backgroundColor: c.soft, borderRadius: 14, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, modeText: { color: c.ink, fontWeight: '600' }, search: { marginHorizontal: 24, marginTop: 8, backgroundColor: c.surface, borderRadius: 14, height: 48, paddingHorizontal: 16, color: c.ink },
  updated: { paddingHorizontal: 24, paddingTop: 6, fontSize: 12 },
  timeline: { height: 54, marginHorizontal: 24, marginTop: 6, borderRadius: 12, paddingHorizontal: 10, justifyContent: 'flex-end', paddingBottom: 8 }, nowLabel: { fontSize: 10, fontWeight: '800', marginBottom: 3 }, scale: { height: 2, width: '100%' }, marker: { position: 'absolute', bottom: 6, width: 3, height: 23, borderRadius: 2 }, scaleEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
});
