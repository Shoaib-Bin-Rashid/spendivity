import { z } from 'zod';
import { getSyncMeta, setSyncMeta } from '@/data/sqlite';

export const UserProfileSchema = z.object({
  displayName: z.string().trim().max(40).default(''),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === '' || /^[a-z0-9_]{3,24}$/.test(v), {
      message: 'Username must be 3-24 characters using a-z, 0-9, or _',
    })
    .default(''),
  bio: z.string().trim().max(160).default(''),
  avatarUri: z.string().nullable().default(null),
  discoverable: z.boolean().default(true),
  updatedAt: z.string().nullable().default(null),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const EMPTY_PROFILE: UserProfile = {
  displayName: '',
  username: '',
  bio: '',
  avatarUri: null,
  discoverable: true,
  updatedAt: null,
};

function profileKey(owner: string | null): string {
  return `spendly_profile_v2_${owner ?? 'local'}`;
}

export async function loadProfile(owner: string | null): Promise<UserProfile> {
  try {
    const raw = await getSyncMeta(profileKey(owner));
    if (!raw) return EMPTY_PROFILE;
    const parsed = UserProfileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : EMPTY_PROFILE;
  } catch {
    return EMPTY_PROFILE;
  }
}

export async function saveProfile(owner: string | null, profile: UserProfile): Promise<UserProfile> {
  const checked = UserProfileSchema.parse({
    ...profile,
    updatedAt: new Date().toISOString(),
  });
  await setSyncMeta(profileKey(owner), JSON.stringify(checked));
  return checked;
}

export const DEVELOPER_ABOUT = {
  name: 'Shoaib Bin Rashid',
  tagline: 'Built for everyday spending and shared expenses.',
  summary:
    'Spendly helps you record money as quickly as you use a calculator — offline-first, private, and built for real everyday budgets and group trips.',
  githubUrl: 'https://github.com/Shoaib-Bin-Rashid',
  supportNote: 'Enjoying Spendly? You can support its independent development.',
  /** Configure via EXPO_PUBLIC_BUY_ME_A_TEA_URL in production builds */
  buyMeATeaUrl: process.env.EXPO_PUBLIC_BUY_ME_A_TEA_URL ?? '',
} as const;
