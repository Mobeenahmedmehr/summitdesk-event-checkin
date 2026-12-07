import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ApplicationStatus,
  EventApplicationRecord,
  EventRecord,
} from '../types/event';
import {
  importSelectedApplications,
  updateApplicationStatus,
} from '../services/firestoreService';
import {
  buildPublicRegistrationUrl,
  copyTextSafe,
  extractReadableErrorMessage,
  getSafeExternalUrl,
} from '../utils/eventHelpers';

interface ApplicationsViewProps {
  event: EventRecord;
  applications: EventApplicationRecord[];
  isOrganizer: boolean;
  onPreviewApplicationForm: (eventId: string) => void;
}

export const ApplicationsView: React.FC<ApplicationsViewProps> = ({
  event,
  applications,
  isOrganizer,
  onPreviewApplicationForm,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const counts = useMemo(() => {
    let pending = 0;
    let imported = 0;
    let declined = 0;
    for (const app of applications) {
      if (app.applicationStatus === 'Pending') pending += 1;
      else if (app.applicationStatus === 'Imported') imported += 1;
      else if (app.applicationStatus === 'Declined') declined += 1;
    }
    return {
      total: applications.length,
      pending,
      imported,
      declined,
    };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'all' && app.applicationStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        app.fullName.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.phoneNumber.toLowerCase().includes(q) ||
        app.linkedinUrl.toLowerCase().includes(q) ||
        app.referralCode.toLowerCase().includes(q)
      );
    });
  }, [applications, statusFilter, searchQuery]);

  const selectableVisible = useMemo(
    () => filteredApplications.filter((a) => a.applicationStatus !== 'Imported'),
    [filteredApplications],
  );

  const allVisibleSelected =
    selectableVisible.length > 0 &&
    selectableVisible.every((a) => selectedIds.has(a.id));

  const selectedPendingApps = useMemo(
    () =>
      applications.filter(
        (a) => selectedIds.has(a.id) && a.applicationStatus !== 'Imported',
      ),
    [applications, selectedIds],
  );

  const isCompletedLocked = event.status === 'Completed' && !isOrganizer;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const a of selectableVisible) next.delete(a.id);
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const a of selectableVisible) next.add(a.id);
        return next;
      });
    }
  };

  const handleImportApps = async (appsToImport: EventApplicationRecord[]) => {
    if (isCompletedLocked || appsToImport.length === 0) return;
    setErrorBanner(null);
    setFeedbackBanner(null);
    setImporting(true);
    try {
      const importedCount = await importSelectedApplications(event.id, appsToImport);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const a of appsToImport) next.delete(a.id);
        return next;
      });
      setFeedbackBanner(
        `Imported ${importedCount} applicant${importedCount === 1 ? '' : 's'} into the confirmed event attendees list.`,
      );
    } catch (err) {
      setErrorBanner(
        extractReadableErrorMessage(err, 'Unable to import selected applicants.'),
      );
    } finally {
      setImporting(false);
    }
  };

  const handleStatusChange = async (
    app: EventApplicationRecord,
    nextStatus: 'Pending' | 'Declined',
  ) => {
    if (isCompletedLocked) return;
    setErrorBanner(null);
    setUpdatingId(app.id);
    try {
      await updateApplicationStatus(event.id, app.id, nextStatus);
      setFeedbackBanner(`${app.fullName} marked as ${nextStatus}.`);
    } catch (err) {
      setErrorBanner(
        extractReadableErrorMessage(err, 'Unable to update application status.'),
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const applicationUrl =
    typeof window !== 'undefined'
      ? buildPublicRegistrationUrl(window.location.origin, event.id)
      : '';

  return (
    <div className="space-y-6">
      {/* Header & Share Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Participant Applications
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Temporary application queue separate from event capacity. Review applicants and import selected participants into the attendee roster.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={async () => {
              const copied = await copyTextSafe(applicationUrl);
              if (copied) {
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
              } else {
                setErrorBanner('Unable to copy automatically. Open Preview Form to copy the URL.');
              }
            }}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
            {copiedLink ? 'Copied Link' : 'Copy Application Link'}
          </button>

          <button
            type="button"
            onClick={() => onPreviewApplicationForm(event.id)}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            Preview Form
          </button>

          <button
            type="button"
            disabled={importing || selectedPendingApps.length === 0 || isCompletedLocked}
            onClick={() => void handleImportApps(selectedPendingApps)}
            className="min-h-[44px] px-4 py-2.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <UserPlus className="w-4 h-4" />
            {importing
              ? 'Importing...'
              : `Import Selected (${selectedPendingApps.length})`}
          </button>
        </div>
      </div>

      {/* Temporary Queue KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        <div className="p-4 space-y-0.5">
          <p className="text-xs font-medium text-slate-500">Total Participants Applied</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900">
            {counts.total}
          </p>
        </div>
        <div className="p-4 space-y-0.5">
          <p className="text-xs font-medium text-slate-500">Pending Selection</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700">
            {counts.pending}
          </p>
        </div>
        <div className="p-4 space-y-0.5">
          <p className="text-xs font-medium text-slate-500">Imported to Attendees</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {counts.imported}
          </p>
        </div>
        <div className="p-4 space-y-0.5">
          <p className="text-xs font-medium text-slate-500">Declined</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-700">
            {counts.declined}
          </p>
        </div>
      </div>

      {errorBanner && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-4 text-sm text-red-800">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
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
            className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, Gmail, LinkedIn, phone, or referral code..."
            aria-label="Search applications"
            className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear application search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'Pending', label: `Pending (${counts.pending})` },
              { id: 'Imported', label: `Imported (${counts.imported})` },
              { id: 'Declined', label: `Declined (${counts.declined})` },
            ] as Array<{ id: 'all' | ApplicationStatus; label: string }>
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
      </div>

      {/* Applications Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredApplications.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">
              {applications.length === 0
                ? 'No external applications yet'
                : 'No matching applications'}
            </p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Share your event application link so participants can submit their Name, Gmail, LinkedIn, Phone Number, and optional Referral Code for review.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onPreviewApplicationForm(event.id)}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer"
              >
                Open Application Form
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      disabled={selectableVisible.length === 0}
                      onChange={toggleSelectAllVisible}
                      aria-label="Select all pending applicants"
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">Applicant</th>
                  <th className="py-3 px-4">Phone & LinkedIn</th>
                  <th className="py-3 px-4">Referral Code</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredApplications.map((app) => {
                  const isImported = app.applicationStatus === 'Imported';
                  const isDeclined = app.applicationStatus === 'Declined';
                  const isSelected = selectedIds.has(app.id);
                  const isBusy = updatingId === app.id || importing;

                  return (
                    <tr
                      key={app.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isImported}
                          onChange={() => toggleSelect(app.id)}
                          aria-label={`Select ${app.fullName}`}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer disabled:opacity-40"
                        />
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{app.fullName}</p>
                        <p className="text-xs text-slate-600">{app.email}</p>
                      </td>
                      <td className="py-3.5 px-4 space-y-0.5">
                        <p className="text-xs font-mono tabular-nums text-slate-800">
                          {app.phoneNumber}
                        </p>
                        {(() => {
                          const safeHref = getSafeExternalUrl(app.linkedinUrl);
                          return safeHref ? (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-blue-600 hover:underline inline-block max-w-[220px] truncate"
                            >
                              {app.linkedinUrl}
                            </a>
                          ) : (
                            <span className="text-xs text-slate-600 inline-block max-w-[220px] truncate">
                              {app.linkedinUrl}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono text-slate-700">
                        {app.referralCode || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold">
                        <span
                          className={
                            isImported
                              ? 'text-emerald-700'
                              : isDeclined
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }
                        >
                          {app.applicationStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {isImported ? (
                          <span className="text-xs text-slate-500 font-medium">
                            In Attendees
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy || isCompletedLocked}
                              onClick={() => void handleImportApps([app])}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 text-white hover:bg-blue-600 text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              Import
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || isCompletedLocked}
                              onClick={() =>
                                void handleStatusChange(
                                  app,
                                  isDeclined ? 'Pending' : 'Declined',
                                )
                              }
                              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {isDeclined ? 'Restore' : 'Decline'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
