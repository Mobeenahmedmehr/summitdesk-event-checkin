import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  QrCode,
  RotateCcw,
  Search,
  StickyNote,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AttendeeRecord,
  EventRecord,
  FIELD_LIMITS,
  RegistrationStatus,
  TicketType,
} from '../types/event';
import {
  createAttendee,
  deleteAttendee,
  toggleAttendeeCheckIn,
  updateAttendeeStatusOrNotes,
} from '../services/firestoreService';
import { extractReadableErrorMessage, extractSearchQueryOrCode } from '../utils/eventHelpers';
import { BadgePassModal } from './BadgePassModal';
import { WalkInModal } from './WalkInModal';

type DeskFilter = 'all' | 'pending' | 'checked-in' | 'walk-ins' | 'other';

interface CheckInDeskProps {
  event: EventRecord;
  attendees: AttendeeRecord[];
  loading: boolean;
  isOrganizer: boolean;
}

function formatTimestamp(ts: AttendeeRecord['checkInTimestamp']): string {
  if (!ts) return '—';
  return ts.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const CheckInDesk: React.FC<CheckInDeskProps> = ({
  event,
  attendees,
  loading,
  isOrganizer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<DeskFilter>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [passFallback, setPassFallback] = useState<AttendeeRecord | null>(null);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [editingNoteFor, setEditingNoteFor] = useState<AttendeeRecord | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<RegistrationStatus>('Registered');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const passAttendee = useMemo(() => {
    if (!passFallback) return null;
    return attendees.find((a) => a.id === passFallback.id) ?? passFallback;
  }, [attendees, passFallback]);

  const counts = useMemo(() => {
    let checkedIn = 0;
    let pending = 0;
    let walkIns = 0;
    let other = 0;
    for (const a of attendees) {
      if (a.registrationStatus === 'Checked-In') checkedIn += 1;
      else if (a.registrationStatus === 'Registered') pending += 1;
      else other += 1;
      if (a.isWalkIn) walkIns += 1;
    }
    return {
      all: attendees.length,
      checkedIn,
      pending,
      walkIns,
      other,
    };
  }, [attendees]);

  const parsedSearch = useMemo(
    () => extractSearchQueryOrCode(searchQuery),
    [searchQuery],
  );

  const filteredAttendees = useMemo(() => {
    const q = parsedSearch.normalizedQuery;
    return attendees.filter((a) => {
      if (filter === 'pending' && a.registrationStatus !== 'Registered') return false;
      if (filter === 'checked-in' && a.registrationStatus !== 'Checked-In') return false;
      if (filter === 'walk-ins' && !a.isWalkIn) return false;
      if (
        filter === 'other' &&
        a.registrationStatus !== 'No-Show' &&
        a.registrationStatus !== 'Cancelled'
      ) {
        return false;
      }

      if (!q) return true;
      return (
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.company.toLowerCase().includes(q) ||
        a.checkInCode.toLowerCase().includes(q)
      );
    });
  }, [attendees, filter, parsedSearch]);

  // Exact ticket code scan match (plain code or QR JSON payload)
  const exactCodeMatch = useMemo(() => {
    if (!parsedSearch.extractedCode) return null;
    return (
      attendees.find((a) => a.checkInCode.toUpperCase() === parsedSearch.extractedCode) || null
    );
  }, [attendees, parsedSearch]);

  const handleToggleCheckIn = async (attendee: AttendeeRecord) => {
    if (event.status === 'Completed' && !isOrganizer) return;
    setActionError(null);
    setTogglingId(attendee.id);
    try {
      await toggleAttendeeCheckIn(event.id, attendee);
      const nextAction =
        attendee.registrationStatus === 'Checked-In' ? 'Check-in reverted for' : 'Checked in';
      setFeedbackBanner(`${nextAction} ${attendee.fullName} (${attendee.checkInCode})`);
    } catch (err) {
      setActionError(extractReadableErrorMessage(err, 'Unable to update check-in status.'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleWalkInSubmit = async (payload: {
    fullName: string;
    email: string;
    company: string;
    ticketType: TicketType;
    notes: string;
  }) => {
    const created = await createAttendee(event.id, {
      ...payload,
      registrationStatus: 'Checked-In',
      isWalkIn: true,
      codePrefix: 'WLK26',
    });
    setFeedbackBanner(`Walk-in checked in: ${created.fullName} · Pass ${created.checkInCode}`);
    setPassFallback(created);
  };

  const openNoteEditor = (attendee: AttendeeRecord) => {
    setEditingNoteFor(attendee);
    setNoteDraft(attendee.notes);
    setStatusDraft(attendee.registrationStatus);
    setNoteError(null);
  };

  const saveNoteAndStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNoteFor) return;
    setNoteError(null);
    setSavingNote(true);
    try {
      await updateAttendeeStatusOrNotes(event.id, editingNoteFor.id, {
        notes: noteDraft,
        registrationStatus: statusDraft,
      });
      setFeedbackBanner(`Updated ${editingNoteFor.fullName} (${statusDraft})`);
      setEditingNoteFor(null);
    } catch (err) {
      setNoteError(extractReadableErrorMessage(err, 'Unable to save attendee changes.'));
    } finally {
      setSavingNote(false);
    }
  };

  const isCompletedLocked = event.status === 'Completed' && !isOrganizer;

  return (
    <div className="space-y-6">
      {/* Desk Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Live Check-In Desk
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {counts.checkedIn} of {counts.all} attendees checked in ·{' '}
            <span className="font-mono tabular-nums">{counts.pending}</span> awaiting arrival ·{' '}
            <span className="font-mono tabular-nums">{counts.walkIns}</span> walk-ins
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isCompletedLocked}
            onClick={() => setWalkInOpen(true)}
            className="min-h-[44px] px-4 py-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            Quick Walk-In
          </button>
        </div>
      </div>

      {isCompletedLocked && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-sm text-amber-900">
          This event is marked Completed. Check-in changes are locked for staff accounts; an organizer can reopen the event if needed.
        </div>
      )}

      {actionError && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-4 text-sm text-red-800">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-red-700 hover:text-red-900 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedbackBanner && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-900">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedbackBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            aria-label="Dismiss confirmation"
            className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  exactCodeMatch &&
                  !isCompletedLocked &&
                  togglingId !== exactCodeMatch.id
                ) {
                  e.preventDefault();
                  void handleToggleCheckIn(exactCodeMatch);
                }
              }}
              placeholder="Search name, email, company, or scan QR / ticket code (TAS26-GEN11)..."
              aria-label="Search attendees"
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Segmented Filter Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'pending', label: `Pending (${counts.pending})` },
                { id: 'checked-in', label: `Checked In (${counts.checkedIn})` },
                { id: 'walk-ins', label: `Walk-Ins (${counts.walkIns})` },
                { id: 'other', label: `No-Show / Cxl (${counts.other})` },
              ] as Array<{ id: DeskFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Exact QR / Ticket Code Match Quick Action */}
        {exactCodeMatch && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3">
            <div>
              <p className="text-xs font-medium text-blue-800">
                Exact Pass Match · <span className="font-mono">{exactCodeMatch.checkInCode}</span>
              </p>
              <p className="text-sm font-semibold text-slate-900">
                {exactCodeMatch.fullName} — {exactCodeMatch.company || 'Independent'} ·{' '}
                {exactCodeMatch.ticketType}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPassFallback(exactCodeMatch)}
                className="min-h-[40px] px-3 py-2 rounded-lg border border-blue-300 bg-white text-blue-800 text-xs font-medium hover:bg-blue-100 cursor-pointer whitespace-nowrap"
              >
                View QR Pass
              </button>
              <button
                type="button"
                disabled={togglingId === exactCodeMatch.id || isCompletedLocked}
                onClick={() => void handleToggleCheckIn(exactCodeMatch)}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {exactCodeMatch.registrationStatus === 'Checked-In'
                  ? 'Undo Check-In'
                  : 'Check In Now'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* High-Contrast Attendee Rows */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="divide-y divide-slate-200">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-48 bg-slate-200 rounded" />
                  <div className="h-3 w-72 bg-slate-100 rounded" />
                </div>
                <div className="h-11 w-32 bg-slate-200 rounded-lg" />
              </div>
            ))}
          </div>
        ) : filteredAttendees.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">No matching attendees</p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Adjust your search term or filter, or register a walk-in guest directly at the desk.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Clear Search
                </button>
              )}
              <button
                type="button"
                disabled={isCompletedLocked}
                onClick={() => setWalkInOpen(true)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-50"
              >
                Register Walk-In
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredAttendees.map((attendee) => {
              const isCheckedIn = attendee.registrationStatus === 'Checked-In';
              const isNoShowOrCancelled =
                attendee.registrationStatus === 'No-Show' ||
                attendee.registrationStatus === 'Cancelled';
              const isBusy = togglingId === attendee.id;

              return (
                <div
                  key={attendee.id}
                  className={`px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                    isCheckedIn ? 'bg-emerald-50/35' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className="text-base font-semibold text-slate-900 truncate">
                        {attendee.fullName}
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        {attendee.ticketType}
                      </span>
                      {attendee.isWalkIn && (
                        <span className="text-xs font-medium text-blue-700">· Walk-In</span>
                      )}
                      {isNoShowOrCancelled && (
                        <span className="text-xs font-semibold text-red-700">
                          · {attendee.registrationStatus}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span>{attendee.company || 'Independent'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[240px]">{attendee.email}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-800 tabular-nums">
                        {attendee.checkInCode}
                      </span>
                      {isCheckedIn && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-emerald-700 font-medium tabular-nums">
                            In at {formatTimestamp(attendee.checkInTimestamp)}
                          </span>
                        </>
                      )}
                    </div>

                    {attendee.notes && (
                      <p className="text-xs text-slate-500 truncate max-w-2xl">
                        Note: {attendee.notes}
                      </p>
                    )}
                  </div>

                  {/* Touch-Optimized Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPassFallback(attendee)}
                      title="Show QR Pass"
                      className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Pass</span>
                    </button>

                    <button
                      type="button"
                      disabled={isCompletedLocked}
                      onClick={() => openNoteEditor(attendee)}
                      title="Edit Notes & Status"
                      className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <StickyNote className="w-4 h-4" />
                      <span className="hidden sm:inline">Note</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || isCompletedLocked}
                      onClick={() => void handleToggleCheckIn(attendee)}
                      className={`min-h-[44px] min-w-[132px] px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                        isCheckedIn
                          ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'bg-slate-900 text-white hover:bg-blue-600'
                      }`}
                    >
                      {isCheckedIn ? (
                        <>
                          <RotateCcw className="w-4 h-4" />
                          <span>{isBusy ? 'Saving...' : 'Checked In'}</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          <span>{isBusy ? 'Saving...' : 'Check In'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* QR Verification Pass Modal */}
      <BadgePassModal
        attendee={passAttendee}
        event={event}
        isLocked={isCompletedLocked}
        onClose={() => setPassFallback(null)}
        onToggleCheckIn={handleToggleCheckIn}
        togglingId={togglingId}
      />

      {/* Walk-In Registration Modal */}
      <WalkInModal
        isOpen={walkInOpen}
        onClose={() => setWalkInOpen(false)}
        onSubmit={handleWalkInSubmit}
      />

      {/* Desk Notes & Status Drawer Modal */}
      {editingNoteFor && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Update Guest Status & Notes
                </h3>
                <p className="text-xs text-slate-500">{editingNoteFor.fullName}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingNoteFor(null)}
                className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void saveNoteAndStatus(e)} className="p-6 space-y-4">
              {noteError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  {noteError}
                </div>
              )}

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Registration Status
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    ['Registered', 'Checked-In', 'No-Show', 'Cancelled'] as RegistrationStatus[]
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusDraft(st)}
                      className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        statusDraft === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Desk Notes</span>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.notesMaxLength}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Badge status, accessibility needs, or arrival notes..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </label>

              <div className="flex items-center justify-between gap-3 pt-2">
                {isOrganizer ? (
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={async () => {
                      setNoteError(null);
                      setSavingNote(true);
                      try {
                        await deleteAttendee(event.id, editingNoteFor.id);
                        setFeedbackBanner(`Removed ${editingNoteFor.fullName}`);
                        setEditingNoteFor(null);
                      } catch (err) {
                        setNoteError(
                          extractReadableErrorMessage(err, 'Unable to remove attendee.'),
                        );
                      } finally {
                        setSavingNote(false);
                      }
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Remove
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingNoteFor(null)}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingNote}
                    className="min-h-[44px] px-5 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                  >
                    {savingNote ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
