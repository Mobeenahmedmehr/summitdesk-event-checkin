import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Plus, Trash2, Upload, Users, X } from 'lucide-react';
import {
  EventRecord,
  EventStatus,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  StaffMemberRecord,
  StaffRole,
  TicketType,
} from '../types/event';
import {
  addStaffMember,
  createAttendee,
  createEvent,
  fetchEventStaff,
  importBulkAttendees,
  removeStaffMember,
  updateEvent,
} from '../services/firestoreService';
import {
  buildPublicRegistrationUrl,
  copyTextSafe,
  extractReadableErrorMessage,
  parseBulkAttendeeCsvLines,
} from '../utils/eventHelpers';

export type SetupModalTab = 'event' | 'edit' | 'import' | 'staff' | 'join';

interface OrganizerSetupModalProps {
  isOpen: boolean;
  initialTab: SetupModalTab;
  activeEvent: EventRecord | null;
  currentUserUid: string;
  isOrganizer: boolean;
  onClose: () => void;
  onEventCreated: (eventId: string) => void;
  onJoinEventById: (eventId: string) => Promise<{ ok: boolean; error?: string }>;
  onPreviewPublicForm: (eventId: string) => void;
}

export const OrganizerSetupModal: React.FC<OrganizerSetupModalProps> = ({
  isOpen,
  initialTab,
  activeEvent,
  currentUserUid,
  isOrganizer,
  onClose,
  onEventCreated,
  onJoinEventById,
  onPreviewPublicForm,
}) => {
  const [tab, setTab] = useState<SetupModalTab>(initialTab);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New Event form
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-15');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [venue, setVenue] = useState('');
  const [capacity, setCapacity] = useState('300');
  const [status, setStatus] = useState<EventStatus>('Upcoming');
  const [savingEvent, setSavingEvent] = useState(false);

  // Single Attendee & Bulk Import
  const [attName, setAttName] = useState('');
  const [attEmail, setAttEmail] = useState('');
  const [attCompany, setAttCompany] = useState('');
  const [attTicket, setAttTicket] = useState<TicketType>('General');
  const [bulkText, setBulkText] = useState('');
  const [importing, setImporting] = useState(false);

  // Staff Roster
  const [staffList, setStaffList] = useState<StaffMemberRecord[]>([]);
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('staff');
  const [savingStaff, setSavingStaff] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedRegUrl, setCopiedRegUrl] = useState(false);

  // Edit Active Event form
  const [editName, setEditName] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editCapacity, setEditCapacity] = useState('300');
  const [editStatus, setEditStatus] = useState<EventStatus>('Live');

  // Join Event by ID
  const [joinIdInput, setJoinIdInput] = useState('');
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    setError(null);
    setFeedback(null);
    if (activeEvent) {
      setEditName(activeEvent.name);
      setEditDate(activeEvent.date);
      setEditStart(activeEvent.startTime);
      setEditEnd(activeEvent.endTime);
      setEditVenue(activeEvent.venue);
      setEditCapacity(String(activeEvent.capacity));
      setEditStatus(activeEvent.status);
    }
  }, [initialTab, isOpen, activeEvent]);

  useEffect(() => {
    if (!isOpen || tab !== 'staff' || !activeEvent || !isOrganizer) return;
    void fetchEventStaff(activeEvent.id).then(setStaffList).catch(() => {});
  }, [isOpen, tab, activeEvent, isOrganizer]);

  if (!isOpen) return null;

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSavingEvent(true);
    try {
      const id = await createEvent(currentUserUid, {
        name: eventName,
        date: eventDate,
        startTime,
        endTime,
        venue,
        capacity: Number(capacity) || 200,
        status,
      });
      setEventName('');
      setVenue('');
      onEventCreated(id);
      setFeedback('Event created and selected.');
    } catch (err) {
      setError(extractReadableErrorMessage(err, 'Failed to create event.'));
    } finally {
      setSavingEvent(false);
    }
  };

  const handleUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvent) return;
    setError(null);
    setFeedback(null);
    setSavingEvent(true);
    try {
      await updateEvent(activeEvent.id, {
        name: editName.trim(),
        date: editDate,
        startTime: editStart,
        endTime: editEnd,
        venue: editVenue.trim(),
        capacity: Math.max(1, Number(editCapacity) || 200),
        status: editStatus,
      });
      setFeedback('Event details updated.');
    } catch (err) {
      setError(extractReadableErrorMessage(err, 'Failed to update event.'));
    } finally {
      setSavingEvent(false);
    }
  };

  const handleAddSingleAttendee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvent) return;
    setError(null);
    setFeedback(null);

    if (!FIELD_PATTERNS.email.test(attEmail.trim().toLowerCase())) {
      setError('Enter a valid email address.');
      return;
    }

    setImporting(true);
    try {
      const created = await createAttendee(activeEvent.id, {
        fullName: attName.trim(),
        email: attEmail.trim().toLowerCase(),
        company: attCompany.trim(),
        ticketType: attTicket,
        registrationStatus: 'Registered',
        isWalkIn: false,
        notes: '',
      });
      setAttName('');
      setAttEmail('');
      setAttCompany('');
      setFeedback(`Added ${created.fullName} (${created.checkInCode}).`);
    } catch (err) {
      setError(extractReadableErrorMessage(err, 'Failed to add attendee.'));
    } finally {
      setImporting(false);
    }
  };

  const handleBulkImport = async () => {
    if (!activeEvent || !bulkText.trim()) return;
    setError(null);
    setFeedback(null);

    const rows = parseBulkAttendeeCsvLines(bulkText);

    if (rows.length === 0) {
      setError('Format each line as: Full Name, Email, Company, TicketType (VIP/General/Speaker/Staff)');
      return;
    }

    setImporting(true);
    try {
      const importedCount = await importBulkAttendees(activeEvent.id, rows);
      setBulkText('');
      setFeedback(`Imported ${importedCount} attendees to ${activeEvent.name}.`);
    } catch (err) {
      setError(extractReadableErrorMessage(err, 'Bulk import failed.'));
    } finally {
      setImporting(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvent) return;
    setError(null);
    setFeedback(null);
    if (!FIELD_PATTERNS.email.test(staffEmail.trim().toLowerCase())) {
      setError('Enter a valid staff email address.');
      return;
    }
    setSavingStaff(true);
    try {
      await addStaffMember(activeEvent.id, {
        uid: staffUid.trim(),
        email: staffEmail.trim(),
        displayName: staffName.trim(),
        role: staffRole,
      });
      const refreshed = await fetchEventStaff(activeEvent.id);
      setStaffList(refreshed);
      setStaffUid('');
      setStaffEmail('');
      setStaffName('');
      setFeedback('Staff member authorized for this event.');
    } catch (err) {
      setError(extractReadableErrorMessage(err, 'Could not add staff member.'));
    } finally {
      setSavingStaff(false);
    }
  };

  const handleJoinEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setJoining(true);
    try {
      const res = await onJoinEventById(joinIdInput);
      if (!res.ok) {
        setError(res.error || 'Unable to join event.');
      } else {
        setJoinIdInput('');
        onClose();
      }
    } finally {
      setJoining(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="setup-modal-title" className="text-base font-semibold text-slate-900">
            Workspace & Event Management
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace modal"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
          {isOrganizer && (
            <>
              <button
                type="button"
                onClick={() => setTab('event')}
                className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  tab === 'event'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                New Event
              </button>
              {activeEvent && (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('edit')}
                    className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      tab === 'edit'
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Edit Event
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('import')}
                    className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      tab === 'import'
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Add / Import Attendees
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('staff')}
                    className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      tab === 'staff'
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Share & Staff
                  </button>
                </>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'join'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Open Shared Event
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {error}
            </div>
          )}
          {feedback && (
            <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2.5">
              {feedback}
            </div>
          )}

          {tab === 'event' && isOrganizer && (
            <form onSubmit={(e) => void handleCreateEvent(e)} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Event Name *</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.eventNameMaxLength}
                  value={eventName}
                  onChange={(e) => setEventName(e.target.value)}
                  placeholder="e.g. Global Robotics Forum 2027"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Date *</span>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Start Time *</span>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">End Time *</span>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">Venue / Location *</span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.venueMaxLength}
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g. Pier 27, San Francisco"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Capacity *</span>
                  <input
                    type="number"
                    min={1}
                    max={FIELD_LIMITS.eventCapacityMax}
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">Initial Status</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['Upcoming', 'Live', 'Completed'] as EventStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                        status === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  {savingEvent ? 'Creating...' : 'Create Event'}
                </button>
              </div>
            </form>
          )}

          {tab === 'edit' && isOrganizer && activeEvent && (
            <form onSubmit={(e) => void handleUpdateEvent(e)} className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Event Name *</span>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.eventNameMaxLength}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Date *</span>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Start Time *</span>
                  <input
                    type="time"
                    required
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">End Time *</span>
                  <input
                    type="time"
                    required
                    value={editEnd}
                    onChange={(e) => setEditEnd(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="text-xs font-medium text-slate-700">Venue / Location *</span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.venueMaxLength}
                    value={editVenue}
                    onChange={(e) => setEditVenue(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Capacity *</span>
                  <input
                    type="number"
                    min={1}
                    max={FIELD_LIMITS.eventCapacityMax}
                    required
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">Event Status</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['Upcoming', 'Live', 'Completed'] as EventStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditStatus(st)}
                      className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                        editStatus === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingEvent ? 'Saving...' : 'Save Event Settings'}
                </button>
              </div>
            </form>
          )}

          {tab === 'import' && isOrganizer && activeEvent && (
            <div className="space-y-6">
              <form onSubmit={(e) => void handleAddSingleAttendee(e)} className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Add Single Registered Attendee
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Full Name *"
                    value={attName}
                    onChange={(e) => setAttName(e.target.value)}
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email Address *"
                    value={attEmail}
                    onChange={(e) => setAttEmail(e.target.value)}
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <input
                    type="text"
                    placeholder="Company / Organization"
                    value={attCompany}
                    onChange={(e) => setAttCompany(e.target.value)}
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <select
                    value={attTicket}
                    onChange={(e) => setAttTicket(e.target.value as TicketType)}
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="General">General</option>
                    <option value="VIP">VIP</option>
                    <option value="Speaker">Speaker</option>
                    <option value="Staff">Staff</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={importing}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Add Attendee
                </button>
              </form>

              <div className="border-t border-slate-200 pt-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Bulk CSV Paste Import
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    One attendee per line: Full Name, Email, Company, TicketType (VIP | General | Speaker | Staff)
                  </p>
                </div>
                <textarea
                  rows={4}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`Ada Lovelace, ada@analytical.org, Analytical Engines, VIP\nAlan Turing, alan@bletchley.uk, Bletchley Lab, Speaker`}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  disabled={importing || !bulkText.trim()}
                  onClick={() => void handleBulkImport()}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  {importing ? 'Importing...' : 'Import List'}
                </button>
              </div>
            </div>
          )}

          {tab === 'staff' && isOrganizer && activeEvent && (
            <div className="space-y-5">
              {/* Public Temporary Application Link */}
              <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-blue-800">
                    Shareable Participant Application Link
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Share this link with prospective attendees. Applicants submit Name, Gmail, LinkedIn, Phone Number, and optional Referral Code into the temporary Applications queue—not event capacity—until staff select and import them.
                  </p>
                </div>
                <p className="font-mono text-xs text-slate-900 bg-white border border-blue-200 rounded-md px-3 py-2 break-all">
                  {buildPublicRegistrationUrl(window.location.origin, activeEvent.id)}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const copied = await copyTextSafe(
                        buildPublicRegistrationUrl(window.location.origin, activeEvent.id),
                      );
                      if (copied) {
                        setCopiedRegUrl(true);
                        setTimeout(() => setCopiedRegUrl(false), 2000);
                      } else {
                        setError('Clipboard access unavailable. Copy the URL from the box above.');
                      }
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedRegUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedRegUrl ? 'Copied Application Link' : 'Copy Application Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onPreviewPublicForm(activeEvent.id);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-blue-300 bg-white text-blue-800 hover:bg-blue-100 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Preview Public Form
                  </button>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-600">Staff Event ID</p>
                  <p className="font-mono text-sm font-semibold text-slate-900 mt-0.5">
                    {activeEvent.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const copied = await copyTextSafe(activeEvent.id);
                    if (copied) {
                      setCopiedId(true);
                      setTimeout(() => setCopiedId(false), 2000);
                    } else {
                      setError('Clipboard access unavailable. Copy the Event ID manually.');
                    }
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                  {copiedId ? 'Copied ID' : 'Copy Event ID'}
                </button>
              </div>

              <form onSubmit={(e) => void handleAddStaff(e)} className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Authorize Check-In Staff Member
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Staff User UID *"
                    value={staffUid}
                    onChange={(e) => setStaffUid(e.target.value)}
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Staff Email *"
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Display Name *"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                    className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="staff">Check-In Staff</option>
                    <option value="admin">Co-Organizer (Admin)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Users className="w-4 h-4" />
                  {savingStaff ? 'Authorizing...' : 'Authorize Staff'}
                </button>
              </form>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {staffList.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500">
                    No additional staff authorized yet. Your own UID is{' '}
                    <span className="font-mono text-slate-800">{currentUserUid}</span>.
                  </p>
                ) : (
                  staffList.map((member) => (
                    <div
                      key={member.uid}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {member.displayName} · <span className="text-xs text-slate-600">{member.role}</span>
                        </p>
                        <p className="text-xs text-slate-500 font-mono">
                          {member.email} · {member.uid}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setError(null);
                          try {
                            await removeStaffMember(activeEvent.id, member.uid);
                            setStaffList((prev) => prev.filter((m) => m.uid !== member.uid));
                          } catch (err) {
                            setError(
                              extractReadableErrorMessage(err, 'Could not remove staff member.'),
                            );
                          }
                        }}
                        className="p-2 text-slate-500 hover:text-red-700 cursor-pointer"
                        aria-label={`Remove ${member.displayName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'join' && (
            <form onSubmit={(e) => void handleJoinEvent(e)} className="space-y-4">
              <p className="text-sm text-slate-600">
                If an Event Organizer added your UID (<span className="font-mono text-slate-900">{currentUserUid}</span>) to their check-in staff roster, paste the Event ID below to open the desk.
              </p>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700">Event ID</span>
                <input
                  type="text"
                  required
                  value={joinIdInput}
                  onChange={(e) => setJoinIdInput(e.target.value)}
                  placeholder="evt_..."
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>
              <button
                type="submit"
                disabled={joining}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {joining ? 'Connecting...' : 'Open Event Desk'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
