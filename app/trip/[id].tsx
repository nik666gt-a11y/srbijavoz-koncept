import React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { c, r, useColors } from '../../src/theme';
import { dayInfo, dur, fmt, stationClosedNow, stationName, tripFromId } from '../../src/data';
import { StatusBadge } from '../../src/ui';
import { useTracked } from '../../src/store';
import { trainApi } from '../../src/api';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import * as Notifications from 'expo-notifications';
import * as Calendar from 'expo-calendar/legacy';
import { ScreenMotion } from '../../src/motion';

export default function TripDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = tripFromId(id);
  const tracked = useTracked((st) => st.tracked.includes(id));
  const toggle = useTracked((st) => st.toggle);
  const { data: fetched } = useQuery({
    queryKey: ['trip', id],
    queryFn: async () => (await trainApi.trip(id)) ?? null,
    enabled: id.length > 0,
  });
  const { t, i18n } = useTranslation();
  const colors = useColors();
  const [calendarBusy, setCalendarBusy] = React.useState(false);
  const currentTrip = fetched ?? trip;
  if (!currentTrip) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><Text style={{ padding: 24, color: colors.ink }}>{t('noTrainFound')}</Text></SafeAreaView>;
  const addToCalendar = async (): Promise<void> => {
    setCalendarBusy(true);
    try {
      const permission = await Calendar.requestCalendarPermissionsAsync();
      if (permission.status !== 'granted') { Alert.alert(t('calendarPermissionTitle'), t('calendarPermissionBody')); return; }
      const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const writable = calendars.filter((calendar) => calendar.allowsModifications);
      const target = writable.find((calendar) => calendar.isPrimary) ?? writable[0];
      if (!target) { Alert.alert(t('calendarUnavailableTitle'), t('calendarUnavailableBody')); return; }
      const startDate = new Date();
      startDate.setDate(startDate.getDate() + currentTrip.dayOffset);
      startDate.setHours(0, currentTrip.depart, 0, 0);
      const endDate = new Date(startDate.getTime() + currentTrip.duration * 60_000);
      await Calendar.createEventAsync(target.id, {
        title: `${currentTrip.from.name} – ${currentTrip.to.name} · ${currentTrip.type} ${currentTrip.number}`,
        startDate,
        endDate,
        location: `${currentTrip.from.name} → ${currentTrip.to.name}`,
        notes: t('illustrative'),
        alarms: [{ relativeOffset: -10 }],
      });
      Alert.alert(t('calendarAddedTitle'), t('calendarAddedBody'));
    } catch { Alert.alert(t('calendarErrorTitle'), t('calendarErrorBody')); }
    finally { setCalendarBusy(false); }
  };
  return (
    <ScreenMotion><SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <Pressable onPress={() => router.back()} accessibilityLabel="Nazad" style={s.back}>
          <Feather name="chevron-left" size={24} color={colors.ink} />
        </Pressable>
        <Text style={[s.cap, { color: colors.muted }]}>{currentTrip.type} {currentTrip.number} · {dayInfo(currentTrip.dayOffset, i18n.language).label}</Text>
        <Text style={[s.h1, { color: colors.ink }]}>{currentTrip.from.name} → {currentTrip.to.name}</Text>
        <View style={s.meta}>
          <StatusBadge trip={currentTrip} />
          <Text style={[s.metaT, { color: colors.muted }]}>{currentTrip.platform ? `${t('platform', { number: currentTrip.platform })} · ` : ''}{dur(currentTrip.duration)}</Text>
        </View>
        <View style={[s.card, { backgroundColor: colors.surface }]}>
          {currentTrip.stops.map((st, i) => (
            <View key={st.station.id} style={s.stop}>
              <Text style={[s.t, { color: colors.ink }]}>{fmt(st.time)}{st.departureTime !== undefined && st.departureTime !== st.time ? ` / ${fmt(st.departureTime)}` : ''}</Text>
              <View style={s.rail}>
                <View style={[s.dot, { backgroundColor: colors.ink }, (i === 0 || i === currentTrip.stops.length - 1 || i === 1) && { backgroundColor: colors.accent }]} />
                {i < currentTrip.stops.length - 1 && <View style={[s.seg, { backgroundColor: colors.divider }]} />}
              </View>
              <View style={{ flex: 1 }}><Text style={[s.n, { color: colors.ink }]}>{stationName(st.station, i18n.language)}</Text>{stationClosedNow(st.station) && <Text style={{ color: colors.warning, fontSize: 12 }}>{t('stationClosed')}</Text>}</View>
            </View>
          ))}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={tracked ? t('trackedOn') : t('tracking')} onPress={async () => { toggle(id); if (!tracked && (await Notifications.getPermissionsAsync()).status === 'granted') await Notifications.scheduleNotificationAsync({ content: { title: 'SrbijaVoz koncept', body: `${currentTrip.from.name} – ${currentTrip.to.name}: praćenje je uključeno.` }, trigger: null }); }} style={[s.btn, tracked && { backgroundColor: colors.ink }]}>
          <Feather name="bookmark" size={20} color="#fff" />
          <Text style={s.btnT}>{tracked ? t('trackedOn') : t('tracking')}</Text>
        </Pressable>
        <View style={s.actions}><Pressable accessibilityRole="button" style={[s.action, { backgroundColor: colors.soft }]} onPress={() => void Share.share({ message: `${currentTrip.from.name} – ${currentTrip.to.name}, ${fmt(currentTrip.depart)}–${fmt(currentTrip.arrive)}. ${t('illustrative')}` })}><Text style={[s.actionText, { color: colors.ink }]}>{t('share')}</Text></Pressable><Pressable accessibilityRole="button" style={[s.action, { backgroundColor: colors.soft }]} onPress={() => Alert.alert(t('transportRules'), t('transportRulesText'))}><Text style={[s.actionText, { color: colors.ink }]}>{t('transportRules')}</Text></Pressable></View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('addToCalendar')} disabled={calendarBusy} onPress={() => void addToCalendar()} style={[s.calendarButton, { backgroundColor: colors.soft }]}>{calendarBusy ? <ActivityIndicator color={colors.ink} /> : <Feather name="calendar" size={18} color={colors.ink} />}<Text style={[s.actionText, { color: colors.ink }]}>{t('addToCalendar')}</Text></Pressable>
        <Text style={[s.note, { color: colors.muted }]}>{currentTrip.publishedSchedule ? t('publishedScheduleNote') : t('illustrative')}</Text><Text style={[s.note, { color: colors.muted }]}>{t('disclaimer')}</Text>
      </ScrollView>
    </SafeAreaView></ScreenMotion>
  );
}

