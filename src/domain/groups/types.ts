import { z } from 'zod';

export const GroupTemplateSchema = z.enum([
  'trip',
  'dining',
  'mess',
  'household',
  'event',
  'project',
  'construction',
  'custom',
]);
export type GroupTemplate = z.infer<typeof GroupTemplateSchema>;

export const GroupRoleSchema = z.enum(['manager', 'member', 'guest']);
export type GroupRole = z.infer<typeof GroupRoleSchema>;

export const GroupStatusSchema = z.enum([
  'active',
  'review',
  'settling',
  'settled',
  'archived',
  'archived_unresolved',
]);
export type GroupStatus = z.infer<typeof GroupStatusSchema>;

export const GroupModeSchema = z.enum(['local', 'connected']);
export type GroupMode = z.infer<typeof GroupModeSchema>;

export const GroupEntryTypeSchema = z.enum([
  'personal_expense',
  'fund_expense',
  'mixed_expense',
  'deposit',
  'reimbursement',
  'refund',
  'settlement',
  'external_income',
  'correction',
  'reversal',
]);
export type GroupEntryType = z.infer<typeof GroupEntryTypeSchema>;

export const SplitMethodSchema = z.enum([
  'equal',
  'selected',
  'exact',
  'percentage',
  'shares',
  'meal',
  'duration',
]);
export type SplitMethod = z.infer<typeof SplitMethodSchema>;

export const IssueTypeSchema = z.enum([
  'incorrect_amount',
  'wrong_payer',
  'wrong_participants',
  'duplicate_expense',
  'missing_receipt',
  'incorrect_split',
  'payment_not_received',
  'unauthorized_expense',
  'other',
]);
export type IssueType = z.infer<typeof IssueTypeSchema>;

export const RequestStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'cancelled',
  'needs_clarification',
]);
export type RequestStatus = z.infer<typeof RequestStatusSchema>;

export const GroupMemberSchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1),
  userId: z.string().nullable(),
  displayName: z.string().trim().min(1).max(40),
  role: GroupRoleSchema,
  includeInExpenses: z.boolean().default(true),
  active: z.boolean().default(true),
  joinedAt: z.string(),
  leftAt: z.string().nullable().default(null),
});
export type GroupMember = z.infer<typeof GroupMemberSchema>;

export const GroupEntryPayerSchema = z.object({
  /** 'FUND' when paid from the group's shared cash fund, otherwise member.id */
  payerId: z.string().min(1),
  amountMinor: z.number().int().positive(),
});
export type GroupEntryPayer = z.infer<typeof GroupEntryPayerSchema>;

export const GroupEntrySplitSchema = z.object({
  memberId: z.string().min(1),
  amountMinor: z.number().int().nonnegative(),
  weight: z.number().positive().optional(),
});
export type GroupEntrySplit = z.infer<typeof GroupEntrySplitSchema>;

export const GroupEntrySchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1),
  operationId: z.string().min(1),
  type: GroupEntryTypeSchema,
  title: z.string().trim().min(1).max(80),
  category: z.string().trim().max(40).default('General'),
  note: z.string().trim().max(240).default(''),
  amountMinor: z.number().int().positive(),
  currencyCode: z.string().min(3).max(3),
  splitMethod: SplitMethodSchema.default('equal'),
  payers: z.array(GroupEntryPayerSchema).default([]),
  splits: z.array(GroupEntrySplitSchema).default([]),
  /** For deposit/reimbursement/settlement: primary member involved */
  fromMemberId: z.string().nullable().default(null),
  toMemberId: z.string().nullable().default(null),
  /** For reversal / correction / refund referencing an original entry */
  reversesEntryId: z.string().nullable().default(null),
  /** Sponsor allocation target (for external_income allocation) */
  sponsorAllocations: z
    .array(z.object({ memberId: z.string().min(1), amountMinor: z.number().int().positive() }))
    .default([]),
  occurredAt: z.string(),
  effectiveDate: z.string(),
  createdBy: z.string().min(1),
  createdAt: z.string(),
  revision: z.number().int().positive().default(1),
  disputed: z.boolean().default(false),
  reversed: z.boolean().default(false),
});
export type GroupEntry = z.infer<typeof GroupEntrySchema>;

export const GroupRequestSchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1),
  requestedByMemberId: z.string().min(1),
  type: z.enum(['personal_expense', 'deposit', 'settlement']),
  title: z.string().trim().min(1).max(80),
  amountMinor: z.number().int().positive(),
  category: z.string().trim().max(40).default('General'),
  note: z.string().trim().max(240).default(''),
  status: RequestStatusSchema.default('pending'),
  linkedEntryId: z.string().nullable().default(null),
  reviewNote: z.string().max(200).nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type GroupRequest = z.infer<typeof GroupRequestSchema>;

export const GroupIssueCommentSchema = z.object({
  id: z.string().min(1),
  issueId: z.string().min(1),
  authorId: z.string().min(1),
  authorName: z.string().min(1),
  body: z.string().trim().min(1).max(500),
  createdAt: z.string(),
});
export type GroupIssueComment = z.infer<typeof GroupIssueCommentSchema>;

