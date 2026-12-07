import React, { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { FIELD_LIMITS, FIELD_PATTERNS, TicketType } from '../types/event';

interface WalkInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    fullName: string;
    email: string;
    company: string;
    ticketType: TicketType;
    notes: string;
  }) => Promise<void>;
}

export const WalkInModal: React.FC<WalkInModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [ticketType, setTicketType] = useState<TicketType>('General');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setError('Full name is required.');
      return;
    }
    if (!FIELD_PATTERNS.email.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        fullName: trimmedName,
        email: trimmedEmail,
        company: company.trim(),
        ticketType,
        notes: notes.trim(),
      });
      setFullName('');
      setEmail('');
      setCompany('');
      setTicketType('General');
      setNotes('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register walk-in guest.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="walkin-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-blue-600" />
            <h2 id="walkin-modal-title" className="text-base font-semibold text-slate-900">
              Quick Walk-In Registration
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close walk-in modal"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          <p className="text-sm text-slate-600">
            Guests added here are issued an instant check-in code and marked Checked-In immediately.
          </p>

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Full Name *</span>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.fullNameMaxLength}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Jordan Lee"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Email Address *</span>
              <input
                type="email"
                required
                maxLength={FIELD_LIMITS.emailMaxLength}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan@company.com"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Company / Organization</span>
              <input
                type="text"
                maxLength={FIELD_LIMITS.companyMaxLength}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Labs"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </label>

            <div className="sm:col-span-2 space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">Ticket Tier</span>
              <div className="grid grid-cols-4 gap-2">
                {(['General', 'VIP', 'Speaker', 'Staff'] as TicketType[]).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTicketType(tier)}
                    className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      ticketType === tier
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Desk Notes (Optional)</span>
              <input
                type="text"
                maxLength={FIELD_LIMITS.notesMaxLength}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Badge printed, dietary note, or sponsor referral"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Registering...' : 'Register & Check In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
