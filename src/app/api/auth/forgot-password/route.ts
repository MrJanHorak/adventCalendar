import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashValue, makeResetToken, trustedClientIp, withinRateLimit } from '@/lib/auth-security';

const generic = { message: 'If an account exists for that email, a reset link will be sent.' };
export async function POST(request: Request) {
  try {
    // Do not generate links from the Host header.
    const origin = process.env.APP_URL || process.env.NEXTAUTH_URL;
    if (!origin || !process.env.RESEND_API_KEY || !process.env.RESET_EMAIL_FROM) {
      return NextResponse.json({ error: 'Password recovery is not configured. Please contact the site owner.' }, { status: 503 });
    }
    const url = new URL(origin);
    if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') throw new Error('Invalid APP_URL');
    const { email } = await request.json();
    if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }
    const address = email.trim();
    const ip = trustedClientIp(request);
    const allowed = await withinRateLimit('reset-email', address, 3, 3600);
    const ipAllowed = !ip || await withinRateLimit('reset-ip', ip, 30, 3600);
    if (!allowed || !ipAllowed) return NextResponse.json(generic);
    const user = await prisma.user.findUnique({ where: { email: address } });
    if (user) {
      const token = makeResetToken();
      const tokenHash = hashValue(token);
      await prisma.passwordReset.upsert({ where: { userId: user.id }, create: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1000) }, update: { tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1000), usedAt: null } });
      const link = new URL('/auth/reset-password', url);
      link.searchParams.set('token', token);
      const result = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.RESET_EMAIL_FROM, to: [user.email], subject: 'Reset your Doorly Advent password', text: `Use this link within 30 minutes to reset your password:\n\n${link.href}\n\nIf you did not request this, you can ignore this email.` }) }).catch(() => null);
      if (!result?.ok) console.error('Password reset email delivery failed:', result?.status || 'network error');
    }
    return NextResponse.json(generic);
  } catch {
    console.error('Password recovery request failed');
    return NextResponse.json({ error: 'Password recovery is temporarily unavailable.' }, { status: 503 });
  }
}
