import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DEVELOPER_ABOUT } from '@/domain/profile';
import { useSpendlyTheme } from '@/theme/tokens';

export default function AboutScreen() {
  const theme = useSpendlyTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.keyBg }]}
        >
          <Ionicons name="chevron-back" size={18} color={theme.textPrimary} />
          <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13 }}>Back</Text>
        </Pressable>
        <Text style={{ color: theme.textPrimary, fontSize: 17, fontWeight: '800' }}>About Spendivity</Text>
        <View style={{ width: 64 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={{ color: theme.accent, fontSize: 22, fontWeight: '800' }}>Spendivity</Text>
          <Text style={{ color: theme.textSecondary, fontSize: 14, lineHeight: 21 }}>
            {DEVELOPER_ABOUT.summary}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            Version 2.0.0-dev · Offline-First Personal &amp; Groups Ledger
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>DEVELOPER</Text>
          <Text style={{ color: theme.textPrimary, fontSize: 17, fontWeight: '800' }}>
            {DEVELOPER_ABOUT.name}
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 13.5 }}>
            {DEVELOPER_ABOUT.tagline}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void Linking.openURL(DEVELOPER_ABOUT.githubUrl)}
            style={[styles.linkRow, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
          >
            <Ionicons name="logo-github" size={18} color={theme.textPrimary} />
            <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13.5, flex: 1 }}>
              GitHub · Shoaib-Bin-Rashid
            </Text>
            <Ionicons name="open-outline" size={16} color={theme.textMuted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/privacy')}
            style={[styles.linkRow, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
          >
            <Ionicons name="shield-checkmark-outline" size={18} color={theme.accent} />
            <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13.5, flex: 1 }}>
              Privacy Policy &amp; Data Deletion
            </Text>
            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
          </Pressable>
        </View>

        {DEVELOPER_ABOUT.buyMeATeaUrl ? (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>SUPPORT SPENDIVITY</Text>
            <Text style={{ color: theme.textSecondary, fontSize: 13.5 }}>
              {DEVELOPER_ABOUT.supportNote}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void Linking.openURL(DEVELOPER_ABOUT.buyMeATeaUrl)}
              style={[styles.ctaBtn, { backgroundColor: theme.accent }]}
            >
              <Ionicons name="cafe-outline" size={18} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>Buy Me a Tea</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999 },
  card: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12 },
  ctaBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 12 },
});
