import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function readFirebaseConfig(): FirebaseClientConfig {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseClientConfig;
    }
  } catch {
    // Fallback to env var when deployed externally without local JSON
  }
  return {
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || '',
    firestoreDatabaseId: process.env.VITE_FIRESTORE_DATABASE_ID || '',
  };
}

const firebaseConfig = readFirebaseConfig();

// --- Firebase ID Token Verification (No IAM / Admin SDK Required) ---
interface VerifiedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  user?: VerifiedUser;
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${resp.status})`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }

  const projectId = firebaseConfig.projectId;
  if (!projectId) {
    throw new Error('Firebase projectId is not configured');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at invalid');
  }
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Signing certificate not found');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureValid = verifier.verify(certPem, decodeBase64Url(signatureB64));
  if (!signatureValid) {
    throw new Error('Invalid token signature');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : null,
    emailVerified: payload.email_verified === true,
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer authorization token' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) {
    res.status(401).json({ error: 'Invalid authorization token' });
    return;
  }
  try {
    const user = await verifyFirebaseIdToken(token);
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Verified email required' });
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Token verification failed',
    });
  }
}

// --- Business Pricing & Revenue Configuration (Free + Premium, INR 1,000/day Goal) ---
interface PlanDefinition {
  id: 'free' | 'pro' | 'growth';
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

const PLANS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Starter',
    audience: 'For solo practitioners getting started',
    monthlyPriceInr: 299,
    annualMonthlyPriceInr: 239,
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

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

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

const BILLING_SIGNING_SECRET =
  process.env.CLINICFLOW_BILLING_SECRET || crypto.randomBytes(32).toString('hex');

interface CheckoutTokenClaims {
  orderRef: string;
  clinicId: string;
  ownerUid: string;
  planId: 'pro' | 'growth';
  billingCycle: 'monthly' | 'annual';
  totalInr: number;
  exp: number;
}

function signCheckoutToken(claims: CheckoutTokenClaims): string {
  const payloadB64 = Buffer.from(JSON.stringify(claims), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', BILLING_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyCheckoutToken(token: string): CheckoutTokenClaims {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new Error('Malformed checkout token');
  }
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', BILLING_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new Error('Invalid checkout token signature');
  }

  const claims = JSON.parse(
    Buffer.from(payloadB64, 'base64url').toString('utf-8'),
  ) as CheckoutTokenClaims;
  if (!claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error('Checkout session expired — generate a new payment intent');
  }
  return claims;
}

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf;
      },
    }),
  );

  // Public Health Endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'ClinicFlow API',
      firebaseConfigured: Boolean(firebaseConfig.projectId && firebaseConfig.firestoreDatabaseId),
      timestamp: new Date().toISOString(),
    });
  });

  // Public Free + Premium Pricing & INR 1,000/day Unit Economics Endpoint
  app.get('/api/plans', (_req: Request, res: Response) => {
    const dailyTargetInr = 1000;
    const monthlyTargetInr = dailyTargetInr * 30;
    res.json({
      currency: 'INR',
      dailyTargetInr,
      monthlyTargetInr,
      plans: PLANS,
      unitEconomics: {
        proClinicsNeeded: Math.ceil(monthlyTargetInr / 999),
        blendedExample: {
          proClinics: 21,
          growthClinics: 4,
          monthlyRevenueInr: 21 * 999 + 4 * 2499,
          dailyAverageInr: Math.round((21 * 999 + 4 * 2499) / 30),
        },
      },
    });
  });

  // Public GitHub + Zero-Cost Hosting Readiness Checklist
  app.get('/api/deploy/blueprint', (_req: Request, res: Response) => {
    const checks = [
      {
        id: 'github-pages',
        label: 'GitHub Pages (ClinicFlowAuto.github.io Auto-Deploy)',
        file: '.github/workflows/deploy-pages.yml',
        present: fs.existsSync(path.resolve(__dirname, '.github/workflows/deploy-pages.yml')),
        cost: '₹0 / month',
      },
      {
        id: 'vercel',
        label: 'Vercel Hobby (Zero-Cost Frontend + Serverless)',
        file: 'vercel.json',
        present: fs.existsSync(path.resolve(__dirname, 'vercel.json')),
        cost: '₹0 / month',
      },
      {
        id: 'render',
        label: 'Render Free Web Service (Express + Vite Build)',
        file: 'render.yaml',
        present: fs.existsSync(path.resolve(__dirname, 'render.yaml')),
        cost: '₹0 / month',
      },
      {
        id: 'firebase',
        label: 'Firebase Spark Tier (Firestore + Google Auth)',
        file: 'firebase-applet-config.json',
        present: fs.existsSync(path.resolve(__dirname, 'firebase-applet-config.json')),
        cost: '₹0 / month (50k reads/day)',
      },
      {
        id: 'github-ci',
        label: 'GitHub Actions CI (TypeScript + Rules Lint + Build)',
        file: '.github/workflows/ci.yml',
        present: fs.existsSync(path.resolve(__dirname, '.github/workflows/ci.yml')),
        cost: '₹0 / month (Public Repo)',
      },
    ];
    res.json({
      repositoryReady: checks.every((c) => c.present),
      checks,
      commands: {
        cloneAndRun: 'npm install && npm run build && npm start',
        lintRules: 'npx eslint firestore.rules',
      },
    });
  });

  // Authenticated: Generate Premium Upgrade Checkout Intent (UPI + Order Reference)
  app.post('/api/billing/checkout-intent', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const clinicId = typeof body.clinicId === 'string' ? body.clinicId.trim() : '';
    const planId = body.planId === 'pro' || body.planId === 'growth' ? body.planId : null;
    const cycle = body.billingCycle === 'annual' ? 'annual' : 'monthly';

    if (!VALID_ID_REGEX.test(clinicId)) {
      res.status(400).json({ error: 'Valid clinicId is required' });
      return;
    }
    if (!planId) {
      res.status(400).json({ error: 'Choose pro or growth plan for checkout' });
      return;
    }

    const plan = PLANS.find((p) => p.id === planId)!;
    const monthlyUnit = cycle === 'annual' ? plan.annualMonthlyPriceInr : plan.monthlyPriceInr;
    const subtotalInr = cycle === 'annual' ? monthlyUnit * 12 : monthlyUnit;
    const gstInr = Math.round(subtotalInr * 0.18);
    const totalInr = subtotalInr + gstInr;

    const orderRef = `CF-${plan.id.toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const merchantVpa = process.env.CLINICFLOW_MERCHANT_UPI || 'clinicflow@upi';
    const upiParams = new URLSearchParams({
      pa: merchantVpa,
      pn: 'ClinicFlow',
      tr: orderRef,
      tn: `${plan.name} (${cycle})`,
      am: String(totalInr),
      cu: 'INR',
    });

    const checkoutToken = signCheckoutToken({
      orderRef,
      clinicId,
      ownerUid: req.user!.uid,
      planId,
      billingCycle: cycle,
      totalInr,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    res.json({
      orderRef,
      clinicId,
      ownerUid: req.user!.uid,
      planId: plan.id,
      planName: plan.name,
      billingCycle: cycle,
      subtotalInr,
      gstInr,
      totalInr,
      upiIntentUrl: `upi://pay?${upiParams.toString()}`,
      checkoutToken,
      createdAt: new Date().toISOString(),
    });
  });

  // Authenticated: Verify Checkout Token & Payment Proof (UTR or Gateway Signature)
  app.post('/api/billing/verify-payment', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const checkoutToken = typeof body.checkoutToken === 'string' ? body.checkoutToken.trim() : '';
    const clinicId = typeof body.clinicId === 'string' ? body.clinicId.trim() : '';
    const utrNumber = typeof body.utrNumber === 'string' ? body.utrNumber.trim() : '';
    const razorpayOrderId = typeof body.razorpayOrderId === 'string' ? body.razorpayOrderId.trim() : '';
    const razorpayPaymentId =
      typeof body.razorpayPaymentId === 'string' ? body.razorpayPaymentId.trim() : '';
    const razorpaySignature =
      typeof body.razorpaySignature === 'string' ? body.razorpaySignature.trim() : '';

    if (!checkoutToken) {
      res.status(400).json({ error: 'Signed checkoutToken is required' });
      return;
    }

    let claims: CheckoutTokenClaims;
    try {
      claims = verifyCheckoutToken(checkoutToken);
    } catch (err) {
      res.status(403).json({ error: err instanceof Error ? err.message : 'Invalid checkout token' });
      return;
    }

    if (claims.ownerUid !== req.user!.uid || claims.clinicId !== clinicId) {
      res.status(403).json({ error: 'Checkout token does not match authenticated clinic owner' });
      return;
    }

    // Optional Razorpay cryptographic signature verification if gateway credentials are configured
    if (razorpayOrderId && razorpayPaymentId && razorpaySignature) {
      const rzpSecret = process.env.RAZORPAY_KEY_SECRET;
      if (!rzpSecret) {
        res.status(503).json({ error: 'Payment gateway secret is not configured on server' });
        return;
      }
      const expectedHex = crypto
        .createHmac('sha256', rzpSecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest('hex');
      const sigBuf = Buffer.from(razorpaySignature, 'utf-8');
      const expBuf = Buffer.from(expectedHex, 'utf-8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.status(401).json({ error: 'Invalid payment gateway signature' });
        return;
      }
      res.json({
        verified: true,
        mode: 'gateway_signature',
        orderRef: claims.orderRef,
        planId: claims.planId,
        billingCycle: claims.billingCycle,
        totalInr: claims.totalInr,
        utrNumber: razorpayPaymentId,
      });
      return;
    }

    if (!/^[a-zA-Z0-9_-]{8,32}$/.test(utrNumber)) {
      res.status(400).json({ error: 'Valid 8-32 character UPI UTR / transaction reference is required' });
      return;
    }

    res.json({
      verified: false,
      mode: 'pending_admin_verification',
      orderRef: claims.orderRef,
      planId: claims.planId,
      billingCycle: claims.billingCycle,
      totalInr: claims.totalInr,
      utrNumber,
    });
  });

  // Payment Gateway Webhook: Cryptographic Signature Verification (Razorpay)
  app.post('/api/webhooks/razorpay', (req: RawBodyRequest, res: Response) => {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      res.status(503).json({ error: 'Webhook verification secret not configured' });
      return;
    }

    const signatureHeader = req.headers['x-razorpay-signature'];
    const signature = typeof signatureHeader === 'string' ? signatureHeader.trim() : '';
    const rawBody = req.rawBody;

    if (!signature || !rawBody) {
      res.status(401).json({ error: 'Missing webhook signature or payload' });
      return;
    }

    const expectedHex = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf-8');
    const expBuf = Buffer.from(expectedHex, 'utf-8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    const event = req.body as { event?: string; payload?: { payment?: { entity?: { id?: string } } } };
    res.json({
      received: true,
      event: typeof event?.event === 'string' ? event.event : 'unknown',
      paymentId: event?.payload?.payment?.entity?.id || null,
    });
  });

  // Authenticated: Format Sanitized WhatsApp Queue / Appointment Reminder
  app.post('/api/whatsapp/format-reminder', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const patientName = sanitizeText(body.patientName, 80);
    const patientPhone = sanitizeText(body.patientPhone, 20).replace(/[^0-9+]/g, '');
    const clinicName = sanitizeText(body.clinicName, 80);
    const slotTime = sanitizeText(body.slotTime, 24);
    const scheduledDate = sanitizeText(body.scheduledDate, 16);
    const tokenNumber = Number(body.tokenNumber);

    if (patientName.length < 2 || clinicName.length < 2 || !Number.isFinite(tokenNumber)) {
      res.status(400).json({ error: 'Valid patientName, clinicName, and tokenNumber are required' });
      return;
    }

    const digitsOnly = patientPhone.replace(/\D/g, '');
    const normalizedPhone =
      digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly.length >= 11 ? digitsOnly : '';

    const message = [
      `Hello ${patientName},`,
      `Your appointment at ${clinicName} is confirmed.`,
      `Token: #${Math.floor(tokenNumber)} | Date: ${scheduledDate || 'Today'} | Slot: ${slotTime || 'OPD Queue'}.`,
      `Reply if you need to reschedule.`,
    ].join('\n');

    const waUrl = normalizedPhone
      ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    res.json({
      message,
      waUrl,
      normalizedPhone: normalizedPhone || null,
    });
  });

  // Authenticated: Format Sanitized WhatsApp Rx & OPD Visit Summary Link
  app.post('/api/whatsapp/format-visit-summary', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const patientName = sanitizeText(body.patientName, 80);
    const patientPhone = sanitizeText(body.patientPhone, 20).replace(/[^0-9+]/g, '');
    const clinicName = sanitizeText(body.clinicName, 80);
    const clinicCity = sanitizeText(body.clinicCity, 60);
    const clinicUpiId = sanitizeText(body.clinicUpiId, 80);
    const slotTime = sanitizeText(body.slotTime, 24);
    const scheduledDate = sanitizeText(body.scheduledDate, 16);
    const visitType = sanitizeText(body.visitType, 20);
    const chiefComplaint = sanitizeText(body.chiefComplaint, 240);
    const diagnosis = sanitizeMultilineText(body.diagnosis, 500);
    const prescription = sanitizeMultilineText(body.prescription, 1000);
    const paymentStatus = body.paymentStatus === 'paid' ? 'Paid' : 'Pending';
    const paymentMethod = sanitizeText(body.paymentMethod, 16).toUpperCase() || 'UPI';
    const tokenNumber = Number(body.tokenNumber);
    const feeInr = Math.max(0, Math.round(Number(body.feeInr) || 0));

    if (patientName.length < 2 || clinicName.length < 2 || !Number.isFinite(tokenNumber)) {
      res.status(400).json({ error: 'Valid patientName, clinicName, and tokenNumber are required' });
      return;
    }

    const digitsOnly = patientPhone.replace(/\D/g, '');
    const normalizedPhone =
      digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly.length >= 11 ? digitsOnly : '';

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

    res.json({
      message,
      waUrl,
      normalizedPhone: normalizedPhone || null,
    });
  });

  // Authenticated: Daily ₹1,000/day Revenue Pacing & CSV Export
  app.post('/api/reports/daily-summary', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const revenueInr = Number(body.revenueInr);
    const dailyTargetInr = Number(body.dailyTargetInr) || 1000;
    const completedCount = Number(body.completedCount) || 0;
    const totalCount = Number(body.totalCount) || 0;

    if (!Number.isFinite(revenueInr) || revenueInr < 0 || dailyTargetInr <= 0) {
      res.status(400).json({ error: 'Invalid revenue metrics' });
      return;
    }

    const pct = Math.min(999, Math.round((revenueInr / dailyTargetInr) * 100));
    const remainingInr = Math.max(0, dailyTargetInr - revenueInr);
    const projectedMonthlyInr = Math.round(revenueInr * 30);

    res.json({
      revenueInr,
      dailyTargetInr,
      pctOfDailyTarget: pct,
      remainingInr,
      projectedMonthlyInr,
      completionRate: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
      statusLabel: pct >= 100 ? 'Target Achieved' : pct >= 60 ? 'On Pace' : 'Needs Boost',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ClinicFlow server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClinicFlow server:', err);
  process.exit(1);
});
