'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { UserProfile, TierName } from '@/types';

const INITIAL_EMPTY_USER: UserProfile = {
  id: '',
  name: 'Programmer',
  username: 'student',
  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  email: '',
  bio: 'NSEC Student Programmer',
  role: 'STUDENT',
  department: 'CSE',
  year: '1st Year',
  collegeRank: 0,
  deptRank: 0,
  level: 1,
  tier: 'Spark',
  cpScore: 0,
  nextTierScore: 2000,
  currentStreak: 0,
  maxStreak: 0,
  contestWinRate: 0,
  solvedByDifficulty: { easy: 0, medium: 0, hard: 0, total: 0 },
  platforms: [],
  badges: [],
  dsaTopics: [],
  recentActivities: [],
};

interface UserContextType {
  user: UserProfile;
  profileStatus: ProfileStatus;
  updateUser: (updates: Partial<UserProfile>) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

function getCodechefBadge(rating: number, stars?: string | null): string {
  if (!rating || rating === 0) return 'Unrated';
  let starStr = '1★';
  let div = 'Div 4';
  if (rating >= 2500) { starStr = '7★'; div = 'Div 1'; }
  else if (rating >= 2200) { starStr = '6★'; div = 'Div 1'; }
  else if (rating >= 2000) { starStr = '5★'; div = 'Div 1'; }
  else if (rating >= 1800) { starStr = '4★'; div = 'Div 2'; }
  else if (rating >= 1600) { starStr = '3★'; div = 'Div 2'; }
  else if (rating >= 1400) { starStr = '2★'; div = 'Div 3'; }
  else { starStr = '1★'; div = 'Div 4'; }

  const starDisplay = stars ? (stars.includes('★') ? stars : `${stars}★`) : starStr;
  return `${starDisplay} • ${div}`;
}

type ProfileStatus = 'loading' | 'ready' | 'incomplete' | 'error';

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const userId = session?.user.id;
  const [user, setUser] = useState<UserProfile>(INITIAL_EMPTY_USER);
  const [profile, setProfile] = useState<{ userId: string; status: ProfileStatus }>();
  const abortControllerRef = React.useRef<AbortController | null>(null);

