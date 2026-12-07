import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Trash2, Users, X } from 'lucide-react';
import {
  AttendeeRecord,
  EventRecord,
  FIELD_LIMITS,
  SessionAttendanceRecord,
  SessionRecord,
} from '../types/event';
import {
  createSession,
  deleteSession,
  logSessionAttendance,
  removeSessionAttendance,
} from '../services/firestoreService';
import { extractReadableErrorMessage } from '../utils/eventHelpers';

interface SessionTrackerProps {
  event: EventRecord;
  sessions: SessionRecord[];
  attendees: AttendeeRecord[];
  sessionAttendance: SessionAttendanceRecord[];
  currentUserId: string;
  isOrganizer: boolean;
}

export const SessionTracker: React.FC<SessionTrackerProps> = ({
  event,
  sessions,
  attendees,
  sessionAttendance,
  currentUserId,
  isOrganizer,
}) => {
  const [drawerSessionId, setDrawerSessionId] = useState<string | null>(null);
  const [drawerSearch, setDrawerSearch] = useState('');
  const [togglingPair, setTogglingPair] = useState<string | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [speaker, setSpeaker] = useState('');
  const [roomTrack, setRoomTrack] = useState('');
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('12:00');
  const [maxSeats, setMaxSeats] = useState('80');
  const [creating, setCreating] = useState(false);

  const validAttendeeIds = useMemo(
    () => new Set(attendees.map((a) => a.id)),
    [attendees],
  );

  const attendanceBySession = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const rec of sessionAttendance) {
      if (!validAttendeeIds.has(rec.attendeeId)) continue;
      if (!map.has(rec.sessionId)) {
        map.set(rec.sessionId, new Set<string>());
      }
      map.get(rec.sessionId)!.add(rec.attendeeId);
    }
    return map;
  }, [sessionAttendance, validAttendeeIds]);

  const activeDrawerSession = useMemo(
    () => sessions.find((s) => s.id === drawerSessionId) || null,
    [sessions, drawerSessionId],
  );

  const drawerAttendees = useMemo(() => {
    const q = drawerSearch.trim().toLowerCase();
    // Show Checked-In attendees first, then Registered
    const sorted = [...attendees]
      .filter((a) => a.registrationStatus !== 'Cancelled')
      .sort((a, b) => {
        if (a.registrationStatus === 'Checked-In' && b.registrationStatus !== 'Checked-In') {
          return -1;
        }
        if (a.registrationStatus !== 'Checked-In' && b.registrationStatus === 'Checked-In') {
          return 1;
        }
        return a.fullName.localeCompare(b.fullName);
      });

    if (!q) return sorted;
    return sorted.filter(
      (a) =>
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.company.toLowerCase().includes(q) ||
        a.checkInCode.toLowerCase().includes(q),
    );
  }, [attendees, drawerSearch]);

  const isCompletedLocked = event.status === 'Completed' && !isOrganizer;

  const handleToggleSessionCheckIn = async (attendeeId: string, sessionId: string) => {
    if (isCompletedLocked) return;
    setSessionError(null);
    const key = `${attendeeId}__${sessionId}`;
    const alreadyIn = attendanceBySession.get(sessionId)?.has(attendeeId) ?? false;
    setTogglingPair(key);
    try {
      if (alreadyIn) {
        await removeSessionAttendance(event.id, attendeeId, sessionId);
      } else {
        await logSessionAttendance(event.id, attendeeId, sessionId, currentUserId);
      }
    } catch (err) {
      setSessionError(
        extractReadableErrorMessage(err, 'Unable to update session attendance.'),
      );
    } finally {
      setTogglingPair(null);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!isOrganizer) return;
    setSessionError(null);
    setDeletingSessionId(sessionId);
    try {
      await deleteSession(event.id, sessionId);
      if (drawerSessionId === sessionId) {
        setDrawerSessionId(null);
      }
    } catch (err) {
      setSessionError(extractReadableErrorMessage(err, 'Unable to delete session.'));
    } finally {
      setDeletingSessionId(null);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !speaker.trim() || !roomTrack.trim()) return;
    setModalError(null);
    setCreating(true);
    try {
      await createSession(event.id, {
        title: title.trim(),
        speaker: speaker.trim(),
        roomTrack: roomTrack.trim(),
        startTime,
        endTime,
        maxSeats: Math.max(1, Number(maxSeats) || 50),
      });
      setTitle('');
      setSpeaker('');
      setRoomTrack('');
      setAddModalOpen(false);
    } catch (err) {
      setModalError(extractReadableErrorMessage(err, 'Unable to schedule session.'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Session Tracker</h1>
          <p className="text-sm text-slate-600 mt-1">
            Monitor live room headcounts and log breakout attendance for {sessions.length}{' '}
            sessions.
          </p>
        </div>

        {isOrganizer && (
          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setAddModalOpen(true);
            }}
            className="min-h-[44px] px-4 py-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Session
          </button>
        )}
      </div>

      {sessionError && !activeDrawerSession && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-4 text-sm text-red-800">
          <span>{sessionError}</span>
          <button
            type="button"
            onClick={() => setSessionError(null)}
            className="text-red-700 hover:text-red-900 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">No sessions scheduled yet</p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Add keynote or breakout sessions to begin tracking room capacities and attendee participation.
          </p>
          {isOrganizer && (
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
            >
              Add First Session
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sessions.map((session) => {
            const count = attendanceBySession.get(session.id)?.size ?? 0;
            const pct = Math.min(100, Math.round((count / Math.max(1, session.maxSeats)) * 100));
            const isFull = count >= session.maxSeats;
            const isNearFull = !isFull && pct >= 65;

            const barColor = isFull
              ? 'bg-red-600'
              : isNearFull
                ? 'bg-amber-500'
                : 'bg-blue-600';

            const statusLabel = isFull
              ? 'At Capacity'
              : isNearFull
                ? 'Filling Fast'
                : 'Seats Available';

            const statusTextColor = isFull
              ? 'text-red-700'
              : isNearFull
                ? 'text-amber-700'
                : 'text-emerald-700';

            return (
              <div
                key={session.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2">
                      <span className="font-mono tabular-nums text-slate-900 font-medium">
                        {session.startTime}–{session.endTime}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{session.roomTrack}</span>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${statusTextColor}`}>
                      {statusLabel}
                    </span>
                  </div>

                  <h2 className="text-lg font-semibold text-slate-900 leading-snug">
                    {session.title}
                  </h2>
                  <p className="text-sm text-slate-600">Speaker: {session.speaker}</p>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">Room Headcount</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900">
                        {count} / {session.maxSeats} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerSessionId(session.id);
                        setDrawerSearch('');
                      }}
                      className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-blue-600 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Users className="w-4 h-4" />
                      Log Attendance
                    </button>

                    {isOrganizer && (
                      <button
                        type="button"
                        disabled={deletingSessionId === session.id}
                        onClick={() => void handleDeleteSession(session.id)}
                        aria-label={`Delete ${session.title}`}
                        className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-700 hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Session Check-In Drawer */}
      {activeDrawerSession && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="session-drawer-title"
        >
          <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-mono text-slate-500 tabular-nums">
                  {activeDrawerSession.startTime}–{activeDrawerSession.endTime} ·{' '}
                  {activeDrawerSession.roomTrack}
                </p>
                <h2
                  id="session-drawer-title"
                  className="text-lg font-bold text-slate-900 truncate mt-0.5"
                >
                  {activeDrawerSession.title}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Logged:{' '}
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {attendanceBySession.get(activeDrawerSession.id)?.size ?? 0} /{' '}
                    {activeDrawerSession.maxSeats}
                  </span>{' '}
                  seats
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerSessionId(null)}
                aria-label="Close session check-in drawer"
                className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 space-y-3">
              {sessionError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {sessionError}
                </div>
              )}
              {(attendanceBySession.get(activeDrawerSession.id)?.size ?? 0) >=
                activeDrawerSession.maxSeats && (
                <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Room is at or above seat capacity ({activeDrawerSession.maxSeats} max seats). Additional entries will count as standing room.
                </div>
              )}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                  placeholder="Search attendee name, company, or ticket code..."
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              {drawerAttendees.map((attendee) => {
                const isLogged =
                  attendanceBySession.get(activeDrawerSession.id)?.has(attendee.id) ?? false;
                const pairKey = `${attendee.id}__${activeDrawerSession.id}`;
                const isBusy = togglingPair === pairKey;

                return (
                  <div
                    key={attendee.id}
                    className={`px-5 py-3 flex items-center justify-between gap-3 ${
                      isLogged ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {attendee.fullName}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {attendee.company || 'Independent'} ·{' '}
                        <span className="font-mono">{attendee.checkInCode}</span> ·{' '}
                        <span>{attendee.registrationStatus}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy || isCompletedLocked}
                      onClick={() =>
                        void handleToggleSessionCheckIn(attendee.id, activeDrawerSession.id)
                      }
                      className={`min-h-[42px] min-w-[108px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                        isLogged
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {isLogged ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{isBusy ? 'Saving...' : 'Logged'}</span>
                        </>
                      ) : (
                        <span>{isBusy ? 'Saving...' : 'Log Entry'}</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add Session Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Schedule New Session</h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateSession(e)} className="p-6 space-y-4">
              {modalError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {modalError}
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Session Title *</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.sessionTitleMaxLength}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Evaluating Multi-Agent Workflows"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Speaker *</span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.speakerMaxLength}
                    value={speaker}
                    onChange={(e) => setSpeaker(e.target.value)}
                    placeholder="e.g. Priya Nair"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Room / Track *</span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.roomTrackMaxLength}
                    value={roomTrack}
                    onChange={(e) => setRoomTrack(e.target.value)}
                    placeholder="e.g. Room 302 · AI Track"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Start Time</span>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">End Time</span>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">Max Seats</span>
                  <input
                    type="number"
                    min={1}
                    max={FIELD_LIMITS.sessionMaxSeatsMax}
                    required
                    value={maxSeats}
                    onChange={(e) => setMaxSeats(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {creating ? 'Saving...' : 'Create Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
