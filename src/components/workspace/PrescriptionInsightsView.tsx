import { useMemo, useState } from 'react';
import {
  Activity,
  Download,
  FileText,
  Pill,
  Repeat,
  Search,
  TrendingUp,
} from 'lucide-react';
import { getTodayIsoDate } from '../../lib/clinicService';
import { downloadPrescriptionPdf } from '../../lib/prescriptionPdf';
import {
  computePrescriptionInsights,
  type InsightsTimeframe,
} from '../../lib/rxAnalytics';
import type {
  AppointmentRecord,
  ClinicRecord,
  PatientRecord,
} from '../../types/clinic';

interface PrescriptionInsightsViewProps {
  clinic: ClinicRecord;
  patients: PatientRecord[];
  appointments: AppointmentRecord[];
  onNavigateQueue: () => void;
}

export function PrescriptionInsightsView({
  clinic,
  patients,
  appointments,
  onNavigateQueue,
}: PrescriptionInsightsViewProps) {
  const [timeframe, setTimeframe] = useState<InsightsTimeframe>('30d');
  const [search, setSearch] = useState('');

  const insights = useMemo(
    () => computePrescriptionInsights(appointments, patients, timeframe, search),
    [appointments, patients, timeframe, search],
  );

  const maxMedCount = insights.topMedications[0]?.count || 1;
  const maxDiagCount = insights.diagnosisTrends[0]?.count || 1;

  const handleExportInsightsCsv = () => {
    const today = getTodayIsoDate();
    const rows: string[][] = [
      ['Category', 'Label', 'Count', 'Share / Detail', 'Last Date'],
      ...insights.topMedications.map((m) => [
        'Medication',
        `"${m.name.replace(/"/g, '""')}"`,
        String(m.count),
        `${m.sharePct}% of Rx visits`,
        m.lastPrescribedDate,
      ]),
      ...insights.diagnosisTrends.map((d) => [
        'Diagnosis',
        `"${d.label.replace(/"/g, '""')}"`,
        String(d.count),
        `${d.sharePct}% (${d.trendLabel})`,
        d.lastSeenDate,
      ]),
      ...insights.recurringPatients.map((p) => [
        'Recurring Patient Ailment',
        `"${p.patientName.replace(/"/g, '""')} — ${p.primaryAilment.replace(/"/g, '""')}"`,
        String(p.visitCount),
        `"${p.latestRx.replace(/[\r\n"]+/g, ' ')}"`,
        p.lastVisitDate,
      ]),
    ];

    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clinic.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-rx-insights-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasClinicalData =
    insights.topMedications.length > 0 ||
    insights.diagnosisTrends.length > 0 ||
    insights.commonAilments.length > 0;

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 mb-1">Consultations Analyzed</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {insights.analyzedVisits}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {insights.visitsWithRx} with Rx notes
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 mb-1">Unique Medications</div>
          <div className="font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {insights.topMedications.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Extracted from digital Rx</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 mb-1">Distinct Diagnoses</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {insights.diagnosisTrends.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {insights.visitsWithDiagnosis} diagnosed visits
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 mb-1">Recurring Ailment Cases</div>
          <div className="font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {insights.recurringPatients.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Repeat visits &amp; chronic profiles</div>
        </div>
      </div>

      {/* Filter & Export Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              ['7d', '7 Days'],
              ['30d', '30 Days'],
              ['90d', '90 Days'],
              ['all', 'All Time'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTimeframe(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                timeframe === val
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter drug, diagnosis, or patient..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
          <button
            type="button"
            onClick={handleExportInsightsCsv}
            disabled={!hasClinicalData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {!hasClinicalData ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800 mb-1">
            No prescription or diagnosis data in this window
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto mb-5">
            Complete consultations with diagnosis notes and Rx items in the OPD Queue to populate
            medication rankings, diagnosis trends, and recurring ailment tracking.
          </p>
          <button
            type="button"
            onClick={onNavigateQueue}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
          >
            Go to OPD Queue
          </button>
        </div>
      ) : (
        <>
          {/* Two-Column Breakdown: Top Medications & Diagnosis Trends */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Top Prescribed Medications */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 mb-4">
                <div className="flex items-center gap-2">
                  <Pill className="w-4 h-4 text-teal-700" />
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Top Prescribed Medications
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {insights.topMedications.length} drugs
                </span>
              </div>

              {insights.topMedications.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No prescription lines match the current filter.
                </p>
              ) : (
                <div className="space-y-4">
                  {insights.topMedications.slice(0, 8).map((med, idx) => (
                    <div key={med.key} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <div className="font-medium text-slate-900 truncate">
                          <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {med.name}
                        </div>
                        <div className="font-mono text-xs text-slate-700 tabular-nums shrink-0">
                          <span className="font-semibold text-slate-900">{med.count}</span> Rx ·{' '}
                          {med.sharePct}%
                        </div>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-teal-700 rounded-full"
                          style={{
                            width: `${Math.max(8, Math.round((med.count / maxMedCount) * 100))}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="truncate">{med.sampleInstruction}</span>
                        <span className="font-mono shrink-0">{med.lastPrescribedDate}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Common Diagnoses Trends */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 mb-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-teal-700" />
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Common Diagnoses Trends
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {insights.diagnosisTrends.length} conditions
                </span>
              </div>

              {insights.diagnosisTrends.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No structured diagnoses recorded yet in this window.
                </p>
              ) : (
                <div className="space-y-4">
                  {insights.diagnosisTrends.slice(0, 8).map((diag, idx) => (
                    <div key={diag.key} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <div className="font-medium text-slate-900 truncate">
                          <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {diag.label}
                        </div>
                        <div className="font-mono text-xs text-slate-700 tabular-nums shrink-0">
                          <span className="font-semibold text-slate-900">{diag.count}</span>{' '}
                          {diag.count === 1 ? 'case' : 'cases'} · {diag.sharePct}%
                        </div>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-800 rounded-full"
                          style={{
                            width: `${Math.max(8, Math.round((diag.count / maxDiagCount) * 100))}%`,
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          Trend:{' '}
                          <span
                            className={`font-medium ${
                              diag.trendLabel === 'Rising'
                                ? 'text-amber-700'
                                : diag.trendLabel === 'Easing'
                                  ? 'text-teal-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {diag.trendLabel}
                          </span>{' '}
                          ({diag.recentCount} recent / {diag.previousCount} prior)
                        </span>
                        <span className="font-mono shrink-0">{diag.lastSeenDate}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Frequent Presenting Ailments Summary */}
          {insights.commonAilments.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-700" />
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Frequent Presenting Complaints &amp; Ailments
                  </h2>
                </div>
                <span className="text-xs text-slate-500">
                  Combined across diagnoses &amp; chief complaints
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {insights.commonAilments.slice(0, 8).map((item) => (
                  <div
                    key={item.key}
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <div className="text-xs font-medium text-slate-900 truncate mb-1">
                      {item.label}
                    </div>
                    <div className="font-mono text-xs text-slate-600 tabular-nums">
                      {item.count} {item.count === 1 ? 'visit' : 'visits'} · {item.uniquePatients}{' '}
                      {item.uniquePatients === 1 ? 'patient' : 'patients'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recurring Patient Ailments Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Repeat className="w-4 h-4 text-teal-700" />
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Recurring Patient Ailments &amp; Chronic Follow-Ups (
                  {insights.recurringPatients.length})
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                Patients with 2+ visits or chronic clinical notes
              </span>
            </div>

            {insights.recurringPatients.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Patients with multiple OPD visits or chronic notes on file appear here for fast
                follow-up review.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Patient</th>
                      <th className="py-3 px-4 text-right">Visits</th>
                      <th className="py-3 px-4">Recurring Ailment / History</th>
                      <th className="py-3 px-4">Latest Rx Summary</th>
                      <th className="py-3 px-4">Last Visit</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {insights.recurringPatients.map((item) => (
                      <tr key={item.patientId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-900">{item.patientName}</div>
                          <div className="text-xs font-mono text-slate-500">
                            {item.patientPhone}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {item.visitCount}
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-xs font-medium text-slate-900 truncate">
                            {item.primaryAilment}
                          </div>
                          {item.ailmentHistory.length > 1 && (
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {item.ailmentHistory.slice(1, 3).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-xs font-mono text-slate-600 truncate">
                            {item.latestRx}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {item.lastVisitDate}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              downloadPrescriptionPdf({
                                clinic,
                                appointment: item.latestAppointment,
                                patient: patients.find((p) => p.id === item.patientId),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Latest Rx PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
