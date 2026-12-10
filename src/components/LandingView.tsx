import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  FileText,
  IndianRupee,
  MessageSquare,
  ShieldCheck,
  Terminal,
  Users,
} from 'lucide-react';
import { DEFAULT_DEPLOY_CHECKS, isStaticPagesHost } from '../lib/staticFallbacks';
import type { HostingCheckItem, TierSummary } from '../types/clinic';

interface LandingViewProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

const FALLBACK_PLANS: TierSummary[] = [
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

export function LandingView({ onSignIn, signingIn, authError }: LandingViewProps) {
  const [plans, setPlans] = useState<TierSummary[]>(FALLBACK_PLANS);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [deployChecks, setDeployChecks] = useState<HostingCheckItem[]>(DEFAULT_DEPLOY_CHECKS);
  const [proCount, setProCount] = useState<number>(21);
  const [growthCount, setGrowthCount] = useState<number>(4);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [suiteImgFailed, setSuiteImgFailed] = useState(false);
  const [docImgFailed, setDocImgFailed] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  useEffect(() => {
    if (isStaticPagesHost()) {
      return;
    }

    fetch('/api/plans')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans as TierSummary[]);
        }
      })
      .catch(() => {
        // Fallback plans already populated
      });

    fetch('/api/deploy/blueprint')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.checks)) {
          setDeployChecks(data.checks as HostingCheckItem[]);
        }
      })
      .catch(() => {
        // Non-blocking
      });
  }, []);

  const monthlyRevenue = proCount * 999 + growthCount * 2499;
  const dailyRevenue = Math.round(monthlyRevenue / 30);
  const targetPct = Math.min(250, Math.round((dailyRevenue / 1000) * 100));

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => setCopiedCmd(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#F8FAFC]/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ClinicFlow
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#capabilities"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Queue
            </a>
            <a
              href="#proof"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Billing
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#deploy"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Deploy
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={signingIn}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              {signingIn ? 'Connecting...' : 'Open Clinic'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split Section */}
        <section className="max-w-[1200px] mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <p className="text-xs font-medium text-teal-700 mb-3 tracking-wide">
                  Outpatient Queue · Digital Rx · UPI Ledger
                </p>
                <h1
                  className="font-display font-bold tracking-tight text-slate-900 leading-[1.1] mb-5"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)', textWrap: 'balance' }}
                >
                  Run your clinic OPD without waiting-room chaos.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-[54ch] mb-8">
                  ClinicFlow gives independent doctors and polyclinics a live walk-in token queue,
                  30-second digital prescriptions, one-tap WhatsApp reminders, and UPI collection
                  tracking—free to start and built for sustainable ₹1,000/day SaaS operations.
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
                  >
                    {authError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    disabled={signingIn}
                    className="inline-flex items-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                  >
                    {signingIn ? 'Signing in...' : 'Start Free with Google'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#pricing"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    View Free &amp; Pro Plans
                  </a>
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
                <span>Google-verified login</span>
                <span aria-hidden="true">·</span>
                <span>Zero-cost Firebase &amp; Vercel stack</span>
                <span aria-hidden="true">·</span>
                <span>INR (₹) UPI &amp; CSV ledger</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {!heroImgFailed ? (
                  <img
                    src={`${import.meta.env.BASE_URL}src/assets/images/clinic_hero_reception_1796883819270.jpg`}
                    alt="Modern outpatient clinic reception desk in natural morning daylight"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-100 to-teal-50 text-slate-600">
                    <CalendarClock className="w-10 h-10 text-teal-700 mb-3" />
                    <p className="text-sm font-medium text-slate-800">ClinicFlow OPD Reception</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-column full-width KPI strip directly below hero split */}
          <div className="mt-10 bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <div className="text-xs text-slate-500 mb-1">Starter Plan</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                ₹0 / mo
              </div>
              <div className="text-xs text-slate-600 mt-1">Up to 25 OPD tokens daily</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 mb-1">Clinic Pro Tier</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                ₹999 / mo
              </div>
              <div className="text-xs text-slate-600 mt-1">Unlimited tokens + CSV + WhatsApp</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 mb-1">Daily Revenue Target</div>
              <div className="font-mono text-2xl font-semibold text-teal-700 tabular-nums">
                ₹1,000 / day
              </div>
              <div className="text-xs text-slate-600 mt-1">₹30,000 / month recurring benchmark</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 mb-1">Break-Even Hosting</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                ₹0 / mo
              </div>
              <div className="text-xs text-slate-600 mt-1">GitHub + Vercel / Render / Firebase</div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento (01-04) */}
        <section id="capabilities" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-slate-200">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-3">
              Designed around how an Indian OPD actually runs
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              No bloated hospital ERP menus. Reception checks in patients in four seconds; doctors
              finish notes and collect UPI fees in two clicks.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <span className="font-mono text-xs font-medium text-teal-700">01. Live Token Queue</span>
                  <Users className="w-4 h-4 text-slate-400" />
                </div>
                <h3 className="font-display text-xl font-semibold text-slate-900 mb-2">
                  Walk-ins, scheduled slots, and teleconsults in one sequence
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-6">
                  Assign sequential tokens (#01, #02, #03), filter Waiting vs. In Consult, and
                  advance patients with zero double-entry. Real-time Firestore sync keeps reception
                  and doctor cabins aligned instantly.
                </p>
              </div>
              <div className="border-t border-slate-100 pt-4 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">4 sec</div>
                  <div className="text-slate-500">Token check-in</div>
                </div>
                <div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">25 / day</div>
                  <div className="text-slate-500">Included free</div>
                </div>
                <div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums">Live</div>
                  <div className="text-slate-500">Multi-tab sync</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                {!suiteImgFailed ? (
                  <img
                    src={`${import.meta.env.BASE_URL}src/assets/images/clinic_consultation_suite_1796883818291.jpg`}
                    alt="Doctor consultation room with minimalist desk and daylight window"
                    referrerPolicy="no-referrer"
                    onError={() => setSuiteImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-100">
                    <FileText className="w-8 h-8 text-teal-700" />
                  </div>
                )}
              </div>
              <div className="p-6">
                <div className="font-mono text-xs font-medium text-teal-700 mb-1">
                  02. 30-Second Digital Rx
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 mb-1.5">
                  Diagnosis, prescription &amp; fee settled in one drawer
                </h3>
                <p className="text-sm text-slate-600">
                  Capture chief complaint, diagnosis, and prescription notes directly on the token
                  and issue a paid receipt atomically.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-7">
              <div className="flex items-center justify-between gap-4 mb-3">
                <span className="font-mono text-xs font-medium text-teal-700">
                  03. Instant UPI &amp; Cash Ledger
                </span>
                <IndianRupee className="w-4 h-4 text-slate-400" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900 mb-2">
                Track daily collections against your ₹1,000/day benchmark
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every completed paid visit generates an immutable receipt split across UPI, Cash,
                and Card, with one-click CSV export for your CA.
              </p>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-7">
              <div className="flex items-center justify-between gap-4 mb-3">
                <span className="font-mono text-xs font-medium text-teal-700">
                  04. One-Tap WhatsApp Reminders
                </span>
                <MessageSquare className="w-4 h-4 text-slate-400" />
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900 mb-2">
                Zero per-SMS API fees using pre-filled WhatsApp links
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Send formatted token numbers and slot reminders directly through WhatsApp Web or
                mobile with zero third-party messaging gateway cost.
              </p>
            </div>
          </div>
        </section>

        {/* Proof & Practitioner Outcome */}
        <section id="proof" className="max-w-[1200px] mx-auto px-6 py-12 border-t border-slate-200">
          <div className="bg-white border border-slate-200 rounded-xl p-7 lg:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4 flex items-center gap-4">
              <div className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0">
                {!docImgFailed ? (
                  <img
                    src={`${import.meta.env.BASE_URL}src/assets/images/doctor_avatar_primary_1796883820387.jpg`}
                    alt="Dr. Rajesh Kumar, MD"
                    referrerPolicy="no-referrer"
                    onError={() => setDocImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-teal-700 font-semibold">
                    RK
                  </div>
                )}
              </div>
              <div>
                <div className="font-display font-semibold text-slate-900">Dr. Rajesh Kumar, MD</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Aarogya Family Clinic · Pune
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 lg:border-l lg:border-slate-200 lg:pl-8">
              <p className="text-base text-slate-700 leading-relaxed mb-4">
                &ldquo;We replaced paper token slips and scattered UPI screenshots with ClinicFlow.
                Morning check-ins dropped from 3 minutes to under 20 seconds, and unbilled follow-up
                leakage fell to zero within two weeks.&rdquo;
              </p>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 font-mono tabular-nums">
                <span>+38% faster OPD turnover</span>
                <span aria-hidden="true">·</span>
                <span>0 unrecorded UPI visits</span>
                <span aria-hidden="true">·</span>
                <span>42 daily tokens managed</span>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing + INR 1,000/day Revenue Engine */}
        <section id="pricing" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-2">
                Free + Premium SaaS model built for ₹1,000/day
              </h2>
              <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
                Acquire solo clinics on Starter Free, then convert high-volume practices to Clinic
                Pro (₹999/mo) and Multi-Specialty Growth (₹2,499/mo).
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg shrink-0 self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  billingCycle === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  billingCycle === 'annual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
            {plans.map((plan) => {
              const price =
                billingCycle === 'annual' ? plan.annualMonthlyPriceInr : plan.monthlyPriceInr;
              const isHighlighted = plan.id === 'pro';
              return (
                <div
                  key={plan.id}
                  className={`bg-white rounded-xl p-7 flex flex-col justify-between border ${
                    isHighlighted ? 'border-teal-700 ring-1 ring-teal-700/15' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium text-teal-700 mb-1">{plan.audience}</div>
                    <h3 className="font-display text-xl font-bold text-slate-900 mb-4">
                      {plan.name}
                    </h3>
                    <div className="flex items-baseline gap-1.5 mb-6">
                      <span className="font-mono text-3xl font-bold text-slate-900 tabular-nums">
                        ₹{price.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs text-slate-500">/ clinic / month</span>
                    </div>

                    <div className="border-t border-slate-100 pt-4 mb-6 space-y-2.5 text-xs text-slate-600">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Daily OPD Queue</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {plan.dailyQueueLimit ? `${plan.dailyQueueLimit} tokens` : 'Unlimited'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Staff Seats</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {plan.staffSeats} {plan.staffSeats === 1 ? 'seat' : 'seats'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">WhatsApp Reminders</span>
                        <span className="font-medium text-slate-900 text-right">
                          {plan.limits.whatsappReminders}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Billing Ledger</span>
                        <span className="font-medium text-slate-900 text-right">
                          {plan.limits.billingInvoices}
                        </span>
                      </div>
                    </div>

                    <ul className="space-y-2.5 mb-8">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-700">
                          <Check className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    disabled={signingIn}
                    className={`w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      isHighlighted
                        ? 'bg-teal-700 text-white hover:bg-teal-800'
                        : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    }`}
                  >
                    {plan.id === 'free' ? 'Start Free Workspace' : `Choose ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Interactive ₹1,000/day Unit Economics Calculator */}
          <div className="bg-white border border-slate-200 rounded-xl p-7 lg:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 mb-1">
                    ₹1,000/day Revenue Target Simulator
                  </h3>
                  <p className="text-sm text-slate-600">
                    Model your SaaS mix to cross ₹30,000/month (₹1,000/day) with zero server
                    infrastructure cost.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1.5">
                      <label htmlFor="pro-slider" className="font-medium text-slate-700">
                        Clinic Pro Subscribers (₹999/mo)
                      </label>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {proCount} clinics
                      </span>
                    </div>
                    <input
                      id="pro-slider"
                      type="range"
                      min={0}
                      max={60}
                      value={proCount}
                      onChange={(e) => setProCount(Number(e.target.value))}
                      className="w-full accent-teal-700 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-sm mb-1.5">
                      <label htmlFor="growth-slider" className="font-medium text-slate-700">
                        Growth Subscribers (₹2,499/mo)
                      </label>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {growthCount} clinics
                      </span>
                    </div>
                    <input
                      id="growth-slider"
                      type="range"
                      min={0}
                      max={20}
                      value={growthCount}
                      onChange={(e) => setGrowthCount(Number(e.target.value))}
                      className="w-full accent-teal-700 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-6">
                <div className="grid grid-cols-2 gap-4 mb-5">
                  <div>
                    <div className="text-xs text-slate-500 mb-1">Daily Run Rate</div>
                    <div className="font-mono text-2xl font-bold text-teal-700 tabular-nums">
                      ₹{dailyRevenue.toLocaleString('en-IN')} / day
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 mb-1">Monthly Recurring (MRR)</div>
                    <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      ₹{monthlyRevenue.toLocaleString('en-IN')} / mo
                    </div>
                  </div>
                </div>

                <div className="mb-2 flex justify-between text-xs">
                  <span className="text-slate-600 font-medium">Progress toward ₹1,000/day goal</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {targetPct}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-700 transition-all duration-200"
                    style={{ width: `${Math.min(100, targetPct)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-3">
                  At 21 Pro + 4 Growth clinics on free hosting tiers, gross margin exceeds 98%.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* GitHub + Zero-Cost Hosting Readiness */}
        <section id="deploy" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-slate-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-teal-700 mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>GitHub + Zero-Cost Hosting Ready</span>
              </div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 mb-3">
                Deploy from GitHub at ₹0/month
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-5">
                Every configuration file needed for zero-cost production hosting is bundled right in
                the repository: GitHub Pages (ClinicFlowAuto.github.io), Vercel Hobby, Render Free
                Web Service, Firebase Spark Firestore, and GitHub Actions CI.
              </p>
              <div className="bg-slate-900 text-slate-100 rounded-xl p-4 font-mono text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 overflow-x-auto">
                  <Terminal className="w-4 h-4 text-teal-400 shrink-0" />
                  <span className="whitespace-nowrap">npm install &amp;&amp; npm run build &amp;&amp; npm start</span>
                </div>
                <button
                  type="button"
                  onClick={() => void copyCommand('npm install && npm run build && npm start')}
                  aria-label="Copy build and start command"
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0"
                >
                  {copiedCmd ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {(deployChecks.length > 0
                ? deployChecks
                : [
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
                  ]
              ).map((item) => (
                <div key={item.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{item.label}</div>
                    <div className="font-mono text-xs text-slate-500 mt-0.5">{item.file}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                      {item.cost}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {item.present ? 'Configured' : 'Pending'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="font-display font-semibold text-slate-900">ClinicFlow</div>
          <div>Free + Premium Outpatient Clinic SaaS · Built for GitHub &amp; Zero-Cost Hosting</div>
        </div>
      </footer>
    </div>
  );
}
