import {closePeriods,validatePeriods} from '@/domain/periods';
import {Preferences} from '@/components/Preferences';
import {dayInZone,deviceZone} from '@/domain/calendar';
import {isReserved} from '@/domain/effects';
import type { User } from '@supabase/supabase-js';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { signInWithSupabaseOAuth, type OAuthProvider } from '@/data/oauth';
import {
  commitTransaction,
  commitTransferTransaction,
  commitCsvImport,
  countPendingRecords,
  createWalletAtomically,
  getSyncMeta,
  listLocalTransactions,
  listLocalWallets,
  restoreLocalTransaction,
  setSyncMeta,
  softDeleteLocalTransaction,
  softDeleteLocalWallet,
  updateLocalTransactionIfActive,
  updateLocalWalletIfActive,
  listAllLocalTransactionsIncludingDeleted,
} from '@/data/sqlite';
import { getSupabaseClient, isSupabaseConfigured } from '@/data/supabase';
import { subscribeToRealtimeSync, syncWithSupabase } from '@/data/sync';
import { addDaysToIsoDate, isValidCalendarIsoDate, toLocalIsoDate } from '@/domain/money';
import {
  generateUuidV4,
  TransactionSchema,
  WalletSchema,
  type Transaction,
  type TransactionType,
  type Wallet,
  type WalletKind,
} from '@/domain/types';
import { buildTransferFee } from '@/domain/transfer';
import type {CsvImportBatch} from '@/domain/csvImport';
import type {CsvCommitResult} from '@/data/csvCommit';
import { ThemePreferenceContext, type ThemePreference } from '@/theme/tokens';
import {APPEARANCE_STORAGE_KEY,DEFAULT_APPEARANCE,encodeAppearance,parseAppearance,type AppearancePreference} from '@/theme/appearance';

export type CloudSyncState = 'idle' | 'syncing' | 'error';

export interface CreateWalletInput {
  name: string;
  kind: WalletKind;
  initialBalanceMinor: number;
  durationDays: number;
  currencyCode?: string;
  isDefault?: boolean;
}

export interface AddTransactionInput {
  draftId?: string;
  plan?: import('@/data/commit').PlanWrite;
  walletId: string;
  type: TransactionType;
  amountMinor: number;
  expression?: string | null;
  category?: string;
  note?: string;
  transferWalletId?: string | null;
  transferFee?: { walletId: string; amountMinor: number; expression: string | null };
  occurredAt?: string;
}

export interface UpdateWalletInput {
  expectedUpdatedAt?:string;
  sortRank?:number;
  archived?:boolean;
  renew?:boolean;
  name?: string;
  kind?: WalletKind;
  currencyCode?: string;
  budgetStartDate?: string;
  budgetEndDate?: string;
}

export interface UpdateTransactionInput {
  expectedUpdatedAt?: string;
  walletId?: string;
  expression?: string | null;
  amountMinor?: number;
  category?: string;
  note?: string;
  occurredAt?: string;
}

interface SpendlyContextValue {
  ready: boolean;
  onboardingCompleted: boolean;
  todayIso: string;
  wallets: Wallet[];
  allWallets:Wallet[];
  transactions: Transaction[];
  activeWalletId: string | null;
  activeWallet: Wallet | null;
  setActiveWalletId: (id: string) => void;
  user: User | null;
  isCloudConfigured: boolean;
  syncState: CloudSyncState;
  lastSyncedAt: string | null;
  syncError: string | null;
  pendingCount: number;
  createWallet: (input: CreateWalletInput) => Promise<Wallet>;
  updateWallet: (walletId: string, input: UpdateWalletInput) => Promise<void>;
  updateWalletDuration: (walletId: string, startIso: string, endIso: string) => Promise<void>;
  deleteWallet: (walletId: string) => Promise<void>;
  addTransaction: (input: AddTransactionInput) => Promise<Transaction>;
  importReviewedCsv: (batch:CsvImportBatch) => Promise<CsvCommitResult>;
  updateTransaction: (id: string, input: UpdateTransactionInput) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  undoDeleteTransaction: (id: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<string | null>;
  signUpWithEmail: (email: string, password: string) => Promise<string | null>;
  signInWithOAuth: (provider: OAuthProvider) => Promise<string | null>;
  completeOnboarding: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  refreshLocal: () => Promise<void>;
}

const SpendlyContext = createContext<SpendlyContextValue | null>(null);

function checkDate(value: string, wallet: Wallet) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || timestamp > Date.now() ||
      dayInZone(value,wallet.timeZone)<dayInZone(wallet.createdAt,wallet.timeZone)) {
    throw new Error('Use a date from wallet creation through now.');
  }
}

