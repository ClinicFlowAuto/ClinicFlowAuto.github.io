import type { ExamTemplateRecord } from '../types/clinic';

export interface ExamTemplateDraft {
  title: string;
  shorthandTag: string;
  complaintText: string;
  vitalsSnippet: string;
  diagnosisSnippet: string;
  rxSnippet: string;
}

export interface VitalsDraft {
  bp: string;
  pulse: string;
  tempF: string;
  spo2: string;
  weightKg: string;
  heightCm: string;
}

export const EMPTY_VITALS_DRAFT: VitalsDraft = {
  bp: '',
  pulse: '',
  tempF: '',
  spo2: '',
  weightKg: '',
  heightCm: '',
};

export const NORMAL_BASELINE_VITALS: VitalsDraft = {
  bp: '120/80',
  pulse: '76',
  tempF: '98.4',
  spo2: '99',
  weightKg: '',
  heightCm: '',
};

export const STARTER_EXAM_TEMPLATES: Array<ExamTemplateDraft & { id: string }> = [
  {
    id: 'starter_urti',
    title: 'Viral Fever & URTI Workup',
    shorthandTag: 'FEV / URTI',
    complaintText: 'Fever, sore throat, and dry cough x 2 days',
    vitalsSnippet: 'Vitals: Temp 100.4 F | BP 118/76 mmHg | PR 92 bpm | SpO2 98% RA',
    diagnosisSnippet: 'Acute viral upper respiratory tract infection; throat mildly congested, chest clear bilaterally.',
    rxSnippet:
      '1. Tab Paracetamol 650mg SOS fever (min 6h gap)\n2. Tab Cetirizine 10mg HS x 5 days\n3. Warm saline gargles TID & steam inhalation BD',
  },
  {
    id: 'starter_htn',
    title: 'Hypertension Review',
    shorthandTag: 'HTN F/U',
    complaintText: 'Routine BP check and antihypertensive refill',
    vitalsSnippet: 'Vitals: BP 136/86 mmHg (sitting) | PR 74 bpm | SpO2 99% RA',
    diagnosisSnippet: 'Essential hypertension — compliant on therapy, CVS S1S2 normal, no pedal edema.',
    rxSnippet:
      '1. Continue Tab Telmisartan 40mg OD morning\n2. Low-salt diet (<5g/day) & 30 min brisk walk\n3. Home BP log twice weekly; review in 4 weeks',
  },
  {
    id: 'starter_dm',
    title: 'Diabetes & Metabolic Follow-up',
    shorthandTag: 'DM REVIEW',
    complaintText: 'Blood sugar review and glycemic follow-up',
    vitalsSnippet: 'Vitals: BP 124/80 mmHg | PR 78 bpm | SpO2 99% | Wt 71 kg',
    diagnosisSnippet: 'Type 2 DM follow-up — feet examination intact, no neuropathic symptoms noted.',
    rxSnippet:
      '1. Continue Tab Metformin 500mg SR BD after meals\n2. Repeat FBS, PPBS & HbA1c before next visit\n3. Balanced low-GI diet & daily hydration',
  },
  {
    id: 'starter_gastritis',
    title: 'Acid Peptic / Gastritis',
    shorthandTag: 'APD / GERD',
    complaintText: 'Epigastric burning, acidity, and bloating after meals',
    vitalsSnippet: 'Vitals: BP 116/74 mmHg | PR 80 bpm | Temp 98.4 F | SpO2 99%',
    diagnosisSnippet: 'Acute acid peptic dyspepsia / GERD; abdomen soft, mild epigastric tenderness, bowel sounds normal.',
    rxSnippet:
      '1. Cap Pantoprazole 40mg + Domperidone 30mg OD empty stomach x 10 days\n2. Syp Sucralfate 10ml TDS before meals x 7 days\n3. Avoid spicy/oily meals & late dinners',
  },
  {
    id: 'starter_migraine',
    title: 'Tension Headache / Migraine',
    shorthandTag: 'HEADACHE',
    complaintText: 'Throbbing unilateral headache with screen strain & photophobia',
    vitalsSnippet: 'Vitals: BP 120/78 mmHg | PR 76 bpm | Temp 98.2 F | SpO2 99%',
    diagnosisSnippet: 'Episodic migraine without aura; cranial nerves intact, fundi clear, no neck stiffness.',
    rxSnippet:
      '1. Tab Naproxen 500mg + Domperidone 10mg SOS at headache onset\n2. Maintain regular sleep & hydration schedule\n3. Limit continuous screen exposure (20-20-20 rule)',
  },
];

export const BUILTIN_COMPLAINT_SHORTHANDS: Array<{ label: string; text: string }> = [
  { label: 'Fever x 2d', text: 'Fever, body ache, and mild chills x 2 days' },
  { label: 'URTI / Cough', text: 'Dry cough, throat irritation, and nasal congestion x 3 days' },
  { label: 'Acidity / GERD', text: 'Epigastric burning and post-meal bloating' },
  { label: 'BP Review', text: 'Routine blood pressure review & medication refill' },
  { label: 'Sugar F/U', text: 'Fasting/PP blood sugar report review' },
  { label: 'Headache', text: 'Recurrent frontal/temporal headache & fatigue' },
];

export function formatVitalsLine(vitals: VitalsDraft): string {
  const parts: string[] = [];
  if (vitals.bp.trim()) parts.push(`BP ${vitals.bp.trim()} mmHg`);
  if (vitals.pulse.trim()) parts.push(`PR ${vitals.pulse.trim()} bpm`);
  if (vitals.tempF.trim()) parts.push(`Temp ${vitals.tempF.trim()} F`);
  if (vitals.spo2.trim()) parts.push(`SpO2 ${vitals.spo2.trim()}%`);
  if (vitals.weightKg.trim()) parts.push(`Wt ${vitals.weightKg.trim()} kg`);
  if (vitals.heightCm.trim()) parts.push(`Ht ${vitals.heightCm.trim()} cm`);
  const wt = Number.parseFloat(vitals.weightKg);
  const ht = Number.parseFloat(vitals.heightCm);
  if (Number.isFinite(wt) && Number.isFinite(ht) && wt > 0 && ht > 0) {
    const bmi = Math.round((wt / ((ht / 100) * (ht / 100))) * 10) / 10;
    if (bmi >= 5 && bmi <= 90) {
      parts.push(`BMI ${bmi.toFixed(1)}`);
    }
  }
  if (parts.length === 0) return '';
  return `Vitals: ${parts.join(' | ')}`;
}

export function mergeClinicalNote(existingText: string, addition: string): string {
  const cleanAdd = addition.trim();
  if (!cleanAdd) return existingText;
  const cleanExisting = existingText.trim();
  if (!cleanExisting) return cleanAdd;
  if (cleanExisting.includes(cleanAdd)) return existingText;
  return `${cleanExisting}\n${cleanAdd}`;
}

export function getEffectiveExamTemplates(
  customTemplates: ExamTemplateRecord[],
): Array<ExamTemplateDraft & { id: string; isCustom: boolean; record?: ExamTemplateRecord }> {
  if (customTemplates.length > 0) {
    return customTemplates.map((t) => ({
      id: t.id,
      title: t.title,
      shorthandTag: t.shorthandTag || '',
      complaintText: t.complaintText || '',
      vitalsSnippet: t.vitalsSnippet || '',
      diagnosisSnippet: t.diagnosisSnippet || '',
      rxSnippet: t.rxSnippet || '',
      isCustom: true,
      record: t,
    }));
  }

  return STARTER_EXAM_TEMPLATES.map((t) => ({
    ...t,
    isCustom: false,
  }));
}
