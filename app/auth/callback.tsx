import { Redirect } from 'expo-router';
import React from 'react';

/**
 * Handles spendly://auth/callback deep-link redirects on Android/iOS
 * so Expo Router never renders an Unmatched Route screen after OAuth.
 */
export default function OAuthCallbackScreen() {
  return <Redirect href="/(tabs)" />;
}
