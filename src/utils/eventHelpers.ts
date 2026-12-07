import {
  AttendeeRecord,
  EventRecord,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  sanitizeStr,
  SessionRecord,
  TicketType,
} from '../types/event';

/**
 * Extracts a ticket check-in code from either a plain search string
 * or a JSON QR pass payload scanned by a 2D barcode/QR reader.
 */
export function extractSearchQueryOrCode(rawInput: string): {
  normalizedQuery: string;
  extractedCode: string | null;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { normalizedQuery: '', extractedCode: null };
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { code?: unknown };
      if (typeof parsed.code === 'string' && parsed.code.trim().length > 0) {
        const cleanCode = parsed.code.trim().toUpperCase();
        return { normalizedQuery: cleanCode.toLowerCase(), extractedCode: cleanCode };
      }
    } catch {
      // Fall back to regular substring search
    }
  }

  return {
    normalizedQuery: trimmed.toLowerCase(),
    extractedCode: trimmed.length >= 4 ? trimmed.toUpperCase() : null,
  };
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeTicketType(raw: string): TicketType {
  const upper = raw.trim().toUpperCase();
  if (upper === 'VIP') return 'VIP';
  if (upper === 'SPEAKER') return 'Speaker';
  if (upper === 'STAFF') return 'Staff';
  return 'General';
}

export function parseBulkAttendeeCsvLines(bulkText: string): Array<{
  fullName: string;
  email: string;
  company: string;
  ticketType: TicketType;
}> {
  const lines = bulkText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: Array<{
    fullName: string;
    email: string;
    company: string;
    ticketType: TicketType;
  }> = [];

  for (const line of lines) {
    const parts = splitCsvLine(line);
    if (parts.length < 2) continue;
    const [fullName, email, company = '', rawTicket = 'General'] = parts;
    if (fullName.toLowerCase() === 'full name' || email.toLowerCase() === 'email') continue;
    if (!fullName || !FIELD_PATTERNS.email.test(email.toLowerCase())) continue;
    const ticketType = normalizeTicketType(rawTicket);
    rows.push({ fullName, email: email.toLowerCase(), company, ticketType });
  }

  return rows;
}

