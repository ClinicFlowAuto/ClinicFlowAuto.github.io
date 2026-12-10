# ClinicFlow Security Specification & Threat Model

## 1. Data Invariants
1. **Strict Multi-Tenant Ownership**: Every `/clinics/{clinicId}` document belongs to a single verified `ownerId` matching `request.auth.uid`. No user can read, list, create, update, or delete another user's clinic.
2. **Master Gate Relational Integrity**: Every subcollection document (`patients`, `appointments`, `invoices`) MUST reference an existing parent `/clinics/{clinicId}` document whose `ownerId == request.auth.uid`, and its own `ownerId` and `clinicId` fields MUST remain immutable.
3. **PII Isolation**: Patient phone numbers, clinical notes, diagnoses, and prescriptions are stored exclusively inside `/clinics/{clinicId}/patients` and `/clinics/{clinicId}/appointments` and are readable only by the verified clinic owner or platform admin.
4. **Verified Identity Enforcement**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **Temporal Integrity & Terminal State Locking**: `createdAt` and `updatedAt` MUST equal `request.time` on creation, `createdAt` is immutable on update, `updatedAt` MUST equal `request.time` on update, and completed + paid appointments or refunded invoices are locked from further edits (except admin override).
6. **Strict Schema & Volumetric Bounds**: All strings enforce `.size()` limits, document IDs enforce `^[a-zA-Z0-9_\-]+$` up to 128 chars, numeric fields enforce sane non-negative bounds, and `keys().hasOnly(...)` blocks shadow fields.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Clinic Create**: `{ ownerId: uid, name: "Asha Clinic", ..., isAdmin: true }` -> DENIED (`hasOnly` rejects unknown key `isAdmin`).
2. **Owner Spoofing on Clinic Create**: `{ ownerId: "other_uid", name: "Hijack Clinic", ... }` -> DENIED (`ownerId == request.auth.uid` fails).
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting clinic create -> DENIED.
4. **ID Poisoning**: Document ID `"bad/id$123"` or 500-char string -> DENIED (`isValidId` fails).
5. **Client Timestamp Tampering**: `createdAt: Timestamp(2020-01-01)` instead of serverTimestamp -> DENIED (`createdAt == request.time` fails).
6. **Orphaned Patient Write**: Creating `/clinics/nonexistent_clinic/patients/p1` -> DENIED (`exists`/`get` on parent clinic fails).
7. **Cross-Tenant List Scraping**: `getDocs(collection(db, 'clinics'))` without `where('ownerId', '==', uid)` -> DENIED (`allow list` evaluates `resource.data.ownerId == request.auth.uid`).
8. **Cross-Tenant Patient Read**: User B attempting `getDoc(doc(db, 'clinics/clinicA/patients/p1'))` -> DENIED.
9. **Immutable Owner Mutation**: Clinic owner attempting `updateDoc` changing `ownerId` or `createdAt` -> DENIED.
10. **Terminal State Regression**: Changing an appointment from `status: "completed", paymentStatus: "paid"` back to `status: "waiting"` -> DENIED.
11. **Denial-of-Wallet Oversized String**: Writing a 50KB string into `appointment.chiefComplaint` -> DENIED (`size() <= 240` fails).
12. **Admin Email Spoofing**: Token with `email: "hello.shrikantai@gmail.com"` and `email_verified: false` -> DENIED.
