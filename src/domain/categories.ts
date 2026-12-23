import { z } from 'zod';
import { isReserved } from './effects';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type Transaction } from './types';

export const category = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((c) => !isReserved(c));

export const CategoryStyleSchema = z.object({
  icon: z.string().max(40).optional(),
  color: z.string().max(20).optional(),
});
export type CategoryStyle = z.infer<typeof CategoryStyleSchema>;

export const Categories = z.object({
  custom: category.array().default([]),
  incomeCustom: category.array().default([]),
  archived: category.array().default([]),
  pinnedQuick: category.array().max(5).optional(),
  subcategories: z.record(z.string(), z.array(category)).default({}),
  styles: z.record(z.string(), CategoryStyleSchema).default({}),
});
export type Catalog = z.infer<typeof Categories>;

export const DEFAULT_QUICK_CATEGORIES = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
] as const;

export const CATEGORY_ICON_CHOICES = [
  'fast-food-outline',
  'car-outline',
  'bag-handle-outline',
  'receipt-outline',
  'person-outline',
  'home-outline',
  'medkit-outline',
  'school-outline',
  'game-controller-outline',
  'repeat-outline',
  'airplane-outline',
  'people-outline',
  'gift-outline',
  'briefcase-outline',
  'paw-outline',
  'heart-outline',
  'document-text-outline',
  'construct-outline',
  'cash-outline',
  'laptop-outline',
  'trending-up-outline',
  'pricetag-outline',
] as const;

export const CATEGORY_COLOR_CHOICES = [
  '#10B981',
  '#3B82F6',
  '#8B5CF6',
  '#F59E0B',
  '#EF4444',
  '#64748B',
] as const;

export function categoryColorLabel(hex:string):string{
  const labels:Record<string,string>={'#10B981':'Emerald','#3B82F6':'Blue','#8B5CF6':'Violet','#F59E0B':'Amber','#EF4444':'Red','#64748B':'Slate'};
  return 'Category color: '+(labels[hex]??hex);
}
export function categoryIconLabel(icon:string):string{
  const label=icon.replace(/-outline$/,'').replace(/-/g,' ');
  return 'Category icon: '+label.charAt(0).toUpperCase()+label.slice(1);
}

export interface CategoryMeta {
  readonly label: string;
  readonly fullTitle: string;
  readonly icon: string;
  readonly color: string;
  readonly subcategories: readonly string[];
}

export const EXPENSE_CATEGORY_META: readonly CategoryMeta[] = [
  {
    label: 'Food',
    fullTitle: 'Food & Drinks',
    icon: 'fast-food-outline',
    color: '#F59E0B',
    subcategories: ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Coffee', 'Restaurant', 'Groceries'],
  },
  {
    label: 'Transport',
    fullTitle: 'Transport',
    icon: 'car-outline',
    color: '#3B82F6',
    subcategories: ['Rickshaw', 'Bus', 'Train', 'Ride Sharing', 'Fuel', 'Parking', 'Vehicle Maintenance'],
  },
  {
    label: 'Shopping',
    fullTitle: 'Shopping',
    icon: 'bag-handle-outline',
    color: '#8B5CF6',
    subcategories: ['Clothing', 'Shoes', 'Electronics', 'Accessories', 'Household Items'],
  },
  {
    label: 'Bills',
    fullTitle: 'Bills & Utilities',
    icon: 'receipt-outline',
    color: '#EF4444',
    subcategories: ['Electricity', 'Gas', 'Water', 'Internet', 'Mobile Recharge'],
  },
  {
    label: 'Personal',
    fullTitle: 'Personal',
    icon: 'person-outline',
    color: '#10B981',
    subcategories: ['Haircut', 'Grooming', 'Skincare', 'Hygiene'],
  },
  {
    label: 'Housing',
    fullTitle: 'Housing',
    icon: 'home-outline',
    color: '#3B82F6',
    subcategories: ['Rent', 'Hostel', 'Maintenance', 'Furniture'],
  },
  {
    label: 'Health',
    fullTitle: 'Health',
    icon: 'medkit-outline',
    color: '#EF4444',
    subcategories: ['Medicine', 'Doctor', 'Hospital', 'Medical Tests', 'Fitness'],
  },
  {
    label: 'Education',
    fullTitle: 'Education',
    icon: 'school-outline',
    color: '#8B5CF6',
    subcategories: ['Tuition', 'Books', 'Courses', 'Exam Fees', 'Stationery'],
  },
  {
    label: 'Entertainment',
    fullTitle: 'Entertainment',
    icon: 'game-controller-outline',
    color: '#F59E0B',
    subcategories: ['Movies', 'Gaming', 'Events', 'Hobbies'],
  },
  {
    label: 'Subscriptions',
    fullTitle: 'Subscriptions',
    icon: 'repeat-outline',
    color: '#8B5CF6',
    subcategories: ['Streaming', 'Software', 'Cloud Services', 'Membership'],
  },
  {
    label: 'Travel',
    fullTitle: 'Travel',
    icon: 'airplane-outline',
    color: '#3B82F6',
    subcategories: ['Tickets', 'Accommodation', 'Tours'],
  },
  {
    label: 'Family',
    fullTitle: 'Family',
    icon: 'people-outline',
    color: '#10B981',
    subcategories: ['Family Support', 'Children', 'Parents'],
  },
  {
    label: 'Gifts',
    fullTitle: 'Gifts',
    icon: 'gift-outline',
    color: '#F59E0B',
    subcategories: ['Birthday', 'Wedding', 'Celebrations'],
  },
  {
    label: 'Business',
    fullTitle: 'Business & Work',
    icon: 'briefcase-outline',
    color: '#64748B',
    subcategories: ['Office Expenses', 'Equipment', 'Professional Services'],
  },
  {
    label: 'Pets',
    fullTitle: 'Pets',
    icon: 'paw-outline',
    color: '#F59E0B',
    subcategories: ['Pet Food', 'Veterinary Care', 'Accessories'],
  },
  {
    label: 'Donation',
    fullTitle: 'Donation & Charity',
    icon: 'heart-outline',
    color: '#10B981',
    subcategories: ['Donation', 'Zakat', 'Sadaqah', 'Community Support'],
  },
  {
    label: 'Fees & Taxes',
    fullTitle: 'Fees & Taxes',
    icon: 'document-text-outline',
    color: '#64748B',
    subcategories: ['Bank Fees', 'Service Charges', 'Government Fees'],
  },
  {
    label: 'Repairs',
    fullTitle: 'Repairs & Maintenance',
    icon: 'construct-outline',
    color: '#64748B',
    subcategories: ['Electronics Repair', 'Home Repair', 'Other Repairs'],
  },
  {
    label: 'Other',
    fullTitle: 'Other',
    icon: 'pricetag-outline',
    color: '#64748B',
    subcategories: ['Miscellaneous Expenses'],
  },
];

