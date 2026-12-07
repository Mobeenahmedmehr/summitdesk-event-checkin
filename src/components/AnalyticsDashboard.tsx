import React, { useMemo, useState } from 'react';
import {
  AttendeeRecord,
  EventRecord,
  EventStatus,
  SessionAttendanceRecord,
  SessionRecord,
  TicketType,
} from '../types/event';
import { updateEvent } from '../services/firestoreService';
import { extractReadableErrorMessage } from '../utils/eventHelpers';

interface AnalyticsDashboardProps {
  event: EventRecord;
  sessions: SessionRecord[];
  attendees: AttendeeRecord[];
  sessionAttendance: SessionAttendanceRecord[];
  isOrganizer: boolean;
  onOpenSetup: (tab: 'event' | 'import' | 'staff') => void;
}

function getBucketLabel(date: Date): string {
  const hours = date.getHours();
  const mins = date.getMinutes() < 30 ? 0 : 30;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function nextBucket(label: string): string {
  const [h, m] = label.split(':').map(Number);
  const total = h * 60 + m + 30;
  const nh = Math.floor(total / 60) % 24;
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  event,
  sessions,
  attendees,
  sessionAttendance,
  isOrganizer,
  onOpenSetup,
}) => {
  const [hoveredBucket, setHoveredBucket] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const activeAttendees = attendees.filter((a) => a.registrationStatus !== 'Cancelled');
    const checkedIn = attendees.filter((a) => a.registrationStatus === 'Checked-In');
    const walkIns = attendees.filter((a) => a.isWalkIn && a.registrationStatus !== 'Cancelled');
    const noShows = attendees.filter((a) => a.registrationStatus === 'No-Show');

    const turnoutPct =
      activeAttendees.length > 0
        ? Math.round((checkedIn.length / activeAttendees.length) * 100)
        : 0;

    return {
      totalRegistered: activeAttendees.length,
      totalAll: attendees.length,
      checkedInCount: checkedIn.length,
      turnoutPct,
      walkInsCount: walkIns.length,
      noShowCount: noShows.length,
    };
  }, [attendees]);

  // 30-minute check-in volume buckets
  const intervalBuckets = useMemo(() => {
    const counts = new Map<string, number>();
    const baseLabels = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30'];
    for (const b of baseLabels) counts.set(b, 0);

    for (const a of attendees) {
      if (a.registrationStatus !== 'Checked-In' || !a.checkInTimestamp) continue;
      const bucket = getBucketLabel(a.checkInTimestamp.toDate());
      counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
    }

    const sorted = Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b));
    const maxCount = Math.max(1, ...sorted.map(([, v]) => v));
    return { items: sorted, maxCount };
  }, [attendees]);

  // Session attendance breakdown (ignoring orphaned records from deleted attendees)
  const sessionStats = useMemo(() => {
    const validIds = new Set(attendees.map((a) => a.id));
    const countMap = new Map<string, Set<string>>();
    for (const rec of sessionAttendance) {
      if (!validIds.has(rec.attendeeId)) continue;
      if (!countMap.has(rec.sessionId)) countMap.set(rec.sessionId, new Set<string>());
      countMap.get(rec.sessionId)!.add(rec.attendeeId);
    }
    return sessions.map((s) => {
      const count = countMap.get(s.id)?.size ?? 0;
      const pct = Math.min(100, Math.round((count / Math.max(1, s.maxSeats)) * 100));
      return { session: s, count, pct };
    });
  }, [sessions, sessionAttendance, attendees]);

  // Ticket-type breakdown
  const ticketStats = useMemo(() => {
    const tiers: TicketType[] = ['VIP', 'General', 'Speaker', 'Staff'];
    return tiers.map((tier) => {
      const tierAttendees = attendees.filter(
        (a) => a.ticketType === tier && a.registrationStatus !== 'Cancelled',
      );
      const checkedIn = tierAttendees.filter((a) => a.registrationStatus === 'Checked-In').length;
      const pct =
        tierAttendees.length > 0 ? Math.round((checkedIn / tierAttendees.length) * 100) : 0;
      return {
        tier,
        total: tierAttendees.length,
        checkedIn,
        pct,
      };
    });
  }, [attendees]);

  const handleStatusChange = async (nextStatus: EventStatus) => {
    if (!isOrganizer || nextStatus === event.status) return;
    setStatusError(null);
    setUpdatingStatus(true);
    try {
      await updateEvent(event.id, { status: nextStatus });
    } catch (err) {
      setStatusError(extractReadableErrorMessage(err, 'Unable to update event status.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Lifecycle Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Organizer Analytics
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {event.name} · {event.venue} · Capacity{' '}
            <span className="font-mono tabular-nums">{event.capacity}</span>
          </p>
        </div>

        {isOrganizer && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(['Upcoming', 'Live', 'Completed'] as EventStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => void handleStatusChange(st)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    event.status === st
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onOpenSetup('import')}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              Add / Import Attendees
            </button>
          </div>
        )}
      </div>

      {statusError && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 text-sm text-red-800">
          {statusError}
        </div>
      )}

      {/* 4 KPI Cards (Single-Elevation Grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Registered</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.totalRegistered}
          </p>
          <p className="text-xs text-slate-500">
            {metrics.totalAll} total records · {metrics.noShowCount} no-shows
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Checked-In Count</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-emerald-700">
            {metrics.checkedInCount}
          </p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            of {event.capacity} venue capacity
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Live Turnout</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-blue-600">
            {metrics.turnoutPct}%
          </p>
          <p className="text-xs text-slate-500">Checked-in vs. active roster</p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Walk-Ins Added</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900">
            {metrics.walkInsCount}
          </p>
          <p className="text-xs text-slate-500">Registered on-site at door</p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Check-In Volume by 30-Minute Intervals */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Check-In Volume (30-Min Intervals)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Arrival throughput grouped by 30-minute check-in windows
              </p>
            </div>
            {hoveredBucket && (
              <span className="text-xs font-mono tabular-nums text-blue-700 font-medium">
                {hoveredBucket}–{nextBucket(hoveredBucket)}:{' '}
                {intervalBuckets.items.find(([k]) => k === hoveredBucket)?.[1] ?? 0} arrivals
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[360px] space-y-2">
              <div className="h-56 flex items-end gap-2 sm:gap-3 pt-6 pb-2 border-b border-slate-200">
                {intervalBuckets.items.map(([label, count]) => {
                  const heightPct = Math.round((count / intervalBuckets.maxCount) * 100);
                  const isHovered = hoveredBucket === label;
                  return (
                    <div
                      key={label}
                      onMouseEnter={() => setHoveredBucket(label)}
                      onMouseLeave={() => setHoveredBucket(null)}
                      className="flex-1 min-w-[40px] h-full flex flex-col items-center justify-end gap-2 group"
                    >
                      <span className="text-xs font-mono tabular-nums font-medium text-slate-700">
                        {count}
                      </span>
                      <div className="w-full max-w-[44px] h-full flex items-end bg-slate-100 rounded-t-md overflow-hidden">
                        <div
                          className={`w-full rounded-t-md transition-all duration-200 ${
                            isHovered ? 'bg-blue-700' : 'bg-blue-600'
                          }`}
                          style={{ height: `${count === 0 ? 4 : Math.max(10, heightPct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                {intervalBuckets.items.map(([label]) => (
                  <div
                    key={label}
                    className="flex-1 min-w-[40px] text-center text-[11px] font-mono tabular-nums text-slate-500"
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Attendance by Session */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Attendance by Session</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Logged headcounts compared against room seating capacity
            </p>
          </div>

          {sessionStats.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              No sessions created for this event yet.
            </p>
          ) : (
            <div className="space-y-4">
              {sessionStats.map(({ session, count, pct }) => (
                <div key={session.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {session.title}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                      {count} / {session.maxSeats} ({pct}%)
                    </span>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-md overflow-hidden">
                    <div
                      className={`h-full rounded-md transition-all duration-200 ${
                        pct >= 100
                          ? 'bg-red-600'
                          : pct >= 65
                            ? 'bg-amber-500'
                            : 'bg-slate-900'
                      }`}
                      style={{ width: `${Math.max(count > 0 ? 4 : 0, pct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-500">
                    {session.startTime} · {session.roomTrack} · {session.speaker}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Ticket-Type Breakdown */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Ticket-Type Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              VIP, General, Speaker, and Staff registration vs. verified check-ins
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-6">Ticket Tier</th>
                <th className="py-3 px-4 text-right">Registered</th>
                <th className="py-3 px-4 text-right">Checked In</th>
                <th className="py-3 px-4 text-right">Turnout</th>
                <th className="py-3 px-6 w-1/3">Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {ticketStats.map((row) => (
                <tr key={row.tier} className="hover:bg-slate-50">
                  <td className="py-3.5 px-6 font-medium text-slate-900">{row.tier}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.total}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {row.checkedIn}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.pct}%
                  </td>
                  <td className="py-3.5 px-6">
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
