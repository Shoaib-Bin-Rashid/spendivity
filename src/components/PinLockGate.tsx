import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hasStoredPin, verifyStoredPin } from '@/data/pinStorage';
import {
  getRemainingLockoutSeconds,
  INITIAL_LOCKOUT_STATE,
  PIN_LENGTH,
  recordFailedPinAttempt,
  type PinLockoutState,
} from '@/domain/pinLock';
import { useSpendlyTheme } from '@/theme/tokens';

const DIGITS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'DEL'],
] as const;

export function PinLockGate({ children }: { children: React.ReactNode }) {
  const theme = useSpendlyTheme();
  const [checked, setChecked] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lockout, setLockout] = useState<PinLockoutState>(INITIAL_LOCKOUT_STATE);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [retry,refresh]=useState(0);
  const [unavailable,fail]=useState(false);
  const verifying=React.useRef(false);
  const generation=React.useRef(0);
  useEffect(()=>{
    let mounted=true;
    function check(){
      const current=++generation.current;
      setChecked(false);fail(false);setPin('');setError(null);
      void hasStoredPin().then(enabled=>{
        if(mounted&&current===generation.current){setLocked(enabled);setChecked(true)}
      }).catch(()=>{if(mounted&&current===generation.current)fail(true)});
    }
    check();
    const sub=AppState.addEventListener('change',state=>{if(state==='background')check()});
    return ()=>{mounted=false;generation.current++;sub.remove()};
  },[retry]);

  const remainingLockSec = getRemainingLockoutSeconds(lockout, nowMs);

  useEffect(() => {
    if (remainingLockSec <= 0) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [remainingLockSec]);

  if(unavailable)return <SafeAreaView style={{flex:1,backgroundColor:theme.bg,justifyContent:'center',padding:24}}>
    <Text style={{color:theme.textPrimary}}>Lock settings are unavailable. Unlock your device or allow local storage.</Text>
    <Pressable accessibilityRole="button" onPress={()=>refresh(v=>v+1)} style={{padding:16}}><Text style={{color:theme.textPrimary}}>Retry</Text></Pressable>
  </SafeAreaView>;
  if (!checked) {
    return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  }

  if (!locked) {
    return <>{children}</>;
  }

  const handleDigit = async (key: string) => {
    if(verifying.current)return;
    const currentNow = Date.now();
    setNowMs(currentNow);
    if (getRemainingLockoutSeconds(lockout, currentNow) > 0) return;

    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
      const current=generation.current;
      verifying.current=true;
      let ok=false;
      try{ok=await verifyStoredPin(next)}
      catch{fail(true);return}
      finally{verifying.current=false}
      if(generation.current!==current)return;
      if (ok) {
        setLockout(INITIAL_LOCKOUT_STATE);
        setPin('');
        setLocked(false);
      } else {
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        }
        const nextLockout = recordFailedPinAttempt(lockout, Date.now());
        setLockout(nextLockout);
        setNowMs(Date.now());
        setPin('');
        setError('Incorrect PIN');
      }
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Ionicons name="lock-closed-outline" size={30} color={theme.accent} />
          <Text style={[styles.title, { color: theme.textPrimary }]}>Unlock Spendly</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            {remainingLockSec > 0
              ? `Too many attempts. Try again in ${remainingLockSec}s`
              : error ?? 'Enter your 4-digit PIN'}
          </Text>
        </View>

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
                if (!key) {
                  return <View key={`empty-${cIdx}`} style={styles.padSpacer} />;
                }
                return (
                  <Pressable
                    key={key}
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
                    ) : (
                      <Text style={[styles.padText, { color: theme.textPrimary }]}>{key}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </SafeAreaView>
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
  subtitle: { fontSize: 13, fontWeight: '600' },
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
