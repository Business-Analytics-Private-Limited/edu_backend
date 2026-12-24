/**
 * Device keys ("<device id>.<secret>") and AES-256-GCM encryption for stored pull-API passwords.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

export const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex');

export const newSecret = () => randomBytes(24).toString('base64url');

function encryptionKey(): Buffer {
  const raw =
    process.env.SECRETS_KEY ?? process.env.JWT_SECRET ?? 'dev-biometric-secrets-key-32chars';
  return createHash('sha256').update(raw).digest();
}

export function encryptDeviceSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptDeviceSecret(packed: string | null | undefined): string {
  if (!packed) return '';
  const parts = packed.split('.');
  if (parts.length !== 3) return '';
  try {
    const [ivB64, tagB64, encB64] = parts;
    const decipher = createDecipheriv(
      'aes-256-gcm',
      encryptionKey(),
      Buffer.from(ivB64, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(encB64, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return '';
  }
}
