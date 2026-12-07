# SummitDesk Security Specification (Phase 0)

## 1. Data Invariants

1. **Workspace & PII Isolation**: Attendee PII (`email`, `fullName`, `notes`) lives exclusively in `/events/{eventId}/attendees/{attendeeId}` and `/events/{eventId}/applications/{applicationId}`, both readable ONLY by the parent event's `ownerId`, explicitly assigned `/events/{eventId}/staff/{uid}` members, or the bootstrapped administrator. Public registration links (`?register=<eventId>`) allow write-only `create` into `/applications` strictly locked to `applicationStatus == 'Pending'` and `importedAttendeeId == null` on non-Completed events, with zero access to `/attendees` or event capacity until staff explicitly import selected applicants.
2. **Master Gate Relational Sync**: Every subcollection (`sessions`, `attendees`, `sessionAttendance`, `staff`) validates existence and ownership/staff membership against the parent `/events/{eventId}` document via `get()`.
3. **Identity Integrity**:
   - `events.ownerId` on create must equal `request.auth.uid` and is immutable on update.
   - `users/{userId}.uid` must equal `userId` and `request.auth.uid`.
   - `sessionAttendance.loggedBy` on create must equal `request.auth.uid`.
   - All authenticated writes require `request.auth.token.email_verified == true`.
4. **Tiered Identity Logic**:
   - **Event Owner / Admin**: Full management over event settings, sessions, attendees, staff roster, and status transitions (including correcting completed events).
   - **Check-In Staff**: Can read attendees/sessions, toggle attendee check-in status/timestamp/notes, register walk-in attendees (`isWalkIn == true`), and log/remove `sessionAttendance` records. Cannot modify event configuration, delete attendees, or modify sessions/staff.
5. **Terminal State Locking**: Once an event reaches `status == 'Completed'`, non-admin staff cannot alter event settings or check-ins unless an organizer/admin unlocks or corrects the state.
6. **Temporal Integrity & Immutability**: `createdAt` and `updatedAt` are validated against `request.time`. `createdAt`, `eventId`, `ownerId`, `attendeeId`, `sessionId`, and `loggedBy` are immutable after creation.
7. **Strict Key & Size Enforcement**: Every entity helper validates `keys().hasAll(...)` and `keys().hasOnly(...)` on write, plus strict `.size()` bounds and regex patterns on IDs, dates, times, and ticket codes.

## 2. The "Dirty Dozen" Attack Payloads

1. **Identity Spoofing (Event Create)**: User A tries to create `/events/evt_spoof` with `ownerId: "user_B"`. -> `PERMISSION_DENIED`.
2. **Shadow Field Injection (Attendee Create)**: Authenticated owner submits valid attendee payload plus `"isAdmin": true` or `"vipBypass": true`. -> `PERMISSION_DENIED`.
3. **Email Spoofing (Unverified Admin Email)**: Request carries admin email claim with `email_verified: false`. -> `PERMISSION_DENIED`.
4. **Cross-Tenant PII Read (Attendee List)**: Authenticated User B (not owner or staff of `evt_A`) attempts `get` or `list` on `/events/evt_A/attendees`. -> `PERMISSION_DENIED`.
5. **ID Poisoning (Resource Exhaustion)**: Attacker submits a 2,000-character document ID or invalid path chars (`../admin`) for `{attendeeId}`. -> `PERMISSION_DENIED`.
6. **Orphaned Session Creation**: Owner creates `/events/nonexistent_evt/sessions/s1` where parent `/events/nonexistent_evt` does not exist. -> `PERMISSION_DENIED`.
7. **Orphaned SessionAttendance Creation**: Staff attempts to log attendance for `attendeeId: "fake_att"` or `sessionId: "fake_sess"` that does not exist under `/events/{eventId}`. -> `PERMISSION_DENIED`.
8. **Privilege Escalation (Staff Self-Promotion)**: Assigned `staff` user attempts to update `/events/{eventId}/staff/{ownUid}` to `role: "admin"` or modify `/events/{eventId}` capacity. -> `PERMISSION_DENIED`.
9. **Tier 2 Update-Gap (Staff Overwrite)**: Check-in `staff` attempts to change an attendee's `ticketType` from `"General"` to `"VIP"` or alter `email` while toggling check-in. -> `PERMISSION_DENIED`.
10. **Value Poisoning (Type/Size Mismatch)**: Owner updates `attendee.notes` with a 50,000-char string or sets `capacity` to `-50` or a string `"unlimited"`. -> `PERMISSION_DENIED`.
11. **Temporal Forgery**: Client attempts to set `createdAt` or `updatedAt` to a backdated timestamp instead of `request.time`. -> `PERMISSION_DENIED`.
12. **Terminal State Bypass**: Staff attempts to check in an attendee on an event whose `status == 'Completed'`. -> `PERMISSION_DENIED`.
