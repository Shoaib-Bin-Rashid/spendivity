import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { EMPTY_PROFILE, loadProfile, saveProfile, type UserProfile } from '@/domain/profile';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

export function ProfileCard() {
  const theme = useSpendlyTheme();
  const { user } = useSpendly();
  const owner = user?.id ?? null;

  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadProfile(owner).then((p) => {
      if (!cancelled) setProfile(p);
    });
    return () => {
      cancelled = true;
    };
  }, [owner]);

  const handleSave = async () => {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const saved = await saveProfile(owner, profile);
      setProfile(saved);
      setStatus('Profile saved on this device.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Check your username format.');
    } finally {
      setBusy(false);
    }
  };

  const initials = (profile.displayName || user?.email || 'S')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '800' }}>
            {profile.displayName || (user ? 'Your Profile' : 'Offline Guest')}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            {profile.username ? `@${profile.username} · ` : ''}
            {user ? 'Signed in (email stays private)' : 'Offline on this phone'}
          </Text>
        </View>
      </View>

      <TextInput
        value={profile.displayName}
        onChangeText={(displayName) => setProfile((p) => ({ ...p, displayName }))}
        placeholder="Display name"
        placeholderTextColor={theme.textMuted}
        style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
      />
      <TextInput
        value={profile.username}
        onChangeText={(username) => setProfile((p) => ({ ...p, username: username.replace(/\s/g, '').toLowerCase() }))}
        placeholder="username (a-z, 0-9, _)"
        autoCapitalize="none"
        placeholderTextColor={theme.textMuted}
        style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
      />
      <TextInput
        value={profile.bio}
        onChangeText={(bio) => setProfile((p) => ({ ...p, bio }))}
        placeholder="Short bio (optional)"
        placeholderTextColor={theme.textMuted}
        style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
      />
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void handleSave()}
        style={[styles.saveBtn, { backgroundColor: theme.accent, opacity: busy ? 0.6 : 1 }]}
      >
        <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 }}>Save Profile</Text>
      </Pressable>
      {status ? (
        <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{status}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  saveBtn: { borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
});
