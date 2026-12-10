import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Download, RotateCcw, TrendingUp, X } from 'lucide-react';
import {
  getAuthBearerToken,
  getTodayIsoDate,
  markInvoiceRefunded,
} from '../../lib/clinicService';
import { isStaticPagesHost } from '../../lib/staticFallbacks';
import type {
  AppointmentRecord,
  ClinicRecord,
  InvoiceRecord,
} from '../../types/clinic';

interface BillingViewProps {
  clinic: ClinicRecord;
  appointments: AppointmentRecord[];
  invoices: InvoiceRecord[];
}

interface DailySummaryResponse {
  revenueInr: number;
  dailyTargetInr: number;
  pctOfDailyTarget: number;
  remainingInr: number;
  projectedMonthlyInr: number;
  completionRate: number;
  statusLabel: string;
}

const REFUND_REASON_PRESETS = [
  'Duplicate payment recorded',
  'Visit cancelled / Patient left',
  'Doctor unavailable',
  'Fee concession / Billing adjustment',
] as const;

export function BillingView({ clinic, appointments, invoices }: BillingViewProps) {
  const today = getTodayIsoDate();
  const [summary, setSummary] = useState<DailySummaryResponse | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<InvoiceRecord | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundError, setRefundError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    let todayRevenue = 0;
    let totalPaidRevenue = 0;
    let upiTotal = 0;
    let cashTotal = 0;
    let cardTotal = 0;

    for (const inv of invoices) {
      if (inv.status !== 'paid') continue;
      totalPaidRevenue += inv.amountInr;
      if (inv.issuedDate === today) {
        todayRevenue += inv.amountInr;
      }
      if (inv.paymentMethod === 'upi') upiTotal += inv.amountInr;
      if (inv.paymentMethod === 'cash') cashTotal += inv.amountInr;
      if (inv.paymentMethod === 'card') cardTotal += inv.amountInr;
    }

    const todayAppts = appointments.filter((a) => a.scheduledDate === today);
    const todayCompleted = todayAppts.filter((a) => a.status === 'completed').length;

    return {
      todayRevenue,
      totalPaidRevenue,
      upiTotal,
      cashTotal,
      cardTotal,
      todayTotalCount: todayAppts.length,
      todayCompletedCount: todayCompleted,
    };
  }, [appointments, invoices, today]);

  useEffect(() => {
    if (isStaticPagesHost()) {
      return;
    }
    let cancelled = false;
    async function syncSummary() {
      try {
        const token = await getAuthBearerToken();
        const resp = await fetch('/api/reports/daily-summary', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            revenueInr: metrics.todayRevenue,
            dailyTargetInr: clinic.dailyRevenueTargetInr || 1000,
            completedCount: metrics.todayCompletedCount,
            totalCount: metrics.todayTotalCount,
          }),
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as DailySummaryResponse;
        if (!cancelled) setSummary(data);
      } catch {
        // Non-blocking fallback uses local math
      }
    }
    void syncSummary();
    return () => {
      cancelled = true;
    };
  }, [
    clinic.dailyRevenueTargetInr,
    metrics.todayCompletedCount,
    metrics.todayRevenue,
    metrics.todayTotalCount,
  ]);

  const targetInr = clinic.dailyRevenueTargetInr || 1000;
  const pct = summary
    ? summary.pctOfDailyTarget
    : Math.min(999, Math.round((metrics.todayRevenue / targetInr) * 100));
  const projectedMonthly = summary ? summary.projectedMonthlyInr : metrics.todayRevenue * 30;
  const statusLabel =
    summary?.statusLabel ||
    (pct >= 100 ? 'Target Achieved' : pct >= 60 ? 'On Pace' : 'Needs Boost');

  const openRefundModal = (inv: InvoiceRecord) => {
    setRefundTarget(inv);
    setRefundReason('');
    setRefundError(null);
    setError(null);
  };

  const handleConfirmRefund = async (e: FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    const cleanReason = refundReason.trim();
    if (cleanReason.length < 3) {
      setRefundError('Please enter a refund reason (at least 3 characters).');
      return;
    }
    setBusyId(refundTarget.id);
    setRefundError(null);
    setError(null);
    try {
      await markInvoiceRefunded(clinic.id, refundTarget.id, cleanReason);
      setRefundTarget(null);
      setRefundReason('');
    } catch (err) {
      setRefundError(err instanceof Error ? err.message : 'Unable to mark invoice refunded.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Invoice Number',
      'Issued Date',
      'Patient Name',
      'Amount (INR)',
      'Method',
      'Status',
      'Refund Reason',
    ];
    const rows = invoices.map((inv) => [
      inv.invoiceNumber,
      inv.issuedDate,
      `"${inv.patientName.replace(/"/g, '""')}"`,
      String(inv.amountInr),
      inv.paymentMethod.toUpperCase(),
      inv.status,
      `"${(inv.refundReason || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clinic.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-invoices-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Daily Target Pacing Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 mb-1">
              <TrendingUp className="w-4 h-4" />
              <span>Daily Revenue Pacing · {today}</span>
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              ₹{metrics.todayRevenue.toLocaleString('en-IN')}{' '}
              <span className="text-sm font-normal text-slate-500">
                of ₹{targetInr.toLocaleString('en-IN')} daily target
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">{pct}%</div>
              <div className="text-xs text-slate-500">{statusLabel}</div>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={invoices.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </div>
        </div>

        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mb-5">
          <div
            className="h-full bg-teal-700 transition-all duration-200"
            style={{ width: `${Math.min(100, pct)}%` }}
          />
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
          <div>
            <div className="text-slate-500 mb-0.5">Projected Monthly Run Rate</div>
            <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
              ₹{projectedMonthly.toLocaleString('en-IN')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 mb-0.5">UPI Collections</div>
            <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
              ₹{metrics.upiTotal.toLocaleString('en-IN')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 mb-0.5">Cash Collections</div>
            <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
              ₹{metrics.cashTotal.toLocaleString('en-IN')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 mb-0.5">All-Time Net Ledger</div>
            <div className="font-mono text-base font-semibold text-teal-700 tabular-nums">
              ₹{metrics.totalPaidRevenue.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Invoices Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Receipt &amp; Invoice Ledger ({invoices.length})
          </h3>
          {clinic.upiId && (
            <span className="font-mono text-xs text-slate-500">UPI: {clinic.upiId}</span>
          )}
        </div>

        {invoices.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Completed paid consultations automatically generate numbered receipts here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {inv.issuedDate}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {inv.patientName}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs uppercase text-slate-600">
                      {inv.paymentMethod}
                    </td>
                    <td className="py-3 px-4">
                      {inv.status === 'paid' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Paid
                        </span>
                      ) : (
                        <div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
                            <RotateCcw className="w-3.5 h-3.5" />
                            Refunded
                          </span>
                          {inv.refundReason && (
                            <div
                              title={inv.refundReason}
                              className="text-[11px] text-slate-500 max-w-[180px] truncate mt-0.5"
                            >
                              {inv.refundReason}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      ₹{inv.amountInr.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {inv.status === 'paid' ? (
                        <button
                          type="button"
                          disabled={busyId === inv.id}
                          onClick={() => openRefundModal(inv)}
                          className="text-xs font-medium text-slate-600 hover:text-red-700 disabled:opacity-50"
                        >
                          Refund
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Locked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Refund Reason Confirmation Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-50 text-red-700 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Confirm Receipt Refund
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    {refundTarget.invoiceNumber} · {refundTarget.patientName} · ₹
                    {refundTarget.amountInr.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close refund confirmation"
                onClick={() => setRefundTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              Refunding locks this receipt permanently and deducts ₹
              {refundTarget.amountInr.toLocaleString('en-IN')} from your net revenue ledger.
            </div>

            {refundError && (
              <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                {refundError}
              </div>
            )}

            <form onSubmit={(e) => void handleConfirmRefund(e)} className="space-y-3">
              <div>
                <div className="text-xs font-medium text-slate-700 mb-1.5">Quick Reason</div>
                <div className="flex flex-wrap gap-1.5">
                  {REFUND_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setRefundReason(preset);
                        setRefundError(null);
                      }}
                      className={`px-2.5 py-1 text-[11px] font-medium border rounded-md transition-colors ${
                        refundReason === preset
                          ? 'bg-teal-50 text-teal-800 border-teal-300'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Refund Reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  maxLength={200}
                  value={refundReason}
                  onChange={(e) => {
                    setRefundReason(e.target.value);
                    if (refundError) setRefundError(null);
                  }}
                  placeholder="Enter reason for audit trail (e.g. Duplicate UPI payment or visit cancelled)..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRefundTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === refundTarget.id}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg"
                >
                  {busyId === refundTarget.id ? 'Processing Refund...' : 'Confirm Refund'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
