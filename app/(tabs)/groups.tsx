import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDesktopShell } from '@/components/DesktopShell';
import { loadGroups, upsertGroup } from '@/data/groupsStorage';
import { localDay } from '@/domain/calendar';
import { computeGroupLedger } from '@/domain/groups/ledger';
import {
  GROUP_TEMPLATES,
  generateGroupJoinCode,
  normalizeJoinCode,
  type Group,
  type GroupMember,
  type GroupTemplate,
} from '@/domain/groups/types';
import { formatMinor } from '@/domain/money';
import { generateUuidV4 } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

function templateMeta(id: GroupTemplate) {
  return GROUP_TEMPLATES.find((t) => t.id === id) ?? GROUP_TEMPLATES[0]!;
}

export default function GroupsScreen() {
  const theme = useSpendlyTheme();
  const inDesktopShell = useDesktopShell();
  const { user, activeWallet } = useSpendly();
  const owner = user?.id ?? null;

  const [groups, setGroups] = useState<Group[]>([]);
  const [filter, setFilter] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinStatus, setJoinStatus] = useState<string | null>(null);

  // Create Group wizard state
  const [selectedTemplate, setSelectedTemplate] = useState<GroupTemplate>('trip');
  const [groupName, setGroupName] = useState('');
  const [currencyCode, setCurrencyCode] = useState(activeWallet?.currencyCode ?? 'BDT');
  const [budgetText, setBudgetText] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [memberNames, setMemberNames] = useState<string[]>([]);
  const [includeMe, setIncludeMe] = useState(true);
  const [createError, setCreateError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const memberInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const refresh = useCallback(async () => {
    const list = await loadGroups(owner);
    setGroups(list);
  }, [owner]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups
      .filter((g) => {
        const isArchived = g.status === 'archived' || g.status === 'archived_unresolved';
        if (filter === 'active' && isArchived) return false;
        if (filter === 'archived' && !isArchived) return false;
        if (q && !g.name.toLowerCase().includes(q) && !(g.joinCode ?? '').toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [groups, filter, search]);

  const addDraftMember = useCallback(() => {
    const trimmed = memberInput.trim().slice(0, 40);
    if (!trimmed) {
      memberInputRef.current?.focus();
      return;
    }
    const myName = user?.email ? user.email.split('@')[0] || 'Me' : 'Me';
    if (trimmed.toLowerCase() === myName.toLowerCase() && includeMe) {
      setCreateError(`"${trimmed}" is already included as you.`);
      memberInputRef.current?.focus();
      return;
    }
    if (memberNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      setCreateError(`"${trimmed}" is already added.`);
      memberInputRef.current?.focus();
      return;
    }
    setCreateError(null);
    setMemberNames((prev) => [...prev, trimmed]);
    setMemberInput('');
    // Keep keyboard open so multiple members can be added smoothly in one tap each
    setTimeout(() => memberInputRef.current?.focus(), 0);
  }, [memberInput, memberNames, user, includeMe]);

  const resetCreate = () => {
    setSelectedTemplate('trip');
    setGroupName('');
    setCurrencyCode(activeWallet?.currencyCode ?? 'BDT');
    setBudgetText('');
    setMemberInput('');
    setMemberNames([]);
    setIncludeMe(true);
    setCreateError(null);
  };

  const handleCreate = async () => {
    if (busy) return;
    const name = groupName.trim();
    if (!name) {
      setCreateError('Enter a group name.');
      return;
    }
    const cleanCurrency = currencyCode.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(cleanCurrency)) {
      setCreateError('Enter a valid 3-letter currency code (e.g. BDT, USD).');
      return;
    }
    const cleanBudgetRaw = budgetText.replace(/,/g, '').trim();
    let budgetMinor: number | null = null;
    if (cleanBudgetRaw) {
      const budgetVal = Number(cleanBudgetRaw);
      if (!Number.isFinite(budgetVal) || budgetVal <= 0) {
        setCreateError('Budget must be a positive number or left blank.');
        return;
      }
      budgetMinor = Math.round(budgetVal * 100);
    }
    setBusy(true);
    setCreateError(null);
    try {
      const now = new Date().toISOString();
      const groupId = generateUuidV4();
      const myMemberId = generateUuidV4();
      const myName = (user?.email ? user.email.split('@')[0] || 'Me' : 'Me').slice(0, 40);

      const pendingTyped = memberInput.trim().slice(0, 40);
      const allExtraNames =
        pendingTyped &&
        !(includeMe && pendingTyped.toLowerCase() === myName.toLowerCase()) &&
        !memberNames.some((n) => n.toLowerCase() === pendingTyped.toLowerCase())
          ? [...memberNames, pendingTyped]
          : memberNames;

      if (!includeMe && allExtraNames.length === 0) {
        setCreateError('Include yourself or add at least one member to create a group.');
        setBusy(false);
        return;
      }

      const members: GroupMember[] = [
        {
          id: myMemberId,
          groupId,
          userId: owner,
          displayName: myName,
          role: 'manager',
          includeInExpenses: includeMe,
          active: true,
          joinedAt: now,
          leftAt: null,
        },
        ...allExtraNames.map<GroupMember>((n) => ({
          id: generateUuidV4(),
          groupId,
          userId: null,
          displayName: n,
          role: 'guest',
          includeInExpenses: true,
          active: true,
          joinedAt: now,
          leftAt: null,
        })),
      ];

      const meta = templateMeta(selectedTemplate);

      const created: Group = {
        id: groupId,
        name: name.slice(0, 50),
        icon: meta.icon,
        template: selectedTemplate,
        mode: 'local',
        status: 'active',
        joinCode: generateGroupJoinCode(),
        joinCodeEnabled: true,
        joinCodeExpiresAt: null,
        recentPayerIds: [],
        currencyCode: cleanCurrency,
        currencyLocked: false,
        budgetMinor,
        startDate: localDay({ occurredAt: now }),
        endDate: null,
        pinned: false,
        muted: false,
        managerMemberId: myMemberId,
        managerEpoch: 1,
        createdAt: now,
        updatedAt: now,
        members,
        entries: [],
        requests: [],
        issues: [],
      };

      const nextList = await upsertGroup(owner, created);
      setGroups(nextList);
      setCreateOpen(false);
      resetCreate();
      router.push({ pathname: '/group/[id]', params: { id: groupId } });
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : 'Could not create group.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = () => {
    const code = normalizeJoinCode(joinCodeInput);
    if (!code) {
      setJoinStatus('Enter an exact 6-character code (letters A–Z excluding I/O, digits 2–9).');
      return;
    }
    const localMatch = groups.find((g) => g.joinCode?.toUpperCase() === code);
    if (localMatch) {
      if (localMatch.joinCodeEnabled === false) {
        setJoinStatus('This group join code is currently disabled by the manager.');
        return;
      }
      if (localMatch.joinCodeExpiresAt && new Date(localMatch.joinCodeExpiresAt).getTime() < Date.now()) {
        setJoinStatus('This group join code has expired.');
        return;
      }
      setJoinOpen(false);
      setJoinCodeInput('');
      setJoinStatus(null);
      router.push({ pathname: '/group/[id]', params: { id: localMatch.id } });
      return;
    }
    if (!user) {
      setJoinStatus('Sign in from Menu → Account & Sync to join another person’s online group using a code.');
      return;
    }
    setJoinStatus('Code not found on this phone yet. Online group join connects once Supabase migration 0007 is enabled.');
  };

  const togglePin = async (group: Group) => {
    const nextList = await upsertGroup(owner, {
      ...group,
      pinned: !group.pinned,
      updatedAt: new Date().toISOString(),
    });
    setGroups(nextList);
  };

  const maxWidth = inDesktopShell ? 920 : 540;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 40,
        }}
      >
        <View style={{ width: '100%', maxWidth, gap: 14 }}>
          {/* Header */}
          <View style={styles.header}>
            {!inDesktopShell ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Personal Calculator"
                onPress={() => router.navigate('/')}
                style={[styles.backBtn, { backgroundColor: theme.keyBg }]}
              >
                <Ionicons name="chevron-back" size={18} color={theme.textPrimary} />
                <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13 }}>Personal</Text>
              </Pressable>
            ) : <View />}

            <Text style={[styles.title, { color: theme.textPrimary }]}>Groups</Text>

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setJoinCodeInput('');
                  setJoinStatus(null);
                  setJoinOpen(true);
                }}
                style={[styles.joinBtn, { backgroundColor: theme.keyBg, borderColor: theme.border }]}
              >
                <Ionicons name="key-outline" size={15} color={theme.textPrimary} />
                <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 12.5 }}>Join</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  resetCreate();
                  setCreateOpen(true);
                }}
                style={[styles.createBtn, { backgroundColor: theme.accent }]}
              >
                <Ionicons name="add" size={17} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12.5 }}>New</Text>
              </Pressable>
            </View>
          </View>

          {/* Search & Filter */}
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="search-outline" size={18} color={theme.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search groups or join code..."
              placeholderTextColor={theme.textMuted}
              style={{ flex: 1, color: theme.textPrimary, fontSize: 14, paddingVertical: 8 }}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['active', 'archived'] as const).map((tab) => {
              const active = filter === tab;
              return (
                <Pressable
                  key={tab}
                  accessibilityRole="button"
                  onPress={() => setFilter(tab)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? theme.accent : theme.keyBg,
                      borderColor: active ? theme.accent : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#FFFFFF' : theme.textSecondary,
                      fontWeight: '700',
                      fontSize: 13,
                    }}
                  >
                    {tab === 'active' ? 'Active' : 'Archived'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Group List */}
          {visibleGroups.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Ionicons name="people-outline" size={38} color={theme.accent} />
              <Text style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '800', textAlign: 'center' }}>
                {filter === 'active' ? 'Track a trip, a meal or shared bills' : 'No archived groups yet'}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
                {filter === 'active'
                  ? 'Create a local group offline in 15 seconds — or tap Join with a 6-character code to connect to a shared group.'
                  : 'Settled or archived groups appear here as read-only history.'}
              </Text>
              {filter === 'active' ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    resetCreate();
                    setCreateOpen(true);
                  }}
                  style={[styles.emptyCta, { backgroundColor: theme.accent }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>
                    + Create your first group
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            visibleGroups.map((g) => {
              const meta = templateMeta(g.template);
              const ledger = computeGroupLedger(g);
              const myMember =
                g.members.find((m) => owner !== null && m.userId === owner) ??
                g.members.find((m) => m.id === g.managerMemberId);
              const myRow = myMember ? ledger.members.find((m) => m.memberId === myMember.id) : undefined;
              const myClaim = myRow?.claimMinor ?? 0;
              const claimLabel =
                myClaim > 0 ? 'You get' : myClaim < 0 ? 'You owe' : 'Settled';
              const claimColor =
                myClaim > 0 ? theme.income : myClaim < 0 ? theme.expense : theme.textSecondary;

              return (
                <Pressable
                  key={g.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } })}
                  style={[
                    styles.groupCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View
                      style={[
                        styles.iconCircle,
                        { backgroundColor: `${meta.color}1F` },
                      ]}
                    >
                      <Ionicons
                        name={meta.icon as keyof typeof Ionicons.glyphMap}
                        size={22}
                        color={meta.color}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text
                          numberOfLines={1}
                          style={{ color: theme.textPrimary, fontSize: 15.5, fontWeight: '800', flexShrink: 1 }}
                        >
                          {g.name}
                        </Text>
                        {g.pinned ? <Ionicons name="pin" size={13} color={theme.accent} /> : null}
                      </View>
                      <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                        {meta.label} · {g.members.length} members · {g.joinCode ? `Code ${g.joinCode}` : 'Local'}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={g.pinned ? 'Unpin group' : 'Pin group'}
                      hitSlop={10}
                      onPress={(e) => {
                        e.stopPropagation();
                        void togglePin(g);
                      }}
                    >
                      <Ionicons
                        name={g.pinned ? 'pin' : 'pin-outline'}
                        size={18}
                        color={g.pinned ? theme.accent : theme.textMuted}
                      />
                    </Pressable>
                  </View>

                  <View
                    style={[
                      styles.cardStats,
                      { borderTopColor: theme.border },
                    ]}
                  >
                    <View>
                      <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '600' }}>
                        TOTAL EXPENSE
                      </Text>
                      <Text
                        style={{
                          color: theme.textPrimary,
                          fontSize: 15,
                          fontWeight: '800',
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {formatMinor(ledger.totalExpensesMinor, g.currencyCode, { hideZeroDecimals: true })}
                      </Text>
                    </View>
                    {ledger.fundCashMinor !== 0 ? (
                      <View>
                        <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '600' }}>
                          {ledger.fundCashMinor < 0 ? 'FUND DEFICIT' : 'FUND LEFT'}
                        </Text>
                        <Text
                          style={{
                            color: ledger.fundCashMinor < 0 ? theme.expense : theme.accent,
                            fontSize: 15,
                            fontWeight: '800',
                            fontVariant: ['tabular-nums'],
                          }}
                        >
                          {formatMinor(ledger.fundCashMinor, g.currencyCode, { hideZeroDecimals: true })}
                        </Text>
                      </View>
                    ) : null}
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '600' }}>
                        {claimLabel.toUpperCase()}
                      </Text>
                      <Text
                        style={{
                          color: claimColor,
                          fontSize: 15,
                          fontWeight: '800',
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {myClaim === 0
                          ? 'Balanced'
                          : formatMinor(Math.abs(myClaim), g.currencyCode, { hideZeroDecimals: true })}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Create Group Modal — Keyboard-persistent smooth UX */}
      <Modal
        visible={createOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View
            aria-modal={true}
            style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View>
                <Text style={{ color: theme.textPrimary, fontSize: 18, fontWeight: '800' }}>
                  Create Group
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  Private offline group · share later when signed in
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close create group"
                onPress={() => setCreateOpen(false)}
                style={[styles.closeCircle, { backgroundColor: theme.keyBg }]}
              >
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="always"
              contentContainerStyle={{ gap: 14, paddingBottom: 6 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Step 1: Name */}
              <View style={{ gap: 6 }}>
                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>GROUP NAME</Text>
                <TextInput
                  value={groupName}
                  onChangeText={setGroupName}
                  maxLength={50}
                  placeholder="e.g. Saint Martin Tour"
                  placeholderTextColor={theme.textMuted}
                  returnKeyType="next"
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated, fontSize: 15, fontWeight: '600' }]}
                />
              </View>

              {/* Step 2: Template */}
              <View style={{ gap: 6 }}>
                <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>TYPE</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 8 }}>
                  {GROUP_TEMPLATES.map((tpl) => {
                    const selected = selectedTemplate === tpl.id;
                    return (
                      <Pressable
                        key={tpl.id}
                        accessibilityRole="button"
                        onPress={() => setSelectedTemplate(tpl.id)}
                        style={[
                          styles.tplPill,
                          {
                            backgroundColor: selected ? tpl.color : theme.keyBg,
                            borderColor: selected ? tpl.color : theme.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name={tpl.icon as keyof typeof Ionicons.glyphMap}
                          size={15}
                          color={selected ? '#FFFFFF' : tpl.color}
                        />
                        <Text
                          style={{
                            color: selected ? '#FFFFFF' : theme.textPrimary,
                            fontSize: 12.5,
                            fontWeight: '700',
                          }}
                        >
                          {tpl.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Step 3: Currency & Optional Budget */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>CURRENCY</Text>
                  <TextInput
                    value={currencyCode}
                    onChangeText={setCurrencyCode}
                    placeholder="BDT"
                    autoCapitalize="characters"
                    maxLength={3}
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated, fontWeight: '700' }]}
                  />
                </View>
                <View style={{ flex: 2, gap: 6 }}>
                  <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>BUDGET (OPTIONAL)</Text>
                  <TextInput
                    value={budgetText}
                    onChangeText={setBudgetText}
                    placeholder="e.g. 25000"
                    keyboardType={Platform.OS === 'web' ? 'default' : 'numeric'}
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
                  />
                </View>
              </View>

              {/* Step 4: Smooth 1-tap Members Add (keyboard stays open!) */}
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
                    MEMBERS ({memberNames.length + (includeMe ? 1 : 0)})
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setIncludeMe((v) => !v)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                  >
                    <Ionicons
                      name={includeMe ? 'checkbox' : 'square-outline'}
                      size={17}
                      color={includeMe ? theme.accent : theme.textMuted}
                    />
                    <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600' }}>Include me</Text>
                  </Pressable>
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    ref={memberInputRef}
                    value={memberInput}
                    onChangeText={setMemberInput}
                    maxLength={40}
                    placeholder="Type name & tap Add"
                    placeholderTextColor={theme.textMuted}
                    returnKeyType="done"
                    submitBehavior="submit"
                    onSubmitEditing={addDraftMember}
                    style={[styles.input, { flex: 1, color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add member"
                    onPress={addDraftMember}
                    style={[styles.addBtn, { backgroundColor: theme.accent }]}
                  >
                    <Ionicons name="add" size={18} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 }}>Add</Text>
                  </Pressable>
                </View>

                {memberNames.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingTop: 4 }}>
                    {memberNames.map((n) => (
                      <Pressable
                        key={n}
                        onPress={() => setMemberNames((prev) => prev.filter((x) => x !== n))}
                        style={[styles.memberChip, { backgroundColor: theme.keyBg, borderColor: theme.border }]}
                      >
                        <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '600' }}>{n}</Text>
                        <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>

              {createError ? (
                <Text style={{ color: theme.expense, fontSize: 12.5, fontWeight: '600' }}>
                  {createError}
                </Text>
              ) : null}
            </ScrollView>

            {/* Sticky Submit Button */}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void handleCreate()}
              style={[styles.submitBtn, { backgroundColor: theme.accent, opacity: busy ? 0.6 : 1 }]}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' }}>
                {busy ? 'Creating...' : 'Create Group'}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Join Group by Code Modal */}
      <Modal
        visible={joinOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setJoinOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.centerBackdrop}
        >
          <View
            aria-modal={true}
            style={[styles.joinCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.textPrimary, fontSize: 17, fontWeight: '800' }}>
                Join by Code
              </Text>
              <Pressable onPress={() => setJoinOpen(false)}>
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </Pressable>
            </View>
            <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 18 }}>
              Enter the 6-character code shared by the group manager. Members can view all records, suggest expenses, and raise or resolve their own issues.
            </Text>
            <TextInput
              value={joinCodeInput}
              onChangeText={(t) => setJoinCodeInput(t)}
              placeholder="e.g. K7M9P2"
              autoCapitalize="characters"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  color: theme.textPrimary,
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceElevated,
                  fontSize: 20,
                  fontWeight: '800',
                  letterSpacing: 4,
                  textAlign: 'center',
                },
              ]}
            />
            {joinStatus ? (
              <Text style={{ color: theme.warning, fontSize: 12.5, lineHeight: 18 }}>{joinStatus}</Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={handleJoinByCode}
              style={[styles.submitBtn, { backgroundColor: theme.accent }]}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>Join Group</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 999 },
  title: { fontSize: 19, fontWeight: '800' },
  joinBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  createBtn: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  filterPill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  emptyCard: { borderWidth: 1, borderRadius: 20, padding: 28, alignItems: 'center', gap: 10, marginTop: 12 },
  emptyCta: { marginTop: 6, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999 },
  groupCard: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 12 },
  iconCircle: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardStats: { borderTopWidth: 1, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.52)', justifyContent: 'flex-end' },
  centerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  modalCard: { borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, padding: 18, maxHeight: '90%', gap: 12 },
  joinCard: { borderRadius: 22, borderWidth: 1, padding: 18, gap: 12 },
  closeCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  tplPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 11, fontSize: 14 },
  addBtn: { flexDirection: 'row', gap: 4, borderRadius: 13, paddingHorizontal: 15, justifyContent: 'center', alignItems: 'center' },
  memberChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  submitBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
});
