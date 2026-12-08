import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { unstable_cache } from 'next/cache';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { getStudentActivity } from '@/lib/student-activity';

export const dynamic = 'force-dynamic';

const dashboardCache = { revalidate: 300, tags: ['dashboard'] };

const getCachedLeaderboard = unstable_cache(
  async (take: number) => {
    // 1. Fetch top students ordered by totalScore desc using Prisma index
    const rawStudents = await prisma.student.findMany({
      orderBy: {
        stats: {
          totalScore: 'desc',
        },
      },
      take,
      select: {
        id: true,
        userId: true,
        name: true,
        username: true,
        department: true,
        graduationYear: true,
        profileComplete: true,
        leetcode: true,
        codeforces: true,
        codechef: true,
        github: true,
        linkedin: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            name: true,
            image: true,
          },
        },
        stats: true,
      },
    });

    const { summaries } = await getStudentActivity(rawStudents.map(({ id }) => id));

    // Format top users with rank
    return rawStudents.map((student, index) => {
      const rank = student.stats?.ranking ?? (index + 1);
      return {
        id: student.id,
        userId: student.userId,
        name: student.name,
        username: student.username,
        image: student.user?.image || null,
        ...summaries.get(student.id),
        department: student.department,
        graduationYear: student.graduationYear,
        profileComplete: student.profileComplete,
        handles: {
          leetcode: student.leetcode,
          codeforces: student.codeforces,
          codechef: student.codechef,
          github: student.github,
          linkedin: student.linkedin,
        },
        stats: {
          leetcodeSolved: student.stats?.leetcodeSolved ?? 0,
          leetcodeEasySolved: student.stats?.leetcodeEasySolved ?? null,
          leetcodeMediumSolved: student.stats?.leetcodeMediumSolved ?? null,
          leetcodeHardSolved: student.stats?.leetcodeHardSolved ?? null,
          leetcodeRating: student.stats?.leetcodeRating ?? null,
          codeforcesRating: student.stats?.codeforcesRating ?? null,
          codeforcesMaxRating: student.stats?.codeforcesMaxRating ?? null,
          codeforcesSolved: student.stats?.codeforcesSolved ?? 0,
          codechefRating: student.stats?.codechefRating ?? null,
          codechefSolved: student.stats?.codechefSolved ?? 0,
          codechefStars: student.stats?.codechefStars ?? null,
          codechefGlobalRank: student.stats?.codechefGlobalRank ?? null,
          totalScore: student.stats?.totalScore ?? 0,
          ranking: student.stats?.ranking ?? rank,
          departmentRanking: student.stats?.departmentRanking ?? null,
          updatedAt: student.stats?.updatedAt ?? student.updatedAt,
        },
        rank: student.stats?.ranking ?? rank,
        departmentRanking: student.stats?.departmentRanking ?? null,
        createdAt: student.createdAt,
        updatedAt: student.updatedAt,
      };
    });

  },
  ['dashboard-leaderboard'],
  dashboardCache,
);

const getCachedDashboardSummary = unstable_cache(
  async () => {
    // Fetch the fields needed to calculate department and tier metrics.
    const allStudentStats = await prisma.student.findMany({
      select: {
        department: true,
        name: true,
        user: { select: { image: true } },
        stats: {
          select: {
            totalScore: true,
            leetcodeSolved: true,
            codeforcesSolved: true,
            codechefSolved: true,
          },
        },
      },
    });

    const totalStudents = allStudentStats.length;
    // Eliminates redundant prisma.student.count() query:
    const totalRegisteredStudents = totalStudents;

    const totalProblemsSolved = allStudentStats.reduce(
      (acc, s) => acc + (s.stats?.leetcodeSolved || 0) + (s.stats?.codeforcesSolved || 0) + (s.stats?.codechefSolved || 0),
      0
    );

    const averageTotalScore = totalStudents
      ? Math.round(
          allStudentStats.reduce((acc, s) => acc + (s.stats?.totalScore || 0), 0) /
            totalStudents
        )
      : 0;

    // Group department stats and identify top coder per department
    const deptMap: Record<
      string,
      { count: number; totalScore: number; totalSolved: number; topCoderName: string; topCoderScore: number; topCoderAvatar: string | null }
    > = {};

    allStudentStats.forEach((student) => {
      const dept = student.department || 'Unknown';
      const studentTotalScore = student.stats?.totalScore || 0;

      if (!deptMap[dept]) {
        deptMap[dept] = {
          count: 0,
          totalScore: 0,
          totalSolved: 0,
          topCoderName: student.name || 'NSEC Student',
          topCoderScore: studentTotalScore,
          topCoderAvatar: student.user?.image || null,
        };
      } else if (studentTotalScore > deptMap[dept].topCoderScore) {
        deptMap[dept].topCoderName = student.name || 'NSEC Student';
        deptMap[dept].topCoderScore = studentTotalScore;
        deptMap[dept].topCoderAvatar = student.user?.image || null;
      }
      deptMap[dept].count += 1;
      deptMap[dept].totalScore += studentTotalScore;
      deptMap[dept].totalSolved += (student.stats?.leetcodeSolved || 0) + (student.stats?.codeforcesSolved || 0) + (student.stats?.codechefSolved || 0);
    });

    const departmentStats = Object.entries(deptMap)
      .map(([dept, data]) => ({
        department: dept,
        studentCount: data.count,
        averageScore: Math.round(data.totalScore / data.count),
        totalSolved: data.totalSolved,
        topCoderName: data.topCoderName,
        topCoderScore: data.topCoderScore,
        topCoderAvatar: data.topCoderAvatar,
      }))
      .sort((a, b) => b.averageScore - a.averageScore)
      .map((d, idx) => ({
        ...d,
        rank: idx + 1,
        seasonalMultiplier: idx === 0 ? 2.0 : idx === 1 ? 1.75 : idx === 2 ? 1.5 : 1.25,
      }));

    const tierDistribution = {
      Phoenix: allStudentStats.filter((s) => (s.stats?.totalScore || 0) > 30000).length,
      Flame: allStudentStats.filter((s) => (s.stats?.totalScore || 0) > 10000 && (s.stats?.totalScore || 0) <= 30000).length,
      Ember: allStudentStats.filter((s) => (s.stats?.totalScore || 0) > 2000 && (s.stats?.totalScore || 0) <= 10000).length,
      Spark: allStudentStats.filter((s) => (s.stats?.totalScore || 0) <= 2000).length,
    };

    const topDepartment = departmentStats[0] || {
      department: 'CSE',
      averageScore: 0,
      seasonalMultiplier: 2.0,
    };

    return {
      totalStudents,
      totalRegisteredStudents,
      totalProblemsSolved,
      averageTotalScore,
      departmentStats,
      topDepartment,
      tierDistribution,
    };
  },
  ['dashboard-summary'],
  dashboardCache,
);

