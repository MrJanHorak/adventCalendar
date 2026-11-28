import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { isDoorAvailable } from '@/lib/calendar-season';

export async function GET(req: NextRequest, { params }: { params: Promise<{ shareId: string }> }) {
  try {
    const { shareId } = await params;
    const [calendar, session] = await Promise.all([
      prisma.calendar.findUnique({ where: { shareId }, include: { entries: { select: { day: true }, orderBy: { day: 'asc' } }, user: { select: { name: true } } } }),
      auth(),
    ]);
    if (!calendar) return NextResponse.json({ error: 'Calendar not found' }, { status: 404 });
    const isOwnerPreview = req.nextUrl.searchParams.get('ownerPreview') === '1' && session?.user?.id === calendar.userId;
    const publicCalendar = { ...calendar, userId: undefined };
    return NextResponse.json({ ...publicCalendar, isOwnerPreview, signedIn: !!session?.user?.id,
      entries: calendar.entries.map(({ day }) => ({ day, available: isOwnerPreview || isDoorAvailable(calendar.seasonYear, calendar.timeZone, day) }))
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Error fetching shared calendar:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
