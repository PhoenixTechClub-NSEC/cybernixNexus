import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { getEditorialPage } from '@/lib/editorial-list';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user.id) {
      return NextResponse.json({ success: false, message: 'Please sign in to view your editorials.' }, { status: 401 });
    }

    const student = await prisma.student.findUnique({
      where: { userId: session.user.id },
      select: { id: true },
    });

    if (!student) {
      return NextResponse.json({ success: true, editorials: [], page: 1, hasMore: false });
    }

    const data = await getEditorialPage(new URL(req.url).searchParams, student.id);
    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    console.error('[GET /api/editorials/my-editorials Error]:', error);
    return NextResponse.json(
      { success: false, message: 'Unable to load your editorials. Please try again.' },
      { status: 500 },
    );
  }
}