const s = StyleSheet.create({
  back: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  cap: { fontSize: 13, color: c.muted, marginTop: 20 },
  h1: { fontSize: 30, lineHeight: 34, fontWeight: '700', color: c.ink, marginTop: 4 },
  meta: { marginTop: 10, gap: 4 },
  metaT: { fontSize: 14, color: c.muted },
  card: { backgroundColor: c.surface, borderRadius: r.card, padding: 20, marginTop: 20 },
  stop: { flexDirection: 'row', alignItems: 'flex-start', minHeight: 56 },
  t: { width: 52, fontSize: 16, fontWeight: '700', color: c.ink },
  rail: { width: 24, alignItems: 'center', alignSelf: 'stretch' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: c.ink, marginTop: 4 },
  seg: { flex: 1, width: 2, backgroundColor: c.divider },
  n: { flex: 1, fontSize: 16, color: c.ink, marginLeft: 8 },
  btn: { marginTop: 20, height: 56, borderRadius: r.field, backgroundColor: c.accent, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  btnT: { color: '#fff', fontSize: 17, fontWeight: '600' },
  note: { fontSize: 12, color: c.muted, marginTop: 14, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 }, action: { flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }, actionText: { color: c.ink, fontWeight: '600' },
  calendarButton: { minHeight: 48, borderRadius: 14, marginTop: 10, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
});
