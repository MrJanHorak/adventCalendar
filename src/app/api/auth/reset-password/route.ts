import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { hashValue, trustedClientIp, validPassword, withinRateLimit } from '@/lib/auth-security';

export async function POST(request: Request) {
  try {
    const { token, password } = await request.json();
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !validPassword(password)) {
      return NextResponse.json({ error: 'Enter a valid link and a password of at least 8 characters and at most 72 UTF-8 bytes.' }, { status: 400 });
    }
    const ip = trustedClientIp(request);
    if (ip && !await withinRateLimit('reset-submit-ip', ip, 30, 3600)) return NextResponse.json({ error: 'Too many attempts. Please try again later.' }, { status: 429 });
    const tokenHash = hashValue(token);
    const passwordHash = await bcrypt.hash(password, 10);
    const success = await prisma.$transaction(async (tx) => {
      const reset = await tx.passwordReset.findUnique({ where: { tokenHash } });
      if (!reset) return false;
      const consumed = await tx.passwordReset.updateMany({ where: { id: reset.id, tokenHash, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (consumed.count !== 1) return false;
      await tx.user.update({ where: { id: reset.userId }, data: { password: passwordHash, sessionVersion: { increment: 1 } } });
      return true;
    });
    if (!success) return NextResponse.json({ error: 'This reset link is invalid or has expired. Request a new link.' }, { status: 400 });
    return NextResponse.json({ message: 'Password updated. You can now sign in.' });
  } catch {
    console.error('Password reset failed');
    return NextResponse.json({ error: 'Password reset is temporarily unavailable.' }, { status: 503 });
  }
}