export function SpendlyProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [onboardingDoneFlag, setOnboardingDoneFlag] = useState(false);
  const [clock, setClock] = useState(()=>new Date().toISOString());
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [activeWalletId, selectWallet] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [syncState, setSyncState] = useState<CloudSyncState>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [themePref, setThemePrefState] = useState<ThemePreference>('system');
  const [appearance,setAppearanceState]=useState<AppearancePreference>(DEFAULT_APPEARANCE);
  const setAppearance=useCallback(async(next:AppearancePreference)=>{
    await setSyncMeta(APPEARANCE_STORAGE_KEY,encodeAppearance(next));
    setAppearanceState(next);
  },[]);

  const setThemePref = useCallback((next: ThemePreference) => {
    setThemePrefState(next);
    void setSyncMeta('ui_theme', next).catch(() => setSyncError('Theme could not be saved.'));
  }, []);

  const owner = user?.id ?? null;
  const partition = owner ?? 'guest';
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const latestRead = useRef(0);
  const setActiveWalletId = useCallback((id: string) => {
    selectWallet(id);
    void setSyncMeta('active_wallet_' + partition, id).catch(() => setSyncError('Wallet selection could not be saved.'));
  }, [partition]);

  const retryCount = useRef(0);
  const syncingRef = useRef<string | null>(null);
  const syncQueuedRef = useRef(false);
  const authEpochRef = useRef(0);
  const authenticatedOwner = useRef<string|null|undefined>(undefined);

  const reloadLocal = useCallback(async () => {
    const epoch = authEpochRef.current;
    const readId = ++latestRead.current;
    const [loadedWallets, loadedTxs, pending] = await Promise.all([
      listLocalWallets(owner), listLocalTransactions(owner), countPendingRecords(owner),
    ]);
    if (epoch !== authEpochRef.current || latestRead.current !== readId) return;
    loadedWallets.sort((a,b)=>(a.sortRank??0)-(b.sortRank??0));
    setWallets(loadedWallets);
    setTransactions(loadedTxs);
    setPendingCount(pending);
    selectWallet(prev => loadedWallets.some(w => !w.archived&&w.id === prev) ? prev : loadedWallets.find(w=>!w.archived)?.id ?? null);
  }, [owner]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('spendly-ledger');
    channel.onmessage = () => { void reloadLocal().catch(() => setLoadFailed(true)); };
    return () => channel.close();
  }, [reloadLocal]);

  const runSyncForUser = useCallback(
    async (userId: string, retryQuarantined = false) => {
      if (!isSupabaseConfigured) {
        return;
      }
      if (syncingRef.current === userId) {
        syncQueuedRef.current = true;
        return;
      }
      const epoch = authEpochRef.current;
      syncingRef.current = userId;
      setSyncState('syncing');
      setSyncError(null);
      try {
        const result = await syncWithSupabase(userId, { retryQuarantined });
        if (epoch !== authEpochRef.current) {
          return;
        }
        retryCount.current = 0;
        setLastSyncedAt(result.syncedAt);
        await reloadLocal();
        if (epoch !== authEpochRef.current) return;
        if (result.quarantinedErrors > 0) {
          setSyncState('error');
          setSyncError(`${result.quarantinedErrors} item(s) could not sync due to validation.`);
        } else {
          setSyncState('idle');
        }
      } catch (err) {
        if (epoch !== authEpochRef.current) {
          return;
        }
        setSyncState('error');
        const detail = err instanceof Error && err.message.startsWith('Sync conflict.')
          ? err.message : 'Unable to sync. Local changes are saved. Retry when online.';
        setSyncError(detail);
      } finally {
        if (epoch !== authEpochRef.current) return;
        syncingRef.current = null;
        if (syncQueuedRef.current && epoch === authEpochRef.current) {
          syncQueuedRef.current = false;
          void runSyncForUser(userId);
        } else {
          syncQueuedRef.current = false;
        }
      }
    },
    [reloadLocal]
  );

  const [sessionReady, setSessionReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    let current: string | null | undefined;
    const accept = (next: User | null) => {
      if (!mounted) return;
      const nextId = next?.id ?? null;
      authenticatedOwner.current = nextId;
      if (current !== nextId) {
        current = nextId;
        retryCount.current = 0;
        authEpochRef.current++;
        syncingRef.current = null;
        syncQueuedRef.current = false;
        setReady(false);
        setWallets([]);
        setTransactions([]);
        selectWallet(null);
        setPendingCount(0);
        setLastSyncedAt(null);
        setSyncError(null);
        setSyncState('idle');
        setOnboardingDoneFlag(false);
      }
      setUser(next);
      setSessionReady(true);
    };
    const supabase = getSupabaseClient();
    if (!supabase) {
      accept(null);
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((_event, session) => accept(session?.user ?? null));
    return () => { mounted = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!sessionReady) return;
    let mounted = true;
    const bootstrap = async () => {
      const [theme, selected, onboarded, existing,appearanceRaw] = await Promise.all([
        getSyncMeta('ui_theme'), getSyncMeta('active_wallet_' + partition),
        getSyncMeta('onboarding_' + partition), listLocalWallets(owner),getSyncMeta(APPEARANCE_STORAGE_KEY),
      ]);
      if (!mounted) return;
      if (theme === 'system' || theme === 'dark' || theme === 'light') setThemePrefState(theme);
      setAppearanceState(parseAppearance(appearanceRaw));
      selectWallet(selected);
      setOnboardingDoneFlag(onboarded === '1' || existing.length > 0);
      await reloadLocal();
      if (mounted) setReady(true);
    };
    void bootstrap().catch(() => { if (mounted) setLoadFailed(true); });
    return () => { mounted = false; };
  }, [sessionReady, owner, partition, reloadLocal, retry]);

  useEffect(() => {
    if (!ready) return;
    let realtimeDebounce: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      const now = new Date().toISOString();
      setClock(prev => (dayInZone(prev) === dayInZone(now) ? prev : now));
      if (owner) {
        retryCount.current = 0;
        void runSyncForUser(owner);
      }
    };
    const scheduleRealtimeRefresh = () => {
      if (realtimeDebounce) clearTimeout(realtimeDebounce);
      // Coalesce burst Realtime echoes into a single catch-up sync (multi-user burst protection)
      realtimeDebounce = setTimeout(() => {
        realtimeDebounce = null;
        if (owner) void runSyncForUser(owner);
      }, 1500);
    };
    refresh();
    const unsubscribe = owner ? subscribeToRealtimeSync(owner, scheduleRealtimeRefresh) : undefined;
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    const timer = setInterval(() => {
      const now = new Date().toISOString();
      setClock(prev => (dayInZone(prev) === dayInZone(now) ? prev : now));
    }, 30000);
    if (Platform.OS === 'web') window.addEventListener('online', refresh);
    return () => {
      if (realtimeDebounce) clearTimeout(realtimeDebounce);
      if (Platform.OS === 'web') window.removeEventListener('online', refresh);
      clearInterval(timer);
      sub.remove();
      unsubscribe?.();
    };
  }, [owner, ready, runSyncForUser]);

  useEffect(() => {
    if (!owner || syncState !== 'error' || !syncError?.startsWith('Unable to sync.') || retryCount.current >= 5) return;
    const delay = Math.min(60000, 2000 * 2 ** retryCount.current) + Math.floor(Math.random() * 1000);
    const handle = setTimeout(() => {
      retryCount.current++;
      void runSyncForUser(owner);
    }, delay);
    return () => clearTimeout(handle);
  }, [owner, syncState, syncError, runSyncForUser]);

  const triggerBackgroundSync = useCallback(() => {
    if (user) {
      void runSyncForUser(user.id);
    }
  }, [user, runSyncForUser]);

  const importReviewedCsv=useCallback(async(batch:CsvImportBatch)=>{
    if(authenticatedOwner.current!==owner||batch.owner!==owner||!ready)throw Error('Account changed. Reopen the import.');
    const epoch=authEpochRef.current;
    const result=await commitCsvImport(batch,owner);
    if(epoch===authEpochRef.current){await reloadLocal();triggerBackgroundSync();}
    return result;
  },[owner,ready,reloadLocal,triggerBackgroundSync]);

  const createWallet = useCallback(
    async (input: CreateWalletInput): Promise<Wallet> => {
      if (!Number.isSafeInteger(input.initialBalanceMinor) || input.initialBalanceMinor < 0) {
        throw new Error('Invalid opening balance.');
      }
      const nowIso = new Date().toISOString();
      const localToday = toLocalIsoDate();
      const duration = Math.max(1, Math.min(365, Math.trunc(input.durationDays)));
      const endIso = addDaysToIsoDate(localToday, duration - 1);

      const wallet = WalletSchema.parse({
        id: generateUuidV4(),
        userId: user?.id ?? null,
        name: (input.name.trim() || 'Main Wallet').slice(0, 60),
        kind: input.kind,
        currencyCode: (input.currencyCode ?? 'BDT').toUpperCase().slice(0, 3),
        timeZone:deviceZone(),
        budgetStartDate: localToday,
        budgetEndDate: endIso,
        isDefault: input.isDefault ?? wallets.length === 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        syncStatus: 'pending',
      });

      const openingTx =
        input.initialBalanceMinor > 0
          ? TransactionSchema.parse({
              id: generateUuidV4(),
              userId: user?.id ?? null,
              walletId: wallet.id,
              transferWalletId: null,
              type: 'income',
              amountMinor: Math.trunc(input.initialBalanceMinor),
              expression: null,
              category: 'Opening Balance',
              note: `Initial ${duration}-day budget`,
              occurredAt: nowIso,
              effectiveDate:localToday,
              createdAt: nowIso,
              updatedAt: nowIso,
              deletedAt: null,
              syncStatus: 'pending',
            })
          : null;

      await createWalletAtomically(wallet, openingTx);
      await reloadLocal();
      setActiveWalletId(wallet.id);
      triggerBackgroundSync();
      return wallet;
    },
    [user, wallets.length, reloadLocal, triggerBackgroundSync]
  );

  const updateWallet = useCallback(
    async (walletId: string, input: UpdateWalletInput): Promise<void> => {
      const target = wallets.find((w) => w.id === walletId);
      if (!target) {
        throw new Error('Wallet no longer exists.');
      }
      if(input.expectedUpdatedAt&&target.updatedAt!==input.expectedUpdatedAt)throw new Error('Wallet changed. Reopen to edit.');
      if(input.archived&&!wallets.some(w=>w.id!==walletId&&!w.archived))throw new Error('Keep one active wallet.');
      const nextStart = input.budgetStartDate ?? target.budgetStartDate;
      const nextEnd = input.budgetEndDate ?? target.budgetEndDate;
      if (!isValidCalendarIsoDate(nextStart) || !isValidCalendarIsoDate(nextEnd)) {
        throw new Error('Budget dates must be real calendar dates (YYYY-MM-DD).');
      }
      if (nextEnd < nextStart) {
        throw new Error('Budget end date cannot be earlier than start date.');
      }

      const nextCurrency =
        input.currencyCode !== undefined
          ? input.currencyCode.trim().toUpperCase().slice(0, 3)
          : target.currencyCode;
      if (nextCurrency !== target.currencyCode) {
        const hasHistory = (await listAllLocalTransactionsIncludingDeleted()).some(
          (t) =>
            (t.walletId === walletId || t.transferWalletId === walletId)
        );
        if (hasHistory) {
          throw new Error('Cannot change currency on a wallet that has transaction history.');
        }
      }

      const periods=input.renew?closePeriods(target,nextStart):target.periods;
      validatePeriods(periods??[],nextStart);
      const updated = WalletSchema.parse({
        ...target,
        archived:input.archived??target.archived,
        sortRank:input.sortRank??target.sortRank,
        periods,
        name: input.name !== undefined ? (input.name.trim() || target.name).slice(0, 60) : target.name,
        kind: input.kind ?? target.kind,
        currencyCode: nextCurrency,
        budgetStartDate: nextStart,
        budgetEndDate: nextEnd,
        updatedAt: new Date(Math.max(Date.now(), Date.parse(target.updatedAt) + 1)).toISOString(),
        syncStatus: 'pending',
      });
      if (!await updateLocalWalletIfActive(updated, target.updatedAt)) throw new Error('Wallet changed. Reopen to edit.');
      await reloadLocal();
      triggerBackgroundSync();
    },
    [wallets, transactions, reloadLocal, triggerBackgroundSync]
  );

  const updateWalletDuration = useCallback(
    async (walletId: string, startIso: string, endIso: string): Promise<void> => {
      await updateWallet(walletId, { budgetStartDate: startIso, budgetEndDate: endIso,renew:true });
    },
    [updateWallet]
  );

  const deleteWallet = useCallback(
    async (walletId: string): Promise<void> => {
      await softDeleteLocalWallet(walletId, new Date().toISOString(), owner);
      await reloadLocal();
      triggerBackgroundSync();
    },
    [owner, reloadLocal, triggerBackgroundSync]
  );

  const addTransaction = useCallback(
    async (input: AddTransactionInput): Promise<Transaction> => {
      const nowIso = new Date().toISOString();
      const transferTarget =
        input.type === 'transfer' ? (input.transferWalletId ?? null) : null;
      if (input.type === 'transfer') {
        if (!transferTarget || transferTarget === input.walletId) {
          throw new Error('Transfer requires two different wallets.');
        }
        const srcWallet = wallets.find((w) => w.id === input.walletId);
        const dstWallet = wallets.find((w) => w.id === transferTarget);
        if (!srcWallet || !dstWallet) {
          throw new Error('Selected wallets are no longer active.');
        }
        if (srcWallet.currencyCode !== dstWallet.currencyCode) {
          throw new Error(
            `Cannot transfer between ${srcWallet.currencyCode} and ${dstWallet.currencyCode} wallets.`
          );
        }
      }

      const source = wallets.find(w => w.id === input.walletId);
      if (!source) throw new Error('Select an active wallet.');
      checkDate(input.occurredAt ?? nowIso, source);
      const tx = TransactionSchema.parse({
        id: input.draftId ?? generateUuidV4(),
        userId: user?.id ?? null,
        walletId: input.walletId,
        transferWalletId: transferTarget,
        type: input.type,
        amountMinor: input.amountMinor,
        expression: input.expression ?? null,
        category: (
          input.category?.trim() || (input.type === 'transfer' ? 'Transfer' : 'General')
        ).slice(0, 40),
        note: (input.note?.trim() ?? '').slice(0, 240),
        occurredAt: input.occurredAt ?? nowIso,
        effectiveDate:dayInZone(input.occurredAt??nowIso,source.timeZone),
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
        syncStatus: 'pending',
      });

      if(input.plan && !input.plan.key.startsWith(['plans','v1',user?.id??'guest',source.id,source.currencyCode,''].join('_'))) throw new Error('Plan owner mismatch.');
      let saved:Transaction;
      if(tx.type==='transfer'){
        if(input.plan)throw Error('A transfer cannot update a separate plan.');
        const target=wallets.find(w=>w.id===tx.transferWalletId);
        if(!target||source.archived||target.archived)throw Error('Choose active wallets.');
        checkDate(tx.occurredAt,target);
        let fee:Transaction|null=null;
        if(input.transferFee){
          const feeWallet=wallets.find(w=>w.id===input.transferFee?.walletId);
          if(!feeWallet)throw Error('Choose an active fee wallet.');
          checkDate(tx.occurredAt,feeWallet);
          fee={...buildTransferFee(tx,source,target,feeWallet,input.transferFee.amountMinor,input.transferFee.expression),effectiveDate:dayInZone(tx.occurredAt,feeWallet.timeZone)};
        }
        saved=await commitTransferTransaction(tx,fee);
      }else{
        if(input.transferFee)throw Error('Only transfers can include a charge.');
        saved=await commitTransaction(tx,input.plan);
      }
      await reloadLocal();
      triggerBackgroundSync();
      return saved;
    },
    [user, wallets, reloadLocal, triggerBackgroundSync]
  );

  const updateTransaction = useCallback(
    async (id: string, input: UpdateTransactionInput): Promise<void> => {
      const target = transactions.find((t) => t.id === id);
      if (!target) {
        throw new Error('Transaction no longer exists.');
      }
      if(isReserved(target.category)||isReserved(input.category?.trim()??''))throw new Error('Reserved ledger entry.');
      const walletId = input.walletId ?? target.walletId;
      const source = wallets.find(w => w.id === walletId);
      const original = wallets.find(w => w.id === target.walletId);
      if (!source || source.currencyCode !== original?.currencyCode) throw new Error('Choose a wallet in the same currency.');
      if (input.occurredAt || walletId !== target.walletId) checkDate(input.occurredAt ?? target.occurredAt, source);
      const updated = TransactionSchema.parse({
        ...target,
        walletId,
        amountMinor:
          input.amountMinor ?? target.amountMinor,
        category:
          input.category !== undefined
            ? (input.category.trim() || target.category).slice(0, 40)
            : target.category,
        note: input.note !== undefined ? input.note.trim().slice(0, 240) : target.note,
        occurredAt: input.occurredAt ?? target.occurredAt,
        effectiveDate:walletId===target.walletId&&(!input.occurredAt||input.occurredAt===target.occurredAt)?target.effectiveDate:dayInZone(input.occurredAt??target.occurredAt,source.timeZone),
        // Clear stale calculator expression if amount was manually edited
        expression: input.expression !== undefined ? input.expression :
          input.amountMinor !== undefined && input.amountMinor !== target.amountMinor
            ? null
            : target.expression,
        updatedAt: new Date(Math.max(Date.now(), Date.parse(target.updatedAt) + 1)).toISOString(),
        syncStatus: 'pending',
      });
      if (!await updateLocalTransactionIfActive(updated, input.expectedUpdatedAt ?? target.updatedAt)) throw new Error('Entry changed. Reopen to edit.');
      await reloadLocal();
      triggerBackgroundSync();
    },
    [transactions, wallets, reloadLocal, triggerBackgroundSync]
  );

  const deleteTransaction = useCallback(
    async (id: string): Promise<void> => {
      const target=transactions.find(t=>t.id===id);
      if(!target||isReserved(target.category))throw new Error('Entry no longer available.');
      await softDeleteLocalTransaction(id, new Date(Math.max(Date.now(),Date.parse(target.updatedAt)+1)).toISOString(), owner,target.updatedAt);
      await reloadLocal();
      triggerBackgroundSync();
    },
    [transactions,owner, reloadLocal, triggerBackgroundSync]
  );

  const undoDeleteTransaction = useCallback(
    async (id: string): Promise<void> => {
      await restoreLocalTransaction(id, new Date().toISOString(), owner);
      await reloadLocal();
      triggerBackgroundSync();
    },
    [owner, reloadLocal, triggerBackgroundSync]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const supabase = getSupabaseClient();
      if (!supabase) return 'Supabase keys are not configured in .env yet.';
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      return error ? error.message : null;
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const supabase = getSupabaseClient();
      if (!supabase) return 'Supabase keys are not configured in .env yet.';
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      return error ? error.message : null;
    },
    []
  );

  const signInWithOAuth = useCallback(async (provider: OAuthProvider): Promise<string | null> => {
    return signInWithSupabaseOAuth(provider);
  }, []);

  const completeOnboarding = useCallback(async () => {
    await setSyncMeta('onboarding_' + partition, '1');
    setOnboardingDoneFlag(true);
  }, [partition]);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw new Error('Sign out failed. Retry.');
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!user) return;
    await runSyncForUser(user.id, true);
  }, [user, runSyncForUser]);

  const available=useMemo(()=>wallets.filter(w=>!w.archived),[wallets]);
  const activeWallet = useMemo(
    () => available.find((w) => w.id === activeWalletId) ?? available[0] ?? null,
    [available, activeWalletId]
  );

  const onboardingCompleted = onboardingDoneFlag && wallets.length > 0;

  const todayIso=dayInZone(clock,activeWallet?.timeZone);
  const value = useMemo<SpendlyContextValue>(
    () => ({
      ready,
      onboardingCompleted,
      todayIso,
      wallets:available,allWallets:wallets,
      transactions,
      activeWalletId: activeWallet?.id ?? null,
      activeWallet,
      setActiveWalletId,
      user,
      isCloudConfigured: isSupabaseConfigured,
      syncState,
      lastSyncedAt,
      syncError,
      pendingCount,
      createWallet,
      updateWallet,
      updateWalletDuration,
      deleteWallet,
      addTransaction,
      importReviewedCsv,
      updateTransaction,
      deleteTransaction,
      undoDeleteTransaction,
      signInWithEmail,
      signUpWithEmail,
      signInWithOAuth,
      completeOnboarding,
      signOut,
      syncNow,
      refreshLocal: reloadLocal,
    }),
    [
      ready,
      onboardingCompleted,
      todayIso,
      wallets,
      transactions,
      activeWallet,
      available,
      setActiveWalletId,
      user,
      syncState,
      lastSyncedAt,
      syncError,
      pendingCount,
      createWallet,
      updateWallet,
      updateWalletDuration,
      deleteWallet,
      addTransaction,
      importReviewedCsv,
      updateTransaction,
      deleteTransaction,
      undoDeleteTransaction,
      signInWithEmail,
      signUpWithEmail,
      signInWithOAuth,
      completeOnboarding,
      signOut,
      syncNow,
      reloadLocal,
    ]
  );

  const themeCtxValue = useMemo(
    () => ({ preference: themePref, setPreference: setThemePref,appearance,setAppearance }),
    [themePref, setThemePref,appearance,setAppearance]
  );

  if (loadFailed) {
    return <View style={{ padding: 32, flex: 1, justifyContent: 'center', backgroundColor: 'white' }}>
      <Text>Unable to open local storage. Keep your app data and check free space.</Text>
      <Pressable accessibilityRole="button" style={{ padding: 16 }} onPress={() => {
        setLoadFailed(false); setRetry(value => value + 1);
      }}><Text>Retry</Text></Pressable>
    </View>;
  }
  return (
    <ThemePreferenceContext.Provider key={partition} value={themeCtxValue}>
      <SpendlyContext.Provider value={value}><Preferences owner={partition}>{children}</Preferences></SpendlyContext.Provider>
    </ThemePreferenceContext.Provider>
  );
}

export function useSpendly(): SpendlyContextValue {
  const ctx = useContext(SpendlyContext);
  if (!ctx) {
    throw new Error('useSpendly must be used inside SpendlyProvider');
  }
  return ctx;
}
