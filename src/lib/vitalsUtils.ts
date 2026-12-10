import type { AppointmentRecord, VitalSignsRecord } from '../types/clinic';
import type { VitalsDraft } from './examTemplates';

export type VitalTone = 'normal' | 'borderline' | 'alert' | 'muted';

export interface VitalAssessment {
  label: string;
  tone: VitalTone;
  referenceRange: string;
}

export interface VitalTimelinePoint {
  appointmentId: string;
  scheduledDate: string;
  shortDate: string;
  tokenNumber: number;
  slotTime: string;
  isCurrent: boolean;
  vitals: VitalSignsRecord;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function inRange(val: number | undefined, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

function parseBoundedFloat(raw: string | undefined, min: number, max: number): number | undefined {
  if (!raw) return undefined;
  const num = Number.parseFloat(raw.trim());
  if (!Number.isFinite(num) || num < min || num > max) return undefined;
  return num;
}

export function computeBmi(weightKg?: number, heightCm?: number): number | undefined {
  if (!inRange(weightKg, 1, 350) || !inRange(heightCm, 30, 250)) {
    return undefined;
  }
  const heightM = heightCm / 100;
  const raw = weightKg / (heightM * heightM);
  const rounded = round1(raw);
  return inRange(rounded, 5, 90) ? rounded : undefined;
}

export function sanitizeVitalSignsRecord(
  input: VitalSignsRecord | undefined | null,
): VitalSignsRecord | undefined {
  if (!input) return undefined;
  const clean: VitalSignsRecord = {};

  if (inRange(input.bpSystolic, 40, 300)) clean.bpSystolic = Math.round(input.bpSystolic);
  if (inRange(input.bpDiastolic, 20, 200)) clean.bpDiastolic = Math.round(input.bpDiastolic);
  if (inRange(input.pulseBpm, 25, 250)) clean.pulseBpm = Math.round(input.pulseBpm);
  if (inRange(input.spo2Pct, 50, 100)) clean.spo2Pct = Math.round(input.spo2Pct);
  if (inRange(input.tempF, 90, 110)) clean.tempF = round1(input.tempF);
  if (inRange(input.weightKg, 1, 350)) clean.weightKg = round1(input.weightKg);
  if (inRange(input.heightCm, 30, 250)) clean.heightCm = round1(input.heightCm);

  const bmi = computeBmi(clean.weightKg, clean.heightCm) ?? (inRange(input.bmi, 5, 90) ? round1(input.bmi) : undefined);
  if (bmi !== undefined) clean.bmi = bmi;

  return Object.keys(clean).length > 0 ? clean : undefined;
}

export function draftToVitalSignsRecord(draft: VitalsDraft): VitalSignsRecord {
  const result: VitalSignsRecord = {};

  const bpMatch = draft.bp.trim().match(/^(\d{2,3})\s*[/\\-]\s*(\d{2,3})$/);
  if (bpMatch) {
    const sys = Number.parseInt(bpMatch[1], 10);
    const dia = Number.parseInt(bpMatch[2], 10);
    if (inRange(sys, 40, 300)) result.bpSystolic = sys;
    if (inRange(dia, 20, 200)) result.bpDiastolic = dia;
  }

  const pulse = parseBoundedFloat(draft.pulse, 25, 250);
  if (pulse !== undefined) result.pulseBpm = Math.round(pulse);

  const spo2 = parseBoundedFloat(draft.spo2, 50, 100);
  if (spo2 !== undefined) result.spo2Pct = Math.round(spo2);

  const tempF = parseBoundedFloat(draft.tempF, 90, 110);
  if (tempF !== undefined) result.tempF = round1(tempF);

  const weightKg = parseBoundedFloat(draft.weightKg, 1, 350);
  if (weightKg !== undefined) result.weightKg = round1(weightKg);

  const heightCm = parseBoundedFloat(draft.heightCm, 30, 250);
  if (heightCm !== undefined) result.heightCm = round1(heightCm);

  const bmi = computeBmi(result.weightKg, result.heightCm);
  if (bmi !== undefined) result.bmi = bmi;

  return result;
}

export function vitalSignsRecordToDraft(vitals?: VitalSignsRecord | null): VitalsDraft {
  if (!vitals) {
    return {
      bp: '',
      pulse: '',
      tempF: '',
      spo2: '',
      weightKg: '',
      heightCm: '',
    };
  }
  const bp =
    vitals.bpSystolic !== undefined && vitals.bpDiastolic !== undefined
      ? `${vitals.bpSystolic}/${vitals.bpDiastolic}`
      : '';
  return {
    bp,
    pulse: vitals.pulseBpm !== undefined ? String(vitals.pulseBpm) : '',
    tempF: vitals.tempF !== undefined ? String(vitals.tempF) : '',
    spo2: vitals.spo2Pct !== undefined ? String(vitals.spo2Pct) : '',
    weightKg: vitals.weightKg !== undefined ? String(vitals.weightKg) : '',
    heightCm: vitals.heightCm !== undefined ? String(vitals.heightCm) : '',
  };
}

export function parseVitalsFromDiagnosis(text?: string | null): VitalSignsRecord {
  if (!text) return {};
  const result: VitalSignsRecord = {};

  const bpMatch = text.match(/\bBP\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i);
  if (bpMatch) {
    const sys = Number.parseInt(bpMatch[1], 10);
    const dia = Number.parseInt(bpMatch[2], 10);
    if (inRange(sys, 40, 300)) result.bpSystolic = sys;
    if (inRange(dia, 20, 200)) result.bpDiastolic = dia;
  }

  const prMatch = text.match(/\b(?:PR|Pulse|HR)\s*[:=]?\s*(\d{2,3})\b/i);
  if (prMatch) {
    const pr = Number.parseInt(prMatch[1], 10);
    if (inRange(pr, 25, 250)) result.pulseBpm = pr;
  }

  const spo2Match = text.match(/\bSpO2\s*[:=]?\s*(\d{2,3})\s*%?/i);
  if (spo2Match) {
    const spo2 = Number.parseInt(spo2Match[1], 10);
    if (inRange(spo2, 50, 100)) result.spo2Pct = spo2;
  }

  const tempMatch = text.match(/\b(?:Temp|T)\s*[:=]?\s*(\d{2,3}(?:\.\d{1,2})?)/i);
  if (tempMatch) {
    const temp = Number.parseFloat(tempMatch[1]);
    if (inRange(temp, 90, 110)) result.tempF = round1(temp);
  }

  const wtMatch = text.match(/\b(?:Wt|Weight)\s*[:=]?\s*(\d{1,3}(?:\.\d{1,2})?)\s*(?:kg)?/i);
  if (wtMatch) {
    const wt = Number.parseFloat(wtMatch[1]);
    if (inRange(wt, 1, 350)) result.weightKg = round1(wt);
  }

  const htMatch = text.match(/\b(?:Ht|Height)\s*[:=]?\s*(\d{2,3}(?:\.\d{1,2})?)\s*(?:cm)?/i);
  if (htMatch) {
    const ht = Number.parseFloat(htMatch[1]);
    if (inRange(ht, 30, 250)) result.heightCm = round1(ht);
  }

  const bmiMatch = text.match(/\bBMI\s*[:=]?\s*(\d{1,2}(?:\.\d{1,2})?)/i);
  if (bmiMatch) {
    const parsedBmi = Number.parseFloat(bmiMatch[1]);
    if (inRange(parsedBmi, 5, 90)) result.bmi = round1(parsedBmi);
  }

  const computed = computeBmi(result.weightKg, result.heightCm);
  if (computed !== undefined) {
    result.bmi = computed;
  }

  return result;
}

export function mergeVitalSources(
  structured?: VitalSignsRecord | null,
  fallbackText?: string | null,
): VitalSignsRecord {
  const parsed = parseVitalsFromDiagnosis(fallbackText);
  const combined: VitalSignsRecord = {
    ...parsed,
    ...(structured || {}),
  };
  const bmi = computeBmi(combined.weightKg, combined.heightCm) ?? combined.bmi;
  if (bmi !== undefined) combined.bmi = bmi;
  return sanitizeVitalSignsRecord(combined) || {};
}

export function hasAnyVitalSigns(vitals?: VitalSignsRecord | null): boolean {
  if (!vitals) return false;
  return (
    vitals.bpSystolic !== undefined ||
    vitals.bpDiastolic !== undefined ||
    vitals.pulseBpm !== undefined ||
    vitals.spo2Pct !== undefined ||
    vitals.tempF !== undefined ||
    vitals.weightKg !== undefined ||
    vitals.heightCm !== undefined ||
    vitals.bmi !== undefined
  );
}

export function classifyBp(sys?: number, dia?: number): VitalAssessment {
  const referenceRange = '<120/80 mmHg';
  if (sys === undefined || dia === undefined) {
    return { label: 'Not recorded', tone: 'muted', referenceRange };
  }
  if (sys < 90 || dia < 60) {
    return { label: 'Low BP', tone: 'alert', referenceRange };
  }
  if (sys >= 140 || dia >= 90) {
    return { label: 'High BP', tone: 'alert', referenceRange };
  }
  if ((sys >= 130 && sys <= 139) || (dia >= 80 && dia <= 89)) {
    return { label: 'Stage 1 High', tone: 'borderline', referenceRange };
  }
  if (sys >= 120 && sys <= 129 && dia < 80) {
    return { label: 'Elevated', tone: 'borderline', referenceRange };
  }
  return { label: 'Normal', tone: 'normal', referenceRange };
}

export function classifyPulse(pulse?: number): VitalAssessment {
  const referenceRange = '60–100 bpm';
  if (pulse === undefined) {
    return { label: 'Not recorded', tone: 'muted', referenceRange };
  }
  if (pulse < 60) {
    return { label: 'Bradycardia', tone: 'borderline', referenceRange };
  }
  if (pulse > 100) {
    return { label: 'Tachycardia', tone: 'alert', referenceRange };
  }
  return { label: 'Normal', tone: 'normal', referenceRange };
}

export function classifySpo2(spo2?: number): VitalAssessment {
  const referenceRange = '95–100 %';
  if (spo2 === undefined) {
    return { label: 'Not recorded', tone: 'muted', referenceRange };
  }
  if (spo2 < 92) {
    return { label: 'Hypoxia', tone: 'alert', referenceRange };
  }
  if (spo2 <= 94) {
    return { label: 'Borderline', tone: 'borderline', referenceRange };
  }
  return { label: 'Normal', tone: 'normal', referenceRange };
}

export function classifyTemp(tempF?: number): VitalAssessment {
  const referenceRange = '97.0–99.0 °F';
  if (tempF === undefined) {
    return { label: 'Not recorded', tone: 'muted', referenceRange };
  }
  if (tempF < 97.0) {
    return { label: 'Low Temp', tone: 'borderline', referenceRange };
  }
  if (tempF >= 100.4) {
    return { label: 'Febrile', tone: 'alert', referenceRange };
  }
  if (tempF > 99.0) {
    return { label: 'Low-Grade', tone: 'borderline', referenceRange };
  }
  return { label: 'Afebrile', tone: 'normal', referenceRange };
}

export function classifyBmi(bmi?: number): VitalAssessment {
  const referenceRange = '18.5–24.9 kg/m²';
  if (bmi === undefined) {
    return { label: 'Need Wt + Ht', tone: 'muted', referenceRange };
  }
  if (bmi < 18.5) {
    return { label: 'Underweight', tone: 'borderline', referenceRange };
  }
  if (bmi <= 24.9) {
    return { label: 'Normal', tone: 'normal', referenceRange };
  }
  if (bmi <= 29.9) {
    return { label: 'Overweight', tone: 'borderline', referenceRange };
  }
  return { label: 'Obese', tone: 'alert', referenceRange };
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  const day = Number.parseInt(parts[2], 10);
  if (monthIdx < 0 || monthIdx > 11 || !Number.isFinite(day)) return isoDate;
  return `${day} ${monthNames[monthIdx]}`;
}

export function buildPatientVitalsTimeline(
  appointments: AppointmentRecord[],
  activeAppt: AppointmentRecord,
  liveDraft?: VitalsDraft,
  liveDiagnosis?: string,
): VitalTimelinePoint[] {
  const isEditable = !(activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid');

  const matching = appointments
    .filter(
      (a) =>
        a.status !== 'cancelled' &&
        (a.patientId === activeAppt.patientId ||
          (Boolean(activeAppt.patientPhone) && a.patientPhone === activeAppt.patientPhone)),
    )
    .sort((a, b) => {
      const dateCmp = a.scheduledDate.localeCompare(b.scheduledDate);
      if (dateCmp !== 0) return dateCmp;
      return a.tokenNumber - b.tokenNumber;
    });

  const points: VitalTimelinePoint[] = [];
  for (const appt of matching) {
    const isCurrent = appt.id === activeAppt.id;
    const vitals =
      isCurrent && isEditable && liveDraft
        ? mergeVitalSources(draftToVitalSignsRecord(liveDraft), liveDiagnosis)
        : mergeVitalSources(appt.vitals, appt.diagnosis);

    if (hasAnyVitalSigns(vitals) || isCurrent) {
      points.push({
        appointmentId: appt.id,
        scheduledDate: appt.scheduledDate,
        shortDate: formatShortDate(appt.scheduledDate),
        tokenNumber: appt.tokenNumber,
        slotTime: appt.slotTime,
        isCurrent,
        vitals,
      });
    }
  }

  return points;
}

export function formatCompactVitalsSummary(vitals?: VitalSignsRecord | null): string {
  if (!vitals) return '';
  const parts: string[] = [];
  if (vitals.bpSystolic !== undefined && vitals.bpDiastolic !== undefined) {
    parts.push(`BP ${vitals.bpSystolic}/${vitals.bpDiastolic} mmHg`);
  }
  if (vitals.pulseBpm !== undefined) {
    parts.push(`Pulse ${vitals.pulseBpm} bpm`);
  }
  if (vitals.spo2Pct !== undefined) {
    parts.push(`SpO2 ${vitals.spo2Pct}%`);
  }
  if (vitals.tempF !== undefined) {
    parts.push(`Temp ${vitals.tempF} F`);
  }
  if (vitals.weightKg !== undefined) {
    parts.push(`Wt ${vitals.weightKg} kg`);
  }
  if (vitals.heightCm !== undefined) {
    parts.push(`Ht ${vitals.heightCm} cm`);
  }
  if (vitals.bmi !== undefined) {
    parts.push(`BMI ${vitals.bmi.toFixed(1)} kg/m2`);
  }
  return parts.join('  |  ');
}
