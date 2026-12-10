import type {
  CheckoutIntentPayload,
  HostingCheckItem,
  TierSummary,
} from '../types/clinic';

export function isStaticPagesHost(): boolean {
  if (import.meta.env.VITE_STATIC_ONLY === 'true') return true;
  if (typeof window === 'undefined') return false;
  return (
    window.location.hostname.endsWith('.github.io') ||
    window.location.protocol === 'file:'
  );
}

export const DEFAULT_PLANS: TierSummary[] = [
  {
    id: 'free',
    name: 'Starter Free',
    audience: 'For solo practitioners getting started',
    monthlyPriceInr: 0,
    annualMonthlyPriceInr: 0,
    dailyQueueLimit: 25,
    staffSeats: 1,
    features: [
      'Up to 25 OPD tokens per day',
      '1 doctor workspace + patient directory',
      'Digital consultation notes & Rx summary',
      'UPI / Cash receipt tracking',
    ],
    limits: {
      whatsappReminders: 'Manual 1-click template',
      billingInvoices: 'Up to 75 receipts / month',
      analyticsDepth: '7-day revenue snapshot',
    },
  },
  {
    id: 'pro',
    name: 'Clinic Pro',
    audience: 'For busy single clinics scaling daily OPD',
    monthlyPriceInr: 999,
    annualMonthlyPriceInr: 799,
    dailyQueueLimit: null,
    staffSeats: 4,
    features: [
      'Unlimited daily OPD tokens & walk-in queue',
      'WhatsApp token & appointment reminder links',
      'GST-ready CSV exports & daily INR target pacing',
      'Up to 4 reception & doctor staff seats',
    ],
    limits: {
      whatsappReminders: 'Unlimited 1-click WhatsApp links',
      billingInvoices: 'Unlimited receipts + CSV export',
      analyticsDepth: '90-day collection & mode split',
    },
  },
  {
    id: 'growth',
    name: 'Multi-Specialty Growth',
    audience: 'For polyclinics & multi-doctor centers',
    monthlyPriceInr: 2499,
    annualMonthlyPriceInr: 1999,
    dailyQueueLimit: null,
    staffSeats: 15,
    features: [
      'Everything in Clinic Pro, unlimited doctors',
      'Multi-room OPD queue coordination',
      'Custom clinic UPI QR & branded receipts',
      'Priority WhatsApp & Razorpay webhook ready',
    ],
    limits: {
      whatsappReminders: 'Unlimited + follow-up templates',
      billingInvoices: 'Unlimited + full ledger export',
      analyticsDepth: '365-day clinic P&L & cohort telemetry',
    },
  },
];

