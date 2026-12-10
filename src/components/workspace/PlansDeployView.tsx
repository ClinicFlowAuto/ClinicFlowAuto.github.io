import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  IndianRupee,
  QrCode,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import {
  getAuthBearerToken,
  getTodayIsoDate,
  reviewUpgradeRequest,
  submitUpgradeRequest,
  updateClinicSettings,
} from '../../lib/clinicService';
import { generateQrDataUrl } from '../../lib/qrSvg';
import {
  WEEKDAYS_ORDER,
  formatShiftTimingsLine,
  generateDailyAvailability,
  resolveClinicSchedule,
} from '../../lib/scheduleUtils';
import {
  DEFAULT_PLANS,
  buildLocalCheckoutIntent,
  isStaticPagesHost,
} from '../../lib/staticFallbacks';
import type {
  AppointmentRecord,
  CheckoutIntentPayload,
  ClinicRecord,
  SubscriptionPlan,
  TierSummary,
  UpgradeRequestRecord,
  WeekdayCode,
} from '../../types/clinic';

interface PlansDeployViewProps {
  uid: string;
  userEmail: string | null;
  isPlatformAdmin: boolean;
  clinic: ClinicRecord;
  appointments: AppointmentRecord[];
  upgradeRequests: UpgradeRequestRecord[];
  adminUpgradeRequests: UpgradeRequestRecord[];
}

