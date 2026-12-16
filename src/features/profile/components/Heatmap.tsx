'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Flame, Calendar, CheckCircle2, Loader2 } from 'lucide-react';

interface DayDetail {
  date: string;
  formattedDate: string;
  count: number;
}

interface HeatmapProps {
  studentId?: string;
  currentStreak?: number;
  maxStreak?: number;
}

export function Heatmap({
  studentId,
  currentStreak: initialStreak = 0,
  maxStreak: initialMaxStreak = 0,
}: HeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<number>();
  const [selectedCell, setSelectedCell] = useState<number>();
  const gridRef = useRef<HTMLDivElement>(null);

  const [gridData, setGridData] = useState<number[][]>([]);
  const [dayDetails, setDayDetails] = useState<DayDetail[][]>([]);
  const [currentStreak, setCurrentStreak] = useState<number>(initialStreak);
  const [maxStreak, setMaxStreak] = useState<number>(initialMaxStreak);
  const [periodSolves, setPeriodSolves] = useState<number | null>(null);
  const [activityError, setActivityError] = useState(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const controller = new AbortController();
    const fetchActivity = async () => {
      setIsLoading(true);
      setActivityError(false);
      setPeriodSolves(null);
      setSelectedCell(undefined);
      setHoveredCell(undefined);
      try {
        const url = studentId
          ? `/api/student/activity?studentId=${encodeURIComponent(studentId)}`
          : '/api/student/activity';
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error('Unable to load activity');
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!data.success) throw new Error('Unable to load activity');
        setGridData(data.gridData);
        setDayDetails(data.dayDetails);
        setCurrentStreak(data.currentStreak);
        setMaxStreak(data.maxStreak);
        setPeriodSolves(data.periodSolves);
      } catch {
        if (!controller.signal.aborted) {
          setGridData([]);
          setDayDetails([]);
          setActivityError(true);
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    fetchActivity();

    return () => {
      controller.abort();
    };
  }, [studentId]);

  const getCellColor = (count: number) => {
    if (count === 0) return 'bg-pine-teal/10 hover:bg-pine-teal/20';
    if (count === 1) return 'bg-pine-teal/30 hover:bg-pine-teal/40';
    if (count === 2) return 'bg-pine-teal/50 hover:bg-pine-teal/60';
    if (count === 3) return 'bg-pine-teal/70 hover:bg-pine-teal/80';
    if (count === 4) return 'bg-pine-teal/90 hover:bg-pine-teal';
    return 'bg-pine-teal hover:bg-[#083d36]';
  };

  const activeCell = hoveredCell ?? selectedCell;
  const activeDay = activeCell === undefined ? undefined : dayDetails[Math.floor(activeCell / 7)]?.[activeCell % 7];
  const keyboardCell = selectedCell ?? (gridData.length * 7 - 1);

  useEffect(() => {
    if (gridRef.current && dayDetails.length) {
      gridRef.current.scrollLeft = gridRef.current.scrollWidth;
    }
  }, [dayDetails]);

  // Compute month headers aligned with the 52-week columns
  const monthLabels = useMemo(() => {
    if (!dayDetails.length) {
      return [
        'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
      ];
    }

    const labels: { text: string; colIndex: number }[] = [];
    let lastMonth = '';

    dayDetails.forEach((week, wIdx) => {
      if (week.length > 0) {
        const d = new Date(week[0].date);
        const monthName = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
        if (monthName !== lastMonth) {
          labels.push({ text: monthName, colIndex: wIdx });
          lastMonth = monthName;
        }
      }
    });

    return labels;
  }, [dayDetails]);

  return (
    <div className="rounded-3xl border border-onyx/12 bg-white p-6 sm:p-8 shadow-sm space-y-6">
      {/* Header & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-onyx/12 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-pine-teal" />
            <h3 className="text-xl font-black text-onyx tracking-tight">
              Annual Coding Activity
            </h3>
            {isLoading && <Loader2 className="w-4 h-4 text-pine-teal animate-spin ml-2" />}
          </div>
          <p className="text-xs text-onyx/70 mt-0.5">
            Daily solve counts from LeetCode and Codeforces.
          </p>
        </div>

        {/* Streak Stats */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-golden-sand/15 border border-golden-sand/40">
            <Flame className="w-4 h-4 fill-tomato-jam text-tomato-jam animate-bounce" />
            <div>
              <p className="text-[10px] uppercase font-bold text-tomato-jam">
                Active / Max
              </p>
              <p className="text-sm font-black text-onyx leading-none">
                {currentStreak}d / {maxStreak}d
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-pine-teal/5 border border-onyx/12">
            <CheckCircle2 className="w-4 h-4 text-onyx/70" />
            <div>
              <p className="text-[10px] uppercase font-bold text-onyx/70">
                12m Total
              </p>
              <p className="text-sm font-black text-onyx leading-none">
                {periodSolves === null ? '—' : `${periodSolves} Solves`}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Month Labels & Activity Grid */}
      <div ref={gridRef} className="overflow-x-auto pb-2 custom-scrollbar">
        <div className="w-max max-w-none [--cell-size:1.25rem] sm:[--cell-size:.75rem]">
          {/* Aligned Month Labels */}
          {Array.isArray(monthLabels) && typeof monthLabels[0] === 'object' ? (
            <div className="relative h-5 text-[11px] font-bold text-onyx/70 mb-1">
              {(monthLabels as { text: string; colIndex: number }[]).map((m, idx) => (
                <span
                  key={idx}
                  className="absolute"
                  style={{ left: `calc(${m.colIndex} * (var(--cell-size) + .25rem))` }}
                >
                  {m.text}
                </span>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-12 text-[11px] font-bold text-onyx/70 mb-1 px-2">
              {(monthLabels as string[]).map((m) => (
                <span key={m}>{m}</span>
              ))}
            </div>
          )}

          {/* Activity Matrix */}
          <div className="flex gap-1 pt-1" aria-label="Daily activity">
            {gridData.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1">
                {week.map((count, dIdx) => {
                  const detail = dayDetails[wIdx]?.[dIdx];
                  const displayDate = detail ? detail.formattedDate : `Day ${wIdx * 7 + dIdx + 1}`;

                  const index = wIdx * 7 + dIdx;
                  return (
                    <button
                      type="button"
                      key={dIdx}
                      data-day-index={index}
                      tabIndex={index === keyboardCell ? 0 : -1}
                      aria-label={`${displayDate}, ${count} ${count === 1 ? 'problem' : 'problems'} solved`}
                      onPointerEnter={(event) => {
                        if (event.pointerType === 'mouse') setHoveredCell(index);
                      }}
                      onPointerLeave={() => setHoveredCell(undefined)}
                      onClick={() => setSelectedCell(index)}
                      onFocus={() => setSelectedCell(index)}
                      onKeyDown={(event) => {
                        const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key];
                        if (step === undefined) return;
                        event.preventDefault();
                        if ((step === -1 && dIdx === 0) || (step === 1 && dIdx === 6)) return;
                        gridRef.current?.querySelector<HTMLButtonElement>(`[data-day-index="${index + step}"]`)?.focus();
                      }}
                      className={`size-[var(--cell-size)] rounded-2xs cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 ${getCellColor(count)}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Legend & Active Hover Display */}
      <div className="mt-4 pt-3 border-t border-onyx/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-onyx/70">Less</span>
          <span className="w-3 h-3 rounded-2xs bg-pine-teal/10"></span>
          <span className="w-3 h-3 rounded-2xs bg-pine-teal/30"></span>
          <span className="w-3 h-3 rounded-2xs bg-pine-teal/50"></span>
          <span className="w-3 h-3 rounded-2xs bg-pine-teal/70"></span>
          <span className="w-3 h-3 rounded-2xs bg-pine-teal"></span>
          <span className="text-onyx/70">More</span>
        </div>

        <div className="text-onyx/70 font-medium min-h-[20px]" aria-live="polite">
          {activityError ? (
            <span>Unable to load activity.</span>
          ) : activeDay ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-onyx">
              <span className="w-2 h-2 rounded-full bg-pine-teal"></span>
              {activeDay.count === 0
                ? '0 problems solved'
                : `${activeDay.count} problem${activeDay.count === 1 ? '' : 's'} solved`}
              <span className="text-onyx/70 font-normal">on {activeDay.formattedDate}</span>
            </span>
          ) : (
            <span className="text-onyx/70">Select or hover over a day to see its activity</span>
          )}
        </div>
      </div>
    </div>
  );
}
