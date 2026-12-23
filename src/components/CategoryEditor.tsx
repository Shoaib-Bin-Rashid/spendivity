import { assignCategory, getSyncMeta } from '@/data/sqlite';
import {
  availableCategories,
  category,
  CATEGORY_COLOR_CHOICES,
  categoryColorLabel,
  categoryIconLabel,
  CATEGORY_ICON_CHOICES,
  catalogKey,
  EMPTY_CATALOG,
  getCategoryStyle,
  getExpenseCategories,
  getIncomeCategories,
  getQuickCategories,
  getSubcategories,
  parseCatalog,
  type Catalog,
} from '@/domain/categories';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

const catalogListeners = new Set<() => void>();
export function notifyCatalogChanged() {
  catalogListeners.forEach((fn) => fn());
}

export function useCatalog() {
  const { user, transactions } = useSpendly();
  const key = catalogKey(user?.id ?? null);
  const [value, set] = useState<{ raw: string | null; catalog: Catalog }>();
  const [error, fail] = useState('');
  const [rev, setRev] = useState(0);

  useEffect(() => {
    const bump = () => setRev((n) => n + 1);
    catalogListeners.add(bump);
    return () => {
      catalogListeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    let current = true;
    if (typeof getSyncMeta !== 'function') {
      set({ raw: null, catalog: EMPTY_CATALOG });
      return;
    }
    void getSyncMeta(key)
      .then((raw) => {
        if (current) set({ raw, catalog: parseCatalog(raw) });
      })
      .catch(() => {
        if (current) fail('Could not load categories.');
      });
    return () => {
      current = false;
    };
  }, [key, rev]);

  const catalog = value?.catalog ?? EMPTY_CATALOG;
  const saveCatalogOnly = useCallback(
    async (updated: Catalog) => {
      const text = JSON.stringify(updated);
      await assignCategory(user?.id ?? null, new Map(), '', {
        value: text,
        expected: value?.raw ?? null,
      });
      set({ catalog: updated, raw: text });
      notifyCatalogChanged();
    },
    [user?.id, value?.raw]
  );

  return {
    value,
    set,
    error,
    fail,
    catalog,
    saveCatalogOnly,
    names: availableCategories(transactions, catalog),
    expenseNames: getExpenseCategories(transactions, catalog),
    incomeNames: getIncomeCategories(transactions, catalog),
    quickCategories: getQuickCategories(catalog),
  };
}

export function CategoryEditor() {
  const { user, transactions, refreshLocal, syncNow } = useSpendly();
  const {
    value,
    set,
    error,
    fail,
    expenseNames,
    incomeNames,
    quickCategories,
  } = useCatalog();
  const t = useSpendlyTheme();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [selected, pick] = useState('');
  const [name, change] = useState('');
  const [subInput, setSubInput] = useState('');
  const [showStylePicker, setShowStylePicker] = useState(false);
  const lock = useRef(false);

  if (!value) {
    return <Text style={{ color: t.textPrimary }}>{error || 'Loading categories…'}</Text>;
  }

  const { catalog, raw } = value;
  const activeNames = kind === 'expense' ? expenseNames : incomeNames;
  const archived = catalog.archived.includes(selected);
  const isPinned = quickCategories.includes(selected);
  const matching = transactions.filter(
    (tx) => !tx.deletedAt && tx.type !== 'transfer' && tx.category === selected
  );

  async function persist(updated: Catalog, renameTo?: string) {
    if (lock.current) return;
    lock.current = true;
    try {
      const text = JSON.stringify(updated);
      const updates = renameTo
        ? new Map(matching.map((tx) => [tx.id, tx.updatedAt]))
        : new Map<string, string>();
      await assignCategory(user?.id ?? null, updates, renameTo ?? '', {
        value: text,
        expected: raw,
      });
      set({ catalog: updated, raw: text });
      notifyCatalogChanged();
      fail('');
      if (renameTo) {
        await refreshLocal();
        void syncNow();
      }
    } catch {
      fail('Could not save changes. Reopen categories to refresh.');
    } finally {
      lock.current = false;
    }
  }

  async function saveCategory(toggleArchive: boolean) {
    const result = category.safeParse(name);
    if (!toggleArchive && !result.success) {
      return fail('Enter a valid non-reserved category name.');
    }
    const next = toggleArchive ? selected : result.data ?? '';
    const hidden = new Set(catalog.archived);
    if (toggleArchive && !archived) {
      hidden.add(selected);
    } else {
      if (!toggleArchive && selected && selected !== next) hidden.add(selected);
      hidden.delete(next);
    }

    const nextCustom =
      kind === 'expense' ? [...new Set([...catalog.custom, next])] : catalog.custom;
    const nextIncomeCustom =
      kind === 'income'
        ? [...new Set([...catalog.incomeCustom, next])]
        : catalog.incomeCustom;

    const nextPinned =
      catalog.pinnedQuick?.map((p) => (p === selected && !toggleArchive ? next : p)) ??
      undefined;

    const updated: Catalog = {
      ...catalog,
      custom: nextCustom,
      incomeCustom: nextIncomeCustom,
      archived: [...hidden],
      pinnedQuick: toggleArchive && !archived
        ? nextPinned?.filter((p) => p !== selected)
        : nextPinned,
    };

    await persist(updated, toggleArchive ? undefined : next);
    pick('');
    change('');
    setShowStylePicker(false);
  }

  async function togglePinQuick(catName: string) {
    const current = [...quickCategories];
    let next: string[];
    if (current.includes(catName)) {
      if (current.length <= 1) {
        fail('Keep at least 1 quick category pinned.');
        return;
      }
      next = current.filter((c) => c !== catName);
    } else {
      if (current.length >= 4) {
        fail('Max 4 quick categories pinned (+ More slot). Unpin one first.');
        return;
      }
      next = [...current, catName];
    }
    await persist({ ...catalog, pinnedQuick: next });
  }

  async function addSubcategory() {
    if (!selected) return;
    const parsed = category.safeParse(subInput);
    if (!parsed.success) {
      fail('Enter a valid subcategory name.');
      return;
    }
    const existing = catalog.subcategories[selected] ?? [];
    const nextSubs = [...new Set([...existing, parsed.data])];
    await persist({
      ...catalog,
      subcategories: { ...catalog.subcategories, [selected]: nextSubs },
    });
    setSubInput('');
  }

  async function removeCustomSub(sub: string) {
    if (!selected) return;
    const existing = catalog.subcategories[selected] ?? [];
    await persist({
      ...catalog,
      subcategories: {
        ...catalog.subcategories,
        [selected]: existing.filter((s) => s !== sub),
      },
    });
  }

  async function updateStyle(patch: { icon?: string; color?: string }) {
    if (!selected) return;
    const prev = catalog.styles[selected] ?? {};
    await persist({
      ...catalog,
      styles: { ...catalog.styles, [selected]: { ...prev, ...patch } },
    });
  }

  const selectedStyle = selected ? getCategoryStyle(selected, kind, catalog) : null;
  const selectedSubs = selected ? getSubcategories(selected, kind, catalog) : [];
  const customSubsForSelected = selected ? catalog.subcategories[selected] ?? [] : [];

  return (
    <View style={{ gap: 12 }}>
      {/* Expense / Income switch */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: t.keyBg,
          borderRadius: 12,
          padding: 3,
          gap: 4,
        }}
      >
        {(['expense', 'income'] as const).map((tab) => {
          const active = kind === tab;
          return (
            <Pressable
              key={tab}
              accessibilityRole="button"
              onPress={() => {
                setKind(tab);
                pick('');
                change('');
                setShowStylePicker(false);
                fail('');
              }}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 9,
                alignItems: 'center',
                backgroundColor: active ? t.accent : 'transparent',
              }}
            >
              <Text
                style={{
                  color: active ? t.onAccent : t.textSecondary,
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                {tab === 'expense' ? 'Expense Categories' : 'Income Categories'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Quick categories indicator */}
      <View
        style={{
          backgroundColor: t.keyBg,
          borderRadius: 12,
          padding: 10,
          gap: 6,
        }}
      >
        <Text style={{ color: t.textSecondary, fontSize: 11, fontWeight: '700' }}>
          PINNED QUICK CATEGORIES ({quickCategories.length}/4 + More)
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {quickCategories.map((qc) => (
            <View
              key={qc}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: t.surface,
              }}
            >
              <Ionicons name="star" size={11} color="#F59E0B" />
              <Text style={{ color: t.textPrimary, fontSize: 12, fontWeight: '600' }}>{qc}</Text>
            </View>
          ))}
        </View>
      </View>

      <Text style={{ color: t.textSecondary, fontSize: 12 }}>
        Tap any category to rename, customize icon/color, pin to Quick bar, manage subcategories, or hide.
      </Text>

      {/* Category chips */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {[...activeNames, ...catalog.archived].map((c) => {
          const isArchived = catalog.archived.includes(c);
          const isSel = selected === c;
          const st = getCategoryStyle(c, kind, catalog);
          const pinned = quickCategories.includes(c);
          return (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityLabel={c+(isArchived?' · hidden':'')+(pinned?' · pinned':'')}
              accessibilityState={{selected:isSel}}
              aria-pressed={isSel}
              onPress={() => {
                const nextSel = isSel ? '' : c;
                pick(nextSel);
                change(nextSel);
                setShowStylePicker(false);
                fail('');
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 999,
                backgroundColor: isSel ? t.accent : t.keyBg,
                opacity: isArchived && !isSel ? 0.55 : 1,
              }}
            >
              <Ionicons
                name={st.icon as keyof typeof Ionicons.glyphMap}
                size={13}
                color={isSel ? '#FFFFFF' : st.color}
              />
              <Text
                style={{
                  color: isSel ? t.onAccent : t.textPrimary,
                  fontSize: 12.5,
                  fontWeight: '600',
                }}
              >
                {c}
                {isArchived ? ' · hidden' : ''}
              </Text>
              {pinned && <Ionicons name="star" size={10} color={isSel ? '#FFFFFF' : '#F59E0B'} />}
            </Pressable>
          );
        })}
      </View>

      {/* Selected category actions */}
      {selected ? (
        <View
          style={{
            backgroundColor: t.keyBg,
            borderRadius: 14,
            padding: 12,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void togglePinQuick(selected)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: isPinned ? '#F59E0B22' : t.surface,
              }}
            >
              <Ionicons
                name={isPinned ? 'star' : 'star-outline'}
                size={14}
                color={isPinned ? '#F59E0B' : t.textPrimary}
              />
              <Text style={{ color: t.textPrimary, fontSize: 12.5, fontWeight: '600' }}>
                {isPinned ? 'Unpin Quick' : 'Pin to Quick'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Icon and color"
              accessibilityState={{expanded:showStylePicker}}
              onPress={() => setShowStylePicker((v) => !v)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: t.surface,
              }}
            >
              <Ionicons
                name={(selectedStyle?.icon ?? 'color-palette-outline') as keyof typeof Ionicons.glyphMap}
                size={14}
                color={selectedStyle?.color ?? t.accent}
              />
              <Text style={{ color: t.textPrimary, fontSize: 12.5, fontWeight: '600' }}>
                Icon & Color
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => void saveCategory(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: t.surface,
              }}
            >
              <Ionicons
                name={archived ? 'eye-outline' : 'eye-off-outline'}
                size={14}
                color={t.textPrimary}
              />
              <Text style={{ color: t.textPrimary, fontSize: 12.5, fontWeight: '600' }}>
                {archived ? 'Restore' : 'Hide'}
              </Text>
            </Pressable>
          </View>

          {showStylePicker && (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {CATEGORY_COLOR_CHOICES.map((hex) => (
                  <Pressable
                    key={hex}
                    accessibilityRole="button"
                    accessibilityLabel={categoryColorLabel(hex)}
                    accessibilityState={{selected:selectedStyle?.color===hex}}
                    aria-pressed={selectedStyle?.color===hex}
                    onPress={() => void updateStyle({ color: hex })}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      backgroundColor: hex,
                      borderWidth: selectedStyle?.color === hex ? 2.5 : 0,
                      borderColor: t.textPrimary,
                    }}
                  />
                ))}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {CATEGORY_ICON_CHOICES.map((ic) => {
                  const active = selectedStyle?.icon === ic;
                  return (
                    <Pressable
                      key={ic}
                      accessibilityRole="button"
                      accessibilityLabel={categoryIconLabel(ic)}
                      accessibilityState={{selected:active}}
                      aria-pressed={active}
                      onPress={() => void updateStyle({ icon: ic })}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: active ? t.accent : t.surface,
                      }}
                    >
                      <Ionicons
                        name={ic as keyof typeof Ionicons.glyphMap}
                        size={17}
                        color={active ? t.onAccent : t.textPrimary}
                      />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Subcategories for selected */}
          <View style={{ gap: 6 }}>
            <Text style={{ color: t.textSecondary, fontSize: 11, fontWeight: '700' }}>
              SUBCATEGORIES ({selectedSubs.length})
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {selectedSubs.map((sub) => {
                const isCustomSub = customSubsForSelected.includes(sub);
                return (
                  <Pressable
                    key={sub}
                    accessibilityRole={isCustomSub?'button':undefined}
                    accessibilityLabel={isCustomSub?'Remove subcategory '+sub:sub}
                    disabled={!isCustomSub}
                    onPress={() => void removeCustomSub(sub)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 9,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: t.surface,
                    }}
                  >
                    <Text style={{ color: t.textPrimary, fontSize: 12 }}>{sub}</Text>
                    {isCustomSub && <Ionicons name="close" size={12} color={t.textMuted} />}
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput
                accessibilityLabel="Add subcategory"
                value={subInput}
                onChangeText={setSubInput}
                maxLength={24}
                placeholder="Add subcategory…"
                placeholderTextColor={t.textMuted}
                style={{
                  flex: 1,
                  minHeight: 40,
                  paddingHorizontal: 10,
                  borderRadius: 10,
                  backgroundColor: t.surface,
                  color: t.textPrimary,
                  fontSize: 13,
                }}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => void addSubcategory()}
                style={{
                  minHeight: 40,
                  paddingHorizontal: 14,
                  borderRadius: 10,
                  backgroundColor: t.accent,
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: t.onAccent, fontSize: 13, fontWeight: '700' }}>Add</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* Create or Rename input */}
      <TextInput
        accessibilityLabel="Category name"
        maxLength={40}
        value={name}
        onChangeText={change}
        placeholder={selected ? 'Rename selected category' : `New ${kind} category`}
        placeholderTextColor={t.textMuted}
        style={{
          minHeight: 46,
          paddingHorizontal: 12,
          color: t.textPrimary,
          backgroundColor: t.keyBg,
          borderRadius: 12,
        }}
      />

      <Pressable
        accessibilityRole="button"
        onPress={() => void saveCategory(false)}
        style={{
          minHeight: 46,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: 14,
          backgroundColor: '#A4F2BF',
          borderRadius: 12,
        }}
      >
        <Text style={{ color: '#101010', fontWeight: '700', fontSize: 14 }}>
          {selected
            ? (activeNames.includes(name.trim()) && name.trim() !== selected ? 'Merge' : 'Rename') +
              ' · ' +
              matching.length +
              ' entries'
            : `Create custom ${kind} category`}
        </Text>
      </Pressable>

      {!!error && (
        <Text accessibilityRole="alert" style={{ color: t.expense, fontSize: 13, fontWeight: '600' }}>
          {error}
        </Text>
      )}
    </View>
  );
}
