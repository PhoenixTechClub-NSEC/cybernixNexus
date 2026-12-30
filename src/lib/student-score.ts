import type { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';

export const EDITORIAL_POINTS = 50;

export function withStudentScoreTransaction<T>(
  studentId: string,
  update: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    // Serialize publishing, deleting, and platform score recalculation for this student.
    await tx.$queryRaw`SELECT "id" FROM "Student" WHERE "id" = ${studentId} FOR NO KEY UPDATE`;
    return update(tx);
  });
}

export async function countEditorialPoints(tx: Prisma.TransactionClient, studentId: string): Promise<number> {
  return EDITORIAL_POINTS * await tx.editorial.count({ where: { authorId: studentId } });
}

export async function recalculateStudentScore(tx: Prisma.TransactionClient, studentId: string): Promise<number> {
  const stats = await tx.studentStats.findUnique({ where: { studentId } });
  const platformScore = stats ? calculateTotalScore(stats) : 0;
  const totalScore = platformScore + await countEditorialPoints(tx, studentId);
  await tx.studentStats.upsert({
    where: { studentId },
    create: { studentId, totalScore },
    update: { totalScore },
  });
  return totalScore;
}

function nonNegative(value?: number | null): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

// we are calculating total score using this formula here TOTAL SCORE
export function calculateTotalScore(stats: {
  leetcodeSolved: number;
  leetcodeEasySolved?: number;
  leetcodeMediumSolved?: number;
  leetcodeHardSolved?: number;
  leetcodeRating: number | null;
  codeforcesRating: number | null;
  codeforcesSolved: number;
  codechefRating: number | null;
  codechefSolved?: number;
  streakDays?: number;
}): number {
  const lcTotal = nonNegative(stats.leetcodeSolved);
  const rawEasy = nonNegative(stats.leetcodeEasySolved);
  const rawMedium = nonNegative(stats.leetcodeMediumSolved);
  const rawHard = nonNegative(stats.leetcodeHardSolved);
  const hasLcBreakdown = rawEasy > 0 || rawMedium > 0 || rawHard > 0;

  // Prisma defaults easy/medium/hard to 0, so fall back to the 40/50/10 split when only total is known.
  const easy = hasLcBreakdown ? rawEasy : Math.round(lcTotal * 0.4);
  const medium = hasLcBreakdown ? rawMedium : Math.round(lcTotal * 0.5);
  const hard = hasLcBreakdown ? rawHard : Math.round(lcTotal * 0.1);

  // LeetCode: (Easy * 10 + Medium * 30 + Hard * 75) * 1.5 Weight
  const lcRawPoints = easy * 10 + medium * 30 + hard * 75;
  const lcPoints = lcRawPoints * 1.5;

  // Codeforces: Solved * 35 (reflecting higher difficulty) * 1.75 Weight
  const cfSolvedPoints = nonNegative(stats.codeforcesSolved) * 35 * 1.75;

  // CodeChef: Solved * 20 * 1.25 Weight + Rating bonus
  const ccSolvedPoints = nonNegative(stats.codechefSolved) * 20 * 1.25;
  const ccRating = nonNegative(stats.codechefRating);
  const ccRatingPoints = ccRating > 0 ? Math.max(0, ccRating - 500) * 0.5 * 1.25 : 0;
  const ccPoints = ccSolvedPoints + ccRatingPoints;

  // Streak Multiplier bonus: +0.01x per active streak day up to 1.60x (60 days)
  const streak = nonNegative(stats.streakDays);
  const streakMultiplier = Math.min(1.6, 1.0 + streak * 0.01);

  return Math.round((lcPoints + cfSolvedPoints + ccPoints) * streakMultiplier);
}

/**
 * Assign standard competition ranks (tied totalScore shares the same rank)
 * for both overall college ranking and per-department ranking.
 */
export async function recalculateRankings(): Promise<void> {
  const allStats = await prisma.studentStats.findMany({
    orderBy: {
      totalScore: 'desc',
    },
    include: {
      student: {
        select: { department: true },
      },
    },
  });

  if (allStats.length === 0) return;

  const assignCompetitionRanks = (items: typeof allStats): Map<string, number> => {
    const sorted = [...items].sort((a, b) => b.totalScore - a.totalScore);
    const rankMap = new Map<string, number>();
    let currentRank = 1;
    sorted.forEach((stat, index) => {
      if (index > 0 && stat.totalScore < sorted[index - 1].totalScore) {
        currentRank = index + 1;
      }
      rankMap.set(stat.id, currentRank);
    });
    return rankMap;
  };

  const overallRankMap = assignCompetitionRanks(allStats);

  const deptGroups = new Map<string, typeof allStats>();
  allStats.forEach((stat) => {
    const dept = stat.student?.department || 'DEFAULT';
    if (!deptGroups.has(dept)) {
      deptGroups.set(dept, []);
    }
    deptGroups.get(dept)!.push(stat);
  });

  const deptRankMap = new Map<string, number>();
  deptGroups.forEach((deptStats) => {
    const groupRanks = assignCompetitionRanks(deptStats);
    groupRanks.forEach((rank, id) => deptRankMap.set(id, rank));
  });

  const updatesToApply = allStats.filter((stat) => {
    const newRank = overallRankMap.get(stat.id) || 1;
    const newDeptRank = deptRankMap.get(stat.id) || 1;
    return stat.ranking !== newRank || stat.departmentRanking !== newDeptRank;
  });

  // Batch updates in chunks of 5 to protect Supabase Postgres connection pool
  const BATCH_SIZE = 5;
  for (let i = 0; i < updatesToApply.length; i += BATCH_SIZE) {
    const batch = updatesToApply.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map((stat) =>
        prisma.studentStats.update({
          where: { id: stat.id },
          data: {
            ranking: overallRankMap.get(stat.id) || 1,
            departmentRanking: deptRankMap.get(stat.id) || 1,
          },
        })
      )
    );
  }
}
