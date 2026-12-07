import { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileSpreadsheet,
  Inbox,
  LogIn,
  LogOut,
  Plus,
  Settings2,
  Share2,
  UserCheck,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CheckInDesk } from './components/CheckInDesk';
import { SessionTracker } from './components/SessionTracker';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { PostEventExport } from './components/PostEventExport';
import { ApplicationsView } from './components/ApplicationsView';
import { HelpBookView } from './components/HelpBookView';
import { PublicRegistrationView } from './components/PublicRegistrationView';
import { OrganizerSetupModal, SetupModalTab } from './components/OrganizerSetupModal';
import { useEventWorkspace } from './hooks/useEventWorkspace';
import { seedSummit2026Event } from './services/firestoreService';

type ActiveView = 'desk' | 'applications' | 'sessions' | 'analytics' | 'export' | 'help';

function getInitialRegisterEventId(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const id = params.get('register')?.trim();
  return id || null;
}

function WorkspaceApp() {
  const {
    authReady,
    user,
    authError,
    runtimeError,
    clearRuntimeError,
    events,
    activeEvent,
    activeEventId,
    setActiveEventId,
    sessions,
    attendees,
    sessionAttendance,
    applications,
    loadingEvents,
    loadingEventData,
    seedingDemo,
    isActualOrganizer,
    effectiveRole,
    setRoleView,
    signInWithGoogle,
    signOutUser,
    joinSharedEventById,
  } = useEventWorkspace();

  const [activeView, setActiveView] = useState<ActiveView>('desk');
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupTab, setSetupTab] = useState<SetupModalTab>('event');
  const [creatingDemo, setCreatingDemo] = useState(false);
  const [publicRegisterEventId, setPublicRegisterEventId] = useState<string | null>(() =>
    getInitialRegisterEventId(),
  );
  const [isPreviewingPublicForm, setIsPreviewingPublicForm] = useState(false);

  const openSetupModal = (tab: SetupModalTab) => {
    setSetupTab(tab);
    setSetupOpen(true);
  };

  if (publicRegisterEventId) {
    return (
      <PublicRegistrationView
        eventId={publicRegisterEventId}
        isPreviewMode={isPreviewingPublicForm}
        onExitPublicView={() => {
          setPublicRegisterEventId(null);
          setIsPreviewingPublicForm(false);
          const url = new URL(window.location.href);
          if (url.searchParams.has('register')) {
            url.searchParams.delete('register');
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />
    );
  }

  // Surface critical Firestore errors to ErrorBoundary or clean alert
  if (runtimeError) {
    throw new Error(runtimeError);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600 font-medium">Loading SummitDesk...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-blue-600 tracking-wide">SummitDesk</p>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Event Check-In & Session Tracking
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with Google to open the live check-in desk, manage breakout room capacities, view real-time turnout analytics, and export segmented follow-up lists.
            </p>
          </div>

          {authError && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full min-h-[48px] px-5 py-3 rounded-lg bg-slate-900 text-white hover:bg-blue-600 text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            Sign in with Google
          </button>

          <p className="text-xs text-slate-500 leading-relaxed">
            First-time sign-ins automatically load the Tech & AI Summit 2026 sample event with 4 sessions and 15 attendees so every screen is ready immediately.
          </p>
        </div>
      </div>
    );
  }

  const pendingAppCount = applications.filter((a) => a.applicationStatus === 'Pending').length;

  const navItems: Array<{
    id: ActiveView;
    label: string;
    icon: typeof UserCheck;
    organizerOnly?: boolean;
  }> = [
    { id: 'desk', label: 'Check-In Desk', icon: UserCheck },
    {
      id: 'applications',
      label: pendingAppCount > 0 ? `Applications (${pendingAppCount})` : 'Applications',
      icon: Inbox,
    },
    { id: 'sessions', label: 'Session Tracker', icon: ClipboardCheck },
    { id: 'analytics', label: 'Analytics', icon: BarChart3, organizerOnly: true },
    { id: 'export', label: 'Export & Follow-Up', icon: FileSpreadsheet, organizerOnly: true },
    { id: 'help', label: 'Help Guide', icon: BookOpen },
  ];

  const visibleNavItems = navItems.filter(
    (item) => !item.organizerOnly || effectiveRole === 'organizer',
  );

  // If user switches to Staff role while on Analytics/Export, route back to Check-In Desk
  const currentView: ActiveView =
    effectiveRole === 'staff' && (activeView === 'analytics' || activeView === 'export')
      ? 'desk'
      : activeView;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 shrink-0 bg-white border-r border-slate-200 flex-col justify-between">
        <div className="p-5 space-y-6">
          <div>
            <span className="text-lg font-bold tracking-tight text-slate-900 font-display">
              SummitDesk
            </span>
          </div>

          {/* Event Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="desktop-event-select" className="text-xs font-medium text-slate-500">
                Active Event
              </label>
              {isActualOrganizer && (
                <button
                  type="button"
                  onClick={() => openSetupModal('event')}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New
                </button>
              )}
            </div>
            <select
              id="desktop-event-select"
              value={activeEventId || ''}
              onChange={(e) => setActiveEventId(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {events.length === 0 ? (
                <option value="">No events loaded</option>
              ) : (
                events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.status})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-1" aria-label="Workspace navigation">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Organizer & Staff Tools */}
          <div className="pt-4 border-t border-slate-200 space-y-1">
            {isActualOrganizer && activeEvent && (
              <>
                <button
                  type="button"
                  onClick={() => openSetupModal('edit')}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <Settings2 className="w-4 h-4 shrink-0" />
                  <span>Edit Event Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => openSetupModal('import')}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Add / Import Attendees</span>
                </button>
                <button
                  type="button"
                  onClick={() => openSetupModal('staff')}
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>Share Link & Staff</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => openSetupModal('join')}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
            >
              <CalendarDays className="w-4 h-4 shrink-0" />
              <span>Open Shared Event</span>
            </button>
          </div>
        </div>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">
              {user.displayName || 'Workspace User'}
            </p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Workspace Header */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 md:hidden mb-0.5">
              <span className="text-sm font-bold text-slate-900">SummitDesk</span>
            </div>
            {activeEvent ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                <span className="font-semibold text-slate-900 truncate max-w-[240px] sm:max-w-none">
                  {activeEvent.name}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{activeEvent.date}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {activeEvent.startTime}–{activeEvent.endTime}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-semibold ${
                    activeEvent.status === 'Live'
                      ? 'text-emerald-700'
                      : activeEvent.status === 'Completed'
                        ? 'text-slate-600'
                        : 'text-blue-700'
                  }`}
                >
                  {activeEvent.status}
                </span>
              </div>
            ) : (
              <span className="text-xs text-slate-500">Select or create an event</span>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isActualOrganizer && (
              <div
                className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200"
                role="group"
                aria-label="Role view switch"
              >
                <button
                  type="button"
                  onClick={() => setRoleView('organizer')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    effectiveRole === 'organizer'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Organizer
                </button>
                <button
                  type="button"
                  onClick={() => setRoleView('staff')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    effectiveRole === 'staff'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Check-In Staff
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void signOutUser()}
              className="md:hidden min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Mobile Tab Strip (Non-sticky to preserve viewport space) */}
        <div className="md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {visibleNavItems.map((item) => {
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {isActualOrganizer && (
            <button
              type="button"
              onClick={() => openSetupModal('event')}
              className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-50 text-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              + Event
            </button>
          )}
        </div>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {seedingDemo || (loadingEvents && !activeEvent) ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <p className="text-base font-semibold text-slate-900">
                Preparing Tech & AI Summit 2026 workspace...
              </p>
              <p className="text-sm text-slate-600">
                Loading event sessions, registered attendees, and check-in logs from Firestore.
              </p>
            </div>
          ) : !activeEvent ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
              <h2 className="text-lg font-semibold text-slate-900">No active event selected</h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Create a new event, load the Tech & AI Summit 2026 sample workspace, or open a shared event using its Event ID.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={creatingDemo}
                  onClick={async () => {
                    setCreatingDemo(true);
                    try {
                      const id = await seedSummit2026Event(user);
                      setActiveEventId(id);
                    } catch (err) {
                      clearRuntimeError();
                      console.error(err);
                    } finally {
                      setCreatingDemo(false);
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {creatingDemo ? 'Loading Sample...' : 'Load Tech & AI Summit 2026'}
                </button>
                <button
                  type="button"
                  onClick={() => openSetupModal('event')}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Create Blank Event
                </button>
                <button
                  type="button"
                  onClick={() => openSetupModal('join')}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Open Shared Event
                </button>
              </div>
            </div>
          ) : (
            <>
              {currentView === 'desk' && (
                <CheckInDesk
                  event={activeEvent}
                  attendees={attendees}
                  loading={loadingEventData}
                  isOrganizer={isActualOrganizer}
                />
              )}
              {currentView === 'applications' && (
                <ApplicationsView
                  event={activeEvent}
                  applications={applications}
                  isOrganizer={isActualOrganizer}
                  onPreviewApplicationForm={(evId) => {
                    setIsPreviewingPublicForm(true);
                    setPublicRegisterEventId(evId);
                  }}
                />
              )}
              {currentView === 'sessions' && (
                <SessionTracker
                  event={activeEvent}
                  sessions={sessions}
                  attendees={attendees}
                  sessionAttendance={sessionAttendance}
                  currentUserId={user.uid}
                  isOrganizer={isActualOrganizer}
                />
              )}
              {currentView === 'analytics' && (
                <AnalyticsDashboard
                  event={activeEvent}
                  sessions={sessions}
                  attendees={attendees}
                  sessionAttendance={sessionAttendance}
                  isOrganizer={isActualOrganizer}
                  onOpenSetup={(t) => openSetupModal(t)}
                />
              )}
              {currentView === 'export' && (
                <PostEventExport
                  event={activeEvent}
                  sessions={sessions}
                  attendees={attendees}
                  sessionAttendance={sessionAttendance}
                />
              )}
              {currentView === 'help' && <HelpBookView />}
            </>
          )}
        </main>
      </div>

      <OrganizerSetupModal
        isOpen={setupOpen}
        initialTab={setupTab}
        activeEvent={activeEvent}
        currentUserUid={user.uid}
        isOrganizer={isActualOrganizer}
        onClose={() => setSetupOpen(false)}
        onEventCreated={(newId) => {
          setActiveEventId(newId);
          setSetupOpen(false);
        }}
        onJoinEventById={joinSharedEventById}
        onPreviewPublicForm={(evId) => {
          setIsPreviewingPublicForm(true);
          setPublicRegisterEventId(evId);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
