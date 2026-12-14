// The app's side of the one gentle reminder after a break (see reminder.js
// and sw.js). There is no server: the browser wakes the service worker now
// and then (Periodic Background Sync), and it shows the reminder itself if
// the last round is long enough ago. Browsers without that API (Safari,
// Firefox) cannot remind without a push server, so the option is hidden there.

import { META_CACHE, META_URL, SYNC_TAG, type ReminderMeta } from './reminder.js';

interface PeriodicSyncManager {
  register(tag: string, options?: { minInterval: number }): Promise<void>;
  unregister(tag: string): Promise<void>;
}

type SyncRegistration = ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager };

async function registration(): Promise<SyncRegistration | undefined> {
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return undefined;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ?? undefined;
}

/** Whether this browser can remind without a server at all. */
export async function remindersSupported(): Promise<boolean> {
  const reg = await registration();
  return !!reg?.periodicSync;
}

export type ReminderResult = 'on' | 'denied' | 'install' | 'unsupported';

/** Asks for permission and lets the browser wake the app about once a day. */
export async function enableReminders(): Promise<ReminderResult> {
  const reg = await registration();
  if (!reg?.periodicSync) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  try {
    await reg.periodicSync.register(SYNC_TAG, { minInterval: 12 * 60 * 60 * 1000 });
  } catch {
    // Chrome allows it only for an app installed to the home screen.
    return 'install';
  }
  return 'on';
}

export async function disableReminders(): Promise<void> {
  const reg = await registration();
  await reg?.periodicSync?.unregister(SYNC_TAG).catch(() => undefined);
}

/**
 * Tells the service worker whether reminders are on and when the last round
 * was. Keeps what it noted itself (the break it already reminded of).
 */
export async function shareReminderState(enabled: boolean, lastPlayed: string | undefined): Promise<void> {
  if (!('caches' in window)) return;
  const cache = await caches.open(META_CACHE);
  const old = (await cache.match(META_URL).then((r) => r?.json())) as ReminderMeta | undefined;
  const meta: ReminderMeta = { ...old, enabled, ...(lastPlayed ? { lastPlayed } : {}) };
  await cache.put(META_URL, new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
}