export type DashboardSummary = Awaited<ReturnType<typeof getCachedDashboardSummary>>;
export type DashboardStudent = Omit<Awaited<ReturnType<typeof getCachedLeaderboard>>[number], 'userId'>;

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get('view') === 'summary') {
      const summary = await getCachedDashboardSummary();
      return NextResponse.json({ success: true, summary });
    }

    const limitParam = searchParams.get('limit');
    const parsedLimit = limitParam ? parseInt(limitParam, 10) : 30;
    const take = Math.max(1, Math.min(100, isNaN(parsedLimit) ? 30 : parsedLimit));

    const [session, students, summary] = await Promise.all([
      getServerSession(authOptions),
      getCachedLeaderboard(take),
      getCachedDashboardSummary(),
    ]);
    const currentUserId = session?.user.id;
    const publicStudents = students.map(({ userId: _userId, ...student }) => student);

    // Extract current authenticated user stats if logged in
    const rankedCurrentUser = currentUserId
      ? students.find((s) => s.userId === currentUserId) || null
      : null;

    let currentUser = rankedCurrentUser
      ? { ...rankedCurrentUser, email: session?.user.email ?? null, rollNumber: null as string | null }
      : null;

    if (currentUserId && rankedCurrentUser && currentUser) {
      const ownStudent = await prisma.student.findUnique({
        where: { id: rankedCurrentUser.id },
        select: { rollNumber: true },
      });
      currentUser.rollNumber = ownStudent?.rollNumber ?? null;
    } else if (currentUserId) {
      const dbUser = await prisma.student.findUnique({
        where: { userId: currentUserId },
        select: {
          id: true,
          userId: true,
          name: true,
          rollNumber: true,
          username: true,
          department: true,
          graduationYear: true,
          profileComplete: true,
          leetcode: true,
          codeforces: true,
          codechef: true,
          github: true,
          linkedin: true,
          createdAt: true,
          updatedAt: true,
          user: { select: { name: true, email: true, image: true } },
          stats: true,
        },
      });
      if (dbUser) {
        const { summaries } = await getStudentActivity([dbUser.id]);
        currentUser = {
          id: dbUser.id,
          userId: dbUser.userId,
          name: dbUser.name,
          email: dbUser.user?.email || null,
          username: dbUser.username,
          ...summaries.get(dbUser.id),
          image: dbUser.user?.image || null,
          rollNumber: dbUser.rollNumber,
          department: dbUser.department,
          graduationYear: dbUser.graduationYear,
          profileComplete: dbUser.profileComplete,
          handles: {
            leetcode: dbUser.leetcode,
            codeforces: dbUser.codeforces,
            codechef: dbUser.codechef,
            github: dbUser.github,
            linkedin: dbUser.linkedin,
          },
          stats: {
            leetcodeSolved: dbUser.stats?.leetcodeSolved ?? 0,
            leetcodeEasySolved: dbUser.stats?.leetcodeEasySolved ?? null,
            leetcodeMediumSolved: dbUser.stats?.leetcodeMediumSolved ?? null,
            leetcodeHardSolved: dbUser.stats?.leetcodeHardSolved ?? null,
            leetcodeRating: dbUser.stats?.leetcodeRating ?? null,
            codeforcesRating: dbUser.stats?.codeforcesRating ?? null,
            codeforcesMaxRating: dbUser.stats?.codeforcesMaxRating ?? null,
            codeforcesSolved: dbUser.stats?.codeforcesSolved ?? 0,
            codechefRating: dbUser.stats?.codechefRating ?? null,
            codechefSolved: dbUser.stats?.codechefSolved ?? 0,
            codechefStars: dbUser.stats?.codechefStars ?? null,
            codechefGlobalRank: dbUser.stats?.codechefGlobalRank ?? null,
            totalScore: dbUser.stats?.totalScore ?? 0,
            ranking: dbUser.stats?.ranking ?? 1,
            departmentRanking: dbUser.stats?.departmentRanking ?? null,
            updatedAt: dbUser.stats?.updatedAt ?? dbUser.updatedAt,
          },
          rank: dbUser.stats?.ranking ?? 1,
          departmentRanking: dbUser.stats?.departmentRanking ?? null,
          createdAt: dbUser.createdAt,
          updatedAt: dbUser.updatedAt,
        };
      }
    }

    return NextResponse.json({
      success: true,
      currentUser,
      summary: { ...summary, topPerformers: publicStudents.slice(0, 5) },
      students: publicStudents,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : 'Internal server error';
    console.error('[GET /api/dashboard Error]:', error);
    return NextResponse.json(
      { success: false, error: errorMsg },
      { status: 500 }
    );
  }
}
