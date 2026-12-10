import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  IndianRupee,
  MessageSquare,
  Monitor,
  Plus,
  Search,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  collectPendingPayment,
  createAppointmentToken,
  createPatientRecord,
  getAuthBearerToken,
  getTodayIsoDate,
  updateAppointmentConsultation,
} from '../../lib/clinicService';
import {
  BUILTIN_COMPLAINT_SHORTHANDS,
  EMPTY_VITALS_DRAFT,
  NORMAL_BASELINE_VITALS,
  formatVitalsLine,
  getEffectiveExamTemplates,
  mergeClinicalNote,
  type ExamTemplateDraft,
  type VitalsDraft,
} from '../../lib/examTemplates';
import { downloadPrescriptionPdf } from '../../lib/prescriptionPdf';
import {
  formatShiftTimingsLine,
  generateDailyAvailability,
  resolveClinicSchedule,
} from '../../lib/scheduleUtils';
import {
  buildLocalWhatsAppReminder,
  buildLocalWhatsAppVisitSummary,
  isStaticPagesHost,
} from '../../lib/staticFallbacks';
import type {
  AppointmentRecord,
  ClinicRecord,
  ExamTemplateRecord,
  PatientGender,
  PatientRecord,
  PaymentChannel,
  PaymentState,
  QueueStage,
  VisitCategory,
} from '../../types/clinic';
import { ExamTemplatesModal } from './ExamTemplatesModal';

interface QueueViewProps {
  uid: string;
  clinic: ClinicRecord;
  patients: PatientRecord[];
  appointments: AppointmentRecord[];
  examTemplates: ExamTemplateRecord[];
  onNavigatePlans: () => void;
}

type StatusFilter = 'all' | 'waiting' | 'in-consult' | 'completed';

