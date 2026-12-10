/**
 * Payload-First Security Verification Suite for ClinicFlow Firestore Rules
 * Verifies the "Dirty Dozen" adversarial payloads and expected allow/deny behaviors.
 */

export interface SecurityTestCase {
  id: string;
  title: string;
  operation: 'create' | 'update' | 'get' | 'list';
  path: string;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  reason: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 'DD-01',
    title: 'Shadow Field Injection on Clinic Create',
    operation: 'create',
    path: '/clinics/clinic_1',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user_a', name: 'Asha Clinic', isAdmin: true },
    reason: 'keys().hasOnly(...) rejects undeclared shadow field isAdmin',
  },
  {
    id: 'DD-02',
    title: 'Owner Spoofing on Clinic Create',
    operation: 'create',
    path: '/clinics/clinic_2',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user_b', name: 'Hijack Clinic' },
    reason: 'isValidClinic requires data.ownerId == request.auth.uid',
  },
  {
    id: 'DD-03',
    title: 'Unverified Email Write',
    operation: 'create',
    path: '/clinics/clinic_3',
    expected: 'PERMISSION_DENIED',
    reason: 'isVerifiedUser enforces request.auth.token.email_verified == true',
  },
  {
    id: 'DD-04',
    title: 'Document ID Poisoning',
    operation: 'create',
    path: '/clinics/bad$id_poison',
    expected: 'PERMISSION_DENIED',
    reason: 'isValidId enforces ^[a-zA-Z0-9_\\-]+$ and <= 128 chars',
  },
  {
    id: 'DD-05',
    title: 'Client Timestamp Tampering',
    operation: 'create',
    path: '/clinics/clinic_4',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    reason: 'Rules enforce createdAt == request.time and updatedAt == request.time',
  },
  {
    id: 'DD-06',
    title: 'Orphaned Patient Creation',
    operation: 'create',
    path: '/clinics/nonexistent_clinic/patients/pat_1',
    expected: 'PERMISSION_DENIED',
    reason: 'isClinicOwner requires exists() and ownerId match on parent clinic',
  },
  {
    id: 'DD-07',
    title: 'Cross-Tenant List Scraping',
    operation: 'list',
    path: '/clinics',
    expected: 'PERMISSION_DENIED',
    reason: 'allow list evaluates existing().ownerId == request.auth.uid',
  },
  {
    id: 'DD-08',
    title: 'Cross-Tenant Patient PII Read',
    operation: 'get',
    path: '/clinics/clinic_a/patients/pat_1',
    expected: 'PERMISSION_DENIED',
    reason: 'allow get checks existing().ownerId == request.auth.uid',
  },
  {
    id: 'DD-09',
    title: 'Immutable OwnerId Mutation',
    operation: 'update',
    path: '/clinics/clinic_a',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'user_b' },
    reason: 'update enforces incoming().ownerId == existing().ownerId',
  },
  {
    id: 'DD-10',
    title: 'Terminal State Regression on Completed Paid Visit',
    operation: 'update',
    path: '/clinics/clinic_a/appointments/appt_1',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'waiting' },
    reason: 'Completed + paid appointments are terminally locked from non-admin edits',
  },
  {
    id: 'DD-11',
    title: 'Oversized String Resource Poisoning',
    operation: 'create',
    path: '/clinics/clinic_a/appointments/appt_2',
    expected: 'PERMISSION_DENIED',
    payload: { chiefComplaint: 'x'.repeat(5000) },
    reason: 'isValidAppointment bounds chiefComplaint <= 240 chars',
  },
  {
    id: 'DD-12',
    title: 'Unverified Admin Email Spoofing',
    operation: 'get',
    path: '/clinics/clinic_a',
    expected: 'PERMISSION_DENIED',
    reason: 'isAdmin requires isVerifiedUser() (email_verified == true)',
  },
];
