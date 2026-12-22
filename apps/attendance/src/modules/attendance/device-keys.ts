/**
 * Device keys: "<device id>.<secret>". Only a SHA-256 hash of the secret is stored, so a
 * database copy can't be used to send punches.
 */
import { createHash, randomBytes } from 'crypto';

export const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex');

export const newSecret = () => randomBytes(24).toString('base64url');
