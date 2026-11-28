import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    await prisma.$queryRaw`SELECT 1 as ok`;
    return NextResponse.json({ status: 'ok' });
  } catch (error) {
    console.error('[dbtest] Database connectivity check failed', error);
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }
}
