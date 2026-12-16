'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { getContests } from '@/lib/api';
import type { Contest } from '@/types';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  CalendarDays,
} from 'lucide-react';

export interface ContestEvent {
  id: string;
  title: string;
  time: string;
  platform: 'Codeforces' | 'LeetCode' | 'CodeChef' | 'AtCoder' | 'NSEC' | string;
  badge: string;
  duration: string;
  ratedFor: string;
  url: string;
  type: 'major' | 'regular';
  isInternal?: boolean;
}

function formatDateKey(date: Date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

export function ContestCalendar({
  contests,
  onRegister,
}: {
  contests?: Contest[];
  onRegister?: (id: string, title: string) => Promise<void>;
}) {
  const now = new Date();
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date(now.getFullYear(), now.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState<Date>(now);

  const [loadedContests, setLoadedContests] = useState<Contest[]>();
  const [loadError, setLoadError] = useState(false);
  const [registrationError, setRegistrationError] = useState('');
  const [registeringId, setRegisteringId] = useState<string>();
  const [registeredIds, setRegisteredIds] = useState<string[]>([]);
  const hasSharedFeed = contests !== undefined;
  const feed = contests ?? loadedContests;
  const isLoading = !feed && !loadError;

  useEffect(() => {
    if (hasSharedFeed) return;
    let active = true;
    getContests()
      .then((data) => { if (active) setLoadedContests(data); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [hasSharedFeed]);

  const contestDB = useMemo(() => {
    const grouped: Record<string, ContestEvent[]> = {};
    for (const contest of feed ?? []) {
      const date = new Date(contest.startTime);
      const key = formatDateKey(date);
      (grouped[key] ??= []).push({
        id: contest.id,
        title: contest.title,
        time: date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        duration: contest.duration,
        platform: contest.platform,
        badge: contest.badge || (contest.isInternal ? 'Championship' : 'Rated Match'),
        ratedFor: contest.ratedFor || 'All Users',
        url: contest.url || '#',
        type: 'major',
        isInternal: contest.isInternal,
      });
    }
    return grouped;
  }, [feed]);

  const registered = useMemo(() => new Set([
    ...registeredIds,
    ...(feed ?? []).filter((contest) => contest.isRegisteredByMe).map(({ id }) => id),
  ]), [feed, registeredIds]);

  async function handleRegister(contest: ContestEvent) {
    setRegistrationError('');
    setRegisteringId(contest.id);
    try {
      if (onRegister) {
        await onRegister(contest.id, contest.title);
        return;
      }
      const res = await fetch('/api/contests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contestId: contest.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Unable to register.');
      setRegisteredIds((ids) => [...ids, contest.id]);
    } catch (error) {
      setRegistrationError(error instanceof Error ? error.message : 'Unable to register.');
    } finally {
      setRegisteringId(undefined);
    }
  }

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Calculate calendar grid days dynamically for ANY month and year
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 = Sun, 1 = Mon...
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

    const days: (Date | null)[] = [];

    // Add empty placeholders before 1st day of month
    for (let i = 0; i < firstDayIndex; i++) {
      days.push(null);
    }

    // Add actual days of the month
    for (let d = 1; d <= totalDaysInMonth; d++) {
      days.push(new Date(year, month, d));
    }

    return days;
  }, [currentMonth]);

  const selectedKey = formatDateKey(selectedDate);
  const eventsForSelectedDate = contestDB[selectedKey] || [];

  function moveMonth(offset: number) {
    const next = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + offset, 1);
    setCurrentMonth(next);
    setSelectedDate(next);
  }

  const handleToday = () => {
    const today = new Date();
    setCurrentMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(today);
  };

  const getPlatformBadgeStyle = (platform: string) => {
    switch (platform) {
      case 'Codeforces':
        return 'bg-[#1F8ACB]/15 text-[#1F8ACB] border-[#1F8ACB]/30';
      case 'LeetCode':
        return 'bg-[#FFA116]/15 text-onyx border-[#FFA116]/40';
      case 'CodeChef':
        return 'bg-[#5B4638]/15 text-[#5B4638] border-[#5B4638]/30';
      case 'AtCoder':
        return 'bg-onyx/10 text-onyx border-onyx/20';
      default:
        return 'bg-tomato-jam/15 text-tomato-jam border-tomato-jam/30';
    }
  };

  return (
    <div className="@container/calendar w-full space-y-4 relative">
      {isLoading && (
        <div className="absolute inset-0 z-50 bg-white/50 backdrop-blur-sm flex items-center justify-center rounded-[2rem]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-tomato-jam"></div>
        </div>
      )}
      {/* Calendar Month & Navigation Controls */}
      <div className="flex flex-col @sm/calendar:flex-row @sm/calendar:items-center justify-between gap-3 pb-3 border-b border-onyx/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-golden-sand/25 text-tomato-jam flex items-center justify-center font-black shadow-2xs shrink-0">
            <CalendarDays className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-black text-onyx leading-tight truncate">
              {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
            </h3>
            <p className="text-[11px] sm:text-xs text-onyx/60 font-medium truncate">Official Contest Schedule &amp; Training</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 self-end @sm/calendar:self-auto shrink-0">
          <button
            type="button"
            onClick={() => moveMonth(-1)}
            className="p-1.5 sm:p-2 rounded-xl border border-onyx/12 hover:bg-onyx/5 text-onyx/80 transition-colors cursor-pointer"
            title="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleToday}
            className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-golden-sand/25 text-onyx text-[11px] sm:text-xs font-extrabold border border-onyx/15 hover:bg-golden-sand/40 transition-all cursor-pointer shadow-2xs"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => moveMonth(1)}
            className="p-1.5 sm:p-2 rounded-xl border border-onyx/12 hover:bg-onyx/5 text-onyx/80 transition-colors cursor-pointer"
            title="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Weekday Names Header (Sun - Sat) */}
      <div className="grid grid-cols-7 gap-0.5 sm:gap-1 text-center">
        {weekdays.map((day) => (
          <div
            key={day}
            className="text-[10px] sm:text-[11px] font-black text-onyx/50 uppercase tracking-wider py-1"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Dynamic Date Grid (Supports ANY month & leap years correctly) */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
        {calendarDays.map((dateObj, idx) => {
          if (!dateObj) {
            return <div key={`empty-${idx}`} className="h-8 sm:h-10 w-full rounded-lg sm:rounded-xl bg-transparent" />;
          }

          const dateKey = formatDateKey(dateObj);
          const hasContest = Boolean(contestDB[dateKey]?.length);
          const isSelected = formatDateKey(selectedDate) === dateKey;
          const isToday = formatDateKey(new Date()) === dateKey;

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => setSelectedDate(dateObj)}
              className={`h-8 sm:h-10 w-full rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition-all relative flex flex-col items-center justify-center cursor-pointer ${isSelected
                  ? 'bg-onyx text-white shadow-sm ring-2 ring-golden-sand scale-105 font-black z-10'
                  : hasContest
                    ? 'bg-tomato-jam text-white shadow-2xs hover:scale-105 font-black'
                    : isToday
                      ? 'bg-golden-sand/30 text-onyx border-2 border-tomato-jam font-extrabold'
                      : 'bg-[#FFF1D6] text-onyx hover:bg-onyx/10 border border-onyx/5'
                }`}
            >
              <span>{dateObj.getDate()}</span>
              {hasContest && (
                <span className="absolute bottom-0.5 sm:bottom-1 w-1.5 h-1.5 rounded-full bg-golden-sand"></span>
              )}
            </button>
          );
        })}
      </div>

      {/* Interactive Selected Date Details Card */}
      <div className="p-4 rounded-2xl bg-[#FFF1D6] border border-onyx/12 space-y-3 mt-3">
        <div className="flex items-center justify-between pb-2 border-b border-onyx/10">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-onyx">
              {monthNames[selectedDate.getMonth()]} {selectedDate.getDate()}, {selectedDate.getFullYear()}
            </span>
            {formatDateKey(selectedDate) === formatDateKey(new Date()) && (
              <span className="px-2 py-0.5 rounded-full bg-golden-sand/30 text-onyx text-[10px] font-extrabold">
                TODAY
              </span>
            )}
          </div>
          <span className="text-xs font-bold text-onyx/60">
            {eventsForSelectedDate.length} {eventsForSelectedDate.length === 1 ? 'Contest' : 'Contests'}
          </span>
        </div>

        {registrationError && <p role="alert" className="text-xs text-rose-700">{registrationError}</p>}
        {loadError && <p role="alert" className="text-xs text-rose-700">Unable to load contests.</p>}
        {!loadError && (eventsForSelectedDate.length > 0 ? (
          <div className="space-y-3">
            {eventsForSelectedDate.map((ev) => {
              const isRegistered = registered.has(ev.id);
              return (
                <div
                  key={ev.id}
                  className="p-3 rounded-xl bg-white border border-onyx/12 shadow-2xs flex flex-col @md/calendar:flex-row @md/calendar:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${getPlatformBadgeStyle(
                          ev.platform
                        )}`}
                      >
                        {ev.platform}
                      </span>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-golden-sand/20 text-tomato-jam">
                        {isRegistered ? 'Registered 🎯' : ev.badge}
                      </span>
                    </div>
                    <h4 className="text-xs font-black text-onyx leading-snug wrap-anywhere">
                      {ev.title}
                    </h4>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-onyx/70">
                      <span className="flex items-center gap-1 font-semibold text-onyx">
                        <Clock className="w-3.5 h-3.5 text-tomato-jam" />
                        {ev.time} ({ev.duration})
                      </span>
                      <span>•</span>
                      <span>{ev.ratedFor}</span>
                    </div>
                  </div>

                  {ev.url.startsWith('/contests/') ? (
                    <Link
                      href={ev.url}
                      className="w-full @md/calendar:w-auto px-3.5 py-1.5 rounded-xl bg-tomato-jam text-white text-xs font-bold hover:bg-red-700 transition-colors shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs text-center"
                    >
                      <span>{isRegistered ? 'View Pass' : 'Register'}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  ) : ev.url.startsWith('http') ? (
                    <a
                      href={ev.url}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full @md/calendar:w-auto px-3.5 py-1.5 rounded-xl bg-tomato-jam text-white text-xs font-bold hover:bg-red-700 transition-colors shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs text-center"
                    >
                      <span>Open Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={isRegistered || registeringId !== undefined}
                      onClick={() => handleRegister(ev)}
                      className={`w-full @md/calendar:w-auto px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs text-center ${isRegistered
                          ? 'bg-emerald-600 text-white cursor-default'
                          : 'bg-tomato-jam text-white hover:bg-red-700'
                        }`}
                    >
                      <span>{isRegistered ? 'Enrolled ✓' : registeringId === ev.id ? 'Registering…' : 'Register'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-white border border-onyx/12 text-center space-y-1">
            <div className="w-8 h-8 rounded-full bg-golden-sand/20 text-tomato-jam flex items-center justify-center mx-auto font-black text-xs">
              🎯
            </div>
            <h4 className="text-xs font-black text-onyx">Open Practice &amp; Upsolving Day</h4>
            <p className="text-[11px] text-onyx/70 max-w-sm mx-auto">
              No contests scheduled on this date. Perfect day for practice and problem upsolving!
            </p>
          </div>
        ))}
      </div>

      {/* Calendar Legend */}
      <div className="pt-2 border-t border-onyx/10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-onyx/70">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-tomato-jam inline-block"></span>
          Major Contest Day
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-golden-sand inline-block border border-onyx/30"></span>
          Current Day
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-onyx inline-block"></span>
          Selected
        </span>
      </div>
    </div>
  );
}
