import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, RotateCcw, TrendingUp } from 'lucide-react';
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

export function BillingView({ clinic, appointments, invoices }: BillingViewProps) {
  const today = getTodayIsoDate();
  const [summary, setSummary] = useState<DailySummaryResponse | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const handleRefund = async (inv: InvoiceRecord) => {
    setBusyId(inv.id);
    setError(null);
    try {
      await markInvoiceRefunded(clinic.id, inv.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark invoice refunded.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Invoice Number', 'Issued Date', 'Patient Name', 'Amount (INR)', 'Method', 'Status'];
    const rows = invoices.map((inv) => [
      inv.invoiceNumber,
      inv.issuedDate,
      `"${inv.patientName.replace(/"/g, '""')}"`,
      String(inv.amountInr),
      inv.paymentMethod.toUpperCase(),
      inv.status,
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
                    <td className="py-3 px-4 whitespace-nowrap">
                      {inv.status === 'paid' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Paid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          <RotateCcw className="w-3.5 h-3.5" />
                          Refunded
                        </span>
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
                          onClick={() => void handleRefund(inv)}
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
    </div>
  );
}
