import { afterEach, describe, expect, it, vi } from 'vitest';
import { base64url, fromBase64url, handleRequest, remindAll, validEndpoint, vapidToken, type Env, type KV } from './index';

/** KV in memory, with metadata like Cloudflare's. */
function memoryKV(): KV & { data: Map<string, { value: string; metadata?: unknown }> } {
  const data = new Map<string, { value: string; metadata?: unknown }>();
  return {
    data,
    async get(key) {
      return data.get(key)?.value ?? null;
    },
    async getWithMetadata<M>(key: string) {
      const hit = data.get(key);
      return { value: hit?.value ?? null, metadata: (hit?.metadata as M) ?? null };
    },
    async put(key, value, options) {
      data.set(key, { value, metadata: options?.metadata });
    },
    async delete(key) {
      data.delete(key);
    },
    async list<M>(options?: { cursor?: string }) {
      // Pages of two, to exercise the cursor.
      const all = [...data.entries()].map(([name, e]) => ({ name, metadata: e.metadata as M }));
      const start = Number(options?.cursor ?? 0);
      const keys = all.slice(start, start + 2);
      const done = start + 2 >= all.length;
      return { keys, list_complete: done, cursor: done ? undefined : String(start + 2) };
    },
  };
}

async function testEnv(): Promise<Env & { SUBSCRIPTIONS: ReturnType<typeof memoryKV> }> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return {
    SUBSCRIPTIONS: memoryKV(),
    ALLOWED_ORIGINS: 'https://app.example, http://localhost:4173',
    VAPID_SUBJECT: 'https://app.example/wordwake/',
    VAPID_PUBLIC_KEY: base64url(raw),
    VAPID_PRIVATE_KEY: jwk.d!,
  };
}

const APPLE = 'https://web.push.apple.com/QGuQyavXutnMH4QQZnPgGqqm';
const now = new Date('2026-12-14T16:00:00Z');

