'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { Bell } from 'lucide-react';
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
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [contests, setContests] = useState<Contest[]>();
  const [notificationError, setNotificationError] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const notificationRef = useRef<HTMLDivElement>(null);
  const notificationStorageKey = `cybernix_read_contests:${user.id}`;
  const hasUnread = contests?.some((contest) => !readIds.includes(contest.id));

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
    if (!isNotificationsOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!notificationRef.current?.contains(event.target as Node)) setIsNotificationsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsNotificationsOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isNotificationsOpen]);

  function toggleNotifications() {
    const open = !isNotificationsOpen;
    setIsNotificationsOpen(open);
    if (open) {
      setNotificationError(false);
      getContests()
        .then((feed) => setContests(upcomingContests(feed).slice(0, 5)))
        .catch(() => setNotificationError(true));
    }
  }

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

  return (
    <div className="min-h-dvh w-full bg-[#FFF1D6] text-onyx flex flex-col">
      <div className="lg:hidden shrink-0 sticky top-0 z-50 bg-[#FFF1D6]">
        <Navbar />
      </div>
      <div className="flex-1 w-full flex">
        <Sidebar />
        <div className="flex-1 min-w-0 px-4 sm:px-8 py-5 flex flex-col gap-5 lg:ml-72">
          <header className="hidden lg:flex items-center justify-end gap-3 py-1">
            <div className="relative" ref={notificationRef}>
              <button
                type="button"
                onClick={toggleNotifications}
                className="relative w-9 h-9 rounded-xl bg-white border border-pine-teal/30 hover:bg-golden-sand/30 flex items-center justify-center"
                aria-label="Notifications"
                aria-expanded={isNotificationsOpen}
                aria-controls="contest-notifications"
              >
                <Bell className="w-4 h-4" />
                {hasUnread && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-tomato-jam" />}
              </button>
              <div
                id="contest-notifications"
                hidden={!isNotificationsOpen}
                className="absolute top-full right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-onyx/10 z-50"
              >
                <h2 className="p-3.5 border-b border-onyx/10 text-sm font-bold">Contest notifications</h2>
                <div className="max-h-80 overflow-y-auto p-2" aria-live="polite">
                  {notificationError && <p className="p-2 text-xs">Unable to refresh contest notifications.</p>}
                  {!contests && !notificationError && <p className="p-2 text-xs">Loading contests…</p>}
                  {contests?.length === 0 && <p className="p-2 text-xs">No upcoming contests.</p>}
                  {contests?.map((contest) => (
                    <Link
                      key={contest.id}
                      href={contest.isInternal ? `/contests/${contest.id}` : '/contests'}
                      onClick={() => {
                        markRead([contest.id]);
                        setIsNotificationsOpen(false);
                      }}
                      className="block rounded-xl p-2.5 text-xs hover:bg-golden-sand/20"
                    >
                      <span className="block font-bold">{contest.title}</span>
                      <span>{new Date(contest.startTime).toLocaleString()}</span>
                    </Link>
                  ))}
                </div>
                {hasUnread && (
                  <button
                    type="button"
                    onClick={() => markRead((contests ?? []).map(({ id }) => id))}
                    className="w-full border-t border-onyx/10 p-2 text-xs font-bold hover:underline"
                  >
                    Mark all as read
                  </button>
                )}
              </div>
            </div>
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
