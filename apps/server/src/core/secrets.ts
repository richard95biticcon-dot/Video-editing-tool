import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';

export interface Secrets {
  /** Encrypts a secret (e.g. a member's API key) for storage. The output is safe to keep in the database. */
  encrypt(plaintext: string): string;
  /** Reverses `encrypt`. Throws when the value was tampered with or APP_SECRET changed. */
  decrypt(sealed: string): string;
  /** Like `decrypt`, but returns null instead of throwing. */
  tryDecrypt(sealed: string): string | null;
  /** A short display form that is safe to show and log: "sk-ant-…a1b2". */
  mask(secret: string): string;
  /** Keyed signature (HMAC-SHA256, base64url) for values the server hands out and later verifies. */
  sign(value: string): string;
  verify(value: string, signature: string): boolean;
}

const VERSION = 'v1';
const b64 = (buf: Buffer): string => buf.toString('base64url');

export function createSecrets(appSecret: string): Secrets {
  const derive = (purpose: string): Buffer =>
    Buffer.from(hkdfSync('sha256', appSecret, 'marketers-guild', purpose, 32));
  const encryptionKey = derive('secrets-encryption-v1');
  const signingKey = derive('secrets-signing-v1');

  const secrets: Secrets = {
    encrypt(plaintext) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv);
      const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      return [VERSION, b64(iv), b64(cipher.getAuthTag()), b64(ciphertext)].join('.');
    },
    decrypt(sealed) {
      const [version, iv, tag, ciphertext] = sealed.split('.');
      if (version !== VERSION || !iv || !tag || ciphertext === undefined) throw new Error('Not an encrypted secret');
      const decipher = createDecipheriv('aes-256-gcm', encryptionKey, Buffer.from(iv, 'base64url'));
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      try {
        return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
      } catch {
        throw new Error('The secret cannot be decrypted (it was modified, or APP_SECRET changed since it was stored)');
      }
    },
    tryDecrypt(sealed) {
      try {
        return secrets.decrypt(sealed);
      } catch {
        return null;
      }
    },
    mask(secret) {
      if (secret.length <= 12) return '…';
      const dash = secret.lastIndexOf('-', 10);
      const prefix = dash > 0 ? secret.slice(0, dash + 1) : secret.slice(0, 3);
      return `${prefix}…${secret.slice(-4)}`;
    },
    sign(value) {
      return createHmac('sha256', signingKey).update(value).digest('base64url');
    },
    verify(value, signature) {
      const expected = Buffer.from(secrets.sign(value));
      const given = Buffer.from(signature);
      return expected.length === given.length && timingSafeEqual(expected, given);
    },
  };
  return secrets;
}
