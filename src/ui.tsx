import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { c, fontSize, r, useColors } from './theme';
import { STATIONS, Trip, dur, fmt, norm, stationById, stationClosedNow, stationName } from './data';
import { useTracked } from './store';
import { locateNearestStation } from './station-location';
import { useTranslation } from 'react-i18next';
import { MotionPressable } from './motion';
import type { EnrichedTrip } from './live';
import { sourceMark } from './live';
import { routeColor, routeForTrip } from './routes';

export function StatusBadge({ trip }: { trip: Trip }) {
  const colors = useColors();
  const largeText = useTracked((state) => state.settings.largeText);
  const { t } = useTranslation();
  const map = {
    scheduled: { label: t('scheduled'), col: colors.muted },
    onTime: { label: t('onTime'), col: colors.success },
    delayed: { label: t('delayed', { minutes: trip.delay }), col: colors.warning },
    cancelled: { label: t('cancelled'), col: colors.accent },
  } as const;
  const m = map[trip.status];
  return <Text style={{ color: m.col, fontSize: fontSize(13, largeText), fontWeight: '600' }}>{m.label}</Text>;
}

export function TripCard({ trip, onPress }: { trip: Trip & Partial<Pick<EnrichedTrip, 'live' | 'source' | 'sourceTime'>>; onPress: () => void }) {
  const colors = useColors();
  const largeText = useTracked((state) => state.settings.largeText);
  const { t } = useTranslation();
  const pulse = useRef(new Animated.Value(0)).current;
  const lastPlatform = useRef<number | undefined>(trip.live?.platform ?? trip.platform);
  const currentPlatform = trip.live?.platform ?? trip.platform;
  useEffect(() => {
    if (lastPlatform.current !== undefined && currentPlatform !== undefined && lastPlatform.current !== currentPlatform) {
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 500, useNativeDriver: true }),
      ]).start();
    }
    lastPlatform.current = currentPlatform;
  }, [currentPlatform, pulse]);
  const source = trip.source ? sourceMark(trip as EnrichedTrip) : t('sourceSchedule');
  const route = routeForTrip(trip);
  const routeTint = route ? routeColor(route, colors) : undefined;
  return (
    <Animated.View style={{ opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.62] }) }}>
      <MotionPressable onPress={onPress} accessibilityRole="button" style={[s.card, { backgroundColor: colors.surface, borderLeftWidth: routeTint || trip.status === 'cancelled' ? 4 : 0, borderLeftColor: trip.status === 'cancelled' ? colors.accent : routeTint ?? colors.accent }]}>
        <View style={s.row}>
          <View style={{ alignItems: 'flex-start' }}><Text style={[s.time, { color: colors.ink, fontSize: fontSize(28, largeText) }]}>{fmt(trip.depart)}</Text><Text style={[s.source, { color: colors.muted }]}>{source}</Text></View>
          <View style={s.line}><View style={s.dot} /></View>
          <View style={{ alignItems: 'flex-end' }}><Text style={[s.time, { color: colors.ink, fontSize: fontSize(28, largeText) }]}>{fmt(trip.arrive)}</Text><Text style={[s.source, { color: colors.muted }]}>{trip.platform ? t('platform', { number: trip.platform }) : ' '}</Text></View>
        </View>
        <View style={[s.row, { marginTop: 8 }]}>
          <Text style={[s.sub, { color: colors.muted, fontSize: fontSize(14, largeText) }]}>{dur(trip.duration)} · {t('direct')}</Text>
        </View>
        <View style={[s.row, { marginTop: 8 }]}>
          <View style={[s.pill, { backgroundColor: colors.soft }]}>
            {routeTint ? <View style={[s.routeDot, { backgroundColor: routeTint }]} /> : null}
            <Text style={[s.pillT, { color: colors.ink }]}>{trip.type} {trip.number}</Text>
          </View>
          <StatusBadge trip={trip} />
        </View>
        {trip.live?.reason ? <Text style={[s.liveReason, { color: trip.status === 'cancelled' ? colors.accent : colors.muted }]}>{trip.live.reason}</Text> : null}
      </MotionPressable>
    </Animated.View>
  );
}

