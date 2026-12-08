import prisma from '@/lib/prisma';

const ACTIVITY_WEEKS = 52;
const DAYS = ACTIVITY_WEEKS * 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const activeSnapshot = {
  OR: [{ leetcodeSolved: { gt: 0 } }, { codeforcesSolved: { gt: 0 } }],
};

export async function getStudentActivity(studentIds: string[]) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const startDate = new Date(today.getTime() - (DAYS - 1) * DAY_MS);
  const byStudent = new Map(studentIds.map((id) => [id, new Map<number, number>()]));

  if (studentIds.length) {
    const snapshots = await prisma.dailySnapshot.findMany({
      where: {
        studentId: { in: studentIds },
        date: { gte: startDate, lte: today },
        ...activeSnapshot,
      },
      select: { studentId: true, date: true, leetcodeSolved: true, codeforcesSolved: true },
    });

    for (const snapshot of snapshots) {
      byStudent.get(snapshot.studentId)?.set(
        snapshot.date.getTime(),
        snapshot.leetcodeSolved + snapshot.codeforcesSolved,
      );
    }
  }

  const summaries = new Map(
    [...byStudent].map(([id, days]) => [id, summarizeActivity(days, today.getTime())]),
  );
  const continuingIds = studentIds.filter((id) => {
    const days = byStudent.get(id);
    const summary = summaries.get(id);
    return summary?.currentStreak === DAYS - (days?.has(today.getTime()) ? 0 : 1);
  });

  // Only a streak that reaches the first day in the window can continue into older history.
  if (continuingIds.length) {
    const olderSnapshots = await prisma.dailySnapshot.findMany({
      where: { studentId: { in: continuingIds }, date: { lt: startDate }, ...activeSnapshot },
      orderBy: { date: 'desc' },
      select: { studentId: true, date: true },
    });
    const previousDates = new Map(continuingIds.map((id) => [id, startDate.getTime()]));
    for (const snapshot of olderSnapshots) {
      const date = snapshot.date.getTime();
      const summary = summaries.get(snapshot.studentId);
      if (!summary || previousDates.get(snapshot.studentId) !== date + DAY_MS) continue;
      previousDates.set(snapshot.studentId, date);
      summary.currentStreak += 1;
      summary.maxStreak = Math.max(summary.maxStreak, summary.currentStreak);
    }
  }

  return { startDate: startDate.getTime(), byStudent, summaries };
}

function summarizeActivity(days: Map<number, number>, today: number) {
  const dates = [...days.keys()].sort((a, b) => a - b);
  let maxStreak = 0;
  let run = 0;
  let previous = 0;
  let periodSolves = 0;

  for (const date of dates) {
    run = date - previous === DAY_MS ? run + 1 : 1;
    maxStreak = Math.max(maxStreak, run);
    periodSolves += days.get(date) ?? 0;
    previous = date;
  }

  return { currentStreak: previous >= today - DAY_MS ? run : 0, maxStreak, periodSolves };
}

export function buildActivityGrid(days: Map<number, number>, startDate: number) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const dayDetails = Array.from({ length: ACTIVITY_WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const timestamp = startDate + (week * 7 + day) * DAY_MS;
      return {
        date: new Date(timestamp).toISOString().slice(0, 10),
        formattedDate: formatter.format(timestamp),
        count: days.get(timestamp) ?? 0,
      };
    }),
  );

  return { dayDetails, gridData: dayDetails.map((week) => week.map((day) => day.count)) };
}
