import { Redirect, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { getSupabaseClient } from '../../src/data/supabase';
import { useSpendlyTheme } from '../../src/theme/tokens';

/**
 * Handles spendly://auth/callback (native) and /auth/callback (web) OAuth redirects
 * so Expo Router completes PKCE exchange cleanly and surfaces any OAuth error instead of hiding it.
 */
export default function OAuthCallbackScreen() {
  const theme = useSpendlyTheme();
  const [ready, setReady] = useState(Platform.OS !== 'web');
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let cancelled = false;

    const search = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlError = search?.get('error_description') || search?.get('error');
    if (urlError) {
      setAuthError(urlError);
      setReady(true);
      return;
    }

    const supabase = getSupabaseClient();
    (supabase ? supabase.auth.getSession() : Promise.resolve({ error: null }))
      .then((res) => {
        if (!cancelled && res && 'error' in res && res.error) {
          setAuthError(res.error.message);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAuthError(err instanceof Error ? err.message : 'Sign-in could not be completed.');
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) return null;
  if (authError) {
    return (
      <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>Sign-in not completed</Text>
          <Text style={[styles.msg, { color: theme.textSecondary }]}>{authError}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/(tabs)')}
            style={[styles.btn, { backgroundColor: theme.accent }]}
          >
            <Text style={styles.btnText}>Return to Spendivity</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 420, borderRadius: 20, borderWidth: 1, padding: 24, gap: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  msg: { fontSize: 14, lineHeight: 20 },
  btn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
