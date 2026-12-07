import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ApplicationStatus,
  AttendeeRecord,
  EventApplicationRecord,
  EventRecord,
  EventStatus,
  FIELD_LIMITS,
  FIELD_PATTERNS,
  generateCheckInCode,
  generateDocId,
  RegistrationStatus,
  sanitizeStr,
  SessionRecord,
  StaffMemberRecord,
  StaffRole,
  TicketType,
} from '../types/event';
import { validateAndNormalizeApplicationInput } from '../utils/eventHelpers';

function buildSeedTimestamp(dateStr: string, timeStr: string): Timestamp {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);
  const dt = new Date(year, month - 1, day, hour, minute, 0, 0);
  return Timestamp.fromDate(dt);
}

export async function ensureUserProfileAndSeedDemo(user: User): Promise<string | null> {
  const userPath = `users/${user.uid}`;
  let alreadySeeded = false;

  try {
    const userSnap = await getDoc(doc(db, 'users', user.uid));
    if (userSnap.exists()) {
      alreadySeeded = Boolean(userSnap.data()?.seededDemo);
      if (alreadySeeded) {
        return null;
      }
    } else {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: sanitizeStr(user.email || `${user.uid}@example.com`, FIELD_LIMITS.emailMaxLength),
        displayName: sanitizeStr(user.displayName || 'Event Organizer', FIELD_LIMITS.fullNameMaxLength),
        seededDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // Check if user already owns an event before seeding
  try {
    const existingEvents = await getDocs(
      query(collection(db, 'events'), where('ownerId', '==', user.uid), limit(1)),
    );
    if (!existingEvents.empty) {
      await updateDoc(doc(db, 'users', user.uid), {
        seededDemo: true,
        updatedAt: serverTimestamp(),
      });
      return existingEvents.docs[0].id;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'events');
  }

  return seedSummit2026Event(user);
}

export async function seedSummit2026Event(user: User): Promise<string> {
  const eventId = generateDocId('evt_summit26');
  const eventDate = '2026-12-07';

  // Commit 1: Create parent Event + mark user sentinel seededDemo: true
  try {
    const batch1 = writeBatch(db);
    batch1.set(doc(db, 'events', eventId), {
      name: 'Tech & AI Summit 2026',
      date: eventDate,
      startTime: '08:30',
      endTime: '17:30',
      venue: 'Moscone West, Hall 2 · San Francisco',
      capacity: 450,
      status: 'Live' as EventStatus,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch1.update(doc(db, 'users', user.uid), {
      seededDemo: true,
      updatedAt: serverTimestamp(),
    });
    await batch1.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}`);
  }

  // Commit 2: Create 4 Breakout Sessions and 15 Sample Attendees
  const sessionsData = [
    {
      id: `${eventId}_sess_1`,
      title: 'Production Agentic Systems at Enterprise Scale',
      speaker: 'Dr. Maya Lin',
      roomTrack: 'Main Stage · Track A',
      startTime: '09:30',
      endTime: '10:30',
      maxSeats: 180,
    },
    {
      id: `${eventId}_sess_2`,
      title: 'Low-Latency Inference & Edge Quantization',
      speaker: 'Marcus Vance',
      roomTrack: 'Room 204 · Systems',
      startTime: '10:45',
      endTime: '11:45',
      maxSeats: 12,
    },
    {
      id: `${eventId}_sess_3`,
      title: 'Design Systems for High-Density AI Tools',
      speaker: 'Elena Rostova',
      roomTrack: 'Studio B · Product',
      startTime: '13:15',
      endTime: '14:15',
      maxSeats: 45,
    },
    {
      id: `${eventId}_sess_4`,
      title: 'Zero-Trust Security & Evaluation Benchmarks',
      speaker: 'Devon Patel',
      roomTrack: 'Room 208 · Security',
      startTime: '14:30',
      endTime: '15:30',
      maxSeats: 60,
    },
  ];

  const sampleAttendees: Array<{
    id: string;
    fullName: string;
    email: string;
    company: string;
    ticketType: TicketType;
    checkInCode: string;
    registrationStatus: RegistrationStatus;
    checkInTime: string | null;
    isWalkIn: boolean;
    notes: string;
  }> = [
    {
      id: `${eventId}_att_01`,
      fullName: 'Dr. Maya Lin',
      email: 'maya.lin@anthropic-labs.io',
      company: 'Horizon AI Research',
      ticketType: 'Speaker',
      checkInCode: 'TAS26-SPK01',
      registrationStatus: 'Checked-In',
      checkInTime: '08:35',
      isWalkIn: false,
      notes: 'Keynote microphone check completed at 08:40.',
    },
    {
      id: `${eventId}_att_02`,
      fullName: 'Claire Sterling',
      email: 'c.sterling@northstarvc.com',
      company: 'Northstar Ventures',
      ticketType: 'VIP',
      checkInCode: 'TAS26-VIP02',
      registrationStatus: 'Checked-In',
      checkInTime: '08:48',
      isWalkIn: false,
      notes: 'Reserved front-row VIP seating.',
    },
    {
      id: `${eventId}_att_03`,
      fullName: 'Marcus Vance',
      email: 'marcus@siliconedge.dev',
      company: 'SiliconEdge Compute',
      ticketType: 'Speaker',
      checkInCode: 'TAS26-SPK03',
      registrationStatus: 'Checked-In',
      checkInTime: '09:05',
      isWalkIn: false,
      notes: 'HDMI adapter provided at Room 204.',
    },
    {
      id: `${eventId}_att_04`,
      fullName: 'Tariq Al-Mansoor',
      email: 'tariq@cloudweave.ai',
      company: 'CloudWeave Systems',
      ticketType: 'VIP',
      checkInCode: 'TAS26-VIP04',
      registrationStatus: 'Checked-In',
      checkInTime: '09:12',
      isWalkIn: false,
      notes: '',
    },
    {
      id: `${eventId}_att_05`,
      fullName: 'Hannah Brooks',
      email: 'hannah.brooks@finpulse.co',
      company: 'FinPulse Technologies',
      ticketType: 'General',
      checkInCode: 'TAS26-GEN05',
      registrationStatus: 'Checked-In',
      checkInTime: '09:24',
      isWalkIn: false,
      notes: '',
    },
    {
      id: `${eventId}_att_06`,
      fullName: 'Kenji Takahashi',
      email: 'kenji@kuroda-robotics.jp',
      company: 'Kuroda Robotics',
      ticketType: 'General',
      checkInCode: 'TAS26-GEN06',
      registrationStatus: 'Checked-In',
      checkInTime: '09:38',
      isWalkIn: false,
      notes: 'Requested vegetarian lunch voucher.',
    },
    {
      id: `${eventId}_att_07`,
      fullName: 'Elena Rostova',
      email: 'elena@forma-studio.design',
      company: 'Forma Design Lab',
      ticketType: 'Speaker',
      checkInCode: 'TAS26-SPK07',
      registrationStatus: 'Checked-In',
      checkInTime: '09:45',
      isWalkIn: false,
      notes: '',
    },
    {
      id: `${eventId}_att_08`,
      fullName: 'Jordan Mercer',
      email: 'jmercer@vertexops.io',
      company: 'VertexOps',
      ticketType: 'Staff',
      checkInCode: 'TAS26-STF08',
      registrationStatus: 'Checked-In',
      checkInTime: '08:15',
      isWalkIn: false,
      notes: 'AV & registration lead at North Entrance.',
    },
    {
      id: `${eventId}_att_09`,
      fullName: 'Priya Nair',
      email: 'priya.nair@datastream.org',
      company: 'DataStream Analytics',
      ticketType: 'General',
      checkInCode: 'TAS26-GEN09',
      registrationStatus: 'Checked-In',
      checkInTime: '10:08',
      isWalkIn: true,
      notes: 'Walk-in registration processed at Desk B.',
    },
    {
      id: `${eventId}_att_10`,
      fullName: 'Lucas Meyer',
      email: 'lucas.meyer@berlinmesh.de',
      company: 'BerlinMesh GmbH',
      ticketType: 'VIP',
      checkInCode: 'TAS26-VIP10',
      registrationStatus: 'Checked-In',
      checkInTime: '10:22',
      isWalkIn: true,
      notes: 'Walk-in partner pass approved by organizer.',
    },
    {
      id: `${eventId}_att_11`,
      fullName: 'Sofia Alvarez',
      email: 'sofia@luminahealth.com',
      company: 'Lumina Health AI',
      ticketType: 'General',
      checkInCode: 'TAS26-GEN11',
      registrationStatus: 'Registered',
      checkInTime: null,
      isWalkIn: false,
      notes: 'Arriving for afternoon security track.',
    },
    {
      id: `${eventId}_att_12`,
      fullName: 'Noah Goldstein',
      email: 'noah@quantledger.io',
      company: 'QuantLedger',
      ticketType: 'VIP',
      checkInCode: 'TAS26-VIP12',
      registrationStatus: 'Registered',
      checkInTime: null,
      isWalkIn: false,
      notes: '',
    },
    {
      id: `${eventId}_att_13`,
      fullName: 'Amara Okafor',
      email: 'amara@nexuscloud.africa',
      company: 'NexusCloud',
      ticketType: 'General',
      checkInCode: 'TAS26-GEN13',
      registrationStatus: 'No-Show',
      checkInTime: null,
      isWalkIn: false,
      notes: 'Flight delayed from Lagos; send recording link.',
    },
    {
      id: `${eventId}_att_14`,
      fullName: 'Liam OConnor',
      email: 'liam@emeraldcompute.ie',
      company: 'Emerald Compute',
      ticketType: 'General',
      checkInCode: 'TAS26-GEN14',
      registrationStatus: 'No-Show',
      checkInTime: null,
      isWalkIn: false,
      notes: '',
    },
    {
      id: `${eventId}_att_15`,
      fullName: 'Chloe Dubois',
      email: 'chloe.dubois@atelier-ml.fr',
      company: 'Atelier ML',
      ticketType: 'General',
      checkInCode: 'TAS26-GEN15',
      registrationStatus: 'Cancelled',
      checkInTime: null,
      isWalkIn: false,
      notes: 'Transferred ticket to colleague.',
    },
  ];

  try {
    const batch2 = writeBatch(db);
    for (const s of sessionsData) {
      batch2.set(doc(db, 'events', eventId, 'sessions', s.id), {
        eventId,
        title: s.title,
        speaker: s.speaker,
        roomTrack: s.roomTrack,
        startTime: s.startTime,
        endTime: s.endTime,
        maxSeats: s.maxSeats,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const a of sampleAttendees) {
      batch2.set(doc(db, 'events', eventId, 'attendees', a.id), {
        eventId,
        fullName: a.fullName,
        email: a.email,
        company: a.company,
        ticketType: a.ticketType,
        checkInCode: a.checkInCode,
        registrationStatus: a.registrationStatus,
        checkInTimestamp: a.checkInTime ? buildSeedTimestamp(eventDate, a.checkInTime) : null,
        isWalkIn: a.isWalkIn,
        notes: a.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/attendees`);
  }

  // Commit 3: Seed realistic SessionAttendance records (attendees & sessions now exist!)
  const attendancePairs: Array<[string, string]> = [
    [`${eventId}_att_01`, `${eventId}_sess_1`],
    [`${eventId}_att_02`, `${eventId}_sess_1`],
    [`${eventId}_att_04`, `${eventId}_sess_1`],
    [`${eventId}_att_05`, `${eventId}_sess_1`],
    [`${eventId}_att_06`, `${eventId}_sess_1`],
    [`${eventId}_att_03`, `${eventId}_sess_2`],
    [`${eventId}_att_02`, `${eventId}_sess_2`],
    [`${eventId}_att_04`, `${eventId}_sess_2`],
    [`${eventId}_att_05`, `${eventId}_sess_2`],
    [`${eventId}_att_06`, `${eventId}_sess_2`],
    [`${eventId}_att_08`, `${eventId}_sess_2`],
    [`${eventId}_att_09`, `${eventId}_sess_2`],
    [`${eventId}_att_10`, `${eventId}_sess_2`],
    [`${eventId}_att_07`, `${eventId}_sess_3`],
    [`${eventId}_att_05`, `${eventId}_sess_3`],
    [`${eventId}_att_09`, `${eventId}_sess_3`],
    [`${eventId}_att_04`, `${eventId}_sess_4`],
    [`${eventId}_att_10`, `${eventId}_sess_4`],
  ];

  try {
    const batch3 = writeBatch(db);
    for (const [attendeeId, sessionId] of attendancePairs) {
      const attendanceId = `${attendeeId}__${sessionId}`;
      batch3.set(doc(db, 'events', eventId, 'sessionAttendance', attendanceId), {
        eventId,
        attendeeId,
        sessionId,
        loggedBy: user.uid,
        loggedTimestamp: serverTimestamp(),
      });
    }
    await batch3.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `events/${eventId}/sessionAttendance`);
  }

  return eventId;
}

export async function createEvent(
  ownerId: string,
  input: {
    name: string;
    date: string;
    startTime: string;
    endTime: string;
    venue: string;
    capacity: number;
    status: EventStatus;
  },
): Promise<string> {
  const eventId = generateDocId('evt');
  const path = `events/${eventId}`;
  try {
    await setDoc(doc(db, 'events', eventId), {
      name: sanitizeStr(input.name, FIELD_LIMITS.eventNameMaxLength),
      date: FIELD_PATTERNS.date.test(input.date) ? input.date : '2026-12-07',
      startTime: FIELD_PATTERNS.time.test(input.startTime) ? input.startTime : '09:00',
      endTime: FIELD_PATTERNS.time.test(input.endTime) ? input.endTime : '17:00',
      venue: sanitizeStr(input.venue, FIELD_LIMITS.venueMaxLength),
      capacity: Math.max(1, Math.min(FIELD_LIMITS.eventCapacityMax, Math.round(input.capacity))),
      status: input.status,
      ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return eventId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEvent(
  eventId: string,
  input: Partial<Pick<EventRecord, 'name' | 'date' | 'startTime' | 'endTime' | 'venue' | 'capacity' | 'status'>>,
): Promise<void> {
  const path = `events/${eventId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (input.name !== undefined) payload.name = sanitizeStr(input.name, FIELD_LIMITS.eventNameMaxLength);
  if (input.date !== undefined && FIELD_PATTERNS.date.test(input.date)) payload.date = input.date;
  if (input.startTime !== undefined && FIELD_PATTERNS.time.test(input.startTime)) payload.startTime = input.startTime;
  if (input.endTime !== undefined && FIELD_PATTERNS.time.test(input.endTime)) payload.endTime = input.endTime;
  if (input.venue !== undefined) payload.venue = sanitizeStr(input.venue, FIELD_LIMITS.venueMaxLength);
  if (input.capacity !== undefined) {
    payload.capacity = Math.max(1, Math.min(FIELD_LIMITS.eventCapacityMax, Math.round(input.capacity)));
  }
  if (input.status !== undefined) payload.status = input.status;

  try {
    await updateDoc(doc(db, 'events', eventId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSession(
  eventId: string,
  input: {
    title: string;
    speaker: string;
    roomTrack: string;
    startTime: string;
    endTime: string;
    maxSeats: number;
  },
): Promise<string> {
  const sessionId = generateDocId('sess');
  const path = `events/${eventId}/sessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'events', eventId, 'sessions', sessionId), {
      eventId,
      title: sanitizeStr(input.title, FIELD_LIMITS.sessionTitleMaxLength),
      speaker: sanitizeStr(input.speaker, FIELD_LIMITS.speakerMaxLength),
      roomTrack: sanitizeStr(input.roomTrack, FIELD_LIMITS.roomTrackMaxLength),
      startTime: FIELD_PATTERNS.time.test(input.startTime) ? input.startTime : '10:00',
      endTime: FIELD_PATTERNS.time.test(input.endTime) ? input.endTime : '11:00',
      maxSeats: Math.max(1, Math.min(FIELD_LIMITS.sessionMaxSeatsMax, Math.round(input.maxSeats))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSession(eventId: string, sessionId: string): Promise<void> {
  const path = `events/${eventId}/sessions/${sessionId}`;
  try {
    const attendanceSnap = await getDocs(
      query(collection(db, 'events', eventId, 'sessionAttendance'), where('eventId', '==', eventId)),
    );
    const matchingDocs = attendanceSnap.docs.filter((d) => d.data()?.sessionId === sessionId);

    for (let i = 0; i < matchingDocs.length; i += 450) {
      const batch = writeBatch(db);
      const chunk = matchingDocs.slice(i, i + 450);
      for (const attDoc of chunk) {
        batch.delete(attDoc.ref);
      }
      if (i + 450 >= matchingDocs.length) {
        batch.delete(doc(db, 'events', eventId, 'sessions', sessionId));
      }
      await batch.commit();
    }

    if (matchingDocs.length === 0) {
      await deleteDoc(doc(db, 'events', eventId, 'sessions', sessionId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createAttendee(
  eventId: string,
  input: {
    fullName: string;
    email: string;
    company: string;
    ticketType: TicketType;
    registrationStatus: RegistrationStatus;
    isWalkIn: boolean;
    notes: string;
    codePrefix?: string;
  },
): Promise<AttendeeRecord> {
  const attendeeId = generateDocId('att');
  const path = `events/${eventId}/attendees/${attendeeId}`;
  const checkInCode = generateCheckInCode(input.codePrefix || 'TAS26');
  const isCheckedIn = input.registrationStatus === 'Checked-In';
  const payload = {
    eventId,
    fullName: sanitizeStr(input.fullName, FIELD_LIMITS.fullNameMaxLength),
    email: sanitizeStr(input.email, FIELD_LIMITS.emailMaxLength).toLowerCase(),
    company: sanitizeStr(input.company || '', FIELD_LIMITS.companyMaxLength),
    ticketType: input.ticketType,
    checkInCode,
    registrationStatus: input.registrationStatus,
    checkInTimestamp: isCheckedIn ? serverTimestamp() : null,
    isWalkIn: input.isWalkIn,
    notes: sanitizeStr(input.notes || '', FIELD_LIMITS.notesMaxLength),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'events', eventId, 'attendees', attendeeId), payload);
    return {
      id: attendeeId,
      eventId,
      fullName: payload.fullName,
      email: payload.email,
      company: payload.company,
      ticketType: payload.ticketType,
      checkInCode,
      registrationStatus: payload.registrationStatus,
      checkInTimestamp: isCheckedIn ? Timestamp.now() : null,
      isWalkIn: payload.isWalkIn,
      notes: payload.notes,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitEventApplication(
  eventId: string,
  input: {
    fullName: string;
    email: string;
    linkedinUrl: string;
    phoneNumber: string;
    referralCode: string;
  },
): Promise<EventApplicationRecord> {
  const cleanEventId = eventId.trim();
  if (!FIELD_PATTERNS.id.test(cleanEventId)) {
    throw new Error('Invalid event link.');
  }

  const validation = validateAndNormalizeApplicationInput(input);
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  const {
    fullName: cleanName,
    email: cleanEmail,
    linkedinUrl: cleanLinkedin,
    phoneNumber: cleanPhone,
    referralCode: cleanReferral,
  } = validation.data;

  const applicationId = generateDocId('app');
  const path = `events/${cleanEventId}/applications/${applicationId}`;
  const payload = {
    eventId: cleanEventId,
    fullName: cleanName,
    email: cleanEmail,
    linkedinUrl: cleanLinkedin,
    phoneNumber: cleanPhone,
    referralCode: cleanReferral,
    applicationStatus: 'Pending' as ApplicationStatus,
    importedAttendeeId: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'events', cleanEventId, 'applications', applicationId), payload);
    return {
      id: applicationId,
      eventId: cleanEventId,
      fullName: cleanName,
      email: cleanEmail,
      linkedinUrl: cleanLinkedin,
      phoneNumber: cleanPhone,
      referralCode: cleanReferral,
      applicationStatus: 'Pending',
      importedAttendeeId: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function importSelectedApplications(
  eventId: string,
  applications: EventApplicationRecord[],
): Promise<number> {
  const pendingApps = applications.filter((a) => a.applicationStatus !== 'Imported');
  if (pendingApps.length === 0) return 0;

  const path = `events/${eventId}/applications`;
  try {
    let importedCount = 0;
    for (let i = 0; i < pendingApps.length; i += 200) {
      const chunk = pendingApps.slice(i, i + 200);
      const batch = writeBatch(db);
      for (const app of chunk) {
        const attendeeId = generateDocId('att');
        const noteParts = [
          `Phone: ${app.phoneNumber}`,
          `LinkedIn: ${app.linkedinUrl}`,
          app.referralCode ? `Referral: ${app.referralCode}` : '',
        ].filter(Boolean);

        batch.set(doc(db, 'events', eventId, 'attendees', attendeeId), {
          eventId,
          fullName: sanitizeStr(app.fullName, FIELD_LIMITS.fullNameMaxLength),
          email: sanitizeStr(app.email, FIELD_LIMITS.emailMaxLength).toLowerCase(),
          company: app.referralCode
            ? sanitizeStr(`Ref: ${app.referralCode}`, FIELD_LIMITS.companyMaxLength)
            : '',
          ticketType: 'General' as TicketType,
          checkInCode: generateCheckInCode('TAS26'),
          registrationStatus: 'Registered' as RegistrationStatus,
          checkInTimestamp: null,
          isWalkIn: false,
          notes: sanitizeStr(noteParts.join(' · '), FIELD_LIMITS.notesMaxLength),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.update(doc(db, 'events', eventId, 'applications', app.id), {
          applicationStatus: 'Imported' as ApplicationStatus,
          importedAttendeeId: attendeeId,
          updatedAt: serverTimestamp(),
        });
        importedCount += 1;
      }
      await batch.commit();
    }
    return importedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateApplicationStatus(
  eventId: string,
  applicationId: string,
  status: 'Pending' | 'Declined',
): Promise<void> {
  const path = `events/${eventId}/applications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'events', eventId, 'applications', applicationId), {
      applicationStatus: status,
      importedAttendeeId: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleAttendeeCheckIn(
  eventId: string,
  attendee: AttendeeRecord,
): Promise<void> {
  const path = `events/${eventId}/attendees/${attendee.id}`;
  const nextStatus: RegistrationStatus =
    attendee.registrationStatus === 'Checked-In' ? 'Registered' : 'Checked-In';
  try {
    await updateDoc(doc(db, 'events', eventId, 'attendees', attendee.id), {
      registrationStatus: nextStatus,
      checkInTimestamp: nextStatus === 'Checked-In' ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAttendeeStatusOrNotes(
  eventId: string,
  attendeeId: string,
  updates: {
    registrationStatus?: RegistrationStatus;
    notes?: string;
    fullName?: string;
    email?: string;
    company?: string;
    ticketType?: TicketType;
  },
): Promise<void> {
  const path = `events/${eventId}/attendees/${attendeeId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.registrationStatus !== undefined) {
    payload.registrationStatus = updates.registrationStatus;
    payload.checkInTimestamp =
      updates.registrationStatus === 'Checked-In' ? serverTimestamp() : null;
  }
  if (updates.notes !== undefined) {
    payload.notes = sanitizeStr(updates.notes, FIELD_LIMITS.notesMaxLength);
  }
  if (updates.fullName !== undefined) {
    payload.fullName = sanitizeStr(updates.fullName, FIELD_LIMITS.fullNameMaxLength);
  }
  if (updates.email !== undefined) {
    payload.email = sanitizeStr(updates.email, FIELD_LIMITS.emailMaxLength).toLowerCase();
  }
  if (updates.company !== undefined) {
    payload.company = sanitizeStr(updates.company, FIELD_LIMITS.companyMaxLength);
  }
  if (updates.ticketType !== undefined) {
    payload.ticketType = updates.ticketType;
  }

  try {
    await updateDoc(doc(db, 'events', eventId, 'attendees', attendeeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAttendee(eventId: string, attendeeId: string): Promise<void> {
  const path = `events/${eventId}/attendees/${attendeeId}`;
  try {
    const attendanceSnap = await getDocs(
      query(collection(db, 'events', eventId, 'sessionAttendance'), where('eventId', '==', eventId)),
    );
    const matchingDocs = attendanceSnap.docs.filter((d) => d.data()?.attendeeId === attendeeId);

    for (let i = 0; i < matchingDocs.length; i += 450) {
      const batch = writeBatch(db);
      const chunk = matchingDocs.slice(i, i + 450);
      for (const attDoc of chunk) {
        batch.delete(attDoc.ref);
      }
      if (i + 450 >= matchingDocs.length) {
        batch.delete(doc(db, 'events', eventId, 'attendees', attendeeId));
      }
      await batch.commit();
    }

    if (matchingDocs.length === 0) {
      await deleteDoc(doc(db, 'events', eventId, 'attendees', attendeeId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function logSessionAttendance(
  eventId: string,
  attendeeId: string,
  sessionId: string,
  loggedByUid: string,
): Promise<void> {
  const attendanceId = `${attendeeId}__${sessionId}`;
  const path = `events/${eventId}/sessionAttendance/${attendanceId}`;
  try {
    await setDoc(doc(db, 'events', eventId, 'sessionAttendance', attendanceId), {
      eventId,
      attendeeId,
      sessionId,
      loggedBy: loggedByUid,
      loggedTimestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeSessionAttendance(
  eventId: string,
  attendeeId: string,
  sessionId: string,
): Promise<void> {
  const attendanceId = `${attendeeId}__${sessionId}`;
  const path = `events/${eventId}/sessionAttendance/${attendanceId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'sessionAttendance', attendanceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addStaffMember(
  eventId: string,
  input: {
    uid: string;
    email: string;
    displayName: string;
    role: StaffRole;
  },
): Promise<void> {
  const cleanUid = sanitizeStr(input.uid, FIELD_LIMITS.idMaxLength);
  if (!FIELD_PATTERNS.id.test(cleanUid)) {
    throw new Error('Staff UID must contain only letters, numbers, underscores, or hyphens.');
  }
  const path = `events/${eventId}/staff/${cleanUid}`;
  try {
    await setDoc(doc(db, 'events', eventId, 'staff', cleanUid), {
      eventId,
      uid: cleanUid,
      email: sanitizeStr(input.email, FIELD_LIMITS.emailMaxLength).toLowerCase(),
      displayName: sanitizeStr(input.displayName, FIELD_LIMITS.fullNameMaxLength),
      role: input.role,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeStaffMember(eventId: string, staffUid: string): Promise<void> {
  const path = `events/${eventId}/staff/${staffUid}`;
  try {
    await deleteDoc(doc(db, 'events', eventId, 'staff', staffUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchEventStaff(eventId: string): Promise<StaffMemberRecord[]> {
  const path = `events/${eventId}/staff`;
  try {
    const snap = await getDocs(
      query(collection(db, 'events', eventId, 'staff'), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffMemberRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchEventById(eventId: string): Promise<EventRecord | null> {
  const cleanId = eventId.trim();
  if (!FIELD_PATTERNS.id.test(cleanId)) {
    return null;
  }
  const path = `events/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'events', cleanId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<EventRecord, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function importBulkAttendees(
  eventId: string,
  rows: Array<{
    fullName: string;
    email: string;
    company: string;
    ticketType: TicketType;
    notes?: string;
  }>,
): Promise<number> {
  if (rows.length === 0) return 0;
  const path = `events/${eventId}/attendees`;
  const cappedRows = rows.slice(0, 100);
  try {
    const batch = writeBatch(db);
    let count = 0;
    for (const row of cappedRows) {
      const cleanEmail = sanitizeStr(row.email, FIELD_LIMITS.emailMaxLength).toLowerCase();
      const cleanName = sanitizeStr(row.fullName, FIELD_LIMITS.fullNameMaxLength);
      if (!cleanName || !FIELD_PATTERNS.email.test(cleanEmail)) continue;
      const attendeeId = generateDocId('att');
      batch.set(doc(db, 'events', eventId, 'attendees', attendeeId), {
        eventId,
        fullName: cleanName,
        email: cleanEmail,
        company: sanitizeStr(row.company || '', FIELD_LIMITS.companyMaxLength),
        ticketType: row.ticketType,
        checkInCode: generateCheckInCode('TAS26'),
        registrationStatus: 'Registered' as RegistrationStatus,
        checkInTimestamp: null,
        isWalkIn: false,
        notes: sanitizeStr(row.notes || '', FIELD_LIMITS.notesMaxLength),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }
    if (count > 0) {
      await batch.commit();
    }
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
