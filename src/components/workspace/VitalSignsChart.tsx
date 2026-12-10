import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  HeartPulse,
  Minus,
  Scale,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  EMPTY_VITALS_DRAFT,
  NORMAL_BASELINE_VITALS,
  formatVitalsLine,
  type VitalsDraft,
} from '../../lib/examTemplates';
import {
  classifyBmi,
  classifyBp,
  classifyPulse,
  classifySpo2,
  classifyTemp,
  draftToVitalSignsRecord,
  hasAnyVitalSigns,
  type VitalAssessment,
  type VitalTimelinePoint,
  type VitalTone,
} from '../../lib/vitalsUtils';

export type VitalMetricTab = 'bp' | 'pulse' | 'spo2' | 'temp' | 'bmi' | 'overview';

interface VitalSignsChartProps {
  patientName: string;
  vitalsDraft: VitalsDraft;
  onChangeDraft: (next: VitalsDraft) => void;
  onCopyToNotes?: (draft: VitalsDraft) => void;
  timeline: VitalTimelinePoint[];
  readOnly?: boolean;
}

function getToneClasses(tone: VitalTone): string {
  switch (tone) {
    case 'normal':
      return 'text-emerald-700';
    case 'borderline':
      return 'text-amber-700';
    case 'alert':
      return 'text-red-700';
    default:
      return 'text-slate-400';
  }
}

function renderToneIcon(tone: VitalTone) {
  switch (tone) {
    case 'normal':
      return <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-700" />;
    case 'borderline':
      return <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />;
    case 'alert':
      return <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-700" />;
    default:
      return <Minus className="w-3.5 h-3.5 shrink-0 text-slate-400" />;
  }
}

function formatDeltaNumber(current: number | undefined, prev: number | undefined, unit = '', decimals = 0): string {
  if (current === undefined || prev === undefined) return '—';
  const diff = current - prev;
  if (Math.abs(diff) < (decimals > 0 ? 0.05 : 0.5)) return '0' + unit;
  const formatted = decimals > 0 ? diff.toFixed(decimals) : String(Math.round(diff));
  return `${diff > 0 ? '+' : ''}${formatted}${unit}`;
}

interface MetricConfig {
  id: Exclude<VitalMetricTab, 'overview'>;
  label: string;
  shortLabel: string;
  unit: string;
  normalMin: number;
  normalMax: number;
  normalText: string;
  scaleMin: number;
  scaleMax: number;
}

const METRIC_CONFIGS: Record<Exclude<VitalMetricTab, 'overview'>, MetricConfig> = {
  bp: {
    id: 'bp',
    label: 'Blood Pressure',
    shortLabel: 'BP',
    unit: 'mmHg',
    normalMin: 60,
    normalMax: 120,
    normalText: 'Normal <120/80 mmHg',
    scaleMin: 50,
    scaleMax: 180,
  },
  pulse: {
    id: 'pulse',
    label: 'Pulse Rate',
    shortLabel: 'Pulse',
    unit: 'bpm',
    normalMin: 60,
    normalMax: 100,
    normalText: 'Normal 60–100 bpm',
    scaleMin: 45,
    scaleMax: 140,
  },
  spo2: {
    id: 'spo2',
    label: 'SpO2 Saturation',
    shortLabel: 'SpO2',
    unit: '%',
    normalMin: 95,
    normalMax: 100,
    normalText: 'Normal 95–100%',
    scaleMin: 86,
    scaleMax: 100,
  },
  temp: {
    id: 'temp',
    label: 'Temperature',
    shortLabel: 'Temp',
    unit: '°F',
    normalMin: 97.0,
    normalMax: 99.0,
    normalText: 'Afebrile 97.0–99.0 °F',
    scaleMin: 96.0,
    scaleMax: 104.0,
  },
  bmi: {
    id: 'bmi',
    label: 'Body Mass Index',
    shortLabel: 'BMI',
    unit: 'kg/m²',
    normalMin: 18.5,
    normalMax: 24.9,
    normalText: 'Normal 18.5–24.9 kg/m²',
    scaleMin: 15,
    scaleMax: 38,
  },
};

