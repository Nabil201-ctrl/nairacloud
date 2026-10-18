/**
 * Dev utility: decrypt an ONBOARD_ENC_KEY payload (format "v1.<iv>.<data>").
 *
 * Same helper as decrypt.js, intended for decrypting a node/instance password.
 * The AES key and the payload are never hardcoded — pass them in:
 *
 *   node --env-file=.env decrypt_node.js "<encrypted-payload>"
 *
 * Reads the key from ONBOARD_ENC_KEY.
 */
const { createDecipheriv, createHash } = require('crypto');

const AES_ALGO = 'aes-256-gcm';

function aesKey(passphrase) {
  return createHash('sha256').update(passphrase).digest();
}

function aes256GcmDecrypt(payload, passphrase) {
  const [version, ivB64, dataB64] = String(payload).split('.');
  if (version !== 'v1' || !ivB64 || !dataB64) {
    throw new Error('Invalid encrypted payload format');
  }
  const iv = Buffer.from(ivB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const tag = data.subarray(0, 16);
  const ct = data.subarray(16);
  const decipher = createDecipheriv(AES_ALGO, aesKey(passphrase), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

const encKey = process.env.ONBOARD_ENC_KEY;
const encrypted = process.argv[2];

if (!encKey) {
  console.error('ONBOARD_ENC_KEY is required (e.g. node --env-file=.env decrypt_node.js "<payload>")');
  process.exit(1);
}
if (!encrypted) {
  console.error('Usage: node --env-file=.env decrypt_node.js "<encrypted-payload>"');
  process.exit(1);
}

try {
  console.log('DECRYPTED NODE SSH PASSWORD:', aes256GcmDecrypt(encrypted, encKey));
} catch (e) {
  console.error('DECRYPT ERROR:', e.message);
}
