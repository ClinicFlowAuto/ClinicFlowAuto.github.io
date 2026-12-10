import type { AppointmentRecord, PatientRecord } from '../types/clinic';

export type InsightsTimeframe = '7d' | '30d' | '90d' | 'all';

export interface MedicationStat {
  key: string;
  name: string;
  count: number;
  sharePct: number;
  lastPrescribedDate: string;
  sampleInstruction: string;
}

export interface DiagnosisTrendStat {
  key: string;
  label: string;
  count: number;
  sharePct: number;
  recentCount: number;
  previousCount: number;
  trendLabel: string;
  lastSeenDate: string;
}

export interface RecurringAilmentPatient {
  patientId: string;
  patientName: string;
  patientPhone: string;
  visitCount: number;
  primaryAilment: string;
  ailmentHistory: string[];
  latestRx: string;
  lastVisitDate: string;
  latestAppointment: AppointmentRecord;
}

export interface CommonAilmentStat {
  key: string;
  label: string;
  count: number;
  uniquePatients: number;
}

export interface PrescriptionInsightsSummary {
  analyzedVisits: number;
  visitsWithRx: number;
  visitsWithDiagnosis: number;
  topMedications: MedicationStat[];
  diagnosisTrends: DiagnosisTrendStat[];
  commonAilments: CommonAilmentStat[];
  recurringPatients: RecurringAilmentPatient[];
}

