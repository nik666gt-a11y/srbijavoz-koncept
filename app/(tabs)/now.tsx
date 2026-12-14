import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ScreenMotion } from '../../src/motion';
import { useColors, fontSize, r } from '../../src/theme';
import { TIMETABLE_VERSION, getCurrentPublishedTimetableInfo, getPublishedTimetableInfo, isBgVozStation, isPublishedBgStation, isPublishedBgTimetableValid, serviceDateKey, stationById, stationName, fmt } from '../../src/data';
import { hasServer, trainApi } from '../../src/api';
import { applyLive, countdownMin, nowFraction, type LiveUpdate } from '../../src/live';
import { StationPickerModal, TripCard } from '../../src/ui';
import { locateNearestStation } from '../../src/station-location';
import { useTracked } from '../../src/store';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { NextTrainWidget, type CountdownWidgetState } from '../../src/NextTrainWidget';
import { WIDGET_STORAGE_KEY } from '../../src/widget-task-handler';
import { ensureNotificationPermission, scheduleLeaveNow } from '../../src/notify';

export default function NowDepartures() {
  const router = useRouter();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const initialStation = useTracked((s) => s.recentStations[0] ?? 'beograd');
  const addRecentStation = useTracked((s) => s.addRecentStation);
  const settings = useTracked((s) => s.settings);
  const setSettings = useTracked((s) => s.setSettings);
  const feed = useTracked((s) => s.feed);
  const updates = feed.updates;
  const [stationId, setStationId] = useState(initialStation);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const [layoutWidth, setLayoutWidth] = useState(Math.max(0, width - 48));
  const [leaveNotification, setLeaveNotification] = useState<string | null>(null);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const now = new Date(clock);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = serviceDateKey(0, now);
  const currentTimetableInfo = getPublishedTimetableInfo(today) ?? getCurrentPublishedTimetableInfo();
  const { data = [], refetch } = useQuery({ queryKey: ['board', stationId, false, today, TIMETABLE_VERSION], queryFn: () => trainApi.departures(stationId, false), refetchInterval: 30_000 });
  const timetableValid = isPublishedBgStation(stationId) && isPublishedBgTimetableValid(0, now);
  const departures = useMemo(() => timetableValid ? applyLive(data, updates).filter((trip) => trip.status !== 'cancelled' && trip.depart + (trip.delay ?? 0) >= nowMin - 1) : [], [data, updates, nowMin, timetableValid]);
  const nextTrips = departures.slice(0, 8);
  const timetableInfo = isPublishedBgStation(stationId)
    ? timetableValid ? t('timetableValidity', { version: currentTimetableInfo.version, from: currentTimetableInfo.validFrom, to: currentTimetableInfo.validTo }) : t('publishedScheduleExpired', { from: currentTimetableInfo.validFrom, to: currentTimetableInfo.validTo })
    : isBgVozStation(stationId) ? t('bgBranchScheduleUnavailable') : t('scheduleNotLoaded');
  const timetableInfoColor = isPublishedBgStation(stationId) && !timetableValid ? colors.warning : colors.muted;
  const liveStatusText = !hasServer() ? t('liveNeedsServer') : feed.available ? t('liveConfigured') : t('liveFeedUnavailable');
  const liveStatusColor = hasServer() && feed.available ? colors.success : colors.warning;
  const liveRows = useMemo(() => {
    if (!feed.available) return [];
    const today = serviceDateKey(0);
    const rank = (update: LiveUpdate): number => (
      update.status === 'cancelled' ? 0 : update.status === 'delayed' ? 1 : 2
    );
    return updates
      .filter((update) => !update.serviceDate || update.serviceDate >= today)
      .sort((a, b) => rank(a) - rank(b) || a.trainNumber - b.trainNumber)
      .slice(0, 12);
  }, [feed.available, updates]);
  const noticeStatus = (update: LiveUpdate): { text: string; color: string } => {
    if (update.status === 'cancelled') return { text: t('cancelled'), color: colors.accent };
    if (update.status === 'delayed') return { text: t('delayed', { minutes: update.delayMin ?? 0 }), color: colors.warning };
    return { text: t('noticeInfo'), color: colors.muted };
  };

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const widgetMinute = Math.floor(clock / 60_000);
  useEffect(() => {
    const next = nextTrips[0];
    let widgetState: CountdownWidgetState | null = null;
    if (next) {
      const departure = new Date();
      departure.setDate(departure.getDate() + next.dayOffset);
      departure.setHours(0, next.depart, 0, 0);
      widgetState = {
        trainNumber: next.number,
        route: `${stationName(next.from, i18n.language)} → ${stationName(next.to, i18n.language)}`,
        departureAt: departure.getTime(),
        delayMin: next.delay,
        ...(next.platform ? { platform: next.platform } : {}),
      };
    }
    const stateToSave = widgetState;
    void AsyncStorage.setItem(WIDGET_STORAGE_KEY, JSON.stringify(stateToSave));
    if (Platform.OS === 'android') {
      void requestWidgetUpdate({ widgetName: 'NextTrain', renderWidget: () => <NextTrainWidget state={stateToSave} /> }).catch(() => undefined);
    }
  }, [nextTrips[0]?.id, nextTrips[0]?.delay, nextTrips[0]?.platform, stationId, i18n.language, widgetMinute]);

  // If a feed delay changes while the user is waiting, replace the local leave-now alert.
  useEffect(() => {
    if (!selectedTripId || !settings.notifications) return;
    const trip = nextTrips.find((item) => item.id === selectedTripId);
    if (!trip) return;
    let disposed = false;
    void (async () => {
      if (leaveNotification) await Notifications.cancelScheduledNotificationAsync(leaveNotification).catch(() => undefined);
      const id = await scheduleLeaveNow({ trip, nowMin, walkMin: settings.walkMin, bufferMin: settings.bufferMin, quiet: settings.quietHours });
      if (!disposed) setLeaveNotification(id);
    })();
    return () => { disposed = true; };
  }, [selectedTripId, nextTrips.map((trip) => `${trip.id}:${trip.delay}:${trip.platform}`).join('|'), settings.notifications, settings.walkMin, settings.bufferMin, settings.quietHours, nowMin]);

  const locate = async (): Promise<void> => {
    setLocating(true);
    try {
      const result = await locateNearestStation();
      if (result.status === 'denied') {
        Alert.alert(t('locationPermissionTitle'), t('locationPermissionBody'));
        return;
      }
      if (result.status === 'error') {
        Alert.alert(t('locationErrorTitle'), t('locationErrorBody'));
        return;
      }
      setStationId(result.station.id);
      addRecentStation(result.station.id);
      if (!result.precise) Alert.alert(t('locationApproximateTitle'), t('locationApproximateBody'));
    } finally {
      setLocating(false);
    }
  };

  const startLeaveReminder = async (tripId: string): Promise<void> => {
    const granted = await ensureNotificationPermission();
    if (!granted) return;
    if (leaveNotification) await Notifications.cancelScheduledNotificationAsync(leaveNotification).catch(() => undefined);
    setLeaveNotification(null);
    setSettings({ notifications: true });
    setSelectedTripId(tripId);
    Alert.alert(t('leaveNow'), t('countdownStarted'));
  };

  const scaleStart = nextTrips[0]?.depart ?? nowMin;
  const scaleEnd = nextTrips.at(-1)?.depart ?? scaleStart + 1;
  const marker = nowFraction(nowMin, scaleStart, scaleEnd);

  return (
    <ScreenMotion><SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={s.container}>
        <Text style={[s.h1, { color: colors.ink, fontSize: fontSize(32, settings.largeText) }]}>{t('sadaPolazim')}</Text>
        <Text style={[s.intro, { color: colors.muted }]}>{t('nearestDepartures')}</Text>
        <View style={[s.station, { backgroundColor: colors.surface }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('station')}: ${stationName(stationById(stationId), i18n.language)}`} onPress={() => setPickerOpen(true)} style={s.stationMain}>
            <View style={{ flex: 1 }}>
              <Text style={[s.label, { color: colors.muted }]}>{t('station')}</Text>
              <View style={s.stationRow}>
                <Text style={[s.stationName, { color: colors.ink, fontSize: fontSize(20, settings.largeText) }]}>{stationName(stationById(stationId), i18n.language)}</Text>
                <Feather name="chevron-down" size={18} color={colors.muted} />
              </View>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('locateStation')} onPress={() => void locate()} disabled={locating} style={[s.locate, { backgroundColor: colors.soft }]}><Feather name="crosshair" size={18} color={colors.ink} /><Text style={[s.locateText, { color: colors.ink }]}>{locating ? t('findingLocation') : t('locateStation')}</Text></Pressable>
        </View>
        <StationPickerModal visible={pickerOpen} onClose={() => setPickerOpen(false)} onChange={setStationId} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('networkMapOpen')} onPress={() => router.push('/network')} style={[s.mapButton, { backgroundColor: colors.surface }]}>
          <View style={[s.mapIcon, { backgroundColor: colors.soft }]}><Feather name="map" size={18} color={colors.ink} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[s.mapTitle, { color: colors.ink, fontSize: fontSize(16, settings.largeText) }]}>{t('networkMapOpen')}</Text>
            <Text style={[s.mapSub, { color: colors.muted }]}>{t('networkMapHint')}</Text>
          </View>
          <Feather name="chevron-right" size={20} color={colors.muted} />
        </Pressable>
        <Text style={[s.serverNote, { color: liveStatusColor }]}>{liveStatusText}</Text>
        <Text style={[s.serverNote, { color: timetableInfoColor }]}>{timetableInfo}</Text>
        {isPublishedBgStation(stationId) && timetableValid && <Text style={[s.serverNote, { color: colors.warning }]}>{t(currentTimetableInfo.provisional ? 'publishedScheduleNote' : 'previousScheduleNote')}</Text>}
        {liveRows.length > 0 && <View style={[s.liveCard, { backgroundColor: colors.surface }]}>
          <Text style={[s.liveTitle, { color: colors.ink, fontSize: fontSize(16, settings.largeText) }]}>{t('allTrainsTitle')}</Text>
          {liveRows.map((update) => {
            const status = noticeStatus(update);
            return <View key={`${update.trainNumber}:${update.serviceDate ?? ''}:${update.publishedAt}`} style={[s.liveRow, { borderTopColor: colors.divider }]}>
              <View style={s.liveRowHead}>
                <Text style={[s.liveTrain, { color: colors.ink, fontSize: fontSize(15, settings.largeText) }]}>{t('trainNumber')} {update.trainNumber}</Text>
                <Text style={[s.liveStatus, { color: status.color }]}>{status.text}</Text>
              </View>
              {update.reason ? <Text numberOfLines={2} style={[s.liveReason, { color: colors.muted }]}>{update.reason}</Text> : null}
            </View>;
          })}
          {updates.length > liveRows.length && <Text style={[s.liveMore, { color: colors.muted }]}>{t('allTrainsMore', { count: updates.length - liveRows.length })}</Text>}
        </View>}
        {nextTrips.length > 0 && <View style={[s.timeline, { backgroundColor: colors.surface }]} onLayout={(event) => setLayoutWidth(event.nativeEvent.layout.width)}>
          <Text style={[s.timelineLabel, { color: colors.accent }]}>{t('nowMarker')}</Text>
          <View style={[s.scale, { backgroundColor: colors.divider }]} />
          <View style={[s.marker, { backgroundColor: colors.accent, left: Math.max(0, Math.min(layoutWidth - 2, marker * layoutWidth)) }]} />
          <View style={s.scaleLabels}><Text style={{ color: colors.muted }}>{fmt(scaleStart)}</Text><Text style={{ color: colors.muted }}>{fmt(scaleEnd)}</Text></View>
        </View>}
        {nextTrips.length === 0
          ? timetableValid
            ? <Text style={[s.empty, { color: colors.muted }]}>{t('noDepartures')}</Text>
            : null
          : nextTrips.map((trip) => {
          const mins = countdownMin(trip.depart + trip.delay, nowMin);
          return <View key={trip.id} style={s.tripWrap}>
            <TripCard trip={trip} onPress={() => router.push(`/trip/${trip.id}`)} />
            <View style={[s.tripActionRow, { backgroundColor: colors.surface }]}>
              <Text style={[s.countdown, { color: mins <= 5 ? colors.accent : colors.ink, fontSize: fontSize(17, settings.largeText) }]}>{mins <= 0 ? t('onTime') : `${t('departuresIn')} ${mins} min`}</Text>
              <Pressable accessibilityRole="button" onPress={() => void startLeaveReminder(trip.id)} style={[s.remind, { backgroundColor: colors.ink }]}><Feather name="bell" size={16} color={colors.bg} /><Text style={[s.remindText, { color: colors.bg }]}>{t('leaveNow')}</Text></Pressable>
            </View>
          </View>;
        })}
        <Pressable accessibilityRole="button" onPress={() => void refetch()} style={[s.refresh, { backgroundColor: colors.soft }]}><Feather name="refresh-cw" size={16} color={colors.ink} /><Text style={[s.refreshText, { color: colors.ink }]}>{t('retry')}</Text></Pressable>
      </ScrollView>
    </SafeAreaView></ScreenMotion>
  );
}

const s = StyleSheet.create({
  container: { padding: 24, paddingBottom: 36, gap: 12 },
  h1: { fontSize: 32, fontWeight: '700', fontFamily: 'SpaceGrotesk_700Bold' }, intro: { fontSize: 14, marginTop: -8 },
  station: { minHeight: 86, borderRadius: r.card, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  stationMain: { flex: 1, minHeight: 46, justifyContent: 'center' },
  mapButton: { minHeight: 64, borderRadius: r.card, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  mapIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  mapTitle: { fontWeight: '700' }, mapSub: { fontSize: 12, marginTop: 2 },
  stationRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 12 }, stationName: { fontSize: 20, fontWeight: '700', marginTop: 4 },
  locate: { minHeight: 46, maxWidth: 154, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, locateText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  serverNote: { fontSize: 12, lineHeight: 17 }, timeline: { height: 52, borderRadius: 14, paddingHorizontal: 12, justifyContent: 'flex-end', paddingBottom: 8 }, timelineLabel: { fontSize: 10, fontWeight: '800', marginBottom: 3 }, scale: { height: 2, width: '100%' }, marker: { position: 'absolute', bottom: 6, width: 3, height: 22, borderRadius: 2 }, scaleLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3, fontSize: 10 },
  empty: { textAlign: 'center', marginTop: 24 }, tripWrap: { gap: 0 }, tripActionRow: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16, marginTop: -8, paddingTop: 12, paddingBottom: 12, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, countdown: { fontWeight: '700' }, remind: { minHeight: 42, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 7 }, remindText: { fontSize: 13, fontWeight: '700' }, refresh: { minHeight: 44, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, refreshText: { fontWeight: '600' },
  liveCard: { borderRadius: r.card, paddingHorizontal: 14, paddingBottom: 6 }, liveTitle: { fontWeight: '700', paddingTop: 12, paddingBottom: 4 },
  liveRow: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 10, gap: 3 }, liveRowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  liveTrain: { fontWeight: '700' }, liveStatus: { fontSize: 12, fontWeight: '700' }, liveReason: { fontSize: 12, lineHeight: 16 }, liveMore: { fontSize: 12, paddingVertical: 8 },
});
