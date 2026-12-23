import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSpendlyTheme } from '../src/theme/tokens';

const SECTIONS = [
  {
    title: '1. Offline-First & Zero Ads',
    body: 'Spendivity works completely offline by default with zero advertisements, zero ad trackers, and zero data selling. Your financial records belong strictly to you.',
  },
  {
    title: '2. Local Guest Storage',
    body: 'In Guest Mode, all wallets, transactions, budgets, goals, recurring rules, and lend/borrow entries stay exclusively on this device in local SQLite storage and never leave your phone.',
  },
  {
    title: '3. Optional Cloud Sync',
    body: 'If you sign in with Google or Email/Password, Spendivity stores your account email and synced ledger records in Supabase over encrypted HTTPS/TLS. Every row is protected by PostgreSQL Row Level Security (RLS) so only your account can read or modify your data.',
  },
  {
    title: '4. Biometrics & Device Privacy',
    body: 'Fingerprint and Face ID unlock are handled solely by your operating system. Spendivity never reads, stores, or transmits biometric data, SMS messages, contacts, call logs, or GPS location.',
  },
  {
    title: '5. Export & Permanent Deletion',
    body: 'You can export all your records as CSV or JSON anytime from Export data. You can permanently delete your cloud account and synced cloud records anytime from Account & Sync -> Delete cloud account (verified with an email code and typing DELETE). Local offline copies stay on your device until you clear app data or uninstall Spendivity.',
  },
  {
    title: '6. Contact',
    body: 'Privacy or account deletion questions: shoaibbinrashid11@gmail.com',
  },
] as const;

export default function PrivacyScreen() {
  const theme = useSpendlyTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
        </Pressable>
        <Text style={[styles.heading, { color: theme.textPrimary }]}>Privacy Policy</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.meta, { color: theme.textMuted }]}>
          Spendivity · Effective December 20, 2026
        </Text>
        {SECTIONS.map((item) => (
          <View
            key={item.title}
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Text style={[styles.title, { color: theme.textPrimary }]}>{item.title}</Text>
            <Text style={[styles.body, { color: theme.textSecondary }]}>{item.body}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, maxWidth: 780, width: '100%', alignSelf: 'center' },
  backBtn: { width: 44, height: 44, justifyContent: 'center' },
  heading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  content: { padding: 16, gap: 12, paddingBottom: 40, maxWidth: 780, width: '100%', alignSelf: 'center' },
  meta: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 6 },
  title: { fontSize: 15, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 21 },
});
