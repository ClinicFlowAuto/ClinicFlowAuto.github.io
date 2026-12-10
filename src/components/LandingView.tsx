import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  FileText,
  IndianRupee,
  MessageSquare,
  Stethoscope,
  Users,
} from 'lucide-react';
import { isStaticPagesHost } from '../lib/staticFallbacks';
import type { TierSummary } from '../types/clinic';

interface LandingViewProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

const FALLBACK_PLANS: TierSummary[] = [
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
      'Priority WhatsApp & UPI billing support',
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [receptionImgFailed, setReceptionImgFailed] = useState(false);
  const [suiteImgFailed, setSuiteImgFailed] = useState(false);
  const [docImgFailed, setDocImgFailed] = useState(false);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      ['#top', '#capabilities', '#proof', '#pricing', '#workflow', '#deploy'].includes(
        window.location.hash,
      )
    ) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }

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
  }, []);

  const scrollToSection = (sectionId: string) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#F8FAFC]/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => scrollToSection('top')}
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ClinicFlow
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Queue
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('proof')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Outcomes
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Workflow
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={signingIn}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 cursor-pointer"
            >
              {signingIn ? 'Connecting...' : 'Open Clinic'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Split Section */}
        <section className="max-w-[1200px] mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <p className="text-xs font-semibold text-teal-700 mb-3 tracking-wide">
                  Outpatient Queue · Digital Rx · UPI Ledger
                </p>
                <h1
                  className="font-display font-bold tracking-[-0.03em] text-slate-900 leading-[1.06] mb-5"
                  style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.6rem)', textWrap: 'balance' }}
                >
                  Run your clinic OPD without waiting-room chaos.
                </h1>
                <p className="text-base sm:text-[17px] text-slate-600 leading-[1.65] max-w-[52ch] mb-8">
                  ClinicFlow unifies live walk-in token queues, reusable OPD exam templates,
                  print-ready digital prescriptions, WhatsApp patient summaries, and UPI fee
                  receipts for independent doctors and polyclinics.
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
                    className="inline-flex items-center gap-2.5 px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 cursor-pointer"
                  >
                    {signingIn ? 'Signing in...' : 'Start with Google'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('pricing')}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View Clinic Plans
                  </button>
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
                <span>Google-verified login</span>
                <span aria-hidden="true">·</span>
                <span>Real-time reception &amp; cabin sync</span>
                <span aria-hidden="true">·</span>
                <span>INR (₹) UPI &amp; CSV ledger</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[320px] lg:min-h-[440px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {!heroImgFailed ? (
                  <img
                    src={`${import.meta.env.BASE_URL}src/assets/images/clinic_hero_modern_opd_1796894939456.jpg`}
                    alt="Modern sunlit outpatient clinic reception counter and calm waiting lounge"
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
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent text-white">
                  <div className="text-xs font-medium text-teal-200 tracking-wide mb-1">
                    Calm, Paperless Front Desk
                  </div>
                  <div className="font-display text-base sm:text-lg font-semibold leading-snug tracking-wide">
                    Check in patients in 4 seconds and keep consultation cabins aligned.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column full-width Value Highlight Strip directly below hero split */}
          <div className="mt-10 bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <div className="text-xs text-slate-500 mb-1">Starter Plan</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                ₹299 / mo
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
              <div className="text-xs text-slate-500 mb-1">OPD Check-In</div>
              <div className="font-mono text-2xl font-semibold text-teal-700 tabular-nums">
                4 sec
              </div>
              <div className="text-xs text-slate-600 mt-1">Walk-in tokens &amp; slot calendar</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 mb-1">Consult &amp; Rx Speed</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                &lt; 30 sec
              </div>
              <div className="text-xs text-slate-600 mt-1">Exam templates, Rx PDF &amp; WhatsApp</div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento (01-04) */}
        <section id="capabilities" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-slate-200">
          <div className="max-w-2xl mb-10">
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-slate-900 mb-3"
              style={{ textWrap: 'balance' }}
            >
              Designed around how an Indian OPD actually runs
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              No bloated hospital ERP menus. Reception checks in patients in four seconds; doctors
              chart vitals, apply templates, and collect UPI fees in two clicks.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
              <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch flex-1">
                <div className="sm:col-span-7 p-7 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <span className="font-mono text-xs font-medium text-teal-700">
                        01. Live Token Queue
                      </span>
                      <Users className="w-4 h-4 text-slate-400" />
                    </div>
                    <h3 className="font-display text-xl font-bold tracking-tight text-slate-900 mb-2.5">
                      Walk-ins, scheduled slots, and teleconsults in one sequence
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mb-6">
                      Assign sequential tokens (#01, #02, #03), filter Waiting vs. In Consult, and
                      manage morning and evening doctor shifts with zero double-entry.
                    </p>
                  </div>
                  <div className="border-t border-slate-100 pt-4 grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">4 sec</div>
                      <div className="text-slate-500">Token check-in</div>
                    </div>
                    <div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">25 / day</div>
                      <div className="text-slate-500">Starter quota</div>
                    </div>
                    <div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">Live</div>
                      <div className="text-slate-500">Multi-tab sync</div>
                    </div>
                  </div>
                </div>
                <div className="sm:col-span-5 bg-slate-100 min-h-[220px] sm:min-h-full overflow-hidden border-t sm:border-t-0 sm:border-l border-slate-200">
                  {!receptionImgFailed ? (
                    <img
                      src={`${import.meta.env.BASE_URL}src/assets/images/clinic_reception_checkin_1796894939210.jpg`}
                      alt="Clinic receptionist coordinating patient check-ins at a modern front desk"
                      referrerPolicy="no-referrer"
                      onError={() => setReceptionImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-100">
                      <Users className="w-8 h-8 text-teal-700" />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                {!suiteImgFailed ? (
                  <img
                    src={`${import.meta.env.BASE_URL}src/assets/images/clinic_doctor_consultation_1796894940344.jpg`}
                    alt="Attending physician reviewing digital patient prescription notes on a tablet"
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
                  02. 30-Second Digital Rx &amp; Templates
                </div>
                <h3 className="font-display text-lg font-bold tracking-tight text-slate-900 mb-1.5">
                  Vitals, exam shorthands &amp; Rx PDF in one drawer
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Apply custom OPD examination templates, record vitals, and print or share clean
                  digital prescriptions in seconds.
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
              <h3 className="font-display text-lg font-bold tracking-tight text-slate-900 mb-2">
                Track daily clinic collections against your OPD target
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
              <h3 className="font-display text-lg font-bold tracking-tight text-slate-900 mb-2">
                Zero per-SMS charges using pre-filled WhatsApp links
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Send formatted token numbers, slot confirmations, and digital visit summaries
                directly through WhatsApp with zero messaging gateway cost.
              </p>
            </div>
          </div>
        </section>

        {/* Full-Width Value Proposition Banner */}
        <section className="max-w-[1200px] mx-auto px-6 pb-14">
          <div className="bg-teal-950 text-white rounded-xl p-7 sm:p-10 border border-teal-900">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-teal-800/80">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-teal-300 tracking-wide mb-2">
                  Built for Every Consultation Hour
                </p>
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  One synchronized system from front desk check-in to signed digital prescription.
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-teal-950 bg-white hover:bg-teal-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto cursor-pointer"
              >
                {signingIn ? 'Connecting...' : 'Open Clinic Workspace'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-8 grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <div className="font-display text-base font-semibold text-white tracking-wide mb-1.5">
                  Front Desk Reception
                </div>
                <p className="text-sm text-teal-100/85 leading-relaxed tracking-[0.01em]">
                  Register walk-ins in seconds, coordinate morning and evening shifts, and keep
                  waiting patients informed with clear token numbers.
                </p>
              </div>
              <div>
                <div className="font-display text-base font-semibold text-white tracking-wide mb-1.5">
                  Doctor Consultation Cabin
                </div>
                <p className="text-sm text-teal-100/85 leading-relaxed tracking-[0.01em]">
                  Record vitals quickly, apply reusable specialty exam templates, and generate
                  clean clinic-branded Rx PDFs in one flow.
                </p>
              </div>
              <div>
                <div className="font-display text-base font-semibold text-white tracking-wide mb-1.5">
                  Billing &amp; Rx Insights
                </div>
                <p className="text-sm text-teal-100/85 leading-relaxed tracking-[0.01em]">
                  Reconcile daily UPI, cash, and card receipts automatically and review top
                  prescribed medicines and diagnosis trends.
                </p>
              </div>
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
                    src={`${import.meta.env.BASE_URL}src/assets/images/doctor_portrait_editorial_1796894939871.jpg`}
                    alt="Dr. Ravi Sharma, Chief Physician in Internal Medicine"
                    referrerPolicy="no-referrer"
                    onError={() => setDocImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-teal-700 font-semibold">
                    RS
                  </div>
                )}
              </div>
              <div>
                <div className="font-display font-bold text-slate-900">Dr. Ravi Sharma, MD</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Chief Physician, Internal Medicine · Pune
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

        {/* Clinic Plans */}
        <section id="pricing" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
            <div>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-slate-900 mb-2"
                style={{ textWrap: 'balance' }}
              >
                Simple, transparent plans for every clinic
              </h2>
              <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
                Start with Starter at ₹299/month for solo OPDs, or choose Clinic Pro and
                Multi-Specialty Growth for unlimited daily tokens and multi-doctor coordination.
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg shrink-0 self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  billingCycle === 'annual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
                    className={`w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isHighlighted
                        ? 'bg-teal-700 text-white hover:bg-teal-800'
                        : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                    }`}
                  >
                    {`Choose ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5-Minute Clinic Setup & Daily OPD Workflow */}
        <section id="workflow" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-slate-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 mb-2">
                <Stethoscope className="w-4 h-4" />
                <span>5-Minute Clinic Setup</span>
              </div>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-slate-900 mb-3"
                style={{ textWrap: 'balance' }}
              >
                From walk-in check-in to digital Rx without paperwork
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Set up your clinic desk in minutes with no dedicated IT staff or local servers.
                Reception manages the live token queue while doctors chart vitals, apply reusable
                OPD exam templates, and issue print-ready or WhatsApp prescriptions.
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? 'Connecting...' : 'Launch Clinic Workspace'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {[
                {
                  id: 'profile',
                  title: 'Clinic Profile & Doctor Shift Calendar',
                  detail: 'Configure morning & evening shifts, slot intervals, and walk-in policy',
                  metric: 'Ready in 1 min',
                  area: 'Clinic Desk',
                },
                {
                  id: 'queue',
                  title: 'Live Walk-In & Slot Token Queue',
                  detail: 'Sequential OPD tokens with Waiting, In Consult, and Completed tracking',
                  metric: '4 sec check-in',
                  area: 'Reception',
                },
                {
                  id: 'templates',
                  title: 'Customizable OPD Exam Templates',
                  detail: 'One-click vitals baseline, complaint shorthands, and Rx presets',
                  metric: '30 sec Rx',
                  area: 'Doctor Cabin',
                },
                {
                  id: 'rx-share',
                  title: 'Print-Ready Rx PDF & WhatsApp Summaries',
                  detail: 'Branded clinic prescriptions and instant visit summaries for patients',
                  metric: 'Zero SMS fees',
                  area: 'Patient Care',
                },
                {
                  id: 'ledger',
                  title: 'Daily UPI Ledger & Rx Insights',
                  detail: 'Track UPI, Cash, and Card collections plus diagnosis & medicine trends',
                  metric: 'CA-ready CSV',
                  area: 'Operations',
                },
              ].map((step) => (
                <div key={step.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{step.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{step.detail}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                      {step.metric}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{step.area}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="font-display font-bold text-slate-900">ClinicFlow</div>
          <div>Outpatient Queue, Digital Rx &amp; Clinic Revenue Platform</div>
        </div>
      </footer>
    </div>
  );
}
