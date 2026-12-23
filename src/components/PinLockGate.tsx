import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePreferences } from '@/components/Preferences';
import {
  clearPinLockout,
  clearStoredPin,
  hasStoredPin,
  readPinLockout,
  savePinLockout,
  verifyStoredPin,
} from '@/data/pinStorage';
import { getSupabaseClient } from '@/data/supabase';
import {
  getRemainingLockoutSeconds,
  INITIAL_LOCKOUT_STATE,
  PIN_LENGTH,
  recordFailedPinAttempt,
  setPinLockActive,
  type PinLockoutState,
} from '@/domain/pinLock';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

const DIGITS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['BIO', '0', 'DEL'],
] as const;

export function PinLockGate({ children }: { children: React.ReactNode }) {
  const theme = useSpendlyTheme();
  const { user, isCloudConfigured } = useSpendly();
  const {
    value: { biometricUnlock, keyHaptics, haptics },
    save: savePrefs,
  } = usePreferences();
  const [showForgot, setShowForgot] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpStatus, setOtpStatus] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [locked, setLocked] = useState(false);
  const [isActive, setIsActive] = useState(() => AppState.currentState === 'active');
  const [inactiveCover, setInactiveCover] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lockout, setLockout] = useState<PinLockoutState>(INITIAL_LOCKOUT_STATE);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [bioReady, setBioReady] = useState(false);
  const [bioTriggerCount, setBioTriggerCount] = useState(0);

  const [retry, refresh] = useState(0);
  const [unavailable, fail] = useState(false);
  const verifying = useRef(false);
  const bioPrompting = useRef(false);
  const bioReqId = useRef(0);
  const autoPromptedForLockRef = useRef(false);
  const generation = useRef(0);

  // Trap Android hardware Back button while locked so underlying Stack cannot navigate
  useEffect(() => {
    if (!locked || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [locked]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setBioReady(false);
      return;
    }
    let alive = true;
    void Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ])
      .then(([hw, enrolled]) => {
        if (alive) setBioReady(Boolean(hw && enrolled));
      })
      .catch(() => {
        if (alive) setBioReady(false);
      });
    return () => {
      alive = false;
    };
  }, [locked, biometricUnlock, isActive]);

  useEffect(() => {
    let mounted = true;
    function check(initialBoot: boolean) {
      const current = ++generation.current;
      if (initialBoot) setChecked(false);
      fail(false);
      setPin('');
      setError(null);
      autoPromptedForLockRef.current = false;
      void Promise.all([hasStoredPin(), readPinLockout()])
        .then(([enabled, persistedLockout]) => {
          if (mounted && current === generation.current) {
            setLockout(persistedLockout);
            setNowMs(Date.now());
            setLocked(enabled);
            setInactiveCover(false);
            setChecked(true);
          }
        })
        .catch(() => {
          if (mounted && current === generation.current) fail(true);
        });
    }
    check(true);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        setIsActive(false);
        setInactiveCover(true);
        bioReqId.current += 1;
        bioPrompting.current = false;
        if (Platform.OS !== 'web') {
          void LocalAuthentication.cancelAuthenticate().catch(() => undefined);
        }
        check(false);
        return;
      }
      // Ignore transient inactive/active AppState churn while native BiometricPrompt is open
      if (bioPrompting.current) {
        if (state === 'active') setIsActive(true);
        return;
      }
      if (state === 'inactive') {
        setIsActive(false);
        setInactiveCover(true);
      } else if (state === 'active') {
        setIsActive(true);
        setInactiveCover(false);
        autoPromptedForLockRef.current = false;
        setBioTriggerCount((c) => c + 1);
      }
    });
    return () => {
      mounted = false;
      generation.current++;
      sub.remove();
    };
  }, [retry]);

  const remainingLockSec = getRemainingLockoutSeconds(lockout, nowMs);

  useEffect(() => {
    if (remainingLockSec <= 0) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [remainingLockSec]);

  const promptBiometric = useCallback(
    async (manual: boolean) => {
      if (Platform.OS === 'web' || !biometricUnlock) return;
      if (getRemainingLockoutSeconds(lockout, Date.now()) > 0) return;
      if (!manual && (bioPrompting.current || AppState.currentState !== 'active')) return;

      // On manual tap, invalidate any prior biometric request and cancel native prompt
      const reqId = ++bioReqId.current;
      if (manual && bioPrompting.current) {
        await LocalAuthentication.cancelAuthenticate().catch(() => undefined);
        await new Promise((r) => setTimeout(r, 120));
        if (reqId !== bioReqId.current) return;
        bioPrompting.current = false;
      }

      bioPrompting.current = true;
      setError(null);
      const authOptions: LocalAuthentication.LocalAuthenticationOptions = {
        promptMessage: 'Unlock Spendivity',
        promptSubtitle: 'Touch the fingerprint sensor',
        cancelLabel: 'Use PIN',
        fallbackLabel: 'Use PIN',
        biometricsSecurityLevel: 'weak',
        disableDeviceFallback: true,
        requireConfirmation: false,
      };
      try {
        let res = await LocalAuthentication.authenticateAsync(authOptions);
        // Recover automatically only for the latest foreground request if native flag was stale
        if (
          reqId === bioReqId.current &&
          !res.success &&
          res.error === 'app_cancel' &&
          AppState.currentState === 'active'
        ) {
          await LocalAuthentication.cancelAuthenticate().catch(() => undefined);
          await new Promise((r) => setTimeout(r, 160));
          if (reqId !== bioReqId.current || AppState.currentState !== 'active') return;
          res = await LocalAuthentication.authenticateAsync(authOptions);
        }
        if (reqId !== bioReqId.current) return;
        if (res.success) {
          await clearPinLockout();
          setLockout(INITIAL_LOCKOUT_STATE);
          setPin('');
          setError(null);
          setLocked(false);
        } else if (res.error && res.error !== 'user_cancel' && res.error !== 'system_cancel') {
          setError('Touch fingerprint again or enter 4-digit PIN');
        }
      } catch {
        if (reqId === bioReqId.current) {
          setError('Touch fingerprint again or enter 4-digit PIN');
        }
      } finally {
        if (reqId === bioReqId.current) {
          bioPrompting.current = false;
        }
      }
    },
    [biometricUnlock, lockout]
  );

  // Auto-prompt ONLY when app is foreground active (never while screen is off/background!)
  useEffect(() => {
    if (
      !checked ||
      !locked ||
      !isActive ||
      !biometricUnlock ||
      !bioReady ||
      remainingLockSec > 0 ||
      autoPromptedForLockRef.current
    ) {
      return;
    }
    autoPromptedForLockRef.current = true;
    const timer = setTimeout(() => {
      if (AppState.currentState === 'active') {
        void promptBiometric(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [checked, locked, isActive, biometricUnlock, bioReady, remainingLockSec, bioTriggerCount, promptBiometric]);

  const handleSendRecoveryCode = async () => {
    const email = user?.email?.trim();
    const supabase = getSupabaseClient();
    if (!email || !supabase || otpBusy) return;
    setOtpBusy(true);
    setOtpStatus(null);
    try {
      const { error: sendErr } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (sendErr) throw sendErr;
      setOtpSent(true);
      setOtpStatus(`6-digit code sent to ${email}. Check your inbox.`);
    } catch {
      setOtpStatus('Could not send code. Check internet connection and retry.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyRecoveryCode = async () => {
    const email = user?.email?.trim();
    const token = otpCode.trim();
    const supabase = getSupabaseClient();
    if (!email || !supabase || otpBusy) return;
    if (!/^\d{6,8}$/.test(token)) {
      setOtpStatus('Enter the 6-digit numeric code from your email.');
      return;
    }
    setOtpBusy(true);
    setOtpStatus(null);
    try {
      const { data: verifyData, error: verifyErr } = await supabase.auth.verifyOtp({
        email,
        token,
        type: 'email',
      });
      if (verifyErr) throw verifyErr;
      if (verifyData?.user?.id && verifyData.user.id !== user?.id) {
        throw new Error('Verified account mismatch.');
      }
      await clearStoredPin();
      await clearPinLockout();
      savePrefs({ biometricUnlock: false });
      setLockout(INITIAL_LOCKOUT_STATE);
      setPin('');
      setError(null);
      setShowForgot(false);
      setOtpCode('');
      setOtpSent(false);
      setLocked(false);
    } catch {
      setOtpStatus('Invalid or expired code. Request a new code and retry.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleDigit = async (key: string) => {
    if (key === 'BIO') {
      await promptBiometric(true);
      return;
    }
    if (verifying.current) return;
    const currentNow = Date.now();
    setNowMs(currentNow);
    if (getRemainingLockoutSeconds(lockout, currentNow) > 0) return;

    if (keyHaptics && Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    }

    if (key === 'DEL') {
      setPin((prev) => prev.slice(0, -1));
      setError(null);
      return;
    }

    if (!key || pin.length >= PIN_LENGTH) return;
    const next = `${pin}${key}`;
    setPin(next);
    setError(null);

    if (next.length === PIN_LENGTH) {
      const current = generation.current;
      verifying.current = true;
      let ok = false;
      try {
        ok = await verifyStoredPin(next);
      } catch {
        fail(true);
        return;
      } finally {
        verifying.current = false;
      }
      if (generation.current !== current) return;
      if (ok) {
        await clearPinLockout();
        setLockout(INITIAL_LOCKOUT_STATE);
        setPin('');
        setLocked(false);
      } else {
        if (haptics && Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
        }
        const nextLockout = recordFailedPinAttempt(lockout, Date.now());
        await savePinLockout(nextLockout);
        setLockout(nextLockout);
        setNowMs(Date.now());
        setPin('');
        setError('Incorrect PIN');
      }
    }
  };

  if (unavailable) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', padding: 24 }}>
        <Text style={{ color: theme.textPrimary }}>
          Lock settings are unavailable. Unlock your device or allow local storage.
        </Text>
        <Pressable accessibilityRole="button" onPress={() => refresh((v) => v + 1)} style={{ padding: 16 }}>
          <Text style={{ color: theme.textPrimary }}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (!checked) {
    return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  }

  const showBioKey = Platform.OS !== 'web' && bioReady && biometricUnlock;
  setPinLockActive(locked || inactiveCover);

  return (
    <View style={{ flex: 1 }}>
      {children}

      {inactiveCover && !locked ? (
        <View
          aria-modal={true}
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.bg, zIndex: 9998, justifyContent: 'center', alignItems: 'center' },
          ]}
        >
          <Ionicons name="shield-checkmark-outline" size={40} color={theme.accent} />
        </View>
      ) : null}

      {locked ? (
        <SafeAreaView
          accessibilityViewIsModal
          aria-modal={true}
          style={[
            StyleSheet.absoluteFill,
            styles.safe,
            { backgroundColor: theme.bg, zIndex: 9999 },
          ]}
        >
          <View style={styles.container}>
            <View style={styles.header}>
              <Ionicons name="lock-closed-outline" size={30} color={theme.accent} />
              <Text style={[styles.title, { color: theme.textPrimary }]}>Unlock Spendivity</Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {remainingLockSec > 0
                  ? `Too many attempts. Try again in ${remainingLockSec}s`
                  : error ?? (showBioKey ? 'Use fingerprint or enter 4-digit PIN' : 'Enter your 4-digit PIN')}
              </Text>
            </View>

            {showForgot ? (
              <View
                style={{
                  width: '100%',
                  maxWidth: 320,
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  borderWidth: 1,
                  borderRadius: 20,
                  padding: 18,
                  gap: 12,
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '700' }}>
                  Reset Forgotten PIN
                </Text>
                {user?.email && isCloudConfigured ? (
                  <>
                    <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                      Verify your cloud account ({user.email}) with a one-time email code to remove the forgotten local PIN.
                    </Text>
                    <Pressable
                      disabled={otpBusy}
                      onPress={() => void handleSendRecoveryCode()}
                      style={{
                        backgroundColor: theme.surfaceElevated,
                        borderColor: theme.border,
                        borderWidth: 1,
                        borderRadius: 12,
                        paddingVertical: 12,
                        alignItems: 'center',
                        opacity: otpBusy ? 0.6 : 1,
                      }}
                    >
                      <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 13.5 }}>
                        {otpSent ? 'Resend verification code' : 'Send code to email'}
                      </Text>
                    </Pressable>
                    {otpSent ? (
                      <>
                        <TextInput
                          value={otpCode}
                          onChangeText={setOtpCode}
                          keyboardType="number-pad"
                          maxLength={8}
                          placeholder="Enter email code"
                          placeholderTextColor={theme.textMuted}
                          style={{
                            backgroundColor: theme.surfaceElevated,
                            color: theme.textPrimary,
                            borderColor: theme.border,
                            borderWidth: 1,
                            borderRadius: 12,
                            paddingHorizontal: 12,
                            paddingVertical: 11,
                            fontSize: 16,
                            fontWeight: '700',
                            textAlign: 'center',
                          }}
                        />
                        <Pressable
                          disabled={otpBusy}
                          onPress={() => void handleVerifyRecoveryCode()}
                          style={{
                            backgroundColor: theme.accent,
                            borderRadius: 12,
                            paddingVertical: 12,
                            alignItems: 'center',
                            opacity: otpBusy ? 0.6 : 1,
                          }}
                        >
                          <Text style={{ color: theme.onAccent, fontWeight: '700', fontSize: 14 }}>
                            {otpBusy ? 'Verifying…' : 'Verify & Reset PIN'}
                          </Text>
                        </Pressable>
                      </>
                    ) : null}
                  </>
                ) : (
                  <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                    Email PIN recovery is available when signed into a cloud account. For offline guest mode, your PIN is stored locally on this device only.
                  </Text>
                )}
                {otpStatus ? (
                  <Text style={{ color: theme.textSecondary, fontSize: 12.5 }}>{otpStatus}</Text>
                ) : null}
                <Pressable
                  onPress={() => {
                    setShowForgot(false);
                    setOtpStatus(null);
                  }}
                  style={{ alignItems: 'center', paddingVertical: 8 }}
                >
                  <Text style={{ color: theme.textMuted, fontWeight: '700', fontSize: 13 }}>
                    Back to PIN
                  </Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.dotsRow}>
                  {Array.from({ length: PIN_LENGTH }).map((_, idx) => {
                    const filled = idx < pin.length;
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.dot,
                          {
                            backgroundColor: filled ? theme.accent : 'transparent',
                            borderColor: error ? theme.expense : theme.border,
                          },
                        ]}
                      />
                    );
                  })}
                </View>

                <View style={styles.pad}>
                  {DIGITS.map((row, rIdx) => (
                    <View key={rIdx} style={styles.padRow}>
                      {row.map((key, cIdx) => {
                        if (key === 'BIO' && !showBioKey) {
                          return <View key={`empty-${cIdx}`} style={styles.padSpacer} />;
                        }
                        return (
                          <Pressable
                            key={key}
                            accessibilityRole="button"
                            accessibilityLabel={
                              key === 'DEL' ? 'Delete' : key === 'BIO' ? 'Unlock with fingerprint' : key
                            }
                            onPress={() => void handleDigit(key)}
                            disabled={remainingLockSec > 0}
                            style={({ pressed }) => [
                              styles.padKey,
                              {
                                backgroundColor: theme.surface,
                                borderColor: theme.border,
                                opacity: remainingLockSec > 0 ? 0.4 : pressed ? 0.7 : 1,
                              },
                            ]}
                          >
                            {key === 'DEL' ? (
                              <Ionicons name="backspace-outline" size={22} color={theme.textPrimary} />
                            ) : key === 'BIO' ? (
                              <Ionicons name="finger-print-outline" size={26} color={theme.accent} />
                            ) : (
                              <Text style={[styles.padText, { color: theme.textPrimary }]}>{key}</Text>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setShowForgot(true);
                    setOtpStatus(null);
                  }}
                  style={{ paddingVertical: 8, paddingHorizontal: 16 }}
                >
                  <Text style={{ color: theme.accent, fontSize: 13.5, fontWeight: '700' }}>
                    Forgot PIN?
                  </Text>
                </Pressable>
              </>
            )}
          </View>
        </SafeAreaView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 32,
  },
  header: { alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  dotsRow: { flexDirection: 'row', gap: 18 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  pad: { width: '100%', maxWidth: 280, gap: 12 },
  padRow: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
  padSpacer: { width: 76, height: 64 },
  padKey: {
    width: 76,
    height: 64,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  padText: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
