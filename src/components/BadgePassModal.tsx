import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Printer, RotateCcw, X } from 'lucide-react';
import { AttendeeRecord, EventRecord } from '../types/event';

interface BadgePassModalProps {
  attendee: AttendeeRecord | null;
  event: EventRecord;
  isLocked?: boolean;
  onClose: () => void;
  onToggleCheckIn: (attendee: AttendeeRecord) => Promise<void>;
  togglingId: string | null;
}

function formatCheckInTime(ts: AttendeeRecord['checkInTimestamp']): string {
  if (!ts) return 'Not checked in';
  const date = ts.toDate();
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const BadgePassModal: React.FC<BadgePassModalProps> = ({
  attendee,
  event,
  isLocked,
  onClose,
  onToggleCheckIn,
  togglingId,
}) => {
  if (!attendee) return null;

  const isCheckedIn = attendee.registrationStatus === 'Checked-In';
  const isBusy = togglingId === attendee.id;
  const checkInDisabled = isLocked ?? event.status === 'Completed';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="badge-pass-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="badge-pass-title" className="text-base font-semibold text-slate-900">
              Attendee Verification Pass
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[260px]">
              {event.name} · {event.date}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pass modal"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Printable Pass Card */}
          <div className="border border-slate-200 rounded-xl bg-slate-50 p-6 flex flex-col items-center text-center space-y-4">
            <div className="w-full flex items-center justify-between text-xs text-slate-600 border-b border-slate-200 pb-3">
              <span className="font-semibold text-slate-900">{attendee.ticketType} Pass</span>
              <span className="font-mono tabular-nums">
                {isCheckedIn ? `Checked-In · ${formatCheckInTime(attendee.checkInTimestamp)}` : attendee.registrationStatus}
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200">
              <QRCodeSVG
                value={JSON.stringify({
                  code: attendee.checkInCode,
                  eventId: event.id,
                  attendeeId: attendee.id,
                })}
                size={168}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0F172A"
              />
            </div>

            <div className="space-y-1">
              <p className="font-mono text-lg font-semibold tracking-wider text-slate-900 tabular-nums">
                {attendee.checkInCode}
              </p>
              <h3 className="text-xl font-bold text-slate-900">{attendee.fullName}</h3>
              <p className="text-sm text-slate-600">
                {attendee.company || 'Independent'} · {attendee.email}
              </p>
            </div>

            {attendee.notes && (
              <div className="w-full text-left text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2">
                <span className="font-medium text-slate-900">Desk Note:</span> {attendee.notes}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isBusy || checkInDisabled}
              onClick={() => void onToggleCheckIn(attendee)}
              className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isCheckedIn
                  ? 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-200'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              {isCheckedIn ? (
                <>
                  <RotateCcw className="w-4 h-4" />
                  {isBusy ? 'Updating...' : 'Undo Check-In'}
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  {isBusy ? 'Checking In...' : 'Verify & Check In'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
