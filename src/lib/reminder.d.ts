export interface ReminderMeta {
  enabled?: boolean;
  /** ISO date of the last round. */
  lastPlayed?: string;
  /** The lastPlayed value the reminder was sent for: one reminder per break. */
  remindedFor?: string;
}

export const REMINDER_DAYS: number;
export const TEASERS: { title: string; body: string }[];
export function shouldRemind(meta: ReminderMeta | undefined, now: Date): boolean;
export function pickTeaser(random: number): { title: string; body: string };
export const META_CACHE: string;
export const META_URL: string;
export const SYNC_TAG: string;
