import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { c, fontSize, useColors } from '../../src/theme';
import { Language, useTracked } from '../../src/store';
import { ScreenMotion } from '../../src/motion';
import { hasServer } from '../../src/api';
import { ensureNotificationPermission } from '../../src/notify';
import { stationById, stationName } from '../../src/data';
import { InfoButton, InfoSheet, OfflineBanner, type InfoRow } from '../../src/ui';
import Constants from 'expo-constants';

const languages: Array<{ id: Language; label: string }> = [
  { id: 'sr-Latn', label: 'Srpski (latinica)' },
  { id: 'sr-Cyrl', label: 'Српски (ћирилица)' },
  { id: 'en', label: 'English' },
  { id: 'ru', label: 'Русский' },
];
export default function SettingsScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const settings = useTracked((s) => s.settings);
  const feed = useTracked((s) => s.feed);
  const setSettings = useTracked((s) => s.setSettings);
  const clearRecent = useTracked((s) => s.clearRecent);
  const clearData = useTracked((s) => s.clearData);
  const colors = useColors();
  const myRoute = useTracked((s) => s.myRoute) ?? { from: 'knezevac', to: 'vukovspomenik', departureTime: '08:00', warnMinutes: 10, walkMinutes: 5, enabled: false };
  const setMyRoute = useTracked((s) => s.setMyRoute);
  const [infoOpen, setInfoOpen] = useState(false);
  const infoRows: InfoRow[] = [
    { text: !hasServer() ? t('serverUnavailable') : feed.available ? t('liveConfigured') : t('liveFeedUnavailable'), tone: hasServer() && feed.available ? 'success' : 'warning' },
    { text: t('devBuildNote'), tone: 'muted' },
    { text: t('disclaimer'), tone: 'muted' },
    { text: t('illustrative'), tone: 'muted' },
  ];
  return (
    <ScreenMotion>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <OfflineBanner />
        <ScrollView contentContainerStyle={{ padding: 24, gap: 14 }}>
          <View style={s.head}>
            <Text style={[s.h1, { color: colors.ink, fontSize: fontSize(32, settings.largeText) }]}>{t('settings')}</Text>
            <InfoButton onPress={() => setInfoOpen(true)} label={t('infoTitle')} />
          </View>
          <InfoSheet visible={infoOpen} onClose={() => setInfoOpen(false)} rows={infoRows} />
          <Text style={[s.label, { color: colors.muted }]}>{t('language')}</Text>
          {languages.map((lang) => (
            <Pressable
              key={lang.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: settings.language === lang.id }}
              onPress={() => setSettings({ language: lang.id })}
              style={[s.row, { backgroundColor: colors.surface }]}
            >
              <Text style={[s.text, { color: colors.ink, fontSize: fontSize(15, settings.largeText) }]}>{lang.label}</Text>
              <Text style={[s.text, { color: colors.ink }]}>{settings.language === lang.id ? '✓' : ''}</Text>
            </Pressable>
          ))}
          <Text style={[s.label, { color: colors.muted }]}>{t('theme')}</Text>
          <View style={s.choices}>
            {(['light', 'dark', 'system'] as const).map((theme) => (
              <Pressable
                key={theme}
                accessibilityRole="radio"
                accessibilityState={{ checked: settings.theme === theme }}
                onPress={() => setSettings({ theme })}
                style={[s.chip, { backgroundColor: settings.theme === theme ? colors.ink : colors.surface }]}
              >
                <Text style={[s.text, { color: settings.theme === theme ? colors.bg : colors.ink }]}>{t(theme)}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: settings.largeText }}
            onPress={() => setSettings({ largeText: !settings.largeText })}
            style={[s.row, { backgroundColor: colors.surface }]}
          >
            <Text style={[s.text, { color: colors.ink }]}>{t('largeText')}</Text>
            <Text style={[s.text, { color: colors.ink }]}>{settings.largeText ? '✓' : '○'}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: settings.notifications }}
            onPress={async () => {
              if (settings.notifications) setSettings({ notifications: false });
              else setSettings({ notifications: await ensureNotificationPermission() });
            }}
            style={[s.row, { backgroundColor: colors.surface }]}
          >
            <Text style={[s.text, { color: colors.ink }]}>{t('notifications')}</Text>
            <Text style={[s.text, { color: colors.ink }]}>{settings.notifications ? '✓' : '○'}</Text>
          </Pressable>
          <Text style={[s.label, { color: colors.muted }]}>{t('myRoute')}</Text>
          <View style={[s.routePanel, { backgroundColor: colors.surface }]}>
            <Text style={[s.routeTitle, { color: colors.ink }]}>
              {stationName(stationById(myRoute.from), i18n.language)} → {stationName(stationById(myRoute.to), i18n.language)}
            </Text>
            <Text style={[s.small, { color: colors.muted }]}>{t('myRouteHelp')}</Text>
            <View style={s.timeRow}>
              <Text style={[s.small, { color: colors.ink }]}>{t('departureTime')}</Text>
              <TextInput
                accessibilityLabel={t('departureTime')}
                keyboardType="numbers-and-punctuation"
                value={myRoute.departureTime}
                onChangeText={(departureTime) => setMyRoute({ ...myRoute, departureTime: departureTime.slice(0, 5) })}
                placeholder="08:00"
                placeholderTextColor={colors.muted}
                style={[s.timeInput, { color: colors.ink, backgroundColor: colors.bg }]}
              />
            </View>
            <Text style={[s.small, { color: colors.muted }]}>{t('warnMinutes')}</Text>
            <View style={s.choices}>
              {[5, 10, 15, 20].map((minutes) => (
                <Pressable
                  key={minutes}
                  accessibilityRole="button"
                  accessibilityState={{ selected: myRoute.warnMinutes === minutes }}
                  onPress={() => setMyRoute({ ...myRoute, warnMinutes: minutes })}
                  style={[s.miniChip, { backgroundColor: myRoute.warnMinutes === minutes ? colors.ink : colors.bg }]}
                >
                  <Text style={{ color: myRoute.warnMinutes === minutes ? colors.bg : colors.ink, fontWeight: '600' }}>{minutes}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[s.small, { color: colors.muted }]}>{t('walkMinutes')}</Text>
            <View style={s.choices}>
              {[5, 10, 15].map((minutes) => (
                <Pressable
                  key={minutes}
                  accessibilityRole="button"
                  accessibilityState={{ selected: myRoute.walkMinutes === minutes }}
                  onPress={() => setMyRoute({ ...myRoute, walkMinutes: minutes })}
                  style={[s.miniChip, { backgroundColor: myRoute.walkMinutes === minutes ? colors.ink : colors.bg }]}
                >
                  <Text style={{ color: myRoute.walkMinutes === minutes ? colors.bg : colors.ink, fontWeight: '600' }}>{minutes}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: myRoute.enabled }}
              onPress={() => setMyRoute({ ...myRoute, enabled: !myRoute.enabled })}
              style={[s.row, { backgroundColor: colors.soft, marginTop: 4 }]}
            >
              <Text style={[s.text, { color: colors.ink }]}>{t('enableMyRoute')}</Text>
              <Text style={[s.text, { color: colors.ink }]}>{myRoute.enabled ? '✓' : '○'}</Text>
            </Pressable>
            <Text style={[s.small, { color: colors.muted }]}>{t('quietHoursHelp')}</Text>
          </View>
          <Text style={[s.label, { color: colors.muted }]}>{t('quietHours')}</Text>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: settings.quietHours.enabled }}
            onPress={() => setSettings({ quietHours: { ...settings.quietHours, enabled: !settings.quietHours.enabled } })}
            style={[s.row, { backgroundColor: colors.surface }]}
          >
            <Text style={[s.text, { color: colors.ink }]}>{t('quietHoursOn')}</Text>
            <Text style={[s.text, { color: colors.ink }]}>{settings.quietHours.enabled ? '✓' : '○'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={clearRecent} style={[s.row, { backgroundColor: colors.surface }]}>
            <Text style={[s.text, { color: colors.ink }]}>{t('clearSearch')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={clearData} style={[s.row, { backgroundColor: colors.surface }]}>
            <Text style={[s.text, { color: colors.ink }]}>{t('clearData')}</Text>
          </Pressable>
          <Text style={[s.label, { color: colors.muted }]}>{t('about')}</Text>
          <Text style={[s.text, { color: colors.ink }]}>SrbijaVoz koncept · {Constants.expoConfig?.version ?? ''}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/diagnostics')} style={[s.row, { backgroundColor: colors.surface }]}>
            <Text style={[s.text, { color: colors.ink }]}>{t('diagnostics')}</Text>
            <Feather name="chevron-right" size={20} color={colors.ink} />
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.srbijavoz.rs')}>
            <Text style={[s.link, { color: colors.ink }]}>{t('officialLink')}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ScreenMotion>
  );
}
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  h1: { flex: 1, fontSize: 32, fontWeight: '700', color: c.ink },
  label: { color: c.muted, fontSize: 13, fontWeight: '600', marginTop: 10 },
  row: { minHeight: 50, backgroundColor: c.surface, borderRadius: 14, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  text: { color: c.ink, fontSize: 15 },
  choices: { flexDirection: 'row', gap: 8 },
  chip: { backgroundColor: c.surface, borderRadius: 16, padding: 12, flex: 1, alignItems: 'center' },
  miniChip: { minWidth: 48, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  routePanel: { borderRadius: 18, padding: 16, gap: 9 },
  routeTitle: { fontSize: 18, fontWeight: '700' },
  small: { fontSize: 12, lineHeight: 17 },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timeInput: { width: 92, height: 42, borderRadius: 12, paddingHorizontal: 12, textAlign: 'center', fontWeight: '700' },
  selected: { backgroundColor: c.soft },
  link: { color: c.ink, textDecorationLine: 'underline', paddingVertical: 8 },
});
