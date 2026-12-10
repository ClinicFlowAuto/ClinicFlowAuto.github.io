import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { STARTER_EXAM_TEMPLATES, type ExamTemplateDraft } from './examTemplates';
import { sanitizeVitalSignsRecord } from './vitalsUtils';
import {
  BLUEPRINT_LIMITS,
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebase';
import type {
  AppointmentRecord,
  ClinicRecord,
  PatientGender,
  PaymentChannel,
  PaymentState,
  QueueStage,
  UpgradeRequestRecord,
  VisitCategory,
  VitalSignsRecord,
  WeekdayCode,
} from '../types/clinic';

export function makeSafeId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return `${prefix}_${rand}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPastIsoDate(daysAgo: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function cleanStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export async function getAuthBearerToken(): Promise<string> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Sign in required to perform this action.');
  }
  return current.getIdToken();
}

export async function fetchOwnedClinics(uid: string): Promise<ClinicRecord[]> {
  const path = 'clinics';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(5));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ClinicRecord, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface CreateClinicInput {
  name: string;
  specialty: string;
  city: string;
  consultationFeeInr: number;
  dailyRevenueTargetInr: number;
  upiId?: string;
  seedSampleDay?: boolean;
}

export async function createClinicWorkspace(
  uid: string,
  input: CreateClinicInput,
): Promise<string> {
  const clinicId = makeSafeId('clinic');
  const path = `clinics/${clinicId}`;
  const name = cleanStr(input.name, BLUEPRINT_LIMITS.CLINIC_NAME_MAX);
  const specialty = cleanStr(input.specialty, BLUEPRINT_LIMITS.SPECIALTY_MAX);
  const city = cleanStr(input.city, BLUEPRINT_LIMITS.CITY_MAX);
  const upiId = input.upiId ? cleanStr(input.upiId, BLUEPRINT_LIMITS.UPI_MAX) : '';

  if (name.length < 2 || specialty.length < 2 || city.length < 2) {
    throw new Error('Clinic name, specialty, and city must each be at least 2 characters.');
  }

  const fee = Math.min(100000, Math.max(0, Math.round(Number(input.consultationFeeInr) || 0)));
  const target = Math.min(1000000, Math.max(0, Math.round(Number(input.dailyRevenueTargetInr) || 1000)));

  try {
    const batch = writeBatch(db);
    const clinicRef = doc(db, 'clinics', clinicId);
    batch.set(clinicRef, {
      ownerId: uid,
      name,
      specialty,
      city,
      plan: 'free',
      dailyRevenueTargetInr: target,
      consultationFeeInr: fee,
      ...(upiId ? { upiId } : {}),
      doctorName: 'Attending Physician',
      morningStart: '09:00',
      morningEnd: '13:00',
      eveningStart: '17:00',
      eveningEnd: '20:30',
      slotDurationMins: 15,
      workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      acceptingWalkIns: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (input.seedSampleDay) {
      const today = getTodayIsoDate();
      const samplePatients: Array<{
        id: string;
        name: string;
        phone: string;
        age: number;
        gender: PatientGender;
        notes: string;
      }> = [
        {
          id: makeSafeId('pat'),
          name: 'Ananya Deshmukh',
          phone: '+91 98201 44120',
          age: 34,
          gender: 'Female',
          notes: 'Seasonal allergic rhinitis; prefers morning slots.',
        },
        {
          id: makeSafeId('pat'),
          name: 'Rohan Kulkarni',
          phone: '+91 98190 77315',
          age: 42,
          gender: 'Male',
          notes: 'Follow-up hypertension check; BP log maintained.',
        },
        {
          id: makeSafeId('pat'),
          name: 'Meera Iyer',
          phone: '+91 97652 33910',
          age: 29,
          gender: 'Female',
          notes: 'Migraine triggers reviewed last month.',
        },
        {
          id: makeSafeId('pat'),
          name: 'Vikram Nair',
          phone: '+91 99204 88102',
          age: 51,
          gender: 'Male',
          notes: 'Annual metabolic panel due.',
        },
      ];

      for (const p of samplePatients) {
        const patRef = doc(db, 'clinics', clinicId, 'patients', p.id);
        batch.set(patRef, {
          ownerId: uid,
          clinicId,
          name: p.name,
          phone: p.phone,
          age: p.age,
          gender: p.gender,
          notes: p.notes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const appt1Id = makeSafeId('appt');
      batch.set(doc(db, 'clinics', clinicId, 'appointments', appt1Id), {
        ownerId: uid,
        clinicId,
        patientId: samplePatients[0].id,
        patientName: samplePatients[0].name,
        patientPhone: samplePatients[0].phone,
        tokenNumber: 1,
        scheduledDate: today,
        slotTime: '09:30 AM',
        visitType: 'scheduled',
        chiefComplaint: 'Nasal congestion and mild cough for 3 days',
        status: 'completed',
        diagnosis: 'Acute allergic rhinitis',
        prescription: 'Tab Montelukast-Levocetirizine 1 OD x 5 days; Saline nasal spray BD',
        vitals: {
          bpSystolic: 118,
          bpDiastolic: 76,
          pulseBpm: 84,
          spo2Pct: 98,
          tempF: 99.4,
          weightKg: 58.2,
          heightCm: 162,
          bmi: 22.2,
        },
        feeInr: fee || 500,
        paymentStatus: 'paid',
        paymentMethod: 'upi',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'clinics', clinicId, 'invoices', makeSafeId('inv')), {
        ownerId: uid,
        clinicId,
        appointmentId: appt1Id,
        invoiceNumber: 'INV-1001',
        patientName: samplePatients[0].name,
        amountInr: fee || 500,
        paymentMethod: 'upi',
        status: 'paid',
        issuedDate: today,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'clinics', clinicId, 'appointments', makeSafeId('appt')), {
        ownerId: uid,
        clinicId,
        patientId: samplePatients[1].id,
        patientName: samplePatients[1].name,
        patientPhone: samplePatients[1].phone,
        tokenNumber: 4,
        scheduledDate: getPastIsoDate(21),
        slotTime: '10:15 AM',
        visitType: 'scheduled',
        chiefComplaint: 'Elevated BP readings at home',
        status: 'completed',
        diagnosis: 'Essential hypertension — started lifestyle sodium restriction & Telmisartan 40mg OD',
        prescription: '1. Tab Telmisartan 40mg OD morning\n2. Low-salt diet (<5g/day) & daily brisk walk',
        vitals: {
          bpSystolic: 142,
          bpDiastolic: 90,
          pulseBpm: 82,
          spo2Pct: 98,
          tempF: 98.6,
          weightKg: 78.5,
          heightCm: 173,
          bmi: 26.2,
        },
        feeInr: fee || 500,
        paymentStatus: 'paid',
        paymentMethod: 'upi',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const appt2Id = makeSafeId('appt');
      batch.set(doc(db, 'clinics', clinicId, 'appointments', appt2Id), {
        ownerId: uid,
        clinicId,
        patientId: samplePatients[1].id,
        patientName: samplePatients[1].name,
        patientPhone: samplePatients[1].phone,
        tokenNumber: 2,
        scheduledDate: today,
        slotTime: '10:00 AM',
        visitType: 'walk-in',
        chiefComplaint: 'Routine BP check & prescription refill',
        status: 'in-consult',
        diagnosis: '',
        prescription: '',
        vitals: {
          bpSystolic: 132,
          bpDiastolic: 84,
          pulseBpm: 76,
          spo2Pct: 99,
          tempF: 98.4,
          weightKg: 76.8,
          heightCm: 173,
          bmi: 25.7,
        },
        feeInr: fee || 500,
        paymentStatus: 'pending',
        paymentMethod: 'upi',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'clinics', clinicId, 'appointments', makeSafeId('appt')), {
        ownerId: uid,
        clinicId,
        patientId: samplePatients[2].id,
        patientName: samplePatients[2].name,
        patientPhone: samplePatients[2].phone,
        tokenNumber: 3,
        scheduledDate: today,
        slotTime: '10:20 AM',
        visitType: 'teleconsult',
        chiefComplaint: 'Morning headache & screen fatigue',
        status: 'waiting',
        diagnosis: '',
        prescription: '',
        feeInr: fee || 500,
        paymentStatus: 'pending',
        paymentMethod: 'upi',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'clinics', clinicId, 'appointments', makeSafeId('appt')), {
        ownerId: uid,
        clinicId,
        patientId: samplePatients[3].id,
        patientName: samplePatients[3].name,
        patientPhone: samplePatients[3].phone,
        tokenNumber: 4,
        scheduledDate: today,
        slotTime: '10:45 AM',
        visitType: 'scheduled',
        chiefComplaint: 'Lipid profile & fasting sugar review',
        status: 'waiting',
        diagnosis: '',
        prescription: '',
        feeInr: fee || 500,
        paymentStatus: 'pending',
        paymentMethod: 'cash',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return clinicId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateClinicSettings(
  clinicId: string,
  updates: {
    name: string;
    specialty: string;
    city: string;
    consultationFeeInr: number;
    dailyRevenueTargetInr: number;
    upiId?: string;
    doctorName?: string;
    morningStart?: string;
    morningEnd?: string;
    eveningStart?: string;
    eveningEnd?: string;
    slotDurationMins?: 10 | 15 | 20 | 30;
    workingDays?: WeekdayCode[];
    acceptingWalkIns?: boolean;
  },
): Promise<void> {
  const path = `clinics/${clinicId}`;
  const validDays = (updates.workingDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']).filter(
    (d): d is WeekdayCode => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].includes(d),
  );
  const safeDays: WeekdayCode[] = validDays.length > 0 ? validDays : ['Mon'];
  const cleanTime = (t?: string) => (t && /^[0-2]\d:[0-5]\d$/.test(t.trim()) ? t.trim() : '');
  const safeDuration: 10 | 15 | 20 | 30 =
    updates.slotDurationMins === 10 ||
    updates.slotDurationMins === 15 ||
    updates.slotDurationMins === 20 ||
    updates.slotDurationMins === 30
      ? updates.slotDurationMins
      : 15;

  try {
    await updateDoc(doc(db, 'clinics', clinicId), {
      name: cleanStr(updates.name, BLUEPRINT_LIMITS.CLINIC_NAME_MAX),
      specialty: cleanStr(updates.specialty, BLUEPRINT_LIMITS.SPECIALTY_MAX),
      city: cleanStr(updates.city, BLUEPRINT_LIMITS.CITY_MAX),
      consultationFeeInr: Math.min(100000, Math.max(0, Math.round(updates.consultationFeeInr))),
      dailyRevenueTargetInr: Math.min(1000000, Math.max(0, Math.round(updates.dailyRevenueTargetInr))),
      upiId: cleanStr(updates.upiId || '', BLUEPRINT_LIMITS.UPI_MAX),
      doctorName: cleanStr(updates.doctorName || '', BLUEPRINT_LIMITS.CLINIC_NAME_MAX),
      morningStart: cleanTime(updates.morningStart),
      morningEnd: cleanTime(updates.morningEnd),
      eveningStart: cleanTime(updates.eveningStart),
      eveningEnd: cleanTime(updates.eveningEnd),
      slotDurationMins: safeDuration,
      workingDays: safeDays,
      acceptingWalkIns: updates.acceptingWalkIns !== false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

const EXPECTED_UPGRADE_AMOUNTS: Record<'pro' | 'growth', Record<'monthly' | 'annual', number>> = {
  pro: { monthly: 1179, annual: 11314 },
  growth: { monthly: 2949, annual: 28306 },
};

export async function submitUpgradeRequest(
  uid: string,
  ownerEmail: string,
  input: {
    clinicId: string;
    clinicName: string;
    orderRef: string;
    requestedPlan: 'pro' | 'growth';
    billingCycle: 'monthly' | 'annual';
    amountInr: number;
    utrNumber: string;
  },
): Promise<string> {
  const cleanUtr = input.utrNumber.trim();
  if (!/^[a-zA-Z0-9_-]{8,32}$/.test(cleanUtr)) {
    throw new Error(
      'Enter a valid 8–32 character UPI Transaction / UTR Reference ID (letters, numbers, - or _).',
    );
  }
  const cleanOrderRef = input.orderRef.trim();
  if (!/^CF-(PRO|GROWTH)-[A-Z0-9]{6,16}$/.test(cleanOrderRef)) {
    throw new Error('Invalid order reference. Generate a fresh UPI checkout intent first.');
  }
  const expectedAmount = EXPECTED_UPGRADE_AMOUNTS[input.requestedPlan][input.billingCycle];
  if (Math.round(input.amountInr) !== expectedAmount) {
    throw new Error('Plan amount mismatch. Refresh the checkout intent and try again.');
  }

  const requestId = makeSafeId('upg');
  const path = `upgradeRequests/${requestId}`;
  try {
    await setDoc(doc(db, 'upgradeRequests', requestId), {
      ownerId: uid,
      clinicId: input.clinicId,
      clinicName: cleanStr(input.clinicName, BLUEPRINT_LIMITS.CLINIC_NAME_MAX),
      ownerEmail: cleanStr(ownerEmail || 'verified-owner@clinicflow', 120),
      orderRef: cleanOrderRef,
      requestedPlan: input.requestedPlan,
      billingCycle: input.billingCycle,
      amountInr: expectedAmount,
      utrNumber: cleanUtr,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return requestId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function reviewUpgradeRequest(
  adminEmail: string,
  request: UpgradeRequestRecord,
  decision: 'approved' | 'rejected',
  reviewNote?: string,
): Promise<void> {
  const path = `upgradeRequests/${request.id}`;
  const cleanNote = cleanStr(reviewNote || '', 200);
  const cleanReviewer = cleanStr(adminEmail || 'admin@clinicflow', 120);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'upgradeRequests', request.id), {
      status: decision,
      reviewedBy: cleanReviewer,
      ...(cleanNote ? { reviewNote: cleanNote } : {}),
      updatedAt: serverTimestamp(),
    });
    if (decision === 'approved') {
      batch.update(doc(db, 'clinics', request.clinicId), {
        plan: request.requestedPlan,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createPatientRecord(
  uid: string,
  clinicId: string,
  input: {
    name: string;
    phone: string;
    age: number;
    gender: PatientGender;
    notes?: string;
  },
): Promise<string> {
  const patientId = makeSafeId('pat');
  const path = `clinics/${clinicId}/patients/${patientId}`;
  const name = cleanStr(input.name, BLUEPRINT_LIMITS.PATIENT_NAME_MAX);
  const phone = cleanStr(input.phone, 20);
  if (name.length < 2) throw new Error('Patient name must be at least 2 characters.');
  if (!BLUEPRINT_LIMITS.PHONE_PATTERN.test(phone)) {
    throw new Error('Enter a valid phone number (6-20 digits).');
  }
  const age = Math.min(130, Math.max(0, Math.round(Number(input.age) || 0)));

  try {
    await setDoc(doc(db, 'clinics', clinicId, 'patients', patientId), {
      ownerId: uid,
      clinicId,
      name,
      phone,
      age,
      gender: input.gender,
      notes: cleanStr(input.notes || '', BLUEPRINT_LIMITS.PATIENT_NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return patientId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createAppointmentToken(
  uid: string,
  clinicId: string,
  input: {
    patientId: string;
    patientName: string;
    patientPhone: string;
    tokenNumber: number;
    scheduledDate: string;
    slotTime: string;
    visitType: VisitCategory;
    chiefComplaint: string;
    feeInr: number;
  },
): Promise<string> {
  const appointmentId = makeSafeId('appt');
  const path = `clinics/${clinicId}/appointments/${appointmentId}`;
  const scheduledDate = BLUEPRINT_LIMITS.DATE_PATTERN.test(input.scheduledDate)
    ? input.scheduledDate
    : getTodayIsoDate();

  try {
    await setDoc(doc(db, 'clinics', clinicId, 'appointments', appointmentId), {
      ownerId: uid,
      clinicId,
      patientId: input.patientId,
      patientName: cleanStr(input.patientName, BLUEPRINT_LIMITS.PATIENT_NAME_MAX),
      patientPhone: cleanStr(input.patientPhone, 20),
      tokenNumber: Math.min(9999, Math.max(1, Math.round(input.tokenNumber))),
      scheduledDate,
      slotTime: cleanStr(input.slotTime || 'Walk-in', BLUEPRINT_LIMITS.SLOT_TIME_MAX),
      visitType: input.visitType,
      chiefComplaint: cleanStr(input.chiefComplaint, BLUEPRINT_LIMITS.COMPLAINT_MAX),
      status: 'waiting',
      diagnosis: '',
      prescription: '',
      feeInr: Math.min(500000, Math.max(0, Math.round(input.feeInr))),
      paymentStatus: 'pending',
      paymentMethod: input.feeInr > 0 ? 'upi' : 'free',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return appointmentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAppointmentConsultation(
  uid: string,
  clinicId: string,
  appointment: AppointmentRecord,
  updates: {
    status: QueueStage;
    diagnosis?: string;
    prescription?: string;
    vitals?: VitalSignsRecord;
    feeInr?: number;
    paymentStatus?: PaymentState;
    paymentMethod?: PaymentChannel;
  },
): Promise<void> {
  const path = `clinics/${clinicId}/appointments/${appointment.id}`;
  const feeInr = Math.min(
    500000,
    Math.max(0, Math.round(updates.feeInr ?? appointment.feeInr)),
  );
  const paymentStatus = updates.paymentStatus ?? appointment.paymentStatus;
  const paymentMethod = updates.paymentMethod ?? appointment.paymentMethod;
  const cleanVitals =
    updates.vitals !== undefined ? sanitizeVitalSignsRecord(updates.vitals) : undefined;

  try {
    const batch = writeBatch(db);
    const apptRef = doc(db, 'clinics', clinicId, 'appointments', appointment.id);
    batch.update(apptRef, {
      status: updates.status,
      diagnosis: cleanStr(updates.diagnosis ?? appointment.diagnosis ?? '', BLUEPRINT_LIMITS.DIAGNOSIS_MAX),
      prescription: cleanStr(
        updates.prescription ?? appointment.prescription ?? '',
        BLUEPRINT_LIMITS.PRESCRIPTION_MAX,
      ),
      ...(cleanVitals ? { vitals: cleanVitals } : {}),
      feeInr,
      paymentStatus,
      paymentMethod,
      updatedAt: serverTimestamp(),
    });

    if (
      updates.status === 'completed' &&
      paymentStatus === 'paid' &&
      appointment.paymentStatus !== 'paid' &&
      feeInr > 0
    ) {
      const invId = makeSafeId('inv');
      const invCode = `INV-${String(Date.now()).slice(-5)}`;
      batch.set(doc(db, 'clinics', clinicId, 'invoices', invId), {
        ownerId: uid,
        clinicId,
        appointmentId: appointment.id,
        invoiceNumber: invCode,
        patientName: appointment.patientName,
        amountInr: feeInr,
        paymentMethod,
        status: 'paid',
        issuedDate: appointment.scheduledDate || getTodayIsoDate(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function collectPendingPayment(
  uid: string,
  clinicId: string,
  appointment: AppointmentRecord,
  paymentMethod: PaymentChannel,
  feeInr: number,
): Promise<void> {
  const path = `clinics/${clinicId}/appointments/${appointment.id}`;
  const cleanFee = Math.min(500000, Math.max(0, Math.round(feeInr)));
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'clinics', clinicId, 'appointments', appointment.id), {
      paymentStatus: 'paid',
      paymentMethod,
      feeInr: cleanFee,
      updatedAt: serverTimestamp(),
    });
    if (cleanFee > 0) {
      const invId = makeSafeId('inv');
      batch.set(doc(db, 'clinics', clinicId, 'invoices', invId), {
        ownerId: uid,
        clinicId,
        appointmentId: appointment.id,
        invoiceNumber: `INV-${String(Date.now()).slice(-5)}`,
        patientName: appointment.patientName,
        amountInr: cleanFee,
        paymentMethod,
        status: 'paid',
        issuedDate: appointment.scheduledDate || getTodayIsoDate(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markInvoiceRefunded(
  clinicId: string,
  invoiceId: string,
  refundReason: string,
): Promise<void> {
  const path = `clinics/${clinicId}/invoices/${invoiceId}`;
  const cleanReason = cleanStr(refundReason, 200);
  if (cleanReason.length < 3) {
    throw new Error('Please provide a refund reason (at least 3 characters).');
  }
  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'invoices', invoiceId), {
      status: 'refunded',
      refundReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createExamTemplate(
  uid: string,
  clinicId: string,
  input: ExamTemplateDraft,
): Promise<string> {
  const templateId = makeSafeId('tpl');
  const path = `clinics/${clinicId}/examTemplates/${templateId}`;
  const title = cleanStr(input.title, BLUEPRINT_LIMITS.TEMPLATE_TITLE_MAX);
  if (title.length < 2) {
    throw new Error('Template title must be at least 2 characters.');
  }

  try {
    await setDoc(doc(db, 'clinics', clinicId, 'examTemplates', templateId), {
      ownerId: uid,
      clinicId,
      title,
      shorthandTag: cleanStr(input.shorthandTag, BLUEPRINT_LIMITS.TEMPLATE_TAG_MAX),
      complaintText: cleanStr(input.complaintText, BLUEPRINT_LIMITS.COMPLAINT_MAX),
      vitalsSnippet: cleanStr(input.vitalsSnippet, BLUEPRINT_LIMITS.VITALS_MAX),
      diagnosisSnippet: cleanStr(input.diagnosisSnippet, BLUEPRINT_LIMITS.DIAGNOSIS_MAX),
      rxSnippet: cleanStr(input.rxSnippet, BLUEPRINT_LIMITS.PRESCRIPTION_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return templateId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateExamTemplate(
  clinicId: string,
  templateId: string,
  input: ExamTemplateDraft,
): Promise<void> {
  const path = `clinics/${clinicId}/examTemplates/${templateId}`;
  const title = cleanStr(input.title, BLUEPRINT_LIMITS.TEMPLATE_TITLE_MAX);
  if (title.length < 2) {
    throw new Error('Template title must be at least 2 characters.');
  }

  try {
    await updateDoc(doc(db, 'clinics', clinicId, 'examTemplates', templateId), {
      title,
      shorthandTag: cleanStr(input.shorthandTag, BLUEPRINT_LIMITS.TEMPLATE_TAG_MAX),
      complaintText: cleanStr(input.complaintText, BLUEPRINT_LIMITS.COMPLAINT_MAX),
      vitalsSnippet: cleanStr(input.vitalsSnippet, BLUEPRINT_LIMITS.VITALS_MAX),
      diagnosisSnippet: cleanStr(input.diagnosisSnippet, BLUEPRINT_LIMITS.DIAGNOSIS_MAX),
      rxSnippet: cleanStr(input.rxSnippet, BLUEPRINT_LIMITS.PRESCRIPTION_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteExamTemplate(clinicId: string, templateId: string): Promise<void> {
  const path = `clinics/${clinicId}/examTemplates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'clinics', clinicId, 'examTemplates', templateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedStarterExamTemplates(
  uid: string,
  clinicId: string,
): Promise<void> {
  const path = `clinics/${clinicId}/examTemplates`;
  try {
    const batch = writeBatch(db);
    for (const tpl of STARTER_EXAM_TEMPLATES) {
      const tplId = makeSafeId('tpl');
      batch.set(doc(db, 'clinics', clinicId, 'examTemplates', tplId), {
        ownerId: uid,
        clinicId,
        title: cleanStr(tpl.title, BLUEPRINT_LIMITS.TEMPLATE_TITLE_MAX),
        shorthandTag: cleanStr(tpl.shorthandTag, BLUEPRINT_LIMITS.TEMPLATE_TAG_MAX),
        complaintText: cleanStr(tpl.complaintText, BLUEPRINT_LIMITS.COMPLAINT_MAX),
        vitalsSnippet: cleanStr(tpl.vitalsSnippet, BLUEPRINT_LIMITS.VITALS_MAX),
        diagnosisSnippet: cleanStr(tpl.diagnosisSnippet, BLUEPRINT_LIMITS.DIAGNOSIS_MAX),
        rxSnippet: cleanStr(tpl.rxSnippet, BLUEPRINT_LIMITS.PRESCRIPTION_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