export function escapeCsvCell(val: string): string {
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(val);
  const guarded = needsFormulaGuard ? `'${val}` : val;
  const safe = guarded.replace(/"/g, '""');
  return `"${safe}"`;
}

export function buildAttendeesCsv(
  attendees: AttendeeRecord[],
  attendeeSessionsMap: Map<string, SessionRecord[]>,
): string {
  const headers = [
    'Full Name',
    'Email',
    'Company',
    'Ticket Type',
    'Check-In Code',
    'Status',
    'Walk-In',
    'Check-In Time',
    'Sessions Attended',
    'Notes',
  ];
  const rows = attendees.map((a) => {
    const joined = (attendeeSessionsMap.get(a.id) || []).map((s) => s.title).join('; ');
    const checkInStr = a.checkInTimestamp ? a.checkInTimestamp.toDate().toISOString() : '';
    return [
      escapeCsvCell(a.fullName),
      escapeCsvCell(a.email),
      escapeCsvCell(a.company),
      escapeCsvCell(a.ticketType),
      escapeCsvCell(a.checkInCode),
      escapeCsvCell(a.registrationStatus),
      escapeCsvCell(a.isWalkIn ? 'Yes' : 'No'),
      escapeCsvCell(checkInStr),
      escapeCsvCell(joined),
      escapeCsvCell(a.notes),
    ].join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}

export function buildFollowUpEmailDraft(
  event: Pick<EventRecord, 'name' | 'date' | 'venue'>,
  attendee: Pick<
    AttendeeRecord,
    'fullName' | 'company' | 'ticketType' | 'checkInCode' | 'registrationStatus'
  >,
  joinedSessions: SessionRecord[],
  allSessions: SessionRecord[],
): { subject: string; body: string } {
  const firstName = attendee.fullName.split(' ')[0] || attendee.fullName;
  const isNoShow =
    attendee.registrationStatus === 'No-Show' || attendee.registrationStatus === 'Registered';

  if (isNoShow) {
    const highlightedSessions = allSessions.slice(0, 3);
    return {
      subject: `Sorry we missed you at ${event.name} — session recordings inside`,
      body: [
        `Hi ${firstName},`,
        '',
        `We missed seeing you at ${event.name} (${event.date}) at ${event.venue}.`,
        '',
        `Even though you couldn't make it in person, we saved the slide decks and full video replays from the sessions you registered for:`,
        ...highlightedSessions.map((s) => `- ${s.title} (${s.speaker})`),
        '',
        `Reply directly to this email if you'd like priority access for our next summit or introductions to any of our speakers.`,
        '',
        `Best regards,`,
        `${event.name} Organizing Team`,
      ].join('\n'),
    };
  }

  const sessionListText =
    joinedSessions.length > 0
      ? joinedSessions.map((s) => `- ${s.title} with ${s.speaker} (${s.roomTrack})`).join('\n')
      : `- Main Stage Keynotes & Networking Sessions`;

  return {
    subject: `Thank you for attending ${event.name} — your session recap & slides`,
    body: [
      `Hi ${firstName},`,
      '',
      `Thank you for joining us at ${event.name} in ${event.venue} with your ${attendee.ticketType} pass (${attendee.checkInCode}).`,
      '',
      `Based on the sessions you attended, here are your tailored slide decks and speaker notes:`,
      sessionListText,
      '',
      `We'd love your quick feedback on the sessions above so we can tailor future tracks to ${attendee.company || 'your team'}.`,
      '',
      `Warm regards,`,
      `${event.name} Organizing Team`,
    ].join('\n'),
  };
}

export function buildPublicRegistrationUrl(origin: string, eventId: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?register=${encodeURIComponent(eventId)}`;
}

export function validateAndNormalizeApplicationInput(input: {
  fullName: string;
  email: string;
  linkedinUrl: string;
  phoneNumber: string;
  referralCode?: string;
}):
  | {
      ok: true;
      data: {
        fullName: string;
        email: string;
        linkedinUrl: string;
        phoneNumber: string;
        referralCode: string;
      };
    }
  | { ok: false; error: string } {
  const cleanName = sanitizeStr(input.fullName, FIELD_LIMITS.fullNameMaxLength);
  const cleanEmail = sanitizeStr(input.email, FIELD_LIMITS.emailMaxLength).toLowerCase();
  let rawLinkedin = input.linkedinUrl.trim();
  const cleanPhone = sanitizeStr(input.phoneNumber, FIELD_LIMITS.phoneMaxLength);
  const cleanReferral = sanitizeStr(input.referralCode || '', FIELD_LIMITS.referralCodeMaxLength);

  if (!cleanName) {
    return { ok: false, error: 'Full name is required.' };
  }
  if (!FIELD_PATTERNS.email.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid Gmail or email address.' };
  }

  if (rawLinkedin && !/^https?:\/\//i.test(rawLinkedin)) {
    rawLinkedin = `https://${rawLinkedin}`;
  }

  let parsedLinkedin: URL | null = null;
  try {
    parsedLinkedin = new URL(rawLinkedin);
  } catch {
    parsedLinkedin = null;
  }

  const host = parsedLinkedin?.hostname.toLowerCase() ?? '';
  const isLinkedinDomain =
    host === 'linkedin.com' || host.endsWith('.linkedin.com') || host === 'lnkd.in';
  const hasProfilePath = (parsedLinkedin?.pathname ?? '').replace(/\//g, '').length >= 2;

  if (
    !parsedLinkedin ||
    (parsedLinkedin.protocol !== 'https:' && parsedLinkedin.protocol !== 'http:') ||
    !isLinkedinDomain ||
    !hasProfilePath
  ) {
    return {
      ok: false,
      error: 'Please enter a valid LinkedIn profile URL (e.g. https://linkedin.com/in/yourname).',
    };
  }

  const cleanLinkedin = sanitizeStr(parsedLinkedin.toString(), FIELD_LIMITS.linkedinMaxLength);
  if (cleanLinkedin.length < 5) {
    return {
      ok: false,
      error: 'Please enter a valid LinkedIn profile URL (e.g. https://linkedin.com/in/yourname).',
    };
  }

  const digitCount = cleanPhone.replace(/\D/g, '').length;
  const phoneCharsOk = /^[+\d()\s.-]+$/.test(cleanPhone);
  if (cleanPhone.length < 5 || !phoneCharsOk || digitCount < 7 || digitCount > 20) {
    return {
      ok: false,
      error: 'Please enter a valid phone number with at least 7 digits.',
    };
  }

  return {
    ok: true,
    data: {
      fullName: cleanName,
      email: cleanEmail,
      linkedinUrl: cleanLinkedin,
      phoneNumber: cleanPhone,
      referralCode: cleanReferral,
    },
  };
}

export function getSafeExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function extractReadableErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: unknown };
    if (typeof parsed?.error === 'string' && parsed.error.trim().length > 0) {
      return parsed.error;
    }
  } catch {
    // Plain error string
  }
  return err.message || fallback;
}

export async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}