export function PlansDeployView({
  uid,
  userEmail,
  isPlatformAdmin,
  clinic,
  appointments,
  upgradeRequests,
  adminUpgradeRequests,
}: PlansDeployViewProps) {
  const [plans, setPlans] = useState<TierSummary[]>(DEFAULT_PLANS);
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [checkout, setCheckout] = useState<CheckoutIntentPayload | null>(null);
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');
  const [utrInput, setUtrInput] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);
  const [busyPlan, setBusyPlan] = useState<SubscriptionPlan | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const initialSchedule = resolveClinicSchedule(clinic);

  // Settings & Doctor Availability form state
  const [clinicName, setClinicName] = useState(clinic.name);
  const [doctorName, setDoctorName] = useState(initialSchedule.doctorName);
  const [specialty, setSpecialty] = useState(clinic.specialty);
  const [city, setCity] = useState(clinic.city);
  const [feeInr, setFeeInr] = useState(String(clinic.consultationFeeInr));
  const [targetInr, setTargetInr] = useState(String(clinic.dailyRevenueTargetInr));
  const [upiId, setUpiId] = useState(clinic.upiId || '');
  const [morningStart, setMorningStart] = useState(initialSchedule.morningStart);
  const [morningEnd, setMorningEnd] = useState(initialSchedule.morningEnd);
  const [eveningStart, setEveningStart] = useState(initialSchedule.eveningStart);
  const [eveningEnd, setEveningEnd] = useState(initialSchedule.eveningEnd);
  const [slotDurationMins, setSlotDurationMins] = useState<10 | 15 | 20 | 30>(
    initialSchedule.slotDurationMins,
  );
  const [workingDays, setWorkingDays] = useState<WeekdayCode[]>(initialSchedule.workingDays);
  const [acceptingWalkIns, setAcceptingWalkIns] = useState(initialSchedule.acceptingWalkIns);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    const resolved = resolveClinicSchedule(clinic);
    setClinicName(clinic.name);
    setDoctorName(resolved.doctorName);
    setSpecialty(clinic.specialty);
    setCity(clinic.city);
    setFeeInr(String(clinic.consultationFeeInr));
    setTargetInr(String(clinic.dailyRevenueTargetInr));
    setUpiId(clinic.upiId || '');
    setMorningStart(resolved.morningStart);
    setMorningEnd(resolved.morningEnd);
    setEveningStart(resolved.eveningStart);
    setEveningEnd(resolved.eveningEnd);
    setSlotDurationMins(resolved.slotDurationMins);
    setWorkingDays(resolved.workingDays);
    setAcceptingWalkIns(resolved.acceptingWalkIns);
  }, [clinic]);

  useEffect(() => {
    if (isStaticPagesHost()) {
      return;
    }

    fetch('/api/plans')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.plans)) {
          setPlans(data.plans as TierSummary[]);
        }
      })
      .catch(() => {
        // ignore
      });
  }, []);

  useEffect(() => {
    if (!checkout?.upiIntentUrl) {
      setUpiQrDataUrl('');
      return;
    }
    try {
      setUpiQrDataUrl(generateQrDataUrl(checkout.upiIntentUrl));
    } catch {
      setUpiQrDataUrl('');
    }
  }, [checkout?.upiIntentUrl]);

  const handleRequestCheckout = async (planId: 'pro' | 'growth') => {
    setBusyPlan(planId);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      let resolvedCheckout: CheckoutIntentPayload | null = null;
      if (!isStaticPagesHost()) {
        try {
          const token = await getAuthBearerToken();
          const resp = await fetch('/api/billing/checkout-intent', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              clinicId: clinic.id,
              planId,
              billingCycle: cycle,
            }),
          });
          if (resp.ok) {
            resolvedCheckout = (await resp.json()) as CheckoutIntentPayload;
          }
        } catch {
          // Static hosting (GitHub Pages) fallback below
        }
      }

      setUtrInput('');
      setCheckout(
        resolvedCheckout ||
          buildLocalCheckoutIntent({
            clinicId: clinic.id,
            ownerUid: clinic.ownerId,
            planId,
            billingCycle: cycle,
          }),
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout intent failed.');
    } finally {
      setBusyPlan(null);
    }
  };

  const handleSubmitUpgradeProof = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!checkout) return;
    const cleanUtr = utrInput.trim();
    if (!/^[a-zA-Z0-9_-]{8,32}$/.test(cleanUtr)) {
      setErrorMsg('Enter the 8–32 character UPI Transaction / UTR Reference ID from your payment app.');
      return;
    }

    setSubmittingProof(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (!isStaticPagesHost() && checkout.checkoutToken) {
        const token = await getAuthBearerToken();
        const resp = await fetch('/api/billing/verify-payment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            checkoutToken: checkout.checkoutToken,
            clinicId: clinic.id,
            utrNumber: cleanUtr,
          }),
        });
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || 'Server payment verification check failed.');
        }
      }

      await submitUpgradeRequest(uid, userEmail || '', {
        clinicId: clinic.id,
        clinicName: clinic.name,
        orderRef: checkout.orderRef,
        requestedPlan: checkout.planId,
        billingCycle: checkout.billingCycle,
        amountInr: checkout.totalInr,
        utrNumber: cleanUtr,
      });

      const submittedPlanName = checkout.planName;
      const submittedRef = checkout.orderRef;
      setCheckout(null);
      setUpiModalOpen(false);
      setUtrInput('');
      setStatusMsg(
        `Payment proof submitted for ${submittedPlanName} (${submittedRef} · UTR ${cleanUtr}). Your plan activates automatically once verified by ClinicFlow billing admin.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit payment proof.');
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleAdminReview = async (
    reqRecord: UpgradeRequestRecord,
    decision: 'approved' | 'rejected',
  ) => {
    setReviewingId(reqRecord.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await reviewUpgradeRequest(
        userEmail || 'hello.shrikantai@gmail.com',
        reqRecord,
        decision,
        reviewNotes[reqRecord.id],
      );
      setStatusMsg(
        decision === 'approved'
          ? `Verified payment ${reqRecord.orderRef} and activated ${reqRecord.requestedPlan.toUpperCase()} for ${reqRecord.clinicName}.`
          : `Marked upgrade request ${reqRecord.orderRef} as rejected.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process upgrade review.');
    } finally {
      setReviewingId(null);
    }
  };

  const toggleWorkingDay = (day: WeekdayCode) => {
    setWorkingDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length <= 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return WEEKDAYS_ORDER.filter((d) => d === day || prev.includes(d));
    });
  };

  const todayIso = getTodayIsoDate();
  const draftClinicPreview: ClinicRecord = useMemo(
    () => ({
      ...clinic,
      name: clinicName,
      specialty,
      city,
      doctorName,
      morningStart,
      morningEnd,
      eveningStart,
      eveningEnd,
      slotDurationMins,
      workingDays,
      acceptingWalkIns,
    }),
    [
      acceptingWalkIns,
      city,
      clinic,
      clinicName,
      doctorName,
      eveningEnd,
      eveningStart,
      morningEnd,
      morningStart,
      slotDurationMins,
      specialty,
      workingDays,
    ],
  );

  const todayAvailability = useMemo(() => {
    const todayAppts = appointments.filter((a) => a.scheduledDate === todayIso);
    return generateDailyAvailability(draftClinicPreview, todayIso, todayAppts);
  }, [appointments, draftClinicPreview, todayIso]);

  const draftScheduleLine = formatShiftTimingsLine(resolveClinicSchedule(draftClinicPreview));

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await updateClinicSettings(clinic.id, {
        name: clinicName,
        specialty,
        city,
        consultationFeeInr: Number(feeInr) || 0,
        dailyRevenueTargetInr: Number(targetInr) || 1000,
        upiId,
        doctorName,
        morningStart,
        morningEnd,
        eveningStart,
        eveningEnd,
        slotDurationMins,
        workingDays,
        acceptingWalkIns,
      });
      setStatusMsg('Clinic profile and doctor availability saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-8">
      {statusMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Free + Premium Plans */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Clinic Subscription Tier
            </h2>
            <p className="text-xs text-slate-500">
              Current active tier:{' '}
              <span className="font-mono font-semibold text-teal-700 uppercase">
                {clinic.plan === 'free' ? 'Starter' : clinic.plan}
              </span>
            </p>
          </div>
          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start">
            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                cycle === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycle('annual')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                cycle === 'annual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Annual (-20%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {plans.map((plan) => {
            const isCurrent = clinic.plan === plan.id;
            const unitPrice =
              cycle === 'annual' ? plan.annualMonthlyPriceInr : plan.monthlyPriceInr;
            return (
              <div
                key={plan.id}
                className={`bg-white rounded-xl p-6 border flex flex-col justify-between ${
                  isCurrent ? 'border-teal-700 ring-1 ring-teal-700/15' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="text-xs text-slate-500 mb-1">{plan.audience}</div>
                  <h3 className="font-display text-lg font-bold text-slate-900 mb-3">
                    {plan.name}
                  </h3>
                  <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mb-4">
                    ₹{unitPrice.toLocaleString('en-IN')}
                    <span className="text-xs font-sans font-normal text-slate-500"> / mo</span>
                  </div>
                  <ul className="space-y-2 mb-6">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-slate-700">
                        <Check className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {isCurrent ? (
                  <div className="w-full py-2 px-3 text-center text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg">
                    Active Plan
                  </div>
                ) : plan.id === 'free' ? (
                  <div className="w-full py-2 px-3 text-center text-xs font-medium text-slate-500 bg-slate-50 border border-slate-200 rounded-lg">
                    Entry Tier (Admin Managed)
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyPlan !== null}
                    onClick={() => void handleRequestCheckout(plan.id as 'pro' | 'growth')}
                    className="w-full py-2 px-3 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                  >
                    {busyPlan === plan.id ? 'Generating UPI Intent...' : `Upgrade to ${plan.name}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {checkout && (
          <form
            onSubmit={(e) => void handleSubmitUpgradeProof(e)}
            className="bg-white border border-teal-700 rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-mono text-xs text-teal-700 font-medium">
                  Order Ref: {checkout.orderRef}
                </div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {checkout.planName} ({checkout.billingCycle}) — Verified UPI Checkout
                </h3>
              </div>
              <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                ₹{checkout.totalInr.toLocaleString('en-IN')}
                <span className="block text-xs font-normal text-slate-500">
                  Incl. 18% GST (₹{checkout.gstInr.toLocaleString('en-IN')})
                </span>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg font-mono text-xs text-slate-700 break-all">
              {checkout.upiIntentUrl}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  UPI Transaction / UTR Reference ID <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={8}
                  maxLength={32}
                  pattern="[a-zA-Z0-9_\-]{8,32}"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="Enter 12-digit UTR after paying (e.g. 434512890123)"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="sm:col-span-6 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => void copyText('upi', checkout.upiIntentUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedKey === 'upi' ? 'Copied UPI Link' : 'Copy UPI Intent'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUpiModalOpen(true);
                    const isMobile =
                      typeof navigator !== 'undefined' &&
                      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
                    if (isMobile) {
                      window.location.href = checkout.upiIntentUrl;
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  <QrCode className="w-3.5 h-3.5 text-teal-700" />
                  Pay via UPI App
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                </button>
                <button
                  type="submit"
                  disabled={submittingProof}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                >
                  {submittingProof ? 'Submitting Proof...' : 'Submit Payment for Verification'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Submitted Upgrade Requests Status for Clinic */}
        {upgradeRequests.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Subscription Upgrade Verification Log
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                Plan activates only after verified payment
              </span>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {upgradeRequests.map((req) => (
                <div
                  key={req.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {req.requestedPlan === 'pro' ? 'Clinic Pro' : 'Multi-Specialty Growth'} (
                      {req.billingCycle}) ·{' '}
                      <span className="font-mono tabular-nums">
                        ₹{req.amountInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                      Ref: {req.orderRef} · UTR: {req.utrNumber}
                    </div>
                    {req.reviewNote && (
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Note: {req.reviewNote}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0">
                    {req.status === 'pending' && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                        <Clock className="w-3.5 h-3.5" />
                        Pending Verification
                      </span>
                    )}
                    {req.status === 'approved' && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified &amp; Activated
                      </span>
                    )}
                    {req.status === 'rejected' && (
                      <span className="inline-flex items-center gap-1.5 font-medium text-red-700">
                        <XCircle className="w-3.5 h-3.5" />
                        Rejected
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Platform Admin Billing Verification Queue (Firestore isAdmin() gated) */}
        {isPlatformAdmin && (
          <div className="bg-white border border-slate-300 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Admin Payment Verification Queue ({adminUpgradeRequests.filter((r) => r.status === 'pending').length} pending)
                </h3>
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                Verified Admin: {userEmail}
              </span>
            </div>
            {adminUpgradeRequests.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No clinic upgrade payment proofs submitted yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {adminUpgradeRequests.map((req) => (
                  <div
                    key={`adm-${req.id}`}
                    className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="font-semibold text-slate-900">
                        {req.clinicName} ·{' '}
                        <span className="text-teal-700 uppercase">{req.requestedPlan}</span> (
                        {req.billingCycle}) ·{' '}
                        <span className="font-mono tabular-nums">
                          ₹{req.amountInr.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 truncate">
                        Owner: {req.ownerEmail} · Ref: {req.orderRef} · UTR: {req.utrNumber}
                      </div>
                    </div>

                    {req.status === 'pending' ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <input
                          type="text"
                          maxLength={120}
                          placeholder="Optional verification note..."
                          value={reviewNotes[req.id] || ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-teal-700 w-44"
                        />
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => void handleAdminReview(req, 'rejected')}
                          className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md disabled:opacity-50"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === req.id}
                          onClick={() => void handleAdminReview(req, 'approved')}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-50"
                        >
                          {reviewingId === req.id ? 'Activating...' : 'Verify & Activate Plan'}
                        </button>
                      </div>
                    ) : (
                      <div className="font-mono text-[11px] text-slate-600 shrink-0">
                        {req.status === 'approved' ? 'Approved' : 'Rejected'}
                        {req.reviewedBy ? ` by ${req.reviewedBy}` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {checkout && upiModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
            <form
              onSubmit={(e) => void handleSubmitUpgradeProof(e)}
              className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-xs text-teal-700 font-medium">
                    Order Ref: {checkout.orderRef}
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900 mt-0.5">
                    Pay ₹{checkout.totalInr.toLocaleString('en-IN')} via UPI App
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Scan with GPay, PhonePe, Paytm, or BHIM, then enter your UTR ID
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close UPI payment dialog"
                  onClick={() => setUpiModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col items-center text-center gap-3">
                {upiQrDataUrl ? (
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <img
                      src={upiQrDataUrl}
                      alt={`UPI QR code for ${checkout.planName}`}
                      className="w-44 h-44 block"
                    />
                  </div>
                ) : (
                  <div className="w-44 h-44 bg-white border border-slate-200 rounded-lg flex items-center justify-center text-xs text-slate-400">
                    Generating QR...
                  </div>
                )}

                <div className="w-full pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Payee UPI ID</span>
                  <button
                    type="button"
                    onClick={() => void copyText('upi-id', 'clinicflow@upi')}
                    className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-900 hover:text-teal-700"
                  >
                    <span>clinicflow@upi</span>
                    <Copy className="w-3 h-3 text-slate-400" />
                    {copiedKey === 'upi-id' && (
                      <span className="text-[11px] font-sans text-teal-700">Copied</span>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  UPI Transaction / UTR Reference ID <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={8}
                  maxLength={32}
                  pattern="[a-zA-Z0-9_\-]{8,32}"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  placeholder="e.g. 434512890123"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <a
                  href={checkout.upiIntentUrl}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Open UPI App
                </a>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUpiModalOpen(false)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={submittingProof}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
                  >
                    {submittingProof ? 'Submitting...' : 'Submit for Verification'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </section>

      {/* Clinic Profile, Doctor Availability & Reception Desk Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={(e) => void handleSaveSettings(e)}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Clinic Profile &amp; Doctor Availability
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure daily OPD shifts, slot interval, and working days for patient bookings.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Clinic Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Attending Doctor</label>
              <input
                type="text"
                maxLength={80}
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="Dr. Rajesh Kumar, MD"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Specialty</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">OPD Fee (₹)</label>
              <input
                type="number"
                min={0}
                max={100000}
                value={feeInr}
                onChange={(e) => setFeeInr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Daily Goal (₹)
              </label>
              <input
                type="number"
                min={0}
                max={1000000}
                value={targetInr}
                onChange={(e) => setTargetInr(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Clinic UPI ID</label>
              <input
                type="text"
                maxLength={80}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-700">Working Days</span>
                <span className="text-xs font-mono text-slate-500">
                  {workingDays.length} days / week
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS_ORDER.map((day) => {
                  const active = workingDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleWorkingDay(day)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Morning Shift Start</label>
                  {(morningStart || morningEnd) && (
                    <button
                      type="button"
                      onClick={() => {
                        setMorningStart('');
                        setMorningEnd('');
                      }}
                      className="text-[11px] text-slate-500 hover:text-slate-800"
                    >
                      Off
                    </button>
                  )}
                </div>
                <input
                  type="time"
                  value={morningStart}
                  onChange={(e) => setMorningStart(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Morning Shift End
                </label>
                <input
                  type="time"
                  value={morningEnd}
                  onChange={(e) => setMorningEnd(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Evening Shift Start</label>
                  {(eveningStart || eveningEnd) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEveningStart('');
                        setEveningEnd('');
                      }}
                      className="text-[11px] text-slate-500 hover:text-slate-800"
                    >
                      Off
                    </button>
                  )}
                </div>
                <input
                  type="time"
                  value={eveningStart}
                  onChange={(e) => setEveningStart(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Evening Shift End
                </label>
                <input
                  type="time"
                  value={eveningEnd}
                  onChange={(e) => setEveningEnd(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Slot Interval
                </label>
                <select
                  value={slotDurationMins}
                  onChange={(e) =>
                    setSlotDurationMins(Number(e.target.value) as 10 | 15 | 20 | 30)
                  }
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                >
                  <option value={10}>10 minutes / slot</option>
                  <option value={15}>15 minutes / slot</option>
                  <option value={20}>20 minutes / slot</option>
                  <option value={30}>30 minutes / slot</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Walk-In Queue Policy
                </label>
                <div className="inline-flex w-full p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setAcceptingWalkIns(true)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      acceptingWalkIns ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Open Walk-ins
                  </button>
                  <button
                    type="button"
                    onClick={() => setAcceptingWalkIns(false)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      !acceptingWalkIns ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Slots Only
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
            >
              {savingSettings ? 'Saving...' : 'Save Profile & Schedule'}
            </button>
          </div>
        </form>

        <div className="lg:col-span-6 space-y-6">
          {/* Patient-Facing Availability & Shift Timings Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 mb-1">
                  <CalendarClock className="w-4 h-4" />
                  <span>Patient-Facing Schedule Preview · {todayIso}</span>
                </div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {doctorName || 'Attending Physician'} · {clinicName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {specialty} · {city} · {acceptingWalkIns ? 'Walk-ins welcome' : 'Booked slots only'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    'schedule',
                    `${clinicName} (${doctorName || 'Attending Physician'})\nOpen: ${workingDays.join(', ')}\nHours: ${draftScheduleLine}\nToday (${todayIso}): ${todayAvailability.isOpenDay ? `${todayAvailability.availableCount} of ${todayAvailability.totalCount} slots open` : 'Closed'}`,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedKey === 'schedule' ? 'Copied' : 'Copy Hours'}
              </button>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Working Days</span>
                <span className="font-medium text-slate-900">{workingDays.join(', ')}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Daily Shift Timings</span>
                <span className="font-mono text-slate-900 text-right">{draftScheduleLine}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Today ({todayAvailability.weekdayCode})</span>
                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                  {todayAvailability.isOpenDay
                    ? `${todayAvailability.availableCount} / ${todayAvailability.totalCount} slots open`
                    : 'Closed today'}
                </span>
              </div>
            </div>

            {todayAvailability.isOpenDay && todayAvailability.totalCount > 0 && (
              <div className="space-y-3">
                {todayAvailability.morningSlots.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      Morning Slots
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {todayAvailability.morningSlots.map((slot) => (
                        <div
                          key={`m-${slot.time24}`}
                          className={`px-2 py-1.5 rounded-md border text-[11px] font-mono tabular-nums text-center ${
                            slot.booked
                              ? 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                              : 'bg-white border-slate-200 text-slate-800'
                          }`}
                        >
                          {slot.label}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {todayAvailability.eveningSlots.length > 0 && (
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      Evening Slots
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {todayAvailability.eveningSlots.map((slot) => (
                        <div
                          key={`e-${slot.time24}`}
                          className={`px-2 py-1.5 rounded-md border text-[11px] font-mono tabular-nums text-center ${
                            slot.booked
                              ? 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                              : 'bg-white border-slate-200 text-slate-800'
                          }`}
                        >
                          {slot.label}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Reception Desk Payment & Fee Summary */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 mb-1">
                  <IndianRupee className="w-4 h-4" />
                  <span>Reception Desk Reference</span>
                </div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  OPD Fee &amp; Clinic UPI Quick Share
                </h3>
              </div>
              {upiId.trim() && (
                <button
                  type="button"
                  onClick={() => void copyText('clinic-upi', upiId.trim())}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedKey === 'clinic-upi' ? 'Copied' : 'Copy UPI ID'}
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
              <div className="p-3 flex items-center justify-between gap-3">
                <span className="text-slate-500">Standard OPD Fee</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  ₹{(Number(feeInr) || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="p-3 flex items-center justify-between gap-3">
                <span className="text-slate-500">Daily Revenue Goal</span>
                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                  ₹{(Number(targetInr) || 0).toLocaleString('en-IN')} / day
                </span>
              </div>
              <div className="p-3 flex items-center justify-between gap-3">
                <span className="text-slate-500">Clinic UPI ID</span>
                <span className="font-mono text-slate-900">
                  {upiId.trim() || 'Not configured'}
                </span>
              </div>
              <div className="p-3 flex items-center justify-between gap-3">
                <span className="text-slate-500">Active Subscription</span>
                <span className="font-mono font-semibold text-slate-900 uppercase">
                  {clinic.plan === 'free' ? 'Starter' : clinic.plan}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
