import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

/** Apply formatting only. Content, media, and decorations remain unchanged. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const { sourceDay, targetDays } = await req.json();
    const validDay = (day: unknown) => Number.isInteger(day) && (day as number) >= 1 && (day as number) <= 25;
    if (!validDay(sourceDay) || !Array.isArray(targetDays) || targetDays.length < 1 || targetDays.length > 24 ||
        targetDays.some((day) => !validDay(day) || day === sourceDay) || new Set(targetDays).size !== targetDays.length) {
      return NextResponse.json({ error: 'Choose one or more different calendar days' }, { status: 400 });
    }
    const calendar = await prisma.calendar.findUnique({ where: { id }, select: { userId: true } });
    if (!calendar) return NextResponse.json({ error: 'Calendar not found' }, { status: 404 });
    if (calendar.userId !== session.user.id) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const result = await prisma.$transaction(async (tx) => {
      const source = await tx.calendarEntry.findUnique({ where: { calendarId_day: { calendarId: id, day: sourceDay } } });
      if (!source) return 'missing-source';
      const targets = await tx.calendarEntry.findMany({ where: { calendarId: id, day: { in: targetDays } }, select: { day: true } });
      if (targets.length !== targetDays.length) return 'missing-target';
      const updated = await tx.calendarEntry.updateMany({
        where: { calendarId: id, day: { in: targetDays } },
        data: {
          isPoem: source.isPoem,
          fontFamily: source.fontFamily, fontSize: source.fontSize,
          textColor: source.textColor, backgroundColor: source.backgroundColor,
          textAlign: source.textAlign, verticalAlign: source.verticalAlign,
          borderColor: source.borderColor, borderWidth: source.borderWidth,
          borderStyle: source.borderStyle, borderRadius: source.borderRadius,
          padding: source.padding, boxShadow: source.boxShadow,
          backgroundGradientEnabled: source.backgroundGradientEnabled,
          backgroundGradientColor2: source.backgroundGradientColor2,
          borderGradientEnabled: source.borderGradientEnabled,
          borderGradientColor2: source.borderGradientColor2,
        },
      });
      if (updated.count !== targetDays.length) throw new Error('A selected day changed during the update');
      return 'updated';
    });
    if (result !== 'updated') return NextResponse.json({ error: 'Save all selected days before applying formatting' }, { status: 400 });
    return NextResponse.json({ updated: targetDays.length });
  } catch (error) {
    console.error('Error applying entry formatting:', error);
    return NextResponse.json({ error: 'Could not apply formatting' }, { status: 500 });
  }
}