export function StationPickerModal({ visible, onClose, onChange }: {
  visible: boolean; onClose: () => void; onChange: (id: string) => void;
}) {
  const colors = useColors();
  const [q, setQ] = useState('');
  const [locating, setLocating] = useState(false);
  const { t, i18n } = useTranslation();
  const recentStations = useTracked((state) => state.recentStations);
  const addRecentStation = useTracked((state) => state.addRecentStation);
  const largeText = useTracked((state) => state.settings.largeText);
  const filtered = useMemo(() => STATIONS.filter((x) => norm(x.name).includes(norm(q))), [q]);
  const list = useMemo(() => q ? filtered : [...recentStations.map((id) => STATIONS.find((station) => station.id === id)).filter((station): station is (typeof STATIONS)[number] => station !== undefined), ...filtered.filter((station) => !recentStations.includes(station.id))], [q, filtered, recentStations]);
  const close = () => { setQ(''); onClose(); };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={s.mh}>
          <TextInput autoFocus placeholder={t('stationSearch')} placeholderTextColor={colors.muted} value={q} onChangeText={setQ} style={[s.input, { backgroundColor: colors.surface, color: colors.ink }]} />
          <Pressable onPress={close} accessibilityLabel={t('close')} style={s.x}>
            <Feather name="x" size={24} color={colors.ink} />
          </Pressable>
        </View>
        <Pressable disabled={locating} accessibilityRole="button" onPress={async () => {
          setLocating(true);
          try {
            const result = await locateNearestStation();
            if (result.status === 'denied') { Alert.alert(t('locationPermissionTitle'), t('locationPermissionBody')); return; }
            if (result.status === 'error') { Alert.alert(t('locationErrorTitle'), t('locationErrorBody')); return; }
            addRecentStation(result.station.id);
            onChange(result.station.id);
            close();
            if (!result.precise) Alert.alert(t('locationApproximateTitle'), t('locationApproximateBody'));
          } finally { setLocating(false); }
        }} style={[s.nearest, { backgroundColor: colors.soft }]}><Feather name="crosshair" size={18} color={colors.ink} /><Text style={[s.nearestText, { color: colors.ink }]}>{locating ? t('findingLocation') : t('nearestStation')}</Text></Pressable>
        {!q && recentStations.length > 0 && <Text style={[s.recentTitle, { color: colors.muted }]}>{t('recentStations')}</Text>}
        <FlatList
          data={list}
          keyExtractor={(x) => x.id}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable onPress={() => { if (stationClosedNow(item)) { Alert.alert(t('stationClosed'), t('stationClosedNotice')); return; } addRecentStation(item.id); onChange(item.id); close(); }} style={[s.item, { borderBottomColor: colors.divider }]}>
              <Feather name="map-pin" size={18} color={colors.muted} />
              <View style={{ flex: 1 }}><Text style={[s.itemT, { color: colors.ink, fontSize: fontSize(16, largeText) }]}>{stationName(item, i18n.language)}</Text>{stationClosedNow(item) && <Text style={{ color: colors.warning, fontSize: 12 }}>{t('stationClosed')}</Text>}</View>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

export function StationField({ label, value, onChange, accent }: {
  label: string; value: string; onChange: (id: string) => void; accent?: boolean;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const { i18n } = useTranslation();
  const largeText = useTracked((state) => state.settings.largeText);
  return (
    <>
      <MotionPressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}: ${stationName(stationById(value), i18n.language)}`} style={[s.field, { backgroundColor: colors.surface }]}>
        <View style={[s.mark, accent ? { backgroundColor: colors.accent } : { borderWidth: 3, borderColor: colors.ink }]} />
        <View style={{ flex: 1 }}>
          <Text style={[s.fl, { color: colors.muted }]}>{label}</Text>
          <Text style={[s.fv, { color: colors.ink, fontSize: fontSize(17, largeText) }]}>{stationName(stationById(value), i18n.language)}</Text>
        </View>
        <Feather name="chevron-down" size={20} color={colors.muted} />
      </MotionPressable>
      <StationPickerModal visible={open} onClose={() => setOpen(false)} onChange={onChange} />
    </>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: c.surface, borderRadius: r.card, padding: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  time: { fontSize: 28, fontWeight: '700', color: c.ink, fontFamily: 'SpaceGrotesk_700Bold' },
  line: { flex: 1, height: 2, backgroundColor: c.divider, marginHorizontal: 12, justifyContent: 'center', alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent },
  sub: { fontSize: 14, color: c.muted },
  source: { fontSize: 10, lineHeight: 13, marginTop: 1 },
  liveReason: { fontSize: 12, lineHeight: 17, fontWeight: '500', marginTop: 8 },
  pill: { backgroundColor: c.soft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillT: { fontSize: 12, fontWeight: '600', color: c.ink },
  routeDot: { width: 8, height: 8, borderRadius: 4 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 4 },
  mark: { width: 10, height: 10, borderRadius: 5 },
  fl: { fontSize: 12, color: c.muted },
  fv: { fontSize: 17, fontWeight: '600', color: c.ink },
  mh: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16 },
  input: { flex: 1, height: 48, borderRadius: r.field, backgroundColor: c.surface, paddingHorizontal: 16, fontSize: 16, color: c.ink },
  x: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24, minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.divider },
  itemT: { fontSize: 16, color: c.ink },
  recentTitle: { paddingHorizontal: 24, paddingBottom: 8, fontSize: 13, fontWeight: '600' },
  nearest: { marginHorizontal: 24, marginBottom: 12, minHeight: 48, borderRadius: 14, paddingHorizontal: 14, flexDirection: 'row', gap: 10, alignItems: 'center' }, nearestText: { fontSize: 14, fontWeight: '600' },
});
