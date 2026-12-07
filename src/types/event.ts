import { Timestamp } from 'firebase/firestore';

export type EventStatus = 'Upcoming' | 'Live' | 'Completed';
export type TicketType = 'VIP' | 'General' | 'Speaker' | 'Staff';
export type RegistrationStatus = 'Registered' | 'Checked-In' | 'Cancelled' | 'No-Show';
export type StaffRole = 'admin' | 'staff';
export type ApplicationStatus = 'Pending' | 'Imported' | 'Declined';

// Synchronized verbatim with firebase-blueprint.json and firestore.rules
export const FIELD_LIMITS = {
  idMaxLength: 128,
  eventNameMaxLength: 120,
  venueMaxLength: 160,
  sessionTitleMaxLength: 140,
  speakerMaxLength: 100,
  roomTrackMaxLength: 80,
  fullNameMaxLength: 120,
  emailMaxLength: 160,
  companyMaxLength: 120,
  checkInCodeMinLength: 4,
  checkInCodeMaxLength: 32,
  notesMaxLength: 500,
  linkedinMaxLength: 240,
  phoneMaxLength: 40,
  referralCodeMaxLength: 40,
  eventCapacityMax: 100000,
  sessionMaxSeatsMax: 50000,
} as const;

export const FIELD_PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  time: /^\d{2}:\d{2}$/,
  email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  ticketCode: /^[A-Z0-9-]+$/,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  seededDemo: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EventRecord {
  id: string;
  name: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  capacity: number;
  status: EventStatus;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SessionRecord {
  id: string;
  eventId: string;
  title: string;
  speaker: string;
  roomTrack: string;
  startTime: string;
  endTime: string;
  maxSeats: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendeeRecord {
  id: string;
  eventId: string;
  fullName: string;
  email: string;
  company: string;
  ticketType: TicketType;
  checkInCode: string;
  registrationStatus: RegistrationStatus;
  checkInTimestamp: Timestamp | null;
  isWalkIn: boolean;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SessionAttendanceRecord {
  id: string;
  eventId: string;
  attendeeId: string;
  sessionId: string;
  loggedBy: string;
  loggedTimestamp?: Timestamp;
}

export interface StaffMemberRecord {
  id: string;
  eventId: string;
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole;
  createdAt?: Timestamp;
}

export interface EventApplicationRecord {
  id: string;
  eventId: string;
  fullName: string;
  email: string;
  linkedinUrl: string;
  phoneNumber: string;
  referralCode: string;
  applicationStatus: ApplicationStatus;
  importedAttendeeId: string | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function sanitizeStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function generateCheckInCode(prefix = 'TAS26'): string {
  const cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'EVT';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${cleanPrefix}-${suffix}`;
}

export function generateDocId(prefix: string): string {
  const clean = prefix.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16) || 'doc';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${clean}_${Date.now().toString(36)}_${rand}`;
}
