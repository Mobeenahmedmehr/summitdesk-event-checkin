import React, { useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, Check, Clock, MapPin } from 'lucide-react';
import { fetchEventById, submitEventApplication } from '../services/firestoreService';
import {
  EventApplicationRecord,
  EventRecord,
  FIELD_LIMITS,
  FIELD_PATTERNS,
} from '../types/event';
import {
  extractReadableErrorMessage,
  validateAndNormalizeApplicationInput,
} from '../utils/eventHelpers';

interface PublicRegistrationViewProps {
  eventId: string;
  isPreviewMode?: boolean;
  onExitPublicView: () => void;
}

export const PublicRegistrationView: React.FC<PublicRegistrationViewProps> = ({
  eventId,
  isPreviewMode = false,
  onExitPublicView,
}) => {
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [referralCode, setReferralCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedApp, setSubmittedApp] = useState<EventApplicationRecord | null>(null);

  useEffect(() => {
    let active = true;
    const cleanId = eventId.trim();
    if (!FIELD_PATTERNS.id.test(cleanId)) {
      setEvent(null);
      setLoadError('Invalid event application link.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    setSubmittedApp(null);

    fetchEventById(cleanId)
      .then((ev) => {
        if (!active) return;
        if (!ev) {
          setLoadError('Event not found or applications are closed.');
        } else {
          setEvent(ev);
        }
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Applications for this event are closed or unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [eventId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setSubmitError(null);

    const validation = validateAndNormalizeApplicationInput({
      fullName,
      email,
      linkedinUrl,
      phoneNumber,
      referralCode,
    });

    if (!validation.ok) {
      setSubmitError(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitEventApplication(event.id, validation.data);
      setSubmittedApp(created);
      setFullName('');
      setEmail('');
      setLinkedinUrl('');
      setPhoneNumber('');
      setReferralCode('');
    } catch (err) {
      setSubmitError(
        extractReadableErrorMessage(
          err,
          'Unable to submit application right now. Please try again.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-4">
        <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
          SummitDesk
        </span>
        <button
          type="button"
          onClick={onExitPublicView}
          className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          {isPreviewMode ? 'Back to Workspace' : 'Organizer / Staff Sign In'}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-600">
              Loading event application details...
            </div>
          ) : loadError || !event ? (
            <div className="p-8 text-center space-y-4">
              <h1 className="text-xl font-bold text-slate-900">Applications Unavailable</h1>
              <p className="text-sm text-slate-600">
                {loadError || 'This event application link is no longer active.'}
              </p>
              <button
                type="button"
                onClick={onExitPublicView}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                Return to SummitDesk
              </button>
            </div>
          ) : event.status === 'Completed' ? (
            <div className="p-8 text-center space-y-4">
              <p className="text-xs font-medium text-slate-500">{event.date}</p>
              <h1 className="text-2xl font-bold text-slate-900">{event.name}</h1>
              <p className="text-sm text-slate-600">
                Applications are closed because this event has already been marked Completed.
              </p>
            </div>
          ) : submittedApp ? (
            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                <Check className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h1 className="text-base font-semibold text-emerald-900">
                    Temporary Application Submitted
                  </h1>
                  <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                    Your application has been added to the review queue. It does not count against event capacity yet—once event staff select and import your application, you will be added to the confirmed attendee list.
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl bg-slate-50 p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-600 border-b border-slate-200 pb-3">
                  <span className="font-semibold text-slate-900">Temporary Application Pass</span>
                  <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                    <Clock className="w-3.5 h-3.5" />
                    Pending Staff Review
                  </span>
                </div>

                <div className="space-y-1.5 text-sm">
                  <p className="text-xs text-slate-500">
                    Reference ID:{' '}
                    <span className="font-mono text-slate-900 font-semibold">{submittedApp.id}</span>
                  </p>
                  <p className="font-bold text-slate-900 text-lg">{submittedApp.fullName}</p>
                  <p className="text-slate-700">{submittedApp.email}</p>
                  <p className="text-xs text-slate-600 font-mono">{submittedApp.phoneNumber}</p>
                  <p className="text-xs text-blue-700 break-all">{submittedApp.linkedinUrl}</p>
                  {submittedApp.referralCode && (
                    <p className="text-xs text-slate-600">
                      Referral Code:{' '}
                      <span className="font-mono font-medium text-slate-900">
                        {submittedApp.referralCode}
                      </span>
                    </p>
                  )}
                </div>

                <p className="text-xs text-slate-500 border-t border-slate-200 pt-3">
                  {event.name} · {event.date} · {event.venue}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSubmittedApp(null)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-sm font-medium cursor-pointer"
              >
                Submit Another Application
              </button>
            </div>
          ) : (
            <div>
              <div className="px-6 sm:px-8 py-6 border-b border-slate-200 space-y-2">
                <p className="text-xs font-semibold text-blue-600">
                  Participant Application · {event.status}
                </p>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {event.name}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                    {event.date} · {event.startTime}–{event.endTime}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {event.venue}
                  </span>
                </div>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="p-6 sm:p-8 space-y-4">
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                  Applications are reviewed by event staff before seats are confirmed. Selected applicants are imported into the General attendee roster.
                </p>

                {submitError && (
                  <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                    {submitError}
                  </div>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">Full Name *</span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.fullNameMaxLength}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Jordan Lee"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    Gmail / Email Address *
                  </span>
                  <input
                    type="email"
                    required
                    maxLength={FIELD_LIMITS.emailMaxLength}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    LinkedIn Profile URL *
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.linkedinMaxLength}
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/yourprofile"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700">Phone Number *</span>
                    <input
                      type="tel"
                      required
                      maxLength={FIELD_LIMITS.phoneMaxLength}
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+1 555 234 5678"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700">
                      Referral Code (If any)
                    </span>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.referralCodeMaxLength}
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value)}
                      placeholder="Optional code"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] px-5 py-3 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Submitting Application...' : 'Submit Event Application'}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