export function QueueView({
  uid,
  clinic,
  patients,
  appointments,
  examTemplates,
  onNavigatePlans,
}: QueueViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState(getTodayIsoDate());
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [slotsModalOpen, setSlotsModalOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [lobbyDisplayOpen, setLobbyDisplayOpen] = useState(false);
  const [activeAppt, setActiveAppt] = useState<AppointmentRecord | null>(null);
  const [waPreview, setWaPreview] = useState<{
    title: string;
    message: string;
    waUrl: string;
  } | null>(null);
  const [copiedWa, setCopiedWa] = useState<'text' | 'link' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Check-in form state
  const [patientMode, setPatientMode] = useState<'existing' | 'new'>(
    patients.length > 0 ? 'existing' : 'new',
  );
  const [selectedPatientId, setSelectedPatientId] = useState(patients[0]?.id || '');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAge, setNewAge] = useState('32');
  const [newGender, setNewGender] = useState<PatientGender>('Female');
  const [slotTime, setSlotTime] = useState('11:00 AM');
  const [visitType, setVisitType] = useState<VisitCategory>('walk-in');
  const [complaint, setComplaint] = useState('');
  const [checkInFee, setCheckInFee] = useState(String(clinic.consultationFeeInr));
  const [submittingCheckIn, setSubmittingCheckIn] = useState(false);

  // Consult drawer state
  const [diagnosis, setDiagnosis] = useState('');
  const [prescription, setPrescription] = useState('');
  const [vitalsDraft, setVitalsDraft] = useState<VitalsDraft>(EMPTY_VITALS_DRAFT);
  const [consultFee, setConsultFee] = useState('');
  const [payStatus, setPayStatus] = useState<PaymentState>('paid');
  const [payChannel, setPayChannel] = useState<PaymentChannel>('upi');
  const [savingConsult, setSavingConsult] = useState(false);

  const effectiveTemplates = useMemo(
    () => getEffectiveExamTemplates(examTemplates),
    [examTemplates],
  );

  const complaintShorthands = useMemo(() => {
    const items: Array<{ id: string; label: string; text: string }> = [];
    const seen = new Set<string>();
    for (const tpl of effectiveTemplates) {
      if (tpl.complaintText.trim()) {
        const label = tpl.shorthandTag.trim() || tpl.title.slice(0, 18);
        const key = tpl.complaintText.trim().toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          items.push({ id: tpl.id, label, text: tpl.complaintText.trim() });
        }
      }
    }
    for (const builtin of BUILTIN_COMPLAINT_SHORTHANDS) {
      const key = builtin.text.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ id: `builtin_${builtin.label}`, label: builtin.label, text: builtin.text });
      }
    }
    return items.slice(0, 10);
  }, [effectiveTemplates]);

  const dateAppointments = useMemo(() => {
    return appointments
      .filter((a) => a.scheduledDate === selectedDate)
      .sort((a, b) => a.tokenNumber - b.tokenNumber);
  }, [appointments, selectedDate]);

  const filteredAppointments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dateAppointments.filter((a) => {
      if (filter !== 'all' && a.status !== filter) return false;
      if (!q) return true;
      return (
        a.patientName.toLowerCase().includes(q) ||
        a.patientPhone.toLowerCase().includes(q) ||
        String(a.tokenNumber).includes(q)
      );
    });
  }, [dateAppointments, filter, search]);

  const nextToken = useMemo(() => {
    const maxToken = dateAppointments.reduce((acc, a) => Math.max(acc, a.tokenNumber), 0);
    return maxToken + 1;
  }, [dateAppointments]);

  const freeLimitReached = clinic.plan === 'free' && dateAppointments.length >= 25;

  const counts = useMemo(() => {
    let waiting = 0;
    let inConsult = 0;
    let completed = 0;
    for (const a of dateAppointments) {
      if (a.status === 'waiting') waiting += 1;
      if (a.status === 'in-consult') inConsult += 1;
      if (a.status === 'completed') completed += 1;
    }
    return { total: dateAppointments.length, waiting, inConsult, completed };
  }, [dateAppointments]);

  const schedule = useMemo(() => resolveClinicSchedule(clinic), [clinic]);
  const shiftTimingsLine = useMemo(() => formatShiftTimingsLine(schedule), [schedule]);
  const dailyAvailability = useMemo(
    () => generateDailyAvailability(clinic, selectedDate, dateAppointments),
    [clinic, selectedDate, dateAppointments],
  );
  const firstOpenSlotLabel = useMemo(() => {
    const all = [...dailyAvailability.morningSlots, ...dailyAvailability.eveningSlots];
    return all.find((s) => !s.booked)?.label || 'Walk-in';
  }, [dailyAvailability]);

  const lobbyTokens = useMemo(() => {
    const inConsult = dateAppointments
      .filter((a) => a.status === 'in-consult')
      .sort((a, b) => a.tokenNumber - b.tokenNumber);
    const waiting = dateAppointments
      .filter((a) => a.status === 'waiting')
      .sort((a, b) => a.tokenNumber - b.tokenNumber);
    return { inConsult, waiting };
  }, [dateAppointments]);

  const previousVisit = useMemo(() => {
    if (!activeAppt) return null;
    return (
      appointments
        .filter(
          (a) =>
            a.id !== activeAppt.id &&
            a.status === 'completed' &&
            (a.patientId === activeAppt.patientId ||
              (Boolean(activeAppt.patientPhone) && a.patientPhone === activeAppt.patientPhone)),
        )
        .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0] || null
    );
  }, [activeAppt, appointments]);

  const handleRepeatLastRx = () => {
    if (!previousVisit) return;
    if (previousVisit.diagnosis) {
      setDiagnosis((prev) => mergeClinicalNote(prev, previousVisit.diagnosis || '').slice(0, 500));
    }
    if (previousVisit.prescription) {
      setPrescription((prev) =>
        mergeClinicalNote(prev, previousVisit.prescription || '').slice(0, 1000),
      );
    }
  };

  const openCheckInModal = (preferredSlot?: string) => {
    setActionError(null);
    setPatientMode(patients.length > 0 ? 'existing' : 'new');
    setSelectedPatientId(patients[0]?.id || '');
    setCheckInFee(String(clinic.consultationFeeInr));
    setSlotTime(preferredSlot || firstOpenSlotLabel);
    setCheckInOpen(true);
  };

  const handleCheckIn = async (e: FormEvent) => {
    e.preventDefault();
    if (freeLimitReached) {
      setActionError('Starter plan allows 25 daily tokens. Upgrade to Clinic Pro for unlimited queue.');
      return;
    }
    setActionError(null);
    setSubmittingCheckIn(true);
    try {
      let patientId = selectedPatientId;
      let patientName = '';
      let patientPhone = '';

      if (patientMode === 'new' || !patientId) {
        patientId = await createPatientRecord(uid, clinic.id, {
          name: newName,
          phone: newPhone,
          age: Number(newAge) || 30,
          gender: newGender,
          notes: '',
        });
        patientName = newName.trim();
        patientPhone = newPhone.trim();
      } else {
        const found = patients.find((p) => p.id === patientId);
        if (!found) throw new Error('Select a valid patient.');
        patientName = found.name;
        patientPhone = found.phone;
      }

      await createAppointmentToken(uid, clinic.id, {
        patientId,
        patientName,
        patientPhone,
        tokenNumber: nextToken,
        scheduledDate: selectedDate,
        slotTime,
        visitType,
        chiefComplaint: complaint,
        feeInr: Number(checkInFee) || 0,
      });

      setNewName('');
      setNewPhone('');
      setComplaint('');
      setCheckInOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to check in patient.');
    } finally {
      setSubmittingCheckIn(false);
    }
  };

  const openConsultDrawer = (appt: AppointmentRecord) => {
    setActiveAppt(appt);
    setDiagnosis(appt.diagnosis || '');
    setPrescription(appt.prescription || '');
    setVitalsDraft(EMPTY_VITALS_DRAFT);
    setConsultFee(String(appt.feeInr));
    setPayStatus(appt.paymentStatus === 'paid' ? 'paid' : 'paid');
    setPayChannel(appt.paymentMethod || 'upi');
    setActionError(null);
  };

  const applyTemplateToConsult = (tpl: ExamTemplateDraft) => {
    let nextDiag = diagnosis;
    if (tpl.vitalsSnippet.trim()) {
      nextDiag = mergeClinicalNote(nextDiag, tpl.vitalsSnippet);
    }
    if (tpl.diagnosisSnippet.trim()) {
      nextDiag = mergeClinicalNote(nextDiag, tpl.diagnosisSnippet);
    }
    setDiagnosis(nextDiag.slice(0, 500));

    if (tpl.rxSnippet.trim()) {
      setPrescription((prev) => mergeClinicalNote(prev, tpl.rxSnippet).slice(0, 1000));
    }
  };

  const insertVitalsIntoConsult = (source: VitalsDraft) => {
    const line = formatVitalsLine(source);
    if (!line) return;
    setDiagnosis((prev) => mergeClinicalNote(prev, line).slice(0, 500));
  };

  const handleStartConsult = async (appt: AppointmentRecord) => {
    setBusyId(appt.id);
    setActionError(null);
    try {
      await updateAppointmentConsultation(uid, clinic.id, appt, {
        status: 'in-consult',
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update queue status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveConsultation = async (e: FormEvent, nextStatus: QueueStage) => {
    e.preventDefault();
    if (!activeAppt) return;
    setSavingConsult(true);
    setActionError(null);
    try {
      await updateAppointmentConsultation(uid, clinic.id, activeAppt, {
        status: nextStatus,
        diagnosis,
        prescription,
        feeInr: Number(consultFee) || 0,
        paymentStatus: nextStatus === 'completed' ? payStatus : activeAppt.paymentStatus,
        paymentMethod: payChannel,
      });
      setActiveAppt(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save consultation.');
    } finally {
      setSavingConsult(false);
    }
  };

  const handleCollectQuickPayment = async (appt: AppointmentRecord) => {
    setBusyId(appt.id);
    setActionError(null);
    try {
      await collectPendingPayment(uid, clinic.id, appt, 'upi', appt.feeInr || clinic.consultationFeeInr);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleWhatsAppReminder = async (appt: AppointmentRecord) => {
    setBusyId(appt.id);
    setActionError(null);
    const payload = {
      patientName: appt.patientName,
      patientPhone: appt.patientPhone,
      clinicName: clinic.name,
      slotTime: appt.slotTime,
      scheduledDate: appt.scheduledDate,
      tokenNumber: appt.tokenNumber,
    };
    try {
      let resolved: { message: string; waUrl: string } | null = null;
      if (!isStaticPagesHost()) {
        try {
          const token = await getAuthBearerToken();
          const resp = await fetch('/api/whatsapp/format-reminder', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
          if (resp.ok) {
            const data = (await resp.json()) as {
              message?: string;
              waUrl?: string;
            };
            if (data.message && data.waUrl) {
              resolved = { message: data.message, waUrl: data.waUrl };
            }
          }
        } catch {
          // Static hosting (GitHub Pages) fallback below
        }
      }

      const finalResult = resolved || buildLocalWhatsAppReminder(payload);
      setWaPreview({
        title: `WhatsApp Reminder · ${appt.patientName}`,
        message: finalResult.message,
        waUrl: finalResult.waUrl,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to prepare WhatsApp reminder.');
    } finally {
      setBusyId(null);
    }
  };

  const handleWhatsAppVisitSummary = async (
    appt: AppointmentRecord,
    useDrawerDraft = false,
  ) => {
    setBusyId(appt.id);
    setActionError(null);
    const payload = {
      patientName: appt.patientName,
      patientPhone: appt.patientPhone,
      clinicName: clinic.name,
      clinicCity: clinic.city,
      clinicUpiId: clinic.upiId || '',
      slotTime: appt.slotTime,
      scheduledDate: appt.scheduledDate,
      visitType: appt.visitType,
      chiefComplaint: appt.chiefComplaint || '',
      diagnosis: useDrawerDraft ? diagnosis : appt.diagnosis || '',
      prescription: useDrawerDraft ? prescription : appt.prescription || '',
      feeInr: useDrawerDraft ? Number(consultFee) || 0 : appt.feeInr,
      paymentStatus: useDrawerDraft ? payStatus : appt.paymentStatus,
      paymentMethod: useDrawerDraft ? payChannel : appt.paymentMethod,
      tokenNumber: appt.tokenNumber,
    };
    try {
      let resolved: { message: string; waUrl: string } | null = null;
      if (!isStaticPagesHost()) {
        try {
          const token = await getAuthBearerToken();
          const resp = await fetch('/api/whatsapp/format-visit-summary', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          });
          if (resp.ok) {
            const data = (await resp.json()) as {
              message?: string;
              waUrl?: string;
            };
            if (data.message && data.waUrl) {
              resolved = { message: data.message, waUrl: data.waUrl };
            }
          }
        } catch {
          // Static hosting (GitHub Pages) fallback below
        }
      }

      const finalResult = resolved || buildLocalWhatsAppVisitSummary(payload);
      setWaPreview({
        title: `WhatsApp Rx & Visit Summary · ${appt.patientName}`,
        message: finalResult.message,
        waUrl: finalResult.waUrl,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to prepare WhatsApp visit summary.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadRxPdf = (
    appt: AppointmentRecord,
    useDrawerDraft = false,
  ) => {
    const matchedPatient = patients.find((p) => p.id === appt.patientId);
    downloadPrescriptionPdf({
      clinic,
      appointment: appt,
      patient: matchedPatient,
      ...(useDrawerDraft
        ? {
            diagnosisOverride: diagnosis,
            prescriptionOverride: prescription,
            feeInrOverride: Number(consultFee) || 0,
            paymentMethodOverride: payChannel,
            paymentStatusOverride: payStatus,
          }
        : {}),
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Stats Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 mb-1">Tokens Scheduled</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.total}
            {clinic.plan === 'free' ? (
              <span className="text-sm font-normal text-slate-400"> / 25</span>
            ) : null}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 mb-1">Waiting in Lobby</div>
          <div className="font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {counts.waiting}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 mb-1">In Consultation</div>
          <div className="font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {counts.inConsult}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 mb-1">Completed Visits</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {counts.completed}
          </div>
        </div>
      </div>

      {/* Doctor Availability & Shift Timings Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {schedule.doctorName} · {shiftTimingsLine}
            </div>
            <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {dailyAvailability.isOpenDay
                ? `${dailyAvailability.weekdayCode} (${selectedDate}): ${dailyAvailability.availableCount} of ${dailyAvailability.totalCount} slots open · ${schedule.slotDurationMins}m interval`
                : `${dailyAvailability.weekdayCode} (${selectedDate}): Clinic closed on regular schedule`}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLobbyDisplayOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg whitespace-nowrap shrink-0"
          >
            <Monitor className="w-3.5 h-3.5 text-teal-700" />
            Lobby Display
          </button>
          <button
            type="button"
            onClick={() => setTemplatesModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg whitespace-nowrap shrink-0"
          >
            <ClipboardList className="w-3.5 h-3.5 text-teal-700" />
            Exam Templates ({effectiveTemplates.length})
          </button>
          <button
            type="button"
            onClick={() => setSlotsModalOpen(true)}
            className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0"
          >
            View Shift &amp; Slots
          </button>
          <button
            type="button"
            onClick={onNavigatePlans}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
          >
            Edit Hours
          </button>
        </div>
      </div>

      {freeLimitReached && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              Starter plan daily cap reached (25 tokens on {selectedDate}). Upgrade to Clinic Pro
              for unlimited daily tokens.
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigatePlans}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Upgrade to Pro
          </button>
        </div>
      )}

      {actionError && (
        <div role="alert" className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {actionError}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                ['all', 'All'],
                ['waiting', 'Waiting'],
                ['in-consult', 'In Consult'],
                ['completed', 'Completed'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <input
            type="date"
            aria-label="Queue date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-700"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient or token..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>
          <button
            type="button"
            onClick={() => openCheckInModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Check In Patient
          </button>
        </div>
      </div>

      {/* Queue Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredAppointments.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800 mb-1">
              No appointments found for {selectedDate}
            </p>
            <p className="text-xs text-slate-500 mb-5">
              Issue a walk-in or scheduled OPD token to begin tracking consultations and UPI fees.
            </p>
            <button
              type="button"
              onClick={() => openCheckInModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Issue Token #{String(nextToken).padStart(2, '0')}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Token</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Slot &amp; Visit</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Fee</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredAppointments.map((appt) => (
                  <tr key={appt.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      #{String(appt.tokenNumber).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{appt.patientName}</div>
                      <div className="text-xs text-slate-500">
                        {appt.patientPhone}
                        {appt.chiefComplaint ? ` · ${appt.chiefComplaint}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      <div className="font-mono tabular-nums text-slate-800">{appt.slotTime}</div>
                      <div className="capitalize text-slate-500">{appt.visitType}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {appt.status === 'waiting' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <Clock className="w-3.5 h-3.5" />
                          Waiting
                        </span>
                      )}
                      {appt.status === 'in-consult' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700">
                          <Stethoscope className="w-3.5 h-3.5" />
                          In Consult
                        </span>
                      )}
                      {appt.status === 'completed' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Completed
                        </span>
                      )}
                      {appt.status === 'cancelled' && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                          Cancelled
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="font-mono font-medium text-slate-900 tabular-nums">
                        ₹{appt.feeInr.toLocaleString('en-IN')}
                      </div>
                      <div
                        className={`text-xs ${
                          appt.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {appt.paymentStatus === 'paid'
                          ? `Paid · ${appt.paymentMethod.toUpperCase()}`
                          : 'Pending'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        {appt.status === 'completed' ||
                        Boolean(appt.prescription?.trim()) ||
                        Boolean(appt.diagnosis?.trim()) ? (
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => void handleWhatsAppVisitSummary(appt)}
                            title="Generate WhatsApp Rx & Visit Summary Link"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            WhatsApp Rx
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => void handleWhatsAppReminder(appt)}
                            title="Format WhatsApp Reminder"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            WhatsApp
                          </button>
                        )}

                        {appt.status === 'waiting' && (
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => void handleStartConsult(appt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            Call In
                          </button>
                        )}

                        {appt.status === 'in-consult' && (
                          <button
                            type="button"
                            onClick={() => openConsultDrawer(appt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Consult &amp; Rx
                          </button>
                        )}

                        {appt.status === 'completed' && appt.paymentStatus === 'pending' && (
                          <button
                            type="button"
                            disabled={busyId === appt.id}
                            onClick={() => void handleCollectQuickPayment(appt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <IndianRupee className="w-3.5 h-3.5" />
                            Collect UPI
                          </button>
                        )}

                        {appt.status === 'completed' && appt.paymentStatus === 'paid' && (
                          <button
                            type="button"
                            onClick={() => openConsultDrawer(appt)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            View Rx
                          </button>
                        )}

                        {(appt.status === 'completed' ||
                          Boolean(appt.prescription?.trim()) ||
                          Boolean(appt.diagnosis?.trim())) && (
                          <button
                            type="button"
                            onClick={() => handleDownloadRxPdf(appt)}
                            title="Download Formatted Prescription PDF"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Rx PDF
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Check-In Modal */}
      {checkInOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Issue OPD Token #{String(nextToken).padStart(2, '0')}
                </h2>
                <p className="text-xs text-slate-500">Scheduled date: {selectedDate}</p>
              </div>
              <button
                type="button"
                aria-label="Close check-in dialog"
                onClick={() => setCheckInOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCheckIn(e)} className="space-y-4">
              {patients.length > 0 && (
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPatientMode('existing')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                      patientMode === 'existing'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Existing Patient
                  </button>
                  <button
                    type="button"
                    onClick={() => setPatientMode('new')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                      patientMode === 'new'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    New Walk-In
                  </button>
                </div>
              )}

              {patientMode === 'existing' && patients.length > 0 ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Select Patient
                  </label>
                  <select
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.phone})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Patient Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Priya Sharma"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="+91 98201 00000"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Age</label>
                      <input
                        type="number"
                        min={0}
                        max={130}
                        value={newAge}
                        onChange={(e) => setNewAge(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                      <select
                        value={newGender}
                        onChange={(e) => setNewGender(e.target.value as PatientGender)}
                        className="w-full px-2 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                      >
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {dailyAvailability.isOpenDay && dailyAvailability.totalCount > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-slate-700">
                      Pick Open Slot ({dailyAvailability.availableCount} available)
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      {schedule.slotDurationMins}m slots
                    </span>
                  </div>
                  <div className="max-h-32 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                    {[...dailyAvailability.morningSlots, ...dailyAvailability.eveningSlots].map(
                      (slot) => {
                        const isSelected = slotTime === slot.label;
                        return (
                          <button
                            key={`${slot.shift}-${slot.time24}`}
                            type="button"
                            disabled={slot.booked}
                            onClick={() => setSlotTime(slot.label)}
                            className={`px-2 py-1.5 rounded text-[11px] font-mono tabular-nums border transition-colors ${
                              slot.booked
                                ? 'bg-slate-100 border-slate-200 text-slate-400 line-through cursor-not-allowed'
                                : isSelected
                                  ? 'bg-teal-700 border-teal-700 text-white font-semibold'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-teal-700'
                            }`}
                          >
                            {slot.label}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Slot</label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={slotTime}
                    onChange={(e) => setSlotTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Visit Type</label>
                  <select
                    value={visitType}
                    onChange={(e) => setVisitType(e.target.value as VisitCategory)}
                    className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    <option value="walk-in">Walk-in</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="teleconsult">Teleconsult</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    value={checkInFee}
                    onChange={(e) => setCheckInFee(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Chief Complaint
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckInOpen(false);
                      setTemplatesModalOpen(true);
                    }}
                    className="text-[11px] font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
                  >
                    Customize Shorthands
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {complaintShorthands.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setComplaint((prev) =>
                          prev.trim()
                            ? prev.toLowerCase().includes(item.text.toLowerCase())
                              ? prev
                              : `${prev.trim()}; ${item.text}`.slice(0, 240)
                            : item.text.slice(0, 240),
                        )
                      }
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 hover:border-teal-200 rounded-md whitespace-nowrap shrink-0 transition-colors"
                    >
                      + {item.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={240}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder="Fever for 2 days, sore throat..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCheckInOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCheckIn}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg"
                >
                  {submittingCheckIn ? 'Issuing Token...' : 'Issue Queue Token'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Consultation & Rx Drawer */}
      {activeAppt && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="bg-white w-full max-w-lg h-full overflow-y-auto p-6 border-l border-slate-200 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 mb-5">
                <div>
                  <div className="font-mono text-xs text-teal-700 font-medium">
                    Token #{String(activeAppt.tokenNumber).padStart(2, '0')} · {activeAppt.slotTime}
                  </div>
                  <h2 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                    {activeAppt.patientName}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeAppt.patientPhone}
                    {activeAppt.chiefComplaint ? ` · ${activeAppt.chiefComplaint}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close consultation drawer"
                  onClick={() => setActiveAppt(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form id="consult-form" onSubmit={(e) => void handleSaveConsultation(e, 'completed')} className="space-y-4">
                {previousVisit && !(activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid') && (
                  <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-xl flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-800">
                        <History className="w-3.5 h-3.5 shrink-0" />
                        <span>Follow-Up Recall · {previousVisit.scheduledDate}</span>
                      </div>
                      <p className="text-xs text-slate-700 truncate mt-0.5">
                        {previousVisit.diagnosis || previousVisit.chiefComplaint || 'Previous OPD consultation'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRepeatLastRx}
                      className="px-2.5 py-1.5 text-xs font-semibold text-teal-900 bg-white hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0"
                    >
                      Repeat Last Rx
                    </button>
                  </div>
                )}

                {!(activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid') && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        OPD Examination Templates
                      </span>
                      <button
                        type="button"
                        onClick={() => setTemplatesModalOpen(true)}
                        className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
                      >
                        Manage Templates
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {effectiveTemplates.slice(0, 6).map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => applyTemplateToConsult(tpl)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-teal-50 hover:text-teal-800 border border-slate-200 hover:border-teal-200 rounded-lg whitespace-nowrap shrink-0 transition-colors"
                        >
                          {tpl.shorthandTag ? `${tpl.shorthandTag} · ` : ''}
                          {tpl.title}
                        </button>
                      ))}
                    </div>

                    <div className="pt-2.5 border-t border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-600">
                          Quick Vitals Shorthand
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setVitalsDraft(NORMAL_BASELINE_VITALS);
                              insertVitalsIntoConsult(NORMAL_BASELINE_VITALS);
                            }}
                            className="text-[11px] font-medium text-slate-600 hover:text-teal-700 whitespace-nowrap shrink-0"
                          >
                            + Normal Baseline
                          </button>
                          <button
                            type="button"
                            disabled={!formatVitalsLine(vitalsDraft)}
                            onClick={() => insertVitalsIntoConsult(vitalsDraft)}
                            className="px-2 py-1 text-[11px] font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 border border-teal-200 rounded whitespace-nowrap shrink-0"
                          >
                            Insert Vitals
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-5 gap-1.5">
                        <input
                          type="text"
                          aria-label="Blood pressure mmHg"
                          placeholder="BP 120/80"
                          maxLength={15}
                          value={vitalsDraft.bp}
                          onChange={(e) => setVitalsDraft((v) => ({ ...v, bp: e.target.value }))}
                          className="px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                        />
                        <input
                          type="text"
                          aria-label="Pulse bpm"
                          placeholder="PR 76"
                          maxLength={8}
                          value={vitalsDraft.pulse}
                          onChange={(e) => setVitalsDraft((v) => ({ ...v, pulse: e.target.value }))}
                          className="px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                        />
                        <input
                          type="text"
                          aria-label="Temperature Fahrenheit"
                          placeholder="Temp 98.4"
                          maxLength={8}
                          value={vitalsDraft.tempF}
                          onChange={(e) => setVitalsDraft((v) => ({ ...v, tempF: e.target.value }))}
                          className="px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                        />
                        <input
                          type="text"
                          aria-label="SpO2 percent"
                          placeholder="SpO2 99"
                          maxLength={6}
                          value={vitalsDraft.spo2}
                          onChange={(e) => setVitalsDraft((v) => ({ ...v, spo2: e.target.value }))}
                          className="px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                        />
                        <input
                          type="text"
                          aria-label="Weight kg"
                          placeholder="Wt kg"
                          maxLength={8}
                          value={vitalsDraft.weightKg}
                          onChange={(e) => setVitalsDraft((v) => ({ ...v, weightKg: e.target.value }))}
                          className="px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-700"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Clinical Diagnosis / Notes
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    disabled={activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid'}
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="e.g. Viral URTI, vitals stable, SpO2 99%"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Digital Prescription (Rx)
                  </label>
                  <textarea
                    rows={5}
                    maxLength={1000}
                    disabled={activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid'}
                    value={prescription}
                    onChange={(e) => setPrescription(e.target.value)}
                    placeholder="1. Tab Paracetamol 650mg SOS (max 3/day)&#10;2. Warm saline gargles TID x 5 days"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Fee (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500000}
                      disabled={activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid'}
                      value={consultFee}
                      onChange={(e) => setConsultFee(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Payment Mode
                    </label>
                    <select
                      disabled={activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid'}
                      value={payChannel}
                      onChange={(e) => setPayChannel(e.target.value as PaymentChannel)}
                      className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                    >
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                      <option value="card">Card</option>
                      <option value="free">Follow-up Free</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Settlement
                    </label>
                    <select
                      disabled={activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid'}
                      value={payStatus}
                      onChange={(e) => setPayStatus(e.target.value as PaymentState)}
                      className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 disabled:bg-slate-50"
                    >
                      <option value="paid">Paid Now</option>
                      <option value="pending">Collect Later</option>
                    </select>
                  </div>
                </div>
              </form>
            </div>

            <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 mt-6">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadRxPdf(activeAppt, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Rx PDF
                </button>
                <button
                  type="button"
                  disabled={busyId === activeAppt.id}
                  onClick={() => void handleWhatsAppVisitSummary(activeAppt, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  WhatsApp Rx Link
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveAppt(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Close
                </button>
                {!(activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid') && (
                  <button
                    type="submit"
                    form="consult-form"
                    disabled={savingConsult}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
                  >
                    {savingConsult ? 'Saving...' : 'Complete Visit & Issue Receipt'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Preview Modal */}
      {waPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {waPreview.title}
              </h3>
              <button
                type="button"
                aria-label="Close WhatsApp preview"
                onClick={() => setWaPreview(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 whitespace-pre-wrap font-sans max-h-64 overflow-y-auto mb-4">
              {waPreview.message}
            </pre>
            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(waPreview.message);
                    setCopiedWa('text');
                    window.setTimeout(() => setCopiedWa(null), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedWa === 'text' ? 'Copied Message' : 'Copy Message'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(waPreview.waUrl);
                    setCopiedWa('link');
                    window.setTimeout(() => setCopiedWa(null), 1800);
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedWa === 'link' ? 'Copied Link' : 'Copy wa.me Link'}
              </button>
              <a
                href={waPreview.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
              >
                Open WhatsApp
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
      {/* Shift & Slot Availability Modal */}
      {slotsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-teal-700 mb-0.5">
                  Daily Shift Timings &amp; Slot Availability · {selectedDate} (
                  {dailyAvailability.weekdayCode})
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {schedule.doctorName} · {clinic.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {shiftTimingsLine} · {schedule.acceptingWalkIns ? 'Walk-ins open' : 'Slots only'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close slot availability"
                onClick={() => setSlotsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!dailyAvailability.isOpenDay ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-2">
                <p className="text-sm font-medium text-slate-800">
                  Clinic is scheduled closed on {dailyAvailability.weekdayCode}
                </p>
                <p className="text-xs text-slate-500">
                  Regular working days: {schedule.workingDays.join(', ')}. You can update working
                  days in Clinic &amp; Plans.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {dailyAvailability.morningSlots.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Morning Shift ({schedule.morningStart} – {schedule.morningEnd})
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {dailyAvailability.morningSlots.map((slot) => (
                        <button
                          key={`modal-m-${slot.time24}`}
                          type="button"
                          disabled={slot.booked}
                          onClick={() => {
                            setSlotsModalOpen(false);
                            openCheckInModal(slot.label);
                          }}
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            slot.booked
                              ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-white border-slate-200 hover:border-teal-700 text-slate-900'
                          }`}
                        >
                          <div className="font-mono text-xs font-semibold tabular-nums">
                            {slot.label}
                          </div>
                          <div className="text-[11px] truncate mt-0.5">
                            {slot.booked ? `Booked · ${slot.patientName}` : 'Open · Click to book'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {dailyAvailability.eveningSlots.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-2">
                      Evening Shift ({schedule.eveningStart} – {schedule.eveningEnd})
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {dailyAvailability.eveningSlots.map((slot) => (
                        <button
                          key={`modal-e-${slot.time24}`}
                          type="button"
                          disabled={slot.booked}
                          onClick={() => {
                            setSlotsModalOpen(false);
                            openCheckInModal(slot.label);
                          }}
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            slot.booked
                              ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-white border-slate-200 hover:border-teal-700 text-slate-900'
                          }`}
                        >
                          <div className="font-mono text-xs font-semibold tabular-nums">
                            {slot.label}
                          </div>
                          <div className="text-[11px] truncate mt-0.5">
                            {slot.booked ? `Booked · ${slot.patientName}` : 'Open · Click to book'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSlotsModalOpen(false);
                  onNavigatePlans();
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Edit Doctor Working Hours
              </button>
              <button
                type="button"
                onClick={() => setSlotsModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {templatesModalOpen && (
        <ExamTemplatesModal
          uid={uid}
          clinicId={clinic.id}
          customTemplates={examTemplates}
          onClose={() => setTemplatesModalOpen(false)}
          onApplyTemplate={
            activeAppt && !(activeAppt.status === 'completed' && activeAppt.paymentStatus === 'paid')
              ? applyTemplateToConsult
              : undefined
          }
        />
      )}

      {/* Waiting-Room Token Display Board */}
      {lobbyDisplayOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between p-6 sm:p-10 overflow-y-auto">
          <div className="max-w-[1200px] w-full mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
            <div>
              <div className="text-xs font-medium text-teal-300 tracking-wide">
                {clinic.specialty} · {clinic.city}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
                {clinic.name} — OPD Token Display
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {schedule.doctorName} · {shiftTimingsLine}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLobbyDisplayOpen(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-lg self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              <X className="w-4 h-4" />
              Exit Lobby Display
            </button>
          </div>

          <div className="max-w-[1200px] w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 bg-teal-950 border border-teal-800 rounded-xl p-8 flex flex-col justify-between">
              <div className="text-xs font-semibold text-teal-300 tracking-wide">
                NOW IN CONSULTATION CABIN
              </div>
              {lobbyTokens.inConsult.length > 0 ? (
                <div className="my-6 space-y-4">
                  {lobbyTokens.inConsult.map((appt) => (
                    <div
                      key={appt.id}
                      className="flex items-baseline justify-between gap-4 border-b border-teal-800/70 pb-4 last:border-b-0 last:pb-0"
                    >
                      <div className="font-mono text-5xl sm:text-6xl font-bold text-white tabular-nums">
                        #{String(appt.tokenNumber).padStart(2, '0')}
                      </div>
                      <div className="text-right">
                        <div className="font-display text-xl sm:text-2xl font-semibold text-white">
                          {appt.patientName.split(' ')[0]}
                        </div>
                        <div className="text-xs font-mono text-teal-300 mt-0.5">{appt.slotTime}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="my-8">
                  <div className="font-display text-3xl font-bold text-white">Ready for Next Token</div>
                  <p className="text-sm text-teal-200/80 mt-2">
                    Waiting patients will be called shortly.
                  </p>
                </div>
              )}
              <div className="text-xs text-teal-200/80 pt-4 border-t border-teal-800/70">
                Please keep your consultation fee / UPI ready at the desk.
              </div>
            </div>

            <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-8 flex flex-col justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-400 tracking-wide mb-5">
                  UP NEXT IN WAITING ROOM ({lobbyTokens.waiting.length})
                </div>
                {lobbyTokens.waiting.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {lobbyTokens.waiting.slice(0, 6).map((appt) => (
                      <div
                        key={appt.id}
                        className="p-4 bg-slate-950/70 border border-slate-800 rounded-lg flex items-center justify-between gap-3"
                      >
                        <span className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                          #{String(appt.tokenNumber).padStart(2, '0')}
                        </span>
                        <div className="text-right min-w-0">
                          <div className="text-sm font-medium text-white truncate">
                            {appt.patientName.split(' ')[0]}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {appt.slotTime}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400 py-8">
                    No patients currently waiting in queue for {selectedDate}.
                  </p>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                <span>Completed Today: {counts.completed}</span>
                <span>Date: {selectedDate}</span>
              </div>
            </div>
          </div>

          <div className="max-w-[1200px] w-full mx-auto pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span>ClinicFlow Waiting-Room Token Board</span>
            <span>Designed &amp; Developed by ShrikantAI Innovation, Pune</span>
          </div>
        </div>
      )}
    </div>
  );
}
