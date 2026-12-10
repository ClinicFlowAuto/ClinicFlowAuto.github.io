import type { Timestamp } from 'firebase/firestore';

export type SubscriptionPlan = 'free' | 'pro' | 'growth';
export type VisitCategory = 'walk-in' | 'scheduled' | 'teleconsult';
export type QueueStage = 'waiting' | 'in-consult' | 'completed' | 'cancelled';
export type PaymentState = 'pending' | 'paid';
export type PaymentChannel = 'upi' | 'cash' | 'card' | 'free';
export type PatientGender = 'Female' | 'Male' | 'Other';
export type WeekdayCode = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface ClinicRecord {
  id: string;
  ownerId: string;
  name: string;
  specialty: string;
  city: string;
  plan: SubscriptionPlan;
  dailyRevenueTargetInr: number;
  consultationFeeInr: number;
  upiId?: string;
  doctorName?: string;
  morningStart?: string;
  morningEnd?: string;
  eveningStart?: string;
  eveningEnd?: string;
  slotDurationMins?: 10 | 15 | 20 | 30;
  workingDays?: WeekdayCode[];
  acceptingWalkIns?: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PatientRecord {
  id: string;
  ownerId: string;
  clinicId: string;
  name: string;
  phone: string;
  age: number;
  gender: PatientGender;
  notes?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface VitalSignsRecord {
  bpSystolic?: number;
  bpDiastolic?: number;
  pulseBpm?: number;
  spo2Pct?: number;
  tempF?: number;
  weightKg?: number;
  heightCm?: number;
  bmi?: number;
}

export interface AppointmentRecord {
  id: string;
  ownerId: string;
  clinicId: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  tokenNumber: number;
  scheduledDate: string;
  slotTime: string;
  visitType: VisitCategory;
  chiefComplaint?: string;
  status: QueueStage;
  diagnosis?: string;
  prescription?: string;
  vitals?: VitalSignsRecord;
  feeInr: number;
  paymentStatus: PaymentState;
  paymentMethod: PaymentChannel;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface InvoiceRecord {
  id: string;
  ownerId: string;
  clinicId: string;
  appointmentId: string;
  invoiceNumber: string;
  patientName: string;
  amountInr: number;
  paymentMethod: PaymentChannel;
  status: 'paid' | 'refunded';
  refundReason?: string;
  issuedDate: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ExamTemplateRecord {
  id: string;
  ownerId: string;
  clinicId: string;
  title: string;
  shorthandTag?: string;
  complaintText?: string;
  vitalsSnippet?: string;
  diagnosisSnippet?: string;
  rxSnippet?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface TierSummary {
  id: SubscriptionPlan;
  name: string;
  audience: string;
  monthlyPriceInr: number;
  annualMonthlyPriceInr: number;
  dailyQueueLimit: number | null;
  staffSeats: number;
  features: string[];
  limits: {
    whatsappReminders: string;
    billingInvoices: string;
    analyticsDepth: string;
  };
}

export interface HostingCheckItem {
  id: string;
  label: string;
  file: string;
  present: boolean;
  cost: string;
}

export type UpgradeRequestStatus = 'pending' | 'approved' | 'rejected';

export interface UpgradeRequestRecord {
  id: string;
  ownerId: string;
  clinicId: string;
  clinicName: string;
  ownerEmail: string;
  orderRef: string;
  requestedPlan: 'pro' | 'growth';
  billingCycle: 'monthly' | 'annual';
  amountInr: number;
  utrNumber: string;
  status: UpgradeRequestStatus;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CheckoutIntentPayload {
  orderRef: string;
  clinicId: string;
  ownerUid: string;
  planId: 'pro' | 'growth';
  planName: string;
  billingCycle: 'monthly' | 'annual';
  subtotalInr: number;
  gstInr: number;
  totalInr: number;
  upiIntentUrl: string;
  checkoutToken?: string;
  createdAt: string;
}
