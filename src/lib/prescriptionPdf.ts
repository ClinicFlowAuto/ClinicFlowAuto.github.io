import { jsPDF } from 'jspdf';
import { formatCompactVitalsSummary, mergeVitalSources } from './vitalsUtils';
import type {
  AppointmentRecord,
  ClinicRecord,
  PatientRecord,
  PaymentChannel,
  PaymentState,
  VitalSignsRecord,
} from '../types/clinic';

export interface PrescriptionPdfInput {
  clinic: ClinicRecord;
  appointment: AppointmentRecord;
  patient?: PatientRecord;
  diagnosisOverride?: string;
  prescriptionOverride?: string;
  vitalsOverride?: VitalSignsRecord;
  feeInrOverride?: number;
  paymentMethodOverride?: PaymentChannel;
  paymentStatusOverride?: PaymentState;
}

function slugifyFilename(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function sanitizePdfText(value: string): string {
  return value.replace(/₹/g, 'INR ').replace(/[^\x20-\x7E\n]/g, ' ').trim();
}

export function downloadPrescriptionPdf({
  clinic,
  appointment,
  patient,
  diagnosisOverride,
  prescriptionOverride,
  vitalsOverride,
  feeInrOverride,
  paymentMethodOverride,
  paymentStatusOverride,
}: PrescriptionPdfInput): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 24) {
      doc.addPage();
      y = 20;
    }
  };

  // Top Clinical Accent Rule
  doc.setDrawColor(15, 118, 110); // #0F766E
  doc.setLineWidth(1.2);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  // Clinic Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(clinic.name), margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const clinicMeta = `${sanitizePdfText(clinic.specialty)}  |  ${sanitizePdfText(clinic.city)}`;
  doc.text(clinicMeta, margin, y + 5.5);

  // Right-aligned Token & Date Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 118, 110);
  const tokenLabel = `TOKEN #${String(appointment.tokenNumber).padStart(2, '0')}`;
  doc.text(tokenLabel, pageWidth - margin, y, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${appointment.scheduledDate}  |  ${sanitizePdfText(appointment.slotTime)}`,
    pageWidth - margin,
    y + 5.5,
    { align: 'right' },
  );

  y += 12;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Patient Details Panel
  const demographics = patient
    ? `${patient.age} yrs / ${patient.gender}`
    : 'Outpatient Record';
  const complaintText = sanitizePdfText(appointment.chiefComplaint || 'Routine OPD consultation');
  const complaintLines = doc.splitTextToSize(
    `Chief Complaint: ${complaintText}`,
    contentWidth - 10,
  ) as string[];
  const patientBoxHeight = 18 + complaintLines.length * 4.5;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, patientBoxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(appointment.patientName), margin + 5, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${demographics}  |  Phone: ${sanitizePdfText(appointment.patientPhone)}`,
    margin + 5,
    y + 12.5,
  );
  doc.text(
    `Visit: ${appointment.visitType.toUpperCase()}`,
    pageWidth - margin - 5,
    y + 7,
    { align: 'right' },
  );

  doc.setTextColor(51, 65, 85);
  doc.text(complaintLines, margin + 5, y + 18);

  y += patientBoxHeight + 10;

  // Clinical Diagnosis / Assessment
  const diagnosisText = sanitizePdfText(
    diagnosisOverride !== undefined ? diagnosisOverride : appointment.diagnosis || '',
  );
  const resolvedVitals = mergeVitalSources(vitalsOverride ?? appointment.vitals, diagnosisText);
  const vitalsSummaryLine = sanitizePdfText(formatCompactVitalsSummary(resolvedVitals));

  if (vitalsSummaryLine) {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 118, 110);
    doc.text('RECORDED VITALS', margin, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const vitalLines = doc.splitTextToSize(vitalsSummaryLine, contentWidth) as string[];
    doc.text(vitalLines, margin, y);
    y += vitalLines.length * 4.8 + 5;
  }

  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 118, 110);
  doc.text('CLINICAL ASSESSMENT / DIAGNOSIS', margin, y);
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  const diagLines = doc.splitTextToSize(
    diagnosisText || 'Clinical evaluation recorded during consultation.',
    contentWidth,
  ) as string[];
  doc.text(diagLines, margin, y);
  y += diagLines.length * 5.2 + 8;

  // Rx Section
  ensureSpace(26);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 118, 110);
  doc.text('Rx', margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text('PRESCRIPTION & INSTRUCTIONS', margin + 10, y);
  y += 8;

  const rxRaw = sanitizePdfText(
    prescriptionOverride !== undefined ? prescriptionOverride : appointment.prescription || '',
  );
  const rxParagraphs = (rxRaw || 'No medications prescribed. Continue supportive care.')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);

  for (const para of rxParagraphs) {
    const wrapped = doc.splitTextToSize(para, contentWidth - 4) as string[];
    ensureSpace(wrapped.length * 5.5 + 3);
    doc.text(wrapped, margin + 2, y);
    y += wrapped.length * 5.5 + 2.5;
  }

  y += 8;

  // Fee & Settlement Summary
  ensureSpace(26);
  const feeValue = feeInrOverride !== undefined ? feeInrOverride : appointment.feeInr;
  const paymentMethod = (paymentMethodOverride || appointment.paymentMethod).toUpperCase();
  const paymentStatus = paymentStatusOverride || appointment.paymentStatus;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Consultation Fee: INR ${feeValue.toLocaleString('en-IN')}`, margin + 5, y + 7.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Settlement: ${paymentStatus === 'paid' ? `PAID (${paymentMethod})` : 'PENDING'}`,
    margin + 5,
    y + 13,
  );

  if (clinic.upiId) {
    doc.text(`Clinic UPI: ${sanitizePdfText(clinic.upiId)}`, pageWidth - margin - 5, y + 10, {
      align: 'right',
    });
  }

  // Footer on last page
  const footerY = pageHeight - 14;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${sanitizePdfText(clinic.name)}  |  Digital Outpatient Prescription  |  ${appointment.scheduledDate}`,
    margin,
    footerY,
  );
  doc.text('ClinicFlow', pageWidth - margin, footerY, { align: 'right' });

  const tokenSlug = String(appointment.tokenNumber).padStart(2, '0');
  const nameSlug = slugifyFilename(appointment.patientName) || 'patient';
  doc.save(`rx-token-${tokenSlug}-${nameSlug}-${appointment.scheduledDate}.pdf`);
}
