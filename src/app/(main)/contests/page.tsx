'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { ContestCalendar } from '@/features/calendar/components/ContestCalendar';
import {
  Calendar,
  Clock,
  ExternalLink,
  Sparkles,
  Users,
} from 'lucide-react';
import CapybaraLoader from '@/components/ui/CapybaraLoader';
import { getContests, upcomingContests } from '@/lib/api';
import type { Contest } from '@/types';

export default function ContestsPage() {
  const [filter, setFilter] = useState<'ALL' | 'Internal' | 'Codeforces' | 'LeetCode' | 'CodeChef'>('ALL');
  const [contests, setContests] = useState<Contest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [registeringId, setRegisteringId] = useState<string>();
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fetchContestsList = async () => {
    setIsLoading(true);
    setLoadError(false);
    try {
      setContests(await getContests());
    } catch {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchContestsList();
  }, []);

  const handleRegisterContest = async (contestId: string, title: string) => {
    setRegisteringId(contestId);
    setToastMessage(null);
    try {
      const res = await fetch('/api/contests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contestId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Unable to register. Please try again.');
      setContests((items) => items.map((contest) => contest.id === contestId
        ? { ...contest, isRegisteredByMe: true, registeredCount: data.registeredCount ?? contest.registeredCount }
        : contest));
      setToastMessage(`Enrolled in ${title}.`);
    } catch (error) {
      setToastMessage(error instanceof Error ? error.message : 'Unable to register.');
    } finally {
      setRegisteringId(undefined);
    }
  };

  const upcoming = useMemo(() => upcomingContests(contests), [contests]);
  const flagshipContest = useMemo(() => {
    return upcoming.find((c) => Boolean(c.isInternal || c.platform === 'NSEC Internal' || c.url?.startsWith('/contests/'))) || upcoming[0] || null;
  }, [upcoming]);

  const filteredContests = useMemo(() => upcoming.filter((cnt) => {
    const isInternal = Boolean(cnt.isInternal || cnt.platform === 'NSEC Internal' || cnt.url?.startsWith('/contests/'));
    if (filter === 'ALL') return true;
    if (filter === 'Internal') return isInternal;
    return cnt.platform === filter;
  }), [upcoming, filter]);

  if (isLoading) {
    return <CapybaraLoader />;
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-golden-sand/20 text-tomato-jam border border-onyx/12 text-xs font-extrabold uppercase tracking-wider mb-2">
            <Calendar className="w-3.5 h-3.5 text-tomato-jam" />
            Live Synced Match Schedule
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-onyx tracking-tight">
            Upcoming Contest Calendar
          </h1>
          <p className="text-sm text-onyx/70 mt-1 max-w-xl">
            Live auto-synced schedules from Codeforces, LeetCode, CodeChef, and internal NSEC coding rounds.
          </p>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-2xl bg-white p-4">
          Unable to load contests.{' '}
          <button type="button" className="font-bold underline" onClick={fetchContestsList}>Try again</button>
        </div>
      )}

      {toastMessage && (
        <div className="p-4 rounded-2xl bg-white border border-onyx/12 text-onyx font-bold text-sm shadow-md flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-tomato-jam" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Flagship Championship Highlight */}
      {flagshipContest && (
        <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-onyx text-white p-4 sm:p-6 md:p-8 shadow-md border border-white/10">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 min-w-0">
              <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-tomato-jam text-white text-[11px] sm:text-xs font-black uppercase tracking-wider max-w-full">
                <span>{flagshipContest.isInternal ? 'NSEC Major Contest' : `${flagshipContest.platform} Major`}</span>
                <span>•</span>
                <span>{flagshipContest.badge || '2.0x Multiplier'}</span>
              </div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-white break-words">
                {flagshipContest.title}
              </h2>
              <p className="text-xs sm:text-sm text-white/70 max-w-xl">
                {flagshipContest.description || 'Solve algorithmic challenges curated by senior mentors. Scores count directly toward individual standings and inter-department trophies.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs font-bold text-golden-sand pt-1">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-tomato-jam shrink-0" />
                  <span>
                    {new Date(flagshipContest.startTime).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} ({flagshipContest.duration})
                  </span>
                </span>
                <span className="hidden sm:inline">•</span>
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-golden-sand shrink-0" />
                  <span>{flagshipContest.registeredCount || 0} Registered Coders</span>
                </span>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-3 w-full md:w-auto">
              {Boolean(flagshipContest.isInternal || flagshipContest.platform === 'NSEC Internal' || flagshipContest.url?.startsWith('/contests/')) ? (
                <Link
                  href={`/contests/${flagshipContest.id}`}
                  className="w-full md:w-auto px-6 sm:px-8 py-3.5 rounded-2xl font-black text-sm shadow-lg transition-transform cursor-pointer inline-flex items-center justify-center gap-2 bg-tomato-jam text-white hover:scale-105 shadow-tomato-jam/30 text-center"
                >
                  <span>{flagshipContest.isRegisteredByMe ? 'View Pass & Arena' : 'Register & Details'}</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </Link>
              ) : flagshipContest.url && flagshipContest.url.startsWith('http') ? (
                <a
                  href={flagshipContest.url}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full md:w-auto px-6 sm:px-8 py-3.5 rounded-2xl font-black text-sm shadow-lg transition-transform cursor-pointer inline-flex items-center justify-center gap-2 bg-tomato-jam text-white hover:scale-105 shadow-tomato-jam/30 text-center"
                >
                  <span>Open Contest Arena</span>
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled={flagshipContest.isRegisteredByMe || registeringId !== undefined}
                  onClick={() => handleRegisterContest(flagshipContest.id, flagshipContest.title)}
                  className={`w-full md:w-auto px-6 sm:px-8 py-3.5 rounded-2xl font-black text-sm shadow-lg transition-transform cursor-pointer text-center ${
                    flagshipContest.isRegisteredByMe
                      ? 'bg-emerald-600 text-white cursor-default'
                      : 'bg-tomato-jam text-white hover:scale-105 shadow-tomato-jam/30'
                  }`}
                >
                  {flagshipContest.isRegisteredByMe ? 'Enrolled in Contest ✓' : 'Register for Contest'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Grid: Multi-Platform Calendar on Left, List on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl sm:rounded-3xl p-3 sm:p-6 border border-onyx/12 shadow-sm">
          <ContestCalendar contests={contests} onRegister={handleRegisterContest} />
        </div>

        {/* Filterable Contest List */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'Internal', 'Codeforces', 'LeetCode', 'CodeChef'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filter === tab
                    ? 'bg-tomato-jam text-white shadow-xs'
                    : 'bg-white border border-onyx/12 text-onyx/70 hover:bg-golden-sand/15'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {isLoading ? (
              <div className="p-8 text-center bg-white rounded-2xl border border-onyx/12 text-xs font-bold text-onyx/50">
                Loading live contests...
              </div>
            ) : filteredContests.length > 0 ? (
              filteredContests.map((c) => {
                const isReg = c.isRegisteredByMe;
                return (
                  <div
                    key={c.id}
                    className="p-4 rounded-2xl bg-white border border-onyx/12 shadow-2xs space-y-2 hover:border-onyx/30 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-golden-sand/25 text-onyx">
                        {c.platform}
                      </span>
                      <span className="text-[10px] font-bold text-onyx/60">
                        {new Date(c.startTime).toLocaleDateString([], { month: 'short', day: 'numeric' })} • {c.duration}
                      </span>
                    </div>

                    <h3 className="text-sm font-black text-onyx leading-snug">
                      {c.title}
                    </h3>

                    <div className="flex items-center justify-between pt-2 border-t border-onyx/8">
                      <span className="text-[11px] font-semibold text-onyx/70">
                        {c.registeredCount || 0} registered
                      </span>

                      {Boolean(c.isInternal || c.platform === 'NSEC Internal' || c.url?.startsWith('/contests/')) ? (
                        <Link
                          href={`/contests/${c.id}`}
                          className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                            isReg
                              ? 'bg-emerald-600 text-white'
                              : 'bg-tomato-jam text-white hover:bg-[#E8890C]'
                          }`}
                        >
                          {isReg ? 'View Pass ✓' : 'Register'}
                        </Link>
                      ) : c.url && c.url.startsWith('http') ? (
                        <a
                          href={c.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-tomato-jam hover:underline"
                        >
                          <span>Open Round</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled={isReg || registeringId !== undefined}
                          onClick={() => handleRegisterContest(c.id, c.title)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                            isReg
                              ? 'bg-emerald-600 text-white cursor-default'
                              : 'bg-tomato-jam text-white hover:bg-[#E8890C]'
                          }`}
                        >
                          {isReg ? 'Enrolled ✓' : 'Register'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center bg-white rounded-2xl border border-onyx/12 text-xs font-bold text-onyx/50">
                No contests found for this filter.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
