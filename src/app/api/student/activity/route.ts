import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { buildActivityGrid, getStudentActivity } from '@/lib/student-activity';

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user.id;
    if (!userId) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const studentId = new URL(req.url).searchParams.get('studentId');
    const student = await prisma.student.findUnique({
      where: studentId ? { id: studentId } : { userId },
      select: { id: true, name: true, stats: { select: { leetcodeSolved: true, codeforcesSolved: true } } },
    });
    if (!student) {
      return NextResponse.json({ success: false, error: 'Student not found' }, { status: 404 });
    }

    const { startDate, byStudent, summaries } = await getStudentActivity([student.id]);
    const days = byStudent.get(student.id) ?? new Map<number, number>();
    const summary = summaries.get(student.id);
    const totalSolved = (student.stats?.leetcodeSolved ?? 0) + (student.stats?.codeforcesSolved ?? 0);
    return NextResponse.json({
      success: true,
      studentId: student.id,
      studentName: student.name,
      totalSolved: totalSolved || summary?.periodSolves || 0,
      ...summary,
      ...buildActivityGrid(days, startDate),
    });
  } catch (error) {
    console.error('[Activity API] Failed to load student activity', error);
    return NextResponse.json({ success: false, error: 'Unable to load activity' }, { status: 500 });
  }
}
