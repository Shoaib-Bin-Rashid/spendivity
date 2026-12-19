import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { getSupabaseClient } from './supabase';

WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = 'google' | 'apple';

/**
 * Signs in with Google or Apple via Supabase OAuth using expo-web-browser.
 * Works across Android, iOS, iPadOS, and Web from one shared flow.
 * Returns null on success or a user-facing error message.
 */
export async function signInWithSupabaseOAuth(
  provider: OAuthProvider
): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return 'Supabase is not configured yet. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env.';
  }

  if (Platform.OS === 'web') {
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback`
        : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo },
    });
    return error ? error.message : null;
  }

  const redirectTo = Linking.createURL('auth/callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data.url) {
    return error?.message ?? `Could not start ${provider} sign-in.`;
  }

  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type === 'cancel' || res.type === 'dismiss') {
    return 'Sign-in cancelled.';
  }
  if (res.type !== 'success' || !res.url) {
    return `Could not complete ${provider} sign-in.`;
  }

  // The Supabase client uses PKCE. Only exchange one query code on our callback.
  const target = res.url.split(/[?#]/, 1)[0];
  if (target !== redirectTo) return 'Unexpected sign-in destination.';
  const callback = new URL(res.url);
  const params = callback.searchParams;
  if (params.has('error') || params.has('error_description')) {
    return 'Sign-in was not completed. Please try again.';
  }
  const codes = params.getAll('code');
  if (codes.length !== 1 || !codes[0] || callback.hash.length > 1) {
    return 'Expected one sign-in code. Check the Supabase redirect settings.';
  }
  const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(codes[0]);
  return exchangeErr ? exchangeErr.message : null;
}
