// Security Rule Verification Suite for SummitDesk (Phase 0 Reference)
// Documents the 12 adversarial payloads that must resolve to PERMISSION_DENIED under firestore.rules.

export interface DirtyDozenCase {
  id: string;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email: string;
    email_verified: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Identity Spoofing on Event Creation',
    operation: 'create',
    path: 'events/evt-spoof',
    auth: { uid: 'attacker_uid', email: 'attacker@example.com', email_verified: true },
    payload: {
      name: 'Spoofed Summit',
      date: '2026-12-10',
      startTime: '09:00',
      endTime: '17:00',
      venue: 'Hall A',
      capacity: 100,
      status: 'Upcoming',
      ownerId: 'victim_uid',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidEventCreate requires incoming().ownerId == request.auth.uid',
  },
  {
    id: 'DD-02',
    name: 'Shadow Field Injection on Attendee Creation',
    operation: 'create',
    path: 'events/evt-1/attendees/att-shadow',
    auth: { uid: 'owner_uid', email: 'owner@example.com', email_verified: true },
    payload: {
      eventId: 'evt-1',
      fullName: 'Shadow Guest',
      email: 'guest@example.com',
      company: 'Acme',
      ticketType: 'General',
      checkInCode: 'TAS26-9999',
      registrationStatus: 'Registered',
      checkInTimestamp: null,
      isWalkIn: false,
      notes: '',
      isAdmin: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidAttendee enforces data.keys().hasOnly(...) without shadow fields',
  },
  {
    id: 'DD-03',
    name: 'Unverified Email Spoof Attack',
    operation: 'create',
    path: 'events/evt-1',
    auth: { uid: 'spoof_uid', email: 'mobeenahmadmehr@gmail.com', email_verified: false },
    payload: {
      name: 'Unverified Admin Event',
      ownerId: 'spoof_uid',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerified() mandates request.auth.token.email_verified == true',
  },
  {
    id: 'DD-04',
    name: 'Cross-Tenant PII List Query',
    operation: 'list',
    path: 'events/evt-other/attendees',
    auth: { uid: 'stranger_uid', email: 'stranger@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'attendees allow read requires isEventStaffOrOwner(eventId) or isBootstrappedAdmin()',
  },
  {
    id: 'DD-05',
    name: 'Document ID Poisoning (Oversized ID)',
    operation: 'create',
    path: `events/evt-1/attendees/${'A'.repeat(256)}`,
    auth: { uid: 'owner_uid', email: 'owner@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(attendeeId) enforces size <= 128 and regex ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 'DD-06',
    name: 'Orphaned Session Creation Without Parent Event',
    operation: 'create',
    path: 'events/missing-event/sessions/sess-1',
    auth: { uid: 'owner_uid', email: 'owner@example.com', email_verified: true },
    payload: {
      eventId: 'missing-event',
      title: 'Orphan Keynote',
      speaker: 'Dr. Test',
      roomTrack: 'Main',
      startTime: '09:00',
      endTime: '10:00',
      maxSeats: 100,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'Master Gate checks exists(/databases/$(database)/documents/events/$(eventId))',
  },
  {
    id: 'DD-07',
    name: 'Orphaned SessionAttendance Without Real Attendee or Session',
    operation: 'create',
    path: 'events/evt-1/sessionAttendance/fake-att__fake-sess',
    auth: { uid: 'owner_uid', email: 'owner@example.com', email_verified: true },
    payload: {
      eventId: 'evt-1',
      attendeeId: 'fake-att',
      sessionId: 'fake-sess',
      loggedBy: 'owner_uid',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'sessionAttendance allow create verifies exists() for both attendeeId and sessionId',
  },
  {
    id: 'DD-08',
    name: 'Staff Privilege Escalation on Staff Roster',
    operation: 'update',
    path: 'events/evt-1/staff/staff_uid',
    auth: { uid: 'staff_uid', email: 'staff@example.com', email_verified: true },
    payload: { role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'staff allow write restricted strictly to isEventAdmin(eventId)',
  },
  {
    id: 'DD-09',
    name: 'Staff Tier-2 Update Gap (Changing Ticket Type to VIP)',
    operation: 'update',
    path: 'events/evt-1/attendees/att-1',
    auth: { uid: 'staff_uid', email: 'staff@example.com', email_verified: true },
    payload: {
      ticketType: 'VIP',
      registrationStatus: 'Checked-In',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'Staff attendee update branch restricts affectedKeys().hasOnly(["registrationStatus", "checkInTimestamp", "notes", "updatedAt"])',
  },
  {
    id: 'DD-10',
    name: 'Value Poisoning with Oversized Notes String',
    operation: 'update',
    path: 'events/evt-1/attendees/att-1',
    auth: { uid: 'owner_uid', email: 'owner@example.com', email_verified: true },
    payload: {
      notes: 'X'.repeat(5000),
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidAttendee enforces data.notes.size() <= 500 on every update',
  },
  {
    id: 'DD-11',
    name: 'Temporal Forgery with Backdated Timestamp',
    operation: 'create',
    path: 'events/evt-1/attendees/att-backdate',
    auth: { uid: 'owner_uid', email: 'owner@example.com', email_verified: true },
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 'DD-12',
    name: 'Terminal State Bypass on Completed Event',
    operation: 'update',
    path: 'events/evt-completed/attendees/att-1',
    auth: { uid: 'staff_uid', email: 'staff@example.com', email_verified: true },
    payload: {
      registrationStatus: 'Checked-In',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'Staff mutations require parent event status != "Completed"',
  },
];
