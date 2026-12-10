import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  FileText,
  IndianRupee,
  MessageSquare,
  Monitor,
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
      'Waiting-room TV display + UPI/Cash tracking',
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
      'Custom OPD exam templates + 1-click Repeat Last Rx',
      'WhatsApp token & visit summary links (₹0 SMS fee)',
      'GST-ready CSV exports & up to 4 staff seats',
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
      'Multi-room OPD queue & lobby display board',
      'Branded Rx PDFs & custom clinic UPI receipts',
      'Priority WhatsApp & UPI billing support',
    ],
    limits: {
      whatsappReminders: 'Unlimited + follow-up templates',
      billingInvoices: 'Unlimited + full ledger export',
      analyticsDepth: '365-day clinic P&L & cohort telemetry',
    },
  },
];

const MARKET_COMPARISON = [
  {
    dimension: 'Waiting-Room Token TV',
    legacy: '₹15,000+ extra hardware or paid add-on module',
    clinicflow: 'Built-in Lobby Display included in any browser',
  },
  {
    dimension: 'Follow-Up Consultations',
    legacy: 'Re-type symptoms and prescriptions every visit',
    clinicflow: '1-click Repeat Last Rx + customizable OPD templates',
  },
  {
    dimension: 'Patient Alerts & Rx Sharing',
    legacy: 'DLT registration + per-SMS gateway charges',
    clinicflow: '₹0 messaging fees via direct WhatsApp visit summaries',
  },
  {
    dimension: 'Clinic Staff Onboarding',
    legacy: '2–4 weeks of complex hospital ERP training',
    clinicflow: '5-minute setup with 4-second walk-in token check-in',
  },
  {
    dimension: 'Daily Collections & Accounts',
    legacy: 'Paper slips, mixed UPI screenshots & manual Excel',
    clinicflow: 'Live UPI/Cash/Card ledger with CA-ready CSV export',
  },
  {
    dimension: 'Monthly Starting Price',
    legacy: '₹1,500–₹4,000/mo with hidden setup contracts',
    clinicflow: 'Starter at ₹299/mo · transparent plans, zero lock-in',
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
      ['#top', '#capabilities', '#why-clinicflow', '#proof', '#pricing', '#workflow', '#deploy'].includes(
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
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('why-clinicflow')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Why ClinicFlow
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
                  Built for Indian OPDs · Zero Hospital-ERP Bloat
                </p>
                <h1
                  className="font-display font-bold tracking-[-0.03em] text-slate-900 leading-[1.06] mb-5"
                  style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.6rem)', textWrap: 'balance' }}
                >
                  Run your clinic OPD without waiting-room chaos.
                </h1>
                <p className="text-base sm:text-[17px] text-slate-600 leading-[1.65] max-w-[54ch] mb-8">
                  ClinicFlow pairs a 4-second walk-in queue and free waiting-room TV board with
                  custom OPD templates, 1-click Repeat Last Rx, WhatsApp visit summaries, and UPI
                  collection tracking—built for busy Indian doctors and polyclinics.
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
                    onClick={() => scrollToSection('why-clinicflow')}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Compare vs. Legacy ERP
                  </button>
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <span>Designed &amp; Developed by ShrikantAI Innovation, Pune</span>
                <span aria-hidden="true">·</span>
                <span>Built-in Lobby Display</span>
                <span aria-hidden="true">·</span>
                <span>₹0 SMS Cost via WhatsApp</span>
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
                    Desk-to-Cabin Synchronization
                  </div>
                  <div className="font-display text-base sm:text-lg font-semibold leading-snug tracking-wide">
                    Live waiting-room token TV, 30-second digital Rx, and zero paper slips.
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
              <div className="text-xs text-slate-500 mb-1">Lobby Token TV</div>
              <div className="font-mono text-2xl font-semibold text-teal-700 tabular-nums">
                ₹0 Extra
              </div>
              <div className="text-xs text-slate-600 mt-1">Live waiting-room display built in</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 mb-1">Follow-Up Speed</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                1-Click Rx
              </div>
              <div className="text-xs text-slate-600 mt-1">Repeat Last Rx + custom templates</div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500 mb-1">Patient Messaging</div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                ₹0 / SMS
              </div>
              <div className="text-xs text-slate-600 mt-1">Direct WhatsApp Rx &amp; token links</div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento (01-05) */}
        <section id="capabilities" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-slate-200">
          <div className="max-w-2xl mb-10">
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-slate-900 mb-3"
              style={{ textWrap: 'balance' }}
            >
              Built specifically for fast-moving Indian OPDs
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Legacy hospital software forces receptionists through 12 screens per patient.
              ClinicFlow gives you five focused clinical tools that work the way doctors actually
              practice.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
              <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch flex-1">
                <div className="sm:col-span-7 p-7 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-4">
                      <span className="font-mono text-xs font-medium text-teal-700">
                        01. Live Queue &amp; Lobby TV Board
                      </span>
                      <Monitor className="w-4 h-4 text-slate-400" />
                    </div>
                    <h3 className="font-display text-xl font-bold tracking-tight text-slate-900 mb-2.5">
                      4-second token check-in with a free waiting-room display
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed mb-6">
                      Issue sequential tokens for walk-ins and booked slots, then launch the
                      built-in Lobby Display on any clinic TV or tablet so patients see live
                      Now Consulting and Up Next tokens automatically.
                    </p>
                  </div>
                  <div className="border-t border-slate-100 pt-4 grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">4 sec</div>
                      <div className="text-slate-500">Token check-in</div>
                    </div>
                    <div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">₹0</div>
                      <div className="text-slate-500">TV display add-on</div>
                    </div>
                    <div>
                      <div className="font-mono font-semibold text-slate-900 tabular-nums">Live</div>
                      <div className="text-slate-500">Cabin sync</div>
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
                  02. Custom OPD Templates &amp; Repeat Last Rx
                </div>
                <h3 className="font-display text-lg font-bold tracking-tight text-slate-900 mb-1.5">
                  30-second consultation charting with 1-click follow-up recall
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Save your own vitals baselines, chief complaint shorthands, and Rx presets—or
                  recall a returning patient&rsquo;s previous prescription in one click.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-7">
              <div className="flex items-center justify-between gap-4 mb-3">
                <span className="font-mono text-xs font-medium text-teal-700">
                  03. Instant UPI Ledger &amp; Rx Insights
                </span>
                <IndianRupee className="w-4 h-4 text-slate-400" />
              </div>
              <h3 className="font-display text-lg font-bold tracking-tight text-slate-900 mb-2">
                Track daily collections plus top prescribed medicines
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every completed visit records split UPI, Cash, and Card fees with CA-ready CSV
                export while Rx Insights surfaces your top recurring diagnoses and formulations.
              </p>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-7">
              <div className="flex items-center justify-between gap-4 mb-3">
                <span className="font-mono text-xs font-medium text-teal-700">
                  04. Zero-Cost WhatsApp Rx &amp; Alerts
                </span>
                <MessageSquare className="w-4 h-4 text-slate-400" />
              </div>
              <h3 className="font-display text-lg font-bold tracking-tight text-slate-900 mb-2">
                No DLT paperwork or per-SMS charges
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Send token confirmations, slot reminders, and formatted digital Rx visit summaries
                directly through WhatsApp with zero third-party messaging gateway fees.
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
                  ShrikantAI Innovation, Pune · Clinical Positioning
                </p>
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Built for independent doctors who want speed—not complex hospital software.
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
                  Check in walk-ins in seconds, coordinate morning and evening shifts, and display
                  live tokens on your waiting-room screen with zero extra hardware.
                </p>
              </div>
              <div>
                <div className="font-display text-base font-semibold text-white tracking-wide mb-1.5">
                  Doctor Consultation Cabin
                </div>
                <p className="text-sm text-teal-100/85 leading-relaxed tracking-[0.01em]">
                  Chart vitals fast, repeat a returning patient&rsquo;s previous Rx in one click,
                  and export clinic-branded digital Rx PDFs instantly.
                </p>
              </div>
              <div>
                <div className="font-display text-base font-semibold text-white tracking-wide mb-1.5">
                  Billing &amp; Privacy Control
                </div>
                <p className="text-sm text-teal-100/85 leading-relaxed tracking-[0.01em]">
                  Keep 100% private ownership of your patient records, reconcile daily UPI and cash
                  collections, and share visit summaries on WhatsApp free of SMS fees.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Market Positioning Comparison Matrix */}
        <section id="why-clinicflow" className="max-w-[1200px] mx-auto px-6 py-14 border-t border-slate-200">
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-semibold text-teal-700 mb-2 tracking-wide">
              Market Comparison
            </p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-slate-900 mb-3"
              style={{ textWrap: 'balance' }}
            >
              Why modern clinics choose ClinicFlow over legacy software
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Most clinic tools either charge heavy add-on fees for token TVs and SMS alerts or bury
              simple OPD work inside bloated hospital modules.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-5">Clinic Need</th>
                    <th className="py-3.5 px-5">Typical Market Software</th>
                    <th className="py-3.5 px-5 text-teal-800 bg-teal-50/70">
                      ClinicFlow (ShrikantAI Innovation)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {MARKET_COMPARISON.map((row) => (
                    <tr key={row.dimension} className="hover:bg-slate-50/60">
                      <td className="py-4 px-5 font-medium text-slate-900 whitespace-nowrap">
                        {row.dimension}
                      </td>
                      <td className="py-4 px-5 text-slate-500">{row.legacy}</td>
                      <td className="py-4 px-5 font-medium text-teal-900 bg-teal-50/35">
                        <span className="inline-flex items-start gap-2">
                          <Check className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                          <span>{row.clinicflow}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
                Reception manages the live token queue and lobby TV board while doctors chart
                vitals, recall last visits, and issue print-ready or WhatsApp prescriptions.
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
                  title: 'Live Token Queue & Built-In Lobby TV Display',
                  detail: 'Sequential OPD tokens plus fullscreen waiting-room display at ₹0 extra',
                  metric: '4 sec check-in',
                  area: 'Reception',
                },
                {
                  id: 'templates',
                  title: 'OPD Exam Templates & 1-Click Repeat Last Rx',
                  detail: 'Vitals baseline, complaint shorthands, and instant follow-up Rx recall',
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
          <div>
            <span className="font-display font-bold text-slate-900">ClinicFlow</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>Outpatient Queue, Digital Rx &amp; Clinic Revenue Platform</span>
          </div>
          <div className="font-medium text-slate-600">
            Designed &amp; Developed by ShrikantAI Innovation, Pune
          </div>
        </div>
      </footer>
    </div>
  );
}
