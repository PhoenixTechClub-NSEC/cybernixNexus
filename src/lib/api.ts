import type { DashboardStudent, DashboardSummary } from '@/app/api/dashboard/route';
import {
  UserProfile,
  EditorialPreview,
  Contest,
  DepartmentStat,
  MonthlyAchievement,
} from '@/types';

export async function getCurrentUser(): Promise<UserProfile | null> {
  try {
    const res = await fetch('/api/dashboard');
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.currentUser) {
        return data.currentUser;
      }
    }
  } catch (err) {
    console.error('Failed to fetch current user from API', err);
  }
  return null;
}

export async function getDashboardData(limit: number = 30, signal?: AbortSignal) {
  const res = await fetch(`/api/dashboard?limit=${limit}`, { signal });
  const data = await res.json();
  if (!res.ok || !data.success || !Array.isArray(data.students)) {
    throw new Error('Unable to load rankings.');
  }
  return { users: mapLeaderboard(data.students), summary: data.summary as DashboardSummary };
}

export async function getLeaderboard(limit: number = 30): Promise<UserProfile[]> {
  return (await getDashboardData(limit)).users;
}

function mapLeaderboard(students: DashboardStudent[]): UserProfile[] {
  return students.map((s): UserProfile => {
    const gradYear = s.graduationYear || 2026;
    const currentYear = new Date().getFullYear();
    const calculatedYear = Math.max(1, Math.min(4, 5 - (gradYear - currentYear)));
    const yearString = `${calculatedYear === 1 ? '1st' : calculatedYear === 2 ? '2nd' : calculatedYear === 3 ? '3rd' : '4th'} Year`;
    const totalScore = s.stats?.totalScore ?? 0;
    const lcSolved = s.stats?.leetcodeSolved ?? 0;
    const cfSolved = s.stats?.codeforcesSolved ?? 0;
    const ccSolved = s.stats?.codechefSolved ?? 0;
    const totalSolved = lcSolved + cfSolved + ccSolved;
    const lcEasy = s.stats?.leetcodeEasySolved ?? Math.round(lcSolved * 0.4);
    const lcMedium = s.stats?.leetcodeMediumSolved ?? Math.round(lcSolved * 0.5);
    const lcHard = s.stats?.leetcodeHardSolved ?? Math.round(lcSolved * 0.1);
    const nextTierScore = totalScore < 2000 ? 2000 : totalScore < 10000 ? 10000 : totalScore < 30000 ? 30000 : 55500;

    const ccRating = s.stats?.codechefRating || 0;
    const ccStars = s.stats?.codechefStars;
    let ccBadge = 'Active';
    if (ccRating >= 2000) ccBadge = `${ccStars || '5★'} Div 1`;
    else if (ccRating >= 1600) ccBadge = `${ccStars || '3★'} Div 2`;
    else if (ccRating >= 1400) ccBadge = `${ccStars || '2★'} Div 3`;
    else if (ccRating > 0) ccBadge = `${ccStars || '1★'} Div 4`;

    return {
      id: s.id,
      name: s.name || 'NSEC Programmer',
      username: s.username || 'student',
      avatar: s.image || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      email: '',
      bio: `${s.department} '${String(gradYear).slice(2)} @ NSEC`,
      department: (s.department || 'CSE') as UserProfile['department'],
      year: yearString,
      collegeRank: s.rank || s.stats?.ranking || 1,
      deptRank: s.departmentRanking || s.stats?.departmentRanking || 1,
      level: Math.max(1, Math.min(100, Math.floor(totalScore / 500))),
      tier: totalScore > 30000 ? 'Phoenix' : totalScore > 10000 ? 'Flame' : totalScore > 2000 ? 'Ember' : 'Spark',
      cpScore: totalScore,
      nextTierScore,
      currentStreak: s.currentStreak ?? 0,
      maxStreak: s.maxStreak ?? 0,
      contestWinRate: 0,
      solvedByDifficulty: {
        easy: lcEasy,
        medium: lcMedium,
        hard: lcHard,
        total: totalSolved,
      },
      platforms: [
        ...(s.handles?.codeforces ? [{
          platform: 'Codeforces' as const,
          handle: s.handles.codeforces,
          rating: s.stats?.codeforcesRating || 0,
          solvedCount: s.stats?.codeforcesSolved || 0,
          weight: 1.75,
          profileUrl: `https://codeforces.com/profile/${s.handles.codeforces}`,
        }] : []),
        ...(s.handles?.leetcode ? [{
          platform: 'LeetCode' as const,
          handle: s.handles.leetcode,
          rating: s.stats?.leetcodeRating || 0,
          solvedCount: s.stats?.leetcodeSolved || 0,
          weight: 1.5,
          profileUrl: `https://leetcode.com/u/${s.handles.leetcode}`,
        }] : []),
        ...(s.handles?.codechef ? [{
          platform: 'CodeChef' as const,
          handle: s.handles.codechef,
          rating: ccRating,
          solvedCount: ccSolved,
          weight: 1.25,
          badge: ccBadge,
          globalRank: s.stats?.codechefGlobalRank || null,
          profileUrl: `https://www.codechef.com/users/${s.handles.codechef}`,
        }] : []),
      ],
      badges: [],
      dsaTopics: [],
      recentActivities: [],
    };
  });
}

let summaryRequest: Promise<DashboardSummary> | undefined;

export function getDashboardSummary() {
  summaryRequest ??= fetch('/api/dashboard?view=summary')
    .then(async (res) => {
      const data = await res.json();
      if (!res.ok || !data.success || !data.summary) throw new Error('Unable to load the dashboard summary.');
      return data.summary as DashboardSummary;
    })
    .finally(() => {
      summaryRequest = undefined;
    });
  return summaryRequest;
}

export async function getDepartmentStats(): Promise<DepartmentStat[]> {
  try {
    const { departmentStats } = await getDashboardSummary();
    return departmentStats.map((dept) => ({
      name: dept.department as DepartmentStat['name'],
      rank: dept.rank,
      averageRating: dept.averageScore,
      totalSolved: dept.totalSolved,
      topCoderName: dept.topCoderName,
      topCoderScore: dept.topCoderScore,
      seasonalMultiplier: dept.seasonalMultiplier,
      activeStudentsCount: dept.studentCount,
    }));
  } catch (err) {
    console.error('Failed to fetch department stats from API', err);
    return [];
  }
}

export async function getMonthlyAchievements(): Promise<MonthlyAchievement[]> {
  try {
    const res = await fetch('/api/achievements/monthly');
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.achievements)) {
        return data.achievements;
      }
    }
  } catch (err) {
    console.error('Failed to fetch monthly achievements from API', err);
  }
  return [];
}

export async function getEditorials(): Promise<EditorialPreview[]> {
  try {
    const res = await fetch('/api/editorials');
    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.editorials)) {
        return data.editorials;
      }
    }
  } catch (err) {
    console.error('Failed to fetch editorials from API', err);
  }
  return [];
}

let contestRequest: Promise<Contest[]> | undefined;

export function getContests(): Promise<Contest[]> {
  contestRequest ??= fetch('/api/contests')
    .then(async (res) => {
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.contests)) {
        throw new Error('Unable to load contests.');
      }
      return data.contests;
    })
    .finally(() => {
      contestRequest = undefined;
    });
  return contestRequest;
}

export function upcomingContests(contests: Contest[]) {
  const now = Date.now();
  return contests.filter((contest) => new Date(contest.startTime).getTime() > now);
}
