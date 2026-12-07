import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  ensureUserProfileAndSeedDemo,
  fetchEventById,
} from '../services/firestoreService';
import {
  AttendeeRecord,
  EventApplicationRecord,
  EventRecord,
  FIELD_PATTERNS,
  SessionAttendanceRecord,
  SessionRecord,
  StaffMemberRecord,
} from '../types/event';
import { extractReadableErrorMessage } from '../utils/eventHelpers';

export type WorkspaceRoleView = 'organizer' | 'staff';

function loadSavedSharedIds(uid: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`summitdesk_shared_${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && FIELD_PATTERNS.id.test(id));
  } catch {
    return [];
  }
}

function persistSharedIds(uid: string, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`summitdesk_shared_${uid}`, JSON.stringify(ids.slice(0, 10)));
  } catch {
    // Ignore storage quota issues
  }
}

export function useEventWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  const [events, setEvents] = useState<EventRecord[]>([]);
  const [sharedEventIds, setSharedEventIds] = useState<string[]>([]);
  const [sharedEvents, setSharedEvents] = useState<EventRecord[]>([]);
  const sharedEventsRef = useRef<EventRecord[]>([]);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);

  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [attendees, setAttendees] = useState<AttendeeRecord[]>([]);
  const [sessionAttendance, setSessionAttendance] = useState<SessionAttendanceRecord[]>([]);
  const [applications, setApplications] = useState<EventApplicationRecord[]>([]);
  const [staffDoc, setStaffDoc] = useState<StaffMemberRecord | null>(null);

  const [loadingEvents, setLoadingEvents] = useState(false);
  const [loadingEventData, setLoadingEventData] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [roleView, setRoleView] = useState<WorkspaceRoleView>('organizer');

  useEffect(() => {
    sharedEventsRef.current = sharedEvents;
  }, [sharedEvents]);

  const safeReportFirestoreError = useCallback(
    (error: unknown, operationType: OperationType, path: string | null) => {
      try {
        handleFirestoreError(error, operationType, path);
      } catch (wrapped) {
        const msg = wrapped instanceof Error ? wrapped.message : String(wrapped);
        setRuntimeError(msg);
      }
    },
    [],
  );

  // Auth listener & initial profile/demo seed
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      setRuntimeError(null);

      if (!nextUser) {
        setEvents([]);
        setSharedEventIds([]);
        setSharedEvents([]);
        setActiveEventId(null);
        setSessions([]);
        setAttendees([]);
        setSessionAttendance([]);
        setApplications([]);
        setStaffDoc(null);
        return;
      }

      setSharedEventIds(loadSavedSharedIds(nextUser.uid));

      setSeedingDemo(true);
      try {
        const seededEventId = await ensureUserProfileAndSeedDemo(nextUser);
        if (seededEventId) {
          setActiveEventId(seededEventId);
        }
      } catch (err) {
        setRuntimeError(err instanceof Error ? err.message : String(err));
      } finally {
        setSeedingDemo(false);
      }
    });

    return unsub;
  }, []);

  // Subscribe to events owned by current user (or all for bootstrapped admin)
  useEffect(() => {
    if (!authReady || !user) return;
    setLoadingEvents(true);

    const isBootstrappedAdmin =
      user.emailVerified && user.email === 'mobeenahmadmehr@gmail.com';
    const eventsQuery = isBootstrappedAdmin
      ? query(collection(db, 'events'), orderBy('date', 'desc'), limit(25))
      : query(
          collection(db, 'events'),
          where('ownerId', '==', user.uid),
          limit(25),
        );

    const unsub = onSnapshot(
      eventsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<EventRecord, 'id'>),
          }))
          .sort((a, b) => b.date.localeCompare(a.date));
        setEvents(list);
        setLoadingEvents(false);
        setActiveEventId((prev) => {
          const currentShared = sharedEventsRef.current;
          if (
            prev &&
            (list.some((e) => e.id === prev) || currentShared.some((e) => e.id === prev))
          ) {
            return prev;
          }
          return list[0]?.id ?? currentShared[0]?.id ?? null;
        });
      },
      (err) => {
        setLoadingEvents(false);
        safeReportFirestoreError(err, OperationType.LIST, 'events');
      },
    );

    return unsub;
  }, [authReady, user, safeReportFirestoreError]);

  // Keep joined shared events live-synced via onSnapshot
  useEffect(() => {
    if (!authReady || !user || sharedEventIds.length === 0) {
      setSharedEvents([]);
      return;
    }

    const unsubs = sharedEventIds.map((id) =>
      onSnapshot(
        doc(db, 'events', id),
        (snap) => {
          setSharedEvents((prev) => {
            if (!snap.exists()) {
              return prev.filter((e) => e.id !== id);
            }
            const nextEv: EventRecord = {
              id: snap.id,
              ...(snap.data() as Omit<EventRecord, 'id'>),
            };
            const exists = prev.some((e) => e.id === id);
            return exists ? prev.map((e) => (e.id === id ? nextEv : e)) : [nextEv, ...prev];
          });
        },
        () => {
          // If access was revoked or completed without staff access, drop from shared list gracefully
          setSharedEvents((prev) => prev.filter((e) => e.id !== id));
        },
      ),
    );

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, user, sharedEventIds]);

  // Subscribe to active event subcollections (sessions, attendees, sessionAttendance, applications, current user staff doc)
  useEffect(() => {
    if (!authReady || !user || !activeEventId) {
      setSessions([]);
      setAttendees([]);
      setSessionAttendance([]);
      setApplications([]);
      setStaffDoc(null);
      return;
    }

    setLoadingEventData(true);

    const sessionsPath = `events/${activeEventId}/sessions`;
    const attendeesPath = `events/${activeEventId}/attendees`;
    const attendancePath = `events/${activeEventId}/sessionAttendance`;
    const applicationsPath = `events/${activeEventId}/applications`;
    const staffPath = `events/${activeEventId}/staff/${user.uid}`;

    const unsubSessions = onSnapshot(
      query(collection(db, sessionsPath), where('eventId', '==', activeEventId), limit(100)),
      (snap) => {
        setSessions(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SessionRecord, 'id'>) }))
            .sort((a, b) => a.startTime.localeCompare(b.startTime)),
        );
      },
      (err) => safeReportFirestoreError(err, OperationType.LIST, sessionsPath),
    );

    const unsubAttendees = onSnapshot(
      query(collection(db, attendeesPath), where('eventId', '==', activeEventId), limit(500)),
      (snap) => {
        setAttendees(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendeeRecord, 'id'>) }))
            .sort((a, b) => a.fullName.localeCompare(b.fullName)),
        );
        setLoadingEventData(false);
      },
      (err) => {
        setLoadingEventData(false);
        safeReportFirestoreError(err, OperationType.LIST, attendeesPath);
      },
    );

    const unsubAttendance = onSnapshot(
      query(collection(db, attendancePath), where('eventId', '==', activeEventId), limit(1000)),
      (snap) => {
        setSessionAttendance(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SessionAttendanceRecord, 'id'>),
          })),
        );
      },
      (err) => safeReportFirestoreError(err, OperationType.LIST, attendancePath),
    );

    const unsubApplications = onSnapshot(
      query(collection(db, applicationsPath), where('eventId', '==', activeEventId), limit(500)),
      (snap) => {
        setApplications(
          snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as Omit<EventApplicationRecord, 'id'>),
            }))
            .sort((a, b) => {
              const ta = a.createdAt?.toMillis() ?? 0;
              const tb = b.createdAt?.toMillis() ?? 0;
              return tb - ta;
            }),
        );
      },
      (err) => safeReportFirestoreError(err, OperationType.LIST, applicationsPath),
    );

    const unsubStaff = onSnapshot(
      doc(db, staffPath),
      (snap) => {
        if (snap.exists()) {
          setStaffDoc({ id: snap.id, ...(snap.data() as Omit<StaffMemberRecord, 'id'>) });
        } else {
          setStaffDoc(null);
        }
      },
      () => {
        // Non-staff owner does not require a staff doc
        setStaffDoc(null);
      },
    );

    return () => {
      unsubSessions();
      unsubAttendees();
      unsubAttendance();
      unsubApplications();
      unsubStaff();
    };
  }, [authReady, user, activeEventId, safeReportFirestoreError]);

  const allEvents = useMemo(() => {
    const map = new Map<string, EventRecord>();
    for (const ev of events) map.set(ev.id, ev);
    for (const ev of sharedEvents) {
      if (!map.has(ev.id)) map.set(ev.id, ev);
    }
    return Array.from(map.values());
  }, [events, sharedEvents]);

  const activeEvent = useMemo(
    () => allEvents.find((e) => e.id === activeEventId) || null,
    [allEvents, activeEventId],
  );

  const isActualOrganizer = useMemo(() => {
    if (!user || !activeEvent) return false;
    const isBootstrappedAdmin =
      user.emailVerified && user.email === 'mobeenahmadmehr@gmail.com';
    return (
      isBootstrappedAdmin ||
      activeEvent.ownerId === user.uid ||
      staffDoc?.role === 'admin'
    );
  }, [user, activeEvent, staffDoc]);

  const effectiveRole: WorkspaceRoleView = useMemo(() => {
    if (!isActualOrganizer) return 'staff';
    return roleView;
  }, [isActualOrganizer, roleView]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(message);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const joinSharedEventById = useCallback(
    async (eventIdInput: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanId = eventIdInput.trim();
      if (!cleanId || !FIELD_PATTERNS.id.test(cleanId)) {
        return { ok: false, error: 'Enter a valid Event ID (letters, numbers, _ or -).' };
      }
      try {
        const ev = await fetchEventById(cleanId);
        if (!ev) {
          return { ok: false, error: 'No accessible event found with that ID.' };
        }
        setSharedEvents((prev) => (prev.some((x) => x.id === ev.id) ? prev : [ev, ...prev]));
        setSharedEventIds((prev) => {
          const next = prev.includes(ev.id) ? prev : [ev.id, ...prev];
          if (user) persistSharedIds(user.uid, next);
          return next;
        });
        setActiveEventId(ev.id);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: extractReadableErrorMessage(err, 'Unable to open that event.'),
        };
      }
    },
    [user],
  );

  return {
    authReady,
    user,
    authError,
    runtimeError,
    clearRuntimeError: () => setRuntimeError(null),
    events: allEvents,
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
  };
}