function post(path: string, body: unknown, origin = 'https://app.example'): Request {
  return new Request(`https://push.example${path}`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('push worker', () => {
  it('accepts only the push services browsers use', () => {
    expect(validEndpoint(APPLE)).toBe(true);
    expect(validEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(validEndpoint('https://wns2-par02p.notify.windows.com/w/?token=x')).toBe(true);
    expect(validEndpoint('https://evil.example/web.push.apple.com')).toBe(false);
    expect(validEndpoint('http://web.push.apple.com/x')).toBe(false);
    expect(validEndpoint('https://notify.windows.com.evil.example/')).toBe(false);
    expect(validEndpoint(42)).toBe(false);
  });

  it('signs a VAPID token the public key verifies', async () => {
    const env = await testEnv();
    const token = await vapidToken('https://web.push.apple.com', env, now);
    const [header, claims, signature] = token.split('.');
    expect(JSON.parse(new TextDecoder().decode(fromBase64url(header)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    const payload = JSON.parse(new TextDecoder().decode(fromBase64url(claims)));
    expect(payload.aud).toBe('https://web.push.apple.com');
    expect(payload.sub).toBe('https://app.example/wordwake/');
    expect(payload.exp - now.getTime() / 1000).toBeLessThanOrEqual(24 * 3600);
    const key = await crypto.subtle.importKey('raw', fromBase64url(env.VAPID_PUBLIC_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      fromBase64url(signature),
      new TextEncoder().encode(`${header}.${claims}`),
    );
    expect(ok).toBe(true);
  });

  it('answers only the app, and only with valid data', async () => {
    const env = await testEnv();
    expect((await handleRequest(post('/subscribe', { endpoint: APPLE, lastPlayed: '2026-12-01T10:00:00Z' }, 'https://evil.example'), env, now)).status).toBe(403);
    const preflight = await handleRequest(new Request('https://push.example/subscribe', { method: 'OPTIONS', headers: { Origin: 'http://localhost:4173' } }), env, now);
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:4173');
    expect((await handleRequest(post('/subscribe', { endpoint: 'https://evil.example/x', lastPlayed: '2026-12-01T10:00:00Z' }), env, now)).status).toBe(400);
    expect((await handleRequest(post('/subscribe', { endpoint: APPLE, lastPlayed: 'gestern' }), env, now)).status).toBe(400);
    expect((await handleRequest(post('/subscribe', null), env, now)).status).toBe(400);
    expect(env.SUBSCRIPTIONS.data.size).toBe(0);
  });

  it('keeps only the push address and the last round, and forgets them on unsubscribe', async () => {
    const env = await testEnv();
    const response = await handleRequest(post('/subscribe', { endpoint: APPLE, lastPlayed: '2026-12-01T10:00:00Z', extra: 'x' }), env, now);
    expect(response.status).toBe(204);
    const [[key, entry]] = [...env.SUBSCRIPTIONS.data];
    expect(key).not.toContain('apple');
    expect(entry).toEqual({ value: APPLE, metadata: { lastPlayed: '2026-12-01T10:00:00Z' } });
    await handleRequest(post('/unsubscribe', { endpoint: APPLE }), env, now);
    expect(env.SUBSCRIPTIONS.data.size).toBe(0);
  });

  it('reminds once per break, and forgets devices that are gone', async () => {
    const env = await testEnv();
    const devices = {
      due: 'https://web.push.apple.com/due',
      recent: 'https://fcm.googleapis.com/fcm/send/recent',
      gone: 'https://updates.push.services.mozilla.com/wpush/v2/gone',
    };
    await handleRequest(post('/subscribe', { endpoint: devices.due, lastPlayed: '2026-12-08T10:00:00Z' }), env, now);
    await handleRequest(post('/subscribe', { endpoint: devices.recent, lastPlayed: '2026-12-12T10:00:00Z' }), env, now);
    await handleRequest(post('/subscribe', { endpoint: devices.gone, lastPlayed: '2026-12-01T10:00:00Z' }), env, now);

    const pushes: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      pushes.push({ url, init });
      return new Response(null, { status: url === devices.gone ? 410 : 201 });
    });

    expect(await remindAll(env, now)).toEqual({ sent: 1, removed: 1 });
    expect(pushes.map((p) => p.url).sort()).toEqual([devices.due, devices.gone].sort());
    const headers = pushes[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${env.VAPID_PUBLIC_KEY}$`));
    expect(headers.TTL).toBeTruthy();
    expect(pushes[0].init.body).toBeUndefined();
    expect(env.SUBSCRIPTIONS.data.size).toBe(2);

    // The next day: no second reminder for the same break.
    pushes.length = 0;
    expect(await remindAll(env, new Date('2026-12-15T16:00:00Z'))).toEqual({ sent: 0, removed: 0 });
    // Reporting the same round again does not undo that …
    await handleRequest(post('/subscribe', { endpoint: devices.due, lastPlayed: '2026-12-08T10:00:00Z' }), env, now);
    expect(await remindAll(env, new Date('2026-12-16T16:00:00Z'))).toEqual({ sent: 0, removed: 0 });
    // … a new round and a new break do.
    await handleRequest(post('/subscribe', { endpoint: devices.due, lastPlayed: '2026-12-16T10:00:00Z' }), env, new Date('2026-12-16T11:00:00Z'));
    expect(await remindAll(env, new Date('2026-12-21T16:00:00Z'))).toEqual({ sent: 2, removed: 0 });
  });

  it('tries again tomorrow when the push service fails', async () => {
    const env = await testEnv();
    await handleRequest(post('/subscribe', { endpoint: APPLE, lastPlayed: '2026-12-01T10:00:00Z' }), env, now);
    vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
    expect(await remindAll(env, now)).toEqual({ sent: 0, removed: 0 });
    vi.stubGlobal('fetch', async () => new Response(null, { status: 201 }));
    expect(await remindAll(env, now)).toEqual({ sent: 1, removed: 0 });
  });
});