export const GroupIssueSchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1),
  entryId: z.string().nullable().default(null),
  caseNumber: z.number().int().positive(),
  type: IssueTypeSchema,
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).default(''),
  expectedAmountMinor: z.number().int().positive().nullable().default(null),
  createdByMemberId: z.string().min(1),
  createdByUserId: z.string().nullable().default(null),
  status: z.enum(['open', 'awaiting_creator', 'resolved']).default('open'),
  resolvedAt: z.string().nullable().default(null),
  comments: z.array(GroupIssueCommentSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type GroupIssue = z.infer<typeof GroupIssueSchema>;

export const GroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(50),
  icon: z.string().min(1).max(40).default('people-outline'),
  template: GroupTemplateSchema.default('trip'),
  mode: GroupModeSchema.default('local'),
  status: GroupStatusSchema.default('active'),
  joinCode: z.string().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/).optional(),
  joinCodeEnabled: z.boolean().default(true),
  joinCodeExpiresAt: z.string().nullable().default(null),
  quickCategories: z.array(z.string().trim().min(1).max(20)).max(4).optional(),
  recentPayerIds: z.array(z.string().min(1)).max(10).default([]),
  currencyCode: z.string().min(3).max(3).default('BDT'),
  currencyLocked: z.boolean().default(false),
  budgetMinor: z.number().int().positive().nullable().default(null),
  startDate: z.string().nullable().default(null),
  endDate: z.string().nullable().default(null),
  pinned: z.boolean().default(false),
  muted: z.boolean().default(false),
  managerMemberId: z.string().min(1),
  managerEpoch: z.number().int().positive().default(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  members: z.array(GroupMemberSchema).default([]),
  entries: z.array(GroupEntrySchema).default([]),
  requests: z.array(GroupRequestSchema).default([]),
  issues: z.array(GroupIssueSchema).default([]),
});
export type Group = z.infer<typeof GroupSchema>;

export interface GroupTemplateMeta {
  id: GroupTemplate;
  label: string;
  subtitle: string;
  icon: string;
  categories: string[];
  color: string;
}

export const GROUP_TEMPLATES: readonly GroupTemplateMeta[] = [
  { id: 'trip', label: 'Trip & Tour', subtitle: 'Travel, hotels, food & shared transport', icon: 'airplane-outline', categories: ['Hotel', 'Food', 'Transport', 'Activity', 'Other'], color: '#059669' },
  { id: 'dining', label: 'Dining & Hangout', subtitle: 'Restaurants, coffee, picnics & parties', icon: 'restaurant-outline', categories: ['Food', 'Drinks', 'Dessert', 'Tip', 'Other'], color: '#D97706' },
  { id: 'mess', label: 'Mess & Hostel', subtitle: 'Monthly meals, bazar, rent & utilities', icon: 'home-outline', categories: ['Bazar', 'Rent', 'Bills', 'Cook', 'Other'], color: '#2563EB' },
  { id: 'household', label: 'Shared Household', subtitle: 'Roommates, groceries, internet & rent', icon: 'cart-outline', categories: ['Groceries', 'Rent', 'Electricity', 'Internet', 'Other'], color: '#7C3AED' },
  { id: 'event', label: 'Event & Club', subtitle: 'Collections, venue, decor & ticketing', icon: 'calendar-outline', categories: ['Venue', 'Food', 'Decor', 'Printing', 'Other'], color: '#DB2777' },
  { id: 'project', label: 'Business & Project', subtitle: 'Partner costs, tools & reimbursements', icon: 'briefcase-outline', categories: ['Equipment', 'Marketing', 'Travel', 'Service', 'Other'], color: '#0891B2' },
  { id: 'construction', label: 'Construction', subtitle: 'Materials, labour & contractor costs', icon: 'construct-outline', categories: ['Materials', 'Labour', 'Transport', 'Tools', 'Other'], color: '#B45309' },
  { id: 'custom', label: 'Custom Group', subtitle: 'Any shared cost split with flexible rules', icon: 'layers-outline', categories: ['General', 'Food', 'Transport', 'Bills', 'Other'], color: '#475569' },
];

export const FUND_PAYER_ID = 'FUND';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function normalizeJoinCode(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, '').toUpperCase();
  return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(cleaned) ? cleaned : null;
}

export function generateGroupJoinCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length]!;
  }
  return out;
}

/**
 * Pure per-item recovery parser: NEVER silently wipes all valid groups
 * because one stored record fails schema validation.
 */
export function parseGroupsWithRecovery(raw: string | null): {
  groups: Group[];
  corrupted: unknown[];
} {
  if (!raw) return { groups: [], corrupted: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { groups: [], corrupted: [{ parseError: true, raw }] };
  }
  if (!Array.isArray(parsed)) {
    return { groups: [], corrupted: [parsed] };
  }
  const groups: Group[] = [];
  const corrupted: unknown[] = [];
  for (const item of parsed) {
    const checked = GroupSchema.safeParse(item);
    if (checked.success) {
      groups.push(checked.data);
    } else {
      corrupted.push(item);
    }
  }
  return { groups, corrupted };
}
