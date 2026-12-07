import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Mail } from 'lucide-react';
import {
  AttendeeRecord,
  EventRecord,
  RegistrationStatus,
  SessionAttendanceRecord,
  SessionRecord,
} from '../types/event';
import { buildAttendeesCsv, buildFollowUpEmailDraft, copyTextSafe } from '../utils/eventHelpers';

interface PostEventExportProps {
  event: EventRecord;
  sessions: SessionRecord[];
  attendees: AttendeeRecord[];
  sessionAttendance: SessionAttendanceRecord[];
}

function downloadCsv(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const PostEventExport: React.FC<PostEventExportProps> = ({
  event,
  sessions,
  attendees,
  sessionAttendance,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | RegistrationStatus>('all');
  const [sessionFilter, setSessionFilter] = useState<string>('all');
  const [selectedAttendeeId, setSelectedAttendeeId] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'email' | null>(null);

  const sessionMap = useMemo(() => {
    const map = new Map<string, SessionRecord>();
    for (const s of sessions) map.set(s.id, s);
    return map;
  }, [sessions]);

  const attendeeSessionsMap = useMemo(() => {
    const map = new Map<string, SessionRecord[]>();
    for (const rec of sessionAttendance) {
      const sess = sessionMap.get(rec.sessionId);
      if (!sess) continue;
      if (!map.has(rec.attendeeId)) map.set(rec.attendeeId, []);
      map.get(rec.attendeeId)!.push(sess);
    }
    return map;
  }, [sessionAttendance, sessionMap]);

  const filteredAttendees = useMemo(() => {
    return attendees.filter((a) => {
      if (statusFilter !== 'all' && a.registrationStatus !== statusFilter) return false;
      if (sessionFilter !== 'all') {
        const joined = attendeeSessionsMap.get(a.id) || [];
        if (!joined.some((s) => s.id === sessionFilter)) return false;
      }
      return true;
    });
  }, [attendees, statusFilter, sessionFilter, attendeeSessionsMap]);

  const activeTemplateAttendee = useMemo(() => {
    if (selectedAttendeeId) {
      const found = filteredAttendees.find((a) => a.id === selectedAttendeeId);
      if (found) return found;
    }
    return filteredAttendees[0] || attendees[0] || null;
  }, [selectedAttendeeId, filteredAttendees, attendees]);

  const generatedEmail = useMemo(() => {
    if (!activeTemplateAttendee) {
      return { subject: '', body: '' };
    }
    const joinedSessions = attendeeSessionsMap.get(activeTemplateAttendee.id) || [];
    return buildFollowUpEmailDraft(event, activeTemplateAttendee, joinedSessions, sessions);
  }, [activeTemplateAttendee, attendeeSessionsMap, event, sessions]);

  const exportSegmentCsv = (segmentName: string, list: AttendeeRecord[]) => {
    const csv = buildAttendeesCsv(list, attendeeSessionsMap);
    const slug = event.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`${slug}-${segmentName}.csv`, csv);
  };

  const handleCopyEmail = async () => {
    const fullText = `Subject: ${generatedEmail.subject}\n\n${generatedEmail.body}`;
    const copied = await copyTextSafe(fullText);
    if (copied) {
      setCopiedType('email');
      setTimeout(() => setCopiedType(null), 2000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Post-Event Follow-Up & Export
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Segment attendees by check-in status or session attendance, export CSV lists, and draft personalized follow-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportSegmentCsv('all-attendees', attendees)}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export All Attendees
          </button>

          <button
            type="button"
            onClick={() =>
              exportSegmentCsv(
                'no-shows',
                attendees.filter((a) => a.registrationStatus === 'No-Show'),
              )
            }
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export No-Shows
          </button>

          <button
            type="button"
            onClick={() => exportSegmentCsv('filtered-segment', filteredAttendees)}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export Filtered ({filteredAttendees.length})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: 'All Statuses' },
              { id: 'Checked-In', label: 'Checked-In' },
              { id: 'No-Show', label: 'No-Show' },
              { id: 'Registered', label: 'Registered' },
              { id: 'Cancelled', label: 'Cancelled' },
            ] as Array<{ id: 'all' | RegistrationStatus; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2.5 text-sm">
          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Session Attended:
          </span>
          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Sessions</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Segmented Table */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Segmented Roster ({filteredAttendees.length})
            </h2>
            <span className="text-xs text-slate-500">Click any row to preview email</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Attendee</th>
                  <th className="py-2.5 px-3">Ticket</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Sessions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredAttendees.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      No attendees match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredAttendees.map((a) => {
                    const joined = attendeeSessionsMap.get(a.id) || [];
                    const isSelected = activeTemplateAttendee?.id === a.id;
                    return (
                      <tr
                        key={a.id}
                        onClick={() => setSelectedAttendeeId(a.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{a.fullName}</p>
                          <p className="text-xs text-slate-500 truncate max-w-[240px]">
                            {a.company || 'Independent'} · {a.email}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">
                          {a.ticketType}
                        </td>
                        <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              a.registrationStatus === 'Checked-In'
                                ? 'text-emerald-700'
                                : a.registrationStatus === 'No-Show' ||
                                    a.registrationStatus === 'Cancelled'
                                  ? 'text-red-700'
                                  : 'text-slate-700'
                            }
                          >
                            {a.registrationStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                          {joined.length}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Follow-Up Email Template Generator */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Follow-Up Email Generator
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto-drafted from status and sessions attended
              </p>
            </div>
            {activeTemplateAttendee && (
              <span className="text-xs font-mono text-slate-600">
                {activeTemplateAttendee.registrationStatus}
              </span>
            )}
          </div>

          {activeTemplateAttendee ? (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-600">Preview Recipient</span>
                <select
                  value={activeTemplateAttendee.id}
                  onChange={(e) => setSelectedAttendeeId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {(filteredAttendees.length > 0 ? filteredAttendees : attendees).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.registrationStatus})
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">Subject</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {generatedEmail.subject}
                  </p>
                </div>
                <div className="border-t border-slate-200 pt-3">
                  <p className="text-xs font-medium text-slate-500 mb-1.5">Message Body</p>
                  <pre className="text-xs font-sans text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {generatedEmail.body}
                  </pre>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {copiedType === 'email' ? (
                    <>
                      <Check className="w-4 h-4" />
                      Copied Draft
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Draft
                    </>
                  )}
                </button>

                <a
                  href={`mailto:${encodeURIComponent(activeTemplateAttendee.email)}?subject=${encodeURIComponent(
                    generatedEmail.subject,
                  )}&body=${encodeURIComponent(generatedEmail.body)}`}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Mail className="w-4 h-4" />
                  Open in Mail
                </a>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500 py-6 text-center">
              Add attendees to generate follow-up templates.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
