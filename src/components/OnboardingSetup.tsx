import {setupDays,endOfMonth} from '@/domain/periods';
import {EmailActions} from '@/components/EmailActions';
import {GuestImport} from './GuestImport';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { OAuthProvider } from '@/data/oauth';
const isAppleAuthEnabled = process.env.EXPO_PUBLIC_ENABLE_APPLE_AUTH === 'true';
import { usePreferences } from '@/components/Preferences';
import { addDaysToIsoDate, toLocalIsoDate, parseAmountToMinor } from '@/domain/money';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

const QUICK_DURATIONS = [7, 15, 30, 60] as const;
const CURRENCIES = ['BDT', 'USD', 'EUR', 'GBP'] as const;

type OnboardingStep = 'welcome' | 'setup' | 'sync' | 'returning_signin';

export function OnboardingSetup() {
  const theme = useSpendlyTheme();
  const { save: savePrefs } = usePreferences();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 680;
  const {
    wallets,
    createWallet,
    completeOnboarding,
    signInWithEmail,
    signUpWithEmail,
    signInWithOAuth,
    signOut,
    syncNow,
    syncState,
    lastSyncedAt,
    syncError,
    isCloudConfigured,
    user,
  } = useSpendly();

  const [step, setStep] = useState<OnboardingStep>(() =>
    wallets.length > 0 ? 'sync' : user ? 'returning_signin' : 'welcome'
  );
  const [walletName, setWalletName] = useState('Cash');
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>('BDT');
  const [balanceText, setBalanceText] = useState('');
  const today = toLocalIsoDate();

  const [durationText, setDurationText] = useState('30');
  const [byDate, setByDate] = useState(false);
  const previewDays = setupDays(today, durationText);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitRef = useRef(false);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  // Returning user who signed in and already has synced wallets -> jump straight to Calculator
  useEffect(() => {
    if (user && wallets.length > 0 && (step === 'returning_signin' || step === 'sync')) {
      void completeOnboarding();
    }
  }, [user, wallets.length, step, completeOnboarding]);

  const handleCreateInitialWallet = async () => {
    if (submitRef.current) return;
    setError(null);
    const amountMinor = balanceText.trim() ? parseAmountToMinor(balanceText) : 0;
    if (amountMinor === null) {
      setError('Enter a valid starting balance (e.g., 12000 or 12000.50).');
      return;
    }
    const days = setupDays(toLocalIsoDate(), durationText);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      setError(byDate ? 'Enter a valid YYYY-MM-DD within the next 365 days including today.' : 'Enter 1 to 365 days.');
      return;
    }

    submitRef.current = true;
    setSubmitting(true);
    try {
      await createWallet({
        name: walletName.trim() || 'Cash',
        kind: 'cash',
        currencyCode: currency,
        initialBalanceMinor: amountMinor,
        durationDays: days,
        isDefault: true,
      });
      savePrefs?.({ currency });
      if (user) {
        await completeOnboarding();
      } else {
        setStep('sync');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create wallet.');
    } finally {
      submitRef.current = false;
      setSubmitting(false);
    }
  };

  const handleOAuth = async (provider: OAuthProvider) => {
    if (submitRef.current) return;
    setAuthMessage(null);
    submitRef.current = true;
    setSubmitting(true);
    try {
      const errMsg = await signInWithOAuth(provider);
      if (errMsg) {
        setAuthMessage(errMsg);
      } else if (Platform.OS === 'web') {
        setAuthMessage('Redirecting to sign in...');
      }
    } catch (err) {
      setAuthMessage(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      submitRef.current = false;
      setSubmitting(false);
    }
  };

  const handleEmailAuth = async () => {
    if (submitRef.current) return;
    setAuthMessage(null);
    if (!email.trim() || password.length < 6) {
      setAuthMessage('Enter a valid email and password (min 6 characters).');
      return;
    }
    submitRef.current = true;
    setSubmitting(true);
    try {
      const errMsg =
        authMode === 'signin'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password);
      if (errMsg) {
        setAuthMessage(errMsg);
      } else if (authMode === 'signup') {
        setAuthMessage('Account created. Confirm your email if required, or continue offline.');
      }
    } finally {
      submitRef.current = false;
      setSubmitting(false);
    }
  };

  const renderAuthOptions = (isReturning: boolean) => (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, gap: 10 }]}>
      {!isCloudConfigured ? (
        <Text style={[styles.helperText, { color: theme.warning }]}>
          Cloud sign-in is unavailable in this build. Your local wallet works offline.
        </Text>
      ) : null}

      {isCloudConfigured&&<>
      <Pressable
        onPress={() => void handleOAuth('google')}
        disabled={submitting}
        style={[
          styles.oauthBtn,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.border, opacity: submitting ? 0.6 : 1 },
        ]}
      >
        <Ionicons name="logo-google" size={18} color={theme.textPrimary} />
        <Text style={[styles.oauthBtnText, { color: theme.textPrimary }]}>
          Continue with Google
        </Text>
      </Pressable>

      {isAppleAuthEnabled ? (
        <Pressable
          onPress={() => void handleOAuth('apple')}
          disabled={submitting}
          style={[
            styles.oauthBtn,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border, opacity: submitting ? 0.6 : 1 },
          ]}
        >
          <Ionicons name="logo-apple" size={19} color={theme.textPrimary} />
          <Text style={[styles.oauthBtnText, { color: theme.textPrimary }]}>
            Continue with Apple
          </Text>
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => setShowEmailForm((v) => !v)}
        style={styles.textLinkBtn}
      >
        <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '600' }}>
          {showEmailForm ? 'Hide Email Form' : 'Continue with Email'}
        </Text>
      </Pressable>

      {showEmailForm ? (
        <View style={{ gap: 10 }}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email address"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[
              styles.input,
              { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
            ]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password (min 6 chars)"
            placeholderTextColor={theme.textMuted}
            secureTextEntry
            style={[
              styles.input,
              { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
            ]}
          />
          <Pressable
            onPress={() => void handleEmailAuth()}
            disabled={submitting}
            style={[styles.primaryBtn, { marginTop: 2, backgroundColor: theme.accent, opacity: submitting ? 0.6 : 1 }]}
          >
            <Text style={styles.primaryBtnText}>
              {authMode === 'signin' ? 'Sign In with Email' : 'Create Account'}
            </Text>
          </Pressable>
          <EmailActions email={email}/>
          <Pressable
            onPress={() => setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
            style={styles.textLinkBtn}
          >
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>
              {authMode === 'signin' ? 'New here? Create account' : 'Have an account? Sign in'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      </>}
      {authMessage ? (
        <Text style={[styles.helperText, { color: theme.textSecondary }]}>{authMessage}</Text>
      ) : null}

      {!isReturning ? (
        <Pressable
          onPress={() => void completeOnboarding().catch(()=>setAuthMessage('Could not save. Check free space and retry.'))}
          style={[styles.offlineBtn, { borderColor: theme.border }]}
        >
          <Text style={[styles.offlineBtnText, { color: theme.textPrimary }]}>
            Continue Offline
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView
      style={[
        styles.safe,
        { backgroundColor: isWideWeb ? (theme.isDark ? '#000000' : '#F3F5F8') : theme.bg },
      ]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.container,
            isWideWeb && { alignItems: 'center', paddingVertical: 40 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={
              isWideWeb
                ? {
                    width: '100%',
                    maxWidth: 460,
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    borderWidth: 1,
                    borderRadius: 24,
                    padding: 28,
                    gap: 18,
                  }
                : { width: '100%', gap: 18 }
            }
          >
          {/* STEP 1: Minimal Welcome */}
          {step === 'welcome' ? (
            <View style={styles.welcomeWrap}>
              <View style={[styles.logoMark, { backgroundColor: theme.accent }]}>
                <Ionicons name="calculator" size={30} color="#FFFFFF" />
              </View>
              <Text style={[styles.welcomeBrand, { color: theme.accent }]}>SPENDIVITY</Text>
              <Text style={[styles.welcomeTitle, { color: theme.textPrimary }]}>
                Log every expense in 3 seconds.
              </Text>
              <Text style={[styles.welcomeSubtitle, { color: theme.textSecondary }]}>
                Calculator-speed tracking, automatic daily budget pacing, offline-first storage, and seamless multi-device sync.
              </Text>

              <View style={styles.welcomeActions}>
                <Pressable
                  onPress={() => setStep('setup')}
                  style={[styles.primaryBtn, { backgroundColor: theme.accent }]}
                >
                  <Text style={styles.primaryBtnText}>Get Started</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setAuthMessage(null);
                    setStep('returning_signin');
                  }}
                  style={styles.textLinkBtn}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 14, fontWeight: '600' }}>
                    Already have an account?{' '}
                    <Text style={{ color: theme.accent }}>Sign In</Text>
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* STEP 2: Setup-First Wallet Creation */}
          {step === 'setup' ? (
            <>
              {wallets.length === 0 ? (
                <Pressable onPress={() => setStep('welcome')} style={styles.backRow}>
                  <Ionicons name="arrow-back" size={18} color={theme.textSecondary} />
                  <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>Back</Text>
                </Pressable>
              ) : null}
              <View style={styles.brandBlock}>
                <Text style={[styles.stepTag, { color: theme.accent }]}>STEP 1 OF 2</Text>
                <Text style={[styles.title, { color: theme.textPrimary }]}>
                  Set your starting budget
                </Text>
                <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                  Spendivity divides your remaining balance by remaining days so you always see your safe daily pace.
                </Text>
              </View>

              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Wallet Name</Text>
                <TextInput
                  value={walletName}
                  onChangeText={setWalletName}
                  placeholder="Cash"
                  placeholderTextColor={theme.textMuted}
                  maxLength={60}
                  style={[
                    styles.input,
                    { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                  ]}
                />

                <Text style={[styles.label, { color: theme.textSecondary, marginTop: 14 }]}>
                  Currency
                </Text>
                <View style={styles.chipRow}>
                  {CURRENCIES.map((code) => {
                    const active = currency === code;
                    return (
                      <Pressable
                        key={code}
                        onPress={() => setCurrency(code)}
                        style={[
                          styles.chip,
                          {
                            flex: 1,
                            alignItems: 'center',
                            backgroundColor: active ? theme.accent : theme.surfaceElevated,
                            borderColor: active ? theme.accent : theme.border,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: active ? '#FFFFFF' : theme.textPrimary }]}>
                          {code}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.label, { color: theme.textSecondary, marginTop: 14 }]}>
                  Starting Balance ({currency})
                </Text>
                <TextInput
                  value={balanceText}
                  onChangeText={setBalanceText}
                  placeholder="e.g. 12000"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="decimal-pad"
                  style={[
                    styles.input,
                    styles.amountInput,
                    { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                  ]}
                />

                <Text style={[styles.label, { color: theme.textSecondary, marginTop: 14 }]}>
                  Budget period
                </Text>
                <View style={styles.chipRow}>
                  {QUICK_DURATIONS.map((d) => {
                    const active = durationText === String(d);
                    return (
                      <Pressable
                        key={d}
                        accessibilityRole="button" accessibilityState={{selected:active}}
                        onPress={() => {setByDate(false); setDurationText(String(d))}}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.accent : theme.surfaceElevated,
                            borderColor: active ? theme.accent : theme.border,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: active ? '#FFFFFF' : theme.textPrimary }]}>
                          {d}d
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable accessibilityRole="button" accessibilityLabel="Through month end"
                    onPress={() => {setByDate(true); setDurationText(endOfMonth(toLocalIsoDate()))}}
                    style={[styles.chip, {backgroundColor:theme.surfaceElevated,borderColor:theme.border}]}>
                    <Text style={[styles.chipText,{color:theme.textPrimary}]}>Month end</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => {
                    setDurationText(previewDays ? byDate ? String(previewDays) : addDaysToIsoDate(today,previewDays-1) : '');
                    setByDate(!byDate);
                  }} style={[styles.chip,{borderColor:theme.border}]}>
                    <Text style={[styles.chipText,{color:theme.textPrimary}]}>{byDate?'Use days':'End date'}</Text>
                  </Pressable>
                  <TextInput
                    accessibilityLabel={byDate?'Inclusive end date':'Number of days'}
                    value={durationText}
                    onChangeText={setDurationText}
                    keyboardType={byDate?'default':'number-pad'}
                    placeholder={byDate?'YYYY-MM-DD':'Days'}
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.daysInput,
                      { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                    ]}
                  />
                </View>

                <Text style={{color:theme.textSecondary}}>{previewDays ? 'Through ' + addDaysToIsoDate(today, previewDays - 1) + ' inclusive' : 'Choose 1 to 365 days'}</Text>
                {error ? <Text style={{color:theme.expense}}>{error}</Text> : null}
                <Pressable
                  onPress={() => void handleCreateInitialWallet()}
                  disabled={submitting}
                  style={[styles.primaryBtn, { backgroundColor: theme.accent, opacity: submitting ? 0.6 : 1 }]}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Continue</Text>
                  )}
                </Pressable>
              </View>
            </>
          ) : null}

          {/* STEP 3: Optional Cloud Sync */}
          {step === 'sync' ? (
            <>
              <View style={styles.brandBlock}>
                <Text style={[styles.stepTag, { color: theme.accent }]}>STEP 2 OF 2 · OPTIONAL</Text>
                <Text style={[styles.title, { color: theme.textPrimary }]}>
                  Sync across your devices?
                </Text>
                <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                  This wallet lives on this device only. Signing in opens a separate account. Sign out to return to your local wallet.
                </Text>
              </View>
              {renderAuthOptions(false)}
            </>
          ) : null}

          {/* RETURNING USER SIGN-IN */}
          {step === 'returning_signin' ? (
            <>
              <Pressable onPress={() => setStep('welcome')} style={styles.backRow}>
                <Ionicons name="arrow-back" size={18} color={theme.textSecondary} />
                <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>Back</Text>
              </Pressable>

              <View style={styles.brandBlock}>
                <Text style={[styles.title, { color: theme.textPrimary }]}>Welcome back</Text>
                <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                  Sign in to restore your synced Spendivity wallets and ledger on this device.
                </Text>
              </View>

              {user ? (
                <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, gap: 10 }]}>
                  <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
                    Signed in as {user.email}
                  </Text>
                  {syncState === 'syncing' || (lastSyncedAt === null && !syncError) ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                      <ActivityIndicator size="small" color={theme.accent} />
                      <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                        Pulling your cloud wallets...
                      </Text>
                    </View>
                  ) : (
                    <>
                      <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                        {syncError
                          ? `Sync error: ${syncError}`
                          : 'No cloud wallets found on this account yet.'}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 10 }}>
                        <Pressable
                          disabled={Boolean(syncError)}
                          onPress={() => setStep('setup')}
                          style={[styles.primaryBtn, { flex: 1, marginTop: 0, backgroundColor: theme.accent }]}
                        >
                          <Text style={styles.primaryBtnText}>Create Wallet</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void syncNow()}
                          style={[styles.offlineBtn, { flex: 1, marginTop: 0, borderColor: theme.border }]}
                        >
                          <Text style={[styles.offlineBtnText, { color: theme.textPrimary }]}>Retry</Text>
                        </Pressable>
                      </View>
                    </>
                  )}
                  {!syncError&&lastSyncedAt&&<GuestImport/>}
                  <Pressable onPress={() => void signOut().catch(()=>setAuthMessage('Could not sign out. Retry.'))} style={styles.textLinkBtn}>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>Sign Out</Text>
                  </Pressable>
                </View>
              ) : (
                renderAuthOptions(true)
              )}
            </>
          ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  container: { flexGrow: 1, padding: 20, paddingTop: 28, gap: 18, justifyContent: 'center' },
  welcomeWrap: { gap: 14, paddingVertical: 20 },
  logoMark: {
    width: 58,
    height: 58,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  welcomeBrand: { fontSize: 13, fontWeight: '800', letterSpacing: 1.8 },
  welcomeTitle: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8, lineHeight: 38 },
  welcomeSubtitle: { fontSize: 15, lineHeight: 22 },
  welcomeActions: { marginTop: 14, gap: 12 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandBlock: { gap: 6 },
  stepTag: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 14, lineHeight: 20 },
  card: { borderRadius: 18, padding: 18, borderWidth: 1 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  amountInput: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: {
    minHeight: 48, justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '700' },
  daysInput: {
    minWidth: 132, minHeight: 48,
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorText: { marginTop: 12, fontSize: 13, fontWeight: '600' },
  primaryBtn: {
    marginTop: 18,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  oauthBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
  },
  oauthBtnText: { fontSize: 15, fontWeight: '700' },
  offlineBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  offlineBtnText: { fontSize: 15, fontWeight: '700' },
  textLinkBtn: { alignItems: 'center', paddingVertical: 8 },
  helperText: { fontSize: 13, lineHeight: 18 },
});
