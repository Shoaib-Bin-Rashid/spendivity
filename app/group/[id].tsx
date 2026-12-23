import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadGroups, upsertGroup } from '@/data/groupsStorage';
import { evaluatePost } from '@/domain/calculator';
import { canCloseGroupCleanly, computeGroupLedger } from '@/domain/groups/ledger';
import { splitEqual } from '@/domain/groups/splits';
import {
  FUND_PAYER_ID,
  GROUP_TEMPLATES,
  generateGroupJoinCode,
  type Group,
  type GroupEntry,
  type GroupIssue,
  type GroupMember,
} from '@/domain/groups/types';
import { formatMinor } from '@/domain/money';
import { generateUuidV4 } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

type GroupTab = 'calc' | 'history' | 'balances' | 'members';

const KEY_ROWS = [
  ['CLEAR', 'BACKSPACE', 'DEPOSIT', '/'],
  ['7', '8', '9', '*'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['SPLIT', '0', '.', 'COMMIT'],
] as const;

export default function GroupDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useSpendlyTheme();
  const { user } = useSpendly();
  const owner = user?.id ?? null;
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();

  const [group, setGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<GroupTab>('calc');

  // Calculator state
  const [expr, setExpr] = useState('');
  const [mode, setMode] = useState<'spend' | 'deposit'>('spend');
  const [selectedPayerId, setSelectedPayerId] = useState<string | null>(null); // MUST be explicitly chosen!
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [note, setNote] = useState('');
  const [splitIds, setSplitIds] = useState<string[] | null>(null); // null = all active participants
  const [payerError, setPayerError] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ entryId: string; label: string } | null>(null);

  // Modals
  const [sheet, setSheet] = useState<'split' | 'note' | 'categories' | 'menu' | 'settle' | 'issue' | null>(null);
  const [customCatInput, setCustomCatInput] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [settleFromId, setSettleFromId] = useState('');
  const [settleToId, setSettleToId] = useState('');
  const [settleAmount, setSettleAmount] = useState('');
  const [issueEntryId, setIssueEntryId] = useState<string | null>(null);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueNote, setIssueNote] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const addMemberRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // Reset transient calculator & sheet state whenever navigating between groups (zero cross-group leak!)
  useEffect(() => {
    setTab('calc');
    setExpr('');
    setMode('spend');
    setSelectedPayerId(null);
    setSelectedCategory('');
    setNote('');
    setSplitIds(null);
    setPayerError(false);
    setFeedback(null);
    setReceipt(null);
    setSheet(null);
    setHistorySearch('');
  }, [id]);

  const load = useCallback(async () => {
    setLoading(true);
    const list = await loadGroups(owner);
    setGroup(list.find((g) => g.id === id) ?? null);
    setLoading(false);
  }, [owner, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const persist = useCallback(
    async (updated: Group) => {
      const saved = { ...updated, updatedAt: new Date().toISOString() };
      await upsertGroup(owner, saved);
      setGroup(saved);
    },
    [owner]
  );

  const ledger = useMemo(() => (group ? computeGroupLedger(group) : null), [group]);
  const templateMeta = useMemo(
    () => GROUP_TEMPLATES.find((t) => t.id === group?.template) ?? GROUP_TEMPLATES[0]!,
    [group?.template]
  );
  const calcResult = useMemo(() => evaluatePost(expr), [expr]);

  const quickCategories = useMemo(() => {
    if (group?.quickCategories && group.quickCategories.length > 0) {
      return group.quickCategories.slice(0, 4);
    }
    return templateMeta.categories.slice(0, 4);
  }, [group?.quickCategories, templateMeta.categories]);

  const quickTints = theme.isDark
    ? [
        { bg: 'rgba(245, 158, 11, 0.14)', text: '#FBBF24', activeBg: '#D97706' },
        { bg: 'rgba(59, 130, 246, 0.14)', text: '#60A5FA', activeBg: '#2563EB' },
        { bg: 'rgba(236, 72, 153, 0.14)', text: '#F472B6', activeBg: '#DB2777' },
        { bg: 'rgba(139, 92, 246, 0.14)', text: '#A78BFA', activeBg: '#7C3AED' },
        { bg: 'rgba(16, 185, 129, 0.14)', text: '#34D399', activeBg: '#059669' },
      ]
    : [
        { bg: '#FFF5E8', text: '#B45309', activeBg: '#D97706' },
        { bg: '#EDF5FF', text: '#1D4ED8', activeBg: '#2563EB' },
        { bg: '#FDF0F6', text: '#BE185D', activeBg: '#DB2777' },
        { bg: '#F3F0FF', text: '#6D28D9', activeBg: '#7C3AED' },
        { bg: '#EBF8F3', text: '#047857', activeBg: '#059669' },
      ];

  const activeParticipants = useMemo(
    () => (group ? group.members.filter((m) => m.active && m.includeInExpenses) : []),
    [group]
  );

  const effectiveSplitIds = useMemo(() => {
    const activeIds = new Set(activeParticipants.map((m) => m.id));
    if (splitIds !== null) {
      return splitIds.filter((sid) => activeIds.has(sid));
    }
    return activeParticipants.map((m) => m.id);
  }, [splitIds, activeParticipants]);

  // Sort members with recent payers FIRST (never auto-selected!)
  const orderedMembers = useMemo(() => {
    if (!group) return [];
    const recents = group.recentPayerIds ?? [];
    return [...group.members]
      .filter((m) => m.active)
      .sort((a, b) => {
        const ia = recents.indexOf(a.id);
        const ib = recents.indexOf(b.id);
        if (ia >= 0 && ib >= 0) return ia - ib;
        if (ia >= 0) return -1;
        if (ib >= 0) return 1;
        return 0;
      });
  }, [group]);

  const isManager = useMemo(() => {
    if (!group) return true;
    const manager = group.members.find((m) => m.id === group.managerMemberId);
    if (!manager?.userId) return true; // Local offline group owned on this device
    return manager.userId === owner;
  }, [group, owner]);

  // Responsive keypad sizing (works smoothly in both portrait & landscape)
  const usableH = Math.max(320, height - inset.top - inset.bottom);
  const usableW = Math.min(width - 24, 440);
  const isLandscape = width > height + 80;
  const keyGap = 5;
  const keySize = isLandscape
    ? Math.max(44, Math.min(54, Math.floor((usableH - 36) / 5)))
    : Math.max(44, Math.min(62, Math.floor(Math.min((usableW - 24) / 4, (usableH - 465) / 5))));

  const memberName = (mid: string | null) =>
    mid === FUND_PAYER_ID
      ? 'Shared Fund'
      : group?.members.find((m) => m.id === mid)?.displayName ?? 'Member';

  const commitKey = (key: string) => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    }
    setFeedback(null);
    if (key === 'CLEAR') {
      setExpr('');
      setSelectedPayerId(null);
      setSelectedCategory('');
      setNote('');
      setSplitIds(null);
      setPayerError(false);
      return;
    }
    if (key === 'BACKSPACE') {
      setExpr((e) => e.slice(0, -1));
      return;
    }
    if (key === 'DEPOSIT') {
      setMode((m) => (m === 'deposit' ? 'spend' : 'deposit'));
      setSelectedPayerId((p) => (p === FUND_PAYER_ID ? null : p));
      setPayerError(false);
      return;
    }
    if (key === 'SPLIT') {
      setSheet('split');
      return;
    }
    if (key === 'COMMIT') {
      void handleCommit();
      return;
    }
    setExpr((prev) => {
      if (prev.length >= 24) return prev;
      if (['+', '-', '*', '/'].includes(key) && (!prev || ['+', '-', '*', '/'].includes(prev.slice(-1)))) {
        return prev;
      }
      return prev + key;
    });
  };

  const handleCommit = async () => {
    if (!group || !ledger) return;
    if (!calcResult.ok || calcResult.minor <= 0) {
      setFeedback('Enter an amount first (e.g. 350+150).');
      return;
    }
    if (!selectedPayerId) {
      setPayerError(true);
      setFeedback(mode === 'deposit' ? 'Tap who deposited money.' : 'Tap who paid above.');
      return;
    }

    const amountMinor = calcResult.minor;
    const now = new Date().toISOString();

    if (mode === 'deposit') {
      const entry: GroupEntry = {
        id: generateUuidV4(),
        groupId: group.id,
        operationId: generateUuidV4(),
        type: 'deposit',
        title: note.trim() || `${memberName(selectedPayerId)} deposit`,
        category: 'Deposit',
        note: note.trim(),
        amountMinor,
        currencyCode: group.currencyCode,
        splitMethod: 'equal',
        payers: [],
        splits: [],
        fromMemberId: selectedPayerId,
        toMemberId: null,
        reversesEntryId: null,
        sponsorAllocations: [],
        occurredAt: now,
        effectiveDate: now.slice(0, 10),
        createdBy: group.managerMemberId,
        createdAt: now,
        revision: 1,
        disputed: false,
        reversed: false,
      };
      const recentPayerIds = [selectedPayerId, ...(group.recentPayerIds ?? []).filter((x) => x !== selectedPayerId)].slice(0, 8);
      await persist({ ...group, currencyLocked: true, recentPayerIds, entries: [entry, ...group.entries] });
      setReceipt({
        entryId: entry.id,
        label: `Deposit ${formatMinor(amountMinor, group.currencyCode, { hideZeroDecimals: true })} · ${memberName(selectedPayerId)}`,
      });
    } else {
      if (effectiveSplitIds.length === 0) {
        setFeedback('Select at least one person in Split.');
        return;
      }
      if (selectedPayerId === FUND_PAYER_ID && amountMinor > ledger.fundCashMinor) {
        setFeedback(
          `Fund only has ${formatMinor(ledger.fundCashMinor, group.currencyCode, { hideZeroDecimals: true })}.`
        );
        return;
      }
      const catLabel = selectedCategory || 'Uncategorized';
      const entry: GroupEntry = {
        id: generateUuidV4(),
        groupId: group.id,
        operationId: generateUuidV4(),
        type: selectedPayerId === FUND_PAYER_ID ? 'fund_expense' : 'personal_expense',
        title: note.trim() || catLabel,
        category: catLabel,
        note: note.trim(),
        amountMinor,
        currencyCode: group.currencyCode,
        splitMethod: effectiveSplitIds.length === activeParticipants.length ? 'equal' : 'selected',
        payers: [{ payerId: selectedPayerId, amountMinor }],
        splits: splitEqual(amountMinor, effectiveSplitIds),
        fromMemberId: null,
        toMemberId: null,
        reversesEntryId: null,
        sponsorAllocations: [],
        occurredAt: now,
        effectiveDate: now.slice(0, 10),
        createdBy: group.managerMemberId,
        createdAt: now,
        revision: 1,
        disputed: false,
        reversed: false,
      };
      const recentPayerIds =
        selectedPayerId === FUND_PAYER_ID
          ? group.recentPayerIds ?? []
          : [selectedPayerId, ...(group.recentPayerIds ?? []).filter((x) => x !== selectedPayerId)].slice(0, 8);
      await persist({ ...group, currencyLocked: true, recentPayerIds, entries: [entry, ...group.entries] });
      setReceipt({
        entryId: entry.id,
        label: `${formatMinor(amountMinor, group.currencyCode, { hideZeroDecimals: true })} · ${catLabel} · ${memberName(selectedPayerId)}`,
      });
    }

    // Reset calculator state cleanly (Paid By MUST reset after posting!)
    setExpr('');
    setSelectedPayerId(null);
    setSelectedCategory('');
    setNote('');
    setSplitIds(null);
    setPayerError(false);
    setMode('spend');
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
  };

  const reverseEntry = async (entry: GroupEntry) => {
    if (!group || !ledger || !isManager || isArchived || entry.reversed || entry.type === 'reversal') return;
    if ((entry.type === 'deposit' || entry.type === 'external_income') && ledger.fundCashMinor - entry.amountMinor < 0) {
      setFeedback('Cannot reverse deposit: shared fund balance would become negative.');
      return;
    }
    const now = new Date().toISOString();
    const reversal: GroupEntry = {
      id: generateUuidV4(),
      groupId: group.id,
      operationId: generateUuidV4(),
      type: 'reversal',
      title: `Reversed: ${entry.title}`,
      category: 'Correction',
      note: 'Audit-preserving reversal',
      amountMinor: entry.amountMinor,
      currencyCode: group.currencyCode,
      splitMethod: 'equal',
      payers: [],
      splits: [],
      fromMemberId: null,
      toMemberId: null,
      reversesEntryId: entry.id,
      sponsorAllocations: [],
      occurredAt: now,
      effectiveDate: now.slice(0, 10),
      createdBy: group.managerMemberId,
      createdAt: now,
      revision: 1,
      disputed: false,
      reversed: false,
    };
    const entries = [
      reversal,
      ...group.entries.map((e) => (e.id === entry.id ? { ...e, reversed: true } : e)),
    ];
    await persist({ ...group, entries });
    if (receipt?.entryId === entry.id) setReceipt(null);
  };

  const addMember = useCallback(async () => {
    if (!group || !isManager || isArchived) return;
    const name = newMemberName.trim().slice(0, 40);
    if (!name) {
      addMemberRef.current?.focus();
      return;
    }
    if (group.members.some((m) => m.active && m.displayName.toLowerCase() === name.toLowerCase())) {
      setFeedback(`"${name}" is already a member.`);
      addMemberRef.current?.focus();
      return;
    }
    const now = new Date().toISOString();
    const m: GroupMember = {
      id: generateUuidV4(),
      groupId: group.id,
      userId: null,
      displayName: name,
      role: 'guest',
      includeInExpenses: true,
      active: true,
      joinedAt: now,
      leftAt: null,
    };
    await persist({ ...group, members: [...group.members, m] });
    setNewMemberName('');
    setTimeout(() => addMemberRef.current?.focus(), 0);
  }, [group, newMemberName, persist]);

  const regenerateCode = async () => {
    if (!group || !isManager || isArchived) return;
    await persist({ ...group, joinCode: generateGroupJoinCode(), joinCodeEnabled: true });
  };

  const toggleJoinCode = async () => {
    if (!group || !isManager || isArchived) return;
    await persist({ ...group, joinCodeEnabled: !(group.joinCodeEnabled !== false) });
  };

  const saveQuickCategory = async () => {
    if (!group || !isManager || isArchived) return;
    const trimmed = customCatInput.trim().slice(0, 20);
    if (!trimmed) return;
    const next = [...quickCategories.filter((c) => c.toLowerCase() !== trimmed.toLowerCase()), trimmed].slice(-4);
    await persist({ ...group, quickCategories: next });
    setCustomCatInput('');
  };

  const removeQuickCategory = async (cat: string) => {
    if (!group || !isManager || isArchived) return;
    const next = quickCategories.filter((c) => c !== cat);
    await persist({ ...group, quickCategories: next.length ? next : undefined });
  };

  const commitSettlement = async () => {
    if (!group || !isManager || isArchived) return;
    const res = evaluatePost(settleAmount);
    if (!res.ok || res.minor <= 0 || !settleFromId || !settleToId || settleFromId === settleToId) {
      setFeedback('Pick two different members and a valid amount.');
      return;
    }
    const now = new Date().toISOString();
    const entry: GroupEntry = {
      id: generateUuidV4(),
      groupId: group.id,
      operationId: generateUuidV4(),
      type: 'settlement',
      title: `Settlement: ${memberName(settleFromId)} → ${memberName(settleToId)}`,
      category: 'Settlement',
      note: '',
      amountMinor: res.minor,
      currencyCode: group.currencyCode,
      splitMethod: 'equal',
      payers: [],
      splits: [],
      fromMemberId: settleFromId,
      toMemberId: settleToId,
      reversesEntryId: null,
      sponsorAllocations: [],
      occurredAt: now,
      effectiveDate: now.slice(0, 10),
      createdBy: group.managerMemberId,
      createdAt: now,
      revision: 1,
      disputed: false,
      reversed: false,
    };
    await persist({ ...group, currencyLocked: true, entries: [entry, ...group.entries] });
    setSheet(null);
  };

  const submitIssue = async () => {
    if (!group || isArchived) return;
    const cleanTitle = issueTitle.trim().slice(0, 100);
    if (!cleanTitle) return;
    const now = new Date().toISOString();
    const actorMember =
      group.members.find((m) => owner !== null && m.userId === owner) ??
      group.members.find((m) => m.id === group.managerMemberId);
    const nextCaseNum = Math.max(0, ...group.issues.map((i) => i.caseNumber)) + 1;
    const iss: GroupIssue = {
      id: generateUuidV4(),
      groupId: group.id,
      entryId: issueEntryId,
      caseNumber: nextCaseNum,
      type: 'incorrect_amount',
      title: cleanTitle,
      description: issueNote.trim().slice(0, 500),
      expectedAmountMinor: null,
      createdByMemberId: actorMember?.id ?? group.managerMemberId,
      createdByUserId: owner,
      status: 'open',
      resolvedAt: null,
      comments: [],
      createdAt: now,
      updatedAt: now,
    };
    const entries = group.entries.map((e) => (e.id === issueEntryId ? { ...e, disputed: true } : e));
    await persist({ ...group, entries, issues: [iss, ...group.issues] });
    setSheet(null);
    setTab('balances');
  };

  const resolveIssue = async (issue: GroupIssue) => {
    if (!group || isArchived) return;
    const actorMemberId = group.members.find((m) => owner !== null && m.userId === owner)?.id;
    const isCreator = owner
      ? issue.createdByUserId === owner
      : issue.createdByMemberId === (actorMemberId ?? group.managerMemberId);
    if (!isCreator) {
      setFeedback('Only the issue creator can mark it resolved.');
      return;
    }
    const now = new Date().toISOString();
    await persist({
      ...group,
      issues: group.issues.map((i) =>
        i.id === issue.id ? { ...i, status: 'resolved', resolvedAt: now, updatedAt: now } : i
      ),
    });
  };

  const exportStatement = async () => {
    if (!group || !ledger) return;
    const csvSafe = (val: string) => {
      const safe = /^[=+\-@]/.test(val) ? `'${val}` : val;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = [
      `Spendivity Group Statement: ${group.name} (${group.currencyCode})`,
      `Total Expenses: ${formatMinor(ledger.totalExpensesMinor, group.currencyCode)}`,
      `Shared Fund Left: ${formatMinor(ledger.fundCashMinor, group.currencyCode)}`,
      `Average / Person: ${formatMinor(ledger.averagePerParticipantMinor, group.currencyCode)}`,
      '',
      'Member,Deposits,Paid,Share,Net Claim',
      ...ledger.members.map(
        (m) =>
          `${csvSafe(m.displayName)},${(m.depositsMinor / 100).toFixed(2)},${(m.personalPaidMinor / 100).toFixed(2)},${(m.shareMinor / 100).toFixed(2)},${(m.claimMinor / 100).toFixed(2)}`
      ),
    ];
    await Share.share({ message: lines.join('\n'), title: `${group.name} Statement` }).catch(() => undefined);
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: theme.textSecondary }}>Loading group...</Text>
      </SafeAreaView>
    );
  }

  if (!group || !ledger) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 }}>
        <Text style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '700' }}>Group not found</Text>
        <Pressable onPress={() => router.replace('/groups')} style={[styles.primaryBtn, { backgroundColor: theme.accent, paddingHorizontal: 20 }]}>
          <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Back to Groups</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const myRow = ledger.members.find((m) => m.memberId === group.managerMemberId);
  const myClaim = myRow?.claimMinor ?? 0;
  const isArchived = group.status === 'archived' || group.status === 'archived_unresolved';
  const showAmount = calcResult.ok && calcResult.minor > 0;
  const perPersonPreview =
    showAmount && mode === 'spend' && effectiveSplitIds.length > 0
      ? (() => {
          const n = effectiveSplitIds.length;
          const prefix = calcResult.minor % n !== 0 ? '~' : '';
          return `${prefix}${formatMinor(Math.floor(calcResult.minor / n), group.currencyCode, { hideZeroDecimals: true })}`;
        })()
      : null;

  const summaryCard = (
    <Pressable
      onPress={() => setTab('balances')}
      style={[
        styles.summaryCard,
        {
          backgroundColor: theme.isDark ? '#12221C' : '#E7F8F0',
          borderColor: theme.isDark ? 'rgba(16, 185, 129, 0.25)' : 'rgba(5, 150, 105, 0.16)',
        },
      ]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View>
          <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>TOTAL EXPENSE</Text>
          <Text style={{ color: theme.textPrimary, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
            {formatMinor(ledger.totalExpensesMinor, group.currencyCode, { hideZeroDecimals: true })}
          </Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>AVG / FUND</Text>
          <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
            {formatMinor(ledger.averagePerParticipantMinor, group.currencyCode, { hideZeroDecimals: true })}
            {' · '}
            <Text style={{ color: theme.accent }}>
              {formatMinor(ledger.fundCashMinor, group.currencyCode, { hideZeroDecimals: true })}
            </Text>
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
            {myClaim > 0 ? 'GET BACK' : myClaim < 0 ? 'YOU OWE' : 'STATUS'}
          </Text>
          <Text
            style={{
              color: myClaim > 0 ? theme.income : myClaim < 0 ? theme.expense : theme.textSecondary,
              fontSize: 14,
              fontWeight: '800',
              fontVariant: ['tabular-nums'],
            }}
          >
            {myClaim === 0 ? 'Settled' : formatMinor(Math.abs(myClaim), group.currencyCode, { hideZeroDecimals: true })}
          </Text>
        </View>
      </View>
    </Pressable>
  );

  const navStrip = (
    <View style={[styles.navRow, { borderTopColor: theme.border }]}>
      {([
        ['history', 'time-outline', 'History'],
        ['balances', 'pie-chart-outline', 'Balances'],
        ['members', 'people-outline', 'Members'],
        ['menu', 'menu-outline', 'Menu'],
      ] as const).map(([key, icon, lbl]) => {
        const active = tab === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            onPress={() => (key === 'menu' ? setSheet('menu') : setTab(key === tab && key !== 'history' ? 'calc' : key))}
            style={styles.navBtn}
          >
            <Ionicons name={icon} size={19} color={active ? theme.accent : theme.textPrimary} />
            <Text style={{ fontSize: 10.5, fontWeight: '700', color: active ? theme.accent : theme.textPrimary }}>
              {lbl}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const renderCalculator = () => (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingBottom: 8, gap: 4 }}>
      <View style={{ width: '100%', maxWidth: 440, gap: isLandscape ? 4 : 8 }}>
        {summaryCard}

        {/* PAID BY * (Explicit selection required!) */}
        <View style={{ gap: 4 }}>
          <Text
            style={{
              fontSize: 10.5,
              fontWeight: '800',
              letterSpacing: 0.6,
              color: payerError ? theme.expense : theme.textMuted,
            }}
          >
            {mode === 'deposit' ? 'DEPOSITED BY *' : 'PAID BY *'}{' '}
            {payerError ? '— TAP WHO PAID' : ''}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {mode === 'spend' && ledger.fundCashMinor > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSelectedPayerId(FUND_PAYER_ID);
                  setPayerError(false);
                }}
                style={[
                  styles.payerChip,
                  {
                    backgroundColor: selectedPayerId === FUND_PAYER_ID ? theme.accent : theme.keyBg,
                    borderColor: payerError ? theme.expense : selectedPayerId === FUND_PAYER_ID ? theme.accent : 'transparent',
                  },
                ]}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: selectedPayerId === FUND_PAYER_ID ? '#FFFFFF' : theme.accent }}>
                  Fund ({formatMinor(ledger.fundCashMinor, group.currencyCode, { hideZeroDecimals: true })})
                </Text>
              </Pressable>
            ) : null}
            {orderedMembers.map((m) => {
              const active = selectedPayerId === m.id;
              return (
                <Pressable
                  key={m.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setSelectedPayerId(m.id);
                    setPayerError(false);
                  }}
                  style={[
                    styles.payerChip,
                    {
                      backgroundColor: active ? theme.accent : theme.keyBg,
                      borderColor: payerError && !selectedPayerId ? theme.expense : active ? theme.accent : 'transparent',
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: active ? '#FFFFFF' : theme.textPrimary }}>
                    {m.displayName}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Expression + Result + Live Split Preview */}
        <View style={{ alignItems: 'flex-end', minHeight: isLandscape ? 54 : 76, justifyContent: 'flex-end' }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: showAmount && /[-+*/]/.test(expr) ? 22 : 42,
              fontWeight: '600',
              fontVariant: ['tabular-nums'],
              color: theme.textPrimary,
            }}
          >
            {(expr || '0').replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−')}
          </Text>
          {showAmount && /[-+*/]/.test(expr) ? (
            <Text style={{ fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'], color: theme.textPrimary }}>
              {formatMinor(calcResult.minor, group.currencyCode, { hideZeroDecimals: true })}
            </Text>
          ) : null}
        </View>

        {/* Meta / Receipt / Live Split Preview row */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 24, gap: 6 }}>
          {receipt && !expr ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 }}>
              <Text numberOfLines={1} style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '700', flex: 1 }}>
                {receipt.label}
              </Text>
              <Pressable
                onPress={() => {
                  const hit = group.entries.find((e) => e.id === receipt.entryId);
                  if (hit) void reverseEntry(hit);
                }}
              >
                <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '800' }}>Undo</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Pressable onPress={() => setSheet('note')} style={{ flexShrink: 1 }}>
                <Text numberOfLines={1} style={{ color: feedback ? theme.expense : theme.textSecondary, fontSize: 12, fontWeight: '600' }}>
                  {feedback || (note ? `Note: ${note}` : '+ Note')}
                </Text>
              </Pressable>
              {mode === 'spend' ? (
                <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                  {effectiveSplitIds.length} member{effectiveSplitIds.length === 1 ? '' : 's'}
                  {perPersonPreview ? ` · ${perPersonPreview}/person` : ''}
                </Text>
              ) : (
                <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>
                  Deposit mode (not expense)
                </Text>
              )}
            </>
          )}
        </View>
      </View>

      {/* Bottom block: Quick categories + Nav + Keypad */}
      <View style={{ width: '100%', maxWidth: 440, gap: keyGap }}>
        {mode === 'spend' ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {quickCategories.map((cat, idx) => {
              const active = selectedCategory === cat;
              const tint = quickTints[idx % 4]!;
              return (
                <Pressable
                  key={cat}
                  accessibilityRole="button"
                  onPress={() => setSelectedCategory(active ? '' : cat)}
                  style={[
                    styles.catPill,
                    { backgroundColor: active ? tint.activeBg : tint.bg },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{ fontSize: 12, fontWeight: active ? '700' : '600', color: active ? '#FFFFFF' : tint.text }}
                  >
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() => setSheet('categories')}
              style={[styles.catPill, { backgroundColor: quickTints[4]!.bg }]}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: quickTints[4]!.text }}>More</Text>
            </Pressable>
          </View>
        ) : null}

        {navStrip}

        {/* Keypad */}
        {KEY_ROWS.map((row) => (
          <View key={row[0]} style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
            {row.map((key, col) => {
              const isCommit = key === 'COMMIT';
              const isSplit = key === 'SPLIT';
              const isDepositKey = key === 'DEPOSIT';
              const bg = isCommit
                ? mode === 'deposit'
                  ? '#A4F2BF'
                  : '#FF947F'
                : isDepositKey && mode === 'deposit'
                  ? '#A4F2BF'
                  : isSplit
                    ? theme.keyOpBg
                    : col === 3
                      ? theme.keyOpBg
                      : theme.keyBg;
              const fg = isCommit || (isDepositKey && mode === 'deposit')
                ? '#101010'
                : col === 3 || key === 'CLEAR' || isDepositKey || isSplit
                  ? theme.accent
                  : theme.textPrimary;
              const label =
                key === 'CLEAR'
                  ? 'AC'
                  : key === 'BACKSPACE'
                    ? '⌫'
                    : key === 'DEPOSIT'
                      ? 'Dep'
                      : key === 'SPLIT'
                        ? 'Split'
                        : key === 'COMMIT'
                          ? mode === 'deposit'
                            ? 'Deposit'
                            : 'Spend'
                          : key === '/'
                            ? '÷'
                            : key === '*'
                              ? '×'
                              : key === '-'
                                ? '−'
                                : key;

              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  disabled={isArchived}
                  onPress={() => commitKey(key)}
                  style={({ pressed }) => ({
                    width: keySize,
                    height: keySize,
                    borderRadius: keySize / 2,
                    backgroundColor: bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.78 : isArchived ? 0.45 : 1,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  })}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{
                      fontSize:
                        isCommit || isSplit || isDepositKey
                          ? keySize * 0.22
                          : key === 'CLEAR'
                            ? keySize * 0.32
                            : keySize * 0.42,
                      fontWeight: isCommit || isSplit || isDepositKey ? '700' : '500',
                      fontVariant: ['tabular-nums'],
                      color: fg,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Header */}
      <View style={[styles.topBar, { borderBottomColor: theme.border }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => (tab !== 'calc' && isManager ? setTab('calc') : router.back())}
          style={[styles.pillNav, { backgroundColor: theme.keyBg }]}
        >
          <Ionicons name="chevron-back" size={17} color={theme.textPrimary} />
          <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 12.5 }}>
            {tab !== 'calc' && isManager ? 'Calc' : 'Groups'}
          </Text>
        </Pressable>
        <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 6 }}>
          <Text numberOfLines={1} style={{ color: theme.textPrimary, fontSize: 15.5, fontWeight: '800' }}>
            {group.name}
          </Text>
          <Text style={{ color: theme.textMuted, fontSize: 11 }}>
            {group.members.length} members · {group.mode === 'local' ? 'On this phone' : 'Shared'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Group menu"
          onPress={() => setSheet('menu')}
          style={[styles.iconBtn, { backgroundColor: theme.keyBg }]}
        >
          <Ionicons name="ellipsis-vertical" size={18} color={theme.textPrimary} />
        </Pressable>
      </View>

      {tab === 'calc' && isManager ? (
        renderCalculator()
      ) : (
        <>
          <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 30 }}>
            {summaryCard}

            {tab === 'history' || (tab === 'calc' && !isManager) ? (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '800' }}>
                  Activity Ledger ({group.entries.length})
                </Text>
                <TextInput
                  value={historySearch}
                  onChangeText={setHistorySearch}
                  placeholder="Search entries, category, or payer..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated, paddingVertical: 8 }]}
                />
                {group.entries.length === 0 ? (
                  <Text style={{ color: theme.textMuted, fontSize: 13 }}>No entries yet.</Text>
                ) : (
                  group.entries
                    .filter((e) => {
                      const q = historySearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        e.title.toLowerCase().includes(q) ||
                        e.category.toLowerCase().includes(q) ||
                        e.note.toLowerCase().includes(q) ||
                        memberName(e.payers[0]?.payerId ?? e.fromMemberId).toLowerCase().includes(q)
                      );
                    })
                    .map((entry) => (
                    <View key={entry.id} style={[styles.row, { borderTopColor: theme.border, flexDirection: 'column', alignItems: 'stretch', gap: 5 }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{
                              color: entry.reversed ? theme.textMuted : theme.textPrimary,
                              fontWeight: '700',
                              fontSize: 13.5,
                              textDecorationLine: entry.reversed ? 'line-through' : 'none',
                            }}
                          >
                            {entry.title}
                          </Text>
                          <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                            {entry.type.replace('_', ' ')} · {entry.effectiveDate}
                            {entry.type === 'deposit' ? ` · From ${memberName(entry.fromMemberId)}` : ''}
                            {entry.type === 'settlement' ? ` · ${memberName(entry.fromMemberId)} → ${memberName(entry.toMemberId)}` : ''}
                            {entry.payers[0] ? ` · Paid by ${memberName(entry.payers[0].payerId)}` : ''}
                          </Text>
                        </View>
                        <Text style={{ color: entry.type === 'deposit' ? theme.accent : theme.textPrimary, fontWeight: '800', fontSize: 14, fontVariant: ['tabular-nums'] }}>
                          {formatMinor(entry.amountMinor, group.currencyCode, { hideZeroDecimals: true })}
                        </Text>
                      </View>
                      {!entry.reversed && entry.type !== 'reversal' ? (
                        <View style={{ flexDirection: 'row', gap: 14 }}>
                          <Pressable
                            onPress={() => {
                              setIssueEntryId(entry.id);
                              setIssueTitle(`Question: ${entry.title}`);
                              setIssueNote('');
                              setSheet('issue');
                            }}
                          >
                            <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '700' }}>Raise issue</Text>
                          </Pressable>
                          {isManager && !isArchived ? (
                            <Pressable onPress={() => void reverseEntry(entry)}>
                              <Text style={{ color: theme.expense, fontSize: 12, fontWeight: '700' }}>Reverse</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  ))
                )}
              </View>
            ) : null}

            {tab === 'balances' ? (
              <>
                <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '800' }}>Suggested Settlements</Text>
                  {ledger.suggestedTransfers.length === 0 ? (
                    <Text style={{ color: theme.income, fontSize: 13, fontWeight: '600' }}>Everyone is settled!</Text>
                  ) : (
                    ledger.suggestedTransfers.map((tr, idx) => (
                      <View key={idx} style={[styles.row, { borderTopColor: theme.border }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' }}>
                            {tr.fromName} → {tr.toName}
                          </Text>
                          <Text style={{ color: theme.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] }}>
                            {formatMinor(tr.amountMinor, group.currencyCode, { hideZeroDecimals: true })}
                          </Text>
                        </View>
                        {isManager && !isArchived ? (
                          <Pressable
                            onPress={() => {
                              setSettleFromId(tr.fromMemberId);
                              setSettleToId(tr.toMemberId);
                              setSettleAmount(String(tr.amountMinor / 100));
                              setSheet('settle');
                            }}
                            style={[styles.smallBtn, { backgroundColor: theme.accent }]}
                          >
                            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Mark Paid</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))
                  )}
                </View>

                <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '800' }}>Member Breakdown</Text>
                  {ledger.members.map((m) => (
                    <View key={m.memberId} style={[styles.row, { borderTopColor: theme.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' }}>{m.displayName}</Text>
                        <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                          Paid {formatMinor(m.personalPaidMinor, group.currencyCode, { hideZeroDecimals: true })}
                          {m.depositsMinor > 0 ? ` · Dep ${formatMinor(m.depositsMinor, group.currencyCode, { hideZeroDecimals: true })}` : ''}
                          {` · Share ${formatMinor(m.shareMinor, group.currencyCode, { hideZeroDecimals: true })}`}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: m.claimMinor > 0 ? theme.income : m.claimMinor < 0 ? theme.expense : theme.textSecondary,
                          fontWeight: '800',
                          fontSize: 13,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {m.claimMinor > 0
                          ? `Gets ${formatMinor(m.claimMinor, group.currencyCode, { hideZeroDecimals: true })}`
                          : m.claimMinor < 0
                            ? `Owes ${formatMinor(-m.claimMinor, group.currencyCode, { hideZeroDecimals: true })}`
                            : 'Settled'}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '800' }}>
                    Issues ({group.issues.length})
                  </Text>
                  {group.issues.length === 0 ? (
                    <Text style={{ color: theme.textMuted, fontSize: 13 }}>No issues raised.</Text>
                  ) : (
                    group.issues.map((iss) => (
                      <View key={iss.id} style={[styles.row, { borderTopColor: theme.border }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
                            #{iss.caseNumber} · {iss.title}
                          </Text>
                          <Text style={{ color: iss.status === 'resolved' ? theme.income : theme.warning, fontSize: 11.5, fontWeight: '600' }}>
                            {iss.status === 'resolved' ? 'Resolved by creator' : 'Open'}
                          </Text>
                        </View>
                        {iss.status !== 'resolved' ? (
                          <Pressable onPress={() => void resolveIssue(iss)} style={[styles.smallBtn, { backgroundColor: theme.keyBg }]}>
                            <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>Resolve</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))
                  )}
                </View>
              </>
            ) : null}

            {tab === 'members' ? (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={{ gap: 8, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                        GROUP JOIN CODE {group.joinCodeEnabled === false ? '(DISABLED)' : ''}
                      </Text>
                      <Text style={{ color: group.joinCodeEnabled === false ? theme.textMuted : theme.accent, fontSize: 22, fontWeight: '800', letterSpacing: 3 }}>
                        {group.joinCode ?? '------'}
                      </Text>
                    </View>
                    <Pressable
                      disabled={!group.joinCode || group.joinCodeEnabled === false || isArchived || (Boolean(group.joinCodeExpiresAt) && new Date(group.joinCodeExpiresAt!).getTime() < Date.now())}
                      onPress={() => {
                        if (!group.joinCode || group.joinCodeEnabled === false) return;
                        void Share.share({
                          message: `Join my Spendivity group "${group.name}" using code: ${group.joinCode}`,
                        }).catch(() => undefined);
                      }}
                      style={[
                        styles.smallBtn,
                        {
                          backgroundColor: theme.accent,
                          opacity: !group.joinCode || group.joinCodeEnabled === false || isArchived ? 0.45 : 1,
                        },
                      ]}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }}>Share</Text>
                    </Pressable>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable disabled={!isManager || isArchived} onPress={() => void regenerateCode()} style={[styles.smallBtn, { backgroundColor: theme.keyBg, opacity: !isManager || isArchived ? 0.45 : 1 }]}>
                      <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '700' }}>Regenerate</Text>
                    </Pressable>
                    <Pressable disabled={!isManager || isArchived || !group.joinCode} onPress={() => void toggleJoinCode()} style={[styles.smallBtn, { backgroundColor: theme.keyBg, opacity: !isManager || isArchived || !group.joinCode ? 0.45 : 1 }]}>
                      <Text style={{ color: group.joinCodeEnabled === false ? theme.accent : theme.expense, fontSize: 12, fontWeight: '700' }}>
                        {group.joinCodeEnabled === false ? 'Enable Code' : 'Disable Code'}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '800' }}>
                  Members ({group.members.length})
                </Text>
                {group.members.map((m) => (
                  <View key={m.id} style={[styles.row, { borderTopColor: theme.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' }}>
                        {m.displayName} {m.role === 'manager' ? '(Manager)' : ''}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                        {m.userId ? 'Linked account' : 'Local participant'} · {m.includeInExpenses ? 'In splits' : 'Observer'}
                      </Text>
                    </View>
                  </View>
                ))}
                {isManager && !isArchived ? (
                  <View style={{ flexDirection: 'row', gap: 8, paddingTop: 8 }}>
                    <TextInput
                      ref={addMemberRef}
                      value={newMemberName}
                      onChangeText={setNewMemberName}
                      placeholder="Add member name..."
                      placeholderTextColor={theme.textMuted}
                      submitBehavior="submit"
                      onSubmitEditing={() => void addMember()}
                      style={[styles.input, { flex: 1, color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
                    />
                    <Pressable onPress={() => void addMember()} style={[styles.smallBtn, { backgroundColor: theme.accent, paddingHorizontal: 16 }]}>
                      <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Add</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
          <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>{navStrip}</View>
        </>
      )}

      {/* Lightweight Utility Sheets */}
      <Modal visible={sheet !== null} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.textPrimary, fontSize: 17, fontWeight: '800' }}>
                {sheet === 'split'
                  ? 'Split Between'
                  : sheet === 'note'
                    ? 'Add Note'
                    : sheet === 'categories'
                      ? 'Quick Categories'
                      : sheet === 'settle'
                        ? 'Record Settlement'
                        : sheet === 'issue'
                          ? 'Raise Issue'
                          : 'Group Menu'}
              </Text>
              <Pressable onPress={() => setSheet(null)}>
                <Ionicons name="close" size={22} color={theme.textSecondary} />
              </Pressable>
            </View>

            {sheet === 'split' ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.textSecondary, fontSize: 12.5 }}>
                  Default splits equally among all active members. Tap names to include/exclude for this expense:
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {activeParticipants.map((m) => {
                    const on = effectiveSplitIds.includes(m.id);
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => {
                          const base = effectiveSplitIds;
                          const next = base.includes(m.id) ? base.filter((x) => x !== m.id) : [...base, m.id];
                          setSplitIds(next);
                        }}
                        style={[styles.payerChip, { backgroundColor: on ? theme.income : theme.keyBg, borderColor: 'transparent' }]}
                      >
                        <Text style={{ color: on ? '#0B0C0F' : theme.textSecondary, fontWeight: '700', fontSize: 13 }}>
                          {m.displayName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable onPress={() => setSheet(null)} style={[styles.primaryBtn, { backgroundColor: theme.accent }]}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Done ({effectiveSplitIds.length} selected)</Text>
                </Pressable>
              </View>
            ) : null}

            {sheet === 'note' ? (
              <View style={{ gap: 10 }}>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  maxLength={240}
                  autoFocus
                  placeholder="Optional note (e.g. Ferry ticket)"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
                />
                <Pressable onPress={() => setSheet(null)} style={[styles.primaryBtn, { backgroundColor: theme.accent }]}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Save Note</Text>
                </Pressable>
              </View>
            ) : null}

            {sheet === 'categories' ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                  Customize up to 4 quick categories for this group only:
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {quickCategories.map((c) => (
                    <Pressable key={c} onPress={() => void removeQuickCategory(c)} style={[styles.payerChip, { backgroundColor: theme.keyBg, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                      <Text style={{ color: theme.textPrimary, fontWeight: '600' }}>{c}</Text>
                      <Ionicons name="close" size={13} color={theme.textMuted} />
                    </Pressable>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={customCatInput}
                    onChangeText={setCustomCatInput}
                    placeholder="New category (e.g. Boat)"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { flex: 1, color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
                  />
                  <Pressable onPress={() => void saveQuickCategory()} style={[styles.smallBtn, { backgroundColor: theme.accent, paddingHorizontal: 16 }]}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Add</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {sheet === 'settle' ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                  {memberName(settleFromId)} → {memberName(settleToId)}
                </Text>
                <TextInput
                  value={settleAmount}
                  onChangeText={setSettleAmount}
                  keyboardType={Platform.OS === 'web' ? 'default' : 'numeric'}
                  placeholder="Amount"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated, fontSize: 16, fontWeight: '700' }]}
                />
                <Pressable onPress={() => void commitSettlement()} style={[styles.primaryBtn, { backgroundColor: theme.accent }]}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Confirm Payment</Text>
                </Pressable>
              </View>
            ) : null}

            {sheet === 'issue' ? (
              <View style={{ gap: 10 }}>
                <TextInput
                  value={issueTitle}
                  onChangeText={setIssueTitle}
                  placeholder="Issue title"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
                />
                <TextInput
                  value={issueNote}
                  onChangeText={setIssueNote}
                  multiline
                  placeholder="Explain what looks wrong..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { minHeight: 72, color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
                />
                <Pressable onPress={() => void submitIssue()} style={[styles.primaryBtn, { backgroundColor: theme.accent }]}>
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Submit Issue</Text>
                </Pressable>
              </View>
            ) : null}

            {sheet === 'menu' ? (
              <View style={{ gap: 8 }}>
                {isManager && !isArchived ? (
                  <Pressable onPress={() => setSheet('categories')} style={[styles.menuRow, { borderColor: theme.border }]}>
                    <Ionicons name="pricetags-outline" size={18} color={theme.accent} />
                    <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 14 }}>Edit Quick Categories</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => { setSheet(null); void exportStatement(); }} style={[styles.menuRow, { borderColor: theme.border }]}>
                  <Ionicons name="share-outline" size={18} color={theme.textPrimary} />
                  <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 14 }}>Export Statement</Text>
                </Pressable>
                {isManager ? (
                  <Pressable
                    onPress={() => {
                      const check = canCloseGroupCleanly(group);
                      void persist({ ...group, status: isArchived ? 'active' : check.ok ? 'archived' : 'archived_unresolved' });
                      setSheet(null);
                    }}
                    style={[styles.menuRow, { borderColor: theme.border }]}
                  >
                    <Ionicons name="archive-outline" size={18} color={theme.expense} />
                    <Text style={{ color: theme.expense, fontWeight: '700', fontSize: 14 }}>
                      {isArchived ? 'Reopen Group' : 'Archive / Close Group'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, gap: 8 },
  pillNav: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  iconBtn: { width: 34, height: 34, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  summaryCard: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  payerChip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  catPill: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 7, paddingHorizontal: 4, borderRadius: 999 },
  navRow: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 4, paddingBottom: 2 },
  navBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, gap: 1 },
  card: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, gap: 8 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  primaryBtn: { borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 13, paddingHorizontal: 14, paddingVertical: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
});
