import assert from 'node:assert/strict';
import {
  buildAttendeesCsv,
  buildFollowUpEmailDraft,
  buildPublicRegistrationUrl,
  escapeCsvCell,
  extractReadableErrorMessage,
  extractSearchQueryOrCode,
  getSafeExternalUrl,
  parseBulkAttendeeCsvLines,
  validateAndNormalizeApplicationInput,
} from '../src/utils/eventHelpers';
import {
  AttendeeRecord,
  FIELD_PATTERNS,
  generateCheckInCode,
  SessionRecord,
} from '../src/types/event';

// 1. Hardware QR scanner JSON payload parsing
const qrPayload = JSON.stringify({
  code: 'TAS26-GEN11',
  eventId: 'evt_summit26',
  attendeeId: 'att_11',
});
const parsedQr = extractSearchQueryOrCode(qrPayload);
assert.equal(parsedQr.extractedCode, 'TAS26-GEN11');
assert.equal(parsedQr.normalizedQuery, 'tas26-gen11');

const plainCode = extractSearchQueryOrCode('  wlk26-99ab  ');
assert.equal(plainCode.extractedCode, 'WLK26-99AB');
assert.equal(plainCode.normalizedQuery, 'wlk26-99ab');

const nameSearch = extractSearchQueryOrCode('Maya');
assert.equal(nameSearch.normalizedQuery, 'maya');

// 2. Bulk CSV paste parsing (quoted fields & case-insensitive ticket tiers)
const bulkCsv = [
  'Full Name, Email, Company, TicketType',
  'Ada Lovelace, ada@analytical.org, "Analytical, LLC", vip',
  'Alan Turing, alan@bletchley.uk, Bletchley Lab, Speaker',
  'Grace Hopper, grace@navy.mil, US Navy, UnknownTier',
  'MalformedLineWithoutEmail',
  'Missing Email, not-an-email, Acme, General',
].join('\n');
const parsedBulk = parseBulkAttendeeCsvLines(bulkCsv);
assert.equal(parsedBulk.length, 3);
assert.equal(parsedBulk[0].company, 'Analytical, LLC');
assert.equal(parsedBulk[0].ticketType, 'VIP');
assert.equal(parsedBulk[1].ticketType, 'Speaker');
assert.equal(parsedBulk[2].ticketType, 'General');

// 3. CSV Export escaping, formula injection protection, & session concatenation
const mockSession: SessionRecord = {
  id: 'sess_1',
  eventId: 'evt_1',
  title: 'Production Agentic Systems',
  speaker: 'Dr. Maya Lin',
  roomTrack: 'Main Stage',
  startTime: '09:30',
  endTime: '10:30',
  maxSeats: 180,
};

const mockCheckedIn: AttendeeRecord = {
  id: 'att_1',
  eventId: 'evt_1',
  fullName: 'Claire Sterling',
  email: 'c.sterling@northstarvc.com',
  company: 'Northstar, LLC',
  ticketType: 'VIP',
  checkInCode: 'TAS26-VIP02',
  registrationStatus: 'Checked-In',
  checkInTimestamp: null,
  isWalkIn: false,
  notes: 'Said "front row" please',
};

const sessionMap = new Map<string, SessionRecord[]>([['att_1', [mockSession]]]);
const csvOut = buildAttendeesCsv([mockCheckedIn], sessionMap);
assert.ok(csvOut.includes('"Northstar, LLC"'));
assert.ok(csvOut.includes('"Said ""front row"" please"'));
assert.ok(csvOut.includes('"Production Agentic Systems"'));
assert.equal(escapeCsvCell('=CMD|calc'), '"\'=CMD|calc"');

// 4. Follow-Up Email Template Generator (Checked-In vs No-Show)
const checkedInEmail = buildFollowUpEmailDraft(
  { name: 'Tech & AI Summit 2026', date: '2026-12-07', venue: 'Moscone West' },
  mockCheckedIn,
  [mockSession],
  [mockSession],
);
assert.ok(checkedInEmail.subject.includes('Thank you for attending Tech & AI Summit 2026'));
assert.ok(checkedInEmail.body.includes('Production Agentic Systems with Dr. Maya Lin'));

const noShowAttendee: AttendeeRecord = {
  ...mockCheckedIn,
  id: 'att_2',
  fullName: 'Amara Okafor',
  registrationStatus: 'No-Show',
};
const noShowEmail = buildFollowUpEmailDraft(
  { name: 'Tech & AI Summit 2026', date: '2026-12-07', venue: 'Moscone West' },
  noShowAttendee,
  [],
  [mockSession],
);
assert.ok(noShowEmail.subject.includes('Sorry we missed you'));
assert.ok(noShowEmail.body.includes('Production Agentic Systems (Dr. Maya Lin)'));

// 5. Generated check-in code format matches Firestore rule regex
for (let i = 0; i < 20; i += 1) {
  const code = generateCheckInCode('WLK26');
  assert.ok(FIELD_PATTERNS.ticketCode.test(code), `Invalid code: ${code}`);
}

// 6. Shareable public registration URL generation
const regUrl = buildPublicRegistrationUrl('https://summitdesk.example.com/', 'evt_summit26');
assert.equal(regUrl, 'https://summitdesk.example.com/?register=evt_summit26');

// 7. Public participant application validation (Name, Gmail/Email, LinkedIn, Phone, optional Referral)
const validApp = validateAndNormalizeApplicationInput({
  fullName: '  Jordan Lee ',
  email: 'Jordan.Lee@gmail.com',
  linkedinUrl: 'linkedin.com/in/jordanlee',
  phoneNumber: '+1 (415) 555-0199',
  referralCode: 'ALUMNI26',
});
assert.equal(validApp.ok, true);
if (validApp.ok) {
  assert.equal(validApp.data.email, 'jordan.lee@gmail.com');
  assert.equal(validApp.data.linkedinUrl, 'https://linkedin.com/in/jordanlee');
  assert.equal(validApp.data.referralCode, 'ALUMNI26');
}

const badLinkedin = validateAndNormalizeApplicationInput({
  fullName: 'Jordan Lee',
  email: 'jordan@gmail.com',
  linkedinUrl: 'https://linkedin.com/',
  phoneNumber: '+1 415 555 0199',
});
assert.equal(badLinkedin.ok, false);

const spoofLinkedin = validateAndNormalizeApplicationInput({
  fullName: 'Jordan Lee',
  email: 'jordan@gmail.com',
  linkedinUrl: 'https://evil-linkedin.example.com/in/foo',
  phoneNumber: '+1 415 555 0199',
});
assert.equal(spoofLinkedin.ok, false);

const badPhone = validateAndNormalizeApplicationInput({
  fullName: 'Jordan Lee',
  email: 'jordan@gmail.com',
  linkedinUrl: 'https://www.linkedin.com/in/jordanlee',
  phoneNumber: '12345',
});
assert.equal(badPhone.ok, false);

// 8. Safe external URL & readable Firestore error parsing
assert.equal(getSafeExternalUrl('javascript:alert(1)'), null);
assert.equal(getSafeExternalUrl('https://linkedin.com/in/jordan'), 'https://linkedin.com/in/jordan');
assert.equal(
  extractReadableErrorMessage(
    new Error(JSON.stringify({ error: 'Missing or insufficient permissions.', path: 'events/x' })),
    'Fallback',
  ),
  'Missing or insufficient permissions.',
);

console.log('All real-life workflow assertions passed.');
