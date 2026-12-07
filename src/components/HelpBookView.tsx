import React, { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';

interface HandbookSection {
  id: string;
  category: string;
  title: string;
  summary: string;
  steps: string[];
  tips: string[];
}

const HANDBOOK_SECTIONS: HandbookSection[] = [
  {
    id: 'roles-workspace',
    category: 'Getting Started',
    title: '01. Roles, Events & Sample Data',
    summary:
      'SummitDesk separates day-of door operations (Check-In Staff) from event configuration and reporting (Event Organizer / Admin).',
    steps: [
      'Sign in with Google. On your very first login, SummitDesk automatically loads Tech & AI Summit 2026 with 4 breakout sessions and 15 sample attendees.',
      'Use the Active Event dropdown in the sidebar to switch between events, or click + New to create another event.',
      'Organizers can toggle between Organizer and Check-In Staff in the top bar to preview the simplified door-staff workspace.',
      'Staff members invited by an Organizer can click Open Shared Event in the sidebar and paste the Event ID to connect to that event.',
    ],
    tips: [
      'Event Owners and authorized Admins can create/edit events, manage sessions, import attendees, view Analytics, and export CSV reports.',
      'Staff accounts only see Check-In Desk and Session Tracker, and cannot edit event settings or delete attendees.',
    ],
  },
  {
    id: 'checkin-desk',
    category: 'Front Door Operations',
    title: '02. Live Check-In Desk & QR Pass Verification',
    summary:
      'Designed for fast, one-tap guest verification on laptops, tablets, or phones at a busy registration desk.',
    steps: [
      'Type any guest name, email, company, or ticket code (such as TAS26-GEN11) into the search bar for instant filtering.',
      'If you use a USB or Bluetooth 2D QR scanner, keep the cursor in the search bar and scan the guest badge. SummitDesk automatically reads the QR JSON payload, highlights the Exact Pass Match banner, and lets you press Enter to check the guest in immediately.',
      'Tap the Check In button on any row to mark the guest Checked-In with a live timestamp. Tap Checked In again to undo if checked in by mistake.',
      'Use the filter tabs (All, Pending, Checked In, Walk-Ins, No-Show / Cxl) to focus on guests who have not arrived yet.',
      'Click Pass on any row to open the scannable QR verification modal and print a badge.',
      'Click Note to update desk notes (dietary needs, mic check, badge status) or manually set a guest to No-Show or Cancelled.',
    ],
    tips: [
      'All check-ins sync in real time across every open tablet and laptop connected to the same event.',
      'When an event is set to Completed, check-in toggles are locked for staff accounts to protect final attendance records.',
    ],
  },
  {
    id: 'walk-ins',
    category: 'Front Door Operations',
    title: '03. Quick Walk-In Registration',
    summary:
      'Register unregistered guests on the spot at the door without leaving the Check-In Desk.',
    steps: [
      'Click Quick Walk-In at the top right of the Check-In Desk.',
      'Enter the guest Full Name, Email Address, optional Company, Ticket Tier (General, VIP, Speaker, or Staff), and optional Desk Notes.',
      'Click Register & Check In. SummitDesk generates a unique WLK26-XXXXX pass code, marks the guest Checked-In immediately, and opens their QR Pass.',
    ],
    tips: [
      'Walk-ins are automatically counted in the Walk-Ins Added KPI card on the Organizer Analytics dashboard.',
    ],
  },
  {
    id: 'session-tracker',
    category: 'Breakout Rooms',
    title: '04. Session Tracker & Room Capacity Drawer',
    summary:
      'Track live headcounts inside individual breakout rooms and prevent overcrowding.',
    steps: [
      'Open Session Tracker from the sidebar to see every session sorted by start time along with its room headcount progress bar.',
      'Color indicators show room status: Seats Available (blue), Filling Fast at 65%+ (amber), and At Capacity at 100% (crimson).',
      'Click Log Attendance on any session card to slide open the Quick Session Check-In Drawer.',
      'Search for an attendee inside the drawer and tap Log Entry to record their attendance, or tap Logged to remove an accidental entry.',
      'Organizers can click + Add Session to schedule new tracks or delete obsolete sessions.',
    ],
    tips: [
      'Checked-In attendees are listed at the top of the drawer so room monitors can tap names quickly as guests walk through the door.',
    ],
  },
  {
    id: 'analytics',
    category: 'Organizer Console',
    title: '05. Organizer Analytics & Event Lifecycle',
    summary:
      'Monitor real-time registration turnout, arrival spikes, breakout room popularity, and ticket-tier conversion.',
    steps: [
      'Open Analytics (visible in Organizer mode) to inspect the 4 primary KPIs: Total Registered, Checked-In Count, Live Turnout %, and Walk-Ins Added.',
      'Hover over any bar in Check-In Volume (30-Min Intervals) to see exact arrival counts for each 30-minute window.',
      'Review Attendance by Session to compare logged room headcounts against max seat capacities.',
      'Check the Ticket-Type Breakdown table to compare VIP, General, Speaker, and Staff check-in rates.',
      'Use the Upcoming / Live / Completed switch in the top-right of Analytics to transition the event lifecycle status.',
    ],
    tips: [
      'Cancelled tickets are excluded from the active Total Registered denominator so Live Turnout % reflects true expected attendees.',
    ],
  },
  {
    id: 'export-followup',
    category: 'Post-Event Workflows',
    title: '06. CSV Export & Follow-Up Email Generator',
    summary:
      'Segment attendees after the event, export clean spreadsheets, and draft personalized follow-up messages based on actual sessions joined.',
    steps: [
      'Open Export & Follow-Up from the sidebar.',
      'Filter the attendee roster by Registration Status (Checked-In, No-Show, Registered, Cancelled) and/or by a specific Session Attended.',
      'Click Export All Attendees, Export No-Shows, or Export Filtered to download a ready-to-use CSV file including check-in timestamps, codes, and joined session titles.',
      'Click any attendee row in the table (or use the Preview Recipient dropdown) to generate a tailored email draft.',
      'For Checked-In guests, the generator drafts a thank-you email listing the exact breakout sessions they attended. For No-Show or unarrived guests, it drafts a "Sorry we missed you" email with session replay links.',
      'Click Copy Draft to copy both Subject and Body, or click Open in Mail to launch your default email client.',
    ],
    tips: [
      'CSV cells are automatically quoted and escaped so company names or notes containing commas never break spreadsheet columns.',
    ],
  },
  {
    id: 'setup-team',
    category: 'Configuration & Team',
    title: '07. Participant Applications, Staff Import & Event Settings',
    summary:
      'Collect external participant applications in a temporary queue without affecting event capacity, then let staff select and import approved participants into the attendee roster.',
    steps: [
      'Open Share Link & Staff (or the Applications page) to copy the Shareable Application Link (?register=...).',
      'External applicants enter their required Full Name, Gmail / Email, LinkedIn Profile URL, Phone Number, and optional Referral Code. Submitted forms receive a temporary application reference and stay in the Applications queue without consuming event capacity.',
      'Open Applications in the sidebar to see the total number of participants who applied, filter by Pending/Imported/Declined, check the boxes for selected applicants, and click Import Selected to promote them into the General attendee roster.',
      'Click + New next to Active Event (or Edit Event Settings) to create or edit events, or Add / Import Attendees for direct CSV/single registration.',
    ],
    tips: [
      'Pending applications are completely separate from event capacity and cannot check in at the door until staff import them into Attendees.',
      'When imported, an applicant phone number, LinkedIn URL, and referral code are saved in their attendee desk notes automatically.',
    ],
  },
];

export const HelpBookView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(HANDBOOK_SECTIONS.map((s) => s.category)))],
    [],
  );

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HANDBOOK_SECTIONS.filter((section) => {
      if (selectedCategory !== 'All' && section.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        section.title.toLowerCase().includes(q) ||
        section.summary.toLowerCase().includes(q) ||
        section.category.toLowerCase().includes(q) ||
        section.steps.some((step) => step.toLowerCase().includes(q)) ||
        section.tips.some((tip) => tip.toLowerCase().includes(q))
      );
    });
  }, [query, selectedCategory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-600 text-xs font-semibold">
            <BookOpen className="w-4 h-4" />
            <span>User Handbook</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1">
            SummitDesk Field Guide & Manual
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Complete reference covering every screen, role permission, scanner shortcut, and post-event workflow.
          </p>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search handbook (e.g. QR scanner, walk-in, CSV, no-show, staff UID)..."
            aria-label="Search handbook"
            className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear handbook search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedCategory === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Jump Index */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <p className="text-xs font-semibold text-slate-500 mb-2.5">Chapters</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {HANDBOOK_SECTIONS.map((sec) => (
            <a
              key={sec.id}
              href={`#handbook-${sec.id}`}
              className="px-3 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors truncate"
            >
              {sec.title}
            </a>
          ))}
        </div>
      </div>

      {/* Handbook Chapters */}
      {filteredSections.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900">No handbook sections match "{query}"</p>
          <p className="text-sm text-slate-600">Try searching for check-in, session, export, or staff.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredSections.map((section) => (
            <article
              key={section.id}
              id={`handbook-${section.id}`}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="space-y-1">
                <p className="text-xs font-medium text-blue-600">{section.category}</p>
                <h2 className="text-lg font-bold text-slate-900">{section.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{section.summary}</p>
              </div>

              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-700">How to Use It</h3>
                <ol className="space-y-2 text-sm text-slate-700 list-decimal pl-5 leading-relaxed">
                  {section.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>

              {section.tips.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-900">Real-Life Desk Notes</p>
                  <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4 leading-relaxed">
                    {section.tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