export const INCOME_CATEGORY_META: readonly CategoryMeta[] = [
  {
    label: 'Salary',
    fullTitle: 'Salary',
    icon: 'cash-outline',
    color: '#10B981',
    subcategories: ['Monthly Salary', 'Bonus'],
  },
  {
    label: 'Freelancing',
    fullTitle: 'Freelancing',
    icon: 'laptop-outline',
    color: '#3B82F6',
    subcategories: ['Client Payments', 'Contract Work'],
  },
  {
    label: 'Business',
    fullTitle: 'Business',
    icon: 'briefcase-outline',
    color: '#8B5CF6',
    subcategories: ['Sales', 'Business Profit'],
  },
  {
    label: 'Family Support',
    fullTitle: 'Family Support',
    icon: 'people-outline',
    color: '#10B981',
    subcategories: ['Monthly Allowance', 'Pocket Money'],
  },
  {
    label: 'Gifts',
    fullTitle: 'Gifts',
    icon: 'gift-outline',
    color: '#F59E0B',
    subcategories: ['Gift Money', 'Rewards'],
  },
  {
    label: 'Scholarship',
    fullTitle: 'Scholarship',
    icon: 'school-outline',
    color: '#8B5CF6',
    subcategories: ['Stipend', 'Scholarship'],
  },
  {
    label: 'Investment Returns',
    fullTitle: 'Investment Returns',
    icon: 'trending-up-outline',
    color: '#10B981',
    subcategories: ['Interest', 'Dividends'],
  },
  {
    label: 'Sale',
    fullTitle: 'Sale',
    icon: 'pricetag-outline',
    color: '#F59E0B',
    subcategories: ['Selling Personal Items'],
  },
  {
    label: 'Refund',
    fullTitle: 'Refund',
    icon: 'return-down-back-outline',
    color: '#0D9488',
    subcategories: [],
  },
  {
    label: 'Other Income',
    fullTitle: 'Other Income',
    icon: 'cash-outline',
    color: '#64748B',
    subcategories: ['Miscellaneous Income'],
  },
];

export const EMPTY_CATALOG: Catalog = {
  custom: [],
  incomeCustom: [],
  archived: [],
  pinnedQuick: undefined,
  subcategories: {},
  styles: {},
};

export const catalogKey = (userId: string | null) => 'categories_' + (userId ?? 'guest');

export function parseCatalog(raw: string | null | undefined): Catalog {
  if (!raw) return EMPTY_CATALOG;
  const parsed = Categories.safeParse(JSON.parse(raw));
  return parsed.success ? parsed.data : EMPTY_CATALOG;
}

export function getQuickCategories(catalog: Catalog | undefined): string[] {
  const archived = new Set(catalog?.archived ?? []);
  const source =
    catalog?.pinnedQuick && catalog.pinnedQuick.length > 0
      ? catalog.pinnedQuick
      : [...DEFAULT_QUICK_CATEGORIES];
  const visible = source.filter((c) => c.length > 0 && !archived.has(c) && !isReserved(c));
  return visible.length > 0 ? visible.slice(0, 4) : [...DEFAULT_QUICK_CATEGORIES];
}