  const refreshUser = useCallback(async () => {
    if (!userId) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const { signal } = controller;

    try {
      const res = await fetch('/api/student', { cache: 'no-store', signal });
      if (!res.ok) throw new Error('Unable to load your profile');
      const data = await res.json();
      if (signal.aborted) return;
      if (data.student) {
        const s = data.student;
        const dbImage = s.user?.image || data.user?.image;
        const totalScore = s.stats?.totalScore ?? 0;
        const lcSolved = s.stats?.leetcodeSolved ?? 0;
        const cfSolved = s.stats?.codeforcesSolved ?? 0;
        const ccSolved = (s.stats as any)?.codechefSolved ?? 0;
        const totalSolved = lcSolved + cfSolved + ccSolved;

        const level = Math.max(1, Math.min(100, Math.floor(totalScore / 500)));
        const tier = (totalScore > 30000 ? 'Phoenix' : totalScore > 10000 ? 'Flame' : totalScore > 2000 ? 'Ember' : 'Spark') as TierName;

        const { currentStreak = 0, maxStreak = 0 } = s.activity ?? {};

        const gradYear = s.graduationYear || 2026;
        const currentYear = new Date().getFullYear();
        const calculatedYear = Math.max(1, Math.min(4, 5 - (gradYear - currentYear)));
        const yearString = `${calculatedYear === 1 ? '1st' : calculatedYear === 2 ? '2nd' : calculatedYear === 3 ? '3rd' : '4th'} Year`;

        const lcEasy = s.stats?.leetcodeEasySolved ?? Math.round(lcSolved * 0.4);
        const lcMedium = s.stats?.leetcodeMediumSolved ?? Math.round(lcSolved * 0.5);
        const lcHard = s.stats?.leetcodeHardSolved ?? Math.round(lcSolved * 0.1);

        const nextTierScore = totalScore < 2000 ? 2000 : totalScore < 10000 ? 10000 : totalScore < 30000 ? 30000 : 55500;

        const dsaTopics = [
          { topic: 'Arrays & Two Pointers', count: Math.round(totalSolved * 0.28), color: 'bg-tomato-jam' },
          { topic: 'Dynamic Programming', count: Math.round(totalSolved * 0.22), color: 'bg-pine-teal' },
          { topic: 'Trees & Graphs', count: Math.round(totalSolved * 0.18), color: 'bg-onyx' },
          { topic: 'Strings & HashMaps', count: Math.round(totalSolved * 0.15), color: 'bg-golden-sand' },
          { topic: 'Math & Greedy', count: Math.round(totalSolved * 0.17), color: 'bg-tomato-jam' },
        ];

        const newUserProfile = {
          id: s.id,
          name: s.name || s.user?.email?.split('@')[0] || 'NSEC Student',
          username: s.username || (s.user?.email ? s.user.email.split('@')[0] : 'student'),
          avatar: dbImage || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
          email: s.user?.email || '',
          bio: s.bio || `${s.department} '${String(gradYear).slice(2)} @ NSEC`,
          role: s.user?.role || data.user?.role || 'STUDENT',
          department: s.department || 'CSE',
          year: yearString,
          rollNumber: s.rollNumber || '',
          graduationYear: gradYear,
          github: s.github || '',
          linkedin: s.linkedin || '',
          hackerrank: s.hackerrank || '',
          collegeRank: s.stats?.ranking ?? 0,
          deptRank: s.stats?.departmentRanking ?? 0,
          level,
          tier,
          cpScore: totalScore,
          nextTierScore,
          currentStreak,
          maxStreak,
          contestWinRate: 0,
          solvedByDifficulty: {
            easy: lcEasy,
            medium: lcMedium,
            hard: lcHard,
            total: totalSolved,
          },
          platforms: [
            {
              platform: 'LeetCode' as const,
              handle: s.leetcode || '',
              rating: s.stats?.leetcodeRating || 0,
              solvedCount: lcSolved,
              weight: 1.5,
              profileUrl: s.leetcode ? `https://leetcode.com/u/${s.leetcode}` : undefined,
            },
            {
              platform: 'Codeforces' as const,
              handle: s.codeforces || '',
              rating: s.stats?.codeforcesRating || 0,
              solvedCount: cfSolved,
              weight: 1.75,
              profileUrl: s.codeforces ? `https://codeforces.com/profile/${s.codeforces}` : undefined,
              ...(s.stats?.codeforcesRank ? { cfRank: s.stats.codeforcesRank } : {}),
              ...(s.stats?.codeforcesMaxRank ? { cfMaxRank: s.stats.codeforcesMaxRank } : {}),
              ...(s.stats?.codeforcesAvatar ? { cfAvatar: s.stats.codeforcesAvatar } : {}),
              ...(s.stats?.codeforcesContribution != null ? { cfContribution: s.stats.codeforcesContribution } : {}),
            },
            { 
              platform: 'CodeChef' as const, 
              handle: s.codechef || '', 
              rating: s.stats?.codechefRating || 0, 
              solvedCount: ccSolved, 
              weight: 1.25,
              profileUrl: s.codechef ? `https://www.codechef.com/users/${s.codechef}` : undefined,
              globalRank: (s.stats as any)?.codechefGlobalRank || null,
              badge: getCodechefBadge(s.stats?.codechefRating || 0, (s.stats as any)?.codechefStars),
            },
            ...(s.hackerrank
              ? [
                  {
                    platform: 'HackerRank' as const,
                    handle: s.hackerrank,
                    rating: 0,
                    solvedCount: 0,
                    weight: 1.0,
                    profileUrl: `https://www.hackerrank.com/profile/${s.hackerrank}`,
                  },
                ]
              : []),
          ],
          badges: s.badges || [],
          dsaTopics,
          recentActivities: s.recentActivities || [],
        };

        setUser(newUserProfile);
        setProfile({ userId, status: s.profileComplete ? 'ready' : 'incomplete' });
      } else {
        setUser(INITIAL_EMPTY_USER);
        setProfile({ userId, status: 'incomplete' });
      }
    } catch (error) {
      if (!signal.aborted) {
        console.error('Failed to fetch student profile', error);
        setProfile({ userId, status: 'error' });
      }
    }
  }, [userId]);

  useEffect(() => {
    if (userId) void refreshUser();
    return () => abortControllerRef.current?.abort();
  }, [userId, refreshUser]);

  const updateUser = (updates: Partial<UserProfile>) => {
    setUser((prev) => ({ ...prev, ...updates }));
  };

  const logout = async () => {
    try {
      localStorage.removeItem('cybernix_user_cache');
    } catch {
      // Storage may be unavailable in this browser.
    }
    setUser(INITIAL_EMPTY_USER);
    setProfile(undefined);
    await signOut({ callbackUrl: '/login', redirect: true });
  };

  const profileStatus = profile && profile.userId === userId
    ? profile.status
    : status === 'authenticated' && !userId ? 'error' : 'loading';
  const currentUser = profile && profile.userId === userId ? user : INITIAL_EMPTY_USER;

  return (
    <UserContext.Provider value={{ user: currentUser, profileStatus, updateUser, refreshUser, logout }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
