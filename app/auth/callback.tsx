import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { getSupabaseClient } from '../../src/data/supabase';

/**
 * Handles spendly://auth/callback (native) and /auth/callback (web) OAuth redirects
 * so Expo Router completes PKCE exchange cleanly and never renders an Unmatched Route screen.
 */
export default function OAuthCallbackScreen() {
  const [ready, setReady] = useState(Platform.OS !== 'web');

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let cancelled = false;
    const supabase = getSupabaseClient();
    (supabase ? supabase.auth.getSession() : Promise.resolve())
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) return null;
  return <Redirect href="/(tabs)" />;
}
