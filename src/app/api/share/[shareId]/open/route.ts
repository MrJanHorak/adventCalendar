import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { isDoorAvailable } from '@/lib/calendar-season';

export async function POST(req: NextRequest, { params }: { params: Promise<{ shareId: string }> }) {
  try {
    const { shareId } = await params;
    const session = await auth();
    const { day, preview } = await req.json();
    if (!Number.isInteger(day) || day < 1 || day > 25) return NextResponse.json({ error: 'Invalid day' }, { status: 400 });
    const calendar = await prisma.calendar.findUnique({ where: { shareId } });
    if (!calendar) return NextResponse.json({ error: 'Calendar not found' }, { status: 404 });
    const isPreview = preview === true && !!session?.user?.id && session.user.id === calendar.userId;
    if (!isPreview && !isDoorAvailable(calendar.seasonYear, calendar.timeZone, day)) return NextResponse.json({ error: 'This door cannot be opened yet!' }, { status: 403 });
    const entry = await prisma.calendarEntry.findUnique({ where: { calendarId_day: { calendarId: calendar.id, day } } });
    if (!entry) return NextResponse.json({ error: 'This day does not have content yet' }, { status: 404 });
    if (!isPreview && session?.user?.id) {
      const existing = await prisma.openedDoor.findFirst({ where: { userId: session.user.id, calendarId: calendar.id, day } });
      if (!existing) await prisma.openedDoor.create({ data: { userId: session.user.id, calendarId: calendar.id, day } });
    }
    return NextResponse.json({ entry }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Error opening door:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ shareId: string }> }) {
  try {
    const { shareId } = await params;
    const session = await auth();
    const calendar = await prisma.calendar.findUnique({ where: { shareId }, select: { id: true } });
    if (!calendar) return NextResponse.json({ error: 'Calendar not found' }, { status: 404 });
    if (!session?.user?.id) return NextResponse.json([]);
    const opened = await prisma.openedDoor.findMany({ where: { userId: session.user.id, calendarId: calendar.id }, select: { day: true, openedAt: true } });
    return NextResponse.json(opened, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Error fetching opened doors:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
