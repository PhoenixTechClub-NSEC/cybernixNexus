import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { EDITORIAL_POINTS, recalculateStudentScore, withStudentScoreTransaction } from '@/lib/student-score';
import { revalidateTag } from 'next/cache';
import { getEditorialPage } from '@/lib/editorial-list';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const data = await getEditorialPage(new URL(req.url).searchParams);
    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    console.error('[GET /api/editorials Error]:', error);
    return NextResponse.json(
      { success: false, message: 'Unable to load editorials. Please try again.' },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ success: false, message: 'Please sign in to publish an editorial.' }, { status: 401 });
    }

    const sessionUser = session.user as { id?: string };
    const userId = sessionUser.id;

    if (!userId) {
      return NextResponse.json({ success: false, message: 'Please sign in to publish an editorial.' }, { status: 401 });
    }

    let student = await prisma.student.findUnique({
      where: { userId },
    });

    if (!student) {
      const dbUser = await prisma.user.findUnique({ where: { id: userId } });
      student = await prisma.student.create({
        data: {
          userId,
          name: dbUser?.name || 'NSEC Student',
          rollNumber: `TEMP-${Date.now().toString().slice(-6)}`,
          department: 'CSE',
          graduationYear: 2026,
        },
      });
    }

    const body = await req.json();
    const {
      title,
      problemUrl,
      platform,
      difficulty,
      tags,
      summary,
      content,
      codeSnippet,
      codeLanguage,
    } = body;

    if (!title?.trim() || !content?.trim()) {
      return NextResponse.json(
        { success: false, message: 'Please provide a title and explanation for your editorial.' },
        { status: 400 }
      );
    }

    const newEditorial = await withStudentScoreTransaction(student.id, async (tx) => {
      const editorial = await tx.editorial.create({
        data: {
          title: title.trim(),
          problemUrl: problemUrl?.trim() || '',
          platform: platform || 'Codeforces',
          difficulty: difficulty || 'Medium',
          tags: Array.isArray(tags) && tags.length > 0 ? tags : ['Algorithms'],
          summary: summary?.trim() || content.slice(0, 150) + (content.length > 150 ? '...' : ''),
          content: content.trim(),
          codeSnippet: codeSnippet?.trim() || '// Solution snippet',
          codeLanguage: codeLanguage || 'cpp',
          authorId: student.id,
        },
        include: {
          author: {
            include: {
              user: { select: { image: true } },
            },
          },
        },
      });

      const totalScore = await recalculateStudentScore(tx, student.id);
      return { ...editorial, author: { ...editorial.author, stats: { totalScore } } };
    });
    revalidateTag('dashboard', { expire: 0 });

    return NextResponse.json({
      success: true,
      editorial: newEditorial,
      message: `Editorial published successfully! You earned ${EDITORIAL_POINTS} points.`,
    });
  } catch (error: unknown) {
    console.error('[POST /api/editorials Error]:', error);
    return NextResponse.json(
      { success: false, message: 'Unable to publish your editorial. Please try again.' },
      { status: 500 }
    );
  }
}
