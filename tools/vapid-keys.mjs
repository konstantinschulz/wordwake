// Makes a key pair for the push reminder (VAPID, P-256), without dependencies.
//   node tools/vapid-keys.mjs
// The public key goes into worker/wrangler.toml and the repository variable
// VAPID_PUBLIC_KEY, the private key only into the Worker's secret.
import { generateKeyPairSync } from 'node:crypto';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const priv = privateKey.export({ format: 'jwk' });
const pub = publicKey.export({ format: 'jwk' });
const point = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, 'base64url'), Buffer.from(pub.y, 'base64url')]);
console.log(`VAPID_PUBLIC_KEY=${point.toString('base64url')}`);
console.log(`VAPID_PRIVATE_KEY=${priv.d}`);
