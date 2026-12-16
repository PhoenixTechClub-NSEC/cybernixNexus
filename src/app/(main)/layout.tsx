'use client';

import { useEffect, useReducer, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { ContestNotifications } from '@/components/layout/ContestNotifications';
import { Sidebar } from '@/components/layout/Sidebar';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import CapybaraLoader from '@/components/ui/CapybaraLoader';
import { useUser } from '@/components/providers/UserProvider';
import { getContests, upcomingContests } from '@/lib/api';
import { authPageUrl } from '@/lib/auth-navigation';
import type { Contest } from '@/types';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  const { user, profileStatus, refreshUser } = useUser();
  const [isRetryingProfile, setIsRetryingProfile] = useState(false);
  const [notificationRefresh, refreshNotifications] = useReducer((count: number) => count + 1, 0);
  const [contests, setContests] = useState<Contest[]>();
  const [notificationError, setNotificationError] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const notificationStorageKey = `cybernix_read_contests:${user.id}`;

  useEffect(() => {
    const { pathname, search, hash } = window.location;
    const destination = pathname + search + hash;
    if (status === 'unauthenticated') {
      router.replace(authPageUrl('/login', destination));
    } else if (status === 'authenticated' && profileStatus === 'incomplete') {
      router.replace(authPageUrl('/signup', destination));
    }
  }, [status, profileStatus, router]);

  useEffect(() => {
    if (!user.id) return;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(notificationStorageKey) ?? '[]');
      setReadIds(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []);
    } catch {
      setReadIds([]);
    }
  }, [user.id, notificationStorageKey]);

  function markRead(ids: string[]) {
    const next = [...new Set([...readIds, ...ids])].slice(-50);
    setReadIds(next);
    try {
      localStorage.setItem(notificationStorageKey, JSON.stringify(next));
    } catch {
      // Keep read items in memory when storage is unavailable.
    }
  }

  useEffect(() => {
    if (status !== 'authenticated' || profileStatus !== 'ready') return;

    let active = true;
    setNotificationError(false);
    getContests()
      .then((feed) => {
        if (active) setContests(upcomingContests(feed).slice(0, 5));
      })
      .catch(() => {
        if (active) setNotificationError(true);
      });
    return () => { active = false; };
  }, [status, profileStatus, user.id, notificationRefresh]);

  if (status === 'authenticated' && profileStatus === 'error') {
    return (
      <main className="min-h-dvh grid place-content-center justify-items-center gap-4 p-4 text-center">
        <h1 className="text-xl font-bold" role="alert">Unable to load your profile</h1>
        <button
          type="button"
          disabled={isRetryingProfile}
          onClick={async () => {
            setIsRetryingProfile(true);
            try {
              await refreshUser();
            } finally {
              setIsRetryingProfile(false);
            }
          }}
          className="rounded-xl bg-onyx px-4 py-2 font-semibold text-white disabled:opacity-60"
        >
          {isRetryingProfile ? 'Retrying…' : 'Try again'}
        </button>
      </main>
    );
  }

  if (status !== 'authenticated' || profileStatus !== 'ready') {
    return <CapybaraLoader />;
  }

  const notificationProps = {
    contests,
    readIds,
    loadError: notificationError,
    refresh: refreshNotifications,
    markRead,
  };

  return (
    <div className="min-h-dvh w-full bg-[#FFF1D6] text-onyx flex flex-col">
      <div className="lg:hidden shrink-0 sticky top-0 z-50 bg-[#FFF1D6]">
        <Navbar notifications={<ContestNotifications {...notificationProps} />} />
      </div>
      <div className="flex-1 w-full flex">
        <Sidebar />
        <div className="flex-1 min-w-0 px-4 sm:px-8 py-5 flex flex-col gap-5 lg:ml-72">
          <header className="hidden lg:flex items-center justify-end gap-3 py-1">
            <ContestNotifications {...notificationProps} />
            <Link href="/profile" aria-label="Open your profile">
              <img src={user.avatar} alt="" className="w-9 h-9 rounded-full object-cover ring-2 ring-tomato-jam/40" />
            </Link>
          </header>
          <main className="flex-1 w-full">{children}</main>
          <Footer />
        </div>
      </div>
    </div>
  );
}
