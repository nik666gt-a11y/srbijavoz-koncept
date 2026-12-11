import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { useEffect, useState } from 'react';
import { useTracked } from '../src/store';
import '../src/i18n';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { ColorsProvider, darkColors, lightColors } from '../src/theme';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 2, retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000), staleTime: 30_000 } } });
const persister = createAsyncStoragePersister({ storage: AsyncStorage });

export default function Root() {
  const settings = useTracked((s) => s.settings);
  const scheme = useColorScheme();
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && scheme === 'dark');
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, SpaceGrotesk_500Medium, SpaceGrotesk_700Bold });
  useEffect(() => { const languages = { 'sr-Latn': 'sr-Latn', 'sr-Cyrl': 'sr-Cyrl', en: 'en', ru: 'ru' } as const; void import('../src/i18n').then(({ default: i18n }) => i18n.changeLanguage(languages[settings.language])); }, [settings.language]);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => { if (mounted) setReduceMotion(enabled); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  return (
    fontsLoaded ?
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 24 * 60 * 60 * 1000 }}>
      <ColorsProvider value={dark ? darkColors : lightColors}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, animation: reduceMotion === false ? 'fade_from_bottom' : 'none', animationDuration: 220 }} />
      </ColorsProvider>
    </PersistQueryClientProvider>
    : null
  );
}
