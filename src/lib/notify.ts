// The app's side of the one gentle reminder after a break (see reminder.js
// and sw.js). Two ways, both only if the player turns the reminder on:
//
//   * without a server: the browser wakes the service worker now and then
//     (Periodic Background Sync, Chrome and Edge with the app installed), and
//     it shows the reminder itself if the last round is long enough ago;
//   * with the optional push server (worker/, a Cloudflare Worker), for the
//     others, above all Safari on iPhone and iPad (home-screen app, iOS 16.4+):
//     the server knows this device's push address and the date of the last
//     round, nothing else, and sends one empty push after a break.
//
// The push server exists only if the app was built with VITE_PUSH_URL and
// VITE_VAPID_PUBLIC_KEY. Without them, only the first way is offered.

import { META_CACHE, META_URL, SYNC_TAG, type ReminderMeta } from './reminder.js';

const PUSH_URL: string | undefined = import.meta.env.VITE_PUSH_URL?.replace(/\/+$/, '') || undefined;
const VAPID_KEY: string | undefined = import.meta.env.VITE_VAPID_PUBLIC_KEY || undefined;

/** Whether this build has the push server. */
export const PUSH_CONFIGURED = !!(PUSH_URL && VAPID_KEY);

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

/** Whether this browser can remind, on its own or through the push server. */
export async function remindersSupported(): Promise<boolean> {
  const reg = await registration();
  return !!reg?.periodicSync || (PUSH_CONFIGURED && !!reg?.pushManager);
}

export type ReminderResult = 'on' | 'denied' | 'install' | 'unsupported' | 'failed';

/**
 * Asks for permission, then lets the browser wake the app about once a day,
 * or, where it cannot, signs up with the push server.
 */
export async function enableReminders(lastPlayed: string | undefined): Promise<ReminderResult> {
  const reg = await registration();
  const push = PUSH_CONFIGURED && !!reg?.pushManager;
  if (!reg || (!reg.periodicSync && !push)) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  if (reg.periodicSync) {
    try {
      await reg.periodicSync.register(SYNC_TAG, { minInterval: 12 * 60 * 60 * 1000 });
      return 'on';
    } catch {
      // Chrome allows it only for an app installed to the home screen.
      if (!push) return 'install';
    }
  }
  try {
    const subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: fromBase64url(VAPID_KEY!),
    });
    // Never played yet: the break counts from now.
    await tellServer('subscribe', subscription.endpoint, lastPlayed ?? new Date().toISOString());
    lastSent = lastPlayed;
    return 'on';
  } catch {
    await reg.pushManager
      .getSubscription()
      .then((s) => s?.unsubscribe())
      .catch(() => undefined);
    return 'failed';
  }
}

/** Turns both ways off; the push server forgets this device. */
export async function disableReminders(): Promise<void> {
  const reg = await registration();
  await reg?.periodicSync?.unregister(SYNC_TAG).catch(() => undefined);
  const subscription = await reg?.pushManager?.getSubscription().catch(() => null);
  if (subscription) {
    if (PUSH_CONFIGURED) await tellServer('unsubscribe', subscription.endpoint).catch(() => undefined);
    await subscription.unsubscribe().catch(() => undefined);
  }
}

/** The last round the push server was told about in this session. */
let lastSent: string | undefined;

/**
 * Tells the service worker (and the push server, if this device uses it)
 * whether reminders are on and when the last round was. The service worker
 * keeps what it noted itself (the break it already reminded of).
 */
export async function shareReminderState(enabled: boolean, lastPlayed: string | undefined): Promise<void> {
  if (!('caches' in window)) return;
  const cache = await caches.open(META_CACHE);
  const old = (await cache.match(META_URL).then((r) => r?.json())) as ReminderMeta | undefined;
  const meta: ReminderMeta = { ...old, enabled, ...(lastPlayed ? { lastPlayed } : {}) };
  await cache.put(META_URL, new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));

  if (!enabled || !PUSH_CONFIGURED || !lastPlayed || lastPlayed === lastSent) return;
  const reg = await registration();
  const subscription = await reg?.pushManager?.getSubscription();
  if (!subscription) return;
  await tellServer('subscribe', subscription.endpoint, lastPlayed);
  lastSent = lastPlayed;
}

async function tellServer(path: 'subscribe' | 'unsubscribe', endpoint: string, lastPlayed?: string): Promise<void> {
  const response = await fetch(`${PUSH_URL}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint, lastPlayed }),
  });
  if (!response.ok) throw new Error(`push server: ${response.status}`);
}

function fromBase64url(text: string): Uint8Array<ArrayBuffer> {
  const plain = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4));
  return Uint8Array.from(plain, (c) => c.charCodeAt(0));
}
