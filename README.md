# SummitDesk — Event Check-In & Session Tracker

[![SummitDesk CI](https://github.com/Mobeenahmedmehr/summitdesk-event-checkin/actions/workflows/ci.yml/badge.svg)](https://github.com/Mobeenahmedmehr/summitdesk-event-checkin/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-SummitDesk-2563EB?style=flat-square&logo=googlechrome&logoColor=white)](https://summitdesk-event-check-in-session-tracker.ai.studio/)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-DD2C00?style=flat-square&logo=firebase&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)

SummitDesk is a real-time Event Check-In, Session Capacity Tracking, Participant Application Review, and Post-Event Follow-Up web application built with **React**, **TypeScript**, **Tailwind CSS v4**, and **Firebase (Authentication + Cloud Firestore)**.

**Live App:** https://summitdesk-event-check-in-session-tracker.ai.studio/

---

## Key Features

### 1. Live Check-In Desk (Mobile & Tablet Friendly)
- **Instant Zero-Lag Search:** Filter attendees by full name, email, company, or ticket code (`TAS26-GEN11`).
- **2D QR / Barcode Scanner Support:** Paste or scan JSON QR badge payloads into the search bar to highlight the exact pass match and press `Enter` to check in immediately.
- **One-Tap Check-In / Undo:** Instant status updates with live server timestamps synced across every connected registration desk.
- **Quick Walk-In Registration:** Register unregistered guests at the door with auto-generated `WLK26-XXXXX` codes and immediate check-in.
- **Scannable QR Verification Pass Modal:** View, verify, and print attendee passes with live status updates.
- **Desk Notes & Status Editor:** Record arrival notes or mark guests as `Registered`, `Checked-In`, `No-Show`, or `Cancelled`.

### 2. Shareable Participant Applications Queue
- **Public Application Link (`/?register=<eventId>`):** Collects required **Full Name**, **Gmail/Email**, **LinkedIn Profile URL**, **Phone Number**, and optional **Referral Code** from external applicants.
- **Capacity-Isolated Review Queue:** Submitted applications stay in a temporary queue (`/events/{eventId}/applications`) with a temporary pass reference—never counting against event capacity until selected.
- **Staff Selection & Batch Import:** Check selected applicants in the **Applications** view and import them into the confirmed `General` attendee roster with phone, LinkedIn, and referral metadata preserved in desk notes.

### 3. Session Tracker
- **Live Room Headcounts:** Monitor logged seats against maximum room capacity with threshold indicators (`Seats Available`, `Filling Fast` at 65%+, `At Capacity` at 100%).
- **Quick Check-In Drawer:** Slide-over drawer prioritizing already checked-in guests for rapid breakout room entry logging.
- **Session Management:** Organizers can add new sessions or remove cancelled sessions (automatically cleaning up orphaned attendance logs).

### 4. Organizer Analytics & Event Lifecycle
- **KPI Overview:** Tracks **Total Registered**, **Checked-In Count**, **Live Turnout %**, and **Walk-Ins Added**.
- **30-Minute Arrival Throughput Chart:** Interactive arrival volume grouped by 30-minute check-in windows.
- **Session & Ticket-Tier Breakdown:** Compare attendance across breakout sessions and across `VIP`, `General`, `Speaker`, and `Staff` ticket tiers.
- **Lifecycle Controls:** Switch event status between `Upcoming`, `Live`, and `Completed` (locking door-staff mutations on completed events while preserving organizer overrides).

### 5. Post-Event Export & Follow-Up Studio
- **Segmented Filtering:** Filter attendees by registration status and by specific sessions attended.
- **Formula-Safe CSV Export:** Export `All Attendees`, `No-Shows`, or `Filtered` segments with proper CSV quoting and spreadsheet formula-injection protection.
- **Personalized Email Draft Generator:** Auto-generates tailored thank-you recaps (listing exact sessions joined) or "sorry we missed you" follow-ups with one-click copy and `mailto:` launch.

### 6. Built-In User Handbook
- Searchable 7-chapter **Help Guide** built directly into the sidebar covering roles, QR scanner shortcuts, walk-ins, applications, analytics, and exports.

---

## Role-Based Access Control (RBAC)

- **Event Organizer / Admin:** Creates and edits events, schedules/deletes sessions, imports attendees (single, bulk CSV, or from Applications), authorizes staff/co-organizers, views Analytics, and exports post-event reports. Organizers can also toggle into the **Check-In Staff** preview mode from the top header.
- **Check-In Staff:** Connects to shared events via Event ID (`Open Shared Event`), operates the Live Check-In Desk, registers walk-ins, reviews/imports participant applications, and logs breakout session attendance.

---

## Data Model (Cloud Firestore)

All schemas are defined in [`firebase-blueprint.json`](./firebase-blueprint.json) and enforced in [`firestore.rules`](./firestore.rules):

- `/users/{userId}` — Workspace user profile and first-login demo seed sentinel (`seededDemo`).
- `/events/{eventId}` — Event details (`name`, `date`, `startTime`, `endTime`, `venue`, `capacity`, `status`, `ownerId`).
- `/events/{eventId}/sessions/{sessionId}` — Breakout/keynote sessions (`title`, `speaker`, `roomTrack`, `startTime`, `endTime`, `maxSeats`).
- `/events/{eventId}/attendees/{attendeeId}` — Confirmed event roster (`fullName`, `email`, `company`, `ticketType`, `checkInCode`, `registrationStatus`, `checkInTimestamp`, `isWalkIn`, `notes`).
- `/events/{eventId}/sessionAttendance/{attendanceId}` — Immutable session entry logs (`attendeeId`, `sessionId`, `loggedBy`, `loggedTimestamp`).
- `/events/{eventId}/staff/{staffUid}` — Per-event RBAC assignments (`role: 'admin' | 'staff'`).
- `/events/{eventId}/applications/{applicationId}` — Temporary external participant application queue (`Pending`, `Imported`, `Declined`).

On first Google sign-in, SummitDesk automatically seeds the **Tech & AI Summit 2026** sample event with **4 breakout sessions** and **15 attendees** across ticket tiers and check-in statuses.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, `qrcode.react`
- **Backend / Persistence:** Firebase Authentication (Google Sign-In) & Cloud Firestore
- **Security & Testing:** Hardened `firestore.rules`, `@firebase/eslint-plugin-security-rules`, Node `tsx` workflow test suite (`tests/realLife.test.ts`), and `security_spec.md` / `firestore.rules.test.ts`

---

## Getting Started

### 1. Prerequisites
- Node.js 20+ and npm
- A Firebase project with **Google Authentication** and **Cloud Firestore** enabled

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Firebase
Update [`firebase-applet-config.json`](./firebase-applet-config.json) with your Firebase web app configuration (`projectId`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId`) and deploy [`firestore.rules`](./firestore.rules) to your Firestore database:
```bash
firebase deploy --only firestore:rules
```
> **Note:** Review the bootstrapped admin email in [`firestore.rules`](./firestore.rules) (`isBootstrappedAdmin()`) and [`src/hooks/useEventWorkspace.ts`](./src/hooks/useEventWorkspace.ts) before sharing broadly with your own organization.

### 4. Run Locally
```bash
npm run dev
```
The app runs at `http://localhost:3000`.

### 5. Run Verification Suite
```bash
npm run lint        # TypeScript type-checking (tsc --noEmit)
npm run lint:rules  # Firebase security rules ESLint audit
npm test            # Real-life QR, CSV, validation, & email draft tests
npm run build       # Production Vite bundle check
```

---

## Project Structure

```text
├── .github/                  # CI workflow, bug report & PR templates
├── public/                   # Static favicon assets
├── src/
│   ├── components/
│   │   ├── AnalyticsDashboard.tsx
│   │   ├── ApplicationsView.tsx
│   │   ├── BadgePassModal.tsx
│   │   ├── CheckInDesk.tsx
│   │   ├── ErrorBoundary.tsx
│   │   ├── HelpBookView.tsx
│   │   ├── OrganizerSetupModal.tsx
│   │   ├── PostEventExport.tsx
│   │   ├── PublicRegistrationView.tsx
│   │   ├── SessionTracker.tsx
│   │   └── WalkInModal.tsx
│   ├── hooks/
│   │   └── useEventWorkspace.ts
│   ├── services/
│   │   └── firestoreService.ts
│   ├── types/
│   │   └── event.ts
│   ├── utils/
│   │   └── eventHelpers.ts
│   ├── App.tsx
│   ├── firebase.ts
│   ├── index.css
│   └── main.tsx
├── tests/
│   └── realLife.test.ts
├── firebase-blueprint.json
├── firestore.rules
├── firestore.rules.test.ts
├── security_spec.md
└── vite.config.ts
```

---

## License

Licensed under the [Apache License 2.0](./LICENSE).
