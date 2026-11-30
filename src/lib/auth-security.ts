import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';

export const hashValue = (value: string) => createHash('sha256').update(value).digest('hex');
export const makeResetToken = () => randomBytes(32).toString('hex');
export const validPassword = (password: unknown): password is string =>
  typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password, 'utf8') <= 72;

// A single database upsert makes the limit shared and atomic across server instances.
export async function withinRateLimit(scope: string, value: string, limit: number, windowSeconds: number) {
  const key = `${scope}:${hashValue(value.trim().toLowerCase())}`;
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "AuthRateLimit" ("key", "count", "expiresAt")
    VALUES (${key}, 1, NOW() + ${windowSeconds} * INTERVAL '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "AuthRateLimit"."expiresAt" <= NOW() THEN 1 ELSE "AuthRateLimit"."count" + 1 END,
      "expiresAt" = CASE WHEN "AuthRateLimit"."expiresAt" <= NOW() THEN NOW() + ${windowSeconds} * INTERVAL '1 second' ELSE "AuthRateLimit"."expiresAt" END
    RETURNING "count"`;
  // Opportunistic bounded cleanup; expiration itself is always enforced in the upsert.
  if (Math.random() < 0.01) {
    await prisma.$executeRaw`DELETE FROM "AuthRateLimit" WHERE "key" IN (SELECT "key" FROM "AuthRateLimit" WHERE "expiresAt" < NOW() LIMIT 100)`;
  }
  return rows[0].count <= limit;
}

// Only trust the deployment platform's overwritten header; never trust it in arbitrary hosting.
export function trustedClientIp(request: Request) {
  if (!process.env.VERCEL) return null;
  return request.headers.get('x-real-ip')?.trim() || null;
}
