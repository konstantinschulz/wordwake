// Wordwake push reminder: a small Cloudflare Worker for browsers that cannot
// wake the app themselves (Safari on iPhone and iPad, Firefox). Optional: the
// app shows this only if it was built with VITE_PUSH_URL and
// VITE_VAPID_PUBLIC_KEY, and only players who turn the reminder on are known
// here.
//
// What it keeps per device, and nothing else: the push address the browser
// gave out (an opaque URL of Apple's, Google's … push service) and the date of
// the last round, plus the round a reminder was already sent for.
//
//   POST /subscribe    { endpoint, lastPlayed }   turn on, or report a round
//   POST /unsubscribe  { endpoint }               turn off: forgets the device
//   cron (daily)       one push per break, decided by src/lib/reminder.js
//
// The push carries no data (so nothing needs encrypting): the service worker
// picks the joke itself. Setup: see worker/README.md.

import { shouldRemind } from '../../src/lib/reminder.js';

/** The parts of Cloudflare's KV namespace used here. */
export interface KV {
  get(key: string): Promise<string | null>;
  getWithMetadata<M>(key: string): Promise<{ value: string | null; metadata: M | null }>;
  put(key: string, value: string, options?: { metadata?: unknown }): Promise<void>;
  delete(key: string): Promise<void>;
  list<M>(options?: { cursor?: string }): Promise<{
    keys: { name: string; metadata?: M }[];
    list_complete: boolean;
    cursor?: string;
  }>;
}

export interface Env {
  SUBSCRIPTIONS: KV;
  /** Where the app runs, e.g. "https://name.github.io"; several separated by commas. */
  ALLOWED_ORIGINS: string;
  /** Contact for the push services: the app's https URL or a mailto: address. */
  VAPID_SUBJECT: string;
  /** The public key, base64url (65 bytes, uncompressed P-256 point), as in the app. */
  VAPID_PUBLIC_KEY: string;
  /** The private key, base64url (32 bytes): a secret (`wrangler secret put`). */
  VAPID_PRIVATE_KEY: string;
}

/** Stored as the key's metadata (the endpoint is the value), so the daily run needs only list calls. */
export interface Subscription {
  lastPlayed: string;
  remindedFor?: string;
}

/** Push services the browsers use. Anything else is refused. */
const PUSH_HOSTS = ['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com', '.notify.windows.com'];

export function validEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1024) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && PUSH_HOSTS.some((h) => (h.startsWith('.') ? url.hostname.endsWith(h) : url.hostname === h));
}

/** An ISO date that is not in the future (a little clock skew allowed). */
export function validDate(value: unknown, now: Date): value is string {
  if (typeof value !== 'string' || value.length > 40) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && time <= now.getTime() + 86_400_000;
}

/** The KV key for an endpoint: its SHA-256, as endpoints can be long. */
async function keyFor(endpoint: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return base64url(new Uint8Array(hash));
}

export function base64url(bytes: Uint8Array): string {
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64url(text: string): Uint8Array<ArrayBuffer> {
  const plain = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4));
  return Uint8Array.from(plain, (c) => c.charCodeAt(0));
}

/**
 * The VAPID token (RFC 8292): a JWT signed with ES256 for the push service
 * at `audience`, valid for 12 hours.
 */
export async function vapidToken(audience: string, env: Env, now: Date): Promise<string> {
  const pub = fromBase64url(env.VAPID_PUBLIC_KEY);
  const key = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      d: env.VAPID_PRIVATE_KEY,
      x: base64url(pub.slice(1, 33)),
      y: base64url(pub.slice(33, 65)),
      ext: true,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const encode = (part: object) => base64url(new TextEncoder().encode(JSON.stringify(part)));
  const claims = { aud: audience, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT };
  const unsigned = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode(claims)}`;
  // WebCrypto signs ECDSA as r‖s, which is what JWS expects.
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64url(new Uint8Array(signature))}`;
}

/** A push without data: the service worker shows the reminder. */
export async function sendPush(endpoint: string, env: Env, now: Date): Promise<Response> {
  const token = await vapidToken(new URL(endpoint).origin, env, now);
  return fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${token}, k=${env.VAPID_PUBLIC_KEY}`,
      TTL: String(2 * 86_400),
      Urgency: 'normal',
      // A later push replaces one that was not delivered yet.
      Topic: 'wordwake-reminder',
    },
  });
}

function cors(request: Request, env: Env): Record<string, string> | null {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export async function handleRequest(request: Request, env: Env, now = new Date()): Promise<Response> {
  const headers = cors(request, env);
  if (!headers) return new Response('Forbidden', { status: 403 });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers });

  const path = new URL(request.url).pathname;
  let body: { endpoint?: unknown; lastPlayed?: unknown };
  try {
    body = await request.json();
  } catch {
    return new Response('Bad request', { status: 400, headers });
  }
  if (!body || typeof body !== 'object') return new Response('Bad request', { status: 400, headers });
  if (!validEndpoint(body.endpoint)) return new Response('Bad endpoint', { status: 400, headers });
  const key = await keyFor(body.endpoint);

  if (path === '/unsubscribe') {
    await env.SUBSCRIPTIONS.delete(key);
    return new Response(null, { status: 204, headers });
  }
  if (path === '/subscribe') {
    if (!validDate(body.lastPlayed, now)) return new Response('Bad date', { status: 400, headers });
    // A reminder already sent for this round stays sent.
    const { metadata: old } = await env.SUBSCRIPTIONS.getWithMetadata<Subscription>(key);
    const record: Subscription = { lastPlayed: body.lastPlayed };
    if (old?.remindedFor && old.remindedFor === body.lastPlayed) record.remindedFor = old.remindedFor;
    if (old?.lastPlayed !== record.lastPlayed || old?.remindedFor !== record.remindedFor) {
      await env.SUBSCRIPTIONS.put(key, body.endpoint, { metadata: record });
    }
    return new Response(null, { status: 204, headers });
  }
  return new Response('Not found', { status: 404, headers });
}

/**
 * The daily run: one push to every device whose last round is long enough
 * ago and that was not reminded of this break yet. Devices whose push address
 * is gone (the player uninstalled the app, or revoked the permission) are
 * forgotten.
 */
export async function remindAll(env: Env, now = new Date()): Promise<{ sent: number; removed: number }> {
  let sent = 0;
  let removed = 0;
  let cursor: string | undefined;
  do {
    const page = await env.SUBSCRIPTIONS.list<Subscription>(cursor ? { cursor } : {});
    for (const { name, metadata } of page.keys) {
      if (!metadata || !shouldRemind({ ...metadata, enabled: true }, now)) continue;
      const endpoint = await env.SUBSCRIPTIONS.get(name);
      if (!endpoint) continue;
      const response = await sendPush(endpoint, env, now).catch(() => null);
      if (response?.ok) {
        await env.SUBSCRIPTIONS.put(name, endpoint, { metadata: { ...metadata, remindedFor: metadata.lastPlayed } });
        sent++;
      } else if (response && (response.status === 404 || response.status === 410)) {
        await env.SUBSCRIPTIONS.delete(name);
        removed++;
      }
      // Anything else (service down, rate limit): try again tomorrow.
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return { sent, removed };
}

export default {
  fetch: (request: Request, env: Env) => handleRequest(request, env),
  scheduled: (_event: unknown, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) => {
    ctx.waitUntil(remindAll(env));
  },
};