function daysAgoIso(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function titleCase(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractMedicationName(rawLine: string): string {
  const cleaned = rawLine
    .replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, '')
    .trim();
  if (!cleaned) return '';

  // Strip common trailing dosage/duration suffixes while keeping drug + strength
  const stripped = cleaned
    .replace(/\b(?:OD|BD|TDS|TID|QID|HS|SOS|STAT|PRN)\b.*$/i, '')
    .replace(/\bx\s*\d+\s*(?:days?|wks?|weeks?|months?)\b.*$/i, '')
    .replace(/\bfor\s+\d+\s*(?:days?|weeks?|months?)\b.*$/i, '')
    .replace(/[.,;:\-]+$/, '')
    .trim();

  const candidate = stripped.length >= 3 ? stripped : cleaned;
  return candidate.slice(0, 64);
}

export function computePrescriptionInsights(
  appointments: AppointmentRecord[],
  patients: PatientRecord[],
  timeframe: InsightsTimeframe,
  searchQuery = '',
): PrescriptionInsightsSummary {
  const cutoffDate =
    timeframe === '7d'
      ? daysAgoIso(7)
      : timeframe === '30d'
        ? daysAgoIso(30)
        : timeframe === '90d'
          ? daysAgoIso(90)
          : '';

  const midpointDate = daysAgoIso(timeframe === '7d' ? 3 : timeframe === '30d' ? 15 : 45);
  const q = searchQuery.trim().toLowerCase();

  const validVisits = appointments.filter((a) => {
    if (a.status === 'cancelled') return false;
    if (cutoffDate && a.scheduledDate < cutoffDate) return false;
    return true;
  });

  const medMap = new Map<
    string,
    { name: string; count: number; lastDate: string; sample: string }
  >();
  const diagMap = new Map<
    string,
    { label: string; count: number; recentCount: number; previousCount: number; lastDate: string }
  >();
  const ailmentMap = new Map<
    string,
    { label: string; count: number; patientIds: Set<string> }
  >();
  const patientVisitsMap = new Map<string, AppointmentRecord[]>();

  let visitsWithRx = 0;
  let visitsWithDiagnosis = 0;

  for (const visit of validVisits) {
    const existingList = patientVisitsMap.get(visit.patientId) || [];
    existingList.push(visit);
    patientVisitsMap.set(visit.patientId, existingList);

    const rxText = (visit.prescription || '').trim();
    if (rxText) {
      visitsWithRx += 1;
      const lines = rxText
        .split(/[\n;]+/)
        .map((l) => l.trim())
        .filter(Boolean);
      const seenInVisit = new Set<string>();
      for (const line of lines) {
        const medName = extractMedicationName(line);
        if (!medName) continue;
        const key = medName.toLowerCase();
        if (seenInVisit.has(key)) continue;
        seenInVisit.add(key);

        const prev = medMap.get(key);
        if (prev) {
          prev.count += 1;
          if (visit.scheduledDate > prev.lastDate) {
            prev.lastDate = visit.scheduledDate;
            prev.sample = line.replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, '').trim();
          }
        } else {
          medMap.set(key, {
            name: medName,
            count: 1,
            lastDate: visit.scheduledDate,
            sample: line.replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, '').trim(),
          });
        }
      }
    }

    const diagText = (visit.diagnosis || '').trim();
    if (diagText) {
      visitsWithDiagnosis += 1;
      const parts = diagText
        .split(/[,;]+/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 2);
      for (const part of parts) {
        const key = part.toLowerCase();
        const isRecent = visit.scheduledDate >= midpointDate;
        const prev = diagMap.get(key);
        if (prev) {
          prev.count += 1;
          if (isRecent) prev.recentCount += 1;
          else prev.previousCount += 1;
          if (visit.scheduledDate > prev.lastDate) prev.lastDate = visit.scheduledDate;
        } else {
          diagMap.set(key, {
            label: titleCase(part),
            count: 1,
            recentCount: isRecent ? 1 : 0,
            previousCount: isRecent ? 0 : 1,
            lastDate: visit.scheduledDate,
          });
        }

        const ailmentPrev = ailmentMap.get(key);
        if (ailmentPrev) {
          ailmentPrev.count += 1;
          ailmentPrev.patientIds.add(visit.patientId);
        } else {
          ailmentMap.set(key, {
            label: titleCase(part),
            count: 1,
            patientIds: new Set([visit.patientId]),
          });
        }
      }
    } else if ((visit.chiefComplaint || '').trim()) {
      const cc = (visit.chiefComplaint || '').trim();
      const key = cc.toLowerCase();
      const ailmentPrev = ailmentMap.get(key);
      if (ailmentPrev) {
        ailmentPrev.count += 1;
        ailmentPrev.patientIds.add(visit.patientId);
      } else {
        ailmentMap.set(key, {
          label: cc,
          count: 1,
          patientIds: new Set([visit.patientId]),
        });
      }
    }
  }

  const topMedications: MedicationStat[] = Array.from(medMap.entries())
    .map(([key, val]) => ({
      key,
      name: val.name,
      count: val.count,
      sharePct: visitsWithRx > 0 ? Math.round((val.count / visitsWithRx) * 100) : 0,
      lastPrescribedDate: val.lastDate,
      sampleInstruction: val.sample,
    }))
    .filter((m) => !q || m.name.toLowerCase().includes(q) || m.sampleInstruction.toLowerCase().includes(q))
    .sort((a, b) => b.count - a.count || b.lastPrescribedDate.localeCompare(a.lastPrescribedDate));

  const diagnosisTrends: DiagnosisTrendStat[] = Array.from(diagMap.entries())
    .map(([key, val]) => {
      let trendLabel = 'Steady';
      if (val.recentCount > val.previousCount) trendLabel = 'Rising';
      else if (val.recentCount < val.previousCount) trendLabel = 'Easing';
      return {
        key,
        label: val.label,
        count: val.count,
        sharePct: visitsWithDiagnosis > 0 ? Math.round((val.count / visitsWithDiagnosis) * 100) : 0,
        recentCount: val.recentCount,
        previousCount: val.previousCount,
        trendLabel,
        lastSeenDate: val.lastDate,
      };
    })
    .filter((d) => !q || d.label.toLowerCase().includes(q))
    .sort((a, b) => b.count - a.count || b.lastSeenDate.localeCompare(a.lastSeenDate));

  const commonAilments: CommonAilmentStat[] = Array.from(ailmentMap.entries())
    .map(([key, val]) => ({
      key,
      label: val.label,
      count: val.count,
      uniquePatients: val.patientIds.size,
    }))
    .filter((a) => !q || a.label.toLowerCase().includes(q))
    .sort((a, b) => b.count - a.count || b.uniquePatients - a.uniquePatients);

  // Build recurring patient ailments (2+ visits OR chronic notes OR repeat diagnoses/complaints)
  const patientLookup = new Map(patients.map((p) => [p.id, p]));
  const recurringPatients: RecurringAilmentPatient[] = [];

  for (const [patientId, pVisits] of patientVisitsMap.entries()) {
    const sorted = [...pVisits].sort((a, b) =>
      b.scheduledDate.localeCompare(a.scheduledDate) || b.tokenNumber - a.tokenNumber,
    );
    const latest = sorted[0];
    if (!latest) continue;

    const patientProfile = patientLookup.get(patientId);
    const hasNotes = Boolean(patientProfile?.notes?.trim());
    if (sorted.length < 2 && !hasNotes) continue;

    const historySet = new Set<string>();
    for (const v of sorted) {
      if (v.diagnosis?.trim()) historySet.add(titleCase(v.diagnosis));
      else if (v.chiefComplaint?.trim()) historySet.add(v.chiefComplaint.trim());
    }
    if (patientProfile?.notes?.trim()) {
      historySet.add(patientProfile.notes.trim());
    }

    const ailmentHistory = Array.from(historySet);
    const primaryAilment = ailmentHistory[0] || 'Follow-up consultation';

    if (
      q &&
      !latest.patientName.toLowerCase().includes(q) &&
      !primaryAilment.toLowerCase().includes(q) &&
      !(latest.prescription || '').toLowerCase().includes(q)
    ) {
      continue;
    }

    recurringPatients.push({
      patientId,
      patientName: latest.patientName,
      patientPhone: latest.patientPhone,
      visitCount: sorted.length,
      primaryAilment,
      ailmentHistory,
      latestRx: (latest.prescription || '').trim() || 'No Rx recorded',
      lastVisitDate: latest.scheduledDate,
      latestAppointment: latest,
    });
  }

  recurringPatients.sort(
    (a, b) => b.visitCount - a.visitCount || b.lastVisitDate.localeCompare(a.lastVisitDate),
  );

  return {
    analyzedVisits: validVisits.length,
    visitsWithRx,
    visitsWithDiagnosis,
    topMedications,
    diagnosisTrends,
    commonAilments,
    recurringPatients,
  };
}
