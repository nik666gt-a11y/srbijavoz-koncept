import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useNetworkState } from 'expo-network';
import Constants from 'expo-constants';
import { c, fontSize, useColors } from '../src/theme';
import { hasServer } from '../src/api';
import { useTracked } from '../src/store';
import { refreshTimetableOnWifi } from '../src/offline';
import { ScreenMotion } from '../src/motion';
import { OfflineBanner } from '../src/ui';

function formatTimestamp(timestamp: number | null, locale: string): string | null {
  if (timestamp === null || !Number.isFinite(timestamp)) return null;
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(timestamp);
}

export default function DiagnosticsScreen() {
  const router = useRouter();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const network = useNetworkState();
  const largeText = useTracked((state) => state.settings.largeText);
  const feed = useTracked((state) => state.feed);
  const timetable = useTracked((state) => state.timetable);
  const tracked = useTracked((state) => state.tracked);
  const watched = useTracked((state) => state.watched);
  const recent = useTracked((state) => state.recent);
  const recentStations = useTracked((state) => state.recentStations);
  const reliability = useTracked((state) => state.reliability);
  const [refreshing, setRefreshing] = useState(false);

  const offline = network.isConnected === false || network.isInternetReachable === false;
  const lastFetch = formatTimestamp(feed.fetchedAt, i18n.language);
  const updatedAt = formatTimestamp(timetable.updatedAt, i18n.language);
  const observations = Object.values(reliability).reduce((total, entries) => total + entries.length, 0);
  const timetableSource = timetable.source === 'server' ? t('diagTimetableSourceServer') : t('diagTimetableSourceBundled');

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    try {
      await refreshTimetableOnWifi();
    } finally {
      setRefreshing(false);
    }
  };

  const rows: Array<{ label: string; value: string; hint?: string }> = [
    { label: t('diagAppVersion'), value: Constants.expoConfig?.version ?? '—' },
    { label: t('diagPlatform'), value: `${Platform.OS}${Platform.Version !== undefined ? ` ${Platform.Version}` : ''}` },
    { label: t('diagNetwork'), value: offline ? t('diagOffline') : t('diagOnline') },
    { label: t('diagServer'), value: hasServer() ? t('diagServerConfigured') : t('diagServerNotConfigured') },
    { label: t('diagLiveFeed'), value: feed.available ? t('diagLiveAvailable') : t('diagLiveUnavailable') },
    { label: t('diagUpdates'), value: String(feed.updates.length) },
    { label: t('diagLastFetch'), value: lastFetch ?? t('diagNever') },
    {
      label: t('diagTimetable'),
      value: timetableSource,
      hint: `${t('timetableValidity', { version: timetable.version, from: timetable.validFrom, to: timetable.validTo })}${updatedAt ? ` · ${t('diagTimetableUpdated')}: ${updatedAt}` : ''}`,
    },
    { label: t('diagTracked'), value: String(tracked.length) },
    { label: t('diagWatched'), value: String(watched.length) },
    { label: t('diagRecentRoutes'), value: String(recent.length) },
    { label: t('diagRecentStations'), value: String(recentStations.length) },
    { label: t('diagReliability'), value: String(observations) },
  ];

  return (
    <ScreenMotion>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <OfflineBanner />
        <ScrollView contentContainerStyle={s.container}>
          <View style={s.head}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('back')} onPress={() => router.back()} style={[s.back, { backgroundColor: colors.surface }]}>
              <Feather name="chevron-left" size={24} color={colors.ink} />
            </Pressable>
            <Text style={[s.title, { color: colors.ink, fontSize: fontSize(24, largeText) }]}>{t('diagnostics')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('diagRefresh')} disabled={refreshing} onPress={() => void refresh()} style={[s.back, { backgroundColor: colors.surface }]}>
              {refreshing ? <ActivityIndicator color={colors.ink} /> : <Feather name="refresh-cw" size={18} color={colors.ink} />}
            </Pressable>
          </View>
          <View style={[s.card, { backgroundColor: colors.surface }]}>
            {rows.map((row, index) => (
              <View key={row.label} style={[s.row, index > 0 && { borderTopColor: colors.divider, borderTopWidth: 1 }]}>
                <Text style={[s.label, { color: colors.muted, fontSize: fontSize(13, largeText) }]}>{row.label}</Text>
                <Text style={[s.value, { color: colors.ink, fontSize: fontSize(14, largeText) }]}>{row.value}</Text>
                {row.hint ? <Text style={[s.hint, { color: colors.muted }]}>{row.hint}</Text> : null}
              </View>
            ))}
          </View>
          <Pressable accessibilityRole="button" disabled={refreshing} onPress={() => void refresh()} style={[s.refresh, { backgroundColor: colors.soft }]}>
            <Feather name="refresh-cw" size={16} color={colors.ink} />
            <Text style={[s.refreshText, { color: colors.ink }]}>{t('diagRefresh')}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ScreenMotion>
  );
}

const s = StyleSheet.create({
  container: { padding: 24, paddingBottom: 40, gap: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 24, fontWeight: '700', color: c.ink },
  card: { borderRadius: 18, paddingHorizontal: 16 },
  row: { paddingVertical: 12, gap: 2 },
  label: { fontSize: 13, fontWeight: '600', color: c.muted },
  value: { fontSize: 14, fontWeight: '600', color: c.ink },
  hint: { fontSize: 12, lineHeight: 17 },
  refresh: { minHeight: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  refreshText: { fontSize: 15, fontWeight: '600', color: c.ink },
});