export function VitalSignsChart({
  patientName,
  vitalsDraft,
  onChangeDraft,
  onCopyToNotes,
  timeline,
  readOnly = false,
}: VitalSignsChartProps) {
  const [activeMetric, setActiveMetric] = useState<VitalMetricTab>('bp');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);

  const currentVitals = useMemo(
    () => draftToVitalSignsRecord(vitalsDraft),
    [vitalsDraft],
  );

  // Also check current point on timeline (which combines structured + fallback diagnosis)
  const currentPoint = useMemo(
    () => timeline.find((p) => p.isCurrent) || null,
    [timeline],
  );

  const displayVitals = useMemo(() => {
    if (readOnly && currentPoint) {
      return currentPoint.vitals;
    }
    return hasAnyVitalSigns(currentVitals)
      ? currentVitals
      : currentPoint?.vitals || {};
  }, [readOnly, currentPoint, currentVitals]);

  const previousRecordedPoint = useMemo(() => {
    const prior = timeline.filter((p) => !p.isCurrent && hasAnyVitalSigns(p.vitals));
    return prior.length > 0 ? prior[prior.length - 1] : null;
  }, [timeline]);

  const recordedVisitsCount = useMemo(
    () => timeline.filter((p) => hasAnyVitalSigns(p.vitals)).length,
    [timeline],
  );

  const bpAssess = classifyBp(displayVitals.bpSystolic, displayVitals.bpDiastolic);
  const pulseAssess = classifyPulse(displayVitals.pulseBpm);
  const spo2Assess = classifySpo2(displayVitals.spo2Pct);
  const tempAssess = classifyTemp(displayVitals.tempF);
  const bmiAssess = classifyBmi(displayVitals.bmi);

  const parameterRows: Array<{
    metric: Exclude<VitalMetricTab, 'overview'>;
    label: string;
    icon: typeof Activity;
    valueText: string;
    assessment: VitalAssessment;
    deltaText: string;
    currentNumeric?: number;
    normStartPct?: number;
    normEndPct?: number;
    markerPct?: number;
  }> = useMemo(() => {
    const prev = previousRecordedPoint?.vitals;
    const clampPct = (val: number, min: number, max: number) =>
      Math.max(2, Math.min(98, ((val - min) / (max - min)) * 100));

    const bpDelta =
      displayVitals.bpSystolic !== undefined &&
      displayVitals.bpDiastolic !== undefined &&
      prev?.bpSystolic !== undefined &&
      prev?.bpDiastolic !== undefined
        ? `${displayVitals.bpSystolic - prev.bpSystolic >= 0 ? '+' : ''}${
            displayVitals.bpSystolic - prev.bpSystolic
          }/${displayVitals.bpDiastolic - prev.bpDiastolic >= 0 ? '+' : ''}${
            displayVitals.bpDiastolic - prev.bpDiastolic
          }`
        : '—';

    return [
      {
        metric: 'bp',
        label: 'Blood Pressure',
        icon: HeartPulse,
        valueText:
          displayVitals.bpSystolic !== undefined && displayVitals.bpDiastolic !== undefined
            ? `${displayVitals.bpSystolic}/${displayVitals.bpDiastolic} mmHg`
            : '—',
        assessment: bpAssess,
        deltaText: bpDelta,
        currentNumeric: displayVitals.bpSystolic,
        normStartPct: clampPct(90, 60, 180),
        normEndPct: clampPct(120, 60, 180),
        markerPct:
          displayVitals.bpSystolic !== undefined
            ? clampPct(displayVitals.bpSystolic, 60, 180)
            : undefined,
      },
      {
        metric: 'pulse',
        label: 'Pulse Rate',
        icon: Activity,
        valueText: displayVitals.pulseBpm !== undefined ? `${displayVitals.pulseBpm} bpm` : '—',
        assessment: pulseAssess,
        deltaText: formatDeltaNumber(displayVitals.pulseBpm, prev?.pulseBpm, ' bpm', 0),
        currentNumeric: displayVitals.pulseBpm,
        normStartPct: clampPct(60, 40, 140),
        normEndPct: clampPct(100, 40, 140),
        markerPct:
          displayVitals.pulseBpm !== undefined
            ? clampPct(displayVitals.pulseBpm, 40, 140)
            : undefined,
      },
      {
        metric: 'spo2',
        label: 'SpO2',
        icon: Wind,
        valueText: displayVitals.spo2Pct !== undefined ? `${displayVitals.spo2Pct}%` : '—',
        assessment: spo2Assess,
        deltaText: formatDeltaNumber(displayVitals.spo2Pct, prev?.spo2Pct, '%', 0),
        currentNumeric: displayVitals.spo2Pct,
        normStartPct: clampPct(95, 85, 100),
        normEndPct: clampPct(100, 85, 100),
        markerPct:
          displayVitals.spo2Pct !== undefined
            ? clampPct(displayVitals.spo2Pct, 85, 100)
            : undefined,
      },
      {
        metric: 'temp',
        label: 'Temperature',
        icon: Thermometer,
        valueText: displayVitals.tempF !== undefined ? `${displayVitals.tempF.toFixed(1)} °F` : '—',
        assessment: tempAssess,
        deltaText: formatDeltaNumber(displayVitals.tempF, prev?.tempF, '°F', 1),
        currentNumeric: displayVitals.tempF,
        normStartPct: clampPct(97.0, 95.5, 104.0),
        normEndPct: clampPct(99.0, 95.5, 104.0),
        markerPct:
          displayVitals.tempF !== undefined
            ? clampPct(displayVitals.tempF, 95.5, 104.0)
            : undefined,
      },
      {
        metric: 'bmi',
        label: 'BMI',
        icon: Scale,
        valueText: displayVitals.bmi !== undefined ? `${displayVitals.bmi.toFixed(1)} kg/m²` : '—',
        assessment: bmiAssess,
        deltaText: formatDeltaNumber(displayVitals.bmi, prev?.bmi, '', 1),
        currentNumeric: displayVitals.bmi,
        normStartPct: clampPct(18.5, 14, 38),
        normEndPct: clampPct(24.9, 14, 38),
        markerPct:
          displayVitals.bmi !== undefined ? clampPct(displayVitals.bmi, 14, 38) : undefined,
      },
    ];
  }, [displayVitals, previousRecordedPoint, bpAssess, pulseAssess, spo2Assess, tempAssess, bmiAssess]);

  const hasNotesText = Boolean(formatVitalsLine(vitalsDraft));

  // Filter timeline points that actually have the selected metric
  const metricPoints = useMemo(() => {
    if (activeMetric === 'overview') return [];
    return timeline.filter((pt) => {
      const v = pt.vitals;
      if (activeMetric === 'bp') return v.bpSystolic !== undefined && v.bpDiastolic !== undefined;
      if (activeMetric === 'pulse') return v.pulseBpm !== undefined;
      if (activeMetric === 'spo2') return v.spo2Pct !== undefined;
      if (activeMetric === 'temp') return v.tempF !== undefined;
      if (activeMetric === 'bmi') return v.bmi !== undefined;
      return false;
    });
  }, [timeline, activeMetric]);

  const inspectedPoint = useMemo(() => {
    if (metricPoints.length === 0) return null;
    if (selectedPointId) {
      const match = metricPoints.find((p) => p.appointmentId === selectedPointId);
      if (match) return match;
    }
    return metricPoints[metricPoints.length - 1];
  }, [metricPoints, selectedPointId]);

  const renderSvgChart = () => {
    if (activeMetric === 'overview') {
      return (
        <div className="p-4 space-y-3">
          <div className="text-[11px] text-slate-500">
            Current reading mapped across normal clinical thresholds (green band = target range).
          </div>
          <div className="space-y-3">
            {parameterRows.map((row) => (
              <div key={row.metric} className="grid grid-cols-12 items-center gap-2.5">
                <div className="col-span-4 sm:col-span-3 text-xs font-medium text-slate-700 truncate">
                  {row.label}
                </div>
                <div className="col-span-5 sm:col-span-6">
                  <div className="relative h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                    {row.normStartPct !== undefined && row.normEndPct !== undefined && (
                      <div
                        className="absolute inset-y-0 bg-emerald-500/20 border-x border-emerald-600/30"
                        style={{
                          left: `${row.normStartPct}%`,
                          width: `${Math.max(6, row.normEndPct - row.normStartPct)}%`,
                        }}
                      />
                    )}
                    {row.markerPct !== undefined && (
                      <div
                        className={`absolute top-0 bottom-0 w-1.5 -ml-[3px] rounded-[1px] ${
                          row.assessment.tone === 'normal'
                            ? 'bg-emerald-700'
                            : row.assessment.tone === 'borderline'
                              ? 'bg-amber-600'
                              : 'bg-red-600'
                        }`}
                        style={{ left: `${row.markerPct}%` }}
                      />
                    )}
                  </div>
                </div>
                <div className="col-span-3 text-right font-mono text-[11px] font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                  {row.valueText}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    const cfg = METRIC_CONFIGS[activeMetric];

    if (metricPoints.length === 0) {
      return (
        <div className="px-4 py-8 text-center">
          <p className="text-xs font-medium text-slate-700">
            No {cfg.label.toLowerCase()} readings recorded yet for {patientName}.
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Enter {cfg.shortLabel} above{!readOnly ? ' or click + Normal Baseline' : ''} to plot the clinical reference chart.
          </p>
        </div>
      );
    }

    // SVG dimensions
    const svgW = 540;
    const svgH = 178;
    const padL = 44;
    const padR = 20;
    const padT = 18;
    const padB = 30;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    // Collect numeric values for dynamic Y scale
    const values: number[] = [cfg.normalMin, cfg.normalMax];
    for (const pt of metricPoints) {
      const v = pt.vitals;
      if (activeMetric === 'bp') {
        if (v.bpSystolic !== undefined) values.push(v.bpSystolic);
        if (v.bpDiastolic !== undefined) values.push(v.bpDiastolic);
      } else if (activeMetric === 'pulse' && v.pulseBpm !== undefined) {
        values.push(v.pulseBpm);
      } else if (activeMetric === 'spo2' && v.spo2Pct !== undefined) {
        values.push(v.spo2Pct);
      } else if (activeMetric === 'temp' && v.tempF !== undefined) {
        values.push(v.tempF);
      } else if (activeMetric === 'bmi' && v.bmi !== undefined) {
        values.push(v.bmi);
      }
    }

    const rawMin = Math.min(...values, cfg.scaleMin);
    const rawMax = Math.max(...values, cfg.scaleMax);
    const marginY = activeMetric === 'temp' ? 0.8 : activeMetric === 'spo2' ? 2 : 6;
    const yMin = activeMetric === 'spo2' ? Math.max(50, rawMin - marginY) : Math.floor(rawMin - marginY);
    const yMax = activeMetric === 'spo2' ? 101 : Math.ceil(rawMax + marginY);

    const toX = (idx: number, total: number) => {
      if (total <= 1) return padL + plotW * 0.5;
      return padL + (idx / (total - 1)) * plotW;
    };

    const toY = (val: number) => {
      const ratio = (val - yMin) / Math.max(0.1, yMax - yMin);
      return padT + plotH - ratio * plotH;
    };

    const normTopY = toY(Math.min(yMax, cfg.normalMax));
    const normBotY = toY(Math.max(yMin, cfg.normalMin));
    const normHeight = Math.max(2, normBotY - normTopY);

    const yTicks = [yMin, yMin + (yMax - yMin) * 0.5, yMax].map((val) =>
      activeMetric === 'temp' || activeMetric === 'bmi' ? Number(val.toFixed(1)) : Math.round(val),
    );

    const singleSeriesValues = metricPoints.map((pt) => {
      if (activeMetric === 'pulse') return pt.vitals.pulseBpm ?? 0;
      if (activeMetric === 'spo2') return pt.vitals.spo2Pct ?? 0;
      if (activeMetric === 'temp') return pt.vitals.tempF ?? 0;
      if (activeMetric === 'bmi') return pt.vitals.bmi ?? 0;
      return pt.vitals.bpSystolic ?? 0;
    });

    const primaryPolyline = metricPoints
      .map((_, i) => `${toX(i, metricPoints.length)},${toY(singleSeriesValues[i])}`)
      .join(' ');

    const diastolicPolyline =
      activeMetric === 'bp'
        ? metricPoints
            .map((pt, i) => `${toX(i, metricPoints.length)},${toY(pt.vitals.bpDiastolic ?? 0)}`)
            .join(' ')
        : '';

    const getInspectedText = () => {
      if (!inspectedPoint) return '';
      const v = inspectedPoint.vitals;
      if (activeMetric === 'bp' && v.bpSystolic !== undefined && v.bpDiastolic !== undefined) {
        return `${v.bpSystolic}/${v.bpDiastolic} mmHg`;
      }
      if (activeMetric === 'pulse' && v.pulseBpm !== undefined) return `${v.pulseBpm} bpm`;
      if (activeMetric === 'spo2' && v.spo2Pct !== undefined) return `${v.spo2Pct}%`;
      if (activeMetric === 'temp' && v.tempF !== undefined) return `${v.tempF.toFixed(1)} °F`;
      if (activeMetric === 'bmi' && v.bmi !== undefined) return `${v.bmi.toFixed(1)} kg/m²`;
      return '—';
    };

    return (
      <div className="p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-3 text-slate-600">
            <span className="font-semibold text-slate-800">{cfg.label} Trend</span>
            <span className="font-mono text-emerald-700">{cfg.normalText}</span>
            {activeMetric === 'bp' && (
              <span className="inline-flex items-center gap-2 text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-teal-700 inline-block" /> Sys
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-sky-600 inline-block" /> Dia
                </span>
              </span>
            )}
          </div>
          {inspectedPoint && (
            <div className="font-mono tabular-nums text-slate-700">
              {inspectedPoint.isCurrent ? 'Current Visit' : inspectedPoint.shortDate} · #
              {String(inspectedPoint.tokenNumber).padStart(2, '0')} ·{' '}
              <span className="font-semibold text-slate-900">{getInspectedText()}</span>
            </div>
          )}
        </div>

        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-44 select-none"
          role="img"
          aria-label={`${cfg.label} chart for ${patientName}`}
        >
          {/* Normal Reference Range Band */}
          <rect
            x={padL}
            y={normTopY}
            width={plotW}
            height={normHeight}
            fill="#0F766E"
            fillOpacity={0.07}
          />
          <line
            x1={padL}
            y1={normTopY}
            x2={svgW - padR}
            y2={normTopY}
            stroke="#0F766E"
            strokeOpacity={0.25}
            strokeDasharray="3 3"
          />
          <line
            x1={padL}
            y1={normBotY}
            x2={svgW - padR}
            y2={normBotY}
            stroke="#0F766E"
            strokeOpacity={0.25}
            strokeDasharray="3 3"
          />

          {/* Horizontal Y-Axis Gridlines */}
          {yTicks.map((tick) => {
            const ty = toY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={ty}
                  x2={svgW - padR}
                  y2={ty}
                  stroke="#E2E8F0"
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={ty + 3}
                  textAnchor="end"
                  fontSize="10"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fill="#64748B"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Primary Trend Line */}
          {metricPoints.length > 1 && (
            <polyline
              fill="none"
              stroke="#0F766E"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={primaryPolyline}
            />
          )}

          {/* Secondary Diastolic Line for BP */}
          {activeMetric === 'bp' && metricPoints.length > 1 && (
            <polyline
              fill="none"
              stroke="#0284C7"
              strokeWidth={2}
              strokeDasharray="4 2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={diastolicPolyline}
            />
          )}

          {/* Interactive Data Points */}
          {metricPoints.map((pt, i) => {
            const cx = toX(i, metricPoints.length);
            const cy = toY(singleSeriesValues[i]);
            const isSelected = inspectedPoint?.appointmentId === pt.appointmentId;
            const diaCy =
              activeMetric === 'bp' && pt.vitals.bpDiastolic !== undefined
                ? toY(pt.vitals.bpDiastolic)
                : null;

            return (
              <g
                key={pt.appointmentId}
                className="cursor-pointer"
                onClick={() => setSelectedPointId(pt.appointmentId)}
                onMouseEnter={() => setSelectedPointId(pt.appointmentId)}
              >
                <line
                  x1={cx}
                  y1={padT}
                  x2={cx}
                  y2={svgH - padB}
                  stroke={isSelected ? '#CBD5E1' : 'transparent'}
                  strokeDasharray="2 2"
                />
                {pt.isCurrent && (
                  <circle cx={cx} cy={cy} r={8} fill="#0F766E" fillOpacity={0.14} />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 5 : 4}
                  fill="#FFFFFF"
                  stroke="#0F766E"
                  strokeWidth={2.2}
                />
                <text
                  x={cx}
                  y={cy - 9}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fill="#0F172A"
                >
                  {activeMetric === 'bp'
                    ? `${pt.vitals.bpSystolic}/${pt.vitals.bpDiastolic}`
                    : activeMetric === 'temp' || activeMetric === 'bmi'
                      ? singleSeriesValues[i].toFixed(1)
                      : singleSeriesValues[i]}
                </text>

                {diaCy !== null && (
                  <circle
                    cx={cx}
                    cy={diaCy}
                    r={isSelected ? 4.5 : 3.5}
                    fill="#FFFFFF"
                    stroke="#0284C7"
                    strokeWidth={2}
                  />
                )}

                <text
                  x={cx}
                  y={svgH - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight={pt.isCurrent ? '600' : '400'}
                  fill={pt.isCurrent ? '#0F766E' : '#64748B'}
                >
                  {pt.isCurrent ? `Today #${pt.tokenNumber}` : pt.shortDate}
                </text>
              </g>
            );
          })}
        </svg>

        {metricPoints.length === 1 && (
          <div className="text-[11px] text-slate-500 text-center">
            Baseline visit plotted against normal reference range — follow-up visits will draw the trend line automatically.
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HeartPulse className="w-4 h-4 text-teal-700 shrink-0" />
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Structured Vital Signs &amp; Chart
            </h3>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              {recordedVisitsCount} {recordedVisitsCount === 1 ? 'visit' : 'visits'} recorded · BP, Pulse, SpO2, Temp, BMI
            </p>
          </div>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const baseline = {
                  ...NORMAL_BASELINE_VITALS,
                  weightKg: vitalsDraft.weightKg,
                  heightCm: vitalsDraft.heightCm,
                };
                onChangeDraft(baseline);
              }}
              className="text-[11px] font-medium text-slate-600 hover:text-teal-700 whitespace-nowrap shrink-0"
            >
              + Normal Baseline
            </button>
            <button
              type="button"
              onClick={() => onChangeDraft(EMPTY_VITALS_DRAFT)}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-700 whitespace-nowrap shrink-0"
            >
              Clear
            </button>
            {onCopyToNotes && (
              <button
                type="button"
                disabled={!hasNotesText}
                onClick={() => onCopyToNotes(vitalsDraft)}
                className="px-2.5 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 disabled:opacity-45 border border-teal-200 rounded-md whitespace-nowrap shrink-0"
              >
                Copy to Notes
              </button>
            )}
          </div>
        )}
      </div>

      {/* Structured Vitals Inputs + Auto BMI */}
      {!readOnly && (
        <div className="p-3.5 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-white">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              BP (mmHg)
            </label>
            <input
              type="text"
              aria-label="Blood pressure mmHg"
              placeholder="120/80"
              maxLength={15}
              value={vitalsDraft.bp}
              onChange={(e) => onChangeDraft({ ...vitalsDraft, bp: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Pulse (bpm)
            </label>
            <input
              type="number"
              min={25}
              max={250}
              aria-label="Pulse bpm"
              placeholder="76"
              value={vitalsDraft.pulse}
              onChange={(e) => onChangeDraft({ ...vitalsDraft, pulse: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              SpO2 (%)
            </label>
            <input
              type="number"
              min={50}
              max={100}
              aria-label="SpO2 percent"
              placeholder="99"
              value={vitalsDraft.spo2}
              onChange={(e) => onChangeDraft({ ...vitalsDraft, spo2: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Temp (°F)
            </label>
            <input
              type="number"
              step="0.1"
              min={90}
              max={110}
              aria-label="Temperature Fahrenheit"
              placeholder="98.4"
              value={vitalsDraft.tempF}
              onChange={(e) => onChangeDraft({ ...vitalsDraft, tempF: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Weight (kg)
            </label>
            <input
              type="number"
              step="0.1"
              min={1}
              max={350}
              aria-label="Weight kg"
              placeholder="68.0"
              value={vitalsDraft.weightKg}
              onChange={(e) => onChangeDraft({ ...vitalsDraft, weightKg: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Height (cm)
            </label>
            <input
              type="number"
              step="0.5"
              min={30}
              max={250}
              aria-label="Height cm"
              placeholder="170"
              value={vitalsDraft.heightCm}
              onChange={(e) => onChangeDraft({ ...vitalsDraft, heightCm: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>
          <div className="col-span-2 flex flex-col justify-end">
            <div className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-600">Auto BMI</span>
              <span className={`font-mono text-xs font-semibold tabular-nums ${getToneClasses(bmiAssess.tone)}`}>
                {displayVitals.bmi !== undefined
                  ? `${displayVitals.bmi.toFixed(1)} kg/m² · ${bmiAssess.label}`
                  : 'Enter Wt & Ht'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 5-Row Clinical Assessment Summary Table */}
      <div className="overflow-x-auto border-b border-slate-200">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-medium text-slate-500">
              <th className="py-2 px-3">Vital Sign</th>
              <th className="py-2 px-3">Reading</th>
              <th className="py-2 px-3 hidden sm:table-cell">Normal Range</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3 text-right">vs. Prev</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {parameterRows.map((row) => {
              const Icon = row.icon;
              const isSelected = activeMetric === row.metric;
              return (
                <tr
                  key={row.metric}
                  onClick={() => setActiveMetric(row.metric)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      {row.label}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {row.valueText}
                  </td>
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-500 tabular-nums hidden sm:table-cell whitespace-nowrap">
                    {row.assessment.referenceRange}
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${getToneClasses(row.assessment.tone)}`}>
                      {renderToneIcon(row.assessment.tone)}
                      {row.assessment.label}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                    {row.deltaText}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Metric Chart Selector Tabs */}
      <div className="px-3.5 pt-3 flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-2.5">
        {(
          [
            { id: 'bp', label: 'BP (mmHg)' },
            { id: 'pulse', label: 'Pulse (bpm)' },
            { id: 'spo2', label: 'SpO2 (%)' },
            { id: 'temp', label: 'Temp (°F)' },
            { id: 'bmi', label: 'BMI' },
            { id: 'overview', label: 'All Overview' },
          ] as const
        ).map((tab) => {
          const active = activeMetric === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveMetric(tab.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Chart Plot */}
      {renderSvgChart()}
    </div>
  );
}