export const DEFAULT_DEPLOY_CHECKS: HostingCheckItem[] = [
  {
    id: 'github-pages',
    label: 'GitHub Pages (ClinicFlowAuto.github.io Auto-Deploy)',
    file: '.github/workflows/deploy-pages.yml',
    present: true,
    cost: '₹0 / month',
  },
  {
    id: 'vercel',
    label: 'Vercel Hobby (Zero-Cost Frontend + Serverless)',
    file: 'vercel.json',
    present: true,
    cost: '₹0 / month',
  },
  {
    id: 'render',
    label: 'Render Free Web Service (Express + Vite Build)',
    file: 'render.yaml',
    present: true,
    cost: '₹0 / month',
  },
  {
    id: 'firebase',
    label: 'Firebase Spark Tier (Firestore + Google Auth)',
    file: 'firebase-applet-config.json',
    present: true,
    cost: '₹0 / month (50k reads/day)',
  },
  {
    id: 'github-ci',
    label: 'GitHub Actions CI (TypeScript + Rules Lint + Build)',
    file: '.github/workflows/ci.yml',
    present: true,
    cost: '₹0 / month (Public Repo)',
  },
];

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeMultilineText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\r\n?/g, '\n')
    .replace(/[\t\v\f\0-\x08\x0B-\x1F\x7F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeWaPhone(rawPhone: unknown): string {
  const digitsOnly = sanitizeText(rawPhone, 20).replace(/\D/g, '');
  if (digitsOnly.length === 10) return `91${digitsOnly}`;
  if (digitsOnly.length >= 11) return digitsOnly;
  return '';
}

export function buildLocalWhatsAppReminder(input: {
  patientName: string;
  patientPhone?: string;
  clinicName: string;
  slotTime?: string;
  scheduledDate?: string;
  tokenNumber: number;
}): { message: string; waUrl: string } {
  const patientName = sanitizeText(input.patientName, 80);
  const clinicName = sanitizeText(input.clinicName, 80);
  const slotTime = sanitizeText(input.slotTime, 24);
  const scheduledDate = sanitizeText(input.scheduledDate, 16);
  const tokenNumber = Number(input.tokenNumber);

  if (patientName.length < 2 || clinicName.length < 2 || !Number.isFinite(tokenNumber)) {
    throw new Error('Valid patient name, clinic name, and token number are required.');
  }

  const normalizedPhone = normalizeWaPhone(input.patientPhone);
  const message = [
    `Hello ${patientName},`,
    `Your appointment at ${clinicName} is confirmed.`,
    `Token: #${Math.floor(tokenNumber)} | Date: ${scheduledDate || 'Today'} | Slot: ${slotTime || 'OPD Queue'}.`,
    `Reply if you need to reschedule.`,
  ].join('\n');

  const waUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return { message, waUrl };
}

export function buildLocalWhatsAppVisitSummary(input: {
  patientName: string;
  patientPhone?: string;
  clinicName: string;
  clinicCity?: string;
  clinicUpiId?: string;
  slotTime?: string;
  scheduledDate?: string;
  visitType?: string;
  chiefComplaint?: string;
  diagnosis?: string;
  prescription?: string;
  feeInr?: number;
  paymentStatus?: string;
  paymentMethod?: string;
  tokenNumber: number;
}): { message: string; waUrl: string } {
  const patientName = sanitizeText(input.patientName, 80);
  const clinicName = sanitizeText(input.clinicName, 80);
  const clinicCity = sanitizeText(input.clinicCity, 60);
  const clinicUpiId = sanitizeText(input.clinicUpiId, 80);
  const slotTime = sanitizeText(input.slotTime, 24);
  const scheduledDate = sanitizeText(input.scheduledDate, 16);
  const visitType = sanitizeText(input.visitType, 20);
  const chiefComplaint = sanitizeText(input.chiefComplaint, 240);
  const diagnosis = sanitizeMultilineText(input.diagnosis, 500);
  const prescription = sanitizeMultilineText(input.prescription, 1000);
  const paymentStatus = input.paymentStatus === 'paid' ? 'Paid' : 'Pending';
  const paymentMethod = sanitizeText(input.paymentMethod, 16).toUpperCase() || 'UPI';
  const tokenNumber = Number(input.tokenNumber);
  const feeInr = Math.max(0, Math.round(Number(input.feeInr) || 0));

  if (patientName.length < 2 || clinicName.length < 2 || !Number.isFinite(tokenNumber)) {
    throw new Error('Valid patient name, clinic name, and token number are required.');
  }

  const normalizedPhone = normalizeWaPhone(input.patientPhone);
  const lines: string[] = [
    `*${clinicName}*${clinicCity ? ` (${clinicCity})` : ''}`,
    `*OPD Visit Summary & Digital Rx*`,
    ``,
    `Patient: ${patientName}`,
    `Token: #${String(Math.floor(tokenNumber)).padStart(2, '0')} | Date: ${scheduledDate || 'Today'} | Slot: ${slotTime || 'OPD'}${visitType ? ` (${visitType})` : ''}`,
  ];

  if (chiefComplaint) {
    lines.push(`Chief Complaint: ${chiefComplaint}`);
  }
  if (diagnosis) {
    lines.push(``, `*Assessment / Diagnosis:*`, diagnosis);
  }
  if (prescription) {
    lines.push(``, `*Rx (Prescription):*`, prescription);
  } else {
    lines.push(``, `*Rx (Prescription):*`, `Continue supportive care as advised during consultation.`);
  }

  lines.push(
    ``,
    `Fee: INR ${feeInr.toLocaleString('en-IN')} | Status: ${paymentStatus}${paymentStatus === 'Paid' ? ` (${paymentMethod})` : ''}`,
  );
  if (paymentStatus === 'Pending' && clinicUpiId && feeInr > 0) {
    lines.push(`Clinic UPI: ${clinicUpiId}`);
  }
  lines.push(``, `Get well soon — ${clinicName}`);

  const message = lines.join('\n');
  const waUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  return { message, waUrl };
}

export function buildLocalCheckoutIntent(input: {
  clinicId: string;
  ownerUid: string;
  planId: 'pro' | 'growth';
  billingCycle: 'monthly' | 'annual';
}): CheckoutIntentPayload {
  const plan = DEFAULT_PLANS.find((p) => p.id === input.planId)!;
  const monthlyUnit =
    input.billingCycle === 'annual' ? plan.annualMonthlyPriceInr : plan.monthlyPriceInr;
  const subtotalInr = input.billingCycle === 'annual' ? monthlyUnit * 12 : monthlyUnit;
  const gstInr = Math.round(subtotalInr * 0.18);
  const totalInr = subtotalInr + gstInr;

  const randomHex = Math.floor(10000000 + Math.random() * 90000000)
    .toString(16)
    .toUpperCase()
    .slice(0, 8);
  const orderRef = `CF-${plan.id.toUpperCase()}-${randomHex}`;
  const upiParams = new URLSearchParams({
    pa: 'clinicflow@upi',
    pn: 'ClinicFlow SaaS',
    tr: orderRef,
    tn: `${plan.name} (${input.billingCycle})`,
    am: String(totalInr),
    cu: 'INR',
  });

  return {
    orderRef,
    clinicId: input.clinicId,
    ownerUid: input.ownerUid,
    planId: input.planId,
    planName: plan.name,
    billingCycle: input.billingCycle,
    subtotalInr,
    gstInr,
    totalInr,
    upiIntentUrl: `upi://pay?${upiParams.toString()}`,
    createdAt: new Date().toISOString(),
  };
}
