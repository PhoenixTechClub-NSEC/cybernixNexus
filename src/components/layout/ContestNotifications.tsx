'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import type { Contest } from '@/types';

interface ContestNotificationsProps {
  contests?: Contest[];
  readIds: string[];
  loadError: boolean;
  refresh: () => void;
  markRead: (ids: string[]) => void;
}

export function ContestNotifications({ contests, readIds, loadError, refresh, markRead }: ContestNotificationsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const notificationRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hasUnread = contests?.some(({ id }) => !readIds.includes(id));

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!notificationRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={notificationRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (!isOpen) refresh();
          setIsOpen(!isOpen);
        }}
        className="relative size-9 rounded-xl bg-white border border-pine-teal/30 hover:bg-golden-sand/30 flex items-center justify-center"
        aria-label="Notifications"
        aria-describedby={hasUnread ? `${panelId}-unread` : undefined}
        aria-expanded={isOpen}
        aria-controls={panelId}
      >
        <Bell className="size-4" />
        {hasUnread && (
          <>
            <span aria-hidden="true" className="absolute top-2 right-2 size-2 rounded-full bg-tomato-jam" />
            <span id={`${panelId}-unread`} className="sr-only">Unread contest notifications</span>
          </>
        )}
      </button>
      <div
        id={panelId}
        hidden={!isOpen}
        className="absolute top-full right-0 mt-2 w-[min(18rem,calc(100vw-5rem))] bg-white rounded-2xl shadow-xl border border-onyx/10 z-50"
      >
        <h2 className="p-3.5 border-b border-onyx/10 text-sm font-bold">Contest notifications</h2>
        <div data-lenis-prevent className="max-h-[min(20rem,50dvh)] overflow-y-auto overscroll-contain p-2" aria-live="polite">
          {loadError && (
            <p className="p-2 text-xs">
              Unable to refresh contest notifications.{' '}
              <button type="button" className="font-bold underline" onClick={refresh}>Try again</button>
            </p>
          )}
          {!contests && !loadError && <p className="p-2 text-xs">Loading contests…</p>}
          {contests?.length === 0 && !loadError && <p className="p-2 text-xs">No upcoming contests.</p>}
          {contests?.map((contest) => (
            <Link
              key={contest.id}
              href={contest.isInternal ? `/contests/${contest.id}` : '/contests'}
              onClick={() => {
                markRead([contest.id]);
                setIsOpen(false);
              }}
              className="block rounded-xl p-2.5 text-xs hover:bg-golden-sand/20 wrap-anywhere"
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
  );
}