export function getExpenseCategories(rows: readonly Transaction[], catalog: Catalog): string[] {
  const archived = new Set(catalog.archived);
  const fromRows = rows
    .filter((row) => row.type === 'expense' && !row.deletedAt && !isReserved(row.category))
    .map((t) => splitCategory(t.category).main)
    .filter((c) => c.length > 0);
  return [
    ...new Set([...EXPENSE_CATEGORIES, ...catalog.custom, ...fromRows]),
  ].filter(
    (c) =>
      c.length > 0 &&
      !isReserved(c) &&
      !archived.has(c) &&
      c !== 'Uncategorized' &&
      c !== 'General'
  );
}

export function getIncomeCategories(rows: readonly Transaction[], catalog: Catalog): string[] {
  const archived = new Set(catalog.archived);
  const fromRows = rows
    .filter((row) => row.type === 'income' && !row.deletedAt && !isReserved(row.category))
    .map((t) => splitCategory(t.category).main)
    .filter((c) => c.length > 0);
  return [
    ...new Set([
      ...INCOME_CATEGORIES.filter((c) => !isReserved(c)),
      ...catalog.incomeCustom,
      ...fromRows,
    ]),
  ].filter(
    (c) =>
      c.length > 0 &&
      !isReserved(c) &&
      !archived.has(c) &&
      c !== 'Uncategorized' &&
      c !== 'General'
  );
}

export function availableCategories(
  rows: readonly Transaction[],
  catalog: Pick<Catalog, 'custom' | 'archived'> & Partial<Catalog>
): string[] {
  return [
    ...new Set([
      ...catalog.custom,
      ...(catalog.incomeCustom ?? []),
      ...EXPENSE_CATEGORIES,
      ...INCOME_CATEGORIES,
      ...rows
        .filter((row) => row.type !== 'transfer' && !row.deletedAt)
        .map((t) => t.category),
    ]),
  ].filter((c) => !isReserved(c) && !catalog.archived.includes(c));
}

export function splitCategory(raw: string): { main: string; sub: string | null } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'Uncategorized') {
    return { main: '', sub: null };
  }
  const idx = trimmed.indexOf(' · ');
  if (idx === -1) return { main: trimmed, sub: null };
  return {
    main: trimmed.slice(0, idx).trim(),
    sub: trimmed.slice(idx + 3).trim() || null,
  };
}

export function formatCategoryValue(main: string, sub?: string | null): string {
  const m = main.trim();
  if (!m) return '';
  const s = sub?.trim();
  if (!s) return m;
  const combined = `${m} · ${s}`;
  return combined.length <= 40 ? combined : combined.slice(0, 40).trim();
}

export function getSubcategories(
  mainCategory: string,
  kind: 'expense' | 'income',
  catalog: Catalog | undefined
): string[] {
  const metaList = kind === 'income' ? INCOME_CATEGORY_META : EXPENSE_CATEGORY_META;
  const base = metaList.find((m) => m.label === mainCategory)?.subcategories ?? [];
  const customSubs = catalog?.subcategories?.[mainCategory] ?? [];
  return [...new Set([...base, ...customSubs])];
}

export function getCategoryStyle(
  mainCategory: string,
  kind: 'expense' | 'income',
  catalog: Catalog | undefined
): { icon: string; color: string; fullTitle: string } {
  const metaList = kind === 'income' ? INCOME_CATEGORY_META : EXPENSE_CATEGORY_META;
  const fallbackList = kind === 'income' ? EXPENSE_CATEGORY_META : INCOME_CATEGORY_META;
  const meta =
    metaList.find((m) => m.label === mainCategory) ??
    fallbackList.find((m) => m.label === mainCategory);
  const override = catalog?.styles?.[mainCategory];
  return {
    icon: override?.icon ?? meta?.icon ?? 'pricetag-outline',
    color: override?.color ?? meta?.color ?? '#64748B',
    fullTitle: meta?.fullTitle ?? mainCategory,
  };
}

export function recategorize(
  row: Transaction | undefined,
  owner: string | null,
  expected: string,
  next: string
): Transaction {
  if (
    !row ||
    row.deletedAt ||
    row.type === 'transfer' ||
    row.userId !== owner ||
    row.updatedAt !== expected ||
    isReserved(row.category)
  ) {
    throw Error('Entry changed. Refresh your selection.');
  }
  return {
    ...row,
    category: category.parse(next),
    updatedAt: new Date(Math.max(Date.now(), Date.parse(expected) + 1)).toISOString(),
    syncStatus: 'pending',
  };
}

export function suggestCategory(
  rows: readonly Transaction[],
  walletId: string,
  note: string,
  amount: number
) {
  const text = note.trim().toLowerCase();
  if (!text || !amount) return;
  const matches = new Set(
    rows
      .filter(
        (t) =>
          t.walletId === walletId &&
          !t.deletedAt &&
          t.amountMinor === amount &&
          t.type === 'expense' &&
          t.note.trim().toLowerCase() === text &&
          !isReserved(t.category) &&
          !['General', 'Uncategorized'].includes(t.category)
      )
      .map((t) => t.category)
  );
  if (matches.size === 1) return [...matches][0];
}
